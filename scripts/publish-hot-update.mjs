#!/usr/bin/env node
/**
 * 摸摸鱼 Momoyu 三层安全热更新与按需插件签名发布脚本
 *
 * 用法：
 *   # Layer A（纯数据内容包 + 百宝箱签名目录）
 *   node scripts/publish-hot-update.mjs --content-only
 *   # Layer B（全量自包含核心前端热修整包 — 硬禁止 --delta-baseline 裁剪）
 *   node scripts/publish-hot-update.mjs --bundle-version 0.6.4-hot.2 --min-native 0.6.2 --max-native 0.6.4 --primary momoyu-cn
 *   node scripts/publish-hot-update.mjs --promote-canary
 *   node scripts/publish-hot-update.mjs --channel stable --disable-versions 0.6.3-hot.1
 *   # Layer C（按需签名 OTA 插件包，如新增热更新玩法）
 *   node scripts/publish-hot-update.mjs --content-only --plugin-id travel-frog --plugin-dir dist-plugin-travel --plugin-version 1.1.0 --plugin-name "旅行小背包" --plugin-subtitle "给猫收拾行囊出门寄明信片"
 *
 * 签名私钥固定存放在本机仓库外：~/.config/momoyu-hot-update/ed25519-private.pem
 * 绝不提交到 Git 仓库。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { parseAst } from 'rollup/parseAst';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.resolve(process.env.MOMOYU_HOT_OUTPUT_DIR || path.join(repoRoot, 'dist-hot-update'));
const keyDir = path.join(os.homedir(), '.config', 'momoyu-hot-update');
const privPath = process.env.MOMOYU_HOT_PRIVKEY || path.join(keyDir, 'ed25519-private.pem');

// Must stay strictly aligned with src-tauri/src/hot_update.rs limits
export const MAX_TAR_GZ_BYTES = 12 * 1024 * 1024;
export const MAX_EXTRACTED_TOTAL_BYTES = 24 * 1024 * 1024;
export const MAX_EXTRACTED_FILES = 512;
export const FORBIDDEN_DELTA_CODE_EXTS = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.css']);
export const DEFAULT_ROLLOUT_CONFIG_PATH = path.join(repoRoot, 'config', 'rollout-config.json');
export const EXPECTED_ROLLOUT_FEATURE_KEYS = [
  'comedy_v1',
  'music_stage',
  'photo_studio',
  'social_coop_v1',
  'desk_fx_v1',
];
const ALLOWED_ROLLOUT_TOP_KEYS = new Set([
  'schemaVersion',
  'rolloutRevision',
  'updatedAt',
  'defaultSalt',
  'features',
]);
const ALLOWED_ROLLOUT_RULE_KEYS = new Set([
  'label',
  'enabled',
  'killSwitch',
  'percent',
  'salt',
  'allowPetIds',
  'allowAnonIds',
  'denyPetIds',
  'denyAnonIds',
]);

export function parseArgs(argv) {
  const opts = {
    channel: 'canary',
    primary: process.env.MOMOYU_UPDATE_PRIMARY || 'momoyu-cn',
    promoteCanary: false,
    disabledVersions: [],
    contentOnly: false,
    skipPlugins: false,
    rolloutFile: '',
    bundleVersion: '',
    minNative: '0.4.1',
    maxNative: '0.6.99',
    notes: '界面细节与互动体验优化',
    packVersion: '',
    deltaBaseline: '',
    storeProductId: null,
    pluginId: '',
    pluginDir: '',
    pluginVersion: '1.0.0',
    pluginName: '',
    pluginSubtitle: '',
    pluginBadge: '热更玩法',
    pluginIcon: 'spark',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (!['--promote-canary', '--content-only', '--skip-plugins', '--delta-baseline'].includes(a) &&
        (!argv[i + 1]?.trim() || argv[i + 1].startsWith('--'))) {
      throw new Error(`参数缺少值 ${a}`);
    }
    if (a === '--channel') opts.channel = argv[++i];
    else if (a === '--primary') opts.primary = argv[++i];
    else if (a === '--promote-canary') opts.promoteCanary = true;
    else if (a === '--disable-versions') {
      opts.disabledVersions = [...new Set((argv[++i] || '').split(',').map(v => v.trim()))];
    } else if (a === '--content-only') opts.contentOnly = true;
    else if (a === '--skip-plugins') opts.skipPlugins = true;
    else if (a === '--rollout-file') opts.rolloutFile = argv[++i] || '';
    else if (a === '--bundle-version') opts.bundleVersion = argv[++i] || '';
    else if (a === '--min-native') opts.minNative = argv[++i] || opts.minNative;
    else if (a === '--max-native') opts.maxNative = argv[++i] || opts.maxNative;
    else if (a === '--notes') opts.notes = argv[++i] || opts.notes;
    else if (a === '--pack-version') opts.packVersion = argv[++i] || '';
    else if (a === '--delta-baseline') opts.deltaBaseline = argv[++i] || '__PASSED_EMPTY__';
    else if (a === '--store-product-id') opts.storeProductId = argv[++i] || null;
    else if (a === '--plugin-id') opts.pluginId = argv[++i] || '';
    else if (a === '--plugin-dir') opts.pluginDir = argv[++i] || '';
    else if (a === '--plugin-version') opts.pluginVersion = argv[++i] || opts.pluginVersion;
    else if (a === '--plugin-name') opts.pluginName = argv[++i] || '';
    else if (a === '--plugin-subtitle') opts.pluginSubtitle = argv[++i] || '';
    else if (a === '--plugin-badge') opts.pluginBadge = argv[++i] || opts.pluginBadge;
    else if (a === '--plugin-icon') opts.pluginIcon = argv[++i] || opts.pluginIcon;
    else throw new Error(`未知参数 ${a}`);
  }
  if (!['canary', 'stable'].includes(opts.channel)) throw new Error('无效 --channel');
  if (!Object.hasOwn(sources, opts.primary)) throw new Error('无效 --primary');
  if (opts.promoteCanary && argv.length !== 1) throw new Error('--promote-canary 必须单独使用');
  if (opts.contentOnly && (opts.bundleVersion || opts.disabledVersions.length)) {
    throw new Error('--content-only 不允许同时修改 Layer B');
  }
  if (opts.packVersion && opts.packVersion !== 'auto') {
    validateVersion(opts.packVersion);
  }
  for (const version of [...opts.disabledVersions, ...(opts.bundleVersion ? [opts.bundleVersion] : [])]) {
    validateVersion(version);
  }
  return opts;
}

function validateVersion(version) {
  if (typeof version !== 'string' || !/^[a-zA-Z0-9][\w.-]{0,47}$/.test(version) || version.endsWith('.')) {
    throw new Error(`非法版本号 ${version}`);
  }
}

/**
 * Hard guard: Layer B core web hot-updates MUST NEVER strip HTML/JS/CSS via single-machine
 * `--delta-baseline`. GitHub Actions Windows/macOS builds produce different Rollup chunk hashes
 * from local machines; stripping chunks causes missing ES module imports and white-screen lockups.
 */
