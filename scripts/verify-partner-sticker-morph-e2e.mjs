#!/usr/bin/env node
/**
 * 摸摸鱼「搭子表情包 + 收藏合集 + 猫咪变身互动」全链路 Playwright 实拍验收与机检脚本
 * 落盘目录：/tmp/momoyu-partner-sticker-morph-qa/
 * 产出：
 *   01-panel-seaside.png
 *   02-panel-light.png
 *   03-panel-dark.png
 *   04-collection-manager.png
 *   05-collection-picker.png
 *   06-chat-bubbles-hover.png
 *   07-morph-poke-4frames.png (+ 4 individual frames)
 *   08-morph-burn-4frames.png (+ 4 individual frames)
 *   09-morph-cozy-4frames.png (+ 4 individual frames)
 *   manifest.json
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const distDir = path.join(repoRoot, 'dist');
const outDir = '/tmp/momoyu-partner-sticker-morph-qa';
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const pwModPath =
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/zhongshuai/Documents/ChatGPT/zimt/personal-qa/node_modules/playwright-core/index.mjs';
const { chromium } = await import(pathToFileURL(pwModPath).href);

function findChrome() {
  if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }
  const candidates = [];
  const cacheRoot = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(cacheRoot)) {
    for (const entry of fs.readdirSync(cacheRoot).sort().reverse()) {
      if (entry.startsWith('chromium-')) {
        candidates.push(
          path.join(cacheRoot, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(cacheRoot, entry, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        );
      }
    }
  }
  candidates.push(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  );
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('未找到 Chromium / Chrome 可执行文件');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
};

function serve(rootDir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let u = decodeURIComponent((req.url || '/').split('?')[0]);
      if (u.endsWith('/')) u += 'index.html';
      const full = path.resolve(rootDir, '.' + u);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port }));
  });
}

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

async function stitch4Frames(page, title, subtitle, frames, outputPath) {
  const dataUrls = frames.map((f) => ({
    label: f.label,
    src: `data:image/png;base64,${fs.readFileSync(f.file).toString('base64')}`,
  }));
  const stitchPage = await page.context().newPage();
  await stitchPage.setViewportSize({ width: 1360, height: 420 });
  await stitchPage.setContent(`<!doctype html>
  <html>
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        width: 1360px; height: 420px;
        background: #f7f1e6;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei UI", sans-serif;
        padding: 18px 20px;
        color: #242537;
      }
      .head {
        display: flex; align-items: baseline; justify-content: space-between;
        margin-bottom: 12px;
      }
      .title { font-size: 18px; font-weight: 800; letter-spacing: -0.01em; }
      .sub { font-size: 12.5px; color: #5e554e; font-weight: 600; }
      .row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
      .card {
        background: #fffdf8;
        border: 2px solid #242537;
        border-radius: 16px;
        box-shadow: 0 3px 0 #242537;
        overflow: hidden;
        display: flex; flex-direction: column;
      }
      .img-wrap { width: 100%; height: 300px; display: flex; align-items: center; justify-content: center; background: #ede6da; }
      .img-wrap img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .cap {
        height: 40px; padding: 0 12px;
        display: flex; align-items: center; justify-content: space-between;
        border-top: 1.5px solid #242537;
        background: #fffdf1;
        font-size: 13px; font-weight: 750;
      }
      .step {
        display: inline-flex; align-items: center; justify-content: center;
        padding: 2px 8px; border-radius: 999px;
        background: #ffcf45; border: 1.5px solid #242537; font-size: 11px; font-weight: 800;
      }
    </style>
  </head>
  <body>
    <div class="head">
      <div class="title">${title}</div>
      <div class="sub">${subtitle}</div>
    </div>
    <div class="row">
      ${dataUrls
        .map(
          (f, i) => `<div class="card">
            <div class="img-wrap"><img src="${f.src}" /></div>
            <div class="cap"><span>${f.label}</span><span class="step">帧 ${i + 1}/4</span></div>
          </div>`,
        )
        .join('')}
    </div>
  </body>
  </html>`);
  await stitchPage.waitForTimeout(80);
  await stitchPage.screenshot({ path: outputPath });
  await stitchPage.close();
}

const { server, port } = await serve(distDir);
const baseUrl = `http://127.0.0.1:${port}`;
const chromeBin = findChrome();
const browser = await chromium.launch({
  executablePath: chromeBin,
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox'],
});

const consoleErrors = [];
const http404s = [];
const screenshots = {};
const checks = {};

try {
  // =========================================================================
  // PART 1: Companion Panel (344 x 576) - 3 themes + Collection Manager + Picker + Chat Bubbles
  // =========================================================================
  const ctx = await browser.newContext({
    viewport: { width: 344, height: 576 },
    deviceScaleFactor: 2,
  });
  const page = await ctx.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[menu] ${msg.text()}`);
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(`[menu:pageerror] ${err.message}`);
  });
  page.on('response', (res) => {
    if (res.status() === 404) http404s.push(res.url());
  });

  // Pre-seed theme, sticker state (favorites + recent + custom collections), and open Coach chat room cleanly
  await page.addInitScript(() => {
    localStorage.setItem('momoyu_apple_theme_v1', 'seaside');
    localStorage.setItem('momoyu_autostart_nudge_dismissed_v1', '1');
    localStorage.setItem(
      'momoyu_partner_stickers_v1',
      JSON.stringify({
        version: 1,
        favorites: ['05', '07', '12'],
        collections: [
          { id: 'col_moyu', name: '摸鱼专用', stickerIds: ['05', '01', '06', '04'], createdAt: 1734200000000 },
          { id: 'col_eat', name: '干饭催人', stickerIds: ['08', '09'], createdAt: 1734200001000 },
        ],
        recentIds: ['07', '02', '12', '05', '08'],
      }),
    );
  });

  await page.goto(`${baseUrl}/menu.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);

  // Enter Coach Cat ("小橘官猫") chat room
  const coachCard = page.locator('[data-enter-room="__coach__"]').first();
  await coachCard.click();
  await page.waitForTimeout(250);

  // Open sticker picker popover
  await page.locator('#btn-sticker-picker').click();
  await page.waitForTimeout(260);

  // Inspect panel geometry, 0 repeated text, 0 color emoji, 0 horizontal overflow
  const panelAudit = await page.evaluate(() => {
    const pop = document.querySelector('#cp-sticker-popover');
    const cells = Array.from(document.querySelectorAll('.cp-sticker-cell'));
    const textInsideCells = cells.map((c) => (c.textContent || '').trim()).filter(Boolean);
    const popoverText = pop ? pop.textContent || '' : '';
    const popRect = pop ? pop.getBoundingClientRect() : null;
    const composerRect = document.querySelector('.cp-composer')?.getBoundingClientRect() ?? null;
    return {
      popoverWidth: popRect ? Math.round(popRect.width) : 0,
      popoverHeight: popRect ? Math.round(popRect.height) : 0,
      popoverBottom: popRect ? Math.round(popRect.bottom) : 0,
      composerTop: composerRect ? Math.round(composerRect.top) : 0,
      cellCount: cells.length,
      repeatedTextCells: textInsideCells.length,
      popoverText,
      docOverflowX: document.documentElement.scrollWidth - window.innerWidth,
      popoverOverflowX: pop ? pop.scrollWidth - pop.clientWidth : 0,
    };
  });
  assert.equal(panelAudit.cellCount, 16, 'All tab must show 16 stickers');
  assert.equal(panelAudit.repeatedTextCells, 0, 'Zero repeated text allowed under sticker cells');
  assert.equal(EMOJI_RE.test(panelAudit.popoverText), false, 'Zero system color emojis in popover');
  assert.ok(panelAudit.docOverflowX <= 0, `Horizontal overflow detected: ${panelAudit.docOverflowX}`);
  assert.ok(panelAudit.popoverOverflowX <= 0, `Popover horizontal overflow: ${panelAudit.popoverOverflowX}`);
  assert.ok(panelAudit.popoverBottom < panelAudit.composerTop, 'Popover must float cleanly above composer');
  checks.panelAudit = panelAudit;

  // Hover one sticker cell slightly to show hover highlight? Keep clean natural state for seaside screenshot
  const p01 = path.join(outDir, '01-panel-seaside.png');
  await page.screenshot({ path: p01 });
  screenshots['01-panel-seaside.png'] = p01;

  // Switch to light theme ("奶油暖纸")
  await page.evaluate(() => {
    document.documentElement.dataset.momoyuTheme = 'light';
    document.documentElement.dataset.momoyuDark = '0';
  });
  await page.waitForTimeout(180);
  const p02 = path.join(outDir, '02-panel-light.png');
  await page.screenshot({ path: p02 });
  screenshots['02-panel-light.png'] = p02;

  // Switch to dark theme ("胡桃深炭")
  await page.evaluate(() => {
    document.documentElement.dataset.momoyuTheme = 'dark';
    document.documentElement.dataset.momoyuDark = '1';
  });
  await page.waitForTimeout(180);
  const p03 = path.join(outDir, '03-panel-dark.png');
  await page.screenshot({ path: p03 });
  screenshots['03-panel-dark.png'] = p03;

  // Switch back to seaside for Collection Manager screenshot (04)
  await page.evaluate(() => {
    document.documentElement.dataset.momoyuTheme = 'seaside';
    document.documentElement.dataset.momoyuDark = '0';
  });
  await page.waitForTimeout(120);

  // Click custom collection tab "摸鱼专用" then click "管理"
  await page.locator('[data-st-tab="col:col_moyu"]').click();
  await page.waitForTimeout(150);
  await page.locator('[data-st-edit-col="col_moyu"]').click();
  await page.waitForTimeout(220);

  const mgrText = await page.locator('#cp-sticker-popover').innerText();
  assert.ok(mgrText.includes('摸鱼专用'), 'Manager view must display 摸鱼专用');
  assert.equal(EMOJI_RE.test(mgrText), false, 'Zero system color emojis in collection manager');
  const p04 = path.join(outDir, '04-collection-manager.png');
  await page.screenshot({ path: p04 });
  screenshots['04-collection-manager.png'] = p04;

  // Return to picker & send a sticker (07 戳戳搭子) to Coach Cat (auto-closes popover & coach replies!)
  await page.locator('#btn-st-mgr-back').click();
  await page.waitForTimeout(140);
  await page.locator('[data-st-tab="all"]').click();
  await page.waitForTimeout(120);
  await page.locator('.cp-sticker-cell[data-st-send="07"]').click();
  await page.waitForTimeout(300);

  // Also send a normal text message so chat shows mixed legacy text + frameless stickers!
  await page.fill('#cp-whisper-input', '下午三点一起点杯冰拿铁呀');
  await page.locator('.cp-send-btn').click();
  await page.waitForTimeout(2100); // wait for Coach Cat sticker auto-reply!

  const chatAudit = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll('.cp-msg-sticker-row'));
    const mineCount = rows.filter((r) => r.classList.contains('mine')).length;
    const theirsCount = rows.filter((r) => r.classList.contains('theirs')).length;
    const textMsgs = Array.from(document.querySelectorAll('.cp-msg')).map((e) => (e.textContent || '').trim());
    const hasRepeatedStickerLabel = rows.some((r) => (r.textContent || '').includes('[表情]'));
    const rowBgTransparent = rows.every((r) => {
      const art = r.querySelector('.cp-msg-sticker-art');
      if (!art) return false;
      const cs = getComputedStyle(art);
      return cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.borderStyle === 'none';
    });
    return {
      stickerRowCount: rows.length,
      mineCount,
      theirsCount,
      textMsgCount: textMsgs.length,
      hasRepeatedStickerLabel,
      rowBgTransparent,
      chatOverflowX: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  assert.ok(chatAudit.mineCount >= 1, 'Expected at least 1 outgoing sticker bubble');
  assert.ok(chatAudit.theirsCount >= 1, 'Expected Coach Cat auto-reply incoming sticker bubble');
  assert.equal(chatAudit.hasRepeatedStickerLabel, false, 'Sticker bubble must never repeat [表情] text');
  assert.equal(chatAudit.rowBgTransparent, true, 'Sticker bubble art must be completely frameless/transparent');
  checks.chatAudit = chatAudit;
  checks.coachAutoReplyVerified = chatAudit.theirsCount >= 1;

  // Hover the incoming Coach Cat sticker row to capture 06-chat-bubbles-hover.png!
  const theirsStickerRow = page.locator('.cp-msg-sticker-row.theirs').last();
  await theirsStickerRow.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  await theirsStickerRow.hover();
  await page.waitForTimeout(260);
  const p06 = path.join(outDir, '06-chat-bubbles-hover.png');
  await page.screenshot({ path: p06 });
  screenshots['06-chat-bubbles-hover.png'] = p06;

  // Click the "收藏" button on the hovered sticker row to open the "收进合集" multi-select mini popover (05)!
  await theirsStickerRow.locator('[data-sticker-collect]').click();
  await page.locator('#cp-sticker-collect-menu').hover();
  await page.waitForTimeout(320);
  const cmVisible = await page.locator('#cp-sticker-collect-menu').isVisible();
  assert.equal(cmVisible, true, 'Multi-select collection picker popover must open');
  const p05 = path.join(outDir, '05-collection-picker.png');
  await page.screenshot({ path: p05 });
  screenshots['05-collection-picker.png'] = p05;

  await ctx.close();

  // =========================================================================
  // PART 2: Desktop Pet Stage 3-Stage 3400ms Morph Keyframes (poke / burn / cozy)
  // =========================================================================
  const petCtx = await browser.newContext({
    viewport: { width: 320, height: 300 },
    deviceScaleFactor: 2,
  });
  const petPage = await petCtx.newPage();
  petPage.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[pet] ${msg.text()}`);
  });
  petPage.on('pageerror', (err) => {
    consoleErrors.push(`[pet:pageerror] ${err.message}`);
  });
  petPage.on('response', (res) => {
    if (res.status() === 404) http404s.push(res.url());
  });

  await petPage.addInitScript(() => {
    localStorage.setItem('momoyu_apple_theme_v1', 'seaside');
    localStorage.setItem('momoyu_onboard_dismissed_v1', '1');
  });

  await petPage.goto(`${baseUrl}/index.html`, { waitUntil: 'networkidle' });
  await petPage.waitForTimeout(700);

  // Give QA capture page a subtle warm desk backdrop so transparent stickers/particles are crystal clear in collages
  await petPage.evaluate(() => {
    document.documentElement.style.setProperty(
      'background',
      'radial-gradient(circle at 50% 42%, #fdf9f0 0%, #ede4d5 100%)',
      'important',
    );
    const onboard = document.getElementById('momoyu-onboard-pill');
    if (onboard) onboard.classList.add('hidden');
  });
  await petPage.waitForTimeout(200);

  const morphScenarios = [
    {
      prefix: '07-morph-poke',
      title: '桌面猫咪三段式变身 · poke（戳戳搭子 · 来访搭子）',
      subtitle: '总时长 3400ms · 零重影交接 · 暖杏冲击波纹 + 花卷发来铭牌',
      payload: { stickerId: '07', role: 'guest', senderName: '花卷', source: 'manual_replay' },
      poofDelayMs: 190,
      performDelayMs: 360,
    },
    {
      prefix: '08-morph-burn',
      title: '桌面猫咪三段式变身 · burn（在改了在改了 · 本猫发出）',
      subtitle: '总时长 3400ms · 高频微颤 + 奶油蒸汽云与暖橘火苗粒子',
      payload: { stickerId: '02', role: 'self', source: 'manual_replay' },
      poofDelayMs: 190,
      performDelayMs: 560,
    },
    {
      prefix: '09-morph-cozy',
      title: '桌面猫咪三段式变身 · cozy（贴贴～ · 来访搭子）',
      subtitle: '总时长 3400ms · 软糯慢呼吸 + 柔粉飘升爱心 + 奶盖发来铭牌',
      payload: { stickerId: '12', role: 'guest', senderName: '奶盖', source: 'manual_replay' },
      poofDelayMs: 190,
      performDelayMs: 620,
    },
  ];

  checks.morphs = {};
  for (const sc of morphScenarios) {
    // Frame 1: Before morph (live cat visible, opacity === 1)
    const f1 = path.join(outDir, `${sc.prefix}-f1-before.png`);
    const beforeOpacity = await petPage.evaluate(() => {
      const c = document.getElementById('pet-canvas');
      return c ? getComputedStyle(c).opacity : '';
    });
    assert.equal(Number(beforeOpacity) > 0.9, true, `${sc.prefix}: live cat must be visible before morph`);
    await petPage.screenshot({ path: f1 });

    // Trigger morph
    const started = await petPage.evaluate((p) => {
      return window.__momoyuStickerMorph?.trigger(p) ?? false;
    }, sc.payload);
    assert.equal(started, true, `${sc.prefix}: morph trigger failed`);

    // Frame 2: Poof instant (~190ms -> right after t=130ms cat hide + Poof burst at peak bloom!)
    await petPage.waitForTimeout(sc.poofDelayMs ?? 190);
    const poofState = await petPage.evaluate(() => {
      const c = document.getElementById('pet-canvas');
      const stage = document.getElementById('sticker-morph-stage');
      const particles = document.querySelectorAll('#sticker-morph-stage .sm-particle').length;
      return {
        catOpacity: c ? getComputedStyle(c).opacity : 'missing',
        stageHidden: stage ? stage.classList.contains('hidden') : true,
        particles,
      };
    });
    assert.equal(poofState.catOpacity, '0', `${sc.prefix}: host cat MUST be opacity 0 at Poof instant (zero ghosting!)`);
    assert.equal(poofState.stageHidden, false, `${sc.prefix}: morph stage must be visible at Poof`);
    const f2 = path.join(outDir, `${sc.prefix}-f2-poof.png`);
    await petPage.screenshot({ path: f2 });

    // Frame 3: Mid-perform (semantic motion + particles + nameplate if guest)
    await petPage.waitForTimeout(sc.performDelayMs);
    const performState = await petPage.evaluate(() => {
      const c = document.getElementById('pet-canvas');
      const stage = document.getElementById('sticker-morph-stage');
      const img = document.querySelector('#sticker-morph-stage .sm-sticker-img');
      const nameplate = document.querySelector('#sticker-morph-stage .sm-nameplate');
      const stageRect = stage ? stage.getBoundingClientRect() : null;
      const imgRect = img ? img.getBoundingClientRect() : null;
      const particles = document.querySelectorAll('#sticker-morph-stage .sm-particle').length;
      return {
        catOpacity: c ? getComputedStyle(c).opacity : 'missing',
        phase: stage?.dataset.morphPhase || '',
        motion: stage?.dataset.morphMotion || '',
        particles,
        nameplateVisible: nameplate ? !nameplate.classList.contains('hidden') : false,
        nameplateText: nameplate ? (nameplate.textContent || '').trim() : '',
        imgTop: imgRect ? Math.round(imgRect.top) : -1,
        imgBottom: imgRect ? Math.round(imgRect.bottom) : -1,
        stageHeight: stageRect ? Math.round(stageRect.height) : -1,
        bottomMargin: stageRect && imgRect ? Math.round(stageRect.bottom - imgRect.bottom) : -1,
      };
    });
    assert.equal(performState.catOpacity, '0', `${sc.prefix}: host cat MUST stay opacity 0 during perform!`);
    assert.equal(performState.phase, 'perform', `${sc.prefix}: must be in perform phase`);
    assert.ok(performState.imgTop >= 40, `${sc.prefix}: sticker top (${performState.imgTop}) too close to top edge`);
    assert.ok(performState.bottomMargin >= 10, `${sc.prefix}: sticker bottom clipped (margin ${performState.bottomMargin})`);
    if (sc.payload.role === 'guest') {
      assert.equal(performState.nameplateVisible, true, `${sc.prefix}: guest nameplate must be visible`);
      assert.equal(performState.nameplateText, `${sc.payload.senderName}发来`);
    }
    const f3 = path.join(outDir, `${sc.prefix}-f3-perform.png`);
    await petPage.screenshot({ path: f3 });

    // Frame 4: After 3400ms complete restoration
    await petPage.waitForTimeout(3000);
    const afterState = await petPage.evaluate(() => {
      const c = document.getElementById('pet-canvas');
      const stage = document.getElementById('sticker-morph-stage');
      return {
        catOpacity: c ? getComputedStyle(c).opacity : 'missing',
        stageHidden: stage ? stage.classList.contains('hidden') : true,
        particles: document.querySelectorAll('#sticker-morph-stage .sm-particle').length,
      };
    });
    assert.equal(Number(afterState.catOpacity) > 0.9, true, `${sc.prefix}: host cat must restore to visible`);
    assert.equal(afterState.stageHidden, true, `${sc.prefix}: morph stage must hide cleanly`);
    assert.equal(afterState.particles, 0, `${sc.prefix}: 0 leftover particles after morph ends`);
    const f4 = path.join(outDir, `${sc.prefix}-f4-restored.png`);
    await petPage.screenshot({ path: f4 });

    const collagePath = path.join(outDir, `${sc.prefix}-4frames.png`);
    await stitch4Frames(
      petPage,
      sc.title,
      sc.subtitle,
      [
        { label: '① 变身前活猫', file: f1 },
        { label: '② Poof 星芒交接', file: f2 },
        { label: '③ 语义微动效演出', file: f3 },
        { label: '④ 丝滑还原活猫', file: f4 },
      ],
      collagePath,
    );

    screenshots[`${sc.prefix}-4frames.png`] = collagePath;
    screenshots[`${sc.prefix}-f1-before.png`] = f1;
    screenshots[`${sc.prefix}-f2-poof.png`] = f2;
    screenshots[`${sc.prefix}-f3-perform.png`] = f3;
    screenshots[`${sc.prefix}-f4-restored.png`] = f4;
    checks.morphs[sc.prefix] = { poofState, performState, afterState };
  }

  await petCtx.close();

  assert.equal(consoleErrors.length, 0, `Console errors found: ${JSON.stringify(consoleErrors)}`);
  assert.equal(http404s.length, 0, `HTTP 404s found: ${JSON.stringify(http404s)}`);

  const manifest = {
    generatedAt: new Date().toISOString(),
    outDir,
    consoleErrors,
    http404s,
    checks,
    screenshots,
    passed: true,
  };
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log('ALL PARTNER STICKER MORPH E2E CHECKS PASSED!');
  console.log(`Manifest: ${path.join(outDir, 'manifest.json')}`);
} finally {
  await browser.close();
  server.close();
}
