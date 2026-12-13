#!/usr/bin/env node
/**
 * 摸摸鱼免费工具第 2 波全链路真浏览器 E2E + Apple Vision 真 QR 解码 +
 * 真实离线 A4 PDF 导出 (pdftoppm 180 DPI 审验图 + 200% 锐利截条 + pdftotext ATS 文本检索断言) +
 * 品牌猫种全扫描 + 270×360 缩略图拼图板 + 设计总监终审全套证据打包至 /tmp/momoyu-wave2-evidence/
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = '/tmp/momoyu-wave2-evidence';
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
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port }));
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

function renderPdfFirstPagePng(pdfPath, pngOutPath, dpi = 180) {
  const prefix = path.join(outDir, `_tmp_pdf_${path.basename(pdfPath, '.pdf')}`);
  execFileSync('/opt/homebrew/bin/pdftoppm', ['-png', '-r', String(dpi), '-f', '1', '-l', '1', pdfPath, prefix]);
  const generated = fs
    .readdirSync(outDir)
    .filter((f) => f.startsWith(path.basename(prefix)) && f.endsWith('.png'))
    .sort()[0];
  assert.ok(generated, `pdftoppm 未生成渲染图: ${pdfPath}`);
  fs.renameSync(path.join(outDir, generated), pngOutPath);
}

function countPdfPages(pdfPath) {
  const raw = fs.readFileSync(pdfPath, 'latin1');
  const m = raw.match(/\/Type\s*\/Pages[\s\S]*?\/Count\s+(\d+)/);
  return m ? Number(m[1]) : 0;
}

function checkPageApprovedCats(page) {
  return page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img')).map((im) => im.getAttribute('src') || '');
    const bad = imgs.filter((src) => /orange-tabby|tuxedo|siamese/i.test(src));
    return { imgCount: imgs.length, badCats: bad };
  });
}

async function captureDownloadedFile(page, clickSelector, destPath) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.click(clickSelector),
  ]);
  await download.saveAs(destPath);
  return { suggestedFilename: download.suggestedFilename(), bytes: fs.statSync(destPath).size };
}

const landingSrv = await startStaticServer(path.join(repoRoot, 'dist-landing'));
const appSrv = await startStaticServer(path.join(repoRoot, 'dist'));
const browser = await chromium.launch({ executablePath: findChrome(), headless: true });

const report = {
  verifiedAt: new Date().toISOString(),
  checks: [],
  qrDecodes: {},
  cardStats: {},
  pdfAudits: {},
  brandCatAudit: { forbiddenFound: [], approvedOnly: true },
  consoleErrors: [],
};

try {
  // ═══════════════════════════════════════════════════════════════════════════
  // PART 1: Companion Panel (344x576) Light/Dark + Privacy Mask + 52w + QuickRoom + Desktop 420x440
  // ═══════════════════════════════════════════════════════════════════════════
  const appCtx = await browser.newContext({ viewport: { width: 344, height: 576 }, deviceScaleFactor: 2 });
  const appPage = await appCtx.newPage();
  appPage.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(`[app] ${m.text()}`);
  });
  appPage.on('pageerror', (e) => report.consoleErrors.push(`[app-err] ${e.message}`));

  await appPage.addInitScript(() => {
    localStorage.setItem(
      'momoyu_plugins_preview_state_v1',
      JSON.stringify({
        isStorePackaged: false,
        otaPluginsAllowed: true,
        enabled: ['workday-money-drawer', 'room-layout-sim', 'cat-habit-rpg'],
        installedOta: {},
        faulted: {},
        remoteCatalog: [],
        catalogVersion: null,
      }),
    );
    localStorage.setItem(
      'momoyu_plugin_kv_v1_workday-money-drawer',
      JSON.stringify({
        schemaVersion: 1,
        activeTab: 'daily',
        calcMode: 'mortgage',
        privacyMask: false,
        breed: 'calico',
        monthlySalary: 12000,
        workDaysPerMonth: 21.75,
        startTime: '09:30',
        endTime: '18:30',
        savingsMode: 'step',
        fixedWeeklyAmount: 200,
        stepBaseAmount: 10,
        stampedWeeks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        mortgagePrincipalWan: 100,
        mortgageYears: 30,
        mortgageRatePct: 3.1,
        annualTaxableIncome: 120000,
        yearEndBonus: 48000,
        dailyQuoteIdx: 0,
        savingsQuoteIdx: 0,
      }),
    );
  });

  await appPage.goto(`http://127.0.0.1:${appSrv.port}/menu.html`, { waitUntil: 'networkidle' });
  await appPage.waitForTimeout(500);

  // Open 百宝箱 tab: assert #6 & #4 exist, and #14 copybook / #15 resume MUST NOT appear!
  await appPage.click('[data-tab="toolbox"]');
  await appPage.waitForTimeout(350);
  const toolboxCheck = await appPage.evaluate(() => {
    const txt = document.body.innerText || '';
    return {
      hasSalary: txt.includes('工位算账小抽屉'),
      hasQuickRoom: txt.includes('租房速测放不放得下'),
      hasCopybook: /字帖/.test(txt),
      hasResume: /简历/.test(txt),
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  assert.equal(toolboxCheck.hasSalary, true, '百宝箱缺少 #6 工位算账小抽屉');
  assert.equal(toolboxCheck.hasQuickRoom, true, '百宝箱缺少 #4 租房速测彩蛋');
  assert.equal(toolboxCheck.hasCopybook, false, '违禁：#14 字帖绝不允许出现在 344px 百宝箱中');
  assert.equal(toolboxCheck.hasResume, false, '违禁：#15 简历绝不允许出现在 344px 百宝箱中');
  assert.ok(toolboxCheck.overflowPx <= 1);
  report.checks.push({ name: 'toolbox-344-carrier-split', pass: true, detail: toolboxCheck });
  await appPage.screenshot({ path: path.join(outDir, '16-panel-344-toolbox.png') });

  // Open #6 工位算账小抽屉: Light + Dark + Privacy Mask + 52w + Calc
  await appPage.click('[data-open-plugin-btn="workday-money-drawer"]');
  await appPage.waitForTimeout(450);

  const salaryLayoutCheck = await appPage.evaluate(() => {
    const scroll = document.querySelector('.w1-scroll-body');
    const bar = document.querySelector('.w1-act-bar');
    const btns = Array.from(document.querySelectorAll('.w1-act-bar button'));
    const barRect = bar?.getBoundingClientRect();
    const scrollRect = scroll?.getBoundingClientRect();
    return {
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      barOpaque: bar ? getComputedStyle(bar).backgroundColor !== 'rgba(0, 0, 0, 0)' : false,
      noOverlap: barRect && scrollRect ? scrollRect.bottom <= barRect.top + 2 : false,
      btnWrapped: btns.some((b) => b.getBoundingClientRect().height > 44),
    };
  });
  assert.ok(salaryLayoutCheck.overflowPx <= 1);
  assert.equal(salaryLayoutCheck.barOpaque, true, '344px 底栏必须不透明');
  assert.equal(salaryLayoutCheck.noOverlap, true, '344px 底栏严禁压盖表单滚区');
  assert.equal(salaryLayoutCheck.btnWrapped, false, '344px 底栏按钮严禁折行');
  report.checks.push({ name: 'panel-344-salary-bar-integrity', pass: true, detail: salaryLayoutCheck });
  await appPage.screenshot({ path: path.join(outDir, '17-panel-344-salary-daily-light.png') });

  // Dark theme
  await appPage.evaluate(() => document.documentElement.setAttribute('data-momoyu-theme', 'dark'));
  await appPage.waitForTimeout(250);
  await appPage.screenshot({ path: path.join(outDir, '18-panel-344-salary-daily-dark.png') });
  await appPage.evaluate(() => document.documentElement.setAttribute('data-momoyu-theme', 'light'));

  // Boss Privacy Mask («小猫遮眼»)
  await appPage.click('#btn-sl-mask-top');
  await appPage.waitForTimeout(250);
  const maskedText = await appPage.textContent('#sl-live-earned');
  assert.equal(maskedText?.trim(), '¥ ***.**', `小猫遮眼未隐藏金额: ${maskedText}`);
  await appPage.screenshot({ path: path.join(outDir, '19-panel-344-salary-privacy-mask.png') });
  await appPage.click('#btn-sl-mask-top'); // unmask
  await appPage.waitForTimeout(200);

  // 52周存钱 tab + live stamp click
  await appPage.click('[data-sl-tab="savings52"]');
  await appPage.waitForTimeout(300);
  await appPage.click('[data-sl-week="13"]');
  await appPage.waitForTimeout(250);
  await appPage.screenshot({ path: path.join(outDir, '20-panel-344-salary-52week.png') });

  // 速算抽屉 tab (Mortgage + Year-End Bonus)
  await appPage.click('[data-sl-tab="calc"]');
  await appPage.waitForTimeout(300);
  await appPage.screenshot({ path: path.join(outDir, '21-panel-344-salary-calc-mortgage.png') });
  await appPage.click('[data-sl-cmode="bonus"]');
  await appPage.waitForTimeout(250);
  await appPage.screenshot({ path: path.join(outDir, '22-panel-344-salary-calc-bonus.png') });

  // Back to toolbox -> Open #4 租房速测彩蛋
  await appPage.click('#btn-sl-back');
  await appPage.waitForTimeout(300);
  await appPage.click('[data-open-plugin-btn="room-layout-sim"]');
  await appPage.waitForTimeout(550);
  const qrCheck = await appPage.evaluate(() => ({
    overflowPx: document.documentElement.scrollWidth - window.innerWidth,
    hasWebLink: Boolean(document.querySelector('#btn-qr-web')),
  }));
  assert.ok(qrCheck.overflowPx <= 1);
  assert.equal(qrCheck.hasWebLink, true);
  await appPage.screenshot({ path: path.join(outDir, '23-panel-344-room-quick.png') });
  await appCtx.close();

  // Desktop 420×440 Main Window: 52周盖章喂猫微气泡（top: 10px 零遮猫脸与键盘）
  const petCtx = await browser.newContext({ viewport: { width: 420, height: 440 }, deviceScaleFactor: 2 });
  const petPage = await petCtx.newPage();
  await petPage.goto(`http://127.0.0.1:${appSrv.port}/index.html`, { waitUntil: 'networkidle' });
  await petPage.waitForTimeout(650);
  const bubbleGeom = await petPage.evaluate(() => {
    const el = document.getElementById('momoyu-return-pill');
    if (!el) return null;
    el.textContent = '52周存钱盖猫爪 +10 经验';
    el.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width) };
  });
  assert.ok(bubbleGeom && bubbleGeom.top >= 8 && bubbleGeom.bottom <= 48, `主窗喂猫微气泡越界: ${JSON.stringify(bubbleGeom)}`);
  await petPage.screenshot({ path: path.join(outDir, '24-desktop-420-savings-feed-bubble.png') });
  report.checks.push({ name: 'desktop-420-savings-feed-bubble', pass: true, detail: bubbleGeom });
  await petCtx.close();

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 2: Landing Web Tools (1440×900 + Real Exports + Offline Self-Proof)
  // ═══════════════════════════════════════════════════════════════════════════
  const webCtx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    acceptDownloads: true,
  });
  const webPage = await webCtx.newPage();
  webPage.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(`[web] ${m.text()}`);
  });
  webPage.on('pageerror', (e) => report.consoleErrors.push(`[web-err] ${e.message}`));

  // 2.1 /tools/ 8-Tool 4×2 Hub Wall (1440×900)
  await webPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/`, { waitUntil: 'networkidle' });
  await webPage.waitForTimeout(600);
  const hub1440 = await webPage.evaluate(() => {
    const navH = Math.round(document.querySelector('.tw-topbar')?.getBoundingClientRect().height || 0);
    const segBtns = Array.from(document.querySelectorAll('.tw-seg-btn'));
    const wrapped = segBtns.some((b) => b.getBoundingClientRect().height > 36);
    return {
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      navH,
      groupCount: segBtns.length,
      toolCardCount: document.querySelectorAll('.tw-hub-tool-card').length,
      wrapped,
    };
  });
  assert.ok(hub1440.overflowPx <= 1);
  assert.equal(hub1440.groupCount, 4);
  assert.equal(hub1440.toolCardCount, 8);
  assert.equal(hub1440.wrapped, false, '1440px 顶栏 4 分组胶囊折行');
  report.checks.push({ name: 'web-1440-tools-hub-4x2', pass: true, detail: hub1440 });
  const catHub = await checkPageApprovedCats(webPage);
  if (catHub.badCats.length) report.brandCatAudit.forbiddenFound.push({ page: '/tools/', bad: catHub.badCats });
  await webPage.screenshot({ path: path.join(outDir, '01-web-1440-tools-hub.png'), fullPage: false });

  // 2.2 /tools/salary/ (1440×900 + Daily & 52w 900×1200 Cards + Apple Vision QR + Nudge Bar)
  await webPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/salary/`, { waitUntil: 'networkidle' });
  await webPage.waitForTimeout(700);
  const catSalary = await checkPageApprovedCats(webPage);
  if (catSalary.badCats.length) report.brandCatAudit.forbiddenFound.push({ page: '/tools/salary/', bad: catSalary.badCats });

  const dailyCard = await measureCanvasStd(webPage, '#tw-sl-canvas');
  assert.equal(dailyCard.w, 900);
  assert.equal(dailyCard.h, 1200);
  assert.ok(dailyCard.std >= 28, `今日摸鱼财报对比度偏低: std=${dailyCard.std}`);
  const dailyCardPng = path.join(outDir, 'card-salary-daily.png');
  saveDataUrl(dailyCard.dataUrl, dailyCardPng);
  const dailyQr = decodeQrWithAppleVision(dailyCardPng);
  assert.ok(dailyQr.some((s) => s.includes('lingjidan.cn/tools/salary')), `今日摸鱼财报 QR 解码失败: ${JSON.stringify(dailyQr)}`);
  report.qrDecodes['card-salary-daily.png'] = dailyQr;
  report.cardStats['card-salary-daily.png'] = { w: dailyCard.w, h: dailyCard.h, std: dailyCard.std };

  // Trigger real PNG export -> verify 64-68px restraint nudge bar
  await captureDownloadedFile(webPage, '#tw-sl-save', path.join(outDir, '_dl_salary_daily.png'));
  await webPage.waitForTimeout(450);
  const nudgeInfo = await webPage.evaluate(() => {
    const el = document.getElementById('tw-desktop-nudge');
    if (!el || el.classList.contains('hidden')) return null;
    const r = el.getBoundingClientRect();
    return { height: Math.round(r.height), width: Math.round(r.width), text: (el.innerText || '').trim().slice(0, 70) };
  });
  assert.ok(nudgeInfo && nudgeInfo.height >= 60 && nudgeInfo.height <= 90, `领猫横条异常: ${JSON.stringify(nudgeInfo)}`);
  report.checks.push({ name: 'web-1440-restraint-nudge-bar', pass: true, detail: nudgeInfo });
  await webPage.screenshot({ path: path.join(outDir, '03-web-1440-salary.png'), fullPage: false });
  await webPage.evaluate(() => document.getElementById('tw-desktop-nudge')?.scrollIntoView({ behavior: 'instant', block: 'end' }));
  await webPage.waitForTimeout(250);
  await webPage.screenshot({ path: path.join(outDir, '15-web-1440-nudge-bar.png'), fullPage: false });
  await webPage.evaluate(() => window.scrollTo(0, 0));

  // Switch to 52周存钱 -> stamp more weeks + export 900×1200 card + QR decode
  await webPage.click('[data-wsl-tab="savings52"]');
  await webPage.waitForTimeout(550);
  await webPage.click('[data-wsl-week="9"]');
  await webPage.click('[data-wsl-week="10"]');
  await webPage.waitForTimeout(450);
  const saveCard = await measureCanvasStd(webPage, '#tw-sl-canvas');
  assert.equal(saveCard.w, 900);
  assert.equal(saveCard.h, 1200);
  assert.ok(saveCard.std >= 28, `52周存钱战报对比度偏低: std=${saveCard.std}`);
  const saveCardPng = path.join(outDir, 'card-salary-52week.png');
  saveDataUrl(saveCard.dataUrl, saveCardPng);
  const saveQr = decodeQrWithAppleVision(saveCardPng);
  assert.ok(saveQr.some((s) => s.includes('lingjidan.cn/tools/salary')), `52周存钱战报 QR 解码失败: ${JSON.stringify(saveQr)}`);
  report.qrDecodes['card-salary-52week.png'] = saveQr;
  report.cardStats['card-salary-52week.png'] = { w: saveCard.w, h: saveCard.h, std: saveCard.std };

  // 2.3 /tools/copybook/ (1440×900 + Export 3 Real A4 PDFs: Tian, Poem+Pinyin, English 4-line!)
  await webPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/copybook/`, { waitUntil: 'networkidle' });
  await webPage.waitForTimeout(650);
  await webPage.screenshot({ path: path.join(outDir, '06-web-1440-copybook.png'), fullPage: false });

  // Export 1: 田字格中文 A4 PDF
  const cbTianPdf = path.join(outDir, 'export-copybook-tian.pdf');
  const dlTian = await captureDownloadedFile(webPage, '#tw-cb-export', cbTianPdf);
  await webPage.waitForTimeout(250);
  renderPdfFirstPagePng(cbTianPdf, path.join(outDir, 'pdf-render-copybook-tian.png'), 180);
  const tianText = execFileSync('/opt/homebrew/bin/pdftotext', [cbTianPdf, '-'], { encoding: 'utf8' });
  assert.equal(/摸摸鱼|lingjidan|Momoyu|水印/i.test(tianText), false, '田字格 PDF 出现水印字样');
  report.pdfAudits['export-copybook-tian.pdf'] = { bytes: dlTian.bytes, pages: countPdfPages(cbTianPdf), zeroWatermark: true };

  // Export 2: 古诗《春晓》带拼音格 A4 PDF
  await webPage.click('[data-wcb-mode="poem"]');
  await webPage.waitForTimeout(400);
  const cbPoemPdf = path.join(outDir, 'export-copybook-poem.pdf');
  const dlPoem = await captureDownloadedFile(webPage, '#tw-cb-export', cbPoemPdf);
  await webPage.waitForTimeout(250);
  renderPdfFirstPagePng(cbPoemPdf, path.join(outDir, 'pdf-render-copybook-poem.png'), 180);
  const poemText = execFileSync('/opt/homebrew/bin/pdftotext', [cbPoemPdf, '-'], { encoding: 'utf8' });
  assert.equal(/摸摸鱼|lingjidan|Momoyu|水印/i.test(poemText), false, '古诗字帖 PDF 出现水印字样');
  report.pdfAudits['export-copybook-poem.pdf'] = { bytes: dlPoem.bytes, pages: countPdfPages(cbPoemPdf), zeroWatermark: true };

  // Export 3: 英文四线三格 A4 PDF (also verify offline mode!)
  await webCtx.setOffline(true);
  await webPage.evaluate(() => window.dispatchEvent(new Event('offline')));
  await webPage.click('[data-wcb-mode="english"]');
  await webPage.waitForTimeout(450);
  const offBadge = await webPage.textContent('#tw-offline-text');
  assert.ok(offBadge?.includes('已断网'), `断网徽章未切换: ${offBadge}`);
  const cbEngPdf = path.join(outDir, 'export-copybook-english.pdf');
  const dlEng = await captureDownloadedFile(webPage, '#tw-cb-export', cbEngPdf);
  await webPage.waitForTimeout(250);
  renderPdfFirstPagePng(cbEngPdf, path.join(outDir, 'pdf-render-copybook-english.png'), 180);
  const engText = execFileSync('/opt/homebrew/bin/pdftotext', [cbEngPdf, '-'], { encoding: 'utf8' });
  assert.equal(/摸摸鱼|lingjidan|Momoyu|水印/i.test(engText), false, '英文字帖 PDF 出现水印字样');
  report.pdfAudits['export-copybook-english.pdf'] = { bytes: dlEng.bytes, pages: countPdfPages(cbEngPdf), zeroWatermark: true, offlineExported: true };
  await webCtx.setOffline(false);

  // 2.4 /tools/resume/ (1440×900 + Export 2 Real ATS-Searchable A4 PDFs: Classic Campus & Cream Experienced)
  await webPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/resume/`, { waitUntil: 'networkidle' });
  await webPage.waitForTimeout(650);
  await webPage.screenshot({ path: path.join(outDir, '09-web-1440-resume.png'), fullPage: false });

  // Export 1: 商务墨黑 · 春招应届示范
  const rsClassicPdf = path.join(outDir, 'export-resume-classic-campus.pdf');
  const dlRs1 = await captureDownloadedFile(webPage, '#tw-rs-export', rsClassicPdf);
  await webPage.waitForTimeout(250);
  assert.equal(countPdfPages(rsClassicPdf), 1, '商务墨黑应届简历必须精确为 1 页');
  renderPdfFirstPagePng(rsClassicPdf, path.join(outDir, 'pdf-render-resume-classic-campus.png'), 180);
  const rs1Text = execFileSync('/opt/homebrew/bin/pdftotext', [rsClassicPdf, '-'], { encoding: 'utf8' });
  assert.ok(rs1Text.includes('林知夏') && rs1Text.includes('教育背景') && rs1Text.includes('Figma'), '商务墨黑简历 ATS 文本提取不完整');
  assert.equal(/摸摸鱼|lingjidan|Momoyu|Lorem|John Doe/i.test(rs1Text), false, '商务墨黑简历 PDF 含违禁词或水印');
  fs.writeFileSync(path.join(outDir, 'ats-pdftotext-classic-campus.txt'), rs1Text);
  report.pdfAudits['export-resume-classic-campus.pdf'] = {
    bytes: dlRs1.bytes,
    pages: 1,
    atsChars: rs1Text.trim().length,
    zeroWatermark: true,
    searchableSample: rs1Text.trim().split('\n').slice(0, 4),
  };

  // Export 2: 极简暖纸 · 社招精简示范
  await webPage.click('#tw-rs-preset-exp');
  await webPage.waitForTimeout(350);
  await webPage.click('[data-wrs-tpl="cream"]');
  await webPage.waitForTimeout(450);
  const rsCreamPdf = path.join(outDir, 'export-resume-cream-experienced.pdf');
  const dlRs2 = await captureDownloadedFile(webPage, '#tw-rs-export', rsCreamPdf);
  await webPage.waitForTimeout(250);
  assert.equal(countPdfPages(rsCreamPdf), 1, '极简暖纸社招简历必须精确为 1 页');
  renderPdfFirstPagePng(rsCreamPdf, path.join(outDir, 'pdf-render-resume-cream-experienced.png'), 180);
  const rs2Text = execFileSync('/opt/homebrew/bin/pdftotext', [rsCreamPdf, '-'], { encoding: 'utf8' });
  assert.ok(rs2Text.includes('陈远舟') && rs2Text.includes('TypeScript'), '极简暖纸简历 ATS 文本提取不完整');
  assert.equal(/摸摸鱼|lingjidan|Momoyu|Lorem|John Doe/i.test(rs2Text), false, '极简暖纸简历 PDF 含违禁词或水印');
  fs.writeFileSync(path.join(outDir, 'ats-pdftotext-cream-experienced.txt'), rs2Text);
  report.pdfAudits['export-resume-cream-experienced.pdf'] = {
    bytes: dlRs2.bytes,
    pages: 1,
    atsChars: rs2Text.trim().length,
    zeroWatermark: true,
    searchableSample: rs2Text.trim().split('\n').slice(0, 4),
  };

  // 2.5 /tools/room/ (1440×900 + Export Normal 14㎡ Green PNG & Warning Door-Blocked Red PNG)
  await webPage.goto(`http://127.0.0.1:${landingSrv.port}/tools/room/`, { waitUntil: 'networkidle' });
  await webPage.waitForTimeout(700);
  const catRoom = await checkPageApprovedCats(webPage);
  if (catRoom.badCats.length) report.brandCatAudit.forbiddenFound.push({ page: '/tools/room/', bad: catRoom.badCats });
  await webPage.screenshot({ path: path.join(outDir, '12-web-1440-room.png'), fullPage: false });

  // Export 1: Normal 14㎡ Green Pass Blueprint
  const roomNormalPng = path.join(outDir, 'export-room-normal-14sqm.png');
  const dlRm1 = await captureDownloadedFile(webPage, '#tw-rm-export', roomNormalPng);
  report.checks.push({ name: 'export-room-normal-14sqm', pass: true, detail: dlRm1 });

  // Switch to 9㎡ compact + add wardrobe right into door/narrow zone + switch cat to 小黑猫 -> Export Warning Blueprint!
  await webPage.click('[data-wrm-preset="compact9"]');
  await webPage.waitForTimeout(350);
  await webPage.click('[data-wrm-breed="black"]');
  await webPage.waitForTimeout(250);
  await webPage.click('[data-wrm-add="wardrobe"]');
  await webPage.waitForTimeout(350);
  // Nudge newly added wardrobe downward into bottom door 90° swing sector so red door collision clearly triggers!
  for (let k = 0; k < 22; k += 1) {
    await webPage.click('[data-wrm-nudge="0,0.05"]');
  }
  for (let k = 0; k < 10; k += 1) {
    await webPage.click('[data-wrm-nudge="-0.05,0"]');
  }
  await webPage.waitForTimeout(450);
  const warnHealthTxt = await webPage.textContent('#tw-rm-health-bar');
  assert.ok(warnHealthTxt?.includes('挡住开门') || warnHealthTxt?.includes('偏窄'), `未触发红标预警: ${warnHealthTxt}`);
  const roomWarnPng = path.join(outDir, 'export-room-warning-blocked.png');
  const dlRm2 = await captureDownloadedFile(webPage, '#tw-rm-export', roomWarnPng);
  report.checks.push({ name: 'export-room-warning-blocked', pass: true, detail: { ...dlRm2, warnHealthTxt: warnHealthTxt?.trim() } });

  // Synthesize 200% sharpness zoomed crops from 180-DPI rendered PDFs (copybook & resume)
  const make200Crop = async (srcPngPath, destPngPath, title, cropRect) => {
    const b64 = fs.readFileSync(srcPngPath).toString('base64');
    const dataUrl = await webPage.evaluate(
      async ({ src, titleText, r }) => {
        const im = await new Promise((res) => {
          const i = new Image();
          i.onload = () => res(i);
          i.src = `data:image/png;base64,${src}`;
        });
        const cw = r.w * 2;
        const ch = r.h * 2 + 54;
        const c = document.createElement('canvas');
        c.width = cw;
        c.height = ch;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#faf6ef';
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#27201b';
        ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
        ctx.fillText(titleText, 20, 34);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(im, r.x, r.y, r.w, r.h, 0, 54, r.w * 2, r.h * 2);
        return c.toDataURL('image/png');
      },
      { src: b64, titleText: title, r: cropRect },
    );
    saveDataUrl(dataUrl, destPngPath);
  };

  await make200Crop(
    path.join(outDir, 'pdf-render-copybook-tian.png'),
    path.join(outDir, 'pdf-crop-200pct-copybook-sharpness.png'),
    '200% 放大锐利度核验（#14 田字格 A4 PDF 实测渲染）',
    { x: 100, y: 150, w: 620, h: 240 },
  );
  await make200Crop(
    path.join(outDir, 'pdf-render-resume-classic-campus.png'),
    path.join(outDir, 'pdf-crop-200pct-resume-sharpness.png'),
    '200% 放大锐利度核验（#15 零水印 A4 简历 PDF 实测渲染）',
    { x: 85, y: 75, w: 680, h: 240 },
  );

  await webCtx.close();

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 3: Mobile 390×844 Dual-State Checks for Hub + All 4 New Workshops
  // ═══════════════════════════════════════════════════════════════════════════
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mobPage = await mobCtx.newPage();
  mobPage.on('console', (m) => {
    if (m.type() === 'error') report.consoleErrors.push(`[mob] ${m.text()}`);
  });

  async function auditMobilePage(urlPath, label) {
    await mobPage.goto(`http://127.0.0.1:${landingSrv.port}${urlPath}`, { waitUntil: 'networkidle' });
    await mobPage.waitForTimeout(550);
    const res = await mobPage.evaluate(() => {
      const txt = document.body.innerText || '';
      const segBtns = Array.from(document.querySelectorAll('.tw-seg-btn'));
      const subBtns = Array.from(document.querySelectorAll('.tw-subtool-btn'));
      return {
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        segWrapped: segBtns.some((b) => b.getBoundingClientRect().height > 36),
        subWrapped: subBtns.some((b) => b.getBoundingClientRect().height > 34),
        hasDesktopShortcut: /Ctrl\+V|Ctrl\+C|Cmd\+P|Cmd\+C|右键保存/i.test(txt),
        hasGeekWord: /\b(Canvas|PDF\.js|jsPDF|Base64|SVG|DOM|DPI|localStorage|JSON|Lorem|John Doe|Demo|Sample)\b/i.test(txt),
      };
    });
    assert.ok(res.overflowPx <= 1, `390px ${label} 溢出: ${res.overflowPx}px`);
    assert.equal(res.segWrapped, false, `390px ${label} 4 等分分组折行`);
    assert.equal(res.subWrapped, false, `390px ${label} 2 等分工具条折行`);
    assert.equal(res.hasDesktopShortcut, false, `390px ${label} 露出桌面快捷键残词`);
    assert.equal(res.hasGeekWord, false, `390px ${label} 露出极客/测试违禁词`);
    const cats = await checkPageApprovedCats(mobPage);
    if (cats.badCats.length) report.brandCatAudit.forbiddenFound.push({ page: `390 ${urlPath}`, bad: cats.badCats });
    report.checks.push({ name: `mob-390-${label}`, pass: true, detail: res });
  }

  await auditMobilePage('/tools/', 'hub');
  await mobPage.screenshot({ path: path.join(outDir, '02-web-390-tools-hub.png') });

  await auditMobilePage('/tools/salary/', 'salary');
  await mobPage.screenshot({ path: path.join(outDir, '04-web-390-salary-preview.png') });
  await mobPage.click('[data-wsl-mtab="edit"]');
  await mobPage.waitForTimeout(300);
  await mobPage.screenshot({ path: path.join(outDir, '05-web-390-salary-edit.png') });

  await auditMobilePage('/tools/copybook/', 'copybook');
  await mobPage.screenshot({ path: path.join(outDir, '07-web-390-copybook-preview.png') });
  await mobPage.click('[data-wcb-mtab="edit"]');
  await mobPage.waitForTimeout(300);
  await mobPage.screenshot({ path: path.join(outDir, '08-web-390-copybook-edit.png') });

  await auditMobilePage('/tools/resume/', 'resume');
  await mobPage.screenshot({ path: path.join(outDir, '10-web-390-resume-preview.png') });
  await mobPage.click('[data-wrs-mtab="edit"]');
  await mobPage.waitForTimeout(300);
  await mobPage.screenshot({ path: path.join(outDir, '11-web-390-resume-edit.png') });

  await auditMobilePage('/tools/room/', 'room');
  await mobPage.screenshot({ path: path.join(outDir, '13-web-390-room-preview.png') });
  await mobPage.click('[data-wrm-mtab="edit"]');
  await mobPage.waitForTimeout(300);
  await mobPage.screenshot({ path: path.join(outDir, '14-web-390-room-edit.png') });

  // ═══════════════════════════════════════════════════════════════════════════
  // PART 4: Synthesize 270×360 Dual-Column Readability Contact Sheet
  // ═══════════════════════════════════════════════════════════════════════════
  const thumbItems = [
    { file: 'card-salary-daily.png', caption: '#6 今日摸鱼脱敏财报' },
    { file: 'card-salary-52week.png', caption: '#6 52周存钱猫爪战报' },
    { file: 'pdf-render-copybook-tian.png', caption: '#14 田字格 A4 零水印' },
    { file: 'pdf-render-copybook-poem.png', caption: '#14 古诗带拼音 A4' },
    { file: 'pdf-render-resume-classic-campus.png', caption: '#15 商务墨黑简历 A4' },
    { file: 'pdf-render-resume-cream-experienced.png', caption: '#15 极简暖纸简历 A4' },
  ].map((t) => ({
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
    const c = document.createElement('canvas');
    c.width = pad + cols * (cw + pad);
    c.height = 72 + rows * (ch + capH + pad);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f5f2ed';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#27201b';
    ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('第 2 波 270×360 双列缩略图 0.3 秒可读性盲测板（财报 / 字帖 / 简历）', pad, 44);

    for (let i = 0; i < items.length; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = pad + col * (cw + pad);
      const y = 66 + row * (ch + capH + pad);
      const im = await new Promise((res) => {
        const img = new Image();
        img.onload = () => res(img);
        img.src = items[i].dataUrl;
      });
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.08)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillRect(x, y, cw, ch + capH);
      ctx.restore();
      const ratio = Math.min(cw / im.width, ch / im.height);
      const dw = im.width * ratio;
      const dh = im.height * ratio;
      ctx.drawImage(im, x + (cw - dw) / 2, y + (ch - dh) / 2, dw, dh);
      ctx.fillStyle = '#27201b';
      ctx.font = '700 13.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(items[i].caption, x + 10, y + ch + 24);
    }
    return c.toDataURL('image/png');
  }, thumbItems);
  saveDataUrl(sheetDataUrl, path.join(outDir, 'xhs-270x360-thumbnails-sheet.png'));
  await mobCtx.close();

  // Remove temp helper artifacts inside outDir
  fs.rmSync(path.join(outDir, '_decode_qr.swift'), { force: true });
  fs.rmSync(path.join(outDir, '_dl_salary_daily.png'), { force: true });

  // Final assertions
  assert.equal(report.brandCatAudit.forbiddenFound.length, 0, `品牌猫种违规: ${JSON.stringify(report.brandCatAudit.forbiddenFound)}`);
  assert.equal(report.consoleErrors.length, 0, `控制台报错: ${JSON.stringify(report.consoleErrors)}`);
  fs.writeFileSync(path.join(outDir, 'e2e-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('[PASS] 第 2 波全部真浏览器 E2E、PDF 渲染/ATS 提取、Apple Vision QR、品牌猫种审计与 270×360 盲测板全部通过！');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  landingSrv.server.close();
  appSrv.server.close();
}
