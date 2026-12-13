#!/usr/bin/env node
/**
 * 摸摸鱼 Momoyu 双层安全热更新签名发布脚本
 *
 * 用法：
 *   node scripts/publish-hot-update.mjs --content-only
 *   node scripts/publish-hot-update.mjs --bundle-version 0.4.1-hot.1 --min-native 0.4.1 --notes "新增旅行明信片"
 *
 * 签名私钥固定存放在本机仓库外：~/.config/momoyu-hot-update/ed25519-private.pem
 * 绝不提交到 Git 仓库。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.join(repoRoot, 'dist-hot-update');
const keyDir = path.join(os.homedir(), '.config', 'momoyu-hot-update');
const privPath = process.env.MOMOYU_HOT_PRIVKEY || path.join(keyDir, 'ed25519-private.pem');

function parseArgs(argv) {
  const opts = {
    contentOnly: false,
    bundleVersion: '',
    minNative: '0.4.1',
    maxNative: '0.4.99',
    notes: '界面细节与互动体验优化',
    packVersion: '',
    storeProductId: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--content-only') opts.contentOnly = true;
    else if (a === '--bundle-version') opts.bundleVersion = argv[++i] || '';
    else if (a === '--min-native') opts.minNative = argv[++i] || opts.minNative;
    else if (a === '--max-native') opts.maxNative = argv[++i] || opts.maxNative;
    else if (a === '--notes') opts.notes = argv[++i] || opts.notes;
    else if (a === '--pack-version') opts.packVersion = argv[++i] || '';
    else if (a === '--store-product-id') opts.storeProductId = argv[++i] || null;
  }
  return opts;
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

const opts = parseArgs(process.argv.slice(2));
const privateKey = loadPrivateKey();
fs.mkdirSync(outDir, { recursive: true });

const nowIso = new Date().toISOString();
const packVersion = opts.packVersion || `${nowIso.slice(0, 10).replace(/-/g, '.')}.1`;

// Layer A: 100% Store-Compliant Pure-Data Content Pack
const contentPack = {
  packVersion,
  updatedAt: nowIso,
  banner: null,
  extraQuickReplies: ['喝杯冰美式?', '今天下班早!', '摸鱼接力中'],
  travelDestinations: [
    {
      id: 'kyoto-bamboo',
      city: '岚山竹径',
      title: '小猫在竹林茶寮歇脚',
      caption: '帮你带回一片带露水的青竹书签，贴在工位屏边提神。',
      souvenir: '青竹书签',
    },
    {
      id: 'shanghai-wukang',
      city: '梧桐街角',
      title: '秋日暖阳咖啡馆晒太阳',
      caption: '在窗台偷闻了一口肉桂拿铁，顺便给搭子寄了一张暖纸明信片。',
      souvenir: '肉桂邮票',
    },
    {
      id: 'dali-erhai',
      city: '洱海风岸',
      title: '吹着海风发呆看云',
      caption: '提醒你：忙完这阵记得站起来喝口水、远眺 20 秒！',
      souvenir: '海风贝壳',
    },
  ],
  storeProductId: opts.storeProductId,
};

const contentEnvelope = signEnvelope(privateKey, contentPack);
fs.writeFileSync(
  path.join(outDir, 'content-pack.json'),
  JSON.stringify(contentEnvelope, null, 2) + '\n',
);
console.log(`[OK] 已生成签名内容包 content-pack.json (packVersion=${packVersion})`);

// Layer B: Full Signed Web Bundle OTA (for Direct Download Mac / Win; ignored on MSIX Store)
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
    notes: '当前为基线版本，暂无增量前端热更包',
    requiredFiles: ['index.html', 'menu.html'],
  };
  console.log(`[OK] 已生成基线清单 manifest.json (minNative=${opts.minNative})`);
} else {
  const distDir = path.join(repoRoot, 'dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('dist/index.html 不存在，请先执行 npm run build');
  }
  const tarName = `momoyu-web-${opts.bundleVersion}.tar.gz`;
  const tarPath = path.join(outDir, tarName);
  execFileSync('tar', ['--format=ustar', '-czf', tarPath, '-C', distDir, '.'], {
    env: { ...process.env, COPYFILE_DISABLE: '1' },
    stdio: 'inherit',
  });
  const tarBytes = fs.readFileSync(tarPath);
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
    requiredFiles: ['index.html', 'menu.html'],
  };
  console.log(
    `[OK] 已打包并签名 ${tarName} (${(tarBytes.length / 1024).toFixed(1)} KiB, sha256=${sha256.slice(0, 12)}…)`,
  );
}

const manifestEnvelope = signEnvelope(privateKey, manifestPayload);
fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  JSON.stringify(manifestEnvelope, null, 2) + '\n',
);
console.log(`[DONE] 产物已输出至 ${outDir}`);
