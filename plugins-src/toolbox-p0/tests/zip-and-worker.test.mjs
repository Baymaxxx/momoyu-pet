import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildZipBytes, verifyZipBytes } from '../src/shared/zipStore.js';
import { LazyWorkerClient } from '../src/shared/workerRunner.js';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');

test('zipStore packages UTF-8 Chinese filenames with valid CRC32 and deduplicates names', () => {
  const entries = [
    { name: '身份证_正面.jpg', data: new Uint8Array([1, 2, 3, 4, 5, 6]) },
    { name: '身份证_正面.jpg', data: new Uint8Array([9, 8, 7, 6, 5]) },
    { name: '发票_第01页.pdf', data: new TextEncoder().encode('%PDF-1.7 sample') },
  ];
  const zip = buildZipBytes(entries);
  const parsed = verifyZipBytes(zip);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].name, '身份证_正面.jpg');
  assert.equal(parsed[1].name, '身份证_正面_2.jpg');
  assert.equal(parsed[2].name, '发票_第01页.pdf');
  assert.equal(parsed[0].utf8, true);
});

test('LazyWorkerClient runs fallback cleanly in non-Worker env and disposes cleanly', async () => {
  let calls = 0;
  const client = new LazyWorkerClient(
    () => '',
    async (op, payload, onProgress) => {
      calls += 1;
      onProgress({ done: 1, total: 1 });
      return { op, doubled: payload.n * 2 };
    },
  );
  let sawProgress = false;
  const res = await client.run('calc', { n: 21 }, { onProgress: () => { sawProgress = true; } });
  assert.equal(res.doubled, 42);
  assert.equal(calls, 1);
  assert.equal(sawProgress, true);
  client.dispose();
  assert.equal(client.isAlive, false);
});

test('built Layer C plugin bundles obey all product, design, and offline red lines', () => {
  const imgBundle = fs.readFileSync(
    path.join(repoRoot, 'plugins-src', 'cat-image-studio', 'index.js'),
    'utf8',
  );
  const pdfBundle = fs.readFileSync(
    path.join(repoRoot, 'plugins-src', 'paper-pdf-workshop', 'index.js'),
    'utf8',
  );

  for (const [label, src] of [
    ['cat-image-studio', imgBundle],
    ['paper-pdf-workshop', pdfBundle],
  ]) {
    assert.ok(!/PDF\s*转\s*Word|转\s*Word|pdf2word|docx/i.test(src), `${label} must NEVER contain PDF-to-Word`);
    assert.ok(!/#c8f538/i.test(src), `${label} must NOT contain forbidden neon green #c8f538`);
    assert.ok(!/[🔒🚀✨]/.test(src), `${label} must NOT contain forbidden cheap system emoji`);
    assert.ok(!/kurocat\.org|dianmm\.site|lingjidan\.cn/i.test(src), `${label} must be 100% offline with zero remote endpoints`);
  }

  // Verify WASM binary magic header in cat-image-studio
  const wasmBytes = fs.readFileSync(
    path.join(repoRoot, 'plugins-src', 'cat-image-studio', 'webp_enc.wasm'),
  );
  assert.equal(wasmBytes[0], 0x00);
  assert.equal(wasmBytes[1], 0x61); // a
  assert.equal(wasmBytes[2], 0x73); // s
  assert.equal(wasmBytes[3], 0x6d); // m
});
