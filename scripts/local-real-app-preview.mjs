#!/usr/bin/env node
/**
 * 摸摸鱼（Momoyu）本地真机透明桌宠闭环预览脚手架
 *
 * 特点：
 * - 0 触碰线上 CDN（强制将热更 Manifest 指向不可达本地回环 http://127.0.0.1:1/disabled）；
 * - 0 污染真实用户目录 ~/Library/Application Support/momoyu-pet；
 * - 0 干扰用户正在运行的生产版 Momoyu（MOMOYU_PROFILE_DIR 完全隔离配置、衣橱、好友、热更槽位与单实例锁）；
 * - 内置本地 content-pack.verified.json（6 项特性 percent: 100），0 登录也能立即验全量功能。
 *
 * 用法：
 *   node scripts/local-real-app-preview.mjs --dry-run
 *   node scripts/local-real-app-preview.mjs --launch
 *   node scripts/local-real-app-preview.mjs --clean
 *
 * 可选参数：
 *   --profile-dir <dir>      隔离数据目录（默认 /tmp/momoyu-local-qa）
 *   --dist-dir <dir>         前端构建目录（默认 <repo>/dist）
 *   --app-bin <path>         真机可执行文件（默认 /Applications/Momoyu.app/Contents/MacOS/Momoyu）
 *   --native-version <ver>   原生壳版本号（默认自动读取 src-tauri/Cargo.toml 或 0.6.5）
 *   --slot-version <ver>     本地槽位版本名（默认 <nativeVersion>-hot.local1）
 *   --json                   以 JSON 输出结果摘要
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..');

export const DEFAULT_PROFILE_DIR = '/tmp/momoyu-local-qa';
export const DEFAULT_APP_BIN = '/Applications/Momoyu.app/Contents/MacOS/Momoyu';
export const DEFAULT_MANIFEST_DISABLED_URL = 'http://127.0.0.1:1/disabled';
export const MAX_SLOT_FILES = 512;
export const MAX_SLOT_BYTES = 24 * 1024 * 1024;

export const LOCAL_ROLLOUT_FEATURE_KEYS = [
  'comedy_v1',
  'music_stage',
  'photo_studio',
  'social_coop_v1',
  'desk_fx_v1',
];

const DEFAULT_FEATURE_LABELS = {
  comedy_v1: '活猫喜剧交互（狩猎大眼/狂甩赌气/多键后爪尾抽）',
  music_stage: '摸鱼演奏台（古典钢琴厅 / Party Time DJ）',
  photo_studio: '离线真猫照相馆 + 3:4 打工工牌',
  social_coop_v1: '双猫社交破冰（叠叠乐/拍立得/千击礼盒）',
  desk_fx_v1: '桌搭氛围（RGB流光/连击星/节日头饰/喝水提醒/柔化透明）',
};

export function detectNativeVersion(repoRoot = REPO_ROOT) {
  try {
    const cargoToml = fs.readFileSync(path.join(repoRoot, 'src-tauri', 'Cargo.toml'), 'utf8');
    const match = cargoToml.match(/^\s*version\s*=\s*"([0-9]+\.[0-9]+\.[0-9]+)"/m);
    if (match && match[1]) return match[1];
  } catch {
    // fallback below
  }
  return '0.6.5';
}

export function parseCliArgs(argv) {
  const nativeVersion = detectNativeVersion();
  const opts = {
    mode: '',
    profileDir: DEFAULT_PROFILE_DIR,
    distDir: path.join(REPO_ROOT, 'dist'),
    appBin: DEFAULT_APP_BIN,
    nativeVersion,
    slotVersion: '',
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.mode = 'dry-run';
    else if (arg === '--launch') opts.mode = 'launch';
    else if (arg === '--clean') opts.mode = 'clean';
    else if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--profile-dir') opts.profileDir = argv[++i] || '';
    else if (arg === '--dist-dir') opts.distDir = argv[++i] || '';
    else if (arg === '--app-bin') opts.appBin = argv[++i] || '';
    else if (arg === '--native-version') opts.nativeVersion = argv[++i] || '';
    else if (arg === '--slot-version') opts.slotVersion = argv[++i] || '';
    else throw new Error(`未知参数: ${arg}`);
  }

  if (!opts.mode && !opts.help) {
    opts.mode = 'dry-run';
  }
  if (!opts.slotVersion) {
    opts.slotVersion = `${opts.nativeVersion}-hot.local1`;
  }
  if (!opts.profileDir) throw new Error('--profile-dir 不能为空');
  if (!opts.distDir) throw new Error('--dist-dir 不能为空');
  if (!opts.nativeVersion) throw new Error('--native-version 不能为空');
  return opts;
}

export function assertSafeIsolatedProfileDir(profileDir) {
  const resolved = path.resolve(profileDir);
  const homeDir = path.resolve(os.homedir());
  const prodDataDir = path.join(homeDir, 'Library', 'Application Support', 'momoyu-pet');
  if (
    resolved === '/' ||
    resolved === homeDir ||
    resolved === prodDataDir ||
    resolved.startsWith(`${prodDataDir}${path.sep}`)
  ) {
    throw new Error(`安全阻断：禁止将隔离目录指向系统根目录或生产数据目录 (${resolved})`);
  }
  const tmpRoots = [
    path.resolve('/tmp'),
    path.resolve('/private/tmp'),
    path.resolve(os.tmpdir()),
  ];
  const inTmp = tmpRoots.some(
    (root) => resolved === root || resolved.startsWith(`${root}${path.sep}`),
  );
  if (!inTmp) {
    throw new Error(`安全阻断：本地测试目录必须位于临时目录下 (${resolved})`);
  }
  if (tmpRoots.includes(resolved)) {
    throw new Error(`安全阻断：禁止直接使用临时根目录本身 (${resolved})`);
  }
  return resolved;
}

export function buildLocalHotUpdateState({
  nativeVersion = '0.6.5',
  slotVersion = `${nativeVersion}-hot.local1`,
  contentPackVersion = '2026.12.19.local1',
} = {}) {
  return {
    activeVersion: slotVersion,
    activeNativeVersion: nativeVersion,
    previousGoodVersion: null,
    pendingVersion: slotVersion,
    pendingBootAttempts: 0,
    blacklistedVersions: [],
    webChannel: 'stable',
    contentPackVersion,
  };
}

export function buildLocalContentPack({
  repoRoot = REPO_ROOT,
  packVersion = '2026.12.19.local1',
  nowIso = new Date().toISOString(),
} = {}) {
  let baseFeatures = {};
  let defaultSalt = '2026-12-19';
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(repoRoot, 'config', 'rollout-config.json'), 'utf8'),
    );
    if (raw && typeof raw.defaultSalt === 'string' && raw.defaultSalt.trim()) {
      defaultSalt = raw.defaultSalt.trim();
    }
    if (raw && raw.features && typeof raw.features === 'object') {
      baseFeatures = raw.features;
    }
  } catch {
    // use defaults
  }

  const features = {};
  for (const key of LOCAL_ROLLOUT_FEATURE_KEYS) {
    const existing =
      baseFeatures && typeof baseFeatures[key] === 'object' && baseFeatures[key]
        ? baseFeatures[key]
        : {};
    features[key] = {
      label:
        typeof existing.label === 'string' && existing.label.trim()
          ? existing.label.trim()
          : DEFAULT_FEATURE_LABELS[key],
      enabled: true,
      killSwitch: false,
      percent: 100,
      salt:
        typeof existing.salt === 'string' && existing.salt.trim()
          ? existing.salt.trim()
          : defaultSalt,
      allowPetIds: Array.isArray(existing.allowPetIds) ? existing.allowPetIds : [],
      allowAnonIds: [],
      denyPetIds: [],
      denyAnonIds: [],
    };
  }

  return {
    packVersion,
    updatedAt: nowIso,
    banner: null,
    extraQuickReplies: ['喝杯冰美式?', '今天下班早!', '摸鱼接力中'],
    travelDestinations: [],
    pluginData: {
      rollout: {
        schemaVersion: 1,
        rolloutRevision: 999,
        updatedAt: nowIso,
        defaultSalt,
        features,
      },
    },
    storeProductId: null,
  };
}

function copyDirNoSymlinks(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  let fileCount = 0;
  let totalBytes = 0;

  const walk = (rel = '') => {
    const curSrc = rel ? path.join(srcDir, rel) : srcDir;
    const curDst = rel ? path.join(dstDir, rel) : dstDir;
    const entries = fs.readdirSync(curSrc, { withFileTypes: true });
    for (const ent of entries) {
      const nextRel = rel ? path.join(rel, ent.name) : ent.name;
      const srcPath = path.join(curSrc, ent.name);
      const dstPath = path.join(curDst, ent.name);
      if (ent.isSymbolicLink()) {
        throw new Error(`安全阻断：dist 包含符号链接，Rust gate::validate 会拒绝 (${nextRel})`);
      }
      if (ent.isDirectory()) {
        fs.mkdirSync(dstPath, { recursive: true });
        walk(nextRel);
      } else if (ent.isFile()) {
        const st = fs.statSync(srcPath);
        fs.copyFileSync(srcPath, dstPath);
        fileCount += 1;
        totalBytes += st.size;
      }
    }
  };
  walk();
  return { fileCount, totalBytes };
}

/**
 * Mirrors `src-tauri/src/hot_update/gate.rs::validate(&dir, &[])` so local preview
 * verifies slot integrity BEFORE launching the native binary.
 */