export function assertNoDeltaBaselineForWebBundle(opts) {
  if (!opts || opts.contentOnly || !opts.bundleVersion) return;
  if (opts.deltaBaseline) {
    throw new Error(
      `安全阻断：Layer B 热更新硬禁止使用 --delta-baseline（检测到参数 "${opts.deltaBaseline}"）。` +
        '跨平台/CI 构建的 Vite/Rollup chunk hash 与本地基线并不保证一致，裁剪 HTML/JS/CSS 会导致线上用户白屏卡死；' +
        '请去掉 --delta-baseline 直接打包全量自包含 dist/。',
    );
  }
}

export function isForbiddenDeltaAsset(relPath) {
  const ext = path.posix.extname(String(relPath || '').toLowerCase());
  return FORBIDDEN_DELTA_CODE_EXTS.has(ext);
}

function normalizeRefPath(baseDir, rawRef) {
  const clean = String(rawRef || '').trim().split('?')[0].split('#')[0];
  if (!clean) return null;
  if (/^(?:https?:|data:|mailto:|tel:|javascript:|blob:|#|\/\/)/i.test(clean)) return null;
  if (clean.includes('${')) return null;
  if (clean.startsWith('/')) {
    return path.posix.normalize(clean.replace(/^\/+/, ''));
  }
  return path.posix.normalize(baseDir ? path.posix.join(baseDir, clean) : clean);
}

export function extractStaticReferences(relPath, content) {
  const ext = path.posix.extname(relPath).toLowerCase();
  const baseDir = path.posix.dirname(relPath) === '.' ? '' : path.posix.dirname(relPath);
  const refs = new Set();

  if (ext === '.html' || ext === '.htm') {
    const attrRe = /\b(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/gi;
    let m;
    while ((m = attrRe.exec(content)) !== null) {
      const target = normalizeRefPath(baseDir, m[1] ?? m[2] ?? m[3]);
      if (target) refs.add(target);
    }
    for (const [, code] of content.matchAll(/<script\b[^>]*type=["']module["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      if (code.trim()) for (const ref of extractStaticReferences(relPath + '.js', code)) refs.add(ref);
    }
  } else if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
    // Parse actual imports (including comments, re-exports and literal templates).
    const stack = [parseAst(content)];
    while (stack.length) {
      const node = stack.pop();
      if (['ImportDeclaration', 'ImportExpression', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type)) {
        const source = node.source;
        const value = source?.type === 'TemplateLiteral' && !source.expressions.length
          ? source.quasis[0].value.cooked : source?.value;
        if (typeof value === 'string') {
          if (!/^\.{0,2}\/(?!\/)/.test(value)) throw new Error(`${relPath} 非包内模块引用 ${value}`);
          const target = normalizeRefPath(baseDir, value);
          if (target) refs.add(target);
        }
      }
      if (node.type === 'NewExpression' && node.callee.name === 'URL' &&
          node.arguments[1]?.object?.type === 'MetaProperty' &&
          typeof node.arguments[0]?.value === 'string') {
        const target = normalizeRefPath(baseDir, node.arguments[0].value);
        if (target && !target.endsWith('/')) refs.add(target);
      }
      for (const child of Object.values(node)) {
        if (Array.isArray(child)) {
          for (const item of child) if (item?.type) stack.push(item);
        } else if (child?.type) stack.push(child);
      }
    }

    // 2. Vite assets/* string literals (covers __vite__mapDeps arrays, modulepreload & asset URLs)
    let m;
    const viteAssetRe =
      /["'](\/?assets\/[^"'`\s?#]+?\.(?:js|mjs|cjs|css|json|wasm|webp|png|jpg|jpeg|svg|mp3|wav|ogg|glb|bcmap)(?:[?#][^"'`\s]*)?)["']/g;
    while ((m = viteAssetRe.exec(content)) !== null) {
      // The public Chanke renderer also lists upstream optional skins. Check
      // those against the shipped catalogue below, including computed URLs.
      if (relPath === 'chanke/renderer.js' && m[1] === 'assets/special/beagle-atlas.png') continue;
      // Remote on-demand fx-packs/v1/ CDN assets (loaded via FxAssetCache, never bundled into dist/)
      if (/^\/?assets\/(?:gag-[A-Za-z0-9._-]+\.webp|sfx_[A-Za-z0-9._-]+\.mp3)$/.test(m[1])) continue;
      const target = normalizeRefPath('', m[1].replace(/^\/+/, ''));
      if (target) refs.add(target);
    }

    // 3. Root-relative /chanke/* and /plugins/* static runtime files
    const rootRuntimeRe =
      /["'](\/(?:chanke|plugins)\/[A-Za-z0-9._/-]+?\.(?:js|mjs|cjs|css|json|wasm|webp|png|jpg|jpeg|svg|mp3|wav|ogg|glb|bcmap)(?:[?#][^"'`\s]*)?)["']/g;
    while ((m = rootRuntimeRe.exec(content)) !== null) {
      const target = normalizeRefPath('', m[1]);
      if (target) refs.add(target);
    }
  } else if (ext === '.css') {
    const cssUrlRe = /(?:url\(\s*["']?|@import\s*["'])([^"')]+)/gi;
    let m;
    while ((m = cssUrlRe.exec(content)) !== null) {
      const target = normalizeRefPath(baseDir, m[1]);
      if (target) refs.add(target);
    }
  }

  return Array.from(refs).sort();
}

/**
 * Validates that a Layer B bundle directory is 100% self-contained and safe for Rust `hot_update.rs`:
 * - Checks file count, total extracted bytes, no symlinks / illegal path characters / traversal
 * - Checks required HTML entries exist and are non-empty
 * - Parses ALL HTML/JS/MJS/CSS files and verifies EVERY referenced local asset exists in bundleDir
 */
export function validateBundleClosure(bundleDir, requiredFiles = ['index.html', 'menu.html']) {
  if (!fs.existsSync(bundleDir) || !fs.statSync(bundleDir).isDirectory()) {
    throw new Error(`热更新目录不存在：${bundleDir}`);
  }

  const fileMap = new Map();
  const caseFolded = new Set();
  let totalBytes = 0;

  const walk = (rel = '') => {
    const cur = rel ? path.join(bundleDir, rel) : bundleDir;
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const nextRel = rel ? `${rel}/${ent.name}` : ent.name;
      const full = path.join(bundleDir, nextRel);
      if (ent.isSymbolicLink()) {
        throw new Error(`安全阻断：热更新包包含符号链接 ${nextRel}`);
      }
      if (/[\\:\x00-\x1f<>"|?*]/.test(ent.name) || /[. ]$/.test(ent.name) || ent.name.trim() !== ent.name ||
          /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(ent.name) || caseFolded.has(nextRel.toLowerCase())) {
        throw new Error(`安全阻断：热更新包包含非法路径 ${nextRel}`);
      }
      caseFolded.add(nextRel.toLowerCase());
      if (ent.isDirectory()) {
        walk(nextRel);
      } else if (ent.isFile()) {
        const st = fs.statSync(full);
        if (st.nlink > 1) throw new Error(`安全阻断：热更新包包含硬链接 ${nextRel}`);
        fileMap.set(nextRel, { full, size: st.size });
        totalBytes += st.size;
      } else throw new Error(`安全阻断：热更新包包含特殊文件 ${nextRel}`);
    }
  };
  walk();

  if (fileMap.size === 0) {
    throw new Error('热更新目录为空，拒绝打包');
  }
  if (fileMap.size > MAX_EXTRACTED_FILES) {
    throw new Error(
      `安全阻断：热更新文件数 ${fileMap.size} 超过 Rust 解包上限 ${MAX_EXTRACTED_FILES}`,
    );
  }
  if (totalBytes > MAX_EXTRACTED_TOTAL_BYTES) {
    throw new Error(
      `安全阻断：热更新解压体积 ${(totalBytes / (1024 * 1024)).toFixed(2)} MiB 超过上限 ${(MAX_EXTRACTED_TOTAL_BYTES / (1024 * 1024)).toFixed(0)} MiB`,
    );
  }

  for (const req of requiredFiles) {
    const cleanReq = String(req).replace(/^\/+/, '');
    const entry = fileMap.get(cleanReq);
    if (!entry || entry.size === 0) {
      throw new Error(`安全阻断：热更新包缺少关键入口文件或文件为空：${cleanReq}`);
    }
  }

  const missing = [];
  let checkedRefs = 0;
  for (const [rel, meta] of fileMap.entries()) {
    const ext = path.posix.extname(rel).toLowerCase();
    if (!FORBIDDEN_DELTA_CODE_EXTS.has(ext) && rel !== 'chanke/skins.json') continue;
    const text = fs.readFileSync(meta.full, 'utf8');
    const refs = extractStaticReferences(rel, text);
    if (rel === 'chanke/renderer.js') refs.push('chanke/skins.json');
    if (rel === 'chanke/skins.json') {
      for (const { skin } of JSON.parse(text)) {
        const style = skin?.renderStyle;
        if (style === 'beagle') refs.push('assets/special/beagle-atlas.png');
        if (style === 'damiao' || style === 'naimi') {
          refs.push(`assets/special/${style}.png`, `assets/special/${style}-body.png`);
        }
      }
    }
    for (const target of refs) {
      checkedRefs += 1;
      if (!fileMap.has(target)) {
        missing.push({ source: rel, target });
      }
    }
  }

  if (missing.length > 0) {
    const preview = missing
      .slice(0, 20)
      .map((item) => `  - ${item.source} -> 缺失 ${item.target}`)
      .join('\n');
    const more = missing.length > 20 ? `\n  ... 及另外 ${missing.length - 20} 处缺失` : '';
    throw new Error(
      `静态引用闭合校验失败（共 ${missing.length} 处引用缺失，已阻断热更签发）：\n${preview}${more}`,
    );
  }

  return {
    fileCount: fileMap.size,
    totalBytes,
    checkedRefs,
    files: Array.from(fileMap.keys()).sort(),
  };
}

export function validateTarGzArchive(tarPath, expectedFiles) {
  const tarBytes = fs.readFileSync(tarPath);
  if (tarBytes.length > MAX_TAR_GZ_BYTES) {
    throw new Error(
      `安全阻断：热更新压缩包 ${(tarBytes.length / (1024 * 1024)).toFixed(2)} MiB 超过 Rust 12 MiB 上限`,
    );
  }
  // The native decoder caps the entire tar stream including headers and padding.
  const raw = gunzipSync(tarBytes, { maxOutputLength: MAX_EXTRACTED_TOTAL_BYTES });
  const listing = execFileSync('tar', ['-tf', '-'], { input: raw, encoding: 'utf8' });
  const archiveFiles = new Set(
    listing
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/^\.\//, ''))
      .filter((line) => line && !line.endsWith('/')),
  );
  const missingInTar = expectedFiles.filter((f) => !archiveFiles.has(f));
  if (missingInTar.length > 0 || archiveFiles.size !== expectedFiles.length) {
    throw new Error(
      `归档完整性校验失败：tar.gz 缺失 ${missingInTar.length} 个文件（示例：${missingInTar.slice(0, 5).join(', ')}）`,
    );
  }
  return { sizeBytes: tarBytes.length, archiveFileCount: archiveFiles.size, tarBytes };
}

function loadPrivateKey() {
  if (!fs.existsSync(privPath)) {
    throw new Error(`找不到热更新签名私钥：${privPath}`);
  }
  const pem = fs.readFileSync(privPath, 'utf8');
  return crypto.createPrivateKey(pem);
}

function signEnvelope(privateKey, payloadObj) {
  const payloadBytes = Buffer.from(JSON.stringify(payloadObj), 'utf8');
  const sig = crypto.sign(null, payloadBytes, privateKey);
  return {
    schemaVersion: 1,
    payloadBase64: payloadBytes.toString('base64'),
    signatureHex: sig.toString('hex'),
  };
}

const sources = {
  'momoyu-cn': 'https://momoyu.dianmm.site/hot-update/',
  edgeone: 'https://lingjidan.cn/hot-update/',
  shanghai: 'https://www.dianmm.site/momoyu/hot-update/',
};
function archiveFallbacks(primary, name) {
  return primary === 'momoyu-cn' ? [] : [sources[primary === 'shanghai' ? 'edgeone' : 'shanghai'] + name];
}
const requiredFiles = ['index.html', 'menu.html'];
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function verifySignature(key, bytes, hex) {
  if (key.asymmetricKeyType !== 'ed25519' || !/^[a-f0-9]{128}$/i.test(hex) ||
      !crypto.verify(null, bytes, key, Buffer.from(hex, 'hex'))) {
    throw new Error('Ed25519 验签失败');
  }
}

export function verifyManifest(raw, publicKey) {
  const envelope = JSON.parse(raw);
  if (envelope.schemaVersion !== 1) throw new Error('清单 schemaVersion 不兼容');
  const bytes = Buffer.from(envelope.payloadBase64, 'base64');
  // Buffer.from silently accepts junk that the Rust STANDARD decoder rejects.
  if (bytes.toString('base64') !== envelope.payloadBase64) throw new Error('清单 Base64 编码无效');
  verifySignature(publicKey, bytes, envelope.signatureHex);
  const payload = JSON.parse(bytes);
  validateVersion(payload.bundleVersion);
  if (typeof payload.minNativeVersion !== 'string' ||
      (payload.maxNativeVersion != null && typeof payload.maxNativeVersion !== 'string') ||
      !Array.isArray(payload.requiredFiles) || !requiredFiles.every(file => payload.requiredFiles.includes(file)) ||
      !payload.requiredFiles.every(file => typeof file === 'string')) {
    throw new Error('清单版本或入口不兼容');
  }
  if (payload.disabledVersions !== undefined) {
    if (!Array.isArray(payload.disabledVersions)) throw new Error('无效 disabledVersions');
    payload.disabledVersions.forEach(validateVersion);
  }
  if (payload.tarGzUrl) {
    const name = archiveName(payload);
    const primary = Object.keys(sources).find(key => payload.tarGzUrl === sources[key] + name);
    const fallback = primary === 'shanghai' ? 'edgeone' : 'shanghai';
    if (!/^[a-f0-9]{128}$/i.test(payload.signatureHex) || !Array.isArray(payload.fallbackUrls) ||
        !primary || (!(primary === 'momoyu-cn' && payload.fallbackUrls.length === 0) &&
          (payload.fallbackUrls.length !== 1 || payload.fallbackUrls[0] !== sources[fallback] + name)) ||
        !Number.isSafeInteger(payload.sizeBytes) || payload.sizeBytes < 1 || payload.sizeBytes > MAX_TAR_GZ_BYTES ||
        !/^[a-f0-9]{64}$/.test(payload.sha256) || payload.disabledVersions?.includes(payload.bundleVersion)) {
      throw new Error('清单下载信息不合法或已熔断');
    }
  } else if (payload.tarGzUrl !== '' || payload.sizeBytes !== 0 || payload.sha256 !== '' || payload.signatureHex !== '') {
    throw new Error('无效空包清单');
  }
  return payload;
}

export function verifyArchive(bytes, payload, publicKey) {
  if (bytes.length !== payload.sizeBytes || sha256(bytes) !== payload.sha256) {
    throw new Error('归档长度或 SHA-256 不匹配');
  }
  verifySignature(publicKey, bytes, payload.signatureHex);
}

function archiveName(payload) {
  // Also accept the existing v0.6.2/v0.6.3 filename for emergency disable.
  const prefix = 'momoyu-web-' + payload.bundleVersion;
  if (payload.tarGzUrl.endsWith('/' + prefix + '.tar.gz')) return prefix + '.tar.gz';
  return prefix + '-' + payload.sha256.slice(0, 16) + '.tar.gz';
}

function atomicWrite(dest, data) {
  const tmp = dest + '.' + crypto.randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, data, { flag: 'wx' });
    fs.renameSync(tmp, dest);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// Keep A/C untouched during a web rollout. Channels share immutable archives only.
export function publishWeb(opts, privateKey, dir = outDir, dist = path.join(repoRoot, 'dist')) {
  assertNoDeltaBaselineForWebBundle(opts);
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('需要 Ed25519 密钥');
  const publicKey = crypto.createPublicKey(privateKey);
  fs.mkdirSync(dir, { recursive: true });
  const canary = path.join(dir, 'manifest-canary.json');
  const stable = path.join(dir, 'manifest.json');
  const dest = opts.channel === 'stable' ? stable : canary;
  const previousDisabled = file => fs.existsSync(file)
    ? verifyManifest(fs.readFileSync(file), publicKey).disabledVersions || [] : [];
  if (opts.promoteCanary) {
    const raw = fs.readFileSync(canary);
    const payload = verifyManifest(raw, publicKey);
    if (!payload.tarGzUrl) throw new Error('禁止晋升空包清单');
    if (previousDisabled(stable).some(v => !payload.disabledVersions?.includes(v))) {
      throw new Error('禁止晋升遗漏 stable 熔断记录的清单');
    }
    const bytes = fs.readFileSync(path.join(dir, archiveName(payload)));
    verifyArchive(bytes, payload, publicKey);
    atomicWrite(stable, raw);
    console.log('[OK] Canary 已复验签名及 SHA-256，原样晋升 manifest.json');
    return;
  }

  let payload;
  if (!opts.bundleVersion) {
    if (!opts.disabledVersions.length) throw new Error('请指定 --bundle-version 或 --disable-versions');
    payload = verifyManifest(fs.readFileSync(dest), publicKey);
    payload.disabledVersions = [...new Set([...(payload.disabledVersions || []), ...opts.disabledVersions])];
    // Old clients ignore the list. Stop offering a disabled download to them too.
    if (payload.disabledVersions.includes(payload.bundleVersion)) {
      Object.assign(payload, { tarGzUrl: '', fallbackUrls: [], signatureHex: '', sha256: '', sizeBytes: 0 });
    }
  } else {
    const disabledVersions = [...new Set([
      ...previousDisabled(stable), ...(dest === canary ? previousDisabled(canary) : []), ...opts.disabledVersions,
    ])];
    if (disabledVersions.includes(opts.bundleVersion)) throw new Error('禁止签发已熔断版本');
    const closure = validateBundleClosure(dist, requiredFiles);
    console.log('[OK] 全量闭合', closure.fileCount, '文件', closure.totalBytes, 'B', closure.checkedRefs, '引用，0 缺失');
    const raw = execFileSync('tar', ['--format=ustar', '-cf', '-', '-C', dist, '.'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
      maxBuffer: MAX_EXTRACTED_TOTAL_BYTES,
    });
    const bytes = gzipSync(raw, { level: 9 });
    const digest = sha256(bytes);
    const name = 'momoyu-web-' + opts.bundleVersion + '-' + digest.slice(0, 16) + '.tar.gz';
    const tarPath = path.join(dir, name);
    const tmp = tarPath + '.' + crypto.randomUUID() + '.tmp';
    try {
      fs.writeFileSync(tmp, bytes, { flag: 'wx' });
      validateTarGzArchive(tmp, closure.files);
      if (fs.existsSync(tarPath)) {
        if (!fs.readFileSync(tarPath).equals(bytes)) throw new Error('归档文件名冲突');
      } else {
        fs.renameSync(tmp, tarPath);
      }
    } finally {
      fs.rmSync(tmp, { force: true });
    }
    payload = {
      bundleVersion: opts.bundleVersion,
      minNativeVersion: opts.minNative,
      maxNativeVersion: opts.maxNative,
      tarGzUrl: sources[opts.primary] + name,
      fallbackUrls: archiveFallbacks(opts.primary, name),
      sha256: digest,
      sizeBytes: bytes.length,
      signatureHex: crypto.sign(null, bytes, privateKey).toString('hex'),
      notes: opts.notes,
      requiredFiles,
      ...(disabledVersions.length ? { disabledVersions } : {}),
    };
    console.log('[OK]', name, bytes.length, 'B');
  }
  const raw = JSON.stringify(signEnvelope(privateKey, payload), null, 2) + '\n';
  verifyManifest(raw, publicKey);
  atomicWrite(dest, raw);
  console.log('[OK] 已签发', path.basename(dest));
}

function validateIdList(list, fieldName) {
  if (!Array.isArray(list)) {
    throw new Error(`灰度配置字段 ${fieldName} 必须是数组`);
  }
  const normalized = [];
  for (const rawItem of list) {
    if (typeof rawItem !== 'string') {
      throw new Error(`灰度配置字段 ${fieldName} 包含非字符串 ID`);
    }
    const clean = rawItem.trim().toUpperCase();
    if (!clean || !/^[A-Z0-9._:-]{1,64}$/.test(clean)) {
      throw new Error(`灰度配置字段 ${fieldName} 包含非法匿名 ID：${rawItem}`);
    }
    if (!normalized.includes(clean)) {
      normalized.push(clean);
    }
  }
  return normalized;
}

export function validateRolloutConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('灰度配置必须是 JSON 对象');
  }
  for (const k of Object.keys(raw)) {
    if (!ALLOWED_ROLLOUT_TOP_KEYS.has(k)) {
      throw new Error(`灰度配置包含不允许的顶层字段：${k}`);
    }
  }
  if (raw.schemaVersion !== 1) {
    throw new Error(`灰度配置 schemaVersion 必须为 1，当前为 ${raw.schemaVersion}`);
  }
  if (!Number.isInteger(raw.rolloutRevision) || raw.rolloutRevision < 1) {
    throw new Error(`灰度配置 rolloutRevision 必须为正整数，当前为 ${raw.rolloutRevision}`);
  }
  if (typeof raw.updatedAt !== 'string' || !raw.updatedAt.trim()) {
    throw new Error('灰度配置缺少合法 updatedAt');
  }
  if (typeof raw.defaultSalt !== 'string') {
    throw new Error('灰度配置缺少合法 defaultSalt');
  }
  if (!raw.features || typeof raw.features !== 'object' || Array.isArray(raw.features)) {
    throw new Error('灰度配置缺少 features 对象');
  }

  const featureKeys = Object.keys(raw.features);
  for (const k of featureKeys) {
    if (!EXPECTED_ROLLOUT_FEATURE_KEYS.includes(k)) {
      throw new Error(`灰度配置包含未知特性键：${k}`);
    }
  }
  const normalizedFeatures = {};
  for (const key of EXPECTED_ROLLOUT_FEATURE_KEYS) {
    const rule = raw.features[key];
    if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
      throw new Error(`灰度配置缺少必需特性规则：${key}`);
    }
    for (const rk of Object.keys(rule)) {
      if (!ALLOWED_ROLLOUT_RULE_KEYS.has(rk)) {
        throw new Error(`灰度规则 ${key} 包含不允许的字段：${rk}`);
      }
    }
    if (typeof rule.enabled !== 'boolean') {
      throw new Error(`灰度规则 ${key}.enabled 必须是布尔值`);
    }
    if (typeof rule.killSwitch !== 'boolean') {
      throw new Error(`灰度规则 ${key}.killSwitch 必须是布尔值`);
    }
    if (typeof rule.percent !== 'number' || !Number.isFinite(rule.percent) || rule.percent < 0 || rule.percent > 100) {
      throw new Error(`灰度规则 ${key}.percent 必须是 0..100 的数字`);
    }
    if (typeof rule.salt !== 'string') {
      throw new Error(`灰度规则 ${key}.salt 必须是字符串`);
    }
    const cleanRule = {
      ...(typeof rule.label === 'string' ? { label: rule.label } : {}),
      enabled: rule.enabled,
      killSwitch: rule.killSwitch,
      percent: rule.percent,
      salt: rule.salt.trim(),
      allowPetIds: validateIdList(rule.allowPetIds ?? [], `${key}.allowPetIds`),
      allowAnonIds: validateIdList(rule.allowAnonIds ?? [], `${key}.allowAnonIds`),
      denyPetIds: validateIdList(rule.denyPetIds ?? [], `${key}.denyPetIds`),
      ...(rule.denyAnonIds !== undefined
        ? { denyAnonIds: validateIdList(rule.denyAnonIds, `${key}.denyAnonIds`) }
        : {}),
    };
    normalizedFeatures[key] = cleanRule;
  }

  return {
    schemaVersion: 1,
    rolloutRevision: raw.rolloutRevision,
    updatedAt: raw.updatedAt.trim(),
    defaultSalt: raw.defaultSalt.trim(),
    features: normalizedFeatures,
  };
}

