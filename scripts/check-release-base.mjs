#!/usr/bin/env node
/**
 * Release base & public-repo safety guardrail for Momoyu.
 *
 * Checks:
 * 1. Git baseline: fetches origin (unless --skip-fetch) and ensures origin/main is an ancestor of HEAD.
 *    With --strict-release, also requires a clean working tree and HEAD pushed to origin/main.
 * 2. Momoyu 2.0 UI structure: prevents accidentally reverting to pre-2.0 companion layout or legacy global shells.
 * 3. Public repository safety: checks .npmrc registry, forbidden tracked paths, secrets/keys,
 *    personal absolute paths, and optional out-of-repo custom blocklist (~/.config/momoyu-hot-update/public-blocklist.txt).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const skipFetch = args.has('--skip-fetch') || process.env.MOMOYU_SKIP_FETCH === '1';
const strictRelease = args.has('--strict-release') || process.env.MOMOYU_STRICT_RELEASE === '1';
const allowAncestorTag =
  args.has('--allow-ancestor-tag') ||
  process.env.MOMOYU_ALLOW_ANCESTOR_TAG === '1' ||
  process.env.GITHUB_REF_TYPE === 'tag' ||
  String(process.env.GITHUB_REF || '').startsWith('refs/tags/v');

const errors = [];
const warnings = [];

function runGit(gitArgs, { allowFailure = false } = {}) {
  try {
    return execFileSync('git', gitArgs, {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (err) {
    if (allowFailure) return null;
    const stderr = (err && err.stderr ? String(err.stderr) : '').trim();
    throw new Error(`git ${gitArgs.join(' ')} failed: ${stderr || err.message}`);
  }
}

function readRel(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), 'utf8');
}

// 1. Git baseline check
function checkGitBaseline() {
  const hasOrigin = runGit(['remote', 'get-url', 'origin'], { allowFailure: true });
  if (!hasOrigin) {
    errors.push('未检测到 origin 远程仓库，无法核验 origin/main 基线。');
    return;
  }

  if (!skipFetch) {
    try {
      runGit(['fetch', 'origin', 'main']);
    } catch (err) {
      errors.push(`git fetch origin main 失败，拒绝在未确认远端最新基线的情况下继续：${err.message}`);
      return;
    }
  } else {
    warnings.push('已通过 --skip-fetch 跳过远端拉取，仅使用本地已缓存的 origin/main 引用校验。');
  }

  const originMainSha = runGit(['rev-parse', 'origin/main'], { allowFailure: true });
  const headSha = runGit(['rev-parse', 'HEAD'], { allowFailure: true });
  if (!originMainSha || !headSha) {
    errors.push('无法解析 origin/main 或 HEAD 提交哈希。');
    return;
  }

  const isAncestor = runGit(['merge-base', '--is-ancestor', 'origin/main', 'HEAD'], { allowFailure: true });
  if (isAncestor === null) {
    const headInOriginMain = runGit(['merge-base', '--is-ancestor', 'HEAD', 'origin/main'], { allowFailure: true });
    const headTags = (runGit(['tag', '--points-at', 'HEAD'], { allowFailure: true }) || '')
      .split('\n')
      .map((t) => t.trim())
      .filter((t) => /^v\d+\.\d+\.\d+/.test(t));
    if (allowAncestorTag && headInOriginMain !== null && headTags.length > 0) {
      warnings.push(
        `当前处于已合并主干的发布标签 ${headTags[0]} (${headSha.slice(0, 8)})，` +
        `origin/main (${originMainSha.slice(0, 8)}) 已有后续提交，按 tag 祖先模式放行。`
      );
    } else {
      const missing = runGit(['log', '--oneline', 'HEAD..origin/main', '-n', '10'], { allowFailure: true }) || '';
      errors.push(
        `当前 HEAD (${headSha.slice(0, 8)}) 落后于 origin/main (${originMainSha.slice(0, 8)})，` +
        `严禁在旧基线上打包、发版或升版本号！请先执行 git fetch origin && git merge origin/main。\n` +
        (missing ? `缺失提交：\n${missing}` : '')
      );
    }
  }

  if (strictRelease) {
    const dirty = runGit(['status', '--porcelain'], { allowFailure: true });
    if (dirty) {
      errors.push('strict-release 门禁阻断：工作区存在未提交改动或未跟踪文件，禁止直接发布线上热更或正式包。');
    }
    const headInOriginMain = runGit(['merge-base', '--is-ancestor', 'HEAD', 'origin/main'], { allowFailure: true });
    if (headInOriginMain === null) {
      errors.push(
        `strict-release 门禁阻断：当前 HEAD (${headSha.slice(0, 8)}) 尚未合并并推送到 origin/main (${originMainSha.slice(0, 8)})，` +
        '请先推送 origin/main 再发布。'
      );
    }
  }
}

// 2. Momoyu 2.0 UI structure regression check
function checkUiBaseline() {
  const requiredFiles = [
    'menu.html',
    'src/ui/tokens.css',
    'src/ui/icons.ts',
    'src/ui/companion/toolbox.css',
    'src/ui/companion/square.css',
    'src/wardrobeAccessories3d.ts',
    'src/trackpad.ts',
    'src/social/inviteLink.ts',
    'src/appleTheme.ts',
    'src-tauri/src/desktop_notice.rs',
    'docs/ui-overhaul-roadmap.md',
  ];

  for (const rel of requiredFiles) {
    if (!fs.existsSync(path.join(repoRoot, rel))) {
      errors.push(`Momoyu 2.0 关键文件缺失（疑似回退到旧基线）：${rel}`);
    }
  }

  if (fs.existsSync(path.join(repoRoot, 'menu.html'))) {
    const menuHtml = readRel('menu.html');
    const requiredTokens = [
      'cp-tabs-3',
      'tab-btn-friends',
      'tab-btn-cats',
      'tab-btn-toolbox',
      'btn-header-settings',
    ];
    for (const token of requiredTokens) {
      if (!menuHtml.includes(token)) {
        errors.push(`menu.html 缺少 Momoyu 2.0 三栏核心结构标识：${token}`);
      }
    }
    for (const forbidden of ['id="im-rail"', 'id="im-sidebar"']) {
      if (menuHtml.includes(forbidden)) {
        errors.push(`menu.html 检测到已废弃的旧全局壳层节点：${forbidden}`);
      }
    }
  }

  if (fs.existsSync(path.join(repoRoot, 'src/trackpad.ts'))) {
    const trackpadTs = readRel('src/trackpad.ts');
    if (!trackpadTs.includes('getTrackpadPalette')) {
      errors.push('src/trackpad.ts 缺少 getTrackpadPalette（疑似丢失 0.6.5-hot.19 触控板皮肤适配）。');
    }
  }

  if (fs.existsSync(path.join(repoRoot, 'src/appleTheme.ts'))) {
    const themeTs = readRel('src/appleTheme.ts');
    if (/id:\s*['"]im-/.test(themeTs)) {
      errors.push('src/appleTheme.ts 检测到旧全局 im-* 主题选项注册，违背 Momoyu 2.0 局部聊天色板规范。');
    }
  }
}

// 3. Public repo safety & secret/internal-term check
function loadExternalBlocklist() {
  const blocklistPath =
    process.env.MOMOYU_PUBLIC_BLOCKLIST_FILE ||
    path.join(os.homedir(), '.config', 'momoyu-hot-update', 'public-blocklist.txt');
  if (!fs.existsSync(blocklistPath)) return [];
  return fs
    .readFileSync(blocklistPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

function checkPublicSafety() {
  // 3a. Verify .npmrc points strictly to public npmjs registry
  if (fs.existsSync(path.join(repoRoot, '.npmrc'))) {
    const npmrc = readRel('.npmrc');
    if (!npmrc.includes('https://registry.npmjs.org/')) {
      errors.push('.npmrc 未锁定公网源 https://registry.npmjs.org/。');
    }
  } else {
    errors.push('缺少根目录 .npmrc 公网源锁定文件。');
  }

  // 3b. Ensure forbidden paths are not tracked or staged
  const tracked = (runGit(['ls-files'], { allowFailure: true }) || '').split('\n').filter(Boolean);
  const forbiddenPathPatterns = [
    /^momoyu-chrome-ext\//,
    /^momoyu-nav\//,
    /^dist-chrome-ext\//,
    /^dist-nav(?:-ext)?\//,
    /(^|\/)\.env(?:\..+)?$/,
    /\.(?:pem|p12|key)$/i,
  ];
  for (const rel of tracked) {
    if (forbiddenPathPatterns.some((re) => re.test(rel))) {
      errors.push(`公开仓包含禁止入库的已跟踪路径：${rel}`);
    }
  }

  // 3c. Collect candidate files to scan: origin/main..HEAD changed files + local modified/untracked files
  const candidates = new Set();
  const originDiff = runGit(['diff', '--name-only', 'origin/main..HEAD'], { allowFailure: true });
  if (originDiff) {
    for (const f of originDiff.split('\n').filter(Boolean)) candidates.add(f);
  }
  const wtDiff = runGit(['diff', '--name-only', 'HEAD'], { allowFailure: true });
  if (wtDiff) {
    for (const f of wtDiff.split('\n').filter(Boolean)) candidates.add(f);
  }
  const stagedDiff = runGit(['diff', '--cached', '--name-only'], { allowFailure: true });
  if (stagedDiff) {
    for (const f of stagedDiff.split('\n').filter(Boolean)) candidates.add(f);
  }
  const untracked = runGit(['ls-files', '--others', '--exclude-standard'], { allowFailure: true });
  if (untracked) {
    for (const f of untracked.split('\n').filter(Boolean)) {
      if (!forbiddenPathPatterns.some((re) => re.test(f))) {
        candidates.add(f);
      }
    }
  }

  // Built-in generic secret / personal-path checks (safe for public repo source)
  const genericChecks = [
    {
      name: 'private-key',
      re: /-----BEGIN (?:RSA |OPENSSH |EC |DSA |ENCRYPTED )?PRIVATE KEY-----/,
      allowFile: (f) => f === 'scripts/momoyu-admin-server.mjs' || f === 'scripts/check-release-base.mjs',
    },
    {
      name: 'github-token',
      re: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/,
      allowFile: (f) => f === 'scripts/check-release-base.mjs',
    },
    {
      name: 'api-key',
      re: /\b(?:AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{24,})\b/,
      allowFile: (f) => f === 'scripts/check-release-base.mjs',
    },
    {
      name: 'personal-home-path',
      re: /(?:\/Users\/(?!alice\b|bob\b|user\b|username\b|yourname\b)[A-Za-z0-9._-]+\/|C:\\Users\\(?!alice\b|bob\b|user\b|username\b|yourname\b)[A-Za-z0-9._-]+\\)/i,
      allowFile: (f) => f === 'scripts/check-release-base.mjs',
    },
  ];

  const customTerms = loadExternalBlocklist();
  const textExt = /\.(?:ts|tsx|js|mjs|cjs|rs|html|css|json|md|toml|yml|yaml|sh|txt|svg)$/i;

  for (const rel of [...candidates].sort()) {
    if (!textExt.test(rel)) continue;
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
    const content = fs.readFileSync(abs, 'utf8');
    const lines = content.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const rule of genericChecks) {
        if (rule.allowFile && rule.allowFile(rel)) continue;
        if (rule.re.test(line)) {
          errors.push(`公开仓安全扫描命中 [${rule.name}]：${rel}:${i + 1}`);
        }
      }
      for (const term of customTerms) {
        if (line.toLowerCase().includes(term.toLowerCase())) {
          errors.push(`公开仓自定义敏感词表命中：${rel}:${i + 1}`);
        }
      }
    }
  }
}

checkGitBaseline();
checkUiBaseline();
checkPublicSafety();

for (const w of warnings) {
  console.warn(`[WARN] ${w}`);
}

if (errors.length > 0) {
  console.error('\n[FAIL] Momoyu 发布基线与公开仓安全护栏未通过：');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

const headShort = runGit(['rev-parse', '--short', 'HEAD'], { allowFailure: true }) || 'unknown';
const originShort = runGit(['rev-parse', '--short', 'origin/main'], { allowFailure: true }) || 'unknown';
console.log(
  `[PASS] Momoyu release-base guardrail OK (HEAD=${headShort}, origin/main=${originShort}, ` +
  `strict=${strictRelease}, fetch=${!skipFetch})`
);
