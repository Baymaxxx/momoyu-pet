#!/usr/bin/env node
/**
 * Full E2E Playwright verification & design-review capture suite for
 * Momoyu Community Join (/join/, /join-admin/, website embeds, 344x576 companion sheet).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { startGateway } = require('../server/gateway.cjs');

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = path.resolve(process.env.REVIEW_OUT_DIR || '/tmp/momoyu-community-join-review');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const PLAYWRIGHT_PATH =
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/zhongshuai/.nocode/workspaces/nocode-cli-uipeaabmfi884yzp/node_modules/playwright/index.mjs';
const { chromium } = await import(PLAYWRIGHT_PATH);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
};

/**
 * Pure-Node generator for a crisp QR-like PNG test sample (strictly for E2E upload testing).
 */
function generateSampleQrPng(seed = 1, accentRgb = [39, 32, 27]) {
  const size = 216;
  const cells = 27;
  const margin = 18;
  const cellPx = Math.floor((size - margin * 2) / cells);
  const raw = Buffer.alloc((size * 3 + 1) * size, 255);

  function setPixel(x, y, r, g, b) {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = y * (size * 3 + 1) + 1 + x * 3;
    raw[idx] = r;
    raw[idx + 1] = g;
    raw[idx + 2] = b;
  }

  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // PNG filter type 0
  }

  function isFinder(cx, cy) {
    const corners = [
      [0, 0],
      [cells - 7, 0],
      [0, cells - 7],
    ];
    for (const [ox, oy] of corners) {
      const dx = cx - ox;
      const dy = cy - oy;
      if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) {
        if (dx === 0 || dx === 6 || dy === 0 || dy === 6) return true;
        if (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4) return true;
        return false;
      }
    }
    return null;
  }

  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      let dark = isFinder(cx, cy);
      if (dark === null) {
        const hash = ((cx * 37 + cy * 73 + seed * 131) ^ (cx * cy * 19 + seed * 17)) & 0xff;
        dark = hash % 3 !== 0;
      }
      if (dark) {
        const px0 = margin + cx * cellPx;
        const py0 = margin + cy * cellPx;
        for (let dy = 0; dy < cellPx; dy++) {
          for (let dx = 0; dx < cellPx; dx++) {
            setPixel(px0 + dx, py0 + dy, accentRgb[0], accentRgb[1], accentRgb[2]);
          }
        }
      }
    }
  }

  function crc32(buf) {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j++) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, c]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function startStaticWithProxy(rootDir, gatewayUrl) {
  const gw = new URL(gatewayUrl);
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const reqUrl = req.url || '/';
      if (reqUrl.startsWith('/api/community/') || reqUrl.startsWith('/black-cat/')) {
        const fwdHeaders = { ...req.headers, host: gw.host, connection: 'close' };
        const proxyReq = http.request(
          {
            hostname: gw.hostname,
            port: gw.port,
            path: reqUrl,
            method: req.method,
            headers: fwdHeaders,
          },
          (proxyRes) => {
            const respHeaders = { ...proxyRes.headers };
            delete respHeaders.connection;
            delete respHeaders['keep-alive'];
            res.writeHead(proxyRes.statusCode || 502, respHeaders);
            proxyRes.pipe(res);
          },
        );
        proxyReq.on('error', () => {
          if (!res.headersSent) res.writeHead(502);
          res.end('Bad Gateway');
        });
        req.pipe(proxyReq);
        return;
      }

      let clean = decodeURIComponent(reqUrl.split('?')[0]);
      if (clean.endsWith('/')) clean += 'index.html';
      const full = path.resolve(rootDir, '.' + clean);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      const stat = fs.statSync(full);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
      });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      resolve({ server: srv, url: `http://127.0.0.1:${srv.address().port}` });
    });
  });
}

async function assertCleanViewport(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    brokenImages: [...document.querySelectorAll('img')]
      .filter((img) => {
        const style = window.getComputedStyle(img);
        return style.display !== 'none' && style.visibility !== 'hidden' && img.getAttribute('src') && img.naturalWidth === 0;
      })
      .map((img) => img.getAttribute('src')),
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `${label}: horizontal overflow detected (${metrics.scrollWidth} > ${metrics.innerWidth})`,
  );
  assert.deepEqual(metrics.brokenImages, [], `${label}: broken images detected`);
}

