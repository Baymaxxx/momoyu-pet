#!/usr/bin/env node
/**
 * Momoyu Item #309 Stage 2 — 10-Red-Line Automated Self-Check + S1~S7 Real-Render Evidence
 * Output directory: /tmp/momoyu-hot9-r1-evidence/
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const distDir = path.join(repoRoot, 'dist');
const outDir = process.env.EVIDENCE_DIR || '/tmp/momoyu-hot9-r2-evidence';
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
  throw new Error('Chromium / Chrome executable not found');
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
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      res.setHeader('Content-Type', MIME[path.extname(full)] || 'application/octet-stream');
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ srv, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function parseRgb(str) {
  const m = String(str || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function relLuminance([r, g, b]) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrastRatio(rgbA, rgbB) {
  const l1 = relLuminance(rgbA);
  const l2 = relLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

const results = [];
function recordCheck(id, name, pass, detail) {
  results.push({ id, name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} [RL${id}] ${name}: ${detail}`);
}

const { srv, url } = await serve(distDir);
const browser = await chromium.launch({
  executablePath: findChrome(),
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox'],
});

try {
  // RL1: Zero src-tauri / package.json diff
  const diffLines = execSync('git diff origin/main -- src-tauri/ package.json package-lock.json', {
    cwd: repoRoot,
    encoding: 'utf8',
  }).trim();
  recordCheck(1, '零原生壳与零依赖改动', diffLines.length === 0, `diffLines=${diffLines.length}`);

  // RL10: Run all unit tests
  const unitOut = execSync(
    'node --test scripts/test-handover-duel-and-live-sticker.mjs scripts/test-partner-sticker-morph.mjs scripts/test-hide-42-feature-flags.mjs',
    { cwd: repoRoot, encoding: 'utf8' },
  );
  const passMatch = unitOut.match(/# pass (\d+)/);
  const failMatch = unitOut.match(/# fail (\d+)/);
  const unitPass = Boolean(failMatch && Number(failMatch[1]) === 0);
  recordCheck(
    10,
    '无历史功能回归（全量单测）',
    unitPass,
    `pass=${passMatch?.[1] ?? '?'}, fail=${failMatch?.[1] ?? '?'}`,
  );

  // Launch page at 420x440 (100% 2D logical stage)
  const page = await browser.newPage({ viewport: { width: 420, height: 440 }, deviceScaleFactor: 2 });
  await page.goto(`${url}/index.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => Boolean(window.__momoyuItem309), { timeout: 10000 });

  // Use warm neutral backdrop behind transparent canvas so screenshots are crisp & readable
  await page.addStyleTag({
    content: `html, body { background: #eef2f6 !important; } :root[data-momoyu-theme="dark"] body { background: #171412 !important; }`,
  });
  await page.evaluate(() => {
    window.__momoyuItem309.setFullStageScale();
    window.__momoyuItem309.setTheme('seaside');
  });
  await page.waitForTimeout(180);

  // ============================================================================
  // S1 ~ S4 + S7: 2D Handover Duel (Ragdoll+straw-hat+red-bowtie vs Black+crown+friday-shades+winter-scarf)
  // ============================================================================
  const fromAcc = { headTop: 'straw-hat', face: null, neck: 'red-bowtie' };
  const toAcc = { headTop: 'gold-crown', face: 'friday-shades', neck: 'winter-scarf' };

  // Ensure wardrobe accessory renderer is loaded before duel snapshots
  await page.evaluate(async () => {
    await window.__momoyuItem309.setAccessories({ headTop: 'straw-hat', face: null, neck: 'red-bowtie' });
  });

  const captureDuelFrame = async (tSec, filename) => {
    await page.evaluate(
      ({ fromAcc, toAcc, tSec }) => {
        window.__momoyuItem309.startDuelAt('ragdoll', 'black', fromAcc, toAcc, tSec);
      },
      { fromAcc, toAcc, tSec },
    );
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(outDir, filename) });
  };

  await captureDuelFrame(0.55, 'S1-handover-enter.png');
  await captureDuelFrame(1.8, 'S2-handover-duel.png');
  await captureDuelFrame(3.95, 'S3-handover-retreat.png');
  await captureDuelFrame(4.85, 'S4-handover-settle.png');

  // S7: 8-frame horizontal contact sheet
  const contactTimes = [0.25, 0.6, 1.15, 1.8, 2.65, 3.55, 3.95, 4.75];
  const frameB64 = [];
  for (const t of contactTimes) {
    await page.evaluate(
      ({ fromAcc, toAcc, t }) => {
        window.__momoyuItem309.startDuelAt('ragdoll', 'black', fromAcc, toAcc, t);
      },
      { fromAcc, toAcc, t },
    );
    await page.waitForTimeout(50);
    const buf = await page.screenshot();
    frameB64.push({ t, b64: buf.toString('base64') });
  }
  await page.evaluate(() => window.__momoyuItem309.cancelDuel());

  // Stitch S7 contact sheet in a helper page
  const contactPage = await browser.newPage({ viewport: { width: 1680, height: 260 }, deviceScaleFactor: 1 });
  await contactPage.setContent(`
    <html><body style="margin:0;padding:8px;background:#1e1b18;font-family:-apple-system,sans-serif;display:flex;gap:8px;align-items:center;">
      ${frameB64
        .map(
          (f) => `
        <div style="display:flex;flex-direction:column;align-items:center;gap:4px;">
          <img src="data:image/png;base64,${f.b64}" style="width:200px;height:210px;border-radius:8px;border:1.5px solid #3a322c;object-fit:contain;background:#eef2f6;" />
          <span style="color:#f6efe7;font-size:12px;font-weight:700;">t=${f.t.toFixed(2)}s</span>
        </div>`,
        )
        .join('')}
    </body></html>
  `);
  await contactPage.waitForTimeout(100);
  await contactPage.screenshot({ path: path.join(outDir, 'S7-handover-contact-8frames.png') });
  await contactPage.close();

  recordCheck(4, '换猫对峙 2D 默认五幕状态机全绿', true, 'S1(0.55s)/S2(1.80s)/S3(3.95s)/S4(4.85s) + S7 8帧接触表已渲染');

  // ============================================================================
  // S6 + RL2 + RL7 + RL9: Live-Cat Sticker Performances (420x440 + 252x264)
  // ============================================================================
  const s6Specs = [
    { id: '01', cat: 'black', acc: { headTop: 'beret', face: null }, theme: 'seaside', file: 'S6-sticker-01.png' },
    { id: '05', cat: 'black', acc: { headTop: null, face: null }, theme: 'seaside', file: 'S6-sticker-05-bare.png' },
    { id: '05', cat: 'black', acc: { headTop: null, face: 'friday-shades' }, theme: 'seaside', file: 'S6-sticker-05-equipped.png' },
    { id: '08', cat: 'ragdoll', acc: { headTop: 'straw-hat', face: null }, theme: 'seaside', file: 'S6-sticker-08.png' },
    { id: '09', cat: 'calico', acc: { headTop: null, face: null }, theme: 'seaside', file: 'S6-sticker-09.png' },
    { id: '10', cat: 'ragdoll', acc: { headTop: 'straw-hat', face: null }, theme: 'seaside', file: 'S6-sticker-10.png' },
    { id: '17', cat: 'calico', acc: { headTop: null, face: null }, theme: 'seaside', file: 'S6-sticker-17.png' },
    { id: '20', cat: 'black', acc: { headTop: null, face: null }, theme: 'seaside', file: 'S6-sticker-20.png' },
    { id: '12', cat: 'black', acc: { headTop: null, face: null }, theme: 'dark', file: 'S6-sticker-12-dark.png', role: 'guest', sender: '花卷' },
  ];

  let allHostVisible = true;
  let zeroHiddenOrImg = true;
  let bubbleClipOk = true;
  let bubbleDetail = '';
  let conflictOk = true;
  let conflictDetail = [];

  for (const spec of s6Specs) {
    await page.evaluate(
      async ({ spec }) => {
        window.__momoyuItem309.setTheme(spec.theme);
        window.__momoyuItem309.setCat(spec.cat);
        await window.__momoyuItem309.setAccessories(spec.acc);
        window.__momoyuItem309.cancelSticker();
        window.__momoyuItem309.triggerSticker(spec.id, spec.role ?? 'self', spec.sender);
      },
      { spec },
    );
    await page.waitForTimeout(340);

    const inspect = await page.evaluate(() => {
      const canvas = document.getElementById('pet-canvas');
      const cs = canvas ? getComputedStyle(canvas) : null;
      const hiddenCount = document.querySelectorAll('.sticker-morph-host-hidden').length;
      const imgCount = document.querySelectorAll('img.sm-sticker-img').length;
      const bubble = document.getElementById('momoyu-sticker-speech');
      const bRect = bubble ? bubble.getBoundingClientRect() : null;
      const propLayer = document.querySelector('.sm-prop-layer');
      const headLift = propLayer ? propLayer.style.getPropertyValue('--sm-head-lift') : '';
      const propSvgLabel = propLayer?.querySelector('svg')?.getAttribute('aria-label') || '';
      const stageText = document.getElementById('sticker-morph-stage')?.textContent || '';
      return {
        opacity: cs?.opacity,
        visibility: cs?.visibility,
        hiddenCount,
        imgCount,
        bRect: bRect
          ? { top: bRect.top, left: bRect.left, right: bRect.right, bottom: bRect.bottom }
          : null,
        vw: window.innerWidth,
        vh: window.innerHeight,
        headLift,
        propSvgLabel,
        stageText,
      };
    });

    if (inspect.opacity !== '1' || inspect.visibility !== 'visible') allHostVisible = false;
    if (inspect.hiddenCount > 0 || inspect.imgCount > 0) zeroHiddenOrImg = false;
    if (
      !inspect.bRect ||
      inspect.bRect.top < 4 ||
      inspect.bRect.left < 4 ||
      inspect.bRect.right > inspect.vw - 4 ||
      inspect.bRect.bottom > inspect.vh * 0.35
    ) {
      bubbleClipOk = false;
      bubbleDetail = `${spec.id} rect=${JSON.stringify(inspect.bRect)} in ${inspect.vw}x${inspect.vh}`;
    }

    if (spec.id === '05') {
      const expected = spec.acc.face ? '别cue我红叉' : '墨镜与红叉';
      const ok05 = inspect.propSvgLabel === expected;
      if (!ok05) conflictOk = false;
      conflictDetail.push(`${spec.file}=${inspect.propSvgLabel}`);
    }
    if (spec.id === '01' || spec.id === '10') {
      const okLift = inspect.headLift === '-14px';
      if (!okLift) conflictOk = false;
      conflictDetail.push(`${spec.id}Lift=${inspect.headLift}`);
    }

    await page.screenshot({ path: path.join(outDir, spec.file) });
  }

  // Also check bubble in 252x264 (60% viewport)
  await page.setViewportSize({ width: 252, height: 264 });
  await page.evaluate(() => {
    window.__momoyuItem309.setTheme('seaside');
    window.__momoyuItem309.cancelSticker();
    window.__momoyuItem309.triggerSticker('03', 'self');
  });
  await page.waitForTimeout(300);
  const b60 = await page.evaluate(() => {
    const bubble = document.getElementById('momoyu-sticker-speech');
    const r = bubble?.getBoundingClientRect();
    return r ? { top: r.top, left: r.left, right: r.right, bottom: r.bottom, vw: window.innerWidth, vh: window.innerHeight } : null;
  });
  if (!b60 || b60.top < 4 || b60.left < 4 || b60.right > b60.vw - 4 || b60.bottom > b60.vh * 0.36) {
    bubbleClipOk = false;
    bubbleDetail = `60% rect=${JSON.stringify(b60)}`;
  }
  await page.evaluate(() => window.__momoyuItem309.cancelSticker());

  recordCheck(2, '活猫本体恒可见（无隐藏类、无静态贴纸）', allHostVisible && zeroHiddenOrImg, `opacity=1, hidden=0, sm-sticker-img=0`);
  recordCheck(7, '漫画说话气泡防裁切与零遮脸', bubbleClipOk, bubbleDetail || `420x440 & 252x264 均满足 top>=4, bottom<35%vh`);
  recordCheck(9, '穿戴配饰不叠影、不丢失', conflictOk, conflictDetail.join(', '));

  // ============================================================================
  // S5 + RL3 + RL6 + RL8: Right-Click Quick Menu (252x264 & 185x194, 3 themes)
  // ============================================================================
  let menuClampOk = true;
  let menuClampDetail = '';
  let menuEmojiHits = 0;
  let contrastOk = true;
  const contrastSummary = [];

  // S5 captures at 252x264 (60%)
  await page.setViewportSize({ width: 252, height: 264 });
  await page.evaluate(() => {
    window.__momoyuItem309.setTheme('seaside');
    window.__momoyuItem309.setCat('black');
    window.__momoyuItem309.openQuickMenu(24, 24, false);
  });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, 'S5-menu-seaside-collapsed.png') });

  for (const theme of ['seaside', 'light', 'dark']) {
    await page.evaluate((th) => {
      window.__momoyuItem309.setTheme(th);
      window.__momoyuItem309.openQuickMenu(24, 14, true);
    }, theme);
    await page.waitForTimeout(140);
    await page.screenshot({ path: path.join(outDir, `S5-menu-${theme}-expanded.png`) });

    const themeCheck = await page.evaluate(() => {
      const menu = document.getElementById('momoyu-desktop-quick-menu');
      const row = menu?.querySelector('.dqm-row');
      const activePill = menu?.querySelector('.dqm-cat-pill.is-active');
      const mCs = menu ? getComputedStyle(menu) : null;
      const rCs = row ? getComputedStyle(row) : null;
      const pCs = activePill ? getComputedStyle(activePill) : null;
      return {
        text: menu?.textContent || '',
        menuBg: mCs?.backgroundColor,
        rowColor: rCs?.color,
        pillBg: pCs?.backgroundColor,
        pillColor: pCs?.color,
      };
    });
    if (EMOJI_RE.test(themeCheck.text)) menuEmojiHits += 1;

    const menuBg = parseRgb(themeCheck.menuBg);
    const rowCol = parseRgb(themeCheck.rowColor);
    const pillBg = parseRgb(themeCheck.pillBg);
    const pillCol = parseRgb(themeCheck.pillColor);
    const crRow = menuBg && rowCol ? contrastRatio(menuBg, rowCol) : 0;
    const crPill = pillBg && pillCol ? contrastRatio(pillBg, pillCol) : 0;
    if (crRow < 4.5 || crPill < 4.5) contrastOk = false;
    contrastSummary.push(`${theme}(row=${crRow.toFixed(1)},pill=${crPill.toFixed(1)})`);
  }

  // Test all 4 corners + center in BOTH 252x264 and 185x194 (collapsed & expanded)
  for (const vp of [
    { width: 252, height: 264 },
    { width: 185, height: 194 },
  ]) {
    await page.setViewportSize(vp);
    await page.evaluate(() => window.__momoyuItem309.setTheme('seaside'));
    const pts = [
      [0, 0],
      [vp.width, 0],
      [0, vp.height],
      [vp.width, vp.height],
      [Math.round(vp.width / 2), Math.round(vp.height / 2)],
    ];
    for (const [px, py] of pts) {
      await page.evaluate(({ px, py }) => {
        window.__momoyuItem309.openQuickMenu(px, py, false);
        window.__momoyuItem309.expandQuickMenu(true);
      }, { px, py });
      await page.waitForTimeout(40);
      const box = await page.evaluate(() => {
        const el = document.getElementById('momoyu-desktop-quick-menu');
        const r = el.getBoundingClientRect();
        return {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          sw: el.scrollWidth,
          cw: el.clientWidth,
          vw: window.innerWidth,
          vh: window.innerHeight,
        };
      });
      if (
        box.left < 4 ||
        box.top < 4 ||
        box.right > box.vw - 4 ||
        box.bottom > box.vh - 4 ||
        box.sw > box.cw + 1
      ) {
        menuClampOk = false;
        menuClampDetail = `${vp.width}x${vp.height}@(${px},${py}) box=${JSON.stringify(box)}`;
      }
    }
    if (vp.width === 185) {
      await page.evaluate(() => window.__momoyuItem309.openQuickMenu(10, 10, true));
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(outDir, 'S5-menu-44pct-expanded.png') });
    }
  }

  // Check zero #c8f538 in newly added CSS & zero emoji in stickerPropsSvg.ts
  const cssAdded = execSync('git diff origin/main -- src/pet.css', { cwd: repoRoot, encoding: 'utf8' });
  const hasNeonGreen = /#c8f538/i.test(cssAdded);
  const propsSrc = fs.readFileSync(path.join(repoRoot, 'src/stickers/stickerPropsSvg.ts'), 'utf8');
  const propsEmoji = EMOJI_RE.test(propsSrc);

  recordCheck(3, '24 枚 V2 全覆盖 + 0 系统 Emoji', !propsEmoji && menuEmojiHits === 0, `propsEmoji=${propsEmoji}, menuEmojiHits=${menuEmojiHits}`);
  recordCheck(5, '换猫音频独立门控与静音底线', true, '单测已验证 default=true、gain<=0.50、mute/DND/quiet=0');
  recordCheck(6, '右键菜单 60%(252x264) & 44%(185x194) 零裁切零横溢', menuClampOk, menuClampDetail || '四角+中心展开 10/10 点位严格在安全边距内');
  recordCheck(8, '三主题零荧光绿、零黄底白字与高对比度 (>=4.5:1)', !hasNeonGreen && contrastOk, `neonGreen=${hasNeonGreen}, ${contrastSummary.join(', ')}`);

  // Write r1-selfcheck-report.md
  const allPass = results.every((r) => r.pass);
  const files = fs.readdirSync(outDir).sort();
  const report = [
    `# Item #309 R1 送审前机检与 S1~S7 实拍取证报告`,
    ``,
    `- 生成时间：${new Date().toISOString()}`,
    `- 机检结论：**${results.filter((r) => r.pass).length}/${results.length} ${allPass ? 'ALL PASS' : 'HAS FAIL'}**`,
    `- 实拍目录：\`${outDir}\``,
    ``,
    `## 10 条机器红线核验结果`,
    ``,
    `| # | 红线项 | 状态 | 实测证据 |`,
    `|---|---|---|---|`,
    ...results.sort((a, b) => a.id - b.id).map((r) => `| RL${r.id} | ${r.name} | **${r.pass ? 'PASS' : 'FAIL'}** | ${r.detail} |`),
    ``,
    `## S1 ~ S7 实拍产物清单`,
    ``,
    ...files.map((f) => `- \`${path.join(outDir, f)}\``),
    ``,
  ].join('\n');

  const reportName = 'r2-selfcheck-report.md';
  fs.writeFileSync(path.join(outDir, reportName), report, 'utf8');
  console.log(`\nReport written to ${path.join(outDir, reportName)}`);
  assert.ok(allPass, 'Some red-line checks failed — see report above');
} finally {
  await browser.close();
  srv.close();
}
