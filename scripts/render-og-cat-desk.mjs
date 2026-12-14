#!/usr/bin/env node
/**
 * 生成 1200x630 微信/企微纯爱猫转发封面图 momoyu-web/static/og-cat-desk.png
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const PLAYWRIGHT_MODULE =
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/zhongshuai/Documents/ChatGPT/zimt/personal-qa/node_modules/playwright-core/index.mjs';
const CHROME_BIN =
  process.env.CHROME_BIN ||
  '/Users/zhongshuai/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';

function dataUri(relPath, mime = 'image/webp') {
  const buf = fs.readFileSync(path.join(repoRoot, relPath));
  return `data:${mime};base64,${buf.toString('base64')}`;
}

const ragdollUri = dataUri('src/assets/atelier/cats/ragdoll.webp');
const calicoUri = dataUri('src/assets/atelier/cats/calico.webp');
const blackUri = dataUri('src/assets/atelier/cats/black.webp');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
    background: #a9e3ff;
  }
  .frame {
    position: relative;
    width: 1200px;
    height: 630px;
    overflow: hidden;
  }
  #bg {
    position: absolute;
    inset: 0;
    width: 1200px;
    height: 630px;
    image-rendering: pixelated;
  }
  .stripe-top, .stripe-bottom {
    position: absolute;
    left: 0; right: 0;
    height: 14px;
    background: repeating-linear-gradient(90deg, #fa6c42 0 40px, #fff9e9 40px 80px);
    z-index: 5;
  }
  .stripe-top { top: 0; border-bottom: 3px solid #222638; }
  .stripe-bottom { bottom: 0; border-top: 3px solid #222638; }

  .copy {
    position: absolute;
    left: 60px;
    top: 66px;
    width: 600px;
    z-index: 4;
  }
  .eyebrow {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 9px 18px;
    background: #fff9e9;
    border: 3px solid #222638;
    box-shadow: 0 5px 0 #222638;
    border-radius: 10px;
    font-size: 21px;
    font-weight: 800;
    color: #222638;
    letter-spacing: 0.4px;
  }
  .eyebrow .dot {
    width: 12px; height: 12px;
    border-radius: 50%;
    background: #e46835;
    display: inline-block;
  }
  h1 {
    margin-top: 26px;
    font-size: 62px;
    line-height: 1.18;
    font-weight: 900;
    color: #1f2437;
    letter-spacing: -0.5px;
    text-shadow: 0 4px 0 rgba(255, 250, 236, 0.85);
  }
  h1 .hl {
    display: inline-block;
    padding: 0 12px 2px;
    background: #ffcf46;
    border: 3px solid #222638;
    border-radius: 10px;
    box-shadow: 0 5px 0 #222638;
    margin-top: 8px;
  }
  .sub {
    margin-top: 24px;
    font-size: 26px;
    line-height: 1.5;
    font-weight: 700;
    color: #25344d;
    background: rgba(255, 249, 233, 0.86);
    border: 2.5px solid #222638;
    border-radius: 12px;
    padding: 14px 20px;
    display: inline-block;
    box-shadow: 0 4px 0 rgba(34, 38, 56, 0.25);
  }
  .badges {
    margin-top: 26px;
    display: flex;
    gap: 14px;
    align-items: center;
  }
  .pill {
    background: #222638;
    color: #fff9e9;
    font-size: 20px;
    font-weight: 800;
    padding: 10px 20px;
    border-radius: 999px;
    letter-spacing: 0.3px;
  }
  .pill.orange {
    background: #e46835;
    color: #fff;
    border: 3px solid #222638;
    box-shadow: 0 4px 0 #222638;
  }

  .cats-stage {
    position: absolute;
    right: 30px;
    bottom: 24px;
    width: 560px;
    height: 520px;
    z-index: 3;
  }
  .cat {
    position: absolute;
    filter: drop-shadow(0 12px 10px rgba(34, 38, 56, 0.24));
    user-select: none;
  }
  .cat-calico {
    width: 232px;
    left: 2px;
    bottom: 132px;
    transform: rotate(-5deg);
    z-index: 1;
  }
  .cat-black {
    width: 222px;
    right: -4px;
    bottom: 136px;
    transform: rotate(5deg);
    z-index: 1;
  }
  .cat-ragdoll {
    width: 332px;
    left: 114px;
    bottom: 92px;
    z-index: 2;
  }

  .pixel-kbd {
    position: absolute;
    left: 62px;
    bottom: 34px;
    width: 444px;
    height: 82px;
    background: #fff9e9;
    border: 4px solid #222638;
    border-radius: 12px;
    box-shadow: 0 10px 0 #222638;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    z-index: 3;
  }
  .kbd-row {
    display: flex;
    gap: 6px;
    flex: 1;
  }
  .keycap {
    flex: 1;
    background: #f2e8d5;
    border: 2px solid #222638;
    border-radius: 4px;
    box-shadow: inset 0 -3px 0 #d5c5a8;
  }
  .keycap.esc { background: #ffcf46; box-shadow: inset 0 -3px 0 #d9a420; }
  .keycap.enter { flex: 2.1; background: #e46835; box-shadow: inset 0 -3px 0 #b84418; }
  .keycap.space { flex: 4.8; background: #fffdf7; }

  .heart {
    position: absolute;
    z-index: 4;
    width: 34px;
    height: 34px;
  }
  .heart-1 { left: 106px; top: 84px; transform: rotate(-12deg); }
  .heart-2 { right: 86px; top: 62px; transform: rotate(14deg) scale(1.15); }
  .heart-3 { left: 266px; top: 34px; transform: rotate(6deg) scale(0.9); }
</style>
</head>
<body>
<div class="frame">
  <canvas id="bg" width="300" height="158"></canvas>
  <div class="stripe-top"></div>
  <div class="stripe-bottom"></div>

  <div class="copy">
    <div class="eyebrow"><span class="dot"></span>摸摸鱼 Momoyu · 免费桌面小猫</div>
    <h1>在公司不能养真猫？<br/><span class="hl">把小猫养在电脑桌角</span></h1>
    <div class="sub">陪你敲键盘 · 摸头呼噜 · 工位搭子双猫串门</div>
    <div class="badges">
      <span class="pill orange">免费开源 · Mac / Windows</span>
      <span class="pill">momoyu.dianmm.site</span>
    </div>
  </div>

  <div class="cats-stage">
    <svg class="heart heart-1" viewBox="0 0 24 24"><path fill="#fa6c42" stroke="#222638" stroke-width="2" d="M12 21s-7-4.5-9.2-8.7C1 9 2.8 5 6.4 5c2.2 0 3.7 1.2 4.6 2.6C11.9 6.2 13.4 5 15.6 5 19.2 5 21 9 19.2 12.3 17 16.5 12 21 12 21z"/></svg>
    <svg class="heart heart-2" viewBox="0 0 24 24"><path fill="#ffcf46" stroke="#222638" stroke-width="2" d="M12 21s-7-4.5-9.2-8.7C1 9 2.8 5 6.4 5c2.2 0 3.7 1.2 4.6 2.6C11.9 6.2 13.4 5 15.6 5 19.2 5 21 9 19.2 12.3 17 16.5 12 21 12 21z"/></svg>
    <svg class="heart heart-3" viewBox="0 0 24 24"><path fill="#ff8e72" stroke="#222638" stroke-width="2" d="M12 21s-7-4.5-9.2-8.7C1 9 2.8 5 6.4 5c2.2 0 3.7 1.2 4.6 2.6C11.9 6.2 13.4 5 15.6 5 19.2 5 21 9 19.2 12.3 17 16.5 12 21 12 21z"/></svg>

    <img class="cat cat-calico" src="${calicoUri}" alt="三花猫" />
    <img class="cat cat-black" src="${blackUri}" alt="小黑猫" />
    <img class="cat cat-ragdoll" src="${ragdollUri}" alt="布偶猫" />

    <div class="pixel-kbd">
      <div class="kbd-row">
        <div class="keycap esc"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div>
      </div>
      <div class="kbd-row">
        <div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap"></div><div class="keycap enter"></div>
      </div>
      <div class="kbd-row">
        <div class="keycap"></div><div class="keycap"></div><div class="keycap space"></div><div class="keycap"></div><div class="keycap"></div>
      </div>
    </div>
  </div>
</div>

<script>
  // 复刻晴空海边像素场景
  const canvas = document.getElementById('bg');
  const c = canvas.getContext('2d');
  const w = 300, h = 158, horizon = 86, desk = 122;
  let seed = 144;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rect = (x, y, dx, dy, color) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.ceil(dx), Math.ceil(dy));
  };
  function gradient(y, end, colors) {
    const g = c.createLinearGradient(0, y, 0, end);
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
    c.fillStyle = g;
    c.fillRect(0, y, w, end - y);
  }
  function disc(x, y, r, color) {
    for (let j = -r + 1; j < r; j++) {
      const row = Math.round(Math.sqrt(r * r - j * j));
      rect(x - row, y + j, row * 2, 1, color);
    }
  }
  function cloud(x, y, s) {
    for (const [dx, dy, len, r] of [
      [-28, 0, 61, 2], [-22, -2, 41, 4], [-17, -4, 26, 6],
      [-13, -6, 18, 7], [-10, -9, 11, 6], [4, -3, 12, 4], [19, -1, 7, 3]
    ]) rect(x + dx * s, y + dy * s, len * s, r * s, '#fffdf1');
    for (const [dx, dy, len] of [[-24, 2, 50], [-20, 3, 33], [-12, 1, 26]])
      rect(x + dx * s, y + dy * s, len * s, s, '#d9f3ff');
  }
  gradient(0, horizon, ['#92d7fa', '#b4eaff', '#ebfcf6', '#fff3cf']);
  for (const [r, col] of [[22, '#fffdd955'], [17, '#fffbd888'], [13, '#fffdf1'], [12, '#ffdf78']])
    disc(w * 0.84, 34, r, col);
  cloud(96, 22, 0.88);
  cloud(172, 22, 0.72);
  cloud(278, 30, 1.1);
  cloud(120, 56, 0.65);

  // 海面
  gradient(horizon, desk, ['#42b2e6', '#5cc5f0', '#87dcf7']);
  for (let y = horizon + 2; y < desk - 2; y += 3) {
    const count = 4 + Math.floor(random() * 6);
    for (let i = 0; i < count; i++) {
      rect(random() * w, y, 4 + random() * 14, 1, y % 2 ? '#c7f4ff' : '#ffffff88');
    }
  }
  // 暖木桌面
  rect(0, desk, w, 2, '#69442a');
  gradient(desk + 2, h, ['#f5d7a8', '#ecc187', '#dfa86a']);
  for (let y = desk + 6; y < h; y += 7) {
    rect(0, y, w, 1, '#c8905444');
  }
</script>
</body>
</html>`;

async function main() {
  const { chromium } = await import(PLAYWRIGHT_MODULE);
  const browser = await chromium.launch({
    executablePath: CHROME_BIN,
    args: ['--no-proxy-server'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    });
    const outPath = path.join(repoRoot, 'momoyu-web', 'static', 'og-cat-desk.png');
    await page.screenshot({ path: outPath, type: 'png' });
    const size = fs.statSync(outPath).size;
    console.log(`Generated ${outPath} (${size} bytes)`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
