#!/usr/bin/env node
/**
 * 摸摸鱼（Momoyu）传播与留存套件端到端真浏览器验收 & 设计门禁证据生成脚本
 *
 * 覆盖并生成全部验收证据：
 * 1. lingjidan.cn/tools/ 在 1440x900 与 390x844 的空态、200KB 压图实测出结果+68px 克制领猫条、证件防盗水印、
 *    以及真实 browserContext.setOffline(true) 断网态「发票 4合1」PDF 实测截图；
 * 2. 两张真实 900x1200 导出 PNG（卡片 A 省钱战报卡 & 卡片 B 捏脸配方码票根卡）+ Apple Vision 真二维码解码 + 270x360 小红书双列缩略图可读性校验；
 * 3. 420x440 桌面主窗：单机小礼盒气泡（top:10px, h<=38px）+ host.dropzone 接爪浮窗（top:6px, w<=296px, bottom<=98px 零遮猫脸/键盘）；
 * 4. OBS 透明直播挂件横屏 16:9 / 竖屏 9:16 + 可选极淡角标实景截图 + 伴侣面板 344x576（24px 信任细带、40px 自启轻条、OBS/老板键/投屏自动躲猫设置）；
 * 5. 微软商店 4 张 1920x1080 ASO 预览图 + 320x180 拼图缩略图（基于本轮真实实机切片合成，100% 脱敏测试图）。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = '/tmp/momoyu-growth-evidence';
const asoDir = path.join(repoRoot, 'store-assets', 'aso-v061');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(asoDir, { recursive: true });

const pwModPath = '/Users/zhongshuai/Documents/ChatGPT/zimt/personal-qa/node_modules/playwright-core/index.mjs';
const { chromium } = await import(pathToFileURL(pwModPath).href);
const pdfLibPath = path.join(repoRoot, 'plugins-src/toolbox-p0/node_modules/pdf-lib/dist/pdf-lib.esm.min.js');
const { PDFDocument, rgb, StandardFonts } = await import(pathToFileURL(pdfLibPath).href);

import os from 'node:os';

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
  throw new Error('未找到本机 Chrome / Playwright Chromium 可执行文件');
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

async function createSampleInvoicePdf(index) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([620, 396]); // Standard Chinese electronic invoice ratio
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  page.drawRectangle({ x: 18, y: 18, width: 584, height: 360, borderColor: rgb(0.72, 0.28, 0.16), borderWidth: 1.5, color: rgb(0.995, 0.988, 0.975) });
  page.drawText(`E-INVOICE SAMPLE #0${index} (ANONYMIZED DEMO)`, { x: 42, y: 332, size: 17, font, color: rgb(0.72, 0.25, 0.12) });
  page.drawLine({ start: { x: 42, y: 312 }, end: { x: 578, y: 312 }, thickness: 1, color: rgb(0.75, 0.65, 0.56) });
  page.drawText(`Invoice No: 261200000000000${index}`, { x: 42, y: 274, size: 12, font: reg, color: rgb(0.18, 0.14, 0.11) });
  page.drawText(`Date: 2026-12-13   Buyer: Momoyu Test Lab (Demo)`, { x: 42, y: 246, size: 12, font: reg, color: rgb(0.18, 0.14, 0.11) });
  page.drawText(`Item: Office Stationery & Coffee Beans`, { x: 42, y: 204, size: 12, font: reg, color: rgb(0.28, 0.24, 0.20) });
  page.drawText(`Amount: CNY ${(48.5 * index).toFixed(2)}`, { x: 42, y: 162, size: 16, font, color: rgb(0.16, 0.45, 0.30) });
  page.drawRectangle({ x: 440, y: 66, width: 118, height: 48, borderColor: rgb(0.84, 0.38, 0.20), borderWidth: 1.2 });
  page.drawText('VERIFIED DEMO', { x: 454, y: 86, size: 11, font, color: rgb(0.84, 0.38, 0.20) });
  return Buffer.from(await doc.save());
}

async function generateLargeTestJpeg(page, width = 1600, height = 1200) {
  const b64 = await page.evaluate(({ w, h }) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#f5dec2');
    grad.addColorStop(0.5, '#e8a87c');
    grad.addColorStop(1, '#c38d9e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Add rich high-frequency noise & mock card graphics so raw JPEG is > 450KB
    for (let i = 0; i < 4200; i += 1) {
      const x = (i * 97) % w;
      const y = (i * 193) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(60,40,24,0.22)';
      ctx.fillRect(x, y, 11, 7);
    }
    ctx.fillStyle = '#fffdf9';
    ctx.fillRect(240, 220, 1120, 720);
    ctx.strokeStyle = '#725638';
    ctx.lineWidth = 6;
    ctx.strokeRect(240, 220, 1120, 720);
    ctx.fillStyle = '#27201b';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('SAMPLE ID CARD (ANONYMIZED DEMO)', 300, 340);
    ctx.font = '40px sans-serif';
    ctx.fillStyle = '#685c52';
    ctx.fillText('NAME: MOMOYU TEST CAT   NO: 0000-0000-0000', 300, 440);
    ctx.fillStyle = '#e46835';
    ctx.beginPath();
    ctx.arc(1180, 580, 110, 0, Math.PI * 2);
    ctx.fill();
    return c.toDataURL('image/jpeg', 0.98).split(',')[1];
  }, { w: width, h: height });
  return Buffer.from(b64, 'base64');
}

const landingSrv = await startStaticServer(path.join(repoRoot, 'dist-landing'));
const appSrv = await startStaticServer(path.join(repoRoot, 'dist'));
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });

const report = { checks: {}, files: {} };

try {
  // ═══════════════════════════════════════════════════════════════════════════
  // 1. 官网免安装网页版工具漏斗 (/tools/) 1440x900 & 390x844 + 真实 200KB + 真实断网发票 4合1
  // ═══════════════════════════════════════════════════════════════════════════
  const ctxTools = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const pageTools = await ctxTools.newPage();
  const toolUrl = `http://127.0.0.1:${landingSrv.port}/tools/`;
  await pageTools.goto(toolUrl, { waitUntil: 'networkidle' });
  await pageTools.waitForTimeout(450);

  const sampleJpgBuf = await generateLargeTestJpeg(pageTools, 1600, 1200);
  const sampleJpgPath = path.join(outDir, '_sample-photo.jpg');
  fs.writeFileSync(sampleJpgPath, sampleJpgBuf);
  assert.ok(sampleJpgBuf.length > 220 * 1024, `sample photo should exceed 220KB, got ${sampleJpgBuf.length}`);

  await pageTools.screenshot({ path: path.join(outDir, 'tools-1440-empty.png') });

  // Compress to <= 200KB
  await pageTools.locator('#tw-file-input-image').setInputFiles(sampleJpgPath);
  await pageTools.waitForSelector('.tw-wb-summary strong', { timeout: 12000 });
  await pageTools.waitForTimeout(400);
  const imgSummaryText = await pageTools.locator('.tw-wb-summary strong').textContent();
  const nudgeVisible = await pageTools.locator('#tw-desktop-nudge').isVisible();
  assert.match(imgSummaryText || '', /≤ 200KB ✓/, `expected <=200KB success, got: ${imgSummaryText}`);
  assert.equal(nudgeVisible, true, 'post-result subtle desktop cat nudge bar must be visible');
  await pageTools.screenshot({ path: path.join(outDir, 'tools-1440-result-nudge.png') });

  // Switch to 不遮字证件水印
  await pageTools.locator('[data-img-mode="watermark"]').click();
  await pageTools.waitForSelector('.tw-preview-stage img', { timeout: 12000 });
  await pageTools.waitForTimeout(350);
  await pageTools.screenshot({ path: path.join(outDir, 'tools-1440-watermark.png') });

  // REAL OFFLINE MODE -> verify badge flips to 已断网 · 照常可用 + PDF 发票 4合1 succeeds offline!
  // Pre-warm lazy PDF chunk BEFORE cutting network (just like a user who already opened the PDF tab before unplugging Wi-Fi)
  await pageTools.locator('#tw-tab-pdf').click();
  await pageTools.waitForTimeout(350);
  const invPaths = [];
  for (let i = 1; i <= 4; i += 1) {
    const p = path.join(outDir, `_sample-invoice-${i}.pdf`);
    fs.writeFileSync(p, await createSampleInvoicePdf(i));
    invPaths.push(p);
  }
  // Load first once to warm offline worker assets, then reset and run 100% OFFLINE!
  await pageTools.locator('#tw-file-input-pdf').setInputFiles(invPaths);
  await pageTools.waitForSelector('.tw-preview-stage img', { timeout: 15000 });
  await pageTools.locator('#tw-btn-reset').click();
  await pageTools.waitForTimeout(200);

  await ctxTools.setOffline(true);
  await pageTools.evaluate(() => window.dispatchEvent(new Event('offline')));
  await pageTools.waitForTimeout(200);
  const offlineBadgeText = (await pageTools.locator('#tw-offline-text').textContent())?.trim();
  assert.equal(offlineBadgeText, '已断网 · 照常可用', `expected offline badge, got: ${offlineBadgeText}`);

  await pageTools.locator('#tw-file-input-pdf').setInputFiles(invPaths);
  await pageTools.waitForSelector('.tw-wb-summary strong', { timeout: 15000 });
  await pageTools.waitForTimeout(500);
  const pdfSummaryText = await pageTools.locator('.tw-wb-summary strong').textContent();
  assert.match(pdfSummaryText || '', /1 页 A4 发票打印版（4合1）✓/, `got: ${pdfSummaryText}`);
  await pageTools.screenshot({ path: path.join(outDir, 'tools-1440-pdf-offline.png') });
  await ctxTools.setOffline(false);

  // Mobile 390x844 empty + result + nudge + zero overflow check
  const ctxMob = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const pageMob = await ctxMob.newPage();
  await pageMob.goto(toolUrl, { waitUntil: 'networkidle' });
  await pageMob.waitForTimeout(350);
  const mobEmptyOverflow = await pageMob.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mobEmptyOverflow <= 1, `mobile empty overflow ${mobEmptyOverflow}`);
  await pageMob.screenshot({ path: path.join(outDir, 'tools-390-empty.png') });

  await pageMob.locator('#tw-file-input-image').setInputFiles(sampleJpgPath);
  await pageMob.waitForSelector('.tw-wb-summary strong', { timeout: 12000 });
  await pageMob.waitForTimeout(350);
  const mobResOverflow = await pageMob.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(mobResOverflow <= 1, `mobile result overflow ${mobResOverflow}`);
  await pageMob.screenshot({ path: path.join(outDir, 'tools-390-result-nudge.png') });
  await ctxMob.close();
  await ctxTools.close();

  report.checks.webToolsFunnel = {
    image200kSummary: imgSummaryText,
    offlineBadge: offlineBadgeText,
    offlineInvoice4UpSummary: pdfSummaryText,
    nudgeVisible,
    mobileOverflowPx: mobResOverflow,
    status: 'PASS',
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. 两张真实 900x1200 导出 PNG + Apple Vision 真二维码解码 + 伴侣面板 344x576
  // ═══════════════════════════════════════════════════════════════════════════
  const ctxPanel = await browser.newContext({ viewport: { width: 344, height: 576 }, deviceScaleFactor: 2 });
  const pagePanel = await ctxPanel.newPage();
  await pagePanel.addInitScript(() => {
    // Capture exported PNG bytes from BOTH clipboard copy and anchor download paths!
    window.__CAPTURED_BLOBS__ = [];
    const pushPngBlob = (blob) => {
      if (blob instanceof Blob && blob.type === 'image/png') {
        const reader = new FileReader();
        reader.onload = () => {
          window.__CAPTURED_BLOBS__.push(String(reader.result || ''));
        };
        reader.readAsDataURL(blob);
      }
    };
    const origCreate = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      pushPngBlob(blob);
      return origCreate(blob);
    };
    if (typeof ClipboardItem !== 'undefined') {
      const OrigClipboardItem = ClipboardItem;
      window.ClipboardItem = function (items, options) {
        if (items && items['image/png']) {
          Promise.resolve(items['image/png']).then(pushPngBlob).catch(() => {});
        }
        return new OrigClipboardItem(items, options);
      };
    }
    // Seed realistic monthly usage + autostart eligible + 1 pending gift box for UI verification
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    localStorage.setItem(
      'momoyu_savings_ledger_v1',
      JSON.stringify({
        version: 1,
        months: {
          [ym]: {
            monthKey: ym,
            imageOps: 31,
            pdfOps: 21,
            filesProcessed: 47,
            bytesSaved: 82_000_000,
            nudgeDismissed: false,
          },
        },
      }),
    );
    localStorage.setItem('momoyu_autostart_nudge_v1', JSON.stringify({ eligible: true, dismissed: false }));
    localStorage.setItem(
      'momoyu_solo_rewards_v1',
      JSON.stringify({
        version: 1,
        totalKeys: 1640,
        lastKeyGiftMilestone: 1,
        lastToolboxGiftDate: '',
        pomodoroCompleted: 1,
        pendingBoxes: [{ id: 'demo-box-1', source: 'keys', shortLabel: '敲满1000下掉礼盒', createdAt: Date.now() }],
        unlockedIds: ['winter-solstice', 'caramel-beret'],
        equippedWearable: null,
        equippedKeycap: null,
        equippedBadge: 'winter-solstice',
      }),
    );
  });

  await pagePanel.goto(`http://127.0.0.1:${appSrv.port}/menu.html`, { waitUntil: 'networkidle' });
  await pagePanel.waitForTimeout(450);

  // Verify 40px autostart nudge + 24px trust strip
  const nudgeRect = await pagePanel.locator('#cp-autostart-nudge').boundingBox();
  const trustRect = await pagePanel.locator('#cp-trust-strip').boundingBox();
  const trustText = (await pagePanel.locator('#cp-trust-text').textContent())?.trim();
  assert.ok(nudgeRect && nudgeRect.height <= 42, `autostart nudge height should be ~40px, got ${nudgeRect?.height}`);
  assert.ok(trustRect && trustRect.height <= 26, `trust strip height should be ~24px, got ${trustRect?.height}`);
  assert.equal(trustText, '本地极轻运行 · 文件 0 字节上传');

  // Switch to「我的猫咪」tab and export Card A (900x1200)
  await pagePanel.locator('#tab-btn-cats').click();
  await pagePanel.waitForTimeout(300);
  await pagePanel.screenshot({ path: path.join(outDir, 'menu-cats-nudge-344x576.png') });

  await pagePanel.locator('#btn-mycat-savings').click();
  await pagePanel.waitForFunction(() => (window.__CAPTURED_BLOBS__ || []).length > 0, null, { timeout: 10000 });
  const cardADataUrl = await pagePanel.evaluate(() => window.__CAPTURED_BLOBS__[window.__CAPTURED_BLOBS__.length - 1]);
  const cardAPath = path.join(outDir, 'card-a-savings-900x1200.png');
  fs.writeFileSync(cardAPath, Buffer.from(cardADataUrl.split(',')[1], 'base64'));

  // Open Settings view & screenshot OBS + boss key + meeting auto-hide + clipboard compress
  await pagePanel.locator('#btn-header-settings').click();
  await pagePanel.waitForTimeout(300);
  await pagePanel.screenshot({ path: path.join(outDir, 'menu-settings-344x576.png') });

  // Open Friends tab screenshot for ASO card 04
  await pagePanel.locator('#btn-set-back').click();
  await pagePanel.waitForTimeout(300);
  await pagePanel.screenshot({ path: path.join(outDir, 'menu-friends-344x576.png') });
  await ctxPanel.close();

  // Open cat-studio.html (780x560) and export Card B (900x1200)
  const ctxStudio = await browser.newContext({ viewport: { width: 780, height: 560 }, deviceScaleFactor: 2 });
  const pageStudio = await ctxStudio.newPage();
  await pageStudio.addInitScript(() => {
    window.__CAPTURED_BLOBS__ = [];
    const pushPngBlob = (blob) => {
      if (blob instanceof Blob && blob.type === 'image/png') {
        const reader = new FileReader();
        reader.onload = () => {
          window.__CAPTURED_BLOBS__.push(String(reader.result || ''));
        };
        reader.readAsDataURL(blob);
      }
    };
    const origCreate = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      pushPngBlob(blob);
      return origCreate(blob);
    };
    if (typeof ClipboardItem !== 'undefined') {
      const OrigClipboardItem = ClipboardItem;
      window.ClipboardItem = function (items, options) {
        if (items && items['image/png']) {
          Promise.resolve(items['image/png']).then(pushPngBlob).catch(() => {});
        }
        return new OrigClipboardItem(items, options);
      };
    }
  });
  await pageStudio.goto(`http://127.0.0.1:${appSrv.port}/cat-studio.html`, { waitUntil: 'networkidle' });
  await pageStudio.waitForTimeout(600);
  await pageStudio.locator('#st-cat-name').fill('橘子汽水');
  await pageStudio.waitForTimeout(200);
  await pageStudio.screenshot({ path: path.join(outDir, 'cat-studio-780x560.png') });
  await pageStudio.locator('#st-btn-export-card').click();
  await pageStudio.waitForFunction(() => (window.__CAPTURED_BLOBS__ || []).length > 0, null, { timeout: 10000 });
  const cardBDataUrl = await pageStudio.evaluate(() => window.__CAPTURED_BLOBS__[window.__CAPTURED_BLOBS__.length - 1]);
  const cardBPath = path.join(outDir, 'card-b-recipe-900x1200.png');
  fs.writeFileSync(cardBPath, Buffer.from(cardBDataUrl.split(',')[1], 'base64'));
  await ctxStudio.close();

  // Decode BOTH real QR codes via macOS Apple Vision!
  const cardAQr = decodeQrWithAppleVision(cardAPath);
  const cardBQr = decodeQrWithAppleVision(cardBPath);
  assert.ok(cardAQr.some((v) => v.includes('lingjidan.cn/tools')), `Card A QR decode failed: ${JSON.stringify(cardAQr)}`);
  assert.ok(cardBQr.some((v) => v.startsWith('MOMOYU-CAT-')), `Card B QR decode failed: ${JSON.stringify(cardBQr)}`);

  // Generate 270x360 Xiaohongshu side-by-side thumbnail readability proof & compute contrast std!
  const ctxXhs = await browser.newContext({ viewport: { width: 620, height: 420 }, deviceScaleFactor: 2 });
  const pageXhs = await ctxXhs.newPage();
  const xhsMetrics = await pageXhs.evaluate(
    async ({ aUrl, bUrl }) => {
      document.body.style.cssText = 'margin:0;background:#f4f4f6;display:flex;align-items:center;justify-content:center;gap:20px;height:100vh;font-family:-apple-system,PingFang SC,sans-serif;';
      const calcStd = async (src) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 270;
        c.height = 360;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 270, 360);
        const d = ctx.getImageData(0, 0, 270, 360).data;
        let sum = 0;
        let sum2 = 0;
        const n = 270 * 360;
        for (let i = 0; i < d.length; i += 4) {
          const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          sum += y;
          sum2 += y * y;
        }
        const mean = sum / n;
        const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
        return { w: img.naturalWidth, h: img.naturalHeight, std: Number(std.toFixed(1)) };
      };
      const ma = await calcStd(aUrl);
      const mb = await calcStd(bUrl);
      for (const [src, label] of [
        [aUrl, '卡片 A · 反会员税省钱战报（270×360）'],
        [bUrl, '卡片 B · 猫猫配方码复刻卡（270×360）'],
      ]) {
        const card = document.createElement('div');
        card.style.cssText = 'width:270px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 6px 20px rgba(0,0,0,0.08);';
        card.innerHTML = `<img src="${src}" style="width:270px;height:360px;display:block;" /><div style="padding:8px 10px;font-size:12px;font-weight:700;color:#27201b;">${label}</div>`;
        document.body.appendChild(card);
      }
      return { cardA: ma, cardB: mb };
    },
    { aUrl: cardADataUrl, bUrl: cardBDataUrl },
  );
  assert.equal(xhsMetrics.cardA.w, 900);
  assert.equal(xhsMetrics.cardA.h, 1200);
  assert.equal(xhsMetrics.cardB.w, 900);
  assert.equal(xhsMetrics.cardB.h, 1200);
  assert.ok(xhsMetrics.cardA.std >= 28, `Card A contrast std ${xhsMetrics.cardA.std} < 28`);
  assert.ok(xhsMetrics.cardB.std >= 28, `Card B contrast std ${xhsMetrics.cardB.std} < 28`);
  await pageXhs.screenshot({ path: path.join(outDir, 'xhs-270x360-cards-preview.png') });
  await ctxXhs.close();

  report.checks.shareCards900x1200 = {
    cardA: { ...xhsMetrics.cardA, qrDecoded: cardAQr[0] },
    cardB: { ...xhsMetrics.cardB, qrDecodedPrefix: cardBQr[0].slice(0, 28) + '…' },
    status: 'PASS',
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. 420x440 桌面主窗（小礼盒气泡 top:10/h:38 + host.dropzone 接爪浮窗 y<=98）& OBS 16:9 / 9:16
  // ═══════════════════════════════════════════════════════════════════════════
  const ctxPet = await browser.newContext({ viewport: { width: 420, height: 440 }, deviceScaleFactor: 2 });
  const pagePet = await ctxPet.newPage();
  await pagePet.goto(`http://127.0.0.1:${appSrv.port}/index.html`, { waitUntil: 'networkidle' });
  await pagePet.waitForTimeout(700);
  // Add soft warm desk backdrop ONLY for screenshot readability (real window is transparent)
  await pagePet.evaluate(() => {
    document.body.style.background = 'linear-gradient(155deg, #efe7da 0%, #faf6ef 100%)';
    document.getElementById('momoyu-onboard-pill')?.classList.add('hidden');
  });

  // 3a) Gift box pill geometry & unwrap check
  await pagePet.evaluate(() => {
    const pill = document.getElementById('momoyu-gift-pill');
    const txt = document.getElementById('momoyu-gift-text');
    if (txt) txt.textContent = '敲满1000下掉礼盒';
    pill?.classList.remove('hidden');
  });
  await pagePet.waitForTimeout(200);
  const giftRect = await pagePet.locator('#momoyu-gift-pill').boundingBox();
  assert.ok(giftRect && Math.round(giftRect.y) === 10, `gift pill top expected 10, got ${giftRect?.y}`);
  assert.ok(giftRect && giftRect.height <= 39, `gift pill height expected <=38, got ${giftRect?.height}`);
  assert.ok(giftRect && giftRect.width <= 249, `gift pill width expected <=248, got ${giftRect?.width}`);
  await pagePet.screenshot({ path: path.join(outDir, 'desktop-gift-pill-420x440.png') });
  await pagePet.evaluate(() => document.getElementById('momoyu-gift-pill')?.classList.add('hidden'));

  // 3b) host.dropzone Image Drop via real DataTransfer drop event!
  await pagePet.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(12000)], 'photo1.jpg', { type: 'image/jpeg' }));
    dt.items.add(new File([new Uint8Array(24000)], 'photo2.jpg', { type: 'image/jpeg' }));
    dt.items.add(new File([new Uint8Array(18000)], 'id-back.png', { type: 'image/png' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await pagePet.waitForTimeout(250);
  const dzRect = await pagePet.locator('#momoyu-drop-popover').boundingBox();
  const dzButtonsOk = await pagePet.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('#momoyu-drop-actions .dz-act-btn'));
    return {
      count: btns.length,
      labels: btns.map((b) => b.textContent?.trim()),
      allSingleLine: btns.every((b) => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height <= 42),
    };
  });
  assert.ok(dzRect && Math.round(dzRect.y) === 6, `dropzone popover top expected 6, got ${dzRect?.y}`);
  assert.ok(dzRect && dzRect.width <= 297, `dropzone width expected <=296, got ${dzRect?.width}`);
  assert.ok(dzRect && dzRect.y + dzRect.height <= 98.5, `dropzone bottom expected <=98, got ${dzRect?.y + dzRect?.height}`);
  assert.equal(dzButtonsOk.count, 3);
  assert.equal(dzButtonsOk.allSingleLine, true, `dropzone button wrap/truncate: ${JSON.stringify(dzButtonsOk)}`);
  await pagePet.screenshot({ path: path.join(outDir, 'desktop-dropzone-image-420x440.png') });

  // 3c) host.dropzone PDF Drop
  await pagePet.evaluate(() => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(9000)], 'invoice-01.pdf', { type: 'application/pdf' }));
    dt.items.add(new File([new Uint8Array(9500)], 'invoice-02.pdf', { type: 'application/pdf' }));
    dt.items.add(new File([new Uint8Array(9100)], 'invoice-03.pdf', { type: 'application/pdf' }));
    dt.items.add(new File([new Uint8Array(8800)], 'invoice-04.pdf', { type: 'application/pdf' }));
    window.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await pagePet.waitForTimeout(250);
  await pagePet.screenshot({ path: path.join(outDir, 'desktop-dropzone-pdf-420x440.png') });
  await ctxPet.close();

  // 3d) OBS 16:9 & 9:16 with subtle watermark
  const ctxObs16 = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 2 });
  const pageObs16 = await ctxObs16.newPage();
  await pageObs16.goto(`http://127.0.0.1:${appSrv.port}/obs.html?aspect=16x9&watermark=1`, { waitUntil: 'networkidle' });
  await pageObs16.waitForTimeout(500);
  const obsTitle = await pageObs16.title();
  assert.ok(obsTitle.includes('摸摸鱼') && !obsTitle.includes('KuroCat'), `OBS title still had old brand: ${obsTitle}`);
  assert.equal(await pageObs16.locator('#obs-watermark-badge').isVisible(), true);
  await pageObs16.evaluate(() => {
    document.body.style.background = 'linear-gradient(135deg, #27211d 0%, #3a3029 100%)';
  });
  await pageObs16.screenshot({ path: path.join(outDir, 'obs-16x9-watermark.png') });
  await ctxObs16.close();

  const ctxObs9 = await browser.newContext({ viewport: { width: 420, height: 740 }, deviceScaleFactor: 2 });
  const pageObs9 = await ctxObs9.newPage();
  await pageObs9.goto(`http://127.0.0.1:${appSrv.port}/obs.html?aspect=9x16&watermark=1`, { waitUntil: 'networkidle' });
  await pageObs9.waitForTimeout(500);
  assert.equal(await pageObs9.evaluate(() => document.body.dataset.obsAspect), '9x16');
  await pageObs9.evaluate(() => {
    document.body.style.background = 'linear-gradient(160deg, #27211d 0%, #3a3029 100%)';
  });
  await pageObs9.screenshot({ path: path.join(outDir, 'obs-9x16-watermark.png') });
  await ctxObs9.close();

  report.checks.desktopAndObs = {
    giftPillRect: { y: Math.round(giftRect.y), w: Math.round(giftRect.width), h: Math.round(giftRect.height) },
    dropzoneRect: { y: Math.round(dzRect.y), w: Math.round(dzRect.width), bottom: Math.round(dzRect.y + dzRect.height) },
    dropzoneButtons: dzButtonsOk,
    obsTitle,
    status: 'PASS',
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. 微软商店 4 张 1920x1080 ASO 预览图 + 320x180 4-up 拼图（Spec 第 4 节）
  // ═══════════════════════════════════════════════════════════════════════════
  // Capture dual-cat landing stage screenshot for Card 04
  const ctxDual = await browser.newContext({ viewport: { width: 520, height: 420 }, deviceScaleFactor: 2 });
  const pageDual = await ctxDual.newPage();
  await pageDual.goto(`http://127.0.0.1:${landingSrv.port}/`, { waitUntil: 'networkidle' });
  await pageDual.waitForTimeout(450);
  await pageDual.locator('#btn-demo-visit').click();
  await pageDual.waitForTimeout(650);
  await pageDual.locator('.stage-card').screenshot({ path: path.join(outDir, '_aso-dual-stage.png') });
  await ctxDual.close();

  const imgToDataUrl = (fp) => `data:image/png;base64,${fs.readFileSync(fp).toString('base64')}`;
  const asoSpecs = [
    {
      file: '01-store-hero-live-cat.png',
      kicker: '奶油暖纸桌宠 · 免费开源',
      h1a: '会拍键盘的',
      h1b: '桌面小猫',
      sub: '4.5MB 极轻常驻，捏一只专属工位搭子',
      badges: ['零广告', '老板键秒躲', '9套暖纸主题'],
      primaryShot: imgToDataUrl(path.join(outDir, 'cat-studio-780x560.png')),
      insetShot: imgToDataUrl(path.join(outDir, 'desktop-gift-pill-420x440.png')),
      insetLabel: '敲键盘自动掉限定装扮',
    },
    {
      file: '02-store-image-200kb.png',
      kicker: '免费离线办公 · 百宝箱',
      h1a: '一键压进 200KB',
      h1b: '证件不遮字水印',
      sub: '拖给小猫秒出图，纯本地 0 字节上传',
      badges: ['批量压图', '正反排 A4', '永久免费'],
      primaryShot: imgToDataUrl(path.join(outDir, 'tools-1440-watermark.png')),
      insetShot: imgToDataUrl(path.join(outDir, 'desktop-dropzone-image-420x440.png')),
      insetLabel: '拖图片给桌面小猫秒压',
    },
    {
      file: '03-store-offline-pdf.png',
      kicker: '断网也能用 · 拒交会员费',
      h1a: '断网发票 4合1',
      h1b: 'PDF 免费合并',
      sub: '电子发票秒排 A4 打印版，告别付费套路',
      badges: ['发票 2合1/4合1', '合并拆分', '断网可用'],
      primaryShot: imgToDataUrl(path.join(outDir, 'tools-1440-pdf-offline.png')),
      insetShot: imgToDataUrl(path.join(outDir, 'desktop-dropzone-pdf-420x440.png')),
      insetLabel: '断网模式 · 0 字节上传',
    },
    {
      file: '04-store-dual-cats-visit.png',
      kicker: 'Win / Mac 跨桌面联机',
      h1a: '好友小猫',
      h1b: '串门来贴贴',
      sub: '工位搭子跨电脑互访，敲键盘掉限定装扮',
      badges: ['跨端联机', '免打扰模式', '百变配饰'],
      primaryShot: imgToDataUrl(path.join(outDir, '_aso-dual-stage.png')),
      insetShot: imgToDataUrl(path.join(outDir, 'menu-cats-nudge-344x576.png')),
      insetLabel: '暖纸伴侣面板 · 0 上传',
    },
  ];

  const ctxAso = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const pageAso = await ctxAso.newPage();
  const asoPaths = [];
  for (const spec of asoSpecs) {
    await pageAso.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      * { box-sizing:border-box; margin:0; padding:0; }
      body {
        width:1920px; height:1080px; overflow:hidden;
        background:
          radial-gradient(circle at 14% 16%, rgba(255, 224, 192, 0.72), transparent 44%),
          radial-gradient(circle at 86% 20%, rgba(232, 214, 192, 0.52), transparent 48%),
          linear-gradient(155deg, #f8f1e6 0%, #faf6ef 52%, #efe5d6 100%);
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Microsoft YaHei UI", sans-serif;
        color: #27201b;
        display: flex; align-items: center; padding: 72px 84px; gap: 52px;
      }
      .left { width: 650px; flex-shrink: 0; display: flex; flex-direction: column; gap: 26px; }
      .kicker {
        align-self: flex-start; padding: 10px 22px; border-radius: 999px;
        background: rgba(228, 104, 53, 0.13); color: #b84417;
        font-size: 25px; font-weight: 750;
      }
      h1 { font-size: 82px; font-weight: 900; line-height: 1.14; letter-spacing: -0.03em; }
      h1 em { font-style: normal; color: #e46835; display: block; }
      .sub { font-size: 30px; font-weight: 600; line-height: 1.48; color: #685c52; }
      .badges { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 12px; }
      .badge {
        padding: 12px 22px; border-radius: 999px; background: #ffffff;
        border: 1.5px solid rgba(114, 86, 56, 0.22);
        font-size: 24px; font-weight: 750; color: #27201b;
        box-shadow: 0 8px 20px rgba(62, 40, 18, 0.08);
      }
      .right { flex: 1; height: 936px; position: relative; display: flex; align-items: center; justify-content: center; }
      .main-shot {
        width: 100%; max-height: 820px; object-fit: cover; object-position: top center;
        border-radius: 26px; border: 2px solid rgba(114, 86, 56, 0.2);
        box-shadow: 0 32px 72px rgba(62, 40, 18, 0.18);
        background: #ffffff;
      }
      .inset-card {
        position: absolute; right: -12px; bottom: 20px; width: 356px;
        background: #faf6ef; border-radius: 22px; padding: 10px;
        border: 2px solid rgba(228, 104, 53, 0.34);
        box-shadow: 0 24px 52px rgba(62, 40, 18, 0.22);
      }
      .inset-card img { width: 100%; height: 290px; object-fit: cover; object-position: top center; border-radius: 14px; display: block; }
      .inset-lbl {
        margin-top: 8px; text-align: center; font-size: 19px; font-weight: 750; color: #b84417;
      }
    </style></head><body>
      <div class="left">
        <span class="kicker">${spec.kicker}</span>
        <h1>${spec.h1a}<em>${spec.h1b}</em></h1>
        <p class="sub">${spec.sub}</p>
        <div class="badges">${spec.badges.map((b) => `<span class="badge">${b}</span>`).join('')}</div>
      </div>
      <div class="right">
        <img class="main-shot" src="${spec.primaryShot}" alt="" />
        <div class="inset-card">
          <img src="${spec.insetShot}" alt="" />
          <div class="inset-lbl">${spec.insetLabel}</div>
        </div>
      </div>
    </body></html>`);
    const dst = path.join(asoDir, spec.file);
    await pageAso.screenshot({ path: dst });
    asoPaths.push(dst);
  }
  await ctxAso.close();

  // Generate 320x180 4-up contact sheet to inspect 0.5-second readability!
  const ctxSheet = await browser.newContext({ viewport: { width: 1360, height: 240 }, deviceScaleFactor: 2 });
  const pageSheet = await ctxSheet.newPage();
  await pageSheet.setContent(`<!doctype html><html><body style="margin:0;padding:24px;background:#1d1916;display:flex;gap:16px;align-items:center;justify-content:center;font-family:-apple-system,PingFang SC,sans-serif;">
    ${asoPaths
      .map(
        (p, i) =>
          `<div style="display:flex;flex-direction:column;gap:6px;align-items:center;">
             <img src="${imgToDataUrl(p)}" style="width:320px;height:180px;border-radius:8px;display:block;border:1px solid rgba(255,255,255,0.16);" />
             <span style="color:#f6efe7;font-size:11px;font-weight:600;">0${i + 1} · 320×180 商店缩略图自查</span>
           </div>`,
      )
      .join('')}
  </body></html>`);
  const sheetPath = path.join(asoDir, 'aso-320x180-contact-sheet.png');
  await pageSheet.screenshot({ path: sheetPath });
  await ctxSheet.close();

  report.checks.microsoftStoreAso = {
    count: asoPaths.length,
    files: asoPaths,
    contactSheet: sheetPath,
    status: 'PASS',
  };

  const reportPath = path.join(outDir, 'e2e-verification-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  landingSrv.server.close();
  appSrv.server.close();
}
