#!/usr/bin/env node
/**
 * 官网「全局小动物光标 · 在线实时试玩台」专项单测（纯 Node，不启动任何浏览器）
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { data as purrsorData } from '../src/landing-v2/cursorDemo/purrsorData.js';

const root = path.resolve(import.meta.dirname, '..');
const catalogSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/catalog.ts'), 'utf8');
const demoSrc = fs.readFileSync(path.join(root, 'src/landing-v2/cursorDemo/index.ts'), 'utf8');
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

test('试玩台与首屏亮点入口严守 100% 纯情绪价值文案红线，且对齐 v0.6.6 与相对三源下载', () => {
  const forbidden = ['办公', '摸鱼工具', '老板键', '上班隐藏'];
  for (const word of forbidden) {
    assert.ok(!catalogSrc.includes(word), `catalog.ts 不应出现禁用词: ${word}`);
    assert.ok(!demoSrc.includes(word), `cursorDemo/index.ts 不应出现禁用词: ${word}`);
  }
  const spotlightMatch = homeHtml.match(/<a class="cursor-spotlight"[\s\S]*?<\/a>/);
  assert.ok(spotlightMatch, '首屏缺少 cursor-spotlight 入口');
  for (const word of forbidden) {
    assert.ok(!spotlightMatch[0].includes(word), `首屏亮点入口不应出现禁用词: ${word}`);
  }
  assert.match(homeHtml, /id="cursor-demo"/);
  assert.match(homeHtml, /Momoyu_0\.6\.6_macos\.dmg/);
  assert.match(homeHtml, /Momoyu_0\.6\.6_windows_x64\.zip/);
  assert.match(homeHtml, /Momoyu_0\.6\.6_x64-setup\.exe/);
  assert.match(homeHtml, /data-momoyu-icp/);
  assert.doesNotMatch(audioSrc, /data:audio\/[^;]+;base64/);
});
