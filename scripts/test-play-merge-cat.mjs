#!/usr/bin/env node
/**
 * 《合成大摸鱼》纯 Node 零 DOM 核心单测套件
 * 验证：
 * 1. core/ 目录源码零 DOM 全局对象引用（window / document / HTMLElement / Image）
 * 2. 8 阶合成链与三猫唯一官方定名（黑米 / 花卷 / 奶盖）及 0 办公工具禁词
 * 3. 2D 物理碰撞合并升级（含 6+6 -> 7 阶奶盖触发兑换码掉落、7+7 -> 8 阶海边大猫皇）
 * 4. 离线 6 位海边配饰兑换码生成与校验（含篡改检测）
 * 5. 微信小游戏 dist-core CJS 产物可在无 DOM 环境下直接 require 运行
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const coreDir = path.join(repoRoot, 'src/play-merge-cat/core');

// 1. 静态检查 core/ 零 DOM 依赖与 0 办公工具禁词
const FORBIDDEN_DOM = [/\bwindow\b/, /\bdocument\b/, /\bHTMLElement\b/, /\bnew\s+Image\b/];
const FORBIDDEN_OFFICE_WORDS = ['办公', '效率', '压图', 'PDF', '生产力', '工具箱'];

const coreFiles = fs.readdirSync(coreDir).filter((f) => f.endsWith('.ts'));
assert.ok(coreFiles.length >= 8, `Expected >=8 core ts files, got ${coreFiles.length}`);

for (const file of coreFiles) {
  const text = fs.readFileSync(path.join(coreDir, file), 'utf8');
  // 去掉注释再检测 DOM 引用，允许注释里说明“零 DOM”
  const codeOnly = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const re of FORBIDDEN_DOM) {
    assert.ok(!re.test(codeOnly), `Forbidden DOM reference ${re} found in core/${file}`);
  }
  for (const word of FORBIDDEN_OFFICE_WORDS) {
    assert.ok(!text.includes(word), `Forbidden office word "${word}" found in core/${file}`);
  }
}

// 2. 通过构建后的 wechat-game/dist-core/index.js 在纯 Node 无 DOM 环境运行核心逻辑
const distCorePath = path.join(repoRoot, 'wechat-game/dist-core/index.js');
assert.ok(fs.existsSync(distCorePath), 'Missing wechat-game/dist-core/index.js (run build:wechat-game first)');
const require = createRequire(import.meta.url);
const core = require(distCorePath);

assert.equal(core.MERGE_TIERS.length, 8, 'Must have exactly 8 tiers');
assert.deepEqual(
  core.MERGE_TIERS.map((t) => t.name),
  ['小鱼干', '毛线球', '机械键帽', '快递纸箱', '黑米', '花卷', '奶盖', '海边大猫皇'],
  'Tier names must strictly match official spec & Black/Calico/Ragdoll names',
);

// 3. 验证离线 6 位配饰兑换码生成与防伪校验
for (const accId of ['sunglasses', 'shell-clip', 'mini-ring']) {
  const info = core.generateRedeemCode({
    triggerTier: 7,
    triggerTierName: '奶盖',
    accessoryId: accId,
    rng: () => 0.42,
  });
  assert.equal(info.code.length, 6, 'Redeem code must be 6 chars');
  const verified = core.verifyRedeemCode(info.code);
  assert.equal(verified.valid, true, `Code ${info.code} should verify valid`);
  assert.equal(verified.accessoryId, accId);

  // 篡改最后一位必须校验失败
  const tampered = info.code.slice(0, 5) + (info.code[5] === 'A' ? 'B' : 'A');
  const bad = core.verifyRedeemCode(tampered);
  assert.equal(bad.valid, false, `Tampered code ${tampered} must fail verification`);
}

// 4. 验证物理引擎与合并升级（6 阶花卷 + 6 阶花卷 -> 7 阶奶盖，掉落兑换码；7+7 -> 8 阶海边大猫皇）
const playedSounds = [];
const mockSound = {
  play(effect) {
    playedSounds.push(effect);
  },
  setMuted() {},
  isMuted() {
    return false;
  },
};

const engine = new core.MergeCatEngine({
  sound: mockSound,
  rng: () => 0.3,
});

// 放入两只相邻的 6 阶「花卷」触发真实碰撞合并 -> 7 阶「奶盖」
engine.spawnTierAt(6, 180, 440, { vx: 40, vy: 0 });
engine.spawnTierAt(6, 250, 440, { vx: -40, vy: 0 });

let mergedTo7 = false;
for (let i = 0; i < 60; i++) {
  const evts = engine.step(1 / 60);
  if (evts.some((e) => e.tier === 7)) {
    mergedTo7 = true;
    break;
  }
}
assert.equal(mergedTo7, true, 'Two tier-6 花卷 should collide and merge into tier-7 奶盖');
const snap7 = engine.getSnapshot();
assert.equal(snap7.maxTier, 7);
assert.equal(snap7.maxTierName, '奶盖');
assert.ok(snap7.redeemCode, 'First tier-7 奶盖 merge must drop a 6-char redeem code');
assert.equal(core.verifyRedeemCode(snap7.redeemCode.code).valid, true);
assert.ok(playedSounds.includes('purr'), 'Tier-7 奶盖 merge should trigger purr sound');

// 再放一只 7 阶「奶盖」触发合并 -> 8 阶「海边大猫皇」
const existing7 = engine.bodies.find((b) => b.tier === 7);
assert.ok(existing7, 'Tier-7 body should exist');
engine.spawnTierAt(7, existing7.x + 80, existing7.y - 40, { vx: -60, vy: 0 });

let mergedTo8 = false;
for (let i = 0; i < 80; i++) {
  const evts = engine.step(1 / 60);
  if (evts.some((e) => e.tier === 8)) {
    mergedTo8 = true;
    break;
  }
}
assert.equal(mergedTo8, true, 'Two tier-7 奶盖 should merge into tier-8 海边大猫皇');
const snap8 = engine.getSnapshot();
assert.equal(snap8.maxTier, 8);
assert.equal(snap8.maxTierName, '海边大猫皇');
assert.ok(playedSounds.includes('fanfare'), 'Tier-8 海边大猫皇 should trigger fanfare sound');
assert.ok(snap8.score > snap7.score, 'Score should increase after tier-8 merge');

// 5. 验证溢出宽限倒计时 -> 自动触发 Game Over
engine.reset();
engine.spawnTierAt(5, 210, 120, { spawnGrace: 0 });
// 把它卡在高位模拟堆满（用静态高堆球托住）
engine.spawnTierAt(8, 210, 452, { spawnGrace: 0 });
engine.spawnTierAt(7, 210, 274, { spawnGrace: 0 });
for (let i = 0; i < 200 && engine.phase === 'playing'; i++) {
  engine.step(1 / 60);
}
assert.equal(engine.phase, 'gameover', 'Overflow above danger line past grace duration should trigger gameover');

console.log('PASS test-play-merge-cat: zero-DOM core, 8 tiers (黑米/花卷/奶盖), physics merges, redeemCode, overflow');