export function validateSlotDir(slotDir) {
  if (!fs.existsSync(slotDir) || fs.lstatSync(slotDir).isSymbolicLink() || !fs.statSync(slotDir).isDirectory()) {
    throw new Error(`热更新槽位缺失或为符号链接: ${slotDir}`);
  }
  const htmlRefRe = /\s(?:src|href)\s*=\s*["']?((?:\/|\.\/)?assets\/[^"'\s?#>]+)/gi;
  const jsRefRe = /\b(?:import|from)\s*["'](\.\/[^"'\s?#]+\.m?js)(?:[?#][^"']*)?["']/g;

  const queue = ['index.html', 'menu.html'];
  const seen = new Set();
  let totalBytes = 0;

  while (queue.length > 0) {
    const rawRel = queue.pop();
    const rel = rawRel.replace(/^\/+/, '').replace(/^\.\//, '');
    if (!rel || rel.includes('..') || rel.includes('\\')) {
      throw new Error(`非法槽位资源路径: ${rawRel}`);
    }
    if (seen.has(rel)) continue;
    seen.add(rel);

    const segments = rel.split('/').filter(Boolean);
    let walkPath = slotDir;
    for (const seg of segments) {
      walkPath = path.join(walkPath, seg);
      if (!fs.existsSync(walkPath)) {
        throw new Error(`热更新槽位缺少资源: ${rel}`);
      }
      if (fs.lstatSync(walkPath).isSymbolicLink()) {
        throw new Error(`热更新槽位资源不能为符号链接: ${rel}`);
      }
    }

    const st = fs.statSync(walkPath);
    if (!st.isFile() || st.size === 0) {
      throw new Error(`热更新槽位资源为空或非普通文件: ${rel}`);
    }
    totalBytes += st.size;
    if (seen.size > MAX_SLOT_FILES || totalBytes > MAX_SLOT_BYTES) {
      throw new Error(`热更新槽位超限: files=${seen.size}, bytes=${totalBytes}`);
    }

    const ext = path.extname(rel).toLowerCase();
    if (ext === '.html') {
      const content = fs.readFileSync(walkPath, 'utf8');
      htmlRefRe.lastIndex = 0;
      let m;
      while ((m = htmlRefRe.exec(content)) !== null) {
        const child = m[1].replace(/^\/+/, '').replace(/^\.\//, '');
        const joined = path.posix.normalize(path.posix.join(path.posix.dirname(rel), child));
        queue.push(joined);
      }
    } else if (ext === '.js' || ext === '.mjs') {
      const content = fs.readFileSync(walkPath, 'utf8');
      jsRefRe.lastIndex = 0;
      let m;
      while ((m = jsRefRe.exec(content)) !== null) {
        const child = m[1];
        const joined = path.posix.normalize(path.posix.join(path.posix.dirname(rel), child));
        queue.push(joined);
      }
    }
  }

  return {
    checkedFiles: seen.size,
    checkedBytes: totalBytes,
  };
}

export function prepareLocalPreviewEnv(opts) {
  const profileDir = assertSafeIsolatedProfileDir(opts.profileDir || DEFAULT_PROFILE_DIR);
  const distDir = path.resolve(opts.distDir || path.join(REPO_ROOT, 'dist'));
  const nativeVersion = opts.nativeVersion || detectNativeVersion();
  const slotVersion = opts.slotVersion || `${nativeVersion}-hot.local1`;

  if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
    throw new Error(`未找到 dist 构建目录 (${distDir})，请先执行 npm run build`);
  }
  for (const req of ['index.html', 'menu.html']) {
    const p = path.join(distDir, req);
    if (!fs.existsSync(p) || fs.statSync(p).size === 0) {
      throw new Error(`dist 目录缺少有效入口文件 ${req} (${distDir})，请先执行 npm run build`);
    }
  }

  const hotUpdateDir = path.join(profileDir, 'hot-update');
  const slotsDir = path.join(hotUpdateDir, 'slots');
  const slotDir = path.join(slotsDir, slotVersion);

  fs.mkdirSync(slotsDir, { recursive: true });
  if (fs.existsSync(slotDir)) {
    fs.rmSync(slotDir, { recursive: true, force: true });
  }

  const copied = copyDirNoSymlinks(distDir, slotDir);
  const validated = validateSlotDir(slotDir);

  const contentPackVersion = '2026.12.19.local1';
  const state = buildLocalHotUpdateState({ nativeVersion, slotVersion, contentPackVersion });
  const contentPack = buildLocalContentPack({ packVersion: contentPackVersion });

  const statePath = path.join(hotUpdateDir, 'state.json');
  const contentPackPath = path.join(hotUpdateDir, 'content-pack.verified.json');
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + '\n', 'utf8');
  fs.writeFileSync(contentPackPath, JSON.stringify(contentPack, null, 2) + '\n', 'utf8');

  const launchEnv = {
    MOMOYU_PROFILE_DIR: profileDir,
    MOMOYU_HOT_UPDATE_CHANNEL: 'stable',
    MOMOYU_HOT_UPDATE_MANIFEST_URL: DEFAULT_MANIFEST_DISABLED_URL,
    MOMOYU_HOT_UPDATE_DISABLE_REMOTE: '1',
  };

  return {
    ok: true,
    profileDir,
    distDir,
    hotUpdateDir,
    slotDir,
    statePath,
    contentPackPath,
    nativeVersion,
    slotVersion,
    copiedFiles: copied.fileCount,
    copiedBytes: copied.totalBytes,
    validatedFiles: validated.checkedFiles,
    validatedBytes: validated.checkedBytes,
    rolloutFeatureCount: Object.keys(contentPack.pluginData.rollout.features).length,
    launchEnv,
  };
}

export function cleanLocalPreviewEnv(profileDir = DEFAULT_PROFILE_DIR) {
  const safeDir = assertSafeIsolatedProfileDir(profileDir);
  const existed = fs.existsSync(safeDir);
  if (existed) {
    fs.rmSync(safeDir, { recursive: true, force: true });
  }
  return {
    ok: true,
    cleaned: existed,
    profileDir: safeDir,
  };
}

export function launchLocalPreviewApp(prepared, appBin = DEFAULT_APP_BIN) {
  if (!fs.existsSync(appBin)) {
    throw new Error(`未找到本机 Momoyu.app 可执行文件: ${appBin}`);
  }
  const child = spawn(appBin, ['--friends'], {
    env: {
      ...process.env,
      ...prepared.launchEnv,
    },
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
  return {
    pid: child.pid ?? null,
    appBin,
    args: ['--friends'],
    env: prepared.launchEnv,
  };
}

function printUsage() {
  console.log(`摸摸鱼本地真机隔离预览脚手架

用法：
  node scripts/local-real-app-preview.mjs --dry-run   # 仅构建隔离槽位并校验文件完整（不拉起应用）
  node scripts/local-real-app-preview.mjs --launch    # 准备隔离槽位并拉起 /Applications/Momoyu.app
  node scripts/local-real-app-preview.mjs --clean     # 清理 /tmp/momoyu-local-qa 测试目录

可选参数：
  --profile-dir <dir>      隔离数据目录（默认 /tmp/momoyu-local-qa）
  --dist-dir <dir>         前端构建目录（默认 <repo>/dist）
  --app-bin <path>         应用二进制路径（默认 /Applications/Momoyu.app/Contents/MacOS/Momoyu）
  --native-version <ver>   原生版本号（默认 0.6.5）
  --slot-version <ver>     槽位版本名（默认 0.6.5-hot.local1）
  --json                   输出 JSON 格式摘要`);
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    printUsage();
    return;
  }

  if (opts.mode === 'clean') {
    const res = cleanLocalPreviewEnv(opts.profileDir);
    if (opts.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(
        res.cleaned
          ? `[OK] 已清理本地真机测试目录：${res.profileDir}`
          : `[OK] 本地真机测试目录不存在，无需清理：${res.profileDir}`,
      );
    }
    return;
  }

  const prepared = prepareLocalPreviewEnv(opts);
  if (opts.mode === 'dry-run') {
    if (opts.json) {
      console.log(JSON.stringify({ mode: 'dry-run', ...prepared }, null, 2));
    } else {
      console.log(`[OK] 本地真机隔离槽位校验通过（dry-run，未拉起应用）`);
      console.log(`  隔离目录：${prepared.profileDir}`);
      console.log(`  热更槽位：${prepared.slotDir}（复制 ${prepared.copiedFiles} 个文件，闭合校验 ${prepared.validatedFiles} 个文件）`);
      console.log(`  状态文件：${prepared.statePath}`);
      console.log(`  灰度内容包：${prepared.contentPackPath}（${prepared.rolloutFeatureCount} 项特性 100% 开启）`);
      console.log(`  手动启动命令：`);
      console.log(
        `    MOMOYU_PROFILE_DIR=${prepared.profileDir} MOMOYU_HOT_UPDATE_CHANNEL=stable MOMOYU_HOT_UPDATE_MANIFEST_URL=${DEFAULT_MANIFEST_DISABLED_URL} ${opts.appBin} --friends`,
      );
    }
    return;
  }

  if (opts.mode === 'launch') {
    const launched = launchLocalPreviewApp(prepared, opts.appBin);
    if (opts.json) {
      console.log(JSON.stringify({ mode: 'launch', ...prepared, launched }, null, 2));
    } else {
      console.log(`[OK] 已以完全隔离模式拉起本地真机 Momoyu（PID=${launched.pid}）`);
      console.log(`  隔离目录：${prepared.profileDir}（零污染 ~/Library/Application Support/momoyu-pet）`);
      console.log(`  槽位版本：${prepared.slotVersion}`);
      console.log(`  测完清理：node scripts/local-real-app-preview.mjs --clean`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    main();
  } catch (err) {
    console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
