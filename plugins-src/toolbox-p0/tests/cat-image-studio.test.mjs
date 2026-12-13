import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import UPNG from 'upng-js';
import webpEncFactory from '@jsquash/webp/codec/enc/webp_enc.js';
import { defaultOptions as WEBP_DEFAULT_OPTS } from '@jsquash/webp/meta.js';
import {
  MAX_SINGLE_IMAGE_BYTES,
  batchCompressImages,
  composeIdCardA4,
  compressSingleImage,
  sliceImageGrid,
  stitchImages,
  watermarkSingleImage,
} from '../src/cat-image-studio/imageEngine.js';
import { buildZipBytes, verifyZipBytes } from '../src/shared/zipStore.js';

const workspaceRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const webpWasmPath = path.join(
  workspaceRoot,
  'node_modules',
  '@jsquash',
  'webp',
  'codec',
  'enc',
  'webp_enc.wasm',
);

let webpModPromise = null;
async function getNodeWebpEncoder() {
  if (!webpModPromise) {
    const wasmBytes = fs.readFileSync(webpWasmPath);
    const compiled = await WebAssembly.compile(wasmBytes);
    webpModPromise = webpEncFactory({
      noInitialRun: true,
      instantiateWasm(imports, cb) {
        const inst = new WebAssembly.Instance(compiled, imports);
        cb(inst);
        return inst.exports;
      },
    });
  }
  return webpModPromise;
}

/**
 * Node.js canvas adapter backed by real @napi-rs/canvas + real UPNG + real @jsquash/webp WASM.
 */
function createNodeCanvasAdapter() {
  return {
    async decodeImage(bytes) {
      const img = await loadImage(Buffer.from(bytes));
      return {
        width: img.width,
        height: img.height,
        drawTo(ctx, dx, dy, dw, dh, sx, sy, sw, sh) {
          if (sx !== undefined) {
            ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
          } else {
            ctx.drawImage(img, dx, dy, dw, dh);
          }
        },
        close() {},
      };
    },
    createSurface(width, height) {
      return createCanvas(width, height);
    },
    releaseSurface(surface) {
      surface.width = 0;
      surface.height = 0;
    },
    async encodeSurface(surface, mime, opts = {}) {
      const quality = Math.max(0.1, Math.min(1, Number(opts.quality ?? 0.8)));
      if (mime === 'image/png') {
        const ctx = surface.getContext('2d');
        const imgData = ctx.getImageData(0, 0, surface.width, surface.height);
        const colors = Math.max(0, Math.min(256, Math.round(Number(opts.pngColors ?? 192))));
        const ab = UPNG.encode([imgData.data.buffer], surface.width, surface.height, colors);
        return new Uint8Array(ab);
      }
      if (mime === 'image/webp') {
        const ctx = surface.getContext('2d');
        const imgData = ctx.getImageData(0, 0, surface.width, surface.height);
        const mod = await getNodeWebpEncoder();
        const out = mod.encode(imgData.data, surface.width, surface.height, {
          ...WEBP_DEFAULT_OPTS,
          quality: Math.round(quality * 100),
          low_memory: 1,
        });
        assert.ok(out, 'WASM WebP encoder should return bytes');
        return new Uint8Array(out.buffer, out.byteOffset, out.byteLength).slice();
      }
      const buf = surface.toBuffer('image/jpeg', Math.round(quality * 100));
      return new Uint8Array(buf);
    },
  };
}

