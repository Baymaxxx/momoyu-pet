#!/usr/bin/env node
/**
 * 摸摸鱼百宝箱高密度抽屉与自定义排序 + 我的猫咪减法 + 方向 B 新头像 全链路 Playwright 实机像素级验收
 * 输出 Spec 第 5 节全部终审截图与 JSON 量化报告至 /tmp/momoyu-toolbox-ux-qa/
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outDir = '/tmp/momoyu-toolbox-ux-qa';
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

// 模拟线上真实 13 款目录（含 3 款云端 Layer C 道具：offwork-clock / desk-calendar / desk-weather）
const REMOTE_CATALOG_13 = [
  {
    id: 'offwork-clock',
    version: '1.1.0',
    name: '下班倒计时',
    subtitle: '自定义下班点与任意发薪日（支持遇周末提前），过点自动点亮黄铜加班暖灯',
    badge: '焕新推荐',
    iconKey: 'lamp',
    delivery: 'signed-ota',
    tarGzUrl: 'https://lingjidan.cn/hot-update/plugin-offwork-clock.tar.gz',
    sizeBytes: 22100,
  },
  {
    id: 'desk-calendar',
    version: '1.0.0',
    name: '暖纸桌历',
    subtitle: '奶油暖纸月历 + 法定小长假倒计时，点任意日期记一句工位日程便签',
    badge: '新上架',
    iconKey: 'calendar',
    delivery: 'signed-ota',
    tarGzUrl: 'https://lingjidan.cn/hot-update/plugin-desk-calendar.tar.gz',
    sizeBytes: 23400,
  },
  {
    id: 'desk-weather',
    version: '1.0.0',
    name: '窗边小天气',
    subtitle: '实时温度、未来三天天气与小猫穿搭带伞提示，支持全国任意城市搜索切换',
    badge: '新上架',
    iconKey: 'weather',
    delivery: 'signed-ota',
    tarGzUrl: 'https://lingjidan.cn/hot-update/plugin-desk-weather.tar.gz',
    sizeBytes: 66700,
  },
];

const MOCK_HOME_CACHE = {
  profile: {
    id: 'MOMOYU8888',
    name: '软糯布偶',
    breed: 'ragdoll',
    mood: '专心搬砖中',
    dnd: false,
  },
  requests: [],
  contacts: [
    { id: 'peer-1', name: '小黑搭子', breed: 'black', friend: true, online: true, dnd: false, mood: '正在猛敲代码', unread: 1 },
    { id: 'peer-2', name: '橘子汽水', breed: 'calico', friend: true, online: true, dnd: false, mood: '喝冰美式中', unread: 0 },
    { id: 'peer-3', name: '布偶团子', breed: 'ragdoll', friend: true, online: true, dnd: true, mood: '开会免打扰', unread: 0 },
    { id: 'peer-4', name: '奶牛卷卷', breed: 'tuxedo', friend: true, online: true, dnd: false, mood: '摸鱼看天气', unread: 0 },
  ],
};

function todayKey() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const appSrv = await serve(path.join(repoRoot, 'dist'));
const browser = await chromium.launch({
  executablePath: findChrome(),
  headless: true,
  args: ['--no-sandbox'],
});

const report = {
  passed: true,
  checks: [],
  screenshots: [],
};

try {
  const context = await browser.newContext({
    viewport: { width: 344, height: 576 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();
  const consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  // 预置 13 款目录 + 2 款已领用（含 lunch-wheel 与 focus-timer 动态条，方便测试单条/多条挂载条治理）+ 好友缓存 + 主题
  await page.addInitScript(
    ({ remoteCatalog, homeCache, today }) => {
      // Only seed once per fresh context so page.reload() tests real persistence!
      if (!window.localStorage.getItem('__momoyu_qa_seeded__')) {
        window.localStorage.setItem('__momoyu_qa_seeded__', '1');
        window.localStorage.setItem('momoyu_apple_theme_v1', 'light');
        window.localStorage.setItem(
          'momoyu_social_home_cache_v1',
          JSON.stringify({ savedAt: Date.now(), home: homeCache }),
        );
        window.localStorage.setItem(
          'momoyu_plugins_preview_state_v1',
          JSON.stringify({
            isStorePackaged: false,
            otaPluginsAllowed: true,
            enabled: ['lunch-wheel', 'focus-timer'],
            installedOta: {},
            faulted: {},
            remoteCatalog,
            catalogVersion: '2026.12.14.1',
          }),
        );
        // Seed lunch-wheel today choice -> triggers 1 active status strip
        window.localStorage.setItem(
          'momoyu_plugin_kv_v1_lunch-wheel',
          JSON.stringify({
            scene: 'workday',
            todayChoice: { date: today, dish: '广式烧腊双拼', note: '脆皮烧鸭配叉烧' },
            excluded: [],
            custom: [],
          }),
        );
        // Seed focus-timer active countdown -> triggers 2nd active status strip to test 1/2 switcher
        window.localStorage.setItem(
          'momoyu_plugin_kv_v1_focus-timer',
          JSON.stringify({
            mode: 'focus',
            endsAt: Date.now() + 18 * 60 * 1000,
            waterCups: 3,
            waterDate: today,
          }),
        );
        // Dismiss autostart nudge so default viewport matches steady-state 344x576
        window.localStorage.setItem(
          'momoyu_solo_rewards_v1',
          JSON.stringify({
            totalKeystrokes: 1200,
            lastBoxKeyMilestone: 1000,
            lastDailyToolboxDate: today,
            unlockedIds: [],
            pendingBoxes: [{ id: 'box-1', source: 'keys', shortLabel: '敲满1000键', createdAt: new Date().toISOString() }],
            autostartNudgeEligible: false,
            autostartNudgeDismissed: true,
          }),
        );
        // Seed savings ops >= 20 to verify #cp-tb-savings-banner is genuinely removed!
        window.localStorage.setItem(
          'momoyu_savings_ledger_v1',
          JSON.stringify({
            monthKey: today.slice(0, 7),
            imageOps: 28,
            pdfOps: 19,
            filesProcessed: 47,
            savedBytes: 12_000_000,
            nudgeDismissedMonth: '',
          }),
        );
      }
    },
    { remoteCatalog: REMOTE_CATALOG_13, homeCache: MOCK_HOME_CACHE, today: todayKey() },
  );

  await page.goto(`http://127.0.0.1:${appSrv.port}/menu.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(350);

  // ── 证据 4A: 浅色工位搭子头像全场景（顶栏 32px + 搭子 40px + 红铃铛 + 在线点） ──
  const friendsLightCheck = await page.evaluate(() => {
    const headerImg = document.querySelector('#header-cat-swatch img');
    const peerImgs = Array.from(document.querySelectorAll('.cp-avatar-wrap img'));
    const overflow = document.documentElement.scrollWidth - window.innerWidth;
    return {
      headerImgLoaded: Boolean(headerImg && headerImg.complete && headerImg.naturalWidth === 512),
      peerImgCount: peerImgs.length,
      allPeers512: peerImgs.every((img) => img.complete && img.naturalWidth === 512),
      overflow,
    };
  });
  assert.equal(friendsLightCheck.headerImgLoaded, true, '顶栏头像必须为 512px 方向 B 新图');
  assert.equal(friendsLightCheck.peerImgCount, 4, '工位搭子列表应渲染 4 位不同品种搭子');
  assert.equal(friendsLightCheck.allPeers512, true, '搭子头像必须全部为 512px 方向 B 新图');
  assert.ok(friendsLightCheck.overflow <= 1, `浅色工位搭子溢出 ${friendsLightCheck.overflow}px`);
  await page.screenshot({ path: path.join(outDir, '07-friends-avatars-light.png') });
  report.screenshots.push('07-friends-avatars-light.png');
  report.checks.push({ name: 'friends-avatars-light', pass: true, detail: friendsLightCheck });

  // ── 证据 1A: 百宝箱默认态（浅色，13 款，含挂载条防挤屏验证） ──
  await page.click('#tab-btn-toolbox');
  await page.waitForTimeout(350);

  const tbLightMetrics = await page.evaluate(() => {
    const head = document.querySelector('.cp-tb-head');
    const mounted = document.querySelector('#cp-desk-mounted-wrap');
    const listHost = document.querySelector('#cp-tb-list-host');
    const cards = Array.from(document.querySelectorAll('.cp-tool-card.is-compact'));
    const listRect = listHost.getBoundingClientRect();
    const visibleCards = cards.filter((c) => {
      const r = c.getBoundingClientRect();
      return r.top >= listRect.top - 2 && r.bottom <= listRect.bottom + 2;
    });
    const orderIds = cards.map((c) => c.dataset.toolId);
    const claimBtns = Array.from(document.querySelectorAll('.cp-tool-claim-btn'));
    const claimTexts = claimBtns.map((b) => b.textContent.trim());
    const wrappedBtns = Array.from(document.querySelectorAll('.cp-tool-claim-btn, .cp-tool-open-btn, .cp-tb-arrange-btn')).filter(
      (b) => b.getBoundingClientRect().height > 32,
    );
    const hasSavingsBanner = Boolean(document.getElementById('cp-tb-savings-banner'));
    const hasCycleBtn = Boolean(document.getElementById('btn-strip-cycle'));
    const cycleText = document.getElementById('btn-strip-cycle')?.textContent?.trim() || '';
    const cardHeights = cards.slice(0, 6).map((c) => Math.round(c.getBoundingClientRect().height));
    const filterRow = document.querySelector('.cp-tb-filter-row');
    const filterRowOverflow = filterRow ? filterRow.scrollWidth - filterRow.clientWidth : 0;
    const filterPills = Array.from(document.querySelectorAll('[data-tb-cat]')).map((b) => b.textContent.trim());
    return {
      headHeight: Math.round(head.getBoundingClientRect().height),
      mountedHeight: mounted ? Math.round(mounted.getBoundingClientRect().height) : 0,
      listHeight: Math.round(listRect.height),
      totalCards: cards.length,
      visibleFullyCount: visibleCards.length,
      cardHeights,
      top3: orderIds.slice(0, 3),
      allOrder: orderIds,
      claimTextsUnique: Array.from(new Set(claimTexts)),
      wrappedBtnCount: wrappedBtns.length,
      hasSavingsBanner,
      hasCycleBtn,
      cycleText,
      filterPills,
      filterRowOverflow,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });

  assert.equal(tbLightMetrics.totalCards, 13, '百宝箱必须展示全部 13 款道具');
  assert.deepEqual(
    tbLightMetrics.top3,
    ['travel-frog', 'offwork-clock', 'workday-money-drawer'],
    `默认前 3 硬锁失败：${JSON.stringify(tbLightMetrics.top3)}`,
  );
  assert.ok(tbLightMetrics.headHeight <= 68, `顶区高 ${tbLightMetrics.headHeight}px 超过 68px`);
  assert.ok(tbLightMetrics.mountedHeight <= 30, `挂载条高 ${tbLightMetrics.mountedHeight}px 超过 30px`);
  assert.ok(tbLightMetrics.visibleFullyCount >= 5, `一屏完整露出仅 ${tbLightMetrics.visibleFullyCount} 款，要求 >= 5`);
  assert.ok(
    tbLightMetrics.cardHeights.every((h) => h >= 54 && h <= 60),
    `紧凑卡高度异常：${JSON.stringify(tbLightMetrics.cardHeights)}`,
  );
  assert.deepEqual(tbLightMetrics.claimTextsUnique, ['领用'], `未领用按钮文案必须统一为「领用」`);
  assert.equal(tbLightMetrics.wrappedBtnCount, 0, '存在折行按钮');
  assert.equal(tbLightMetrics.hasSavingsBanner, false, '必须下线 #cp-tb-savings-banner');
  assert.equal(tbLightMetrics.hasCycleBtn, true, '2 条动态条时必须出现 1/2 ▾ 轮换胶囊');
  assert.ok(tbLightMetrics.filterRowOverflow <= 1, `5 颗分类胶囊出现横向裁切：${tbLightMetrics.filterRowOverflow}px`);
  assert.ok(tbLightMetrics.overflow <= 1, `百宝箱横向溢出 ${tbLightMetrics.overflow}px`);

  await page.screenshot({ path: path.join(outDir, '01-toolbox-default-light.png') });
  report.screenshots.push('01-toolbox-default-light.png');
  report.checks.push({ name: 'toolbox-default-light', pass: true, detail: tbLightMetrics });

  // 验证多条挂载条点击 1/2 ▾ 轮换正常 & 意图分类胶囊筛选正常（每类 0 滚动全显）
  const beforeStripText = await page.locator('#cp-desk-mounted-wrap .cp-desk-mounted-slot').innerText();
  await page.click('#btn-strip-cycle');
  await page.waitForTimeout(120);
  const afterStripText = await page.locator('#cp-desk-mounted-wrap .cp-desk-mounted-slot').innerText();
  assert.notEqual(beforeStripText, afterStripText, '点击 1/2 ▾ 应轮换挂载条');

  const categoryCheck = {};
  for (const [cat, expectedCount] of [
    ['companion', 6],
    ['share', 5],
    ['office', 2],
    ['installed', 2],
  ]) {
    await page.click(`[data-tb-cat="${cat}"]`);
    await page.waitForTimeout(100);
    const info = await page.evaluate(() => {
      const host = document.getElementById('cp-tb-list-host');
      return {
        count: document.querySelectorAll('.cp-tool-card.is-compact').length,
        hasOfficeTip: Boolean(document.getElementById('btn-tb-clip-compress')),
        scrollOverflow: host.scrollHeight - host.clientHeight,
      };
    });
    assert.equal(info.count, expectedCount, `分类 ${cat} 应为 ${expectedCount} 款，实得 ${info.count}`);
    if (cat === 'office') assert.equal(info.hasOfficeTip, true, '办公文件分类应展示压剪贴板图轻提示');
    categoryCheck[cat] = info;
  }
  report.checks.push({ name: 'toolbox-categories-and-strip-cycle', pass: true, detail: categoryCheck });

  // 切回全部
  await page.click('[data-tb-cat="all"]');
  await page.waitForTimeout(120);

  // ── 证据 1B: 百宝箱默认态（胡桃深炭暗色） ──
  await page.evaluate(() => {
    window.localStorage.setItem('momoyu_apple_theme_v1', 'dark');
    document.documentElement.dataset.momoyuTheme = 'dark';
    document.documentElement.dataset.momoyuDark = '1';
  });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(outDir, '02-toolbox-default-dark.png') });
  report.screenshots.push('02-toolbox-default-dark.png');

  // 切回浅色测整理态与持久化
  await page.evaluate(() => {
    window.localStorage.setItem('momoyu_apple_theme_v1', 'light');
    document.documentElement.dataset.momoyuTheme = 'light';
    document.documentElement.dataset.momoyuDark = '0';
  });
  await page.waitForTimeout(120);

  // ── 证据 2A: 百宝箱「整理」态 ──
  await page.click('#btn-tb-arrange');
  await page.waitForTimeout(200);
  const reorderState = await page.evaluate(() => {
    const arrangeBtn = document.getElementById('btn-tb-arrange')?.textContent?.trim();
    const resetBtn = document.getElementById('btn-tb-reset-order')?.textContent?.trim();
    const hint = document.querySelector('.cp-tb-reorder-hint')?.textContent?.trim();
    const handles = document.querySelectorAll('[data-drag-handle]').length;
    const firstTopDisabled = document.querySelector('[data-order-top]')?.disabled;
    const firstUpDisabled = document.querySelector('[data-order-up]')?.disabled;
    const allDowns = Array.from(document.querySelectorAll('[data-order-down]'));
    const lastDownDisabled = allDowns[allDowns.length - 1]?.disabled;
    return { arrangeBtn, resetBtn, hint, handles, firstTopDisabled, firstUpDisabled, lastDownDisabled };
  });
  assert.equal(reorderState.arrangeBtn, '完成');
  assert.equal(reorderState.resetBtn, '恢复默认');
  assert.equal(reorderState.handles, 13);
  assert.equal(reorderState.firstTopDisabled, true);
  assert.equal(reorderState.firstUpDisabled, true);
  assert.equal(reorderState.lastDownDisabled, true);

  await page.screenshot({ path: path.join(outDir, '03-toolbox-reorder-mode.png') });
  report.screenshots.push('03-toolbox-reorder-mode.png');
  report.checks.push({ name: 'toolbox-reorder-mode', pass: true, detail: reorderState });

  // 测试 ① 一键置顶 ⤒（把 cat-image-studio 置顶到第 1 位）+ ② 指针拖拽（把 workday-money-drawer 拖到第 2 位）
  await page.click('[data-order-top="cat-image-studio"]');
  await page.waitForTimeout(120);
  let curOrder = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-reorder-id]')).map((el) => el.dataset.reorderId),
  );
  assert.equal(curOrder[0], 'cat-image-studio', '一键置顶 ⤒ 应把猫爪压图工坊移到第 1 位');

  // 真实鼠标拖拽：将第 4 项 workday-money-drawer 拖到第 2 项 travel-frog 上半区（成为第 2 项）
  const dragHandleBox = await page.locator('[data-drag-handle="workday-money-drawer"]').boundingBox();
  const targetCardBox = await page.locator('[data-reorder-id="travel-frog"]').boundingBox();
  assert.ok(dragHandleBox && targetCardBox, '抓手与目标卡必须可见');
  await page.mouse.move(dragHandleBox.x + dragHandleBox.width / 2, dragHandleBox.y + dragHandleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetCardBox.x + 40, targetCardBox.y + 10, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);

  curOrder = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-reorder-id]')).map((el) => el.dataset.reorderId),
  );
  assert.deepEqual(
    curOrder.slice(0, 3),
    ['cat-image-studio', 'workday-money-drawer', 'travel-frog'],
    `指针拖拽重排结果不符：${JSON.stringify(curOrder.slice(0, 4))}`,
  );

  // 点击「完成」退出整理态，再模拟重启（reload）验证持久化
  await page.click('#btn-tb-arrange');
  await page.waitForTimeout(150);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.click('#tab-btn-toolbox');
  await page.waitForTimeout(250);

  const persistedCheck = await page.evaluate(() => {
    const ids = Array.from(document.querySelectorAll('.cp-tool-card.is-compact')).map((c) => c.dataset.toolId);
    const savedRaw = window.localStorage.getItem('momoyu_toolbox_custom_order_v1');
    return { top3AfterReload: ids.slice(0, 3), hasStorageKey: Boolean(savedRaw) };
  });
  assert.equal(persistedCheck.hasStorageKey, true, '必须写入 momoyu_toolbox_custom_order_v1');
  assert.deepEqual(
    persistedCheck.top3AfterReload,
    ['cat-image-studio', 'workday-money-drawer', 'travel-frog'],
    '重启后自定义排序未持久化生效',
  );

  // ── 证据 2B: 自定义排序持久化重启实机截图 ──
  await page.screenshot({ path: path.join(outDir, '04-toolbox-reordered-persisted.png') });
  report.screenshots.push('04-toolbox-reordered-persisted.png');

  // 验证「办公文件」与「晒图算账」分类同样遵循用户自定义顺序
  await page.click('[data-tb-cat="share"]');
  await page.waitForTimeout(100);
  const shareOrder = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.cp-tool-card.is-compact')).map((c) => c.dataset.toolId),
  );
  assert.equal(shareOrder[0], 'workday-money-drawer');

  // 测试「恢复默认」并验证 Toast 与恢复前 3
  await page.click('#btn-tb-arrange');
  await page.waitForTimeout(120);
  await page.click('#btn-tb-reset-order');
  await page.waitForTimeout(150);
  const afterReset = await page.evaluate(() => ({
    toast: document.getElementById('cp-toast')?.textContent?.trim() || '',
    storageVal: window.localStorage.getItem('momoyu_toolbox_custom_order_v1'),
    top3: Array.from(document.querySelectorAll('[data-reorder-id]'))
      .slice(0, 3)
      .map((el) => el.dataset.reorderId),
  }));
  assert.equal(afterReset.storageVal, null, '恢复默认必须清空 momoyu_toolbox_custom_order_v1');
  assert.deepEqual(afterReset.top3, ['travel-frog', 'offwork-clock', 'workday-money-drawer']);
  assert.match(afterReset.toast, /已恢复默认排序/);
  await page.click('#btn-tb-arrange');
  await page.waitForTimeout(100);
  report.checks.push({ name: 'toolbox-persistence-and-reset', pass: true, detail: { persistedCheck, afterReset } });

  // 等待「已恢复默认排序」Toast 自动退场，以稳态 344×576 验收「我的猫咪」一屏零滚动
  await page.waitForFunction(() => document.getElementById('cp-toast')?.classList.contains('hidden'), { timeout: 6000 });

  // ── 证据 3A: 「我的猫咪」默认折叠态（浅色） ──
  await page.click('#tab-btn-cats');
  await page.waitForTimeout(250);
  const myCatCollapsed = await page.evaluate(() => {
    const body = document.getElementById('cp-body');
    const fullText = body.innerText;
    const growthBtn = document.getElementById('btn-open-growth');
    const growthCard = document.querySelector('.cp-growth-card');
    const quickIds = Array.from(document.querySelectorAll('.cp-qbreed-btn')).map((b) => b.dataset.pickBreed);
    return {
      hasWeeklyBtn: Boolean(document.getElementById('btn-mycat-weekly')),
      hasSavingsBtn: Boolean(document.getElementById('btn-mycat-savings')),
      hasWeeklyText: /周报明信片/.test(fullText),
      hasAntiTaxText: /反会员税|省钱战报/.test(fullText),
      growthEntryWidth: Math.round(growthBtn.getBoundingClientRect().width),
      growthCardInnerWidth: Math.round(growthCard.getBoundingClientRect().width - 24),
      growthCardHeight: Math.round(growthCard.getBoundingClientRect().height),
      quickTop3: quickIds.slice(0, 3),
      bodyClientH: body.clientHeight,
      bodyScrollH: body.scrollHeight,
      zeroVerticalScroll: body.scrollHeight <= body.clientHeight + 2,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  assert.equal(myCatCollapsed.hasWeeklyBtn, false, '必须彻底删除 #btn-mycat-weekly');
  assert.equal(myCatCollapsed.hasSavingsBtn, false, '必须彻底删除 #btn-mycat-savings');
  assert.equal(myCatCollapsed.hasWeeklyText, false, '我的猫咪页不得出现周报明信片');
  assert.equal(myCatCollapsed.hasAntiTaxText, false, '我的猫咪页不得出现反会员税/省钱战报');
  assert.deepEqual(myCatCollapsed.quickTop3, ['ragdoll', 'calico', 'black'], 'quickBreeds 前 3 须为 布偶/三花/小黑');
  assert.ok(
    Math.abs(myCatCollapsed.growthEntryWidth - myCatCollapsed.growthCardInnerWidth) <= 4,
    `成长奖励按钮未满宽：btn=${myCatCollapsed.growthEntryWidth}, cardInner=${myCatCollapsed.growthCardInnerWidth}`,
  );
  assert.equal(
    myCatCollapsed.zeroVerticalScroll,
    true,
    `我的猫咪默认折叠态出现垂直滚动：scrollH=${myCatCollapsed.bodyScrollH}, clientH=${myCatCollapsed.bodyClientH}`,
  );
  await page.screenshot({ path: path.join(outDir, '05-mycat-collapsed-light.png') });
  report.screenshots.push('05-mycat-collapsed-light.png');
  report.checks.push({ name: 'mycat-collapsed-light', pass: true, detail: myCatCollapsed });

  // ── 证据 3B: 「我的猫咪」展开态（浅色，8 品种方向 B 全览） ──
  await page.click('#btn-toggle-all-breeds');
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const grid = document.querySelector('.cp-cat-grid');
    grid?.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(100);
  const expandedCheck = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.cp-cat-tile img'));
    return {
      breedCount: tiles.length,
      all512: tiles.every((img) => img.complete && img.naturalWidth === 512),
    };
  });
  assert.equal(expandedCheck.breedCount, 8);
  assert.equal(expandedCheck.all512, true);
  await page.screenshot({ path: path.join(outDir, '06-mycat-expanded-light.png') });
  report.screenshots.push('06-mycat-expanded-light.png');
  report.checks.push({ name: 'mycat-expanded-light', pass: true, detail: expandedCheck });

  // ── 证据 4B: 暗色主题（胡桃深炭）下新头像全场景：小黑猫选定 + 红铃铛 + 展开 8 品种 + 工位搭子 ──
  await page.evaluate(() => {
    window.localStorage.setItem('momoyu_apple_theme_v1', 'dark');
    document.documentElement.dataset.momoyuTheme = 'dark';
    document.documentElement.dataset.momoyuDark = '1';
  });
  // 点选小黑猫 + 红色铃铛项圈，验证暗色防融黑与铃铛卡槽
  await page.click('.cp-qbreed-btn[data-pick-breed="black"]');
  await page.waitForTimeout(120);
  await page.click('[data-collar="red"]');
  await page.waitForTimeout(120);
  await page.evaluate(() => {
    const grid = document.querySelector('.cp-cat-grid');
    grid?.scrollIntoView({ block: 'center' });
  });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(outDir, '10-avatars-all8-dark-expanded.png') });
  report.screenshots.push('10-avatars-all8-dark-expanded.png');

  // 收起装扮 → 截胡桃深炭「我的猫咪」小黑猫默认态（顶栏 32px + 资料卡 44px + 快捷换猫 34px）
  await page.click('#btn-toggle-all-breeds');
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(outDir, '09-mycat-dark-black-cat.png') });
  report.screenshots.push('09-mycat-dark-black-cat.png');

  // 切到「工位搭子」→ 截胡桃深炭暗色（顶栏 32px 小黑猫 + 工位搭子 40px 小黑/三花/布偶/奶牛）
  await page.click('#tab-btn-friends');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(outDir, '08-friends-avatars-dark.png') });
  report.screenshots.push('08-friends-avatars-dark.png');

  assert.equal(consoleErrors.length, 0, `页面存在控制台错误：${JSON.stringify(consoleErrors)}`);
  report.checks.push({ name: 'zero-console-errors', pass: true });

  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('ALL_CHECKS_PASSED:', report.checks.length, 'SCREENSHOTS:', report.screenshots.length);
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser.close();
  appSrv.server.close();
}
