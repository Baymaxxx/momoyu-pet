#!/usr/bin/env node
/**
 * 摸摸鱼 Momoyu 三层安全热更新与按需插件签名发布脚本
 *
 * 用法：
 *   # Layer A（纯数据内容包 + 百宝箱签名目录）
 *   node scripts/publish-hot-update.mjs --content-only
 *   # Layer B（全量自包含核心前端热修整包 — 硬禁止 --delta-baseline 裁剪）
 *   node scripts/publish-hot-update.mjs --bundle-version 0.6.2-hot.2 --min-native 0.6.2 --max-native 0.6.2 --notes "全量修复包"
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const outDir = path.join(repoRoot, 'dist-hot-update');
const keyDir = path.join(os.homedir(), '.config', 'momoyu-hot-update');
const privPath = process.env.MOMOYU_HOT_PRIVKEY || path.join(keyDir, 'ed25519-private.pem');

// Must stay strictly aligned with src-tauri/src/hot_update.rs limits
export const MAX_TAR_GZ_BYTES = 12 * 1024 * 1024;
export const MAX_EXTRACTED_TOTAL_BYTES = 24 * 1024 * 1024;
export const MAX_EXTRACTED_FILES = 512;
export const FORBIDDEN_DELTA_CODE_EXTS = new Set(['.html', '.htm', '.js', '.mjs', '.cjs', '.css']);

export function parseArgs(argv) {
  const opts = {
    contentOnly: false,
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
    if (a === '--content-only') opts.contentOnly = true;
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
  }
  return opts;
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
    const attrRe = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
    let m;
    while ((m = attrRe.exec(content)) !== null) {
      const target = normalizeRefPath(baseDir, m[1]);
      if (target) refs.add(target);
    }
  } else if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
    // 1. Static/dynamic relative imports & re-exports (from "./x.js", import("./x.js"), import "./x.js")
    const relImportRe =
      /(?:from\s*|import\s*\(\s*|import\s*)["'](\.\.?\/[^"'`\s?#]+?\.(?:js|mjs|cjs|css|json|wasm|webp|png|jpg|jpeg|svg|mp3|wav|ogg|glb|bcmap)(?:[?#][^"'`\s]*)?)["']/g;
    let m;
    while ((m = relImportRe.exec(content)) !== null) {
      const target = normalizeRefPath(baseDir, m[1]);
      if (target) refs.add(target);
    }

    // 2. Flat Vite assets/* string literals (covers __vite__mapDeps arrays, modulepreload & asset URLs)
    const viteAssetRe =
      /["'](\/?assets\/[^/"'`\s?#]+?\.(?:js|mjs|cjs|css|json|wasm|webp|png|jpg|jpeg|svg|mp3|wav|ogg|glb|bcmap)(?:[?#][^"'`\s]*)?)["']/g;
    while ((m = viteAssetRe.exec(content)) !== null) {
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
    const cssUrlRe = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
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
  let totalBytes = 0;

  const walk = (rel = '') => {
    const cur = rel ? path.join(bundleDir, rel) : bundleDir;
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const nextRel = rel ? `${rel}/${ent.name}` : ent.name;
      const full = path.join(bundleDir, nextRel);
      if (ent.isSymbolicLink()) {
        throw new Error(`安全阻断：热更新包包含符号链接 ${nextRel}`);
      }
      if (nextRel.includes('\\') || nextRel.includes(':') || nextRel.split('/').includes('..')) {
        throw new Error(`安全阻断：热更新包包含非法路径 ${nextRel}`);
      }
      if (ent.isDirectory()) {
        walk(nextRel);
      } else if (ent.isFile()) {
        const st = fs.statSync(full);
        fileMap.set(nextRel, { full, size: st.size });
        totalBytes += st.size;
      }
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
    if (!FORBIDDEN_DELTA_CODE_EXTS.has(ext)) continue;
    const text = fs.readFileSync(meta.full, 'utf8');
    const refs = extractStaticReferences(rel, text);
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
  const listing = execFileSync('tar', ['-tzf', tarPath], { encoding: 'utf8' });
  const archiveFiles = new Set(
    listing
      .split(/\r?\n/)
      .map((line) => line.trim().replace(/^\.\//, ''))
      .filter((line) => line && !line.endsWith('/')),
  );
  const missingInTar = expectedFiles.filter((f) => !archiveFiles.has(f));
  if (missingInTar.length > 0) {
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

function main() {
  const opts = parseArgs(process.argv.slice(2));
  assertNoDeltaBaselineForWebBundle(opts);

  const privateKey = loadPrivateKey();
  fs.mkdirSync(outDir, { recursive: true });

  const nowIso = new Date().toISOString();
  const packVersion = opts.packVersion || `${nowIso.slice(0, 10).replace(/-/g, '.')}.2`;

  const travelDestinations = [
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

  // Layer A: 100% Store-Compliant Pure-Data Content Pack (generic pluginData + legacy travelDestinations)
  const contentPack = {
    packVersion,
    updatedAt: nowIso,
    banner: null,
    extraQuickReplies: ['喝杯冰美式?', '今天下班早!', '摸鱼接力中'],
    travelDestinations,
    pluginData: {
      'travel-frog': {
        destinations: travelDestinations,
      },
    },
    storeProductId: opts.storeProductId,
  };

  const contentEnvelope = signEnvelope(privateKey, contentPack);
  fs.writeFileSync(
    path.join(outDir, 'content-pack.json'),
    JSON.stringify(contentEnvelope, null, 2) + '\n',
  );
  console.log(`[OK] 已生成签名内容包 content-pack.json (packVersion=${packVersion})`);

  // Layer B: Core Frontend Signed Web Bundle OTA (Direct Download Mac / Win only — ALWAYS full self-contained dist/)
  let manifestPayload;
  if (opts.contentOnly || !opts.bundleVersion) {
    manifestPayload = {
      bundleVersion: opts.minNative,
      minNativeVersion: opts.minNative,
      maxNativeVersion: opts.maxNative,
      tarGzUrl: '',
      fallbackUrls: [],
      sha256: '',
      sizeBytes: 0,
      signatureHex: '',
      notes: '当前为基线版本，暂无增量核心热修包',
      requiredFiles: ['index.html', 'menu.html'],
    };
    console.log(`[OK] 已生成基线清单 manifest.json (minNative=${opts.minNative})`);
  } else {
    const distDir = path.join(repoRoot, 'dist');
    const requiredFiles = ['index.html', 'menu.html'];
    const closure = validateBundleClosure(distDir, requiredFiles);
    console.log(
      `[OK] 静态引用闭合校验通过：${closure.fileCount} 文件 / ${(closure.totalBytes / (1024 * 1024)).toFixed(2)} MiB / 核验 ${closure.checkedRefs} 条静态引用 (0 缺失)`,
    );

    const tarName = `momoyu-web-${opts.bundleVersion}.tar.gz`;
    const tarPath = path.join(outDir, tarName);
    execFileSync('tar', ['--format=ustar', '-czf', tarPath, '-C', distDir, '.'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
      stdio: 'inherit',
    });

    const { tarBytes, archiveFileCount } = validateTarGzArchive(tarPath, closure.files);
    const sha256 = crypto.createHash('sha256').update(tarBytes).digest('hex');
    const tarSigHex = crypto.sign(null, tarBytes, privateKey).toString('hex');

    manifestPayload = {
      bundleVersion: opts.bundleVersion,
      minNativeVersion: opts.minNative,
      maxNativeVersion: opts.maxNative,
      tarGzUrl: `https://www.dianmm.site/momoyu/hot-update/${tarName}`,
      fallbackUrls: [`https://lingjidan.cn/hot-update/${tarName}`],
      sha256,
      sizeBytes: tarBytes.length,
      signatureHex: tarSigHex,
      notes: opts.notes,
      requiredFiles,
    };
    console.log(
      `[OK] 已打包并签名全量自包含 ${tarName} (${archiveFileCount} 文件, ${(tarBytes.length / (1024 * 1024)).toFixed(2)} MiB / ${tarBytes.length} B, sha256=${sha256.slice(0, 12)}…)`,
    );
  }

  const manifestEnvelope = signEnvelope(privateKey, manifestPayload);
  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(manifestEnvelope, null, 2) + '\n',
  );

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
      tarGzUrl: `https://www.dianmm.site/momoyu/hot-update/${tarName}`,
      fallbackUrls: [`https://lingjidan.cn/hot-update/${tarName}`],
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
