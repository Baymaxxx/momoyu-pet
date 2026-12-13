#!/usr/bin/env node
/**
 * 摸摸鱼百宝箱 P0 双插件（cat-image-studio + paper-pdf-workshop）
 * 真实浏览器 + 真实 Web Worker + 真断网（Offline）端到端验收、344×576 双主题高清截屏与 qa-web 质检脚本
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileAsync = promisify(execFile);
import { createRequire } from 'node:module';
import { createCanvas } from '@napi-rs/canvas';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const workspaceRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const repoRoot = path.resolve(workspaceRoot, '..', '..');
const shotsDir = path.join(workspaceRoot, 'qa-shots');
const fixturesDir = path.join(workspaceRoot, '.build-verify', 'fixtures');
const qaWebOutDir = path.join(workspaceRoot, '.build-verify', 'qa-web');

const personalQaReq = createRequire('/Users/zhongshuai/Documents/ChatGPT/zimt/personal-qa/package.json');
const { chromium } = personalQaReq('playwright-core');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
};

function findChromium() {
  const candidates = [];
  const cacheRoot = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(cacheRoot)) {
    for (const entry of fs.readdirSync(cacheRoot)) {
      if (entry.startsWith('chromium-')) {
        candidates.push(
          path.join(cacheRoot, entry, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(cacheRoot, entry, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        );
      }
      if (entry.startsWith('chromium_headless_shell-')) {
        candidates.push(
          path.join(cacheRoot, entry, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
          path.join(cacheRoot, entry, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
        );
      }
    }
  }
  candidates.push(
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  );
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function startRepoServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const safeRel = urlPath.replace(/^\/+/, '');
      let full = path.join(repoRoot, safeRel);
      if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
        full = path.join(full, 'index.html');
      }
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(urlPath === '/favicon.ico' ? 204 : 404);
        res.end();
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(full).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function generateFixtures() {
  fs.mkdirSync(fixturesDir, { recursive: true });
  fs.mkdirSync(shotsDir, { recursive: true });

  // 1. High-entropy large photo (~550KB JPEG) to exercise 200KB binary-search compression
  const bigCanvas = createCanvas(1600, 1000);
  const bctx = bigCanvas.getContext('2d');
  const imgData = bctx.createImageData(1600, 1000);
  let rng = 9876543;
  for (let i = 0; i < imgData.data.length; i += 4) {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    imgData.data[i] = 180 + ((rng >>> 16) & 0x4f);
    imgData.data[i + 1] = 165 + ((rng >>> 8) & 0x4f);
    imgData.data[i + 2] = 145 + (rng & 0x4f);
    imgData.data[i + 3] = 255;
  }
  bctx.putImageData(imgData, 0, 0);
  // Draw clean mock ID card mockup panel on top
  bctx.fillStyle = '#faf6ef';
  bctx.fillRect(140, 120, 1320, 760);
  bctx.strokeStyle = '#d4c3b0';
  bctx.lineWidth = 8;
  bctx.strokeRect(140, 120, 1320, 760);
  bctx.fillStyle = '#27201b';
  bctx.font = 'bold 54px sans-serif';
  bctx.fillText('SAMPLE ID CARD · FRONT', 220, 260);
  bctx.fillStyle = '#76695e';
  bctx.font = '38px sans-serif';
  bctx.fillText('NO. 110101-1996-XXXX-0001', 220, 380);
  bctx.fillStyle = '#e46835';
  bctx.fillRect(1080, 220, 280, 340);
  const photo1 = path.join(fixturesDir, '证件正面_高清原图.jpg');
  fs.writeFileSync(photo1, bigCanvas.toBuffer('image/jpeg', 96));

  // 2. Second mock ID card back (PNG)
  const backCanvas = createCanvas(1200, 760);
  const ctx2 = backCanvas.getContext('2d');
  ctx2.fillStyle = '#f6efe4';
  ctx2.fillRect(0, 0, 1200, 760);
  ctx2.strokeStyle = '#c8b8a4';
  ctx2.lineWidth = 8;
  ctx2.strokeRect(40, 40, 1120, 680);
  ctx2.fillStyle = '#27201b';
  ctx2.font = 'bold 48px sans-serif';
  ctx2.fillText('SAMPLE ID CARD · BACK', 120, 240);
  ctx2.fillStyle = '#76695e';
  ctx2.font = '32px sans-serif';
  ctx2.fillText('VALID: 2022.01.01 - 2042.01.01', 120, 340);
  const photo2 = path.join(fixturesDir, '证件反面_原图.png');
  fs.writeFileSync(photo2, backCanvas.toBuffer('image/png'));

  // 3. Four realistic landscape invoice PDFs
  const pdfPaths = [];
  for (let i = 1; i <= 4; i += 1) {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const fontReg = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([595, 396]);
    page.drawRectangle({
      x: 24,
      y: 24,
      width: 547,
      height: 348,
      borderColor: rgb(0.75, 0.35, 0.2),
      borderWidth: 1.5,
      color: rgb(0.99, 0.98, 0.96),
    });
    page.drawText(`ELECTRONIC VAT INVOICE #0${i}`, {
      x: 48,
      y: 325,
      size: 18,
      font,
      color: rgb(0.68, 0.25, 0.14),
    });
    page.drawText(`Invoice Code: 2612-1300-000${i}   Date: 2026-12-13`, {
      x: 48,
      y: 278,
      size: 12,
      font: fontReg,
      color: rgb(0.2, 0.18, 0.16),
    });
    page.drawText(`Item: Business Travel / Taxi Expense #${i}`, {
      x: 48,
      y: 224,
      size: 13,
      font: fontReg,
      color: rgb(0.15, 0.13, 0.11),
    });
    page.drawText(`Total Amount: CNY ${(48.5 * i).toFixed(2)}`, {
      x: 48,
      y: 120,
      size: 16,
      font,
      color: rgb(0.16, 0.52, 0.35),
    });
    const outPath = path.join(fixturesDir, `电子发票_0${i}.pdf`);
    fs.writeFileSync(outPath, await doc.save());
    pdfPaths.push(outPath);
  }

  return { photo1, photo2, pdfPaths };
}

async function assertLayoutHealth(page, label) {
  const report = await page.evaluate(() => {
    const docOverflow = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const bodyEl = document.getElementById('cp-body');
    const bodyOverflow = bodyEl ? bodyEl.scrollWidth > bodyEl.clientWidth + 1 : false;
    const wrappedBtns = [];
    document.querySelectorAll('button').forEach((b) => {
      const rect = b.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (rect.height > 44) {
        wrappedBtns.push({ text: b.textContent?.trim(), h: Math.round(rect.height) });
      }
    });
    const primaryBtns = Array.from(document.querySelectorAll('.cp-btn.primary')).filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    return {
      docOverflow,
      bodyOverflow,
      wrappedBtns,
      primaryCount: primaryBtns.length,
    };
  });
  if (report.docOverflow || report.bodyOverflow) {
    throw new Error(`[${label}] 检测到横向溢出: ${JSON.stringify(report)}`);
  }
  if (report.wrappedBtns.length > 0) {
    throw new Error(`[${label}] 检测到按钮异常折行: ${JSON.stringify(report.wrappedBtns)}`);
  }
  if (report.primaryCount > 1) {
    throw new Error(`[${label}] 单屏出现多个主橙按钮 (${report.primaryCount} 个)`);
  }
  return report;
}

async function run() {
  const executablePath = findChromium();
  if (!executablePath) {
    throw new Error('未找到本机 Chromium / Chrome 可执行文件');
  }

  const { photo1, photo2, pdfPaths } = await generateFixtures();
  const { server, baseUrl } = await startRepoServer();
  const previewBase = `${baseUrl}/plugins-src/toolbox-p0/preview/index.html`;

  const browser = await chromium.launch({ executablePath, headless: true });
  const consoleErrors = [];
  const pageErrors = [];
  const summary = { shots: [], checks: [], qaWeb: [] };

  try {
    const context = await browser.newContext({
      viewport: { width: 344, height: 576 },
      deviceScaleFactor: 2,
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    const shoot = async (filename, label) => {
      await assertLayoutHealth(page, label);
      const outPath = path.join(shotsDir, filename);
      await page.screenshot({ path: outPath });
      summary.shots.push({ label, path: outPath });
    };

    // 1. Toolbox rack Light & Dark
    await page.goto(`${previewBase}?plugin=toolbox&theme=light`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-tool-card="cat-image-studio"]');
    await shoot('01-toolbox-light.png', '百宝箱道具架-Light');

    await page.evaluate(() => window.__MOMOYU_PREVIEW__.setTheme('dark'));
    await page.waitForTimeout(120);
    await shoot('02-toolbox-dark.png', '百宝箱道具架-Dark');

    // 2. cat-image-studio: empty -> upload 2 photos -> 200KB 过审 Worker -> watermark -> ID card A4 Dark
    await page.evaluate(() => {
      window.__MOMOYU_PREVIEW__.setTheme('light');
      return window.__MOMOYU_PREVIEW__.openPlugin('cat-image-studio');
    });
    await page.waitForSelector('#tbx-img-dropzone');
    await shoot('03-img-empty-light.png', '猫爪压图-空态-Light');

    await page.setInputFiles('#inp-img-file', [photo1, photo2]);
    await page.waitForSelector('.tbx-result-banner', { timeout: 15000 });
    await page.click('[data-comp-preset="target200k"]');
    await page.waitForFunction(
      () => {
        const t = document.querySelector('.tbx-result-banner')?.textContent || '';
        return t.includes('≤ 200KB ✓') || t.includes('200KB 过审 ✓');
      },
      { timeout: 15000 },
    );
    const compBannerText = await page.textContent('.tbx-result-banner');
    summary.checks.push(`cat-image-studio Web Worker 200KB 过审实测 PASS: ${compBannerText.trim().replace(/\s+/g, ' ')}`);
    await shoot('04-img-compress-200k-light.png', '猫爪压图-200KB过审成果-Light');

    // Watermark live WYSIWYG canvas
    await page.click('[data-img-mode="watermark"]');
    await page.waitForSelector('#tbx-wm-preview');
    await page.waitForFunction(() => {
      const c = document.getElementById('tbx-wm-preview');
      return c && c.width > 50 && c.height > 50;
    });
    await page.waitForTimeout(150);
    await shoot('05-img-watermark-light.png', '猫爪压图-不遮字证件水印预览-Light');

    // Stitch -> 证件正反A4 in Dark mode
    await page.click('[data-img-mode="stitch"]');
    await page.waitForSelector('[data-stitch-layout="idcardA4"]');
    await page.click('[data-stitch-layout="idcardA4"]');
    await page.evaluate(() => window.__MOMOYU_PREVIEW__.setTheme('dark'));
    await page.waitForFunction(() => {
      const c = document.getElementById('tbx-stitch-preview');
      return c && c.width > 50 && c.height > 50;
    });
    await page.waitForTimeout(150);
    await shoot('06-img-idcard-a4-dark.png', '猫爪压图-证件正反A4-Dark');

    // Return to toolbox -> verifies clean worker dispose
    await page.click('#btn-img-back');
    await page.waitForSelector('[data-tool-card="paper-pdf-workshop"]');

    // 3. paper-pdf-workshop: load plugin + pdf.js modules, then go 100% OFFLINE!
    await page.evaluate(() => {
      window.__MOMOYU_PREVIEW__.setTheme('light');
      return window.__MOMOYU_PREVIEW__.openPlugin('paper-pdf-workshop');
    });
    await page.waitForSelector('#tbx-pdf-dropzone');

    // Upload 4 invoices -> real pdfWorker inspect + real pdf.js 3-column thumbnail progressive render
    await page.setInputFiles('#inp-pdf-file', pdfPaths);
    await page.waitForFunction(
      () => document.querySelectorAll('#tbx-pdf-grid img').length >= 4,
      { timeout: 15000 },
    );
    await page.waitForTimeout(150);
    await shoot('07-pdf-merge-grid-light.png', '暖纸PDF-3列缩略页网格-Light');

    // NOW DISCONNECT NETWORK to prove true offline operation + live trust badge switch!
    await context.setOffline(true);
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      window.dispatchEvent(new Event('offline'));
    });
    await page.waitForFunction(
      () => document.getElementById('tbx-pdf-trust-text')?.textContent?.includes('已断网 · 照常可用'),
    );
    summary.checks.push('顶栏信任徽章断网瞬间自动切换「已断网 · 照常可用」PASS');

    // Click 发票 4合1 in Dark mode and trigger real offline export download!
    await page.click('[data-merge-layout="nup4"]');
    await page.evaluate(() => window.__MOMOYU_PREVIEW__.setTheme('dark'));
    await page.waitForTimeout(120);
    await shoot('08-pdf-invoice-4up-dark.png', '暖纸PDF-断网发票4合1-Dark');

    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.click('#btn-pdf-merge-go'),
    ]);
    const dlName = download.suggestedFilename();
    const dlPath = path.join(fixturesDir, dlName);
    await download.saveAs(dlPath);
    const dlBytes = fs.readFileSync(dlPath);
    if (dlBytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new Error(`导出文件不是有效 PDF: ${dlName}`);
    }
    summary.checks.push(`真断网态导出「发票 4合1」成功: ${dlName} (${dlBytes.length} bytes, valid %PDF-)`);

    // Switch to 转图/水印 -> PDF 加防盗水印 live preview (still OFFLINE!)
    await page.evaluate(() => window.__MOMOYU_PREVIEW__.setTheme('light'));
    await page.click('[data-pdf-mode="export"]');
    await page.waitForSelector('[data-exp-tab="watermark"]');
    await page.click('[data-exp-tab="watermark"]');
    await page.waitForSelector('#tbx-pdf-wm-preview');
    await page.waitForFunction(() => {
      const c = document.getElementById('tbx-pdf-wm-preview');
      return c && c.width > 50 && c.height > 50;
    });
    await page.waitForTimeout(150);
    await shoot('09-pdf-watermark-preview-light.png', '暖纸PDF-防盗水印实时预览-Light');

    // Also render the ACTUAL offline-generated 4-up invoice PDF via pdfjs to visually verify the 2x2 A4 dashed cut lines!
    await page.setInputFiles('#inp-pdf-file', [dlPath]);
    await page.waitForTimeout(600);
    await page.click('[data-pdf-mode="split"]');
    await page.waitForFunction(
      () => document.querySelectorAll('#tbx-pdf-grid img').length >= 1,
      { timeout: 10000 },
    );
    await page.waitForTimeout(150);
    await shoot('10-pdf-invoice-4up-result-light.png', '暖纸PDF-发票4合1成品A4虚线实看-Light');

    // Back to toolbox -> release memory & workers
    await page.click('#btn-pdf-back');
    await page.waitForSelector('[data-tool-card="cat-image-studio"]');
    await context.setOffline(false);

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `浏览器控制台/页面存在异常: consoleErrors=${JSON.stringify(consoleErrors)} pageErrors=${JSON.stringify(pageErrors)}`,
      );
    }

    // 4. Run personal-qa qa-web CLI against all 3 views (async so local HTTP server stays responsive!)
    fs.mkdirSync(qaWebOutDir, { recursive: true });
    for (const view of ['toolbox', 'cat-image-studio', 'paper-pdf-workshop']) {
      const outDir = path.join(qaWebOutDir, view);
      const targetUrl = `${previewBase}?plugin=${view}&theme=light`;
      let status = 'PASS';
      let stdout = '';
      try {
        const res = await execFileAsync('qa-web', [targetUrl, '--out-dir', outDir], {
          encoding: 'utf8',
        });
        stdout = `${res.stdout || ''}\n${res.stderr || ''}`;
      } catch (err) {
        status = 'FAIL';
        stdout = `${err.stdout || ''}\n${err.stderr || ''}`;
      }
      summary.qaWeb.push({ view, targetUrl, status, outDir, excerpt: stdout.trim().slice(-800) });
    }
  } finally {
    await browser.close();
    server.close();
  }

  const reportPath = path.join(workspaceRoot, 'browser-qa-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2) + '\n');
  console.log('\n=== 摸摸鱼百宝箱 P0 真实浏览器 + 断网 E2E + qa-web 质检汇总 ===');
  for (const c of summary.checks) console.log(`  [PASS] ${c}`);
  console.log(`  [PASS] 共截取 ${summary.shots.length} 张 344×576 高清双主题实测图 -> ${shotsDir}`);
  for (const q of summary.qaWeb) {
    console.log(`  [${q.status}] qa-web (${q.view}) -> ${q.outDir}`);
    if (q.status !== 'PASS') console.log(q.excerpt);
  }
  console.log(`详细报告已落盘：${reportPath}`);

  if (summary.qaWeb.some((q) => q.status !== 'PASS')) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('[E2E FAIL]', err);
  process.exit(1);
});
