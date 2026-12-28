#!/usr/bin/env node
/**
 * 官网核心试玩台（桌面文件夹 / 搭子串门 / 换猫特效 / 动作图鉴）真实引擎与合规专项单测（纯 Node）
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { build as esbuild } from 'esbuild';
import { data as purrsorData } from '../src/landing-v2/cursorDemo/purrsorData.js';
import {
  createInitialDeskState,
  emptyTrashInState,
  findDropTarget,
  moveFileIntoContainer,
  popFileOutOfContainer,
  refillTrashInState,
} from '../src/landing-v2/cursorDemo/desktopDeskCore.js';
import {
  VISIT_BREEDS,
  VISIT_QUICK_PHRASES,
  VISIT_SYNC_DURATION_MS,
  createPartnerVisitState,
  hitSyncCombo,
  selectVisitPartner,
  sendVisitPhrase,
  setVisitHostBreed,
  slapMischiefCat,
  stepPartnerVisit,
  triggerVisitAction,
} from '../src/landing-v2/cursorDemo/partnerVisitCore.js';
import {
  CONCRETE_SWITCH_EFFECTS,
  SWITCH_CATS,
  createSwitchFxState,
  cycleSwitchKeyboardTheme,
  setSwitchEffectPref,
  setSwitchPoseMode,
  stepSwitchFx,
  toggleSwitchAccessory,
  triggerCatSwitch,
} from '../src/landing-v2/cursorDemo/catSwitchFxCore.js';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const catalogSrc = read('src/landing-v2/cursorDemo/catalog.ts');
const demoSrc = read('src/landing-v2/cursorDemo/index.ts');
const demoCss = read('src/landing-v2/cursorDemo/cursorDemo.css');
const deskSrc = read('src/landing-v2/cursorDemo/desktopDesk.ts');
const deskCoreSrc = read('src/landing-v2/cursorDemo/desktopDeskCore.js');
const visitSrc = read('src/landing-v2/cursorDemo/partnerVisit.ts');
const visitCoreSrc = read('src/landing-v2/cursorDemo/partnerVisitCore.js');
const switchSrc = read('src/landing-v2/cursorDemo/catSwitchFx.ts');
const switchCoreSrc = read('src/landing-v2/cursorDemo/catSwitchFxCore.js');
const fxRuntimeSrc = read('src/landing-v2/cursorDemo/fxRuntime.ts');
const viteLandingSrc = read('vite.landing.config.ts');
const landingMainSrc = read('src/landing-v2/main.ts');
const landingStyleCss = read('src/landing-v2/style.css');
const audioSrc = read('src/landing-v2/cursorDemo/audio.ts');
const engineSrc = read('src/landing-v2/cursorDemo/purrsorEngine.js');
const homeHtml = read('momoyu-web/index.html');
const webAnalyticsSrc = read('src/analytics/webAnalytics.ts');
const gatewaySrc = read('server/gateway.cjs');
const joinMainSrc = read('src/community/joinMain.ts');
const squareMainSrc = read('src/cat-square/main.ts');
const analyticsReportSrc = read('scripts/analytics-report.mjs');

test('彻底删除廉价简笔画假猫与色块圆点，全面改用桌面端真实引擎与 fx-packs/v1', () => {
  assert.equal(
    fs.existsSync(path.join(root, 'src/landing-v2/cursorDemo/catIllustration.ts')),
    false,
    'catIllustration.ts 应已彻底删除',
  );
  assert.doesNotMatch(switchSrc, /catIllustration|drawPictureBookCat|drawMiniKeyboard|cd-sw-cat-dot/);
  assert.doesNotMatch(visitSrc, /catIllustration|drawPictureBookCat|drawMiniKeyboard/);
  assert.doesNotMatch(demoCss, /\.cd-sw-cat-dot/);

  // 换猫特效接入桌面端真实引擎 + 真猫头像 + fx-packs/v1
  assert.match(switchSrc, /KuroCatEngine/);
  assert.match(switchSrc, /HandoverComedyPlayer/);
  assert.match(switchSrc, /FxAtlasPlayer/);
  assert.match(switchSrc, /LiveCatAvatarScope/);
  assert.match(switchSrc, /loadLandingFxCatalog/);

  // 搭子串门接入真实双桌面 KuroCatEngine + GuestCatStage + fx-packs/v1 + BroadcastChannel
  assert.match(visitSrc, /KuroCatEngine/);
  assert.match(visitSrc, /GuestCatStage/);
  assert.match(visitSrc, /FxAtlasPlayer/);
  assert.match(visitSrc, /LiveCatAvatarScope/);
  assert.match(visitSrc, /BroadcastChannel/);
  assert.match(visitSrc, /coffee\.webp/);
  assert.match(visitSrc, /fish\.webp/);

  // fx-packs/v1 同域优先 + CDN 兜底 + Vite dev/preview proxy
  assert.match(fxRuntimeSrc, /\/fx-packs\/v1\//);
  assert.match(fxRuntimeSrc, /FxAssetCache/);
  assert.match(viteLandingSrc, /'\/fx-packs'/);
  assert.match(viteLandingSrc, /https:\/\/momoyu\.dianmm\.site/);
});

test('9 只贴纸小动物完整齐全，且摸摸鱼官方三猫黑米/花卷/奶盖排在最前', () => {
  const petIds = new Set(purrsorData.pets.map((p) => p.id));
  const expected = [
    ['black', '黑米'],
    ['calico', '花卷'],
    ['ragdoll', '奶盖'],
    ['orange', '橘猫'],
    ['brown-dog', '棕狗'],
    ['pug', '巴哥犬'],
    ['dachshund', '腊肠狗'],
    ['hamster', '小仓鼠'],
    ['bunny', '小灰兔'],
  ];

  const found = [...catalogSrc.matchAll(/\{\s*id:\s*'([^']+)',\s*name:\s*'([^']+)'/g)].map((m) => [
    m[1],
    m[2],
  ]);
  assert.deepEqual(found, expected);
  for (const [id] of expected) {
    assert.ok(petIds.has(id), `purrsorData 缺少小动物: ${id}`);
  }
});

test('动作与骨骼图鉴包含全部 16 个动作、八方向和 0.25x/0.5x/1x 倍速及骨骼叠加', () => {
  const clipIds = Object.keys(purrsorData.clips);
  const catalogClips = [...catalogSrc.matchAll(/\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)'/g)].map(
    (m) => m[1],
  );
  assert.equal(catalogClips.length, 16);
  for (const id of catalogClips) {
    assert.ok(clipIds.includes(id), `purrsorData.clips 缺少动作: ${id}`);
  }
  assert.match(engineSrc, /export function drawSkeleton/);
  assert.match(engineSrc, /export class YarnBall/);
  assert.match(demoSrc, /data-cd-speed="0\.25"/);
  assert.match(demoSrc, /data-cd-speed="0\.5"/);
  assert.match(demoSrc, /data-cd-speed="1"/);
  assert.match(demoSrc, /显示骨骼（Show bones）/);
  assert.match(demoSrc, /min="25" max="150" step="5" value="50"/);
});

test('图 1/2/3/4 四项冗余元素已彻底移除，同时保留默认全页试玩与 Esc/顶栏退出', () => {
  assert.doesNotMatch(demoSrc, /cursor-roam-dock/);
  assert.doesNotMatch(demoCss, /cursor-roam-dock/);

  assert.doesNotMatch(homeHtml, /id="badge"|晒工牌|<dialog/);
  assert.doesNotMatch(landingMainSrc, /showCard|makeCard|on\('badge'/);
  assert.doesNotMatch(landingStyleCss, /#badge\b|dialog::backdrop/);
  assert.equal(fs.existsSync(path.join(root, 'src/landing-v2/card.ts')), false, 'card.ts 应已彻底移除');

  assert.doesNotMatch(homeHtml, /cursor-spotlight|小猫已跟着鼠标走/);
  assert.doesNotMatch(landingStyleCss, /\.cursor-spotlight/);

  assert.doesNotMatch(homeHtml, /id="life"|装进电脑，猫就住下了|href="#life"/);
  assert.doesNotMatch(landingMainSrc, /postcards|mountScene|diaryAvatarHandles/);
  assert.doesNotMatch(landingStyleCss, /#life\b|\.diary\b/);

  assert.match(landingMainSrc, /const shouldAutoRoam\s*=/);
  assert.match(landingMainSrc, /!touch/);
  assert.match(landingMainSrc, /prefers-reduced-motion: reduce/);
  assert.match(landingMainSrc, /loadCursorDemo\(true\)/);
  assert.match(demoSrc, /if \(options\.autoRoam && webglReady\)/);
  assert.match(demoSrc, /clearStagePetLayer\(\)/);
  assert.match(demoSrc, /clearRoamPetLayer\(\)/);
  assert.match(demoSrc, /id="cd-roam-toggle"/);
  assert.match(demoSrc, /e\.key === 'Escape' && roamMode/);
});

test('迷你桌面文件夹、文件拖拽收纳、取出与清空废纸篓状态机流转正确', () => {
  const state = createInitialDeskState();
  const folders = state.items.filter((i) => i.kind === 'folder');
  const files = state.items.filter((i) => i.kind === 'file');
  const trash = state.items.find((i) => i.kind === 'trash');

  assert.ok(folders.length >= 2, '应至少包含 2 个桌面文件夹');
  assert.ok(files.length >= 2, '应至少包含 2 个可拖拽桌面文件');
  assert.ok(trash, '应包含可互动的废纸篓');

  const snacks = folders[0];
  const todoFile = files[0];
  const hit = findDropTarget(state.items, todoFile.id, snacks.nx * 800, snacks.ny * 420, 800, 420, 60);
  assert.equal(hit?.id, snacks.id);

  const beforeCount = snacks.children.length;
  const moveRes = moveFileIntoContainer(state, todoFile.id, snacks.id);
  assert.equal(moveRes.ok, true);
  assert.equal(snacks.children.length, beforeCount + 1);
  assert.equal(state.items.some((i) => i.id === todoFile.id), false);

  const popRes = popFileOutOfContainer(state, snacks.id, todoFile.id);
  assert.equal(popRes.ok, true);
  assert.equal(snacks.children.length, beforeCount);
  assert.equal(state.items.some((i) => i.id === todoFile.id), true);

  const toTrash = moveFileIntoContainer(state, todoFile.id, trash.id);
  assert.equal(toTrash.ok, true);
  const trashCountBeforeEmpty = trash.children.length;
  assert.ok(trashCountBeforeEmpty >= 3);

  const emptyRes = emptyTrashInState(state);
  assert.equal(emptyRes.emptiedCount, trashCountBeforeEmpty);
  assert.equal(trash.children.length, 0);

  const refillRes = refillTrashInState(state);
  assert.equal(refillRes.refilled, true);
  assert.ok(trash.children.length >= 2);
});

test('搭子串门试玩：请串门/派串门/递冰美式/喂猫条/捣蛋拍飞后委屈探头/15s PK/摸鱼暗号全链路正确', () => {
  assert.ok(VISIT_BREEDS.length >= 4);
  assert.equal(VISIT_SYNC_DURATION_MS, 15000);
  assert.ok(VISIT_QUICK_PHRASES.length >= 4);

  const st = createPartnerVisitState('black', 'calico');
  assert.equal(st.hostBreed, 'black');
  assert.equal(st.partnerBreed, 'calico');

  setVisitHostBreed(st, 'calico');
  assert.equal(st.hostBreed, 'calico');
  assert.notEqual(st.partnerBreed, 'calico');

  selectVisitPartner(st, 'ragdoll');
  assert.equal(st.partnerBreed, 'ragdoll');
  assert.equal(st.mode, 'visiting');
  assert.equal(st.visitCount, 1);

  triggerVisitAction(st, 'dispatch');
  assert.equal(st.direction, 'outgoing');
  assert.equal(st.mode, 'visiting');
  triggerVisitAction(st, 'invite');
  assert.equal(st.direction, 'incoming');

  triggerVisitAction(st, 'coffee');
  assert.equal(st.mode, 'coffee');
  assert.equal(st.coffeeCount, 1);
  triggerVisitAction(st, 'treat');
  assert.equal(st.mode, 'treat');
  assert.equal(st.treatCount, 1);

  const phrase = sendVisitPhrase(st, 'offwork');
  assert.equal(phrase.id, 'offwork');
  assert.equal(st.phraseCount, 1);

  // 捣蛋抢键盘 → 一爪拍飞 → 委屈探头求原谅
  assert.equal(slapMischiefCat(st).hit, false);
  triggerVisitAction(st, 'mischief');
  assert.equal(st.mischiefActive, true);
  const slapRes = slapMischiefCat(st);
  assert.equal(slapRes.hit, true);
  assert.equal(slapRes.slapCount, 1);
  assert.equal(st.mischiefActive, false);
  assert.equal(st.mode, 'slapped');
  assert.equal(st.slapPeekBack, false);
  stepPartnerVisit(st, 1700);
  assert.equal(st.slapPeekBack, true);

  // 15 秒双猫同频狂打 PK + AI 陪跑 + 胜负结算
  triggerVisitAction(st, 'sync');
  assert.equal(st.syncActive, true);
  let milestoneHit = false;
  for (let i = 0; i < 6; i++) {
    const res = hitSyncCombo(st);
    if (res.milestone) milestoneHit = true;
  }
  assert.equal(st.syncCombo, 6);
  assert.equal(st.syncBestCombo, 6);
  assert.equal(milestoneHit, true);

  stepPartnerVisit(st, 1200);
  assert.ok(st.partnerSyncScore >= 2, '搭子猫应在 PK 期间实时同步拍键涨分');

  stepPartnerVisit(st, VISIT_SYNC_DURATION_MS + 100);
  assert.equal(st.syncActive, false);
  assert.equal(st.mode, 'visiting');
  assert.ok(st.syncWinner === 'host' || st.syncWinner === 'partner' || st.syncWinner === 'tie');
});

test('换猫特效试玩：6 只真猫、全部 4 套 fx-packs/v1 真实桌面大招、真配饰、键盘主题与姿态正确', () => {
  assert.ok(SWITCH_CATS.length >= 6);
  assert.deepEqual(
    SWITCH_CATS.slice(0, 3).map((c) => c.id),
    ['black', 'calico', 'ragdoll'],
  );
  assert.deepEqual(
    CONCRETE_SWITCH_EFFECTS.map((e) => e.id),
    ['box_shove', 'pancake_drop', 'handover-flat-black-calico', 'handover-flat-ragdoll-black'],
  );

  const st = createSwitchFxState('black');
  assert.equal(st.currentCatId, 'black');
  assert.equal(st.animating, false);

  setSwitchEffectPref(st, 'box_shove');
  const sw1 = triggerCatSwitch(st, 'calico');
  assert.equal(sw1.fromCatId, 'black');
  assert.equal(sw1.toCatId, 'calico');
  assert.equal(sw1.effectId, 'box_shove');
  assert.equal(sw1.cursorAnimalId, 'calico');
  assert.equal(st.animating, true);
  assert.equal(st.switchCount, 1);

  stepSwitchFx(st, 5000);
  assert.equal(st.animating, false);
  assert.equal(st.progress, 1);
  assert.equal(st.currentCatId, 'calico');

  // 49 帧高清剧场直接点播自动匹配主角阵容
  const swTheater = triggerCatSwitch(st, undefined, 'handover-flat-ragdoll-black');
  assert.equal(swTheater.effectId, 'handover-flat-ragdoll-black');
  assert.equal(swTheater.toCatId, 'ragdoll');
  stepSwitchFx(st, 5000);

  // 随机特效不重复上一次
  setSwitchEffectPref(st, 'random');
  const sw2 = triggerCatSwitch(st, 'black', undefined, () => 0.1);
  assert.notEqual(sw2.effectId, 'handover-flat-ragdoll-black');
  assert.equal(sw2.cursorAnimalId, 'black');

  // 真实桌面配饰（墨镜/耳机/围巾）+ 机械键盘主题 + 姿态
  assert.equal(toggleSwitchAccessory(st, 'sunglasses'), true);
  assert.equal(toggleSwitchAccessory(st, 'headphones'), true);
  assert.equal(toggleSwitchAccessory(st, 'scarf'), true);
  assert.equal(cycleSwitchKeyboardTheme(st), 'matcha');
  assert.equal(cycleSwitchKeyboardTheme(st), 'dark');
  assert.equal(setSwitchPoseMode(st, 'nap'), 'nap');
  assert.equal(setSwitchPoseMode(st, 'peek'), 'peek');
  assert.equal(setSwitchPoseMode(st, 'normal'), 'normal');
});

test('去 Tab 化纵向三独立区块 + 默认收起骨骼图鉴 + Scroll-Triggered 自动演示与性能门控', () => {
  // 彻底移除顶层主 Tab 栏
  assert.doesNotMatch(demoSrc, /class="cd-tabs"|data-cd-tab=|role="tablist"/);
  assert.doesNotMatch(demoCss, /\.cd-tabs\b|\.cd-tab\b/);

  // 3 大纵向独立互动区块 + 折叠骨骼图鉴抽屉
  assert.match(demoSrc, /id="cd-section-folders"[^>]*data-cd-section="folders"/);
  assert.match(demoSrc, /id="cd-section-switch"[^>]*data-cd-section="switch"/);
  assert.match(demoSrc, /id="cd-section-visit"[^>]*data-cd-section="visit"/);
  assert.match(demoSrc, /id="cd-skeleton-drawer"[^>]*data-cd-section="skeleton"/);
  assert.match(demoSrc, /id="cd-skeleton-body" hidden/);
  assert.match(demoSrc, /aria-expanded="false"/);
  assert.match(demoSrc, /ensureLabPainter\(\)/);

  // Scroll-Triggered 滑入自动静音演练 + 滑出暂停引擎
  assert.match(demoSrc, /catSwitchFx\.triggerAutoPreview\(\)/);
  assert.match(demoSrc, /partnerVisit\.triggerAutoPreview\(\)/);
  assert.match(demoSrc, /catSwitchFx\.setActive\(entry\.isIntersecting\)/);
  assert.match(demoSrc, /partnerVisit\.setActive\(entry\.isIntersecting\)/);
  assert.match(switchSrc, /public triggerAutoPreview\(\)/);
  assert.match(switchSrc, /forceMuted:\s*true/);
  assert.match(visitSrc, /public triggerAutoPreview\(\)/);
  assert.match(visitSrc, /autoPreviewMuted\s*=\s*true/);

  // 视觉样式红线保持
  assert.match(demoCss, /\.cd-action-btn\.is-mischief\.is-alert\s*\{[^}]*background:\s*#d9381e/);
  assert.match(demoCss, /@media\s*\(max-width:\s*759px\)[\s\S]*\.cd-stage-tip\s*\{[^}]*white-space:\s*normal/);

  const forbidden = ['办公', '摸鱼工具', '老板键', '上班隐藏', '情绪应用商店'];
  const targets = [
    ['catalog.ts', catalogSrc],
    ['index.ts', demoSrc],
    ['desktopDesk.ts', deskSrc],
    ['desktopDeskCore.js', deskCoreSrc],
    ['partnerVisit.ts', visitSrc],
    ['partnerVisitCore.js', visitCoreSrc],
    ['catSwitchFx.ts', switchSrc],
    ['catSwitchFxCore.js', switchCoreSrc],
    ['fxRuntime.ts', fxRuntimeSrc],
  ];
  for (const [name, content] of targets) {
    for (const word of forbidden) {
      assert.ok(!content.includes(word), `${name} 不应出现禁用词: ${word}`);
    }
  }
  assert.ok(!homeHtml.includes('情绪应用商店'), 'index.html 严禁出现情绪应用商店');
  assert.ok(!landingMainSrc.includes('情绪应用商店'), 'main.ts 严禁出现情绪应用商店');

  assert.match(homeHtml, /id="cursor-demo"/);
  assert.match(homeHtml, /Momoyu_0\.6\.8_macos\.dmg/);
  assert.match(homeHtml, /Momoyu_0\.6\.8_windows_x64\.zip/);
  assert.match(homeHtml, /Momoyu_0\.6\.8_x64-setup\.exe/);
  assert.match(homeHtml, /data-momoyu-icp/);
  assert.doesNotMatch(audioSrc, /data:audio\/[^;]+;base64/);
});

test('全链路埋点：网关白名单、试玩归因、防高频刷爆与 20-key/1024B 严格合规', async (t) => {
  // 从 server/gateway.cjs 源码解析真实白名单集合（不强依赖 server/node_modules）
  const wlMatch = gatewaySrc.match(/WEB_ANALYTICS_ALLOWED_EVENTS\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
  assert.ok(wlMatch, 'server/gateway.cjs 缺少 WEB_ANALYTICS_ALLOWED_EVENTS');
  const gatewayWhitelist = new Set([...wlMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  const reservedRe = /^(?:ip.*|raw_?ip|client_?ip|country|province|city|__proto__|constructor|prototype)$/i;
  const addressLiteralRe = /(?:\d{1,3}\.){3}\d{1,3}|(?:[a-f\d]{0,4}:){2}/i;

  assert.ok(gatewayWhitelist.has('web_demo_action'));
  assert.match(webAnalyticsSrc, /'web_demo_action'/);
  assert.match(analyticsReportSrc, /'demoFunnel'/);
  assert.match(joinMainSrc, /initWebAnalytics\(\{\s*pagePath:\s*'\/join\/'\s*\}\)/);
  assert.match(squareMainSrc, /initWebAnalytics\(\{\s*pagePath:\s*'\/square\/'\s*\}\)/);

  // 关键埋点挂钩存在（含修复高危 #cd-cta-primary 漏报、Windows 优先 #winStore 0 蓝框、曝光、全页生命周期与首屏里程碑）
  assert.match(demoSrc, /resolveCursorDemoPrimaryCta\(isMac, document\)/);
  assert.match(demoSrc, /getElementById\('winStore'\)/);
  assert.match(demoSrc, /target:\s*'ms_store'/);
  assert.match(demoSrc, /trackDownloadClick\(primaryCta\.target, 'cursor_demo'\)/);
  assert.match(demoSrc, /trackDownloadClick\('anchor_get', 'cursor_demo'\)/);
  assert.match(demoSrc, /'section_view'/);
  assert.match(demoSrc, /'roam_auto_start'/);
  assert.match(demoSrc, /'roam_exit'/);
  assert.match(demoSrc, /'roam_reenter'/);
  assert.match(demoSrc, /'drawer_open'/);
  assert.match(demoSrc, /'action_select'/);
  assert.match(demoSrc, /'bone_select'/);
  assert.match(switchSrc, /'auto_preview'/);
  assert.match(switchSrc, /'acc_toggle'/);
  assert.match(switchSrc, /'pose_change'/);
  assert.match(switchSrc, /'kb_theme'/);
  assert.match(visitSrc, /'partner_select'/);
  assert.match(visitSrc, /'pk_start'/);
  assert.match(visitSrc, /'pk_done'/);
  assert.match(visitSrc, /'cross_tab_connect'/);
  assert.match(landingMainSrc, /'hero_key_tap'/);
  assert.match(landingMainSrc, /'hero_boss'/);

  // 运行时验证 webAnalytics 实际产出 payload 严格符合网关白名单、20 key 与 1024 B 限制
  const { outputFiles } = await esbuild({
    entryPoints: [path.join(root, 'src/analytics/webAnalytics.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
  });
  const mod = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'),
  );

  const batches = [];
  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
    else delete globalThis.navigator;
  });
  globalThis.window = Object.assign(new EventTarget(), {
    innerHeight: 900,
    innerWidth: 1440,
    scrollY: 0,
    location: {
      hostname: 'momoyu.dianmm.site',
      pathname: '/',
      search: '?utm_source=xhs&utm_medium=social&utm_campaign=v067&src=xhs_note',
    },
    setTimeout,
  });
  globalThis.document = Object.assign(new EventTarget(), {
    documentElement: { scrollHeight: 3200 },
    visibilityState: 'hidden',
    referrer: 'https://www.xiaohongshu.com/explore/123',
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0',
      platform: 'MacIntel',
      maxTouchPoints: 0,
      onLine: true,
      sendBeacon(_, blob) {
        batches.push(blob);
        return true;
      },
    },
  });

  mod.initWebAnalytics({ pagePath: '/' });
  // 未互动前下载不应携带 demo_* 字段
  mod.trackDownloadClick('mac_dmg', 'hero');
  // 曝光和自动演示不计入主动互动计数
  mod.trackDemoAction('switch', 'section_view', {}, { countAsInteraction: false });
  mod.trackDemoAction('switch', 'auto_preview', { fx: 'box_shove', mode: 'comedy_webp', auto: true }, { countAsInteraction: false });
  // 主动互动后应自动带入归因字段
  mod.trackDemoAction('folders', 'drop_folder', { animal: 'black' });
  mod.trackDemoAction('switch', 'fx_play', { cat: 'calico', fx: 'pancake_drop', mode: 'comedy_webp' });
  mod.trackDemoAction('visit', 'pk_done', { score: 42, peer: 35, winner: 'host' });
  mod.trackDownloadClick('mac_dmg', 'cursor_demo');
  mod.trackMobileCopyLink({ placement: 'hero' });

  const allEvents = (
    await Promise.all(batches.map(async (b) => JSON.parse(await b.text()).events))
  ).flat();

  for (const ev of allEvents) {
    assert.ok(gatewayWhitelist.has(ev.name), `事件不在网关白名单: ${ev.name}`);
    const entries = Object.entries(ev.props);
    assert.ok(entries.length <= 20, `事件 props 超过 20 key: ${ev.name} (${entries.length})`);
    for (const [k, v] of entries) {
      assert.ok(!reservedRe.test(k), `事件包含保留字段: ${k}`);
      assert.match(k, /^[a-zA-Z0-9_]{1,32}$/, `字段名非法: ${k}`);
      if (typeof v === 'string') {
        assert.ok(!addressLiteralRe.test(v), `字段值包含地址字面量: ${k}=${v}`);
      }
    }
    assert.ok(Buffer.byteLength(JSON.stringify(ev.props), 'utf8') <= 1024, `事件 props 超过 1024B: ${ev.name}`);
  }

  const dlEvents = allEvents.filter((e) => e.name === 'web_download_click');
  assert.equal(dlEvents.length, 2);
  assert.equal(dlEvents[0].props.demo_last_section, undefined, '互动前下载不应携带试玩归因');
  assert.equal(dlEvents[1].props.placement, 'cursor_demo');
  assert.equal(dlEvents[1].props.demo_last_section, 'visit');
  assert.equal(dlEvents[1].props.demo_sections, 'f,s,v');
  assert.equal(dlEvents[1].props.demo_actions, 3);

  const copyEv = allEvents.find((e) => e.name === 'web_mobile_copy_link');
  assert.equal(copyEv.props.demo_last_section, 'visit');
  assert.equal(copyEv.props.demo_sections, 'f,s,v');
  assert.equal(copyEv.props.demo_actions, 3);

  // 验证首触达外部 utm_source / ref_host 绝不被站内 ?src=geo_guide / ?src=seo_mac 覆盖
  const externalStored = mod.extractAttribution({
    search: '?utm_source=zhihu&utm_medium=article',
    referrer: 'https://www.zhihu.com/question/123',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0',
  });
  assert.equal(externalStored.utm_source, 'zhihu');
  assert.equal(externalStored.ref_host, 'www.zhihu.com');

  const afterInternalNav = mod.extractAttribution({
    search: '?src=geo_guide',
    referrer: 'https://lingjidan.cn/desktop-pet-guide/',
    stored: externalStored,
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0',
  });
  assert.equal(afterInternalNav.utm_source, 'zhihu', '站内 ?src=geo_guide 不得覆盖外部 utm_source');
  assert.equal(afterInternalNav.ref_host, 'www.zhihu.com');
  assert.equal(afterInternalNav.internal_src, 'geo_guide');

  const bingOrganic = mod.extractAttribution({
    search: '',
    referrer: 'https://cn.bing.com/search?q=mac+cat',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1',
  });
  assert.equal(bingOrganic.utm_source, undefined);
  assert.equal(bingOrganic.ref_host, 'cn.bing.com');

  const afterSeoMacClick = mod.extractAttribution({
    search: '?src=seo_mac',
    referrer: 'https://lingjidan.cn/mac-desktop-cat/',
    stored: bingOrganic,
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1',
  });
  assert.equal(afterSeoMacClick.utm_source, undefined, '自然搜索会话不得被站内 ?src=seo_mac 污染为 utm_source');
  assert.equal(afterSeoMacClick.ref_host, 'cn.bing.com');
  assert.equal(afterSeoMacClick.internal_src, 'seo_mac');

  const geoQcloud = mod.extractAttribution({
    search: '?src=geo_qcloud',
    referrer: 'https://cloud.tencent.com/developer/article/123',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0',
  });
  assert.equal(geoQcloud.utm_source, 'geo_qcloud');
  const afterInternalFromQcloud = mod.extractAttribution({
    search: '?src=seo_mac',
    referrer: 'https://lingjidan.cn/mac-desktop-cat/',
    stored: geoQcloud,
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0',
  });
  assert.equal(afterInternalFromQcloud.utm_source, 'geo_qcloud');
  assert.equal(afterInternalFromQcloud.internal_src, 'seo_mac');
});

test('官网多端生态入口、Homebrew 命令、站内彩蛋、隐私页扩展条款与红线合规全量校验', async (t) => {
  const privacyHtml = read('momoyu-web/privacy/index.html');
  const sitemapXml = read('momoyu-web/static/sitemap.xml');

  // 1. 三层视觉层级 + 命令行统一收进默认折叠抽屉（彻底移除顶层 #brewRow，消除 Homebrew 重复）
  assert.doesNotMatch(homeHtml, /id="brewRow"/, '#get 不应再保留独立顶层 #brewRow 抢占主视觉');
  assert.match(homeHtml, /id="downloadsPrimary"/);
  assert.match(homeHtml, /id="downloadsSecondary"/);
  assert.match(homeHtml, /<details class="cli-more" id="winCliRow">/);
  assert.doesNotMatch(homeHtml, /<details class="cli-more" id="winCliRow"[^>]*\bopen\b/, '命令行抽屉默认必须收起');
  assert.ok(homeHtml.includes('开发者命令行安装（Homebrew / Winget / Scoop）'));

  const cliDrawerMatch = homeHtml.match(/<details class="cli-more" id="winCliRow">[\s\S]*?<\/details>/);
  assert.ok(cliDrawerMatch, '必须存在完整命令行折叠抽屉');
  const cliDrawerHtml = cliDrawerMatch[0];
  assert.match(cliDrawerHtml, /id="brewCopy"/, 'Homebrew 应统一收纳进命令行折叠抽屉');
  assert.ok(cliDrawerHtml.includes('brew install --cask Baymaxxx/tap/momoyu'));
  assert.match(cliDrawerHtml, /id="macScriptCopy"/);
  assert.ok(cliDrawerHtml.includes('curl -fsSL https://lingjidan.cn/install.sh | sh'));
  assert.match(cliDrawerHtml, /id="winWingetCopy"/);
  assert.ok(cliDrawerHtml.includes('winget install 9MWJ1R4VJP6S'));
  assert.match(cliDrawerHtml, /id="scoopCopy"/);
  assert.ok(cliDrawerHtml.includes('scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu'));
  assert.ok(cliDrawerHtml.includes('scoop install momoyu/momoyu'));
  assert.match(cliDrawerHtml, /id="winScriptCopy"/);
  assert.ok(cliDrawerHtml.includes('irm https://lingjidan.cn/install.ps1 | iex'));

  assert.match(homeHtml, /id="winStore"/);
  assert.ok(homeHtml.includes('https://apps.microsoft.com/detail/9MWJ1R4VJP6S'));
  assert.ok(homeHtml.includes('Win 10/11 · 0 蓝框'));
  assert.doesNotMatch(homeHtml, /cli-status-note|PR #519476|MomoyuStudio\.Momoyu/, '面向 C 端的官网 #get 不应堆叠内部发版状态长段');
  assert.match(homeHtml, /id="winStoreApp"/);
  assert.ok(homeHtml.includes('ms-windows-store://pdp/?productid=9MWJ1R4VJP6S'));
  assert.match(landingMainSrc, /trackHomeDownload\('homebrew_copy',\s*'footer'\)/);
  assert.match(landingMainSrc, /已复制 Homebrew 命令/);
  assert.match(landingMainSrc, /trackHomeDownload\('ms_store',\s*'footer'\)/);
  assert.match(landingMainSrc, /trackHomeDownload\('winget_store_copy',\s*'footer'\)/);
  assert.match(landingMainSrc, /trackHomeDownload\('scoop_copy',\s*'footer'\)/);
  assert.match(landingMainSrc, /trackHomeDownload\('ai_install_sh',\s*'footer'\)/);
  assert.match(landingMainSrc, /trackHomeDownload\('ai_install_ps1',\s*'footer'\)/);
  assert.match(landingMainSrc, /winCliRow\.hidden = true/);

  // 2. 3 张生态卡：Chrome/Edge 插件 v1.0.0 + 微信小程序 + 微信表情包
  assert.match(homeHtml, /id="ecosystem"/);
  assert.ok(homeHtml.includes('不止电脑桌角，这些地方也能养猫'));
  assert.ok(homeHtml.includes('浏览器插件（Chrome / Edge）'));
  assert.ok(homeHtml.includes('v1.0.0'));
  assert.ok(
    homeHtml.includes('https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc'),
  );
  assert.ok(homeHtml.includes('href="./downloads/momoyu-pet-chrome-v1.0.0.zip"'));
  assert.match(homeHtml, /<details class="eco-guide" id="ecoChromeGuide">/);
  assert.ok(homeHtml.includes('国内 3 步安装说明'));
  assert.ok(homeHtml.includes('chrome://extensions'));
  assert.ok(homeHtml.includes('Edge 商店审核中 · 即将上线'));
  assert.doesNotMatch(homeHtml, /<a\b[^>]*>[^<]*Edge[^<]*商店[^<]*<\/a>/i);
  assert.doesNotMatch(homeHtml, /microsoftedge\.microsoft\.com/i);

  assert.ok(homeHtml.includes('微信小程序「桌角有只猫」'));
  assert.match(homeHtml, /id="ecoWxMiniapp"/);
  assert.match(landingMainSrc, /已复制「桌角有只猫」，打开微信搜一搜即可直达/);

  assert.ok(homeHtml.includes('微信表情包《摸摸鱼三猫日常》'));
  assert.ok(homeHtml.includes('https://w.url.cn/s/AMfpDEs'));
  assert.match(homeHtml, /id="ecoWxStickers"/);

  // 3. #tools 底部 3 枚彩蛋胶囊 + 页脚补齐 + sitemap 补录 + /tools/ 过期锚点全量修复
  assert.ok(homeHtml.includes('还有 3 个摸鱼小彩蛋：'));
  assert.match(homeHtml, /href="\.\/cat\/"[^>]*data-easter-egg="cat"/);
  assert.match(homeHtml, /href="\.\/play\/"[^>]*data-easter-egg="play"/);
  assert.match(homeHtml, /href="\.\/cat-purr-sound\/"[^>]*data-easter-egg="purr"/);
  assert.match(homeHtml, /<div class="footer-topics"[\s\S]*href="\.\/play\/"/);
  assert.match(homeHtml, /<div class="footer-topics"[\s\S]*href="\.\/cat-age-sign\/"/);
  assert.match(homeHtml, /<div class="footer-topics"[\s\S]*href="\.\/cat-purr-sound\/"/);
  assert.match(homeHtml, /<div class="footer-topics"[\s\S]*href="\.\/square\/"/);
  assert.ok(sitemapXml.includes('https://lingjidan.cn/play/'));

  const toolPages = [
    'momoyu-web/tools/index.html',
    'momoyu-web/tools/card/index.html',
    'momoyu-web/tools/copybook/index.html',
    'momoyu-web/tools/pdf/index.html',
    'momoyu-web/tools/receipt/index.html',
    'momoyu-web/tools/resume/index.html',
    'momoyu-web/tools/room/index.html',
    'momoyu-web/tools/salary/index.html',
  ];
  for (const rel of toolPages) {
    const html = read(rel);
    assert.ok(!html.includes('#desktop-cta-row'), `${rel} 不应残留过期锚点 #desktop-cta-row`);
    assert.ok(html.includes('#get'), `${rel} 应指向 #get`);
  }

  // 4. 官网隐私页同步 Chrome 扩展条款
  assert.ok(privacyHtml.includes('Momoyu - 网页桌宠、敲键盘猫咪与书签助手'));
  assert.ok(privacyHtml.includes('Momoyu - Typing Cat Desktop Pet &amp; Bookmarks'));
  for (const perm of ['activeTab', 'bookmarks', 'contextMenus', 'favicon', 'scripting', 'storage', 'tabs']) {
    assert.ok(privacyHtml.includes(perm), `privacy/index.html 缺少扩展权限说明: ${perm}`);
  }
  assert.ok(privacyHtml.includes('https://www.dianmm.site/*'));
  assert.ok(privacyHtml.includes('chrome.bookmarks'));
  assert.ok(privacyHtml.includes('验证码'));

  // 5. 红线禁用词零残留（严禁把待合并社区源 MomoyuStudio.Momoyu 写成可用命令或残留过期微软商店审核中文案）
  const bannedPatterns = [
    /办公工具/,
    /情绪应用商店/,
    /momoyu-nav/i,
    /qianyiai\/tap\/kurocat/i,
    /touristappid/i,
    /obs\.html/i,
    /android-web\.html/i,
    /winget\s+install\s+(?:(?:-e|--exact|--id)\s+)*MomoyuStudio\.Momoyu/i,
    /微软商店[^。\n]*审核中|Microsoft Store[^.\n]*审核中|微软商店[^。\n]*即将上线/i,
  ];
  for (const re of bannedPatterns) {
    assert.doesNotMatch(homeHtml, re, `index.html 命中禁用模式: ${re}`);
    assert.doesNotMatch(privacyHtml, re, `privacy/index.html 命中禁用模式: ${re}`);
  }

  // 6. 埋点运行时验证：ecosystem section 与下载目标归因 100% 符合网关白名单与限额
  const wlMatch = gatewaySrc.match(/WEB_ANALYTICS_ALLOWED_EVENTS\s*=\s*new Set\(\[([\s\S]*?)\]\)/);
  const gatewayWhitelist = new Set([...wlMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
  const { outputFiles } = await esbuild({
    entryPoints: [path.join(root, 'src/analytics/webAnalytics.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
  });
  const mod = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'),
  );

  assert.equal(
    mod.classifyDownloadTarget('https://chromewebstore.google.com/detail/bjedeojegnhpdeekmmjkihoiheoclgmc'),
    'chrome_ext_store',
  );
  assert.equal(
    mod.classifyDownloadTarget('./downloads/momoyu-pet-chrome-v1.0.0.zip'),
    'chrome_ext_zip',
  );
  assert.equal(
    mod.classifyDownloadTarget('brew install --cask Baymaxxx/tap/momoyu'),
    'homebrew_copy',
  );
  assert.equal(
    mod.classifyDownloadTarget('https://apps.microsoft.com/detail/9MWJ1R4VJP6S'),
    'ms_store',
  );
  assert.equal(
    mod.classifyDownloadTarget('ms-windows-store://pdp/?productid=9MWJ1R4VJP6S'),
    'ms_store',
  );
  assert.equal(
    mod.classifyDownloadTarget('winget install 9MWJ1R4VJP6S'),
    'winget_store_copy',
  );
  assert.equal(
    mod.classifyDownloadTarget('scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu && scoop install momoyu/momoyu'),
    'scoop_copy',
  );

  const batches = [];
  const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
    else delete globalThis.navigator;
  });
  globalThis.window = Object.assign(new EventTarget(), {
    innerHeight: 900,
    innerWidth: 1440,
    scrollY: 0,
    location: { hostname: 'lingjidan.cn', pathname: '/', search: '' },
    setTimeout,
  });
  globalThis.document = Object.assign(new EventTarget(), {
    documentElement: { scrollHeight: 3600 },
    visibilityState: 'hidden',
    referrer: '',
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126.0',
      platform: 'MacIntel',
      maxTouchPoints: 0,
      onLine: true,
      sendBeacon(_, blob) {
        batches.push(blob);
        return true;
      },
    },
  });

  mod.initWebAnalytics({ pagePath: '/' });
  mod.trackDemoAction('ecosystem', 'easter_egg_click', { detail: 'play' });
  mod.trackDemoAction('ecosystem', 'wx_miniapp_copy');
  mod.trackDemoAction('ecosystem', 'wx_stickers_click');
  mod.trackDownloadClick('homebrew_copy', 'footer');
  mod.trackDownloadClick('ms_store', 'footer');
  mod.trackDownloadClick('winget_store_copy', 'footer');
  mod.trackDownloadClick('scoop_copy', 'footer');
  mod.trackDownloadClick('chrome_ext_store', 'ecosystem');
  mod.trackDownloadClick('chrome_ext_zip', 'ecosystem');

  const allEvents = (
    await Promise.all(batches.map(async (b) => JSON.parse(await b.text()).events))
  ).flat();

  for (const ev of allEvents) {
    assert.ok(gatewayWhitelist.has(ev.name), `事件不在白名单: ${ev.name}`);
    assert.ok(Object.keys(ev.props).length <= 20, `事件超过 20 key: ${ev.name}`);
    assert.ok(Buffer.byteLength(JSON.stringify(ev.props), 'utf8') <= 1024, `事件超过 1024B: ${ev.name}`);
  }
  const targets = allEvents.filter((e) => e.name === 'web_download_click').map((e) => e.props.target);
  assert.deepEqual(targets, [
    'homebrew_copy',
    'ms_store',
    'winget_store_copy',
    'scoop_copy',
    'chrome_ext_store',
    'chrome_ext_zip',
  ]);
  const ecoActions = allEvents
    .filter((e) => e.name === 'web_demo_action' && e.props.section === 'ecosystem')
    .map((e) => e.props.action);
  assert.deepEqual(ecoActions, ['easter_egg_click', 'wx_miniapp_copy', 'wx_stickers_click']);
});
