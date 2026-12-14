#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  assertNoDeltaBaselineForWebBundle,
  extractStaticReferences,
  isForbiddenDeltaAsset,
  parseArgs,
  validateBundleClosure,
  validateTarGzArchive,
} from './publish-hot-update.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('[test-hot-update-pack] Running hot-update closure & anti-delta-strip tests...');

test('hard-blocks --delta-baseline for Layer B web bundles (helper + CLI)', () => {
  const opts = parseArgs([
    '--bundle-version',
    '0.6.2-hot.2',
    '--min-native',
    '0.6.2',
    '--delta-baseline',
    'scripts/baselines/v0.6.2-assets.json',
  ]);
  assert.throws(
    () => assertNoDeltaBaselineForWebBundle(opts),
    /硬禁止使用 --delta-baseline/,
  );

  // Also verify CLI exits non-zero immediately before signing/packing
  let failed = false;
  try {
    execFileSync(
      process.execPath,
      [
        path.join(repoRoot, 'scripts', 'publish-hot-update.mjs'),
        '--bundle-version',
        '0.6.2-hot.99',
        '--delta-baseline',
        'scripts/baselines/v0.6.2-assets.json',
      ],
      { stdio: 'pipe', encoding: 'utf8' },
    );
  } catch (err) {
    failed = true;
    assert.match(String(err.stderr || err.message), /硬禁止使用 --delta-baseline/);
  }
  assert.equal(failed, true, 'CLI must exit non-zero when --delta-baseline is passed');

  for (const extFile of ['index.html', 'menu.html', 'assets/menu-abc.js', 'assets/menu-abc.css', 'plugins/p/pdf.min.mjs']) {
    assert.equal(isForbiddenDeltaAsset(extFile), true, `${extFile} must never be delta-stripped`);
  }
});

test('extractStaticReferences catches HTML scripts/links, JS relative imports, Vite mapDeps, and CSS urls', () => {
  const htmlRefs = extractStaticReferences(
    'menu.html',
    `<link rel="stylesheet" href="/assets/menu-DFiAsbhC.css">
     <script type="module" src="/assets/menu-gpf9WZRr.js"></script>
     <link rel="icon" href="data:image/svg+xml,<svg/>">
     <a href="https://lingjidan.cn/">home</a>`,
  );
  assert.deepEqual(htmlRefs, ['assets/menu-DFiAsbhC.css', 'assets/menu-gpf9WZRr.js']);

  const jsRefs = extractStaticReferences(
    'assets/menu-gpf9WZRr.js',
    `const m=["assets/travelFrogPlugin-CxCythXy.js","assets/core-BUhCcD2K.js"];
     import"./modulepreload-polyfill-B5Qt9EMX.js";
     import{a}from"./dropzoneHost-Bz2oQkm7.js";
     const p=()=>import("./paperPdfWorkshopPlugin-DQ8D_ak1.js");
     const w="/plugins/cat-image-studio/webp_enc.wasm";`,
  );
  assert.deepEqual(jsRefs, [
    'assets/core-BUhCcD2K.js',
    'assets/dropzoneHost-Bz2oQkm7.js',
    'assets/modulepreload-polyfill-B5Qt9EMX.js',
    'assets/paperPdfWorkshopPlugin-DQ8D_ak1.js',
    'assets/travelFrogPlugin-CxCythXy.js',
    'plugins/cat-image-studio/webp_enc.wasm',
  ]);

  const cssRefs = extractStaticReferences(
    'assets/menu-DFiAsbhC.css',
    `body{background:url(./paper-1234.webp)} .icon{mask:url('/assets/bell-5678.svg')} .x{background:url(data:image/png;base64,AAA)}`,
  );
  assert.deepEqual(cssRefs, ['assets/bell-5678.svg', 'assets/paper-1234.webp']);
});

test('validateBundleClosure blocks broken delta bundle mimicking 0.6.2-hot.1 incident', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-closure-bad-'));
  try {
    fs.mkdirSync(path.join(tmp, 'assets'), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, 'index.html'),
      '<script type="module" src="/assets/main-T3A_-f4B.js"></script>',
    );
    fs.writeFileSync(
      path.join(tmp, 'menu.html'),
      '<link rel="stylesheet" href="/assets/menu-DFiAsbhC.css"><script type="module" src="/assets/menu-gpf9WZRr.js"></script>',
    );
    fs.writeFileSync(path.join(tmp, 'assets', 'menu-DFiAsbhC.css'), 'body{color:#27201b}');
    fs.writeFileSync(
      path.join(tmp, 'assets', 'menu-gpf9WZRr.js'),
      'import { x } from "./dropzoneHost-Bz2oQkm7.js"; console.log(x);',
    );
    assert.throws(
      () => validateBundleClosure(tmp),
      (err) => {
        const msg = String(err.message || err);
        return (
          msg.includes('静态引用闭合校验失败') &&
          msg.includes('assets/main-T3A_-f4B.js') &&
          msg.includes('assets/dropzoneHost-Bz2oQkm7.js')
        );
      },
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('validateBundleClosure passes complete self-contained bundle and rejects missing CSS url', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-closure-ok-'));
  try {
    fs.mkdirSync(path.join(tmp, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'index.html'), '<script type="module" src="/assets/main-ok.js"></script>');
    fs.writeFileSync(
      path.join(tmp, 'menu.html'),
      '<link rel="stylesheet" href="/assets/menu-ok.css"><script type="module" src="/assets/menu-ok.js"></script>',
    );
    fs.writeFileSync(path.join(tmp, 'assets', 'main-ok.js'), 'import "./shared-ok.js";');
    fs.writeFileSync(path.join(tmp, 'assets', 'menu-ok.js'), 'import "./shared-ok.js";');
    fs.writeFileSync(path.join(tmp, 'assets', 'shared-ok.js'), 'export const ok = 1;');
    fs.writeFileSync(path.join(tmp, 'assets', 'bg-ok.webp'), 'RIFF');
    fs.writeFileSync(path.join(tmp, 'assets', 'menu-ok.css'), 'body{background:url(./bg-ok.webp)}');

    const res = validateBundleClosure(tmp);
    assert.equal(res.fileCount, 7);
    assert.ok(res.checkedRefs >= 6);

    // Pack and verify tar.gz archive completeness
    const tarPath = path.join(tmp, 'out.tar.gz');
    execFileSync('tar', ['--format=ustar', '-czf', tarPath, '-C', tmp, 'index.html', 'menu.html', 'assets']);
    const tarInfo = validateTarGzArchive(tarPath, res.files);
    assert.equal(tarInfo.archiveFileCount, 7);

    // Break CSS reference -> must fail
    fs.unlinkSync(path.join(tmp, 'assets', 'bg-ok.webp'));
    assert.throws(() => validateBundleClosure(tmp), /assets\/bg-ok\.webp/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('real built dist/ passes validateBundleClosure with 0 missing references', () => {
  const distDir = path.join(repoRoot, 'dist');
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'dist/index.html must exist (run npm run build first)');
  const res = validateBundleClosure(distDir);
  assert.ok(res.fileCount >= 180, `expected full dist (>=180 files), got ${res.fileCount}`);
  assert.ok(res.checkedRefs >= 400, `expected >=400 checked refs, got ${res.checkedRefs}`);
  console.log(
    `    (real dist: ${res.fileCount} files, ${(res.totalBytes / (1024 * 1024)).toFixed(2)} MiB, ${res.checkedRefs} refs verified)`,
  );
});

console.log(`[test-hot-update-pack] ALL ${passed}/${passed} PASS`);
