#!/usr/bin/env node
/**
 * 专项单测：《海边贝壳盲盒 + 3 合 1 熔炉 + 三猫周阵营 + 网关聚合防注入 + 配饰池热插拔与同步脚本》
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { syncShellLootAssets, inspectPngTransparency } from './sync-shell-loot-assets.mjs';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');
const gateway = require(path.join(repoRoot, 'server/gateway.cjs'));

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    loader: { '.png': 'text', '.webp': 'text' },
    plugins: [
      {
        name: 'stub-tauri-and-assets',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {};',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

function installLocalStorageMock() {
  const map = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
      clear: () => map.clear(),
    },
  };
  return map;
}

test('海边贝壳盲盒：4 档概率分布、15 抽史诗保底、50 抽传说保底', async () => {
  installLocalStorageMock();
  const mod = await loadTsModule('src/social/soloRewards.ts');
  const now = new Date('2026-12-15T10:00:00Z');

  // 1) 精确验证 15 抽史诗硬保底与 50 抽传说硬保底（始终 roll 0.99 普通区）
  const s = mod.defaultSoloRewardsState(now);
  for (let i = 0; i < 50; i += 1) {
    mod.recordCoTypingGiftInState(s, now);
  }
  const alwaysCommonRng = () => 0.99;
  const rarities = [];
  for (let i = 1; i <= 50; i += 1) {
    const r = mod.openGiftBoxInState(s, undefined, now, mod.BUILTIN_SHELL_LOOT_POOL, alwaysCommonRng);
    assert.equal(r.opened, true);
    rarities.push(r.rarity);
    if (i === 15) {
      assert.equal(r.rarity, 'epic', '第 15 抽必须触发史诗硬保底');
      assert.equal(r.pityTriggered, 'epic');
    }
    if (i === 30) {
      assert.equal(r.rarity, 'epic', '第 30 抽必须再次触发史诗硬保底');
    }
    if (i === 50) {
      assert.equal(r.rarity, 'legendary', '第 50 抽必须触发传说硬保底');
      assert.equal(r.pityTriggered, 'legendary');
      assert.equal(s.pityLegendary, 0);
      assert.equal(s.pityEpic, 0);
    }
  }
  assert.equal(rarities.filter((r) => r === 'legendary').length, 1);

  // 2) 蒙特卡洛检验无保底自然权重（72% / 22% / 5.5% / 0.5%）
  let seed = 1337;
  const seededRng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
  const N = 10000;
  for (let i = 0; i < N; i += 1) {
    const st = mod.defaultSoloRewardsState(now);
    mod.recordCoTypingGiftInState(st, now);
    const r = mod.openGiftBoxInState(st, undefined, now, mod.BUILTIN_SHELL_LOOT_POOL, seededRng);
    counts[r.rarity] += 1;
  }
  assert.ok(counts.common / N > 0.69 && counts.common / N < 0.75, `common rate ${counts.common / N}`);
  assert.ok(counts.rare / N > 0.19 && counts.rare / N < 0.25, `rare rate ${counts.rare / N}`);
  assert.ok(counts.epic / N > 0.04 && counts.epic / N < 0.075, `epic rate ${counts.epic / N}`);
  assert.ok(counts.legendary / N > 0.001 && counts.legendary / N < 0.012, `legendary rate ${counts.legendary / N}`);
});

test('海边贝壳盲盒：重复自动转碎片 + 3 合 1 贝壳熔炉（75% 未拥有史诗 / 25% 传说）+ 兜底', async () => {
  installLocalStorageMock();
  const mod = await loadTsModule('src/social/soloRewards.ts');
  const now = new Date('2026-12-15T10:00:00Z');
  const s = mod.defaultSoloRewardsState(now);

  // 预填所有普通配饰为已拥有，抽普通必转碎片 +1
  const commons = mod.BUILTIN_SHELL_LOOT_POOL.filter((i) => i.rarity === 'common');
  s.unlockedIds = commons.map((i) => i.id);
  for (let i = 0; i < 3; i += 1) mod.recordCoTypingGiftInState(s, now);

  const batch = mod.openAllGiftBoxesInState(s, now, mod.BUILTIN_SHELL_LOOT_POOL, () => 0.9);
  assert.equal(batch.length, 3);
  assert.ok(batch.every((r) => r.isDuplicate && r.shardsAwarded === 1));
  assert.equal(s.shellShards, 3);

  // 熔炉 roll >= 0.25 -> 75% 必出未拥有史诗
  const smeltEpic = mod.smeltShellShardsInState(s, now, mod.BUILTIN_SHELL_LOOT_POOL, () => 0.5);
  assert.equal(smeltEpic.smelted, true);
  assert.equal(smeltEpic.shardsSpent, 3);
  assert.equal(smeltEpic.rarity, 'epic');
  assert.equal(smeltEpic.isDuplicate, false);
  assert.equal(s.shellShards, 0);

  // 再给 3 碎片，roll < 0.25 -> 25% 直出传说
  s.shellShards = 3;
  const smeltLeg = mod.smeltShellShardsInState(s, now, mod.BUILTIN_SHELL_LOOT_POOL, () => 0.1);
  assert.equal(smeltLeg.smelted, true);
  assert.equal(smeltLeg.rarity, 'legendary');
  assert.equal(smeltLeg.isDuplicate, false);

  // 全部传说都已拥有时，roll 传说顺延未拥有史诗
  const legs = mod.BUILTIN_SHELL_LOOT_POOL.filter((i) => i.rarity === 'legendary').map((i) => i.id);
  s.unlockedIds = Array.from(new Set([...s.unlockedIds, ...legs]));
  s.shellShards = 3;
  const smeltFallback = mod.smeltShellShardsInState(s, now, mod.BUILTIN_SHELL_LOOT_POOL, () => 0.05);
  assert.equal(smeltFallback.smelted, true);
  assert.equal(smeltFallback.rarity, 'epic');
  assert.equal(smeltFallback.isDuplicate, false);
});

test('纯爱猫口径清零、禁猫种清零与桌面活猫绝对静默源码静态检查', () => {
  const soloSrc = fs.readFileSync(path.join(repoRoot, 'src/social/soloRewards.ts'), 'utf8');
  assert.doesNotMatch(soloSrc, /recordDailyToolboxGiftInState|recordPomodoroGiftInState|首用工坊|番茄专注|工具箱/);
  assert.doesNotMatch(soloSrc, /shortLabel.*desktop pill/);

  const mainSrc = fs.readFileSync(path.join(repoRoot, 'src/main.ts'), 'utf8');
  assert.doesNotMatch(mainSrc, /desktopDropzoneGiftCtrl\?\.showGiftBox\(/, 'src/main.ts 严禁调用桌面礼盒弹窗');

  const dropzoneSrc = fs.readFileSync(path.join(repoRoot, 'src/plugins/dropzoneHost.ts'), 'utf8');
  assert.doesNotMatch(dropzoneSrc, /if\s*\(ev\.payload\?\.id\)\s*showGiftBox/, 'dropzoneHost 严禁响应事件弹桌面礼盒');

  const menuHtml = fs.readFileSync(path.join(repoRoot, 'menu.html'), 'utf8');
  assert.doesNotMatch(menuHtml, /文件 0 字节上传|摸摸鱼 · 布偶猫/);

  const compSrc = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');
  assert.doesNotMatch(compSrc, /办公文件 0 字节上传/);
  const quickBreedsSlice = compSrc.slice(compSrc.indexOf('const quickBreeds'), compSrc.indexOf('const quickBreeds') + 500);
  assert.doesNotMatch(quickBreedsSlice, /大橘|暹罗/, 'quickBreeds 严禁出现禁猫种');

  const catHtml = fs.readFileSync(path.join(repoRoot, 'momoyu-web/cat/index.html'), 'utf8');
  assert.doesNotMatch(catHtml, /免费开源|Canvas/);

  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'src/assets/shell-loot/manifest.json'), 'utf8'));
  assert.equal(manifest.items.length, 30, '内置配饰池必须为 30 件全量透明配饰');
  assert.ok(manifest.items.every((i) => typeof i.imageUrl === 'string' && i.imageUrl.length > 0), '每件配饰均须有真实透明图');
});

test('配饰池热插拔：Layer A HotContentPack.pluginData.shellLootPool 动态扩池', async () => {
  const poolMod = await loadTsModule('src/social/shellLootPool.ts');
  const baseCount = poolMod.BUILTIN_SHELL_LOOT_POOL.length;
  assert.ok(baseCount >= 14);
  const merged = poolMod.resolveShellLootPool({
    version: '2026.12.15',
    pluginData: {
      shellLootPool: {
        items: [
          {
            id: 'custom-star-shell',
            name: '星辰贝壳发冠',
            rarity: 'legendary',
            slot: 'headTop',
            imageUrl: 'https://momoyu.dianmm.site/shell-loot/star.png',
            badgeText: '星辰贝壳',
          },
          { id: 'bad id with spaces', name: '非法', rarity: 'epic', slot: 'badge' },
        ],
      },
    },
  });
  assert.equal(merged.length, baseCount + 1);
  const added = merged.find((i) => i.id === 'custom-star-shell');
  assert.ok(added);
  assert.equal(added.rarity, 'legendary');
});

test('server/gateway.cjs：faction_weekly_tick 严格白名单校验、防刷与三猫排名聚合', () => {
  const store = gateway.createFactionWeeklyStore();

  // 非法 faction / 非法 weekKey / 超上限 delta / 多余隐私字段均被拒绝
  assert.equal(store.applyTick({ faction: 'dog', delta: 1000, weekKey: '2026-W51' }).ok, false);
  assert.equal(store.applyTick({ faction: 'black', delta: 5001, weekKey: '2026-W51' }).ok, false);
  assert.equal(store.applyTick({ faction: 'black', delta: -10, weekKey: '2026-W51' }).ok, false);
  assert.equal(store.applyTick({ faction: 'black', delta: 1000, weekKey: '2026-W99' }).ok, false);
  assert.equal(
    store.applyTick({ faction: 'black', delta: 1000, weekKey: '2026-W51', appName: 'Slack' }).ok,
    false,
    '必须拒绝额外隐私字段',
  );
  assert.equal(
    store.applyTick({ faction: 'black', delta: 1000, weekKey: '2026-W51', keystrokes: 'abc' }).ok,
    false,
  );

  // 合法聚合
  const r1 = store.applyTick({ faction: 'calico', delta: 3000, weekKey: '2026-W51' });
  assert.equal(r1.ok, true);
  store.applyTick({ faction: 'black', delta: 2000, weekKey: '2026-W51' });
  const r3 = store.applyTick({ faction: 'ragdoll', delta: 5000, weekKey: '2026-W51' });
  assert.equal(r3.ok, true);
  assert.equal(r3.data.totalKeys, 10000);
  assert.equal(r3.data.leader, 'ragdoll');
  assert.equal(r3.data.factions[0].id, 'ragdoll');
  assert.equal(r3.data.factions[0].sharePct, 50);
  assert.equal(r3.data.factions[0].rank, 1);
  assert.equal(r3.data.factions[1].id, 'calico');
  assert.equal(r3.data.factions[2].id, 'black');
});

test('sync-shell-loot-assets.mjs：缺目录回退内置池 + 临时目录 RGBA 校验与拒收非透明 PNG', () => {
  // 1) 目录不存在时优雅回退
  const missingDir = path.join(os.tmpdir(), `momoyu-missing-loot-${Date.now()}`);
  const fallback = syncShellLootAssets({ sourceDir: missingDir, dryRun: true });
  assert.equal(fallback.status, 'fallback-builtin');
  assert.ok(fallback.totalItems >= 14);
  assert.ok(fallback.builtinChecks.every((c) => c.valid && c.hasAlpha));

  // 2) 校验内置两张 Seedream 5.5 透明 PNG
  const crownInfo = inspectPngTransparency(path.join(repoRoot, 'src/assets/shell-loot/seedream55_shell_crown.png'));
  assert.equal(crownInfo.valid, true);
  assert.equal(crownInfo.hasAlpha, true);

  // 3) 临时目录测试：1 张真透明 PNG + 1 张非 PNG 垃圾文件
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-sync-test-'));
  const srcTmp = path.join(tmpRoot, 'incoming');
  const dstSrc = path.join(tmpRoot, 'dst-src');
  const dstPub = path.join(tmpRoot, 'dst-pub');
  fs.mkdirSync(srcTmp, { recursive: true });
  fs.mkdirSync(dstSrc, { recursive: true });
  fs.copyFileSync(
    path.join(repoRoot, 'src/assets/shell-loot/seedream55_shell_crown.png'),
    path.join(srcTmp, 'star_coral_crown.png'),
  );
  fs.writeFileSync(path.join(srcTmp, 'bad_fake.png'), 'not a png');
  const synced = syncShellLootAssets({
    sourceDir: srcTmp,
    srcLootDir: dstSrc,
    publicLootDir: dstPub,
    dryRun: false,
  });
  assert.equal(synced.status, 'synced');
  assert.equal(synced.syncedCount, 1);
  assert.equal(synced.rejected.length, 1);
  assert.equal(fs.existsSync(path.join(dstPub, 'star_coral_crown.png')), true);
  assert.equal(fs.existsSync(path.join(dstSrc, 'manifest.json')), true);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});