function makeRichTestImage(width, height, format = 'png', seed = 1) {
  const c = createCanvas(width, height);
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, `hsl(${(seed * 37) % 360}, 65%, 85%)`);
  grad.addColorStop(0.5, '#faf6ef');
  grad.addColorStop(1, `hsl(${(seed * 83 + 120) % 360}, 55%, 62%)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Add realistic geometric & text details so compression has meaningful entropy
  for (let i = 0; i < 40; i += 1) {
    ctx.fillStyle = `rgba(${(i * 53 + seed * 17) % 255}, ${(i * 97) % 255}, ${(i * 29) % 255}, 0.45)`;
    ctx.fillRect(
      ((i * 131 + seed * 41) % width) * 0.85,
      ((i * 89 + seed * 23) % height) * 0.85,
      width * 0.14,
      height * 0.12,
    );
  }
  ctx.fillStyle = '#27201b';
  ctx.font = `bold ${Math.round(height * 0.06)}px sans-serif`;
  ctx.fillText(`Momoyu Test Photo #${seed}`, 36, Math.round(height * 0.2));
  const buf = format === 'jpeg' ? c.toBuffer('image/jpeg', 95) : c.toBuffer('image/png');
  return new Uint8Array(buf);
}

const adapter = createNodeCanvasAdapter();

test('20 large images batch compression + isolated corrupted file resilience', async () => {
  const inputs = [];
  for (let i = 1; i <= 20; i += 1) {
    inputs.push({
      id: `photo-${i}`,
      name: `工作截图_${i}.png`,
      bytes: makeRichTestImage(1280, 960, 'png', i),
    });
  }
  // Mix 1 corrupted fake PNG in the middle of the batch
  inputs.splice(7, 0, {
    id: 'bad-file',
    name: '损坏文件.png',
    bytes: new TextEncoder().encode('not-a-valid-png-file'),
  });

  const progressEvents = [];
  const summary = await batchCompressImages(
    inputs,
    { preset: 'balanced', format: 'keep' },
    adapter,
    (p) => progressEvents.push(p),
  );

  assert.equal(summary.results.length, 20, 'all 20 valid images must succeed');
  assert.equal(summary.errors.length, 1, '1 corrupted image must be cleanly isolated');
  assert.match(summary.errors[0].message, /损坏|不支持/);
  assert.ok(summary.savedBytes > 0, 'UPNG quantization must shrink PNG batch');
  assert.ok(summary.savedPercent >= 25, `expected meaningful PNG savings, got ${summary.savedPercent}%`);
  assert.ok(progressEvents.length >= 21, 'progress must fire for each item');

  // Verify batch ZIP output integrity
  const zip = buildZipBytes(summary.results.map((r) => ({ name: r.filename, data: r.bytes })));
  const verified = verifyZipBytes(zip);
  assert.equal(verified.length, 20);
});