export function loadRolloutConfig(rolloutFilePath = '', required = false) {
  const absPath = rolloutFilePath
    ? path.resolve(rolloutFilePath)
    : DEFAULT_ROLLOUT_CONFIG_PATH;
  if (!fs.existsSync(absPath)) {
    if (required) {
      throw new Error(`找不到指定的灰度配置文件：${absPath}`);
    }
    return null;
  }
  const parsed = JSON.parse(fs.readFileSync(absPath, 'utf8'));
  return validateRolloutConfig(parsed);
}

export function readPackVersionFromEnvelopeFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (raw && typeof raw.payloadBase64 === 'string') {
      const payload = JSON.parse(Buffer.from(raw.payloadBase64, 'base64').toString('utf8'));
      return typeof payload?.packVersion === 'string' ? payload.packVersion.trim() : '';
    }
    return typeof raw?.packVersion === 'string' ? raw.packVersion.trim() : '';
  } catch {
    return '';
  }
}

export function resolveNextPackVersion(requested, existingVersionOrFile = '', nowDate = new Date()) {
  const nowIso = nowDate.toISOString();
  const today = nowIso.slice(0, 10).replace(/-/g, '.');
  const req = String(requested || '').trim();
  if (!req) {
    return `${today}.2`;
  }
  if (req !== 'auto') {
    validateVersion(req);
    return req;
  }
  let prev = '';
  if (existingVersionOrFile) {
    if (fs.existsSync(existingVersionOrFile) && fs.statSync(existingVersionOrFile).isFile()) {
      prev = readPackVersionFromEnvelopeFile(existingVersionOrFile);
    } else if (!existingVersionOrFile.includes(path.sep) && !existingVersionOrFile.includes('/')) {
      prev = String(existingVersionOrFile).trim();
    }
  }
  let next = `${today}.1`;
  const m = prev.match(/^(\d{4}\.\d{2}\.\d{2})\.(\d+)$/);
  if (m) {
    const prevDate = m[1];
    const prevSeq = Number(m[2]);
    if (prevDate === today) {
      next = `${today}.${prevSeq + 1}`;
    } else if (prevDate > today) {
      next = `${prevDate}.${prevSeq + 1}`;
    } else {
      next = `${today}.1`;
    }
  } else if (prev === next) {
    next = `${today}.2`;
  }
  validateVersion(next);
  return next;
}

