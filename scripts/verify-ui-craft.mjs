// Local Vite + an existing Tabbit session only. No browser binaries or external accounts.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = join(homedir(), '.local/bin/tabbit-cli');
const task = '摸摸鱼界面验收 ' + process.pid;
const dir = fileURLToPath(new URL('../.cache/ui-craft/latest/', import.meta.url));
const base = 'http://127.0.0.1:14629/';
function tabbit(args, input) {
  const run = spawnSync(cli, args, { input, encoding: 'utf8', timeout: 110000, maxBuffer: 16 * 1024 * 1024 });
  if (run.error) throw run.error;
  const receipt = JSON.parse(run.stdout || '{}');
  if (run.status || receipt.ok === false || receipt.status === 'failed') {
    throw new Error(String(receipt.result?.error || receipt.error?.message || 'Tabbit 执行失败').slice(0, 480));
  }
  return receipt;
}

async function verify(page, origin) {
  const shots = [];
  let viewport;
  const errors = [];
  const requests = [];
  const browserNotices = [];
  // Capture main-world failures separately from errors in injected scripts.
  await page.addInitScript(() => {
    window.addEventListener('error', e => {
      if (e.message) console.error('MOMOYU_PAGE_ERROR', e.message);
    });
    window.addEventListener('unhandledrejection', e => {
      console.error('MOMOYU_PAGE_ERROR', String(e.reason?.message || e.reason));
    });
  });
  page.on('console', event => {
    if (event.text().startsWith('MOMOYU_PAGE_ERROR')) errors.push(event.text().slice(0, 200));
  });
  page.on('request', req => {
    const url = req.url();
    if (!/^https?:/.test(url) || url.startsWith(origin)) return;
    const target = url.split('/').slice(0, 3).join('/');
    requests.push([page.url().split('?')[0].split('/').pop(), req.method(), req.resourceType(), target].join(' '));
  });
  page.on('pageerror', err => {
    const view = page.url().split('?')[0].split('/').pop();
    const message = String(err.stack || err.message).split('\n').slice(0, 3).join(' ').slice(0, 350);
    // A closing tab can report the browser messaging API without a page stack.
    // Keep the full notice in the receipt. An identical main-world rejection
    // still fails via the window listeners above, as does any stack-bearing error.
    if (message === 'A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received') {
      browserNotices.push({ view, message });
    } else {
      errors.push(view + ' ' + message);
    }
  });
  const opts = { timeout: 4500 };
  const click = selector => page.locator(selector).first().click(opts);
  const assert = (test, message) => { if (!test) throw new Error(message); };
  const menu = (view, theme, chat) => `menu.html?mockTauri=1&sample=1&tab=${view}&theme=${theme}&chat=${chat}`;
  async function open(route, width = 344, height = 576) {
    viewport = { width, height };
    await page.setViewportSize(viewport);
    await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
    assert(page.url().startsWith(origin), '仅允许本地预览');
    if (route.startsWith('menu.')) await page.waitForFunction(() => Boolean(window.__MOMOYU_COMPANION_QA__), null, opts);
    await page.mouse.move(1, 1);
    await page.waitForTimeout(route.startsWith('index.') ? 1150 : 900);
  }
  async function capture(name, theme, chat = null, squareTitle = undefined) {
    await page.mouse.move(1, 1);
    await page.waitForTimeout(name.endsWith('-stage') ? 390 : 220);
    const info = await page.evaluate(() => {
      const el = document.documentElement;
      const area = document.querySelector('#cp-body');
      return {
        width: innerWidth, height: innerHeight, theme: el.dataset.momoyuTheme,
        chat: document.querySelector('#cp-workspace')?.dataset.chatStyle || null,
        overflow: Math.max(el.scrollWidth - innerWidth, area ? area.scrollWidth - area.clientWidth : 0),
      };
    });
    assert(info.width === viewport.width && info.height === viewport.height, name + ' 视口尺寸错误');
    assert(info.theme === theme && info.chat === chat, name + ' 主题不一致 ' + JSON.stringify(info));
    assert(info.overflow <= 1, name + ' 横向溢出 ' + info.overflow);
    const image = await page.screenshot({ path: name + '.png', scale: 'css', fullPage: false });
    shots.push({ name, path: image.nextAction.path, ...info, squareTitle });
  }
  for (const variant of ['light', 'dark', 'seaside', 'blue', 'green']) {
    const chat = variant === 'blue' || variant === 'green' ? variant : 'regular';
    const theme = chat === 'regular' ? variant : 'light';
    await open(menu('friends', theme, chat));
    assert((await page.locator('.cp-tab').allTextContents()).map(v => v.trim()).join('/') === '搭子/我的猫/百宝箱', '主导航异常');
    await capture(variant + '-friends', theme, chat);
    for (const [view, selector] of [['cats','#tab-btn-cats'], ['toolbox','#tab-btn-toolbox'], ['settings','#btn-header-settings']]) {
      await click(selector);
      await page.waitForTimeout(160);
      await capture(variant + '-' + view, theme);
    }
    assert(!await page.locator('#sw-mcp').isVisible(), '默认展开了高级项');
    await open(menu(variant === 'green' ? 'group-room' : 'room', theme, chat), 860, 620);
    assert(await page.locator('.chat-contact').count() === 3, '需在 Vite 开发服务使用离线群聊样例');
    await capture(variant + '-room', theme, chat);
    await open('index.html?cat=ragdoll&mode=2d&scale=1.0&theme=' + theme + '&bg=' + (theme === 'light' ? 'warm' : theme), 420, 440);
    await page.locator('#pet-canvas').click({ ...opts, button: 'right', position: { x: 200, y: 153 } });
    assert(await page.locator('#context-menu button:visible').count() === 6, '桌面快捷操作应有六项');
    await capture(variant + '-stage', theme);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(220);
    assert(!await page.locator('#context-menu').isVisible(), 'Esc 未收起快捷菜单');
    // Cover the idle window for native-only visit pack preloading.
    if (variant === 'light') await page.waitForTimeout(2400);
    await open('cat-studio.html?tab=wear&breed=ragdoll', 780, 560);
    await capture(variant + '-studio', theme);
    await open('wardrobe.html?dim=2d');
    await capture(variant + '-wardrobe', theme);
  }

  await open(menu('room', 'light', 'blue'), 860, 620);
  const offline = await page.evaluate(() => !('__TAURI_INTERNALS__' in window) &&
    location.hostname === '127.0.0.1' && document.querySelector('#cp-whisper-input')?.dataset.peer === '__mock_huajuan__');
  assert(offline, '未确认本地测试身份');
  const dm = page.locator('#cp-whisper-input');
  const group = page.locator('#cp-group-msg-input');
  const gotoGroup = () => click('.chat-contact:has-text("午饭研究所")');
  const gotoFriend = () => click('.chat-contact:has-text("花卷")');
  await dm.fill('下午三点', opts);
  await gotoGroup();
  await group.fill('一起午饭', opts);
  await click('.chat-contact:has-text("黑米")');
  assert(await dm.inputValue(opts) === '', '草稿串入其他会话');
  await gotoFriend();
  assert(await dm.inputValue(opts) === '下午三点', '私聊草稿丢失');
  await page.locator('.chat-search input').fill('黑', opts);
  assert(await page.locator('.chat-contact:visible').count() === 1, '会话搜索无效');
  await page.locator('.chat-search input').fill('', opts);
  await click('#btn-room-send');
  await gotoGroup();
  assert(await group.inputValue(opts) === '一起午饭', '群聊草稿丢失');
  await click('#btn-group-send');
  await page.waitForFunction(() => document.querySelector('.cp-chat-box')?.innerText.includes('一起午饭'), null, opts);
  await gotoFriend();
  assert((await page.locator('.cp-chat-box').innerText(opts)).includes('下午三点'), '本地消息丢失');
  await click('#btn-header-settings');
  await click('#sw-im-mask-names');
  await click('#tab-btn-friends');
  assert((await page.locator('.cp-friend-name').first().innerText(opts)).startsWith('搭子 '), '代号未生效');
  await click('#btn-header-settings');
  await click('#sw-im-mask-names');
  await click('#tab-btn-friends');
  await click('#btn-chat-reset');
  assert(await page.locator('#cp-workspace').getAttribute('data-chat-style') === 'regular', '一键恢复失败');
  // 344 pt and 720 pt at 200% page zoom, then back to 720 pt at 100%.
  // Check the actual hit targets before and after Tab. A clipped ancestor
  // can scroll sideways even with overflow-x: hidden.
  for (const width of [172, 360, 720]) {
    await open(menu('square', 'light', 'regular'), width, width === 720 ? 576 : 288);
    const checkSquare = () => page.evaluate(() => {
      const body = document.querySelector('#cp-body');
      const targets = ['#btn-sq-back', '#btn-sq-publish', '[data-sq-sort="latest"]'];
      const misses = targets.filter(selector => {
        const button = document.querySelector(selector);
        if (!button) return true;
        const r = button.getBoundingClientRect();
        return !r.width || !r.height || r.x < 0 || r.right > innerWidth || r.y < 0 || r.bottom > innerHeight
          || !button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      const cards = document.querySelectorAll('.cp-sq-card');
      const title = document.querySelector('.cp-sq-page-title');
      const name = document.querySelector('.cp-sq-name');
      if (!title || title.scrollWidth > title.clientWidth + 1) misses.push('title');
      if (innerWidth === 172 && (!name || name.scrollWidth > name.clientWidth + 1)) misses.push('name');
      const twoColumns = cards.length >= 2 && cards[0].offsetTop === cards[1].offsetTop;
      return { misses, twoColumns, offset: body.scrollLeft, overflow: body.scrollWidth - body.clientWidth };
    });
    for (const step of ['open', 'tab', 'long']) {
      if (step === 'tab') {
        await page.locator('#btn-sq-back').focus(opts);
        await page.keyboard.press('Tab');
        assert(await page.evaluate(() => document.activeElement.id === 'btn-sq-publish'), '广场 Tab 未到晒猫');
      }
      if (step === 'long') {
        await page.evaluate(() => {
          document.querySelector('.cp-sq-page-title').textContent = '猫咪广场的超长标题测试，第二行也要完整';
          document.querySelector('.cp-sq-name').textContent = 'LongNameWithoutBreaks'.repeat(3);
        });
      }
      const geom = await checkSquare();
      assert(!geom.misses.length && !geom.offset && geom.overflow <= 1 && geom.twoColumns === (width === 720),
        `广场 ${width} ${step} 布局错误 ${JSON.stringify(geom)}`);
    }
  }
  // At 344 pt / 200% the extra restore row used to compress the header.
  // The toolbar could report zero overflow while a title glyph selected a breed.
  for (const theme of ['light', 'dark']) {
    await open(menu('square', theme, 'regular'), 172, 288);
    const selection = () => page.evaluate(() => ({
      wearing: Boolean(document.querySelector('#btn-sq-restore-look')),
      breed: document.querySelector('.cp-sq-pill.active')?.dataset.sqBreed,
      cards: [...document.querySelectorAll('.cp-sq-breed-tag')].map(el => el.textContent.trim()),
    }));
    const initial = await selection();
    assert(!initial.wearing && initial.breed === 'all' && new Set(initial.cards).size > 1, '广场初始筛选异常');
    const checkTitle = async (stage) => {
      const layout = await page.evaluate(() => {
        const title = document.querySelector('.cp-sq-page-title');
        const header = title.parentElement.getBoundingClientRect();
        const text = document.createRange();
        text.selectNodeContents(title);
        const lines = [...text.getClientRects()].map(r => [r.x, r.y, r.width, r.height]);
        const pills = [...document.querySelectorAll('[data-sq-breed]')];
        const filters = Math.min(...pills.map(el => el.getBoundingClientRect().top));
        const edges = pills.every(el => {
          const r = el.getBoundingClientRect();
          return [r.top + 1.5, r.bottom - 1.5].every(y => el.contains(document.elementFromPoint(r.x + r.width / 2, y)));
        });
        const bottom = title.getBoundingClientRect().bottom;
        const last = lines[lines.length - 1];
        const visibleList = document.querySelector('.cp-sq-list').getBoundingClientRect().height;
        return { lines, edges, bottom, header: header.bottom, filters,
          visibleList, boundary: [last[0] + last[2] / 2, last[1] + last[3] - 1] };
      });
      const name = theme + '-square-' + stage;
      await capture(name, theme, null, layout);
      for (const [x, y] of [[66.75, 58.25], layout.boundary]) {
        const hit = await page.evaluate(([x, y]) => {
          const title = document.querySelector('.cp-sq-page-title');
          title.dataset.clicked = 'no';
          title.addEventListener('click', () => { title.dataset.clicked = 'yes'; }, { once: true });
          return title.contains(document.elementFromPoint(x, y));
        }, [x, y]);
        await page.mouse.click(x, y);
        const after = await selection();
        const clicked = await page.evaluate(() => document.querySelector('.cp-sq-page-title').dataset.clicked === 'yes');
        assert(hit && clicked && after.breed === 'all' && after.cards.length === initial.cards.length,
          name + ' 标题误选 ' + JSON.stringify({ x, y, hit, clicked, breed: after.breed, layout }));
      }
      assert(layout.edges && layout.bottom <= layout.header && layout.header < layout.filters && layout.visibleList >= 48,
        name + ' 标题、品种行或列表区域异常 ' + JSON.stringify(layout));
    };
    await checkTitle('before');
    await click('[data-sq-tryon]');
    await page.waitForFunction(() => document.querySelector('#btn-sq-restore-look'), null, opts);
    try {
      await checkTitle('wearing');
      await page.evaluate(() => {
        document.querySelector('.cp-sq-page-title').textContent = '猫咪广场的超长标题测试，第二行也要完整';
      });
      await checkTitle('long');
      const edge = await page.evaluate(() => {
        const r = document.querySelector('[data-sq-breed="ragdoll"]').getBoundingClientRect();
        return [r.left + r.width / 2, r.top + 1.5];
      });
      await page.mouse.click(...edge);
      const filtered = await selection();
      assert(filtered.breed === 'ragdoll' && filtered.cards.length && filtered.cards.every(b => b === '布偶'),
        '品种按钮上沿未切换到布偶');
      await page.locator('[data-sq-breed="all"]').focus(opts);
      await page.keyboard.press('Enter');
      const all = await selection();
      assert(all.breed === 'all' && all.cards.length === initial.cards.length, '键盘未恢复全部品种');
    } finally {
      await click('#btn-sq-restore-look');
      await page.waitForFunction(() => !document.querySelector('#btn-sq-restore-look, .cp-sq-card.is-wearing'), null, opts);
    }
    await checkTitle('restored');
  }
  await open(menu('room', 'light', 'blue'), 860, 620);
  assert(requests.length === 0, '本地样例触发了非本机请求 ' + [...new Set(requests)].slice(0, 5).join(' / '));
  assert(errors.length === 0, errors.join(' / '));
  return { shots, externalRequests: requests.length, pageErrors: errors.length, browserNotices };
}

const diagnostic = tabbit(['diagnose']);
if (!diagnostic.ok || diagnostic.profile !== 'Default') throw new Error('请先检查日常 Tabbit 实例与 Default 配置');
try {
  const receipt = tabbit(['nodejs','--task',task,'--group','--timeout-ms','90000'],
    `return await (${verify.toString()})(page, ${JSON.stringify(base)});`);
  const { shots, ...checks } = receipt.result.value;
  mkdirSync(dir, { recursive: true });
  const views = shots.map(({ name, path, ...size }) => {
    copyFileSync(path, join(dir, name + '.png'));
    return { name, ...size };
  });
  writeFileSync(join(dir, 'results.json'), JSON.stringify({ ...checks, views }, null, 2) + '\n');
  if (process.platform === 'darwin') {
    const probe = fileURLToPath(new URL('./verify-square-title.swift', import.meta.url));
    const ink = spawnSync('swift', [probe, dir], { encoding: 'utf8', timeout: 30000 });
    if (ink.status !== 0) throw ink.error || new Error(ink.stderr || '广场标题像素检查失败');
    console.log(ink.stdout.trim());
  }
  console.log('检查通过。截图 ' + shots.length + ' 张，目录 ' + dir);
  console.log('页面异常 ' + checks.pageErrors + '，非本机请求 ' + checks.externalRequests
    + '，浏览器消息通道提示 ' + checks.browserNotices.length + '。');
} finally {
  tabbit(['finish', '--task', task]);
}