async function runQaWeb(targetUrl, outSubdir) {
  const bin = process.env.QA_WEB_BIN || '/Users/zhongshuai/.local/bin/qa-web';
  fs.mkdirSync(outSubdir, { recursive: true });
  const reportFile = path.join(outSubdir, 'report.json');
  const fd = fs.openSync(reportFile, 'w');
  let stderr = '';
  let exitCode = 1;
  try {
    exitCode = await new Promise((resolve, reject) => {
      const child = spawn(bin, [targetUrl, '--out-dir', outSubdir, '--json'], {
        stdio: ['ignore', fd, 'pipe'],
        timeout: 90000,
      });
      child.stderr.setEncoding('utf8').on('data', (c) => {
        stderr += c;
      });
      child.once('error', reject);
      child.once('close', resolve);
    });
  } finally {
    fs.closeSync(fd);
  }
  const raw = fs.readFileSync(reportFile, 'utf8');
  const idx = raw.indexOf('{');
  if (idx < 0) throw new Error(`qa-web failed without JSON output (code=${exitCode}): ${stderr}`);
  const parsed = JSON.parse(raw.slice(idx));
  return { exitCode, parsed };
}

async function main() {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-e2e-community-'));
  const sampleGroupQrPath = path.join(tmpData, 'sample-group-qr.png');
  const sampleKeeperQrPath = path.join(tmpData, 'sample-keeper-qr.png');
  fs.writeFileSync(sampleGroupQrPath, generateSampleQrPng(11, [39, 32, 27]));
  fs.writeFileSync(sampleKeeperQrPath, generateSampleQrPng(29, [44, 143, 93]));

  const e2ePassword = 'E2E-Review-Only-Password-2026!';
  const gw = await startGateway({
    pool: null,
    port: 0,
    host: '127.0.0.1',
    trustedProxy: true,
    salt: 'e2e-salt-for-momoyu-community-join-wishbox-32bytes',
    communityDataDir: tmpData,
    communityAdminPassword: e2ePassword,
  });

  const landingSrv = await startStaticWithProxy(path.join(repoRoot, 'dist-landing'), gw.url);
  const appSrv = await startStaticWithProxy(path.join(repoRoot, 'dist'), gw.url);

  const browser = await chromium.launch({
    executablePath: process.env.CHROME_BIN || undefined,
    args: ['--no-proxy-server'],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const screenshots = [];

  async function snap(page, filename, opts = {}) {
    const dest = path.join(outDir, filename);
    await page.screenshot({ path: dest, fullPage: opts.fullPage ?? true });
    screenshots.push(filename);
  }

  function attachErrorCollectors(page, label, opts = {}) {
    page.on('pageerror', (err) => pageErrors.push(`${label}: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (opts.ignoreNetworkErrors && /Failed to load resource|net::ERR_FAILED|ERR_ABORTED/i.test(text)) {
          return;
        }
        consoleErrors.push(`${label}: ${text}`);
      }
    });
  }

  try {
    // ===== 1. /join/ Preparing Gate State (Desktop + Mobile) =====
    for (const vp of [
      { name: 'desktop', width: 1280, height: 800, isMobile: false, file: '01-join-preparing-desktop.png' },
      { name: 'mobile', width: 390, height: 844, isMobile: true, file: '02-join-preparing-mobile.png' },
    ]) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
      });
      attachErrorCollectors(page, `join-preparing-${vp.name}`);
      await page.goto(`${landingSrv.url}/join/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.preparing-box');
      const text = await page.locator('#qrStateMount').innerText();
      assert.match(text, /筹备开放中/);
      assert.equal(await page.locator('#qrStateMount .qr-img').count(), 0, 'Must never render fake QR in preparing state');
      await assertCleanViewport(page, `join-preparing-${vp.name}`);
      await snap(page, vp.file);
      await page.close();
    }

    // ===== 2. /join-admin/ Login + 5s Upload QR + 48h Alert =====
    const adminPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    attachErrorCollectors(adminPage, 'admin-desktop');
    await adminPage.goto(`${landingSrv.url}/join-admin/`, { waitUntil: 'networkidle' });
    await adminPage.waitForSelector('#loginSection:not(.hidden)');
    await assertCleanViewport(adminPage, 'admin-login-desktop');
    await snap(adminPage, '03-admin-login-desktop.png');

    await adminPage.fill('#loginPassword', e2ePassword);
    await adminPage.click('#btnLoginSubmit');
    await adminPage.waitForSelector('#dashboardSection:not(.hidden)');

    // Upload group QR & keeper QR
    await adminPage.setInputFiles('#groupFileInput', sampleGroupQrPath);
    await adminPage.waitForSelector('#groupQrPreview img');
    await adminPage.setInputFiles('#keeperFileInput', sampleKeeperQrPath);
    await adminPage.waitForSelector('#keeperQrPreview img');

    // Fill keeper WeChat ID + set expiry to +1 day (triggers 48h warm reminder bar)
    await adminPage.fill('#cfgKeeperWechatId', 'momoyu_catkeeper');
    await adminPage.fill('#cfgKeeperNote', '添加猫管家微信，备注「桌角小猫」马上拉你进新群');
    await adminPage.click('[data-quick-days="1"]');
    await adminPage.click('#btnSaveConfig');
    await adminPage.waitForSelector('#expiryBanner.warn-48');
    await assertCleanViewport(adminPage, 'admin-dashboard-desktop');
    await snap(adminPage, '04-admin-dashboard-desktop.png');

    // Mobile viewport check for /join-admin/
    await adminPage.setViewportSize({ width: 390, height: 844 });
    await adminPage.waitForTimeout(150);
    await assertCleanViewport(adminPage, 'admin-dashboard-mobile');
    await snap(adminPage, '05-admin-dashboard-mobile.png');
    await adminPage.setViewportSize({ width: 1280, height: 800 });

    // Set expiry to +5 days for clean live state screenshot
    await adminPage.click('[data-quick-days="5"]');
    await adminPage.click('#btnSaveConfig');
    await adminPage.waitForSelector('#expiryBanner.ok-live');

    // ===== 3. /join/ Live State (Desktop + Mobile) =====
    for (const vp of [
      { name: 'desktop', width: 1280, height: 800, isMobile: false, file: '06-join-live-desktop.png' },
      { name: 'mobile', width: 390, height: 844, isMobile: true, file: '07-join-live-mobile.png' },
    ]) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
      });
      attachErrorCollectors(page, `join-live-${vp.name}`);
      await page.goto(`${landingSrv.url}/join/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.status-badge.live');
      await page.waitForFunction(() => {
        const img = document.querySelector('#qrStateMount .qr-img');
        return img && img.complete && img.naturalWidth > 0;
      });
      await assertCleanViewport(page, `join-live-${vp.name}`);
      await snap(page, vp.file);

      // Verify collapsible fallback drawer opens cleanly
      await page.click('#btnToggleFallback');
      await page.waitForSelector('#fallbackDrawer:not(.hidden)');
      assert.match(await page.locator('#keeperWechatVal').innerText(), /momoyu_catkeeper/);
      await page.close();
    }

    // Run official qa-web compliance audit on live /join/
    const qaWebOutDir = path.join(outDir, 'qa-web-join');
    const qaRes = await runQaWeb(`${landingSrv.url}/join/`, qaWebOutDir);
    assert.equal(qaRes.exitCode, 0, 'qa-web exit code should be 0');
    assert.equal(qaRes.parsed.ok, true, `qa-web failed on /join/: ${JSON.stringify(qaRes.parsed.issues)}`);

    // ===== 4. /join/ Full/Expired Keeper Fallback State (Desktop + Mobile) =====
    await adminPage.check('#cfgIsFull');
    await adminPage.click('#btnSaveConfig');
    await adminPage.waitForTimeout(200);

    for (const vp of [
      { name: 'desktop', width: 1280, height: 800, isMobile: false, file: '08-join-fallback-desktop.png' },
      { name: 'mobile', width: 390, height: 844, isMobile: true, file: '09-join-fallback-mobile.png' },
    ]) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
      });
      attachErrorCollectors(page, `join-fallback-${vp.name}`);
      await page.goto(`${landingSrv.url}/join/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.status-badge.fallback');
      assert.match(await page.locator('#keeperWechatVal').innerText(), /momoyu_catkeeper/);
      await page.waitForFunction(() => {
        const img = document.querySelector('.keeper-qr-wrap img');
        return img && img.complete && img.naturalWidth > 0;
      });
      await assertCleanViewport(page, `join-fallback-${vp.name}`);
      await snap(page, vp.file);
      await page.close();
    }

    // ===== 5. /join/ WeCom Permanent Live QR State (Desktop) =====
    await adminPage.click('[data-mode-opt="wecom_live"]');
    await adminPage.click('#btnSaveConfig');
    await adminPage.waitForSelector('#expiryBanner', { state: 'hidden' });

    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      attachErrorCollectors(page, 'join-wecom-desktop');
      await page.goto(`${landingSrv.url}/join/`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.status-badge.wecom');
      assert.match(await page.locator('#qrStateMount').innerText(), /永久活码/);
      await assertCleanViewport(page, 'join-wecom-desktop');
      await snap(page, '10-join-wecom-desktop.png');
      await page.close();
    }

    // Restore normal wechat_group live state for companion tests
    await adminPage.click('[data-mode-opt="wechat_group"]');
    await adminPage.uncheck('#cfgIsFull');
    await adminPage.click('[data-quick-days="5"]');
    await adminPage.click('#btnSaveConfig');
    await adminPage.waitForSelector('#expiryBanner.ok-live');

    // ===== 6. /join/#wish Private Wishbox (Desktop + Mobile + Receipt + XSS check) =====
    {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      attachErrorCollectors(page, 'join-wishbox-desktop');
      await page.goto(`${landingSrv.url}/join/#wish`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#panel-wish:not(.hidden)');
      await assertCleanViewport(page, 'join-wishbox-desktop');
      await snap(page, '11-join-wishbox-desktop.png');

      await page.click('[data-wish-cat="hat"]');
      await page.click('.prompt-chip >> nth=0');
      await page.fill('#wishContent', '想给奶盖加一顶小草莓贝雷帽 <script>window.__xss=1</script>');
      await page.fill('#wishContact', 'wx_strawberry_cat');
      await page.waitForTimeout(1300);
      await page.click('#wishSubmitBtn');
      await page.waitForSelector('#wishReceiptSection:not(.hidden)');
      assert.match(await page.locator('#receiptCode').innerText(), /回执 #W-/);
      await snap(page, '13-join-wishbox-receipt-desktop.png');
      await page.close();

      const mPage = await browser.newPage({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      });
      attachErrorCollectors(mPage, 'join-wishbox-mobile');
      await mPage.goto(`${landingSrv.url}/join/#wish`, { waitUntil: 'networkidle' });
      await mPage.waitForSelector('#panel-wish:not(.hidden)');
      await assertCleanViewport(mPage, 'join-wishbox-mobile');
      await snap(mPage, '12-join-wishbox-mobile.png');
      await mPage.close();
    }

    // ===== 7. Website Zero-Intrusion Embeds (Home Footer, /cat/ modal, /play/ modal) =====
    {
      const homePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      attachErrorCollectors(homePage, 'embed-home', { ignoreNetworkErrors: true });
      await homePage.goto(`${landingSrv.url}/`, { waitUntil: 'networkidle' });
      const footer = homePage.locator('footer');
      await footer.scrollIntoViewIfNeeded();
      assert.match(await footer.innerText(), /桌角养猫群/);
      assert.match(await footer.innerText(), /小猫许愿箱/);
      await assertCleanViewport(homePage, 'embed-home');
      await footer.screenshot({ path: path.join(outDir, '14-embed-home-footer.png') });
      screenshots.push('14-embed-home-footer.png');
      await homePage.close();

      const catPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      attachErrorCollectors(catPage, 'embed-cat', { ignoreNetworkErrors: true });
      await catPage.goto(`${landingSrv.url}/cat/`, { waitUntil: 'networkidle' });
      await catPage.click('#generateBtn');
      await catPage.waitForSelector('#certDialog[open]');
      await catPage.waitForSelector('#certCommunityStrip');
      await catPage.locator('#certCommunityStrip').scrollIntoViewIfNeeded();
      assert.match(await catPage.locator('#certCommunityStrip').innerText(), /桌角养猫群/);
      await snap(catPage, '15-embed-cat-cert-modal.png', { fullPage: false });
      await catPage.close();

      const playPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      attachErrorCollectors(playPage, 'embed-play', { ignoreNetworkErrors: true });
      await playPage.goto(`${landingSrv.url}/play/`, { waitUntil: 'networkidle' });
      await playPage.click('#finishNowBtn');
      await playPage.waitForSelector('#settlementModal.open');
      await playPage.waitForSelector('#playCommunityStrip');
      assert.match(await playPage.locator('#playCommunityStrip').innerText(), /桌角养猫群/);
      await snap(playPage, '16-embed-play-settlement-modal.png', { fullPage: false });
      await playPage.close();
    }

    // ===== 8. Desktop Companion Panel 344x576 (Entry A/B + Live/Fallback/Wish/Offline) =====
    {
      const cpPage = await browser.newPage({ viewport: { width: 344, height: 576 } });
      attachErrorCollectors(cpPage, 'companion-panel', { ignoreNetworkErrors: true });
      await cpPage.addInitScript((apiBase) => {
        window.__MOMOYU_COMMUNITY_API__ = apiBase;
      }, gw.url);

      await cpPage.goto(`${appSrv.url}/menu.html`, { waitUntil: 'networkidle' });
      await cpPage.waitForSelector('#btn-friends-community-entry');
      assert.equal(await cpPage.locator('#btn-friends-community-entry').count(), 1, 'Exactly one nudge button on Friends tab');
      await assertCleanViewport(cpPage, 'companion-friends');
      await snap(cpPage, '17-companion-friends-nudge.png', { fullPage: false });

      // Verify zero duplicate nudge buttons on Toolbox & Cats tabs (R1 P0 regression guard)
      await cpPage.click('#tab-btn-toolbox');
      await cpPage.waitForTimeout(120);
      assert.equal(await cpPage.locator('#btn-friends-community-entry').count(), 0, 'Toolbox tab must have zero community nudge buttons');
      await cpPage.click('#tab-btn-cats');
      await cpPage.waitForTimeout(120);
      assert.equal(await cpPage.locator('#btn-friends-community-entry').count(), 0, 'Cats tab must have zero community nudge buttons');
      await cpPage.click('#tab-btn-friends');
      await cpPage.waitForSelector('#btn-friends-community-entry');

      // Entry A -> Slide-up sheet (Live QR)
      await cpPage.click('#btn-friends-community-entry');
      await cpPage.waitForSelector('#cp-community-sheet .cp-comm-qr-frame img');
      await cpPage.waitForFunction(() => {
        const img = document.querySelector('#cp-community-sheet .cp-comm-qr-frame img');
        return img && img.complete && img.naturalWidth > 0;
      });
      await cpPage.waitForTimeout(240);
      await snap(cpPage, '18-companion-sheet-join-live.png', { fullPage: false });

      // Switch to Wishbox tab inside sheet -> verify env checkbox checked by default, submit real wish
      await cpPage.click('#cp-community-sheet [data-comm-tab="wish"]');
      await cpPage.waitForSelector('#cp-comm-wish-form');
      assert.equal(await cpPage.isChecked('#cp-comm-include-env'), true, 'Desktop env checkbox must default checked');
      await cpPage.fill('#cp-comm-wish-text', '伴侣面板直接投递：想给黑米加副复古金丝眼镜！');
      await cpPage.fill('#cp-comm-wish-contact', 'wx_desktop_heimi');
      await cpPage.waitForTimeout(240);
      await snap(cpPage, '20-companion-sheet-wishbox.png', { fullPage: false });
      await cpPage.waitForTimeout(1300);
      await cpPage.click('#cp-comm-wish-submit');
      await cpPage.waitForSelector('#cp-comm-wish-receipt');
      await cpPage.click('#cp-comm-close-btn');

      // Entry B inside Settings view
      await cpPage.click('#btn-header-settings');
      await cpPage.waitForSelector('#btn-settings-community-entry');
      await cpPage.locator('#btn-settings-community-entry').scrollIntoViewIfNeeded();
      await assertCleanViewport(cpPage, 'companion-settings');
      await snap(cpPage, '21-companion-settings-entry.png', { fullPage: false });

      // Set backend full -> verify companion sheet fallback keeper copy UI
      await adminPage.check('#cfgIsFull');
      await adminPage.click('#btnSaveConfig');
      await adminPage.waitForTimeout(150);

      await cpPage.click('#btn-settings-community-entry');
      await cpPage.click('#cp-community-sheet [data-comm-tab="join"]');
      await cpPage.waitForSelector('#cp-comm-keeper-wx');
      assert.match(await cpPage.locator('#cp-comm-keeper-wx').innerText(), /momoyu_catkeeper/);
      await cpPage.waitForTimeout(240);
      await snap(cpPage, '19-companion-sheet-join-fallback.png', { fullPage: false });
      await cpPage.click('#cp-comm-close-btn');

      // Offline graceful degradation test
      await cpPage.route('**/api/community/config', (route) => route.abort('internetdisconnected'));
      await cpPage.click('#btn-settings-community-entry');
      await cpPage.click('#cp-community-sheet [data-comm-tab="join"]');
      await cpPage.waitForSelector('#cp-comm-offline-box');
      assert.match(await cpPage.locator('#cp-comm-offline-box').innerText(), /小猫暂时连不上网络/);
      await cpPage.waitForTimeout(240);
      await snap(cpPage, '22-companion-sheet-offline.png', { fullPage: false });
      await cpPage.close();
    }

    // ===== 9. Verify Admin Inbox received both web & desktop wishes with XSS escaped & full-group banner =====
    await adminPage.reload({ waitUntil: 'networkidle' });
    await adminPage.waitForSelector('#inboxList .wish-item');
    await adminPage.waitForSelector('#expiryBanner.warn-48');
    assert.match(await adminPage.locator('#expiryBanner').innerText(), /满 200 人/);
    const xssTriggered = await adminPage.evaluate(() => Boolean(window.__xss));
    assert.equal(xssTriggered, false, 'XSS payload must NEVER execute in admin inbox');
    const inboxText = await adminPage.locator('#inboxList').innerText();
    assert.match(inboxText, /想给奶盖加一顶小草莓贝雷帽/);
    assert.match(inboxText, /想给黑米加副复古金丝眼镜/);
    assert.match(inboxText, /v0\.6\.5/);
    await adminPage.evaluate(() => window.scrollTo(0, 0));
    await adminPage.waitForTimeout(100);
    await snap(adminPage, '23-admin-inbox-verified.png');
    await adminPage.close();

    assert.deepEqual(pageErrors, [], `Page errors found: ${pageErrors.join(' | ')}`);
    assert.deepEqual(consoleErrors, [], `Console errors found: ${consoleErrors.join(' | ')}`);

    const summary = {
      ok: true,
      engine: gw.community.engine,
      screenshotsCount: screenshots.length,
      screenshots,
      qaWebJoin: {
        ok: qaRes.parsed.ok,
        errors: qaRes.parsed.summary?.errors ?? 0,
        warnings: qaRes.parsed.summary?.warnings ?? 0,
        viewports: qaRes.parsed.viewports,
      },
      consoleErrors,
      pageErrors,
    };
    fs.writeFileSync(path.join(outDir, 'e2e-summary.json'), JSON.stringify(summary, null, 2) + '\n');
    console.log('PASS: verify-community-join-e2e', JSON.stringify(summary));
  } finally {
    await browser.close();
    landingSrv.server.close();
    appSrv.server.close();
    await gw.close();
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
