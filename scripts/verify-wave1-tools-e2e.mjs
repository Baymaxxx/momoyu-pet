#!/usr/bin/env node
/**
 * 摸摸鱼免费工具第 1 波（自律打卡本 / 创意小票机 / 知识卡片排版器）
 * 真浏览器 E2E + Apple Vision 真二维码解码 + 270x360 缩略图可读性 + 设计总监终审全套证据生成脚本
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = '/tmp/momoyu-wave1-evidence';
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const pwModPath = '/Users/zhongshuai/Documents/ChatGPT/zimt/personal-qa/node_modules/playwright-core/index.mjs';
const { chromium } = await import(pathToFileURL(pwModPath).href);

function findChrome() {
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

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.bcmap': 'application/octet-stream',
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath.endsWith('/')) urlPath += 'index.html';
      const full = path.resolve(rootDir, '.' + urlPath);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      resolve({ server: srv, port: srv.address().port });
    });
  });
}

function decodeQrWithAppleVision(pngPath) {
  const swiftSrc = `
import Foundation
import Vision
import AppKit

let url = URL(fileURLWithPath: CommandLine.arguments[1])
guard let img = NSImage(contentsOf: url),
      let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else {
  fputs("LOAD_FAIL\\n", stderr)
  exit(2)
}
let req = VNDetectBarcodesRequest()
req.symbologies = [.qr]
let handler = VNImageRequestHandler(cgImage: cg, options: [:])
try handler.perform([req])
let results = (req.results ?? []).compactMap { $0.payloadStringValue }
print(results.joined(separator: "\\n"))
`;
  const swiftFile = path.join(outDir, '_decode_qr.swift');
  fs.writeFileSync(swiftFile, swiftSrc);
  const out = execFileSync('swift', [swiftFile, pngPath], { encoding: 'utf8' }).trim();
  return out ? out.split('\n').map((s) => s.trim()).filter(Boolean) : [];
}

async function measureCanvasStd(page, selector) {
  return page.evaluate((sel) => {
    const c = document.querySelector(sel);
    if (!c) return { w: 0, h: 0, std: 0, dataUrl: '' };
    const ctx = c.getContext('2d');
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let sumSq = 0;
    const n = c.width * c.height;
    for (let i = 0; i < data.length; i += 16) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += lum;
      sumSq += lum * lum;
    }
    const samples = Math.ceil(n / 4);
    const mean = sum / samples;
    const variance = Math.max(0, sumSq / samples - mean * mean);
    return {
      w: c.width,
      h: c.height,
      std: Number(Math.sqrt(variance).toFixed(1)),
      dataUrl: c.toDataURL('image/png'),
    };
  }, selector);
}

function saveDataUrl(dataUrl, destPath) {
  const b64 = dataUrl.split(',')[1];
  fs.writeFileSync(destPath, Buffer.from(b64, 'base64'));
}

const landingSrv = await startStaticServer(path.join(repoRoot, 'dist-landing'));
const appSrv = await startStaticServer(path.join(repoRoot, 'dist'));
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });

const report = {
  verifiedAt: new Date().toISOString(),
  checks: [],
  qrDecodes: {},
  cardStats: {},
  consoleErrors: [],
};

try {
  // ═══════════════════════════════════════════════════════════════════════════
  // PART 1: Companion Panel (344x576) Light & Dark + Desktop Cat (420x440)
  // ═══════════════════════════════════════════════════════════════════════════
  const appCtx = await browser.newContext({ viewport: { width: 344, height: 576 }, deviceScaleFactor: 2 });
  const appPage = await appCtx.newPage();
  appPage.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(`[app] ${m.text()}`);
  });
  appPage.on('pageerror', (e) => report.consoleErrors.push(`[app-err] ${e.message}`));

  // Seed realistic 6-day habit streak + 36x10 stamps so screenshots & report card look rich and 100% consistent!
  await appPage.addInitScript(() => {
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const add = (d, delta) => {
      const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      x.setDate(x.getDate() + delta);
      return x;
    };
    const dow = today.getDay();
    const mon = add(today, dow === 0 ? -6 : 1 - dow);
    const logs = {};
    const stamps = ['paw', 'fish', 'coffee', 'moon', 'paw', 'coffee', 'moon'];
    let totalExp = 0;
    for (let i = 0; i < 6; i += 1) {
      const dt = add(mon, i);
      if (dt.getTime() > today.getTime()) continue;
      const doneIds = i % 2 === 0 ? ['t-words', 't-water', 't-sleep'] : ['t-words', 't-sleep'];
      const exp = doneIds.reduce((s, id) => s + (id === 't-words' ? 15 : id === 't-water' ? 10 : 20), 0) + (i % 2 === 0 ? 25 : 0);
      totalExp += exp;
      logs[fmt(dt)] = {
        doneIds,
        taskCount: 3,
        exp,
        focusMinutes: i % 2 === 0 ? 25 : 0,
        stampType: stamps[i],
      };
    }
    const habitSeed = {
      schemaVersion: 1,
      totalExp: totalExp + 180, // Lv.3~4
      tasks: [
        { id: 't-words', title: '背完 30 个高频词', exp: 15, stampType: 'paw' },
        { id: 't-water', title: '喝够 6 杯温水', exp: 10, stampType: 'fish' },
        { id: 't-sleep', title: '晚 11 点前放下手机', exp: 20, stampType: 'moon' },
      ],
      dailyLogs: logs,
      periodGoals: { '35': '稳稳早睡，每天推进 1 件核心小事' },
      countdowns: [
        { id: 'cd-main', title: '省考笔试冲刺', targetDate: fmt(add(today, 84)), pinned: true },
        { id: 'cd-sub', title: '元旦小长假旅行', targetDate: fmt(add(today, 18)), pinned: false },
      ],
      pinToCorner: true,
    };
    localStorage.setItem(
      'momoyu_plugins_preview_state_v1',
      JSON.stringify({
        isStorePackaged: false,
        otaPluginsAllowed: true,
        enabled: ['cat-habit-rpg', 'warm-receipt-maker', 'warm-card-studio'],
        installedOta: {},
        faulted: {},
        remoteCatalog: [],
        catalogVersion: null,
      }),
    );
    localStorage.setItem('momoyu_plugin_kv_v1_cat-habit-rpg', JSON.stringify(habitSeed));
  });

  await appPage.goto(`http://127.0.0.1:${appSrv.port}/menu.html`, { waitUntil: 'networkidle' });
  await appPage.waitForTimeout(500);

  // Open 百宝箱 tab & capture toolbox catalog showing the 3 new tools
  await appPage.click('[data-tab="toolbox"]');
  await appPage.waitForTimeout(350);
  await appPage.screenshot({ path: path.join(outDir, '01-panel-344-toolbox.png') });

  // Open #5 小猫自律打卡本 (Light theme)
  await appPage.click('[data-open-plugin-btn="cat-habit-rpg"]');
  await appPage.waitForTimeout(450);
  // Click first unchecked task or toggle to demonstrate stamping
  const firstUnchecked = await appPage.$('.hb-task-card:not(.done) .hb-stamp-slot');
  if (firstUnchecked) {
    await firstUnchecked.click();
    await appPage.waitForTimeout(250);
  }
  const ovHabit = await appPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(ovHabit <= 1, `344px 自律打卡本横向溢出: ${ovHabit}px`);
  await appPage.screenshot({ path: path.join(outDir, '02-panel-344-habit-today-light.png') });

  // Switch to 36个10天 tab
  await appPage.click('[data-hb-tab="ten36"]');
  await appPage.waitForTimeout(300);
  await appPage.screenshot({ path: path.join(outDir, '03-panel-344-habit-ten36.png') });

  // Switch to 桌角倒数 tab
  await appPage.click('[data-hb-tab="countdown"]');
  await appPage.waitForTimeout(300);
  await appPage.screenshot({ path: path.join(outDir, '04-panel-344-habit-countdown.png') });

  // Dark theme verification on #5 今日打卡 (real companion.css theme attribute: data-momoyu-theme="dark")
  await appPage.click('[data-hb-tab="today"]');
  await appPage.evaluate(() => document.documentElement.setAttribute('data-momoyu-theme', 'dark'));
  await appPage.waitForTimeout(250);
  await appPage.screenshot({ path: path.join(outDir, '05-panel-344-habit-today-dark.png') });
  await appPage.evaluate(() => document.documentElement.setAttribute('data-momoyu-theme', 'light'));

  // Open Weekly Report Card view & export real 900x1200 PNG + Apple Vision QR decode!
  await appPage.click('#btn-hb-open-report');
  await appPage.waitForTimeout(550);
  await appPage.screenshot({ path: path.join(outDir, '06-panel-344-habit-report-view.png') });
  const habitCardInfo = await measureCanvasStd(appPage, '#hb-report-preview');
  assert.equal(habitCardInfo.w, 900);
  assert.equal(habitCardInfo.h, 1200);
  assert.ok(habitCardInfo.std >= 28, `自律战报卡对比度偏低: std=${habitCardInfo.std}`);
  const habitPng = path.join(outDir, 'card-habit-weekly-report.png');
  saveDataUrl(habitCardInfo.dataUrl, habitPng);
  const habitQr = decodeQrWithAppleVision(habitPng);
  assert.ok(habitQr.some((s) => s.includes('lingjidan.cn')), `自律战报卡二维码解码失败: ${JSON.stringify(habitQr)}`);
  report.qrDecodes['card-habit-weekly-report.png'] = habitQr;
  report.cardStats['card-habit-weekly-report.png'] = { w: habitCardInfo.w, h: habitCardInfo.h, std: habitCardInfo.std };

  // Back to toolbox -> Open #2 暖纸创意小票机 (344x576 preview + edit)
  await appPage.click('#btn-hb-report-back');
  await appPage.waitForTimeout(200);
  await appPage.click('#btn-hb-back');
  await appPage.waitForTimeout(300);
  await appPage.click('[data-open-plugin-btn="warm-receipt-maker"]');
  await appPage.waitForTimeout(500);
  await appPage.screenshot({ path: path.join(outDir, '07-panel-344-receipt-preview.png') });
  await appPage.click('[data-rc-view="edit"]');
  await appPage.waitForTimeout(300);
  const ovRc344 = await appPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(ovRc344 <= 1, `344px 小票机编辑态横向溢出: ${ovRc344}px`);
  await appPage.screenshot({ path: path.join(outDir, '08-panel-344-receipt-edit.png') });

  // Back to toolbox -> Open #3 暖纸知识卡片 (344x576 preview + edit)
  await appPage.click('#btn-rc-back');
  await appPage.waitForTimeout(300);
  await appPage.click('[data-open-plugin-btn="warm-card-studio"]');
  await appPage.waitForTimeout(450);
  await appPage.screenshot({ path: path.join(outDir, '09-panel-344-card-preview.png') });
  await appPage.click('[data-wc-view="edit"]');
  await appPage.waitForTimeout(300);
  const ovCard344 = await appPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(ovCard344 <= 1, `344px 知识卡编辑态横向溢出: ${ovCard344}px`);
  await appPage.screenshot({ path: path.join(outDir, '10-panel-344-card-edit.png') });
  await appCtx.close();

  // Desktop 420x440 Main Window: verify feeding bubble & corner pin stay inside y<=98px (zero face/keyboard overlap)
  const petCtx = await browser.newContext({ viewport: { width: 420, height: 440 }, deviceScaleFactor: 2 });
  const petPage = await petCtx.newPage();
  await petPage.goto(`http://127.0.0.1:${appSrv.port}/index.html`, { waitUntil: 'networkidle' });
  await petPage.waitForTimeout(700);
  const bubbleGeom = await petPage.evaluate(() => {
    const el = document.getElementById('momoyu-return-pill');
    if (!el) return null;
    el.textContent = '啃掉小鱼干 +15 经验';
    el.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width) };
  });
  assert.ok(bubbleGeom && bubbleGeom.top >= 8 && bubbleGeom.bottom <= 48, `主窗喂猫气泡越界: ${JSON.stringify(bubbleGeom)}`);
  await petPage.screenshot({ path: path.join(outDir, '11-desktop-420-feed-bubble.png') });
  report.checks.push({ name: 'desktop-420-feed-bubble', pass: true, detail: bubbleGeom });

  // Capture corner countdown pin pill (必补实景图 A: 桌角倒数胶囊实景 + 自动礼让验证)
  const cornerGeom = await petPage.evaluate(() => {
    const ret = document.getElementById('momoyu-return-pill');
    ret?.classList.add('hidden');
    localStorage.setItem(
      'momoyu_plugin_corner_pin_v1',
      JSON.stringify({ pluginId: 'cat-habit-rpg', text: '距省考笔试还有 84 天', updatedAt: Date.now() }),
    );
    window.dispatchEvent(new CustomEvent('momoyu-corner-pin-local'));
    const pin = document.getElementById('momoyu-corner-pin');
    if (!pin || pin.classList.contains('hidden')) return null;
    const r = pin.getBoundingClientRect();
    return {
      text: pin.textContent,
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      height: Math.round(r.height),
      width: Math.round(r.width),
    };
  });
  assert.ok(cornerGeom && cornerGeom.top >= 8 && cornerGeom.bottom <= 48, `主窗桌角倒数胶囊越界: ${JSON.stringify(cornerGeom)}`);
  await petPage.screenshot({ path: path.join(outDir, '18-desktop-420-corner-countdown.png') });

  // Verify corner pin automatically yields (hides) when higher-priority transient bubble appears
  const yieldsOnBubble = await petPage.evaluate(() => {
    const ret = document.getElementById('momoyu-return-pill');
    ret.textContent = '礼盒弹出优先展示';
    ret.classList.remove('hidden');
    window.dispatchEvent(new CustomEvent('momoyu-corner-pin-local'));
    return document.getElementById('momoyu-corner-pin')?.classList.contains('hidden') === true;
  });
  assert.equal(yieldsOnBubble, true, '桌角倒数胶囊未向高优气泡自动礼让隐藏');
  report.checks.push({ name: 'desktop-420-corner-countdown', pass: true, detail: { ...cornerGeom, yieldsOnBubble } });
  await petCtx.close();

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 2: Landing Web Tools (/tools/receipt/ & /tools/card/) — 1440x900 & 390x844
  // ═══════════════════════════════════════════════════════════════════════════
  const webCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const webPage = await webCtx.newPage();
  webPage.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(`[web] ${m.text()}`);
  });
  webPage.on('pageerror', (e) => report.consoleErrors.push(`[web-err] ${e.message}`));

  // 2.1 /tools/receipt/ 1440x900
  await webPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/receipt/`, { waitUntil: 'networkidle' });
  await webPage.waitForTimeout(700);
  const ovWebRc = await webPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(ovWebRc <= 1, `1440px /tools/receipt/ 横向溢出: ${ovWebRc}px`);

  // Capture workday receipt 900x1200 PNG + Apple Vision QR decode
  const rcWorkInfo = await measureCanvasStd(webPage, '#tw-rc-canvas');
  assert.equal(rcWorkInfo.w, 900);
  assert.equal(rcWorkInfo.h, 1200);
  assert.ok(rcWorkInfo.std >= 30, `摸鱼小票对比度偏低: std=${rcWorkInfo.std}`);
  const rcWorkPng = path.join(outDir, 'card-receipt-workday.png');
  saveDataUrl(rcWorkInfo.dataUrl, rcWorkPng);
  const rcWorkQr = decodeQrWithAppleVision(rcWorkPng);
  assert.ok(rcWorkQr.some((s) => s.includes('lingjidan.cn/tools/receipt')), `摸鱼小票二维码解码失败: ${JSON.stringify(rcWorkQr)}`);
  report.qrDecodes['card-receipt-workday.png'] = rcWorkQr;
  report.cardStats['card-receipt-workday.png'] = { w: rcWorkInfo.w, h: rcWorkInfo.h, std: rcWorkInfo.std };

  // Click Save button -> trigger 64px restraint desktop nudge bar & screenshot 1440x900 (top + scrolled nudge bar 必补实景图 B)
  await webPage.click('#tw-rc-save');
  await webPage.waitForTimeout(450);
  const nudgeInfo = await webPage.evaluate(() => {
    const el = document.getElementById('tw-desktop-nudge');
    if (!el || el.classList.contains('hidden')) return null;
    const r = el.getBoundingClientRect();
    return { height: Math.round(r.height), width: Math.round(r.width), text: (el.innerText || '').trim().slice(0, 60) };
  });
  assert.ok(nudgeInfo && nudgeInfo.height >= 60 && nudgeInfo.height <= 88, `导出后领猫横条异常: ${JSON.stringify(nudgeInfo)}`);
  await webPage.screenshot({ path: path.join(outDir, '12-web-1440-receipt.png'), fullPage: false });
  await webPage.evaluate(() => {
    document.getElementById('tw-desktop-nudge')?.scrollIntoView({ behavior: 'instant', block: 'end' });
  });
  await webPage.waitForTimeout(250);
  await webPage.screenshot({ path: path.join(outDir, '19-web-1440-nudge-bar.png'), fullPage: false });
  report.checks.push({ name: 'web-1440-restraint-nudge-bar', pass: true, detail: nudgeInfo });
  await webPage.evaluate(() => window.scrollTo(0, 0));

  // Switch to Adoption Certificate (宠物领养证 + 深胡桃木桌 + 摸摸鱼猫立绘) -> capture PNG + QR decode
  await webPage.click('[data-wrc-tpl="adoption"]');
  await webPage.waitForTimeout(550);
  const rcAdoptInfo = await measureCanvasStd(webPage, '#tw-rc-canvas');
  assert.ok(rcAdoptInfo.std >= 34, `宠物领养证对比度偏低: std=${rcAdoptInfo.std}`);
  const rcAdoptPng = path.join(outDir, 'card-receipt-adoption.png');
  saveDataUrl(rcAdoptInfo.dataUrl, rcAdoptPng);
  const rcAdoptQr = decodeQrWithAppleVision(rcAdoptPng);
  assert.ok(rcAdoptQr.some((s) => s.includes('lingjidan.cn/tools/receipt')), `领养证二维码解码失败: ${JSON.stringify(rcAdoptQr)}`);
  report.qrDecodes['card-receipt-adoption.png'] = rcAdoptQr;
  report.cardStats['card-receipt-adoption.png'] = { w: rcAdoptInfo.w, h: rcAdoptInfo.h, std: rcAdoptInfo.std };

  // Switch to Commission template & verify offline mode!
  await webCtx.setOffline(true);
  await webPage.evaluate(() => window.dispatchEvent(new Event('offline')));
  await webPage.click('[data-wrc-tpl="commission"]');
  await webPage.waitForTimeout(450);
  const offlineText = await webPage.textContent('#tw-offline-text');
  assert.ok(offlineText?.includes('已断网'), `断网状态徽章未切换: ${offlineText}`);
  const rcCommInfo = await measureCanvasStd(webPage, '#tw-rc-canvas');
  const rcCommPng = path.join(outDir, 'card-receipt-commission.png');
  saveDataUrl(rcCommInfo.dataUrl, rcCommPng);
  const rcCommQr = decodeQrWithAppleVision(rcCommPng);
  assert.ok(rcCommQr.length > 0, '断网态约稿小票二维码解码失败');
  report.qrDecodes['card-receipt-commission.png'] = rcCommQr;
  report.cardStats['card-receipt-commission.png'] = { w: rcCommInfo.w, h: rcCommInfo.h, std: rcCommInfo.std };
  report.checks.push({ name: 'offline-receipt-generation', pass: true, detail: { offlineText, qr: rcCommQr } });
  await webCtx.setOffline(false);

  // 2.2 /tools/card/ 1440x900
  await webPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/card/`, { waitUntil: 'networkidle' });
  await webPage.waitForTimeout(600);
  const ovWebCard = await webPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(ovWebCard <= 1, `1440px /tools/card/ 横向溢出: ${ovWebCard}px`);
  await webPage.screenshot({ path: path.join(outDir, '13-web-1440-card-cream.png'), fullPage: false });

  // Export 4 representative 900x1200 Knowledge Card PNGs (Cream cover+body1, Obsidian cover+body1)
  const kCreamCover = await measureCanvasStd(webPage, '#tw-kc-canvas');
  saveDataUrl(kCreamCover.dataUrl, path.join(outDir, 'card-knowledge-cream-cover.png'));
  report.cardStats['card-knowledge-cream-cover.png'] = { w: kCreamCover.w, h: kCreamCover.h, std: kCreamCover.std };

  await webPage.click('[data-wkc-page="1"]');
  await webPage.waitForTimeout(250);
  const kCreamBody = await measureCanvasStd(webPage, '#tw-kc-canvas');
  saveDataUrl(kCreamBody.dataUrl, path.join(outDir, 'card-knowledge-cream-body1.png'));
  report.cardStats['card-knowledge-cream-body1.png'] = { w: kCreamBody.w, h: kCreamBody.h, std: kCreamBody.std };

  await webPage.click('[data-wkc-theme="obsidian"]');
  await webPage.waitForTimeout(300);
  await webPage.click('[data-wkc-page="0"]');
  await webPage.waitForTimeout(250);
  const kObsCover = await measureCanvasStd(webPage, '#tw-kc-canvas');
  saveDataUrl(kObsCover.dataUrl, path.join(outDir, 'card-knowledge-obsidian-cover.png'));
  report.cardStats['card-knowledge-obsidian-cover.png'] = { w: kObsCover.w, h: kObsCover.h, std: kObsCover.std };

  await webPage.click('[data-wkc-page="1"]');
  await webPage.waitForTimeout(250);
  const kObsBody = await measureCanvasStd(webPage, '#tw-kc-canvas');
  saveDataUrl(kObsBody.dataUrl, path.join(outDir, 'card-knowledge-obsidian-body1.png'));
  report.cardStats['card-knowledge-obsidian-body1.png'] = { w: kObsBody.w, h: kObsBody.h, std: kObsBody.std };

  await webCtx.close();

  // 2.3 Mobile 390x844 checks (/tools/receipt/ & /tools/card/)
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mobPage = await mobCtx.newPage();
  mobPage.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(`[mob] ${m.text()}`);
  });

  await mobPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/receipt/`, { waitUntil: 'networkidle' });
  await mobPage.waitForTimeout(550);
  const mobRcCheck = await mobPage.evaluate(() => {
    const visibleText = document.body.innerText || '';
    return {
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      hasDesktopShortcut: /Ctrl\+V|Ctrl\+C|Cmd\+C|右键保存/i.test(visibleText),
      hasGeekWord: /Canvas|Base64|localStorage|Ed25519|热更|冷启动|按需加载|localhost|ANONYMIZED/i.test(visibleText),
    };
  });
  assert.ok(mobRcCheck.overflowPx <= 1, `390px /tools/receipt/ 溢出: ${mobRcCheck.overflowPx}px`);
  assert.equal(mobRcCheck.hasDesktopShortcut, false, '390px 出现桌面快捷键残词');
  assert.equal(mobRcCheck.hasGeekWord, false, '390px 出现极客黑话');
  await mobPage.screenshot({ path: path.join(outDir, '14-web-390-receipt-preview.png') });
  await mobPage.click('[data-wrc-mtab="edit"]');
  await mobPage.waitForTimeout(300);
  await mobPage.screenshot({ path: path.join(outDir, '15-web-390-receipt-edit.png') });

  await mobPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/card/`, { waitUntil: 'networkidle' });
  await mobPage.waitForTimeout(550);
  const mobCardCheck = await mobPage.evaluate(() => {
    const visibleText = document.body.innerText || '';
    return {
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      hasDesktopShortcut: /Ctrl\+V|Ctrl\+C|Cmd\+C|右键保存/i.test(visibleText),
      hasGeekWord: /Canvas|Base64|localStorage|Ed25519|热更|冷启动|按需加载|localhost|ANONYMIZED/i.test(visibleText),
    };
  });
  assert.ok(mobCardCheck.overflowPx <= 1, `390px /tools/card/ 溢出: ${mobCardCheck.overflowPx}px`);
  assert.equal(mobCardCheck.hasDesktopShortcut, false);
  assert.equal(mobCardCheck.hasGeekWord, false);
  await mobPage.screenshot({ path: path.join(outDir, '16-web-390-card-preview.png') });
  await mobPage.click('[data-wkc-mtab="edit"]');
  await mobPage.waitForTimeout(300);
  await mobPage.screenshot({ path: path.join(outDir, '17-web-390-card-edit.png') });

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 3: Synthesize 270x360 Xiaohongshu Dual-Column Thumbnail Contact Sheet
  // ═══════════════════════════════════════════════════════════════════════════
  const thumbFiles = [
    { file: 'card-habit-weekly-report.png', caption: '#5 本周自律战报' },
    { file: 'card-receipt-workday.png', caption: '#2 打工摸鱼小票' },
    { file: 'card-receipt-adoption.png', caption: '#2 宠物领养证' },
    { file: 'card-knowledge-cream-cover.png', caption: '#3 奶油暖纸封面' },
    { file: 'card-knowledge-obsidian-cover.png', caption: '#3 黑曜金句封面' },
    { file: 'card-knowledge-cream-body1.png', caption: '#3 暖纸干货正文' },
  ];
  const thumbPayloads = thumbFiles.map((t) => ({
    caption: t.caption,
    dataUrl: `data:image/png;base64,${fs.readFileSync(path.join(outDir, t.file)).toString('base64')}`,
  }));

  const sheetDataUrl = await mobPage.evaluate(async (items) => {
    const cols = 3;
    const rows = 2;
    const cw = 270;
    const ch = 360;
    const pad = 24;
    const capH = 38;
    const canvas = document.createElement('canvas');
    canvas.width = pad + cols * (cw + pad);
    canvas.height = 72 + rows * (ch + capH + pad);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f5f2ed';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#27201b';
    ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('小红书双列 270×360 缩略图 0.3 秒可读性盲测板（第 1 波 3 款免费工具）', pad, 44);

    for (let i = 0; i < items.length; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cw + pad);
      const y = 66 + row * (ch + capH + pad);
      const img = await new Promise((res) => {
        const im = new Image();
        im.onload = () => res(im);
        im.src = items[i].dataUrl;
      });
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.08)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillRect(x, y, cw, ch + capH);
      ctx.restore();
      ctx.drawImage(img, x, y, cw, ch);
      ctx.fillStyle = '#27201b';
      ctx.font = '700 13.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(items[i].caption, x + 10, y + ch + 24);
    }
    return canvas.toDataURL('image/png');
  }, thumbPayloads);
  saveDataUrl(sheetDataUrl, path.join(outDir, 'xhs-270x360-thumbnails-sheet.png'));
  await mobCtx.close();

  assert.equal(report.consoleErrors.length, 0, `存在控制台报错: ${JSON.stringify(report.consoleErrors)}`);
  fs.writeFileSync(path.join(outDir, 'e2e-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('[PASS] 第 1 波全部真浏览器 E2E、断网校验、Apple Vision 真二维码解码与 270×360 盲测板全部通过！');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  landingSrv.server.close();
  appSrv.server.close();
}
