#!/usr/bin/env node
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  parseArgs, publishWeb, verifyManifest, verifyArchive, validateBundleClosure, validateTarGzArchive,
  MAX_EXTRACTED_TOTAL_BYTES, MAX_EXTRACTED_FILES, MAX_TAR_GZ_BYTES,
} from './publish-hot-update.mjs';

const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const version = '0.6.3-hot.1';
function fixture(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-pipeline-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const dist = path.join(tmp, 'dist');
  fs.mkdirSync(dist);
  const write = (name, text) => fs.writeFileSync(path.join(dist, name), text);
  write('index.html', '<script type="module" src="./app.js"></script>');
  write('menu.html', '<link rel="stylesheet" href="/menu.css">');
  write('app.js', 'import "./lazy.js";');
  write('lazy.js', 'export default 1;');
  write('menu.css', 'body{}');
  const run = (...args) => publishWeb(parseArgs(args), privateKey, tmp, dist);
  const canary = path.join(tmp, 'manifest-canary.json');
  const stable = path.join(tmp, 'manifest.json');
  const read = (file = canary) => verifyManifest(fs.readFileSync(file), publicKey);
  const archive = () => path.join(tmp, path.basename(read().tarGzUrl));
  return { tmp, dist, write, run, read, canary, stable, archive };
}

test('国内主源的签名归档以同文件上海源兜底', t => {
  const f = fixture(t);
  f.run('--bundle-version', version, '--primary', 'momoyu-cn');
  const payload = f.read();
  const name = path.basename(f.archive());
  assert.equal(payload.tarGzUrl, 'https://momoyu.dianmm.site/hot-update/' + name);
  assert.deepEqual(payload.fallbackUrls, ['https://www.dianmm.site/momoyu/hot-update/' + name]);
});

test('缺失入口、嵌套动态导入、重导出、worker 或 CSS 引用时阻断签发', t => {
  const f = fixture(t);
  for (const bad of [
    'import(/* vite */ `./missing.js?x`)', 'export * from "/chunks/missing.js"',
    'new Worker(new URL("./missing.js", import.meta.url))',
  ]) {
    f.write('lazy.js', bad);
    assert.throws(() => f.run('--bundle-version', version), /missing.js/);
  }
  f.write('lazy.js', 'export default 1');
  f.write('menu.html', '<script type="module">import "/missing.js";</script>');
  assert.throws(() => f.run('--bundle-version', version), /missing.js/);
  f.write('menu.html', '<link rel="stylesheet" href=/menu.css>');
  f.write('menu.css', '@import "./missing.css";');
  assert.throws(() => f.run('--bundle-version', version), /missing.css/);
  f.write('menu.html', '');
  assert.throws(() => f.run('--bundle-version', version), /menu.html/);
  assert.ok(!fs.existsSync(f.canary));
});

test('可选皮肤随目录开启，缺少精灵图即阻断', t => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.dist, 'chanke'));
  f.write('chanke/renderer.js', 'const atlas = "assets/special/beagle-atlas.png";');
  for (const renderStyle of ['beagle', 'damiao', 'naimi']) {
    f.write('chanke/skins.json', JSON.stringify([{ skin: { renderStyle } }]));
    assert.throws(() => validateBundleClosure(f.dist), new RegExp('assets/special/' + renderStyle));
  }
});

test('两个内置 WebP 调用方共用包内编码器，字节与独立插件一致', async () => {
  const shared = 'plugins/cat-image-studio/webp_enc.wasm';
  const closure = validateBundleClosure('dist');
  assert.deepEqual(closure.files.filter(file => /webp_enc.*\.wasm$/.test(file)), [shared]);
  const bytes = fs.readFileSync('dist/' + shared);
  assert.ok(bytes.equals(fs.readFileSync('plugins-src/cat-image-studio/webp_enc.wasm')));
  await WebAssembly.compile(bytes);
  for (const name of ['catImageStudioPlugin', 'dropzoneHost']) {
    const chunk = closure.files.find(file => file.startsWith('assets/' + name + '-') && file.endsWith('.js'));
    assert.ok(chunk && fs.readFileSync('dist/' + chunk, 'utf8').includes('/' + shared), name);
  }
});

test('拒绝未知通道、越界版本、混用晋升和构建、空熔断记录', () => {
  for (const args of [
    ['--channel', 'production'], ['--primary', 'other'], ['--bundle-version', '../oops'],
    ['--bundle-version', 'a'.repeat(49)], ['--promote-canary', '--channel', 'stable'],
    ['--disable-versions', 'v1,,v2'], ['--channel'], ['--content-only', '--disable-versions', 'v1'],
  ]) assert.throws(() => parseArgs(args));
});

