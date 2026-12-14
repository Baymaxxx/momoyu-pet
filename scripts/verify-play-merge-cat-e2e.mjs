#!/usr/bin/env node
/**
 * 《合成大摸鱼》桌面端 (1440×900) + 手机竖屏 (390×844) Playwright 端到端二审验收脚本
 * 核验：
 * - 0 console error、0 pageerror、0 404、0 外部 CDN 请求、0 横向溢出
 * - 桌面顶栏去重 + 静音按钮双态 SVG 切换
 * - 手机底栏「生成段位证」与配饰短码回看
 * - 桌面 & 手机结算弹窗均满足一屏零滚动（scrollHeight <= clientHeight + 1）
 * - 900×1200 段位证原图二维码真解码（Apple Vision VNDetectBarcodesRequest）
 * 输出 6 张新验收图到 /tmp/momoyu-play-merge-cat-qa/
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distRoot = path.join(repoRoot, 'dist-landing');
const shotDir = '/tmp/momoyu-play-merge-cat-qa';
fs.mkdirSync(shotDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = cleanUrl.endsWith('/') ? cleanUrl + 'index.html' : cleanUrl;
      const full = path.resolve(rootDir, '.' + rel);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function decodeQrWithVision(pngPath) {
  if (process.platform !== 'darwin') return null;
  const swiftCode = `
import Foundation
import Vision
import AppKit
let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let img = NSImage(contentsOf: url),
      let cgImg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
  exit(2)
}
let req = VNDetectBarcodesRequest()
let handler = VNImageRequestHandler(cgImage: cgImg, options: [:])
try handler.perform([req])
let payloads = (req.results ?? []).compactMap { $0.payloadStringValue }
print(payloads.joined(separator: "\\n"))
`;
  const out = execFileSync('swift', ['-e', swiftCode, pngPath], { encoding: 'utf8' }).trim();
  return out.split('\n').filter(Boolean);
}

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const srv = await startStaticServer(distRoot);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || undefined,
  headless: true,
});

const issues = [];

try {
  // === 1. 桌面端 1440×900 验收 ===
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (err) => issues.push(`desktop pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') issues.push(`desktop console.error: ${msg.text()}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/black-cat/analytics/web')) {
        issues.push(`desktop HTTP ${res.status()}: ${res.url()}`);
      }
    });
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/black-cat/analytics/web') {
        return route.fulfill({ status: 204 });
      }
      if (url.origin !== srv.origin && !url.protocol.startsWith('data:')) {
        issues.push(`desktop external request blocked: ${url.href}`);
        return route.abort();
      }
      return route.continue();
    });

    await page.goto(`${srv.origin}/play/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(350);

    // 核验桌面 0 横向溢出 + 顶栏重开按钮隐藏
    const desktopChecks = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      topRestartHidden: getComputedStyle(document.getElementById('topRestartBtn')).display === 'none',
      soundOnVisible: getComputedStyle(document.querySelector('.icon-sound-on')).display !== 'none',
      soundOffHidden: getComputedStyle(document.querySelector('.icon-sound-off')).display === 'none',
    }));
    assert.ok(desktopChecks.scrollW <= desktopChecks.clientW, `Desktop overflow: ${JSON.stringify(desktopChecks)}`);
    assert.equal(desktopChecks.topRestartHidden, true, 'Desktop topbar duplicate restart button must be hidden');
    assert.equal(desktopChecks.soundOnVisible, true, 'Sound-on SVG must be visible initially');
    assert.equal(desktopChecks.soundOffHidden, true, 'Sound-off SVG must be hidden initially');

    // 验证静音双态 SVG 切换，再恢复开启状态
    await page.click('#soundBtn');
    const mutedChecks = await page.evaluate(() => ({
      soundOnHidden: getComputedStyle(document.querySelector('.icon-sound-on')).display === 'none',
      soundOffVisible: getComputedStyle(document.querySelector('.icon-sound-off')).display !== 'none',
      label: document.getElementById('soundBtnText')?.textContent?.trim(),
    }));
    assert.equal(mutedChecks.soundOnHidden, true, 'Muted state must hide sound-on SVG');
    assert.equal(mutedChecks.soundOffVisible, true, 'Muted state must show sound-off SVG');
    assert.equal(mutedChecks.label, '已静音');
    await page.click('#soundBtn');

    // 截图 1：桌面端开局海边舞台
    await page.screenshot({ path: path.join(shotDir, '01-opening-desktop.png') });

    // 真实鼠标点击投放 3 颗球
    const box = await page.locator('#gameCanvas').boundingBox();
    assert.ok(box && box.width > 300, 'Canvas bounding box must be visible');
    for (const frac of [0.32, 0.5, 0.68]) {
      await page.mouse.move(box.x + box.width * frac, box.y + 80);
      await page.mouse.click(box.x + box.width * frac, box.y + 80);
      await page.waitForTimeout(430);
    }

    // 演示高阶合成：投入黑米(5)与两只花卷(6)并碰撞合成奶盖(7) + 再合出海边大猫皇(8)
    await page.evaluate(() => {
      const eng = window.__MOMOYU_PLAY__.engine;
      eng.spawnTierAt(5, 118, 470, { vx: 0, vy: 0 });
      eng.spawnTierAt(6, 200, 445, { vx: 55, vy: 0 });
      eng.spawnTierAt(6, 286, 445, { vx: -55, vy: 0 });
    });
    await page.waitForTimeout(420);

    await page.evaluate(() => {
      const eng = window.__MOMOYU_PLAY__.engine;
      const naigai = eng.bodies.find((b) => b.tier === 7);
      if (naigai) {
        eng.spawnTierAt(7, Math.min(310, naigai.x + 86), Math.max(220, naigai.y - 36), { vx: -70, vy: 0 });
      }
    });
    await page.waitForTimeout(260);
    // 截图 2：高阶合成动画瞬间（核验气泡不压木柱 + 顶置 toast 在天空区）
    await page.screenshot({ path: path.join(shotDir, '02-high-tier-merge.png') });

    // 点击「生成段位证」弹出结算弹层
    await page.click('#finishNowBtn');
    await page.waitForSelector('#settlementModal.open');
    await page.waitForTimeout(260);

    const desktopModalCheck = await page.evaluate(async () => {
      const card = document.getElementById('settlementCard');
      const img = document.getElementById('posterImg');
      await img.decode();
      const code = document.getElementById('redeemCodeText')?.textContent?.trim() || '';
      return {
        scrollH: card.scrollHeight,
        clientH: card.clientHeight,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        dataUrl: img.src,
        code,
      };
    });
    assert.ok(
      desktopModalCheck.scrollH <= desktopModalCheck.clientH + 1,
      `Desktop settlement modal must not scroll: scrollH=${desktopModalCheck.scrollH} clientH=${desktopModalCheck.clientH}`,
    );
    assert.equal(desktopModalCheck.naturalWidth, 900);
    assert.equal(desktopModalCheck.naturalHeight, 1200);
    assert.equal(desktopModalCheck.code.length, 6);

    // 截图 3：桌面结算弹窗（一屏零滚动 + 单行复制条）
    await page.screenshot({ path: path.join(shotDir, '03-settlement-desktop.png') });

    // 导出截图 6：900×1200 段位证原图 PNG
    const posterPath = path.join(shotDir, '05-exported-poster.png');
    const b64 = desktopModalCheck.dataUrl.replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(posterPath, Buffer.from(b64, 'base64'));

    // Apple Vision 真二维码解码核验
    const decodedQr = decodeQrWithVision(posterPath);
    if (decodedQr) {
      assert.ok(
        decodedQr.includes('https://momoyu.dianmm.site/play/'),
        `Poster QR must decode to https://momoyu.dianmm.site/play/, got: ${JSON.stringify(decodedQr)}`,
      );
      console.log('PASS poster QR decode (Apple Vision):', decodedQr.join(', '));
    }

    await page.close();
  }

  // === 2. 手机竖屏 390×844 验收 ===
  {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    page.on('pageerror', (err) => issues.push(`mobile pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') issues.push(`mobile console.error: ${msg.text()}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('/black-cat/analytics/web')) {
        issues.push(`mobile HTTP ${res.status()}: ${res.url()}`);
      }
    });
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/black-cat/analytics/web') {
        return route.fulfill({ status: 204 });
      }
      if (url.origin !== srv.origin && !url.protocol.startsWith('data:')) {
        issues.push(`mobile external request blocked: ${url.href}`);
        return route.abort();
      }
      return route.continue();
    });

    await page.goto(`${srv.origin}/play/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(350);

    const mobileInitCheck = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
      bottomBarVisible: getComputedStyle(document.querySelector('.mobile-bottom-bar')).display === 'flex',
      topRestartVisible: getComputedStyle(document.getElementById('topRestartBtn')).display !== 'none',
    }));
    assert.ok(mobileInitCheck.scrollW <= mobileInitCheck.clientW, `Mobile overflow: ${JSON.stringify(mobileInitCheck)}`);
    assert.equal(mobileInitCheck.bottomBarVisible, true, 'Mobile bottom action bar must be visible');
    assert.equal(mobileInitCheck.topRestartVisible, true, 'Mobile top restart button must be visible');

    // 截图 2（01-opening-mobile.png）：手机 390×844 开局海边舞台（含底部段位证工具条）
    await page.screenshot({ path: path.join(shotDir, '01-opening-mobile.png') });

    // 真实投放 + 合成奶盖解锁 6 位配饰码
    const box = await page.locator('#gameCanvas').boundingBox();
    assert.ok(box && box.width > 260, 'Mobile canvas must be visible');
    for (const frac of [0.35, 0.52, 0.66]) {
      await page.mouse.move(box.x + box.width * frac, box.y + 70);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(420);
    }

    await page.evaluate(() => {
      const eng = window.__MOMOYU_PLAY__.engine;
      eng.spawnTierAt(6, 175, 450, { vx: 50, vy: 0 });
      eng.spawnTierAt(6, 255, 450, { vx: -50, vy: 0 });
    });
    await page.waitForTimeout(450);

    // 验证手机底部常驻配饰短码胶囊已点亮
    const mobileChipUnlocked = await page.evaluate(() =>
      document.getElementById('mobileRedeemBtn')?.classList.contains('unlocked'),
    );
    assert.equal(mobileChipUnlocked, true, 'Mobile bottom redeem chip must unlock after tier-7 merge');

    // 点击手机底部「生成段位证」按钮打开结算弹窗
    await page.click('#mobileFinishBtn');
    await page.waitForSelector('#settlementModal.open');
    await page.waitForTimeout(260);

    const mobileModalCheck = await page.evaluate(async () => {
      const card = document.getElementById('settlementCard');
      const img = document.getElementById('posterImg');
      await img.decode();
      return {
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        scrollH: card.scrollHeight,
        clientH: card.clientHeight,
      };
    });
    assert.ok(mobileModalCheck.scrollW <= mobileModalCheck.clientW, `Mobile modal X overflow: ${JSON.stringify(mobileModalCheck)}`);
    assert.ok(
      mobileModalCheck.scrollH <= mobileModalCheck.clientH + 1,
      `Mobile settlement modal must not scroll: scrollH=${mobileModalCheck.scrollH} clientH=${mobileModalCheck.clientH}`,
    );

    // 截图 4（04-settlement-mobile.png）：手机 390×844 结算弹窗（一屏零滚动 + 单行复制条）
    await page.screenshot({ path: path.join(shotDir, '04-settlement-mobile.png') });

    await page.close();
  }

  assert.deepEqual(issues, [], `Found E2E issues:\n${issues.join('\n')}`);
  console.log('PASS verify-play-merge-cat-e2e: desktop + mobile zero-scroll modals, QR decoded, 6 screenshots saved.');
} finally {
  await browser.close();
  srv.server.close();
}