test('200KB 过审 binary-search preset reliably compresses large photo under 200KB', async () => {
  // High-entropy noisy canvas so original JPEG is well above 250KB
  const c = createCanvas(1600, 1200);
  const ctx = c.getContext('2d');
  const imgData = ctx.createImageData(1600, 1200);
  let rng = 1234567;
  for (let i = 0; i < imgData.data.length; i += 4) {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    imgData.data[i] = (rng >>> 16) & 0xff;
    imgData.data[i + 1] = (rng >>> 8) & 0xff;
    imgData.data[i + 2] = rng & 0xff;
    imgData.data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  const bigJpg = new Uint8Array(c.toBuffer('image/jpeg', 96));
  assert.ok(bigJpg.byteLength > 350 * 1024, `test fixture should be >350KB, got ${bigJpg.byteLength}`);

  const out = await compressSingleImage(
    { id: 'id-photo', name: '证件简历原图.jpg', bytes: bigJpg },
    { preset: 'target200k', format: 'jpeg' },
    adapter,
  );
  assert.equal(out.reachedTarget, true, '200KB preset must hit target');
  assert.ok(
    out.outputBytes <= 194 * 1024,
    `output must be <= 194 KiB safe margin, got ${out.outputBytes}`,
  );
  assert.equal(out.bytes[0], 0xff);
  assert.equal(out.bytes[1], 0xd8);
});

test('Format conversion produces real RIFF/WEBP via @jsquash/webp WASM and valid JPG/PNG', async () => {
  const srcPng = makeRichTestImage(640, 480, 'png', 3);

  const webpOut = await compressSingleImage(
    { id: 'c1', name: '样图.png', bytes: srcPng },
    { preset: 'balanced', format: 'webp' },
    adapter,
  );
  assert.equal(webpOut.mime, 'image/webp');
  assert.equal(webpOut.filename, '样图.webp');
  // Verify genuine RIFF....WEBP header
  assert.equal(String.fromCharCode(...webpOut.bytes.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...webpOut.bytes.slice(8, 12)), 'WEBP');
  assert.ok(webpOut.outputBytes < srcPng.byteLength, 'WebP should be smaller than source PNG');

  const jpgOut = await compressSingleImage(
    { id: 'c2', name: '样图.png', bytes: srcPng },
    { preset: 'balanced', format: 'jpeg' },
    adapter,
  );
  assert.equal(jpgOut.mime, 'image/jpeg');
  assert.equal(jpgOut.bytes[0], 0xff);
  assert.equal(jpgOut.bytes[1], 0xd8);
});

test('Anti-theft watermark, vertical/horizontal stitch, 3x3 grid, and ID card A4 all work offline', async () => {
  const img1 = makeRichTestImage(800, 500, 'jpeg', 5);
  const img2 = makeRichTestImage(800, 500, 'jpeg', 9);

  // Watermark
  const wm = await watermarkSingleImage(
    { id: 'w1', name: '身份证正面.jpg', bytes: img1 },
    { text: '仅供办理入职使用，他用无效', style: 'tiled', tone: 'gray', appendDate: true, dateText: '2026-12-13' },
    adapter,
  );
  assert.equal(wm.filename, '身份证正面_watermark.jpg');
  assert.equal(wm.width, 800);
  assert.equal(wm.height, 500);
  assert.ok(wm.outputBytes > 1000);

  // Vertical stitch
  const vStitch = await stitchImages(
    [
      { name: 'a.jpg', bytes: img1 },
      { name: 'b.jpg', bytes: img2 },
    ],
    { direction: 'vertical', gap: 12, padding: 12 },
    adapter,
  );
  assert.equal(vStitch.width, 824);
  assert.equal(vStitch.height, 1036);

  // 3x3 Grid slice
  const grid = await sliceImageGrid(
    { name: '风景.jpg', bytes: makeRichTestImage(900, 900, 'jpeg', 11) },
    { grid: 3, fit: 'cover' },
    adapter,
  );
  assert.equal(grid.tiles.length, 9);
  assert.equal(grid.tiles[0].width, 300);
  assert.equal(grid.tiles[8].filename, '风景_09.jpg');

  // ID Card front + back A4 + compliant watermark + <=200KB
  const idA4 = await composeIdCardA4(
    [
      { name: '正面.jpg', bytes: img1 },
      { name: '反面.jpg', bytes: img2 },
    ],
    { withWatermark: true, watermarkText: '仅供办理入职使用，他用无效', limit200k: true },
    adapter,
  );
  assert.equal(idA4.width, 1240);
  assert.equal(idA4.height, 1754);
  assert.ok(idA4.outputBytes <= 194 * 1024, `ID card A4 with limit200k should be <= 194KB, got ${idA4.outputBytes}`);
});

test('Graceful Chinese errors for empty, corrupted, and oversized image inputs', async () => {
  await assert.rejects(
    () => compressSingleImage({ name: '空文件.png', bytes: new Uint8Array(0) }, {}, adapter),
    /文件为空/,
  );

  await assert.rejects(
    () => compressSingleImage({ name: '伪装图片.jpg', bytes: new TextEncoder().encode('hello world') }, {}, adapter),
    /已损坏|不支持/,
  );

  // Simulate >50MB payload header check without allocating 51MB unnecessarily
  const fakeHuge = { byteLength: MAX_SINGLE_IMAGE_BYTES + 1024 };
  await assert.rejects(
    () => compressSingleImage({ name: '超大原图.png', bytes: fakeHuge }, {}, adapter),
    /超过 50 MB/,
  );
});
