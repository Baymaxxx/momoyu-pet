#!/usr/bin/env node
/**
 * 官网「全局小动物光标 · 在线实时试玩台」与迷你桌面文件夹互动专项单测（纯 Node，不启动任何浏览器）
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

const root = path.resolve(import.meta.dirname, '..');
const catalogSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/catalog.ts'), 'utf8');
const demoSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/index.ts'), 'utf8');
const demoCss = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/cursorDemo.css'), 'utf8');
const deskSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/desktopDesk.ts'), 'utf8');
const deskCoreSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/desktopDeskCore.js'), 'utf8');
const landingMainSrc = fs.readFileSync(path.join(root, 'src/landing-v2/main.ts'), 'utf8');
const audioSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/audio.ts'), 'utf8');
const engineSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/purrsorEngine.js'), 'utf8');
const homeHtml = fs.readFileSync(path.join(root, 'momoyu-web/index.html'), 'utf8');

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

test('官网默认开启全页试玩、具备移动端与减少动效保护，且浮钮层级与舞台分离不遮挡猫咪', () => {
  assert.match(landingMainSrc, /const shouldAutoRoam\s*=/);
  assert.match(landingMainSrc, /!touch/);
  assert.match(landingMainSrc, /prefers-reduced-motion: reduce/);
  assert.match(landingMainSrc, /loadCursorDemo\(true\)/);

  assert.match(demoSrc, /if \(options\.autoRoam && webglReady\)/);
  assert.match(demoSrc, /clearStagePetLayer\(\)/);
  assert.match(demoSrc, /clearRoamPetLayer\(\)/);
  assert.match(demoSrc, /class="cd-stage-bar"/);
  assert.match(demoSrc, /cursor-roam-dock/);
  assert.match(demoSrc, /e\.key === 'Escape' && roamMode/);

  const roamLayerZ = Number(demoCss.match(/\.cursor-roam-layer\s*\{[\s\S]*?z-index:\s*(\d+)/)?.[1]);
  const roamDockZ = Number(demoCss.match(/\.cursor-roam-dock\s*\{[\s\S]*?z-index:\s*(\d+)/)?.[1]);
  assert.ok(roamLayerZ > roamDockZ, `roamLayer (${roamLayerZ}) 必须高于 roamDock (${roamDockZ}) 避免遮挡小猫`);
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

test('试玩台与首屏亮点入口严守纯情绪价值文案红线，且对齐 v0.6.7 与相对三源下载', () => {
  const forbidden = ['办公', '摸鱼工具', '老板键', '上班隐藏', '情绪应用商店'];
  for (const word of forbidden) {
    assert.ok(!catalogSrc.includes(word), `catalog.ts 不应出现禁用词: ${word}`);
    assert.ok(!demoSrc.includes(word), `cursorDemo/index.ts 不应出现禁用词: ${word}`);
    assert.ok(!deskSrc.includes(word), `desktopDesk.ts 不应出现禁用词: ${word}`);
    assert.ok(!deskCoreSrc.includes(word), `desktopDeskCore.js 不应出现禁用词: ${word}`);
  }
  const spotlightMatch = homeHtml.match(/<a class="cursor-spotlight"[\s\S]*?<\/a>/);
  assert.ok(spotlightMatch, '首屏缺少 cursor-spotlight 入口');
  for (const word of forbidden) {
    assert.ok(!spotlightMatch[0].includes(word), `首屏亮点入口不应出现禁用词: ${word}`);
  }
  assert.match(homeHtml, /id="cursor-demo"/);
  assert.match(homeHtml, /Momoyu_0\.6\.7_macos\.dmg/);
  assert.match(homeHtml, /Momoyu_0\.6\.7_windows_x64\.zip/);
  assert.match(homeHtml, /Momoyu_0\.6\.7_x64-setup\.exe/);
  assert.match(homeHtml, /data-momoyu-icp/);
  assert.doesNotMatch(audioSrc, /data:audio\/[^;]+;base64/);
});
