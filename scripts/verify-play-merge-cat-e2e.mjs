#!/usr/bin/env node
/**
 * 《合成大摸鱼》桌面端 (1440×900) + 手机竖屏 (390×844) Playwright 端到端验收与实拍脚本
 * 核验：0 console error、0 pageerror、0 404、0 外部 CDN 请求、0 横向溢出，并输出 5 张高清验收截图
 */
import assert from 'node:assert/strict';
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

    // 核验 0 横向溢出
    const desktopOverflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    assert.ok(
      desktopOverflow.scrollW <= desktopOverflow.clientW,
      `Desktop horizontal overflow: ${JSON.stringify(desktopOverflow)}`,
    );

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

    const dropsAfterClick = await page.evaluate(() => window.__MOMOYU_PLAY__.getSnapshot().dropCount);
    assert.ok(dropsAfterClick >= 3, `Expected >=3 drops, got ${dropsAfterClick}`);

    // 演示高阶合成：投入黑米(5)与两只花卷(6)并碰撞合成奶盖(7) + 再合出海边大猫皇(8)
    await page.evaluate(() => {
      const eng = window.__MOMOYU_PLAY__.engine;
      eng.spawnTierAt(5, 118, 470, { vx: 0, vy: 0 });
      eng.spawnTierAt(6, 200, 445, { vx: 55, vy: 0 });
      eng.spawnTierAt(6, 286, 445, { vx: -55, vy: 0 });
    });
    await page.waitForTimeout(420);

    // 触发 7+7 合成 8 阶海边大猫皇瞬间（带烟花与气泡）
    await page.evaluate(() => {
      const eng = window.__MOMOYU_PLAY__.engine;
      const naigai = eng.bodies.find((b) => b.tier === 7);
      if (naigai) {
        eng.spawnTierAt(7, Math.min(310, naigai.x + 86), Math.max(220, naigai.y - 36), { vx: -70, vy: 0 });
      }
    });
    await page.waitForTimeout(260);
    // 截图 2：高阶合成动画瞬间（含海边大猫皇/黑米/花卷/奶盖 + 气泡与烟花粒子）
    await page.screenshot({ path: path.join(shotDir, '02-high-tier-merge.png') });

    const snapHigh = await page.evaluate(() => window.__MOMOYU_PLAY__.getSnapshot());
    assert.ok(snapHigh.maxTier >= 7, `Expected maxTier >= 7, got ${snapHigh.maxTier}`);
    assert.ok(snapHigh.redeemCode && snapHigh.redeemCode.code.length === 6, 'Redeem code must be unlocked');

    // 点击「生成段位证」触发完整结算弹窗
    await page.click('#finishNowBtn');
    await page.waitForSelector('#settlementModal.open');
    await page.waitForTimeout(250);

    // 核验 900×1200 段位证原图与 6 位兑换码显示
    const posterCheck = await page.evaluate(async () => {
      const img = document.getElementById('posterImg');
      await img.decode();
      const code = document.getElementById('redeemCodeText')?.textContent?.trim() || '';
      return {
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        srcPrefix: img.src.slice(0, 22),
        dataUrl: img.src,
        code,
      };
    });
    assert.equal(posterCheck.naturalWidth, 900, 'Poster width must be 900');
    assert.equal(posterCheck.naturalHeight, 1200, 'Poster height must be 1200');
    assert.equal(posterCheck.srcPrefix, 'data:image/png;base64,');
    assert.equal(posterCheck.code.length, 6, 'Displayed redeem code must be 6 chars');

    // 截图 3：结算「今日摸鱼段位证」+ 6 位海边配饰兑换码弹窗
    await page.screenshot({ path: path.join(shotDir, '03-settlement-poster-code.png') });

    // 导出截图 4：Canvas 导出的 900×1200 段位证原图 PNG
    const b64 = posterCheck.dataUrl.replace(/^data:image\/png;base64,/, '');
    fs.writeFileSync(path.join(shotDir, '04-exported-poster.png'), Buffer.from(b64, 'base64'));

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

    const mobileOverflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    assert.ok(
      mobileOverflow.scrollW <= mobileOverflow.clientW,
      `Mobile horizontal overflow: ${JSON.stringify(mobileOverflow)}`,
    );

    // 截图 5（对应 01-opening-mobile.png）：手机 390×844 开局海边舞台
    await page.screenshot({ path: path.join(shotDir, '01-opening-mobile.png') });

    // 真实触屏投放并跑完至结算弹窗
    const box = await page.locator('#gameCanvas').boundingBox();
    assert.ok(box && box.width > 260, 'Mobile canvas must be visible');
    for (const frac of [0.35, 0.52, 0.66]) {
      await page.mouse.move(box.x + box.width * frac, box.y + 70);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(420);
    }

    // 通过物理溢出或调用 finishGame 跑通移动端完整结算弹窗
    await page.evaluate(() => {
      const eng = window.__MOMOYU_PLAY__.engine;
      eng.spawnTierAt(6, 175, 450, { vx: 50, vy: 0 });
      eng.spawnTierAt(6, 255, 450, { vx: -50, vy: 0 });
    });
    await page.waitForTimeout(450);
    await page.evaluate(() => window.__MOMOYU_PLAY__.engine.finishGame());
    await page.waitForSelector('#settlementModal.open');
    await page.waitForTimeout(200);

    const modalOverflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    assert.ok(
      modalOverflow.scrollW <= modalOverflow.clientW,
      `Mobile modal horizontal overflow: ${JSON.stringify(modalOverflow)}`,
    );

    await page.close();
  }

  assert.deepEqual(issues, [], `Found E2E issues:\n${issues.join('\n')}`);
  console.log('PASS verify-play-merge-cat-e2e: desktop(1440x900) + mobile(390x844), 0 errors, 5 screenshots saved.');
} finally {
  await browser.close();
  srv.server.close();
}
