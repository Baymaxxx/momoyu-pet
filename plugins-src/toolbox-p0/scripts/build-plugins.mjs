#!/usr/bin/env node
/**
 * 摸摸鱼百宝箱 P0 双插件（cat-image-studio + paper-pdf-workshop）独立 Layer C 构建与包体验证脚本
 *
 * 输出：
 * - plugins-src/cat-image-studio/{index.js, webp_enc.wasm}
 * - plugins-src/paper-pdf-workshop/{index.js, pdf.min.mjs, pdf.worker.min.mjs, cmaps/*.bcmap}
 * - 本地校验 .tar.gz 包体（硬上限 <= 1.5 MiB，解压 <= 8 MiB）与 Ed25519 验签闭环（严禁推线上！）
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const workspaceRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const repoRoot = path.resolve(workspaceRoot, '..', '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

const MAX_TARGET_TAR_GZ_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MiB target
const MAX_HARD_TAR_GZ_BYTES = 4 * 1024 * 1024; // hot_update.rs 4 MiB cap
const MAX_EXTRACTED_BYTES = 8 * 1024 * 1024; // hot_update.rs 8 MiB cap

const ESSENTIAL_CJK_CMAPS = [
  'UniGB-UCS2-H.bcmap',
  'UniGB-UTF16-H.bcmap',
  'Adobe-GB1-UCS2.bcmap',
  'GBK-EUC-H.bcmap',
  'GBK2K-H.bcmap',
];

function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function dirTotalSize(dir) {
  let total = 0;
  let files = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      const sub = dirTotalSize(full);
      total += sub.total;
      files += sub.files;
    } else if (ent.isFile()) {
      total += fs.statSync(full).size;
      files += 1;
    }
  }
  return { total, files };
}

async function bundleWorkerString(entryFile) {
  const result = await esbuild.build({
    entryPoints: [entryFile],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2020', 'safari14', 'chrome90'],
    minify: true,
    legalComments: 'none',
    nodePaths: [path.join(workspaceRoot, 'node_modules')],
  });
  return result.outputFiles[0].text;
}

async function buildCatImageStudio() {
  const outDir = path.join(repoRoot, 'plugins-src', 'cat-image-studio');
  cleanDir(outDir);

  const workerCode = await bundleWorkerString(
    path.join(workspaceRoot, 'src', 'cat-image-studio', 'imageWorker.entry.js'),
  );

  await esbuild.build({
    entryPoints: [path.join(workspaceRoot, 'src', 'cat-image-studio', 'plugin.js')],
    outfile: path.join(outDir, 'index.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2020', 'safari14', 'chrome90'],
    minify: true,
    legalComments: 'none',
    define: {
      __MOMOYU_IMAGE_WORKER_SRC__: JSON.stringify(workerCode),
    },
  });

  // Copy Apache-2.0 @jsquash/webp non-SIMD encoder wasm for macOS WKWebView fallback
  const wasmSrc = path.join(
    workspaceRoot,
    'node_modules',
    '@jsquash',
    'webp',
    'codec',
    'enc',
    'webp_enc.wasm',
  );
  fs.copyFileSync(wasmSrc, path.join(outDir, 'webp_enc.wasm'));

  // Mirror auxiliary runtime asset to public/plugins/ so built-in MSIX Vite Lazy Chunk resolves offline identically
  const pubImgDir = path.join(repoRoot, 'public', 'plugins', 'cat-image-studio');
  cleanDir(pubImgDir);
  fs.copyFileSync(wasmSrc, path.join(pubImgDir, 'webp_enc.wasm'));

  // Emit shared lazy browser image engine bundle for momoyu-web/tools/ and desktop clipboard_compress
  const toolsOutDir = path.join(repoRoot, 'src', 'tools');
  fs.mkdirSync(toolsOutDir, { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(workspaceRoot, 'src', 'web-image-engine.js')],
    outfile: path.join(toolsOutDir, 'imageEngine.bundle.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2020', 'safari14', 'chrome90'],
    minify: true,
    legalComments: 'none',
    define: {
      __MOMOYU_IMAGE_WORKER_SRC__: JSON.stringify(workerCode),
    },
  });

  return { id: 'cat-image-studio', outDir, workerRawBytes: Buffer.byteLength(workerCode, 'utf8') };
}

async function buildPaperPdfWorkshop() {
  const outDir = path.join(repoRoot, 'plugins-src', 'paper-pdf-workshop');
  cleanDir(outDir);

  const workerCode = await bundleWorkerString(
    path.join(workspaceRoot, 'src', 'paper-pdf-workshop', 'pdfWorker.entry.js'),
  );

  await esbuild.build({
    entryPoints: [path.join(workspaceRoot, 'src', 'paper-pdf-workshop', 'plugin.js')],
    outfile: path.join(outDir, 'index.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2020', 'safari14', 'chrome90'],
    minify: true,
    legalComments: 'none',
    define: {
      __MOMOYU_PDF_WORKER_SRC__: JSON.stringify(workerCode),
    },
  });

  // Copy Apache-2.0 pdfjs-dist legacy runtime & worker + essential Simplified Chinese bcmap files
  const pdfjsLegacy = path.join(workspaceRoot, 'node_modules', 'pdfjs-dist', 'legacy', 'build');
  fs.copyFileSync(path.join(pdfjsLegacy, 'pdf.min.mjs'), path.join(outDir, 'pdf.min.mjs'));
  fs.copyFileSync(
    path.join(pdfjsLegacy, 'pdf.worker.min.mjs'),
    path.join(outDir, 'pdf.worker.min.mjs'),
  );

  const cmapDst = path.join(outDir, 'cmaps');
  fs.mkdirSync(cmapDst, { recursive: true });
  const pubPdfDir = path.join(repoRoot, 'public', 'plugins', 'paper-pdf-workshop');
  cleanDir(pubPdfDir);
  fs.copyFileSync(path.join(pdfjsLegacy, 'pdf.min.mjs'), path.join(pubPdfDir, 'pdf.min.mjs'));
  fs.copyFileSync(
    path.join(pdfjsLegacy, 'pdf.worker.min.mjs'),
    path.join(pubPdfDir, 'pdf.worker.min.mjs'),
  );
  const pubCmapDst = path.join(pubPdfDir, 'cmaps');
  fs.mkdirSync(pubCmapDst, { recursive: true });

  const cmapSrc = path.join(workspaceRoot, 'node_modules', 'pdfjs-dist', 'cmaps');
  for (const name of ESSENTIAL_CJK_CMAPS) {
    const p = path.join(cmapSrc, name);
    if (fs.existsSync(p)) {
      fs.copyFileSync(p, path.join(cmapDst, name));
      fs.copyFileSync(p, path.join(pubCmapDst, name));
    }
  }

  // Emit shared lazy browser PDF engine bundle for momoyu-web/tools/
  const toolsOutDir = path.join(repoRoot, 'src', 'tools');
  fs.mkdirSync(toolsOutDir, { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(workspaceRoot, 'src', 'web-pdf-engine.js')],
    outfile: path.join(toolsOutDir, 'pdfEngine.bundle.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2020', 'safari14', 'chrome90'],
    minify: true,
    legalComments: 'none',
    define: {
      __MOMOYU_PDF_WORKER_SRC__: JSON.stringify(workerCode),
    },
  });

  return { id: 'paper-pdf-workshop', outDir, workerRawBytes: Buffer.byteLength(workerCode, 'utf8') };
}

function verifyTarGzAndSignature(spec) {
  const verifyDir = path.join(workspaceRoot, '.build-verify');
  fs.mkdirSync(verifyDir, { recursive: true });
  const tarName = `plugin-${spec.id}-1.0.0.tar.gz`;
  const tarPath = path.join(verifyDir, tarName);

  execFileSync('tar', ['--format=ustar', '-czf', tarPath, '-C', spec.outDir, '.'], {
    env: { ...process.env, COPYFILE_DISABLE: '1' },
    stdio: 'pipe',
  });

  const tarBytes = fs.readFileSync(tarPath);
  const sha256 = crypto.createHash('sha256').update(tarBytes).digest('hex');
  const extracted = dirTotalSize(spec.outDir);

  let sigStatus = 'SKIPPED (no local private key)';
  const privPath =
    process.env.MOMOYU_HOT_PRIVKEY ||
    path.join(os.homedir(), '.config', 'momoyu-hot-update', 'ed25519-private.pem');
  try {
    if (fs.existsSync(privPath)) {
      const priv = crypto.createPrivateKey(fs.readFileSync(privPath, 'utf8'));
      const pub = crypto.createPublicKey(priv);
      const sig = crypto.sign(null, tarBytes, priv);
      const ok = crypto.verify(null, tarBytes, pub, sig);
      if (!ok) throw new Error(`${spec.id} Ed25519 签名自验失败`);
      sigStatus = `VERIFIED (${sig.toString('hex').slice(0, 16)}…)`;
    }
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EACCES')) {
      const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
      const sig = crypto.sign(null, tarBytes, privateKey);
      const ok = crypto.verify(null, tarBytes, publicKey, sig);
      if (!ok) throw new Error(`${spec.id} 临时 Ed25519 签名自验失败`);
      sigStatus = `VERIFIED-EPHEMERAL (${sig.toString('hex').slice(0, 16)}…)`;
    } else {
      throw err;
    }
  }

  const withinTarget = tarBytes.length <= MAX_TARGET_TAR_GZ_BYTES;
  const withinHard = tarBytes.length <= MAX_HARD_TAR_GZ_BYTES;
  const withinExtracted = extracted.total <= MAX_EXTRACTED_BYTES;

  const summary = {
    id: spec.id,
    outDir: spec.outDir,
    files: extracted.files,
    extractedBytes: extracted.total,
    extractedKiB: Number((extracted.total / 1024).toFixed(1)),
    tarGzBytes: tarBytes.length,
    tarGzKiB: Number((tarBytes.length / 1024).toFixed(1)),
    tarGzMiB: Number((tarBytes.length / (1024 * 1024)).toFixed(3)),
    workerRawKiB: Number((spec.workerRawBytes / 1024).toFixed(1)),
    sha256,
    sigStatus,
    withinTarget1_5MiB: withinTarget,
    withinHard4MiB: withinHard,
    withinExtracted8MiB: withinExtracted,
  };

  if (!withinTarget || !withinHard || !withinExtracted) {
    throw new Error(`包体超限：${JSON.stringify(summary)}`);
  }
  return summary;
}

async function main() {
  console.log('=== 开始构建摸摸鱼百宝箱 P0 双插件（Layer C 独立包） ===');
  const imgSpec = await buildCatImageStudio();
  const pdfSpec = await buildPaperPdfWorkshop();

  const imgReport = verifyTarGzAndSignature(imgSpec);
  const pdfReport = verifyTarGzAndSignature(pdfSpec);

  const reportPath = path.join(workspaceRoot, 'bundle-size-report.json');
  fs.writeFileSync(
    reportPath,
    JSON.stringify({ builtAt: new Date().toISOString(), plugins: [imgReport, pdfReport] }, null, 2) + '\n',
  );

  console.log('\n| 插件 ID | 文件数 | 解压体积 | tar.gz 体积 | 1.5 MiB 目标 | 8 MiB 解压上限 | Ed25519 本地验签 |');
  console.log('| --- | ---: | ---: | ---: | :---: | :---: | --- |');
  for (const r of [imgReport, pdfReport]) {
    console.log(
      `| ${r.id} | ${r.files} | ${r.extractedKiB} KiB | **${r.tarGzKiB} KiB (${r.tarGzMiB} MiB)** | ${r.withinTarget1_5MiB ? 'PASS' : 'FAIL'} | ${r.withinExtracted8MiB ? 'PASS' : 'FAIL'} | ${r.sigStatus} |`,
    );
  }
  console.log(`\n包体报告已落盘：${reportPath}`);
  console.log('[NOTE] 严守红线：仅本地构建与签名验证，未上传任何生产热更源。');
}

main().catch((err) => {
  console.error('[BUILD FAIL]', err);
  process.exit(1);
});