const DEFAULT_TRAVEL_DESTINATIONS = [
  {
    id: 'kyoto-bamboo',
    city: '岚山竹径',
    title: '竹林茶寮歇脚',
    caption: '竹叶沙沙响得像敲青轴，我蜷在茶寮木檐下打了个盹，顺手夹了一片带露水的青竹书签回来。',
    souvenir: '青竹书签',
    palette: ['#e9f0e4', '#5c7c58'],
  },
  {
    id: 'shanghai-wukang',
    city: '梧桐街角',
    title: '暖阳咖啡馆晒太阳',
    caption: '梧桐树影落满窗台，我偷闻了一口肉桂拿铁，顺便替你在转角邮筒寄回一张暖纸明信片。',
    souvenir: '肉桂邮票',
    palette: ['#f8eadc', '#d5743c'],
  },
  {
    id: 'dali-erhai',
    city: '洱海风岸',
    title: '吹着海风发呆看云',
    caption: '海风把胡须吹得直晃，我蹲在岸边看了一下午云，顺便帮你捡了枚贝壳带回工位。',
    souvenir: '海风贝壳',
    palette: ['#e4eff5', '#3d7999'],
  },
  {
    id: 'kamakura-tram',
    city: '海街电车站',
    title: '等一班绿皮电车',
    caption: '阳光把海面晒成碎金子，我蹲在海边栏杆上听电车叮叮当当，顺手拍了一卷胶片。',
    souvenir: '叮当车票',
    palette: ['#f6ede0', '#cc6b3d'],
  },
  {
    id: 'altay-cabin',
    city: '阿勒泰木屋',
    title: '松林壁炉烤小鱼干',
    caption: '山谷里只有柴火噼啪响和软绵绵的云朵，我烤香了小鱼干，还捡了一枚松果塞进背包。',
    souvenir: '松果徽章',
    palette: ['#efe8dc', '#8a5a36'],
  },
];

