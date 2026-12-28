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
import crypto from 'node:crypto';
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

// 4. Legacy cat avatar & procedural social-avatar regression guardrail
function checkLegacyCatAvatarsGuard() {
  const forbiddenLegacyAvatarPaths = [
    'src/assets/atelier/cats/black.webp',
    'src/assets/atelier/cats/calico.webp',
    'src/assets/atelier/cats/golden-chinchilla.webp',
    'src/assets/atelier/cats/orange-tabby.webp',
    'src/assets/atelier/cats/ragdoll.webp',
    'src/assets/atelier/cats/sakura-mochi.webp',
    'src/assets/atelier/cats/siamese.webp',
    'src/assets/atelier/cats/tuxedo.webp',
    'src/assets/atelier/stamps/breed_golden_chinchilla.webp',
    'src/assets/atelier/stamps/breed_sakura_mochi.webp',
    'src/landing-v2/thumb/black.webp',
    'src/landing-v2/thumb/calico.webp',
    'src/landing-v2/thumb/ragdoll.webp',
    'wechat-game/assets/black.webp',
    'wechat-game/assets/calico.webp',
    'wechat-game/assets/ragdoll.webp',
  ];

  // SHA-256 digests of all 16 permanently deleted legacy watercolor cat avatar/stamp webps
  const forbiddenLegacyAvatarHashes = new Set([
    'da2fff46d5a493f95ab23d9652678f3e29dc542ec85e686d32fcf66fb4159e0f',
    '1bfd66de24150ce577dfa1c51038f7e030b6bae32195fd762fdeabf42db4218c',
    'e0844d198673d0b8ba47a6aa9d0e5145658ec5e85e7c2fd1cd6873e7e52f8dbd',
    '571e9b6ea6868f74fab5e30d34222d12e4c6c81f1d6c8a868d06d4a30259525b',
    'ebdb6f6560ae2bf0a468af55958263a07ee00c5a759a0dc723a10344bf42ccba',
    'ab1679c994d281e6822246d95964d01f8b61f2019b078f50c992cfd6ac8c325d',
    '1d398bc9e5d79a26a16a68f57fc00954dbbe09696747b20e7da10ce9547a747a',
    'f73dc4b02bba4229cc70e9563f3cd4a45769461992a2983eb2283c665f6183b2',
    '8d2eec18ea79471823e43903de621da1545e34ec60cb5d0caf469fbc8a5adc9a',
    '06ae79b24398d3908f81564eceab018342d962433b3d5da575a428421b9dcc03',
    'dec31f594f10b2e591e35e3c1f8f511fa8c38d1517265df9cf50e2422105744c',
    '789e3f92caa8774289590541ada2b51b4e333469beb26523b6d731fb1e00947e',
    'f8b34fb93bd994082cee951f284e73dbe20d78a8f4c44d405dfcd9e8cf18399a',
  ]);

  // 4a. Ensure none of the 16 deleted legacy webp paths exist on disk or in git index
  const trackedSet = new Set((runGit(['ls-files'], { allowFailure: true }) || '').split('\n').filter(Boolean));
  for (const rel of forbiddenLegacyAvatarPaths) {
    if (trackedSet.has(rel) || fs.existsSync(path.join(repoRoot, rel))) {
      errors.push(`旧版废弃猫咪头像文件禁止回流：${rel}`);
    }
  }

  // 4b. Scan all asset trees (including plugins-src, src-tauri, store-assets) & image extensions for banned SHA-256
  const imageExtRe = /\.(?:webp|png|jpg|jpeg|avif|gif|ico)$/i;
  const skipDirs = new Set(['node_modules', '.git', 'dist', 'dist-landing', 'dist-web', 'target', '.build']);
  const walkImages = (dirRel) => {
    const absDir = path.join(repoRoot, dirRel);
    if (!fs.existsSync(absDir)) return;
    for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
      const childRel = path.posix.join(dirRel, ent.name);
      const childAbs = path.join(absDir, ent.name);
      if (ent.isDirectory()) {
        if (skipDirs.has(ent.name)) continue;
        walkImages(childRel);
      } else if (imageExtRe.test(ent.name)) {
        const digest = crypto.createHash('sha256').update(fs.readFileSync(childAbs)).digest('hex');
        if (forbiddenLegacyAvatarHashes.has(digest)) {
          errors.push(`检测到已删除旧版猫咪头像内容哈希回流（即使重命名亦禁止）：${childRel} (${digest.slice(0, 12)})`);
        }
      }
    }
  };
  for (const rootDir of ['src', 'public', 'wechat-game', 'momoyu-web', 'plugins-src', 'src-tauri', 'store-assets']) {
    walkImages(rootDir);
  }

  // 4c. Recursively block social/avatar entrypoints from importing catEngine (with/without extension, case-insensitive, split concat, or KuroCatEngine identifier)
  const catEngineForbiddenPatterns = [
    /\bcatEngine(?:\.(?:ts|tsx|js|mjs|cjs))?(?:['"?]|\b)/i,
    /['"][^'"]*cat['"]\s*\+\s*['"]engine[^'"]*['"]/i,
    /\bKuroCatEngine\b/,
  ];
  const checkCatEngineFile = (rel) => {
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return;
    const content = readRel(rel);
    for (const re of catEngineForbiddenPatterns) {
      if (re.test(content)) {
        errors.push(`社交/头像入口禁止导入或引用 catEngine / KuroCatEngine：${rel} (${re})`);
        break;
      }
    }
  };
  const walkSocialAvatarDirs = (dirRel) => {
    const absDir = path.join(repoRoot, dirRel);
    if (!fs.existsSync(absDir)) return;
    for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
      const childRel = path.posix.join(dirRel, ent.name);
      if (ent.isDirectory()) {
        if (skipDirs.has(ent.name)) continue;
        walkSocialAvatarDirs(childRel);
      } else if (/\.(?:ts|tsx|js|mjs|cjs)$/i.test(ent.name)) {
        checkCatEngineFile(childRel);
      }
    }
  };
  for (const d of ['src/social', 'src/cat-square', 'src/cat-adopt', 'src/community']) {
    walkSocialAvatarDirs(d);
  }
  for (const f of ['src/companionMain.ts', 'src/inviteMain.ts']) {
    checkCatEngineFile(f);
  }

  // 4d. Block references to deleted legacy avatar/stamp paths and ATELIER_CAT_ART across all code, HTML, public, plugins-src, src-tauri, wechat-game, momoyu-web
  const refForbiddenPatterns = [
    /assets\/atelier\/cats\//i,
    /atelier\/stamps\/breed_(?:golden_chinchilla|sakura_mochi)/i,
    /\bATELIER_CAT_ART\b/,
    /landing-v2\/thumb\/(?:black|calico|ragdoll)\.webp/i,
    /wechat-game\/assets\/(?:black|calico|ragdoll)\.webp/i,
  ];
  const guardSelfExempt = new Set([
    'scripts/check-release-base.mjs',
    'scripts/test-live-cat-avatar.mjs',
  ]);
  const scanLegacyRefsInFile = (rel) => {
    if (guardSelfExempt.has(rel)) return;
    const abs = path.join(repoRoot, rel);
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return;
    const content = readRel(rel);
    for (const re of refForbiddenPatterns) {
      if (re.test(content)) {
        errors.push(`检测到已删除旧版猫咪头像路径或标识引用：${rel} (${re})`);
      }
    }
  };
  const walkCode = (dirRel) => {
    const absDir = path.join(repoRoot, dirRel);
    if (!fs.existsSync(absDir)) return;
    for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
      const childRel = path.posix.join(dirRel, ent.name);
      if (ent.isDirectory()) {
        if (childRel === 'scripts/baselines' || skipDirs.has(ent.name)) continue;
        walkCode(childRel);
      } else if (/\.(?:ts|tsx|js|mjs|cjs|rs|html|css|json|md|toml)$/i.test(ent.name)) {
        scanLegacyRefsInFile(childRel);
      }
    }
  };
  // Scan root *.html files too
  for (const ent of fs.readdirSync(repoRoot, { withFileTypes: true })) {
    if (ent.isFile() && /\.html$/i.test(ent.name)) {
      scanLegacyRefsInFile(ent.name);
    }
  }
  for (const codeDir of ['src', 'scripts', 'public', 'plugins-src', 'src-tauri', 'wechat-game', 'momoyu-web']) {
    walkCode(codeDir);
  }

  // 4e. Recursively scan all of src/ and scripts/ (excluding guard & its test) for legacy "汤圆" sample friend regressions
  const walkTangyuan = (dirRel) => {
    const absDir = path.join(repoRoot, dirRel);
    if (!fs.existsSync(absDir)) return;
    for (const ent of fs.readdirSync(absDir, { withFileTypes: true })) {
      const childRel = path.posix.join(dirRel, ent.name);
      if (ent.isDirectory()) {
        if (childRel === 'scripts/baselines' || skipDirs.has(ent.name)) continue;
        walkTangyuan(childRel);
      } else if (/\.(?:ts|tsx|js|mjs|cjs|html)$/i.test(ent.name)) {
        if (guardSelfExempt.has(childRel)) continue;
        const text = readRel(childRel);
        if (text.includes('汤圆')) {
          errors.push(`检测到已废弃的早年「汤圆」旧橘猫演示好友残留：${childRel}`);
        }
        if (childRel === 'scripts/ui-craft-sample.ts' && /orange-tabby/i.test(text)) {
          errors.push(`检测到旧橘猫演示好友回流：${childRel}`);
        }
      }
    }
  };
  walkTangyuan('src');
  walkTangyuan('scripts');

  // 4f. Verify all image assets referenced by wechat-game/game.js exist on disk (prevents 404 in WeChat DevTools)
  const wxGameJsPath = path.join(repoRoot, 'wechat-game/game.js');
  if (fs.existsSync(wxGameJsPath)) {
    const wxSrc = fs.readFileSync(wxGameJsPath, 'utf8');
    const spriteRe = /loadWxSprite\(\s*['"]([^'"]+)['"]\s*\)/g;
    let m;
    while ((m = spriteRe.exec(wxSrc)) !== null) {
      const relAsset = path.posix.join('wechat-game', m[1]);
      if (!fs.existsSync(path.join(repoRoot, relAsset))) {
        errors.push(`wechat-game/game.js 引用的贴图资产不存在（微信开发者工具将 404）：${relAsset}`);
      }
    }
  }
}

checkGitBaseline();
checkUiBaseline();
checkPublicSafety();
checkLegacyCatAvatarsGuard();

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