test('按旧壳上限检查压缩体积、含填充的解压流、文件数、链接', t => {
  const f = fixture(t);
  const archive = path.join(f.tmp, 'size.tar.gz');
  fs.writeFileSync(archive, Buffer.alloc(MAX_TAR_GZ_BYTES + 1));
  assert.throws(() => validateTarGzArchive(archive, []), /12 MiB/);
  fs.writeFileSync(archive, gzipSync(Buffer.alloc(MAX_EXTRACTED_TOTAL_BYTES + 1)));
  assert.throws(() => validateTarGzArchive(archive, []), { code: 'ERR_BUFFER_TOO_LARGE' });
  const link = path.join(f.dist, 'link');
  fs.linkSync(path.join(f.dist, 'app.js'), link);
  assert.throws(() => validateBundleClosure(f.dist), /硬链接/);
  fs.unlinkSync(link);
  for (let i = 0; i < MAX_EXTRACTED_FILES; i++) f.write(String(i), 'a');
  assert.throws(() => validateBundleClosure(f.dist), /文件数/);
});

test('默认 Canary 和 EdgeOne 优先，Stable 可反转主备，同版本不同归档互不覆盖', t => {
  const f = fixture(t);
  f.run('--bundle-version', version);
  assert.ok(!fs.existsSync(f.stable));
  const first = f.read();
  assert.ok(!('disabledVersions' in first));
  assert.ok(first.tarGzUrl.startsWith('https://lingjidan.cn/hot-update/'));
  assert.ok(first.fallbackUrls[0].startsWith('https://www.dianmm.site/momoyu/hot-update/'));
  f.write('app.js', 'export default 2;');
  f.run('--bundle-version', version, '--channel', 'stable', '--primary', 'shanghai');
  const second = f.read(f.stable);
  assert.ok(second.tarGzUrl.startsWith('https://www.dianmm.site/momoyu/hot-update/'));
  assert.ok(second.fallbackUrls[0].startsWith('https://lingjidan.cn/hot-update/'));
  assert.notEqual(first.sha256, second.sha256);
  assert.deepEqual(first, f.read());
  verifyArchive(fs.readFileSync(f.archive()), first, publicKey);
});

test('删除 dist 后原样晋升，清单和归档字节不变，A/C 未触碰', t => {
  const f = fixture(t);
  f.run('--channel', 'canary', '--bundle-version', version, '--disable-versions', 'v1,v2,v1');
  assert.deepEqual(f.read().disabledVersions, ['v1', 'v2']);
  const before = fs.readFileSync(f.archive());
  const raw = fs.readFileSync(f.canary);
  fs.rmSync(f.dist, { recursive: true });
  f.run('--promote-canary');
  assert.deepEqual(fs.readFileSync(f.stable), raw);
  assert.deepEqual(fs.readFileSync(f.archive()), before);
  assert.equal(fs.readdirSync(f.tmp).length, 3);
});

test('清单、归档、包签名分别受损均阻断晋升，Stable 原样保留', t => {
  const f = fixture(t);
  f.run('--bundle-version', version, '--channel', 'stable');
  f.run('--bundle-version', '0.6.3-hot.2');
  const stable = fs.readFileSync(f.stable);
  const canary = fs.readFileSync(f.canary);
  const tar = f.archive();
  const bytes = fs.readFileSync(tar);
  const invalid = { ...f.read(), signatureHex: '0'.repeat(128) };
  const altered = Buffer.from(JSON.stringify(invalid));
  const env = JSON.parse(canary);
  fs.writeFileSync(f.canary, JSON.stringify({ ...env, payloadBase64: env.payloadBase64 + '!' }));
  assert.throws(() => f.run('--promote-canary'), /Base64/);
  env.payloadBase64 = altered.toString('base64');
  fs.writeFileSync(f.canary, JSON.stringify(env));
  assert.throws(() => f.run('--promote-canary'), /验签失败/);
  env.signatureHex = sign(null, altered, privateKey).toString('hex');
  fs.writeFileSync(f.canary, JSON.stringify(env));
  assert.throws(() => f.run('--promote-canary'), /验签失败/);
  fs.writeFileSync(f.canary, canary);
  bytes[0] ^= 1;
  fs.writeFileSync(tar, bytes);
  assert.throws(() => f.run('--promote-canary'), /SHA-256/);
  assert.deepEqual(fs.readFileSync(f.stable), stable);
});

test('签发独立熔断清单，旧壳停发，阻止过期 Canary 恢复被熔断版本', t => {
  const f = fixture(t);
  f.run('--bundle-version', version);
  f.run('--promote-canary');
  f.run('--channel', 'stable', '--disable-versions', version + ',v1');
  const disabled = f.read(f.stable);
  assert.deepEqual(disabled.disabledVersions, [version, 'v1']);
  assert.equal(disabled.tarGzUrl, '');
  assert.deepEqual(disabled.fallbackUrls, []);
  assert.equal(disabled.sizeBytes, 0);
  assert.throws(() => f.run('--promote-canary'), /遗漏/);
  assert.throws(() => f.run('--bundle-version', version), /已熔断/);
  f.run('--bundle-version', '0.6.3-hot.2');
  f.run('--promote-canary');
  assert.deepEqual(f.read(f.stable).disabledVersions, disabled.disabledVersions);
});