export function buildContentPackPayload({
  packVersion,
  nowIso,
  storeProductId = null,
  rolloutConfig = null,
}) {
  const pluginData = {
    'travel-frog': {
      destinations: DEFAULT_TRAVEL_DESTINATIONS,
    },
  };
  if (rolloutConfig) {
    pluginData.rollout = rolloutConfig;
  }
  return {
    packVersion,
    updatedAt: nowIso,
    banner: null,
    extraQuickReplies: ['喝杯冰美式?', '今天下班早!', '摸鱼接力中'],
    travelDestinations: DEFAULT_TRAVEL_DESTINATIONS,
    pluginData,
    storeProductId,
  };
}

export function publishContentPack(opts, privateKey, dir = outDir, extra = {}) {
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('需要 Ed25519 密钥');
  fs.mkdirSync(dir, { recursive: true });
  const nowDate = extra.nowDate || new Date();
  const nowIso = nowDate.toISOString();
  const dest = path.join(dir, 'content-pack.json');
  const baseline = extra.baselinePackVersion || dest;
  const packVersion = resolveNextPackVersion(opts.packVersion, baseline, nowDate);
  const rolloutConfig =
    extra.rolloutConfig !== undefined
      ? extra.rolloutConfig
      : loadRolloutConfig(opts.rolloutFile, Boolean(opts.rolloutFile));
  const contentPack = buildContentPackPayload({
    packVersion,
    nowIso,
    storeProductId: opts.storeProductId ?? null,
    rolloutConfig,
  });
  const contentEnvelope = signEnvelope(privateKey, contentPack);
  const raw = JSON.stringify(contentEnvelope, null, 2) + '\n';
  atomicWrite(dest, raw);
  return {
    packVersion,
    nowIso,
    rolloutConfig,
    contentPack,
    contentEnvelope,
    outputPath: dest,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  assertNoDeltaBaselineForWebBundle(opts);

  const privateKey = loadPrivateKey();
  if (!opts.contentOnly && !opts.pluginId) return publishWeb(opts, privateKey);
  if (opts.bundleVersion || opts.disabledVersions.length) throw new Error('请分开签发 Layer B 和插件');
  fs.mkdirSync(outDir, { recursive: true });

  const { packVersion, nowIso, rolloutConfig } = publishContentPack(opts, privateKey, outDir);
  const rolloutNote = rolloutConfig ? `, rolloutRev=${rolloutConfig.rolloutRevision}` : '';
  console.log(`[OK] 已生成签名内容包 content-pack.json (packVersion=${packVersion}${rolloutNote})`);

  if (opts.skipPlugins && !opts.pluginId) {
    console.log('[OK] 已按 --skip-plugins 跳过 Layer C 插件打包与 plugins-catalog.json 覆写');
    console.log(`[DONE] 产物已输出至 ${outDir}`);
    return;
  }


  // Layer C: On-Demand Signed Toolbox Catalog (`plugins-catalog.json`)
  const catalogPlugins = [
    {
      id: 'travel-frog',
      version: '1.0.0',
      name: '旅行小背包',
      subtitle: '给猫戴上小草帽悠闲采风，桌面保持活猫陪伴并随机寄回暖纸明信片与手信',
      badge: '新玩法',
      iconKey: 'backpack',
      minNativeVersion: '0.4.1',
      maxNativeVersion: null,
      delivery: 'builtin-lazy',
      entryPath: '',
      tarGzUrl: '',
      fallbackUrls: [],
      sha256: '',
      sizeBytes: 0,
      signatureHex: '',
      notes: '默认不开启，按需领取零负担',
    },
    {
      id: 'lunch-wheel',
      version: '1.0.0',
      name: '今天中午吃什么',
      subtitle: '治好打工人干饭选择困难：四类场景随心摇签，支持划掉忌口与添加楼下常吃小店',
      badge: '干饭神器',
      iconKey: 'lunch',
      minNativeVersion: '0.6.0',
      maxNativeVersion: null,
      delivery: 'builtin-lazy',
      entryPath: '',
      tarGzUrl: '',
      fallbackUrls: [],
      sha256: '',
      sizeBytes: 0,
      signatureHex: '',
      notes: 'v0.6.0 内置懒加载干饭签筒',
    },
    {
      id: 'focus-timer',
      version: '1.0.0',
      name: '番茄喝水钟',
      subtitle: '25 分钟戴耳机陪敲专注 + 45 分钟久坐喝水轻提醒与今日饮水计杯',
      badge: '轻工具',
      iconKey: 'timer',
      minNativeVersion: '0.4.1',
      maxNativeVersion: null,
      delivery: 'builtin-lazy',
      entryPath: '',
      tarGzUrl: '',
      fallbackUrls: [],
      sha256: '',
      sizeBytes: 0,
      signatureHex: '',
      notes: '从默认首页收敛至百宝箱按需领取',
    },
  ];

  function packAndRegisterOtaPlugin(spec) {
    const absPluginDir = path.resolve(repoRoot, spec.dir);
    if (!fs.existsSync(path.join(absPluginDir, 'index.js'))) {
      throw new Error(`插件目录缺少 index.js：${absPluginDir}`);
    }
    const tarName = `plugin-${spec.id}-${spec.version}.tar.gz`;
    const tarPath = path.join(outDir, tarName);
    execFileSync('tar', ['--format=ustar', '-czf', tarPath, '-C', absPluginDir, '.'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
      stdio: 'inherit',
    });
    const tarBytes = fs.readFileSync(tarPath);
    const sha256 = crypto.createHash('sha256').update(tarBytes).digest('hex');
    const tarSigHex = crypto.sign(null, tarBytes, privateKey).toString('hex');

    const otaEntry = {
      id: spec.id,
      version: spec.version,
      name: spec.name || spec.id,
      subtitle: spec.subtitle || '按需签名热更新扩展玩法',
      badge: spec.badge || '热更玩法',
      iconKey: spec.iconKey || 'spark',
      minNativeVersion: spec.minNativeVersion || opts.minNative,
      maxNativeVersion: null,
      delivery: 'signed-ota',
      entryPath: `/plugins/${spec.id}/index.js`,
      tarGzUrl: sources[opts.primary] + tarName,
      fallbackUrls: archiveFallbacks(opts.primary, tarName),
      sha256,
      sizeBytes: tarBytes.length,
      signatureHex: tarSigHex,
      notes: spec.notes || opts.notes,
    };
    const existingIdx = catalogPlugins.findIndex((p) => p.id === spec.id);
    if (existingIdx >= 0) catalogPlugins[existingIdx] = otaEntry;
    else catalogPlugins.push(otaEntry);
    console.log(
      `[OK] 已打包并签名独立插件 ${tarName} (${(tarBytes.length / 1024).toFixed(1)} KiB, sha256=${sha256.slice(0, 12)}…)`,
    );
  }

  // Auto-discover official cloud plugins declared in plugins-src/catalog.json
  const catalogConfigPath = path.join(repoRoot, 'plugins-src', 'catalog.json');
  if (fs.existsSync(catalogConfigPath)) {
    const list = JSON.parse(fs.readFileSync(catalogConfigPath, 'utf8'));
    if (Array.isArray(list)) {
      for (const spec of list) {
        if (spec && spec.id && spec.dir && spec.version) {
          packAndRegisterOtaPlugin(spec);
        }
      }
    }
  }

  if (opts.pluginId && opts.pluginDir) {
    packAndRegisterOtaPlugin({
      id: opts.pluginId,
      dir: opts.pluginDir,
      version: opts.pluginVersion,
      name: opts.pluginName,
      subtitle: opts.pluginSubtitle,
      badge: opts.pluginBadge,
      iconKey: opts.pluginIcon,
      minNativeVersion: opts.minNative,
      notes: opts.notes,
    });
  }

  const catalogEnvelope = signEnvelope(privateKey, {
    catalogVersion: packVersion,
    updatedAt: nowIso,
    plugins: catalogPlugins,
  });
  fs.writeFileSync(
    path.join(outDir, 'plugins-catalog.json'),
    JSON.stringify(catalogEnvelope, null, 2) + '\n',
  );
  console.log(`[OK] 已生成签名插件目录 plugins-catalog.json (${catalogPlugins.length} 项)`);
  console.log(`[DONE] 产物已输出至 ${outDir}`);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main();
}
