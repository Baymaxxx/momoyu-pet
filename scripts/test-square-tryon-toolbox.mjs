#!/usr/bin/env node
/**
 * Unit & integration tests for:
 * - src/social/squareTryOn.ts (baseline locking across A->B->C try-ons, Tauri IPC & browser preview restore,
 *   isolated plaza-square-tryon-2d slot never overwriting momoyu-custom-cat-2d, deskProp overlay, external breed clear)
 * - src/social/catSquareData.ts (extractSquareLookTags across all 12 official showcase cats & plain fallback)
 * - src/social/companionSquareView.ts (3-tab->toolbox subpage header, 96x96 stage, persistent try-on bar, zero localStorage)
 * - scripts/local-real-app-preview.mjs (--dry-run & --clean isolated QA slot + all rollout features at 100%)
 * - Safari 13-15 syntax compatibility & 3-tab / zero blind-box guards.
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    banner: { js: 'globalThis.__viteGlobStub = () => ({});' },
    define: { 'import.meta.glob': 'globalThis.__viteGlobStub' },
    loader: { '.webp': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl', '.mp3': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub-tauri',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-tauri' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {};',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

function createMemoryStorage() {
  const map = new Map();
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('squareTryOn: consecutive try-ons A -> B -> C preserve original baseline and isolate slot from momoyu-custom-cat-2d', async () => {
  const tryOn = await loadTsModule('src/social/squareTryOn.ts');
  const sqData = await loadTsModule('src/social/catSquareData.ts');
  const catIcons = await loadTsModule('src/social/catIcons.ts');

  assert.equal(tryOn.SQUARE_TRYON_BASE_ID, 'plaza-square-tryon');
  assert.equal(tryOn.SQUARE_TRYON_SKIN_ID, 'plaza-square-tryon-2d');
  assert.equal(tryOn.SQUARE_TRYON_STATE_KEY, 'momoyu_square_tryon_state_v1');
  assert.equal(tryOn.SQUARE_TRYON_DESKPROP_KEY, 'momoyu_square_tryon_deskprop_v1');
  assert.equal(tryOn.SQUARE_TRYON_OVERLAY_EVENT, 'momoyu-square-tryon-overlay');
  assert.equal(catIcons.isCustomCatId(tryOn.SQUARE_TRYON_SKIN_ID), true);
  assert.notEqual(tryOn.SQUARE_TRYON_SKIN_ID, catIcons.CUSTOM_CAT_ID);

  const storage = createMemoryStorage();
  const cardA = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-07'); // 蓝莓布偶 (folded + heterochromia + beret)
  const cardB = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-03'); // 煤球工友 (monday-coffee)
  const cardC = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-02'); // 奶糖三花 (friday-shades)
  assert.ok(cardA && cardB && cardC);

  // Verify buildSquareTryOnSkinPayload never overwrites momoyu-custom-cat-2d and preserves rich skin traits
  const payloadA = tryOn.buildSquareTryOnSkinPayload(cardA);
  assert.equal(payloadA.id, 'plaza-square-tryon');
  assert.equal(payloadA.skin.id, 'plaza-square-tryon-2d');
  assert.notEqual(payloadA.skin.id, 'momoyu-custom-cat-2d');
  assert.equal(payloadA.skin.builtin, false);
  assert.equal(payloadA.preferredMode, '2d');
  assert.deepEqual(payloadA.dimensions, ['2d']);
  assert.equal(payloadA.skin.earShape, 'folded');
  assert.equal(payloadA.skin.rightEyeColorTop, '#c27a1a');
  assert.equal(payloadA.accessories.headTop, 'beret');

  // Original user cat is their own custom cat with crown + bell-collar
  const originalBaseline = {
    catBreed: 'momoyu-custom-cat-2d',
    loadout: {
      headTop: 'crown',
      face: null,
      neck: 'bell-collar',
      deskProp: null,
      headset: true,
    },
    deskProp: null,
  };

  // Try-on Cat A (locks originalBaseline)
  const stateA = tryOn.beginOrUpdateTryOnState(originalBaseline, cardA, { storage, now: 1700000001000 });
  assert.equal(stateA.activeCardId, 'official-07');
  assert.equal(stateA.baseline.catBreed, 'momoyu-custom-cat-2d');
  assert.equal(stateA.baseline.loadout.headTop, 'crown');
  assert.equal(stateA.baseline.loadout.neck, 'bell-collar');
  assert.equal(stateA.baseline.loadout.headset, true);
  assert.equal(stateA.startedAt, 1700000001000);

  // Try-on Cat B (must NOT overwrite originalBaseline!)
  const stateB = tryOn.beginOrUpdateTryOnState(
    {
      catBreed: 'plaza-square-tryon-2d',
      loadout: payloadA.accessories,
      deskProp: null,
    },
    cardB,
    { storage, now: 1700000005000 },
  );
  assert.equal(stateB.activeCardId, 'official-03');
  assert.equal(stateB.activeCardName, cardB.displayName);
  assert.equal(stateB.baseline.catBreed, 'momoyu-custom-cat-2d');
  assert.equal(stateB.baseline.loadout.headTop, 'crown');
  assert.equal(stateB.startedAt, 1700000001000);

  // Try-on Cat C (still preserves originalBaseline!)
  const stateC = tryOn.beginOrUpdateTryOnState(
    {
      catBreed: 'black',
      loadout: { headTop: null, face: null, neck: null, deskProp: 'monday-coffee', headset: false },
      deskProp: 'monday-coffee',
    },
    cardC,
    { storage, now: 1700000009000 },
  );
  assert.equal(stateC.activeCardId, 'official-02');
  assert.equal(stateC.baseline.catBreed, 'momoyu-custom-cat-2d');
  assert.equal(stateC.baseline.loadout.headTop, 'crown');
  assert.equal(stateC.baseline.loadout.neck, 'bell-collar');

  const persisted = tryOn.loadSquareTryOnState(storage);
  assert.ok(persisted);
  assert.equal(persisted.activeCardId, 'official-02');
  assert.equal(persisted.baseline.catBreed, 'momoyu-custom-cat-2d');
});

test('squareTryOn: Tauri apply + deskProp overlay + one-click restore calls real Rust IPCs in safe order', async () => {
  const tryOn = await loadTsModule('src/social/squareTryOn.ts');
  const sqData = await loadTsModule('src/social/catSquareData.ts');

  const storage = createMemoryStorage();
  const cardCoffee = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-03'); // monday-coffee
  const cardBeret = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-07'); // folded + beret
  assert.ok(cardCoffee && cardBeret);

  const ipcCalls = [];
  const emittedEvents = [];
  const mockInvoke = async (cmd, args) => {
    ipcCalls.push({ cmd, args });
    if (cmd === 'get_wardrobe_state') {
      return {
        activeAccessories: {
          headTop: 'sprout',
          face: null,
          neck: 'scarf',
          deskProp: null,
          headset: false,
        },
        importedSkins: [],
        importedAccessories: [],
      };
    }
    return null;
  };
  const mockEmit = async (event, payload) => {
    emittedEvents.push({ event, payload });
  };

  // 1. Apply Cat with deskProp = monday-coffee (Tauri mode)
  const applied1 = await tryOn.applySquareTryOnDesktop({
    card: cardCoffee,
    currentBreed: 'momoyu-custom-cat-2d',
    isTauri: true,
    invokeFn: mockInvoke,
    emitFn: mockEmit,
    storage,
    now: 1700000100000,
  });
  assert.equal(applied1.mode, 'tauri');
  assert.equal(tryOn.loadSquareTryOnDeskProp(storage), 'monday-coffee');
  assert.ok(
    ipcCalls.some((c) => c.cmd === 'import_wardrobe_skin' && c.args.payload.id === 'plaza-square-tryon'),
    'must invoke import_wardrobe_skin with isolated slot id plaza-square-tryon',
  );
  assert.ok(
    emittedEvents.some(
      (e) =>
        e.event === 'momoyu-square-tryon-overlay' &&
        e.payload.deskProp === 'monday-coffee' &&
        e.payload.active === true,
    ),
    'must emit momoyu-square-tryon-overlay with monday-coffee',
  );

  // 2. Switch to Cat without deskProp -> clears deskProp patch while keeping original custom cat baseline
  const applied2 = await tryOn.applySquareTryOnDesktop({
    card: cardBeret,
    currentBreed: 'plaza-square-tryon-2d',
    isTauri: true,
    invokeFn: mockInvoke,
    emitFn: mockEmit,
    storage,
    now: 1700000105000,
  });
  assert.equal(applied2.state.baseline.catBreed, 'momoyu-custom-cat-2d');
  assert.equal(applied2.state.baseline.loadout.headTop, 'sprout');
  assert.equal(tryOn.loadSquareTryOnDeskProp(storage), null);

  // 3. One-click restore -> apply_wardrobe_skin (custom cat) BEFORE delete_wardrobe_skin, plus set_active_wardrobe_accessories!
  ipcCalls.length = 0;
  emittedEvents.length = 0;
  const restored = await tryOn.restoreSquareTryOnDesktop({
    isTauri: true,
    invokeFn: mockInvoke,
    emitFn: mockEmit,
    storage,
  });
  assert.equal(restored.restored, true);
  assert.equal(restored.mode, 'tauri');
  assert.equal(tryOn.loadSquareTryOnState(storage), null);
  assert.equal(tryOn.loadSquareTryOnDeskProp(storage), null);

  const cmdOrder = ipcCalls.map((c) => c.cmd);
  assert.equal(
    cmdOrder.includes('set_wardrobe_accessories'),
    false,
    'must NEVER call misspelled set_wardrobe_accessories',
  );
  const idxApply = cmdOrder.indexOf('apply_wardrobe_skin');
  const idxSetAcc = cmdOrder.indexOf('set_active_wardrobe_accessories');
  const idxDelete = cmdOrder.indexOf('delete_wardrobe_skin');
  assert.ok(idxApply >= 0, 'custom baseline breed must restore via apply_wardrobe_skin');
  assert.ok(idxSetAcc >= 0, 'accessories must restore via real command set_active_wardrobe_accessories');
  assert.ok(idxDelete > idxApply, 'delete_wardrobe_skin must run AFTER restoring original catBreed');
  assert.equal(ipcCalls[idxApply].args.id, 'momoyu-custom-cat-2d');
  assert.equal(ipcCalls[idxSetAcc].args.accessories.headTop, 'sprout');
  assert.equal(ipcCalls[idxSetAcc].args.accessories.neck, 'scarf');
  assert.equal(ipcCalls[idxDelete].args.id, 'plaza-square-tryon-2d');
  assert.ok(
    emittedEvents.some(
      (e) => e.event === 'momoyu-square-tryon-overlay' && e.payload.deskProp === null && e.payload.active === false,
    ),
  );
});

test('squareTryOn: browser preview fallback & clearTryOnIfExternalBreedChanged', async () => {
  const tryOn = await loadTsModule('src/social/squareTryOn.ts');
  const sqData = await loadTsModule('src/social/catSquareData.ts');

  const storage = createMemoryStorage();
  const card = sqData.OFFICIAL_SQUARE_CATS[2]; // official-03 (black, monday-coffee)
  let previewBreed = 'ragdoll';
  let syncedSkinId = '';
  let restoredBaselineBreed = '';

  const applied = await tryOn.applySquareTryOnDesktop({
    card,
    currentBreed: previewBreed,
    currentLoadout: { headTop: null, face: null, neck: 'winter-scarf', deskProp: null, headset: false },
    isTauri: false,
    applySettingsPatch: ({ catBreed }) => {
      previewBreed = catBreed;
    },
    onPreviewSync: ({ skin }) => {
      syncedSkinId = skin.id;
    },
    storage,
  });
  assert.equal(applied.mode, 'preview');
  assert.equal(previewBreed, 'black');
  assert.equal(syncedSkinId, 'plaza-square-tryon-2d');
  assert.equal(tryOn.loadSquareTryOnDeskProp(storage), 'monday-coffee');

  // Internal try-on skin ID must NOT clear state
  assert.equal(tryOn.clearTryOnIfExternalBreedChanged('plaza-square-tryon-2d', { storage }), false);
  assert.ok(tryOn.loadSquareTryOnState(storage));

  // Browser preview restore restores original breed & clears state
  const restored = await tryOn.restoreSquareTryOnDesktop({
    isTauri: false,
    applySettingsPatch: ({ catBreed }) => {
      previewBreed = catBreed;
    },
    onPreviewRestore: (baseline) => {
      restoredBaselineBreed = baseline.catBreed;
    },
    storage,
  });
  assert.equal(restored.restored, true);
  assert.equal(restored.mode, 'preview');
  assert.equal(previewBreed, 'ragdoll');
  assert.equal(restoredBaselineBreed, 'ragdoll');
  assert.equal(tryOn.loadSquareTryOnState(storage), null);

  // External breed switch clears active try-on state & deskProp overlay
  await tryOn.applySquareTryOnDesktop({
    card,
    currentBreed: 'ragdoll',
    isTauri: false,
    storage,
  });
  assert.equal(tryOn.loadSquareTryOnDeskProp(storage), 'monday-coffee');
  const clearedEvents = [];
  const didClear = tryOn.clearTryOnIfExternalBreedChanged('calico', {
    storage,
    emitFn: async (ev, payload) => {
      clearedEvents.push({ ev, payload });
    },
  });
  assert.equal(didClear, true);
  assert.equal(tryOn.loadSquareTryOnState(storage), null);
  assert.equal(tryOn.loadSquareTryOnDeskProp(storage), null);
  assert.ok(clearedEvents.some((e) => e.ev === 'momoyu-square-tryon-overlay' && e.payload.active === false));
});

test('extractSquareLookTags: extracts <=3 readable Chinese highlight tags for every official showcase cat', async () => {
  const sqData = await loadTsModule('src/social/catSquareData.ts');

  for (const card of sqData.OFFICIAL_SQUARE_CATS) {
    const tags = sqData.extractSquareLookTags(card);
    assert.ok(tags.length >= 1 && tags.length <= 3, `${card.id} tags length=${tags.length} out of range 1..3`);
    assert.equal(new Set(tags).size, tags.length, `${card.id} tags must be deduplicated`);
  }

  const card07 = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-07');
  const tags07 = sqData.extractSquareLookTags(card07);
  assert.ok(tags07.includes('奶油贝雷帽'), `expected 奶油贝雷帽 in ${JSON.stringify(tags07)}`);
  assert.ok(tags07.includes('异瞳'), `expected 异瞳 in ${JSON.stringify(tags07)}`);
  assert.ok(tags07.includes('折耳'), `expected 折耳 in ${JSON.stringify(tags07)}`);

  const card03 = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-03');
  assert.ok(sqData.extractSquareLookTags(card03).includes('周一续命咖啡杯'));

  const card05 = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-05');
  assert.ok(sqData.extractSquareLookTags(card05).includes('圆脸'));

  const card08 = sqData.OFFICIAL_SQUARE_CATS.find((c) => c.id === 'official-08');
  assert.ok(sqData.extractSquareLookTags(card08).includes('腮红'));

  const plainTags = sqData.extractSquareLookTags({ breed: 'ragdoll', recipe: { skin: {}, accessories: {} } });
  assert.deepEqual(plainTags, ['布偶素颜']);
});

test('local-real-app-preview.mjs: --dry-run enables exactly the supported features at 100% in an isolated slot, and --clean removes it', async () => {
  const previewMod = await import('./local-real-app-preview.mjs');
  const rolloutMod = await loadTsModule('src/rollout.ts');

  // Guard refuses production data dir & root
  assert.throws(() => previewMod.assertSafeIsolatedProfileDir('/'));
  assert.throws(() =>
    previewMod.assertSafeIsolatedProfileDir(
      path.join(os.homedir(), 'Library', 'Application Support', 'momoyu-pet'),
    ),
  );

  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-preview-unit-'));
  const fakeDist = path.join(tmpBase, 'dist');
  const fakeProfile = path.join(tmpBase, 'profile');
  fs.mkdirSync(path.join(fakeDist, 'assets'), { recursive: true });
  fs.writeFileSync(
    path.join(fakeDist, 'index.html'),
    '<!doctype html><script type="module" src="/assets/main.js"></script><link rel="stylesheet" href="/assets/app.css" />',
    'utf8',
  );
  fs.writeFileSync(
    path.join(fakeDist, 'menu.html'),
    '<!doctype html><script type="module" src="/assets/menu.js"></script>',
    'utf8',
  );
  fs.writeFileSync(path.join(fakeDist, 'assets', 'main.js'), 'import "./shared.js"; console.log("main");\n', 'utf8');
  fs.writeFileSync(path.join(fakeDist, 'assets', 'menu.js'), 'import "./shared.js"; console.log("menu");\n', 'utf8');
  fs.writeFileSync(path.join(fakeDist, 'assets', 'shared.js'), 'export const ok = true;\n', 'utf8');
  fs.writeFileSync(path.join(fakeDist, 'assets', 'app.css'), 'body { margin: 0; }\n', 'utf8');

  try {
    const out = execFileSync(
      process.execPath,
      [
        path.join(repoRoot, 'scripts', 'local-real-app-preview.mjs'),
        '--dry-run',
        '--profile-dir',
        fakeProfile,
        '--dist-dir',
        fakeDist,
        '--native-version',
        '0.6.5',
        '--json',
      ],
      { encoding: 'utf8' },
    );
    const report = JSON.parse(out);
    assert.equal(report.ok, true);
    assert.equal(report.mode, 'dry-run');
    assert.equal(report.slotVersion, '0.6.5-hot.local1');
    assert.equal(report.validatedFiles, 6);
    const expectedKeys = ['comedy_v1', 'desk_fx_v1', 'music_stage', 'photo_studio', 'social_coop_v1'];
    assert.deepEqual([...rolloutMod.ROLLOUT_FEATURE_KEYS].sort(), expectedKeys);
    assert.equal(report.rolloutFeatureCount, expectedKeys.length);
    assert.equal(report.launchEnv.MOMOYU_HOT_UPDATE_CHANNEL, 'stable');
    assert.equal(report.launchEnv.MOMOYU_HOT_UPDATE_MANIFEST_URL, 'http://127.0.0.1:1/disabled');

    const stateJson = JSON.parse(fs.readFileSync(report.statePath, 'utf8'));
    assert.equal(stateJson.activeVersion, '0.6.5-hot.local1');
    assert.equal(stateJson.activeNativeVersion, '0.6.5');
    assert.equal(stateJson.pendingVersion, '0.6.5-hot.local1');
    assert.equal(stateJson.pendingBootAttempts, 0);
    assert.equal(stateJson.webChannel, 'stable');

    const packJson = JSON.parse(fs.readFileSync(report.contentPackPath, 'utf8'));
    assert.deepEqual(Object.keys(packJson.pluginData.rollout.features).sort(), expectedKeys);
    const extractedRollout = rolloutMod.extractRolloutConfigFromPack(packJson);
    assert.ok(extractedRollout, 'content-pack.verified.json must parse cleanly via extractRolloutConfigFromPack');
    for (const key of rolloutMod.ROLLOUT_FEATURE_KEYS) {
      const decision = rolloutMod.evaluateRolloutFlag(key, extractedRollout, { petId: '', anonId: '' });
      assert.equal(decision.hit, true, `0-login local QA must enable rollout feature "${key}"`);
      assert.equal(decision.reason, 'full_rollout');
    }

    // --clean removes isolated profile directory
    const cleanOut = execFileSync(
      process.execPath,
      [
        path.join(repoRoot, 'scripts', 'local-real-app-preview.mjs'),
        '--clean',
        '--profile-dir',
        fakeProfile,
        '--json',
      ],
      { encoding: 'utf8' },
    );
    const cleanReport = JSON.parse(cleanOut);
    assert.equal(cleanReport.ok, true);
    assert.equal(cleanReport.cleaned, true);
    assert.equal(fs.existsSync(fakeProfile), false);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('companionSquareView & static audit: Safari 13-15 syntax safety, zero localStorage, 96x96 stage & restore bar hooks', () => {
  const sqViewSrc = fs.readFileSync(path.join(repoRoot, 'src/social/companionSquareView.ts'), 'utf8');
  const sqViewNoComments = sqViewSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  // Must never contain localStorage or quiet-ops forbidden words
  for (const forbidden of ['localStorage', 'Ed25519', 'Schema', 'Layer A', '热更', '冷启动', '防刷', '哈希', 'src=cat_test']) {
    assert.equal(
      sqViewNoComments.includes(forbidden),
      false,
      `companionSquareView.ts must not contain forbidden token "${forbidden}"`,
    );
  }

  // Must expose subpage back bar, persistent restore bar, 96x96 stage, look tags, and primary try-on CTA
  assert.ok(sqViewSrc.includes('id="btn-sq-back"'));
  assert.ok(sqViewSrc.includes('id="cp-sq-tryon-bar"'));
  assert.ok(sqViewSrc.includes('id="btn-sq-restore-look"'));
  assert.ok(sqViewSrc.includes('width="192" height="192"'));
  assert.ok(sqViewSrc.includes('sizeCss: 96'));
  assert.ok(sqViewSrc.includes('extractSquareLookTags'));
  assert.ok(sqViewSrc.includes('✓ 穿着中 · 还原'));
  assert.ok(sqViewSrc.includes('穿同款'));
  assert.ok(sqViewSrc.includes('加搭子'));

  // Safari 13-15 syntax compatibility audit across all touched TS modules
  const safariFiles = [
    'src/social/squareTryOn.ts',
    'src/social/catSquareData.ts',
    'src/social/companionSquareView.ts',
    'src/social/petFriendStage.ts',
    'src/featureFlags.ts',
  ];
  const forbiddenApis = [
    ['Object.hasOwn', /\bObject\.hasOwn\b/],
    ['.at(', /\.at\s*\(/],
    ['.replaceAll(', /\.replaceAll\s*\(/],
    ['structuredClone', /\bstructuredClone\b/],
    ['ctx.roundRect', /\bctx\.roundRect\s*\(/],
    ['crypto.randomUUID', /\.randomUUID\b/],
    ['RegExp lookbehind', /\(\?<[=!]/],
  ];
  const violations = [];
  for (const rel of safariFiles) {
    const lines = fs.readFileSync(path.join(repoRoot, rel), 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
      for (const [label, re] of forbiddenApis) {
        if (re.test(line)) {
          violations.push(`${rel}:${idx + 1} uses Safari 13-15 banned API [${label}]: ${trimmed}`);
        }
      }
    });
  }
  assert.deepEqual(violations, []);
});
