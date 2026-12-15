#!/usr/bin/env node
// Offline Layer B integration test. No production keys, native profile or network.
import assert from 'node:assert/strict';
import { extractWithReleasedDecoder } from './test-hot-update-legacy.mjs';
import { generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import {
  parseArgs, publishWeb, verifyManifest, verifyArchive, validateBundleClosure,
} from './publish-hot-update.mjs';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm',
  '.webp': 'image/webp', '.mp3': 'audio/mpeg',
};
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-smoke-'));
const files = new Map();
const failures = [];
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  const file = files.get(pathname);
  if (!file) {
    failures.push('404 ' + pathname);
    res.writeHead(404).end();
    return;
  }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});

// Stub only the native boundary. Application bundles, DOM and listeners are unmodified.
function mockNative(label) {
  window.calls = [];
  let next = 1;
  const settings = {
    catBreed: 'ragdoll', scale: 1, opacity: 1, renderMode: '2d', language: 'zh-CN',
    catNameTags: {}, keyboardLayout: '65', tailKeyIds: [], collarColor: 'none',
    soundVolume: 1, headphoneMode: 'off', keyboardOrientation: 'cat',
  };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label }, currentWebview: { label } },
    transformCallback: () => next++,
    unregisterCallback() {},
    async invoke(cmd) {
      window.calls.push(cmd);
      switch (cmd) {
        case 'get_settings': return settings;
        case 'get_cats': return [];
        case 'get_wardrobe_state': return { importedSkins: [], activeAccessories: {} };
        case 'get_app_version': return '0.6.3';
        case 'get_resolved_locale': return 'zh-CN';
        case 'get_admin_status': return { supported: false, elevated: false };
        case 'plugin:event|listen': return next++;
        // Exercise the real lazy inline menu + CSS when the native side window fails.
        case 'open_context_menu': throw new Error('offline inline menu');
        default: return null;
      }
    },
  };
}

async function visit(browser, base, entry) {
  const main = entry === 'index.html';
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(12000);
  page.on('console', msg => {
    if (msg.type() === 'error') failures.push(entry + ' console.error ' + msg.text());
  });
  page.on('pageerror', err => failures.push(entry + ' ' + err.stack));
  page.on('response', res => {
    if (res.status() >= 400) failures.push(res.status() + ' ' + res.url());
  });
  page.on('requestfailed', req => failures.push('request failed ' + req.url()));
  await page.route('**/*', route => new URL(route.request().url()).origin === base
    ? route.continue() : route.abort());
  await page.addInitScript(mockNative, main ? 'main' : 'menu');
  try {
    await page.goto(base + '/' + entry, { waitUntil: 'networkidle' });
    // Older companion panels shared the desktop's health signal.
    await page.waitForFunction(isMain =>
      window.calls.includes('hot_update_confirm_healthy') ||
      (!isMain && window.calls.includes('companion_menu_ready')), main);
    if (main) {
      await page.waitForFunction(() => window.calls.includes('get_cached_update_info'));
      const canvas = page.locator('#pet-stage #pet-canvas');
      await canvas.waitFor({ state: 'visible' });
      await canvas.dispatchEvent('contextmenu', { clientX: 50, clientY: 50 });
      await page.locator('#context-menu [data-action="quit"]').click();
    } else {
      await page.locator('#companion-shell #cp-body > *').first().waitFor({ state: 'visible' });
      // Actually execute the shared image worker from the verified archive.
      const engine = [...files.keys()].find(f => f.startsWith('/assets/imageEngine.bundle-'));
      assert.ok(engine);
      const output = await page.evaluate(async url => {
        const mod = await import(url);
        const worker = mod.createToolboxImageWorkerClient();
        try {
          const canvas = document.createElement('canvas');
          canvas.getContext('2d').fillRect(0, 0, 200, 100);
          const blob = await new Promise(resolve => canvas.toBlob(resolve));
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const result = await worker.run('batchCompress', {
            inputs: [{ id:'clip-1', name:'clipboard.png', mime:blob.type, bytes }],
            wasmUrl: '/plugins/cat-image-studio/webp_enc.wasm',
            options: {preset:'target200k', maxBytes:200 * 1024},
          });
          return result.results[0].bytes.byteLength;
        } finally {
          worker.dispose();
        }
      }, engine);
      assert.ok(output > 0 && output <= 200 * 1024);
      console.log('[OK] shared clipboard worker', output, 'B');
      await page.locator('#btn-quit-app').click();
    }
    await page.waitForFunction(() => window.calls.includes('quit_app'));
    await page.waitForLoadState('networkidle');
    assert.equal(await page.evaluate(() => window.calls.filter(c => c === 'quit_app').length), 1);
    assert.deepEqual(failures, []);
    console.log('[OK]', entry, 'DOM / ready / quit_app ×1，console.error=0，HTTP 错误=0');
  } catch (err) {
    console.error(entry, failures, await page.evaluate(() => [...new Set(window.calls)]));
    throw err;
  } finally {
    await page.close();
  }
}

let browser;
try {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const version = process.env.MOMOYU_HOT_BUNDLE_VERSION || '0.6.3-hot.1';
  publishWeb(parseArgs(['--bundle-version', version, '--min-native', '0.6.2', '--max-native', '0.6.5',
    '--primary', 'momoyu-cn', '--disable-versions', '0.6.2-hot.1']), privateKey, root);
  for (const name of fs.readdirSync(root)) files.set('/hot-update/' + name, path.join(root, name));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const manifest = await fetch(base + '/hot-update/manifest-canary.json');
  assert.equal(manifest.status, 200);
  const raw = await manifest.text();
  const payload = verifyManifest(raw, publicKey);
  assert.deepEqual(payload.disabledVersions, ['0.6.2-hot.1']);
  // Only map the signed EdgeOne pathname to loopback. Never fetch a public URL.
  const download = await fetch(base + new URL(payload.tarGzUrl).pathname);
  assert.equal(download.status, 200);
  const bytes = Buffer.from(await download.arrayBuffer());
  verifyArchive(bytes, payload, publicKey);
  extractWithReleasedDecoder(root, raw, bytes, publicKey);
  const slot = path.join(root, 'slots', payload.bundleVersion);
  const closure = validateBundleClosure(slot, payload.requiredFiles);
  for (const file of closure.files) files.set('/' + file, path.join(slot, file));
  console.log('[OK] HTTP 200 ×2 / Ed25519 ×2 / SHA-256 / tar.gz 解包闭合', closure.fileCount, '文件');
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  for (const entry of ['index.html', 'menu.html']) await visit(browser, base, entry);
  assert.deepEqual(failures, []);
  console.log('[PASS]', process.platform, 'Chromium', browser.version(), '离线前端烟雾通过，未启动原生壳');
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
  fs.rmSync(root, { recursive: true, force: true });
}
