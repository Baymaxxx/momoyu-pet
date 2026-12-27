#!/usr/bin/env node
/**
 * 官网核心试玩台（桌面文件夹 / 搭子串门 / 换猫特效 / 动作图鉴）真实引擎与合规专项单测（纯 Node）
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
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

test('试玩台四模式完整接入且严守文案与合规红线', () => {
  assert.match(demoSrc, /data-cd-tab="playground"/);
  assert.match(demoSrc, /data-cd-tab="visit"/);
  assert.match(demoSrc, /data-cd-tab="switch"/);
  assert.match(demoSrc, /data-cd-tab="skeleton"/);
  assert.doesNotMatch(demoCss, /\.cd-tab\s*\{[^}]*transition:[^;]*background/);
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
  assert.match(homeHtml, /Momoyu_0\.6\.7_macos\.dmg/);
  assert.match(homeHtml, /Momoyu_0\.6\.7_windows_x64\.zip/);
  assert.match(homeHtml, /Momoyu_0\.6\.7_x64-setup\.exe/);
  assert.match(homeHtml, /data-momoyu-icp/);
  assert.doesNotMatch(audioSrc, /data:audio\/[^;]+;base64/);
});
