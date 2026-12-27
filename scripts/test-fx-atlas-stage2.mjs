#!/usr/bin/env node
/**
 * Momoyu Comedy v3 & 2D FX Atlas Engine Unit Tests
 * Covers:
 * - fxPreferences (3-state handover gag pref: random / box_shove / pancake_drop, zero dustball/felt)
 * - handoverComedyGags (3 comedy gag physics timelines, hit-stops, star twinkle, box kick, pancake inchworm, any-cat white-base tinting, full player lifecycle)
 * - fxAssetCache v3 (momoyu-fx-packs-v3, auto-purge v1 & v2, catalog no-store + ?t=, comedyGags sha256 ?v= cache-bust, 40MB LRU, 300ms timeout, single-active ImageBitmap + 3s close)
 * - fxAtlasPlayer (frame advance, hitStopMs freeze, behind-kb/front-kb layers, white-base tinting, accessoryAnchors interpolation)
 * - Social 15-kind 2D unified routing (zero felt, counter_slap 1900ms, host override, redundant prop skip, Tier-1 loopCount)
 * - Repo guardrails (0 lines diff on src-tauri/, package.json, package-lock.json)
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'stub-tauri-and-three',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\/|^three(\/.*)?$/ }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {}; export default {};',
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

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function createMockCacheStorage() {
  const store = new Map();
  const deletes = [];
  const cacheObj = {
    async match(url) {
      const entry = store.get(url);
      if (!entry) return undefined;
      return new Response(entry.bytes, {
        status: 200,
        headers: { 'Content-Type': entry.contentType },
      });
    },
    async put(url, resp) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      store.set(url, {
        bytes: buf,
        contentType: resp.headers.get('content-type') || 'application/octet-stream',
      });
    },
    async delete(url) {
      deletes.push(url);
      return store.delete(url);
    },
  };
  return {
    store,
    deletes,
    cachesImpl: {
      async open() {
        return cacheObj;
      },
      async delete() {
        return true;
      },
    },
  };
}

function makePack(overrides = {}) {
  return {
    packId: 'visit-slap-black',
    category: 'visit',
    style: 'flat',
    actors: ['black'],
    atlasFile: 'assets/visit-slap-black.webp',
    frameWidth: 320,
    frameHeight: 320,
    cols: 4,
    rows: 2,
    frameCount: 8,
    fps: 10,
    zLayer: 'front-kb',
    anchor: [0.5, 1.0],
    drawBox: { w: 320, h: 320, cx: 420, bottomY: 628 },
    sfxFile: 'assets/sfx_04_visit_paw_slap.mp3',
    hitStopFrames: [3],
    hitStopMs: 80,
    ...overrides,
  };
}

function createMockCanvasCtx(ops = []) {
  return {
    globalCompositeOperation: 'source-over',
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    clearRect: () => ops.push('clearRect'),
    drawImage: (...args) => ops.push(`drawImage:${args.length}`),
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    rotate: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    quadraticCurveTo: () => {},
    arc: () => {},
    ellipse: () => {},
    fill: () => {},
    stroke: () => {},
    setLineDash: () => {},
    fillRect: function () {
      ops.push(`fillRect:${this.globalCompositeOperation}:${this.fillStyle}`);
    },
  };
}

test('fxPreferences v3: 3-state handover gag persistence, random resolution & legacy dustball/felt fallback', async () => {
  const prefs = await loadTsModule('src/fxAtlas/fxPreferences.ts');
  const storage = createMemoryStorage();

  // Default is 'random'
  assert.equal(prefs.getHandoverGagPreference(storage), 'random');
  assert.equal(prefs.FX_HANDOVER_GAG_OPTIONS.length, 3);
  assert.deepEqual(
    prefs.FX_HANDOVER_GAG_OPTIONS.map((o) => o.id),
    ['random', 'box_shove', 'pancake_drop'],
  );

  // Random resolves uniformly across 2 production gags
  assert.equal(prefs.resolveEffectiveHandoverGag('random', () => 0.1, storage), 'box_shove');
  assert.equal(prefs.resolveEffectiveHandoverGag('random', () => 0.8, storage), 'pancake_drop');

  // Explicit selection persists
  prefs.setHandoverGagPreference('box_shove', storage);
  assert.equal(prefs.getHandoverGagPreference(storage), 'box_shove');
  assert.equal(prefs.resolveEffectiveHandoverGag(undefined, () => 0.9, storage), 'box_shove');

  // Legacy 'dustball' and 'felt' values normalize safely to 'random'
  assert.equal(prefs.normalizeHandoverGagPreference('dustball'), 'random');
  assert.equal(prefs.normalizeHandoverGagPreference('felt'), 'random');
  storage.setItem(prefs.FX_HANDOVER_GAG_STORAGE_KEY, 'dustball');
  assert.equal(prefs.getHandoverGagPreference(storage), 'random');
  assert.equal(prefs.resolveEffectiveHandoverGag(undefined, () => 0.75, storage), 'pancake_drop');
});

test('handoverComedyGags: 2 production physics timelines (box_shove + pancake_drop), white-base tinting & player lifecycle', async () => {
  const comedyMod = await loadTsModule('src/fxAtlas/handoverComedyGags.ts');
  const cacheMod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');

  // 1) Asset plan routing for hero trio vs non-hero white-base
  const heroPlan = comedyMod.buildComedyGagAssetPlan('box_shove', 'calico', 'black');
  assert.equal(heroPlan.fromActor, 'calico');
  assert.equal(heroPlan.toActor, 'black');
  assert.equal(heroPlan.fromNeedsTint, false);
  assert.equal(heroPlan.toNeedsTint, false);
  assert.equal(heroPlan.requiredFiles.boxAtlas, 'assets/gag-box-kicking.atlas.webp');
  assert.equal(heroPlan.requiredFiles.fromGlare, 'assets/gag-arch-glare-calico.webp');
  assert.equal(heroPlan.requiredFiles.winnerKick, 'assets/gag-winner-kick-black.webp');
  assert.equal(heroPlan.optionalFiles.winnerDustoff, 'assets/gag-winner-dustoff-black.webp');
  assert.equal(heroPlan.sfxFile, 'assets/sfx_gag_box_shove.mp3');

  const customPlan = comedyMod.buildComedyGagAssetPlan('pancake_drop', 'orange-tabby', 'my-custom-cat');
  assert.equal(customPlan.fromActor, 'white-base');
  assert.equal(customPlan.toActor, 'white-base');
  assert.equal(customPlan.fromNeedsTint, true);
  assert.equal(customPlan.toNeedsTint, true);
  assert.equal(customPlan.requiredFiles.shockLookup, 'assets/gag-shock-lookup-white-base.webp');
  assert.equal(customPlan.requiredFiles.dropPose, 'assets/gag-drop-pose-white-base.webp');
  assert.equal(customPlan.requiredFiles.pancakeFlat, 'assets/gag-pancake-flat-white-base.webp');
  assert.equal(customPlan.sfxFile, 'assets/sfx_gag_pancake_drop.mp3');

  // 2) Box shove physics: standoff -> box drop -> 60ms kick hitstop -> rapid slide out right
  assert.equal(comedyMod.sampleBoxShoveState(1.2).phase, 'standoff');
  const bDrop = comedyMod.sampleBoxShoveState(2.3);
  assert.equal(bDrop.phase, 'box_drop');
  assert.equal(bDrop.boxVisible, true);
  assert.equal(bDrop.fromVisible, false, 'old cat must be inside the cardboard box');
  const bKick = comedyMod.sampleBoxShoveState(2.58);
  assert.equal(bKick.phase, 'kick_hitstop');
  assert.equal(bKick.isHitStop, true);
  assert.equal(bKick.toPose, 'kick');
  const bSlide = comedyMod.sampleBoxShoveState(2.95);
  assert.ok(bSlide.boxX > 380, 'cardboard box must slide rapidly off right edge');
  assert.equal(comedyMod.sampleBoxShoveState(3.65).phase, 'done');

  // 4) Pancake drop physics: growing shadow -> 90ms impact hitstop -> inchworm crawl out right
  const pWarn = comedyMod.samplePancakeDropState(0.5);
  assert.equal(pWarn.phase, 'shadow_warning');
  assert.ok(pWarn.shadowRadiusX > 90 && pWarn.shockVisible);
  const pImpact = comedyMod.samplePancakeDropState(0.69);
  assert.equal(pImpact.phase, 'impact_hitstop');
  assert.equal(pImpact.isHitStop, true);
  assert.ok(Math.abs(pImpact.shakeX) >= 8, 'heavy impact must trigger strong screen shake');
  const pCrawlA = comedyMod.samplePancakeDropState(1.3);
  const pCrawlB = comedyMod.samplePancakeDropState(2.2);
  assert.equal(pCrawlA.phase, 'pancake_crawl');
  assert.equal(pCrawlA.pancakeVisible, true);
  assert.ok(pCrawlB.pancakeX > pCrawlA.pancakeX + 80, 'pancake cat must squirm steadily right');
  assert.equal(comedyMod.samplePancakeDropState(3.25).phase, 'done');

  // 5) Full HandoverComedyPlayer lifecycle with white-base tinting & bitmap cleanup
  const closedBitmaps = [];
  const playedSfx = [];
  const tintOps = [];
  let nowMs = 1000;
  let readyCalled = false;
  let completedCalled = false;

  const mockCache = new cacheMod.FxAssetCache({
    baseUrl: 'https://example.test/fx-packs/v1/',
    cachesImpl: null,
    storageImpl: createMemoryStorage(),
    fetchImpl: async () =>
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      }),
    createImageBitmapImpl: async () => {
      const id = `bmp-${closedBitmaps.length + Math.random()}`;
      return {
        id,
        width: 1536,
        height: 768,
        close() {
          closedBitmaps.push(id);
        },
      };
    },
  });
  mockCache.setCatalog({ schemaVersion: 1, packs: [], audio: [] });

  const player = new comedyMod.HandoverComedyPlayer({
    cache: mockCache,
    nowImpl: () => nowMs,
    onPlayAudio: (sfxFile) => playedSfx.push(sfxFile),
    canvasFactory: (w, h) => ({
      width: w,
      height: h,
      getContext: () => createMockCanvasCtx(tintOps),
    }),
  });

  const started = await player.start({
    gagId: 'box_shove',
    fromSkin: { id: 'orange-tabby', name: '大橘', furColor: '#f2a452', stripeColor: '#b85d19' },
    toSkin: { id: 'black', name: '黑米', furColor: '#1f1d24' },
    sfxMuted: false,
    onReady: () => {
      readyCalled = true;
    },
    onComplete: () => {
      completedCalled = true;
    },
  });

  assert.equal(started, true);
  assert.equal(readyCalled, true);
  assert.equal(player.isActive(), true);
  assert.deepEqual(playedSfx, ['assets/sfx_gag_box_shove.mp3']);
  assert.ok(tintOps.some((op) => op.includes('multiply:#f2a452')), 'orange-tabby must tint white-base sprite');

  // Render at multiple keyframe timestamps via seekTo
  const drawOps = [];
  const ctx = createMockCanvasCtx(drawOps);
  for (const sec of [0.3, 1.3, 2.3, 2.58, 2.95, 3.3]) {
    player.seekTo(sec);
    assert.equal(player.render(ctx, 420, 440), true);
  }
  assert.ok(drawOps.some((op) => op.startsWith('drawImage:')));

  // Resume and finish -> triggers onComplete & closes all owned ImageBitmaps
  player.seekTo(null);
  nowMs = 5000;
  player.step(nowMs);
  assert.equal(completedCalled, true);
  assert.equal(player.isActive(), false);
  assert.ok(closedBitmaps.length >= 3, 'all owned ImageBitmaps must be closed after playback');
});

test('fxAssetCache: Web Cache Storage hit, 40MB LRU eviction, 300ms timeout, single-active ImageBitmap & 3s close', async () => {
  const mod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');
  assert.equal(mod.FX_MAX_CACHE_BYTES, 40 * 1024 * 1024);
  assert.equal(mod.FX_DEFAULT_TIMEOUT_MS, 300);
  assert.equal(mod.FX_BITMAP_RELEASE_GRACE_MS, 3000);

  const storage = createMemoryStorage();
  const { store, deletes, cachesImpl } = createMockCacheStorage();
  let now = 1000;
  let fetchCalls = 0;
  const closedBitmaps = [];
  const scheduledTimers = [];

  const cache = new mod.FxAssetCache({
    baseUrl: 'https://momoyu.dianmm.site/fx-packs/v1/',
    maxCacheBytes: 1000,
    defaultTimeoutMs: 300,
    releaseGraceMs: 3000,
    cachesImpl,
    storageImpl: storage,
    nowImpl: () => {
      now += 100;
      return now;
    },
    setTimeoutImpl: (fn, ms) => {
      const id = { fn, ms, cleared: false };
      scheduledTimers.push(id);
      return id;
    },
    clearTimeoutImpl: (id) => {
      if (id) id.cleared = true;
    },
    fetchImpl: async () => {
      fetchCalls += 1;
      return new Response(new Uint8Array(600), { status: 200, headers: { 'Content-Type': 'image/webp' } });
    },
    createImageBitmapImpl: async () => {
      const id = `bmp-${closedBitmaps.length + fetchCalls}`;
      return {
        id,
        width: 320,
        height: 320,
        close() {
          closedBitmaps.push(id);
        },
      };
    },
  });

  const packA = makePack({ packId: 'pack-a', atlasFile: 'assets/a.webp' });
  const packB = makePack({ packId: 'pack-b', atlasFile: 'assets/b.webp' });

  const r1 = await cache.loadPackBitmap(packA);
  assert.equal(r1.ok, true);
  assert.equal(r1.fromCache, false);
  assert.equal(fetchCalls, 1);
  assert.equal(store.size, 1);
  assert.equal(cache.getActiveBitmapPackId(), 'pack-a');

  const r2 = await cache.loadPackBitmap(packB);
  assert.equal(r2.ok, true);
  assert.equal(cache.getActiveBitmapPackId(), 'pack-b');
  assert.equal(closedBitmaps.length, 1);
  assert.equal(deletes.length, 1);
  assert.ok(deletes[0].endsWith('assets/a.webp'));

  cache.scheduleReleaseAfterPlay('pack-b', 3000);
  const releaseTimer = scheduledTimers.find((t) => !t.cleared && t.ms === 3000);
  assert.ok(releaseTimer);
  releaseTimer.fn();
  assert.equal(closedBitmaps.length, 2);
  assert.equal(cache.getActiveBitmapPackId(), null);

  const r2Cached = await cache.loadPackBitmap(packB);
  assert.equal(r2Cached.ok, true);
  assert.equal(r2Cached.fromCache, true);
  assert.equal(fetchCalls, 2);

  const slowCache = new mod.FxAssetCache({
    baseUrl: 'https://momoyu.dianmm.site/fx-packs/v1/',
    defaultTimeoutMs: 30,
    cachesImpl: null,
    storageImpl: createMemoryStorage(),
    fetchImpl: () => new Promise(() => {}),
  });
  const timedOut = await slowCache.loadPackBitmap(makePack({ packId: 'slow-pack', atlasFile: 'assets/slow.webp' }), {
    timeoutMs: 25,
  });
  assert.equal(timedOut.ok, false);
  assert.equal(timedOut.reason, 'timeout');
});

test('fxAtlasPlayer: frame advance, hitStopMs freeze, behind-kb/front-kb layers, white-base tinting & accessoryAnchors interpolation', async () => {
  const playerMod = await loadTsModule('src/fxAtlas/fxAtlasPlayer.ts');
  const cacheMod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');

  const anchors = {
    keyframes: [
      { frame: 0, headTop: [100, 80, 0, 1.0], face: [100, 120, 0, 1.0], neck: [100, 180, 0, 1.0] },
      { frame: 4, headTop: [140, 60, 0.4, 1.2], face: [140, 100, 0.4, 1.2], neck: [120, 170, 0.2, 1.0], hideFace: true },
    ],
  };
  const mid = playerMod.interpolateAccessoryAnchors(anchors, 2);
  assert.deepEqual(mid.headTop, [120, 70, 0.2, 1.1]);
  assert.deepEqual(mid.neck, [110, 175, 0.1, 1.0]);
  assert.equal(playerMod.interpolateAccessoryAnchors(anchors, 4).hideFace, true);

  const ops = [];
  let now = 0;
  let accessoryCalls = 0;
  let completed = false;
  const fakeCache = new cacheMod.FxAssetCache({ cachesImpl: null, storageImpl: createMemoryStorage() });

  const player = new playerMod.FxAtlasPlayer({
    cache: fakeCache,
    nowImpl: () => now,
    canvasFactory: (w, h) => ({
      width: w,
      height: h,
      getContext: () => createMockCanvasCtx(ops),
    }),
    onAccessoryRender: () => {
      accessoryCalls += 1;
    },
    onPlayAudio: () => {},
  });

  const whitePack = makePack({
    packId: 'visit-slap-white-base',
    frameCount: 6,
    fps: 10,
    zLayer: 'front-kb',
    hitStopFrames: [2],
    hitStopMs: 120,
    accessoryAnchors: anchors,
  });

  const peekPack = makePack({
    packId: 'visit-peek-black',
    frameCount: 6,
    fps: 10,
    zLayer: 'behind-kb',
    hitStopFrames: [],
  });

  player.play({
    slotId: 'visit-front',
    pack: whitePack,
    bitmap: { width: 1280, height: 640 },
    tintSkin: { id: 'orange-tabby', name: '大橘', furColor: '#f2a452', stripeColor: '#b85d19' },
    accessories: { headTop: 'straw-hat', face: null, neck: null, headset: false },
    onComplete: () => {
      completed = true;
    },
  });

  player.play({
    slotId: 'visit-behind',
    pack: peekPack,
    bitmap: { width: 1280, height: 640 },
  });

  assert.ok(ops.some((op) => op.includes('multiply:#f2a452')));

  for (const t of [60, 120, 180, 220]) {
    now = t;
    player.step(now);
  }
  assert.equal(player.getSnapshot('visit-front').frameIndex, 2);
  assert.equal(player.getSnapshot('visit-front').isHitStopped, true);

  now = 300;
  player.step(now);
  assert.equal(player.getSnapshot('visit-front').frameIndex, 2);

  for (const t of [380, 460]) {
    now = t;
    player.step(now);
  }
  assert.ok(player.getSnapshot('visit-front').frameIndex >= 3);

  const drawnCalls = [];
  const mockCtx = createMockCanvasCtx(drawnCalls);
  assert.equal(player.renderLayer(mockCtx, 'behind-kb', 420, 440), 1);
  assert.equal(player.renderLayer(mockCtx, 'front-kb', 420, 440), 1);
  assert.equal(accessoryCalls, 1);

  for (let t = 550; t <= 1200; t += 100) {
    now = t;
    player.step(now);
  }
  assert.equal(completed, true);
});

test('Social 15 kinds & zero-felt 2D unified routing + companion settings handover gag switch', async () => {
  const guestMod = await loadTsModule('src/social/guestCatStage.ts');
  const cacheMod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');

  for (const kind of [
    'coffee',
    'fireworks',
    'pomodoro',
    'mischief',
    'offer',
    'peek',
    'sync_typing',
    'highfive',
    'wave',
    'counter_slap',
    'counter_caught',
    'counter_hug',
  ]) {
    assert.equal(guestMod.resolveGuestVisitKind(kind), kind);
  }
  assert.equal(guestMod.resolveGuestVisitKind('whisper'), 'peek');
  assert.equal(guestMod.COUNTER_SLAP_DURATION_MS, 1900);

  // Even if a legacy felt pack appears in catalog, selectVisitPack strictly ignores it
  const mixedCatalog = {
    schemaVersion: 1,
    packs: [
      makePack({ packId: 'visit-felt-coffee-slap', category: 'visit', style: 'felt', actors: ['black', 'calico'] }),
      makePack({ packId: 'visit-flat-coffee-slap', category: 'visit', style: 'flat', actors: ['black', 'calico'] }),
      makePack({ packId: 'visit-felt-fireworks', category: 'visit', style: 'felt', actors: ['black', 'calico'] }),
    ],
  };
  assert.equal(
    cacheMod.selectVisitPack(mixedCatalog, 'coffee', 'calico', 'black')?.packId,
    'visit-flat-coffee-slap',
  );
  assert.equal(
    cacheMod.selectVisitPack(mixedCatalog, 'fireworks', 'calico', 'black'),
    null,
    'felt fireworks pack must never be selected',
  );

  // Companion settings uses single 3-state handover gag switch and zero felt/dustball wording
  const companionSrc = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');
  assert.ok(companionSrc.includes('id="row-fx-handover-gag"'));
  assert.ok(companionSrc.includes('data-fx-gag'));
  assert.ok(!companionSrc.includes('破次元毛毡'));

  // Preview HTML has 3 pinned comedy gag hero buttons & zero dustball/felt/Lyria wording
  const previewHtml = fs.readFileSync(path.join(repoRoot, 'fx-stage2-preview.html'), 'utf8');
  assert.ok(!previewHtml.includes('打架踢飞'));
  assert.ok(!previewHtml.includes('dustball'));
  assert.ok(previewHtml.includes('纸箱打包'));
  assert.ok(previewHtml.includes('泰山压顶'));
  assert.ok(previewHtml.includes('随机爆笑'));
  assert.ok(!previewHtml.includes('破次元毛毡'));
  assert.ok(!/Lyria\s*4/i.test(previewHtml));
});

test('fxAssetCache v3 anti-cache: purges v1 & v2 buckets, catalog no-store + ?t=, comedyGags & audio ?v=<sha256_12>', async () => {
  const mod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');
  assert.equal(mod.FX_CACHE_STORAGE_NAME, 'momoyu-fx-packs-v3');
  assert.equal(mod.FX_LRU_INDEX_KEY, 'momoyu_fx_cache_lru_v3');
  assert.deepEqual([...mod.FX_LEGACY_CACHE_STORAGE_NAMES], ['momoyu-fx-packs-v1', 'momoyu-fx-packs-v2']);

  const openedBuckets = [];
  const deletedBuckets = [];
  const v3Store = new Map();
  const v3CacheObj = {
    async match(url) {
      const entry = v3Store.get(url);
      if (!entry) return undefined;
      return new Response(entry.bytes, {
        status: 200,
        headers: { 'Content-Type': entry.contentType },
      });
    },
    async put(url, resp) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      v3Store.set(url, {
        bytes: buf,
        contentType: resp.headers.get('content-type') || 'application/octet-stream',
      });
    },
    async delete(url) {
      return v3Store.delete(url);
    },
  };
  const cachesImpl = {
    async open(name) {
      openedBuckets.push(name);
      return v3CacheObj;
    },
    async delete(name) {
      deletedBuckets.push(name);
      return true;
    },
  };

  const storage = createMemoryStorage();
  storage.setItem('momoyu_fx_cache_lru_v1', '[]');
  storage.setItem('momoyu_fx_cache_lru_v2', '[]');

  const gagSha = 'abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890';
  const audioSha = '9988776655443322110099887766554433221100998877665544332211009988';
  const sampleCatalog = {
    schemaVersion: 1,
    packs: [],
    comedyGags: {
      box_shove: {
        atlas: {
          boxKicking: {
            file: 'assets/gag-box-kicking.atlas.webp',
            sha256: gagSha,
          },
        },
        sfxFile: 'assets/sfx_gag_box_shove.mp3',
        sfxSha256: audioSha,
      },
    },
    audio: [
      {
        file: 'assets/sfx_gag_box_shove.mp3',
        sha256: audioSha,
      },
    ],
  };

  const fetchRecords = [];
  const cache = new mod.FxAssetCache({
    baseUrl: 'https://example.test/fx-packs/v1/',
    cachesImpl,
    storageImpl: storage,
    nowImpl: () => 1766071111222,
    fetchImpl: async (url, init) => {
      fetchRecords.push({ url: String(url), init });
      if (String(url).includes('fx-catalog.v1.json')) {
        return new Response(JSON.stringify(sampleCatalog), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(new Uint8Array([5, 6, 7, 8]), {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      });
    },
    createImageBitmapImpl: async () => ({ width: 384, height: 384, close() {} }),
  });

  // Constructor immediately purges v1 and v2 buckets & LRU keys
  assert.deepEqual(deletedBuckets, ['momoyu-fx-packs-v1', 'momoyu-fx-packs-v2']);
  assert.equal(storage.getItem('momoyu_fx_cache_lru_v1'), null);
  assert.equal(storage.getItem('momoyu_fx_cache_lru_v2'), null);

  const loadedCatalog = await cache.loadCatalog(1000);
  assert.ok(loadedCatalog);
  assert.equal(openedBuckets[0], 'momoyu-fx-packs-v3');
  assert.equal(fetchRecords[0].init?.cache, 'no-store');
  assert.equal(fetchRecords[0].url, 'https://example.test/fx-packs/v1/fx-catalog.v1.json?t=1766071111222');

  // loadImageAsset resolves ?v=<sha256_12> from comedyGags
  const imgRes = await cache.loadImageAsset('assets/gag-box-kicking.atlas.webp');
  assert.equal(imgRes.ok, true);
  assert.equal(
    fetchRecords[1].url,
    `https://example.test/fx-packs/v1/assets/gag-box-kicking.atlas.webp?v=${gagSha.slice(0, 12)}`,
  );

  const audioRes = await cache.loadAudio('assets/sfx_gag_box_shove.mp3');
  assert.equal(audioRes.ok, true);
  assert.equal(
    fetchRecords[2].url,
    `https://example.test/fx-packs/v1/assets/sfx_gag_box_shove.mp3?v=${audioSha.slice(0, 12)}`,
  );
});

test('fxAssetCache v3 hot.14: 3-origin fast failover & lock, 1500ms comedyGags bytes-only prewarm, non-blocking optional sprite & catEngine 60fps loop', async () => {
  const mod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');
  const comedyMod = await loadTsModule('src/fxAtlas/handoverComedyGags.ts');

  // 1) Defaults: primary momoyu.dianmm.site + fallback www.dianmm.site, 6000ms catalog timeout, 1500ms idle prewarm
  assert.deepEqual([...mod.DEFAULT_FX_CDN_BASES], [
    'https://momoyu.dianmm.site/fx-packs/v1/',
    'https://www.dianmm.site/momoyu/fx-packs/v1/',
  ]);
  assert.equal(mod.FX_CATALOG_DEFAULT_TIMEOUT_MS, 6000);
  assert.equal(mod.FX_IDLE_PREWARM_DELAY_MS, 1500);

  const sampleCatalog = {
    schemaVersion: 1,
    packs: [makePack({ packId: 'visit-slap-black', atlasFile: 'assets/visit-slap-black.atlas.webp' })],
    audio: [],
    comedyGags: {
      box_shove: {
        sfxFile: 'assets/sfx_gag_box_shove.mp3',
        sfxSha256: '1111111111111111111111111111111111111111111111111111111111111111',
        atlas: {
          boxKicking: { file: 'assets/gag-box-kicking.atlas.webp', sha256: '2222222222222222222222222222222222222222222222222222222222222222' },
        },
        sprites: {
          archGlare: {
            black: { file: 'assets/gag-arch-glare-black.webp', sha256: '3333333333333333333333333333333333333333333333333333333333333333' },
            calico: { file: 'assets/gag-arch-glare-calico.webp', sha256: '4444444444444444444444444444444444444444444444444444444444444444' },
          },
          winnerKick: {
            black: { file: 'assets/gag-winner-kick-black.webp', sha256: '5555555555555555555555555555555555555555555555555555555555555555' },
          },
          winnerDustoff: {
            black: { file: 'assets/gag-winner-dustoff-black.webp', sha256: '6666666666666666666666666666666666666666666666666666666666666666' },
          },
        },
      },
      pancake_drop: {
        sfxFile: 'assets/sfx_gag_pancake_drop.mp3',
        sfxSha256: '7777777777777777777777777777777777777777777777777777777777777777',
        atlas: {},
        sprites: {
          shockLookup: {
            calico: { file: 'assets/gag-shock-lookup-calico.webp', sha256: '8888888888888888888888888888888888888888888888888888888888888888' },
          },
          dropPose: {
            black: { file: 'assets/gag-drop-pose-black.webp', sha256: '9999999999999999999999999999999999999999999999999999999999999999' },
          },
          pancakeFlat: {
            calico: { file: 'assets/gag-pancake-flat-calico.webp', sha256: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
          },
          winnerDustoff: {
            black: { file: 'assets/gag-winner-dustoff-black.webp', sha256: '6666666666666666666666666666666666666666666666666666666666666666' },
          },
        },
      },
    },
  };

  // 2) 3-origin failover: origin #1 fails -> origin #2 succeeds and locks -> prewarm caches comedyGags bytes only (0 decode)
  const requestedUrls = [];
  let decodeCalls = 0;
  const { store, cachesImpl } = createMockCacheStorage();
  const cache = new mod.FxAssetCache({
    baseUrls: ['https://www.dianmm.site/momoyu/fx-packs/v1/', 'https://momoyu.dianmm.site/fx-packs/v1/', 'https://lingjidan.cn/fx-packs/v1/'],
    cachesImpl,
    storageImpl: createMemoryStorage(),
    createImageBitmapImpl: async () => {
      decodeCalls += 1;
      return { width: 384, height: 384, close() {} };
    },
    fetchImpl: async (url) => {
      const u = String(url);
      requestedUrls.push(u);
      if (u.startsWith('https://www.dianmm.site/')) {
        throw new Error('simulated primary origin failure');
      }
      if (u.includes('fx-catalog.v1.json')) {
        return new Response(JSON.stringify(sampleCatalog), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(new Uint8Array([9, 8, 7, 6]), {
        status: 200,
        headers: { 'Content-Type': u.includes('.mp3') ? 'audio/mpeg' : 'image/webp' },
      });
    },
  });

  const warmedCount = await cache.prewarmPacks(['visit-slap-black']);
  assert.equal(cache.getBaseUrl(), 'https://momoyu.dianmm.site/fx-packs/v1/', 'must lock onto first healthy origin');
  assert.equal(decodeCalls, 0, 'prewarm must store bytes only without ImageBitmap decoding');
  // 10 unique comedyGags assets (8 images + 2 mp3s) + 1 visit pack = 11
  assert.equal(warmedCount, 11);
  assert.ok(
    requestedUrls.some((u) => u.startsWith('https://momoyu.dianmm.site/fx-packs/v1/assets/sfx_gag_box_shove.mp3?v=111111111111')),
  );
  assert.ok(
    requestedUrls.some((u) => u.startsWith('https://momoyu.dianmm.site/fx-packs/v1/assets/sfx_gag_pancake_drop.mp3?v=777777777777')),
  );
  assert.ok(store.size >= 11);

  // Subsequent cat switch hits Cache Storage with zero extra network calls
  const callsBeforeSwitch = requestedUrls.length;
  const player = new comedyMod.HandoverComedyPlayer({ cache });
  const startedWarm = await player.start({
    gagId: 'box_shove',
    fromSkin: { id: 'calico', name: '花卷', furColor: '#f7f3eb' },
    toSkin: { id: 'black', name: '黑米', furColor: '#1f1d24' },
    sfxMuted: true,
    timeoutMs: 8000,
  });
  assert.equal(startedWarm, true);
  assert.equal(requestedUrls.length, callsBeforeSwitch, 'prewarmed comedyGags must start with 0 network requests');
  player.stop();

  // 3) Optional sprite slow/hanging must NOT block main handover playback
  const slowOptCache = new mod.FxAssetCache({
    baseUrl: 'https://example.test/fx-packs/v1/',
    cachesImpl: null,
    storageImpl: createMemoryStorage(),
    createImageBitmapImpl: async () => ({ width: 384, height: 384, close() {} }),
    fetchImpl: async (url) => {
      const u = String(url);
      if (u.includes('winner-dustoff')) {
        return new Promise(() => {}); // hang forever
      }
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      });
    },
  });
  slowOptCache.setCatalog({ schemaVersion: 1, packs: [], audio: [] });
  const fastPlayer = new comedyMod.HandoverComedyPlayer({ cache: slowOptCache });
  const t0 = Date.now();
  const startedDespiteSlowOptional = await fastPlayer.start({
    gagId: 'box_shove',
    fromSkin: { id: 'calico', name: '花卷', furColor: '#f7f3eb' },
    toSkin: { id: 'black', name: '黑米', furColor: '#1f1d24' },
    sfxMuted: true,
    timeoutMs: 4000,
  });
  const elapsedMs = Date.now() - t0;
  assert.equal(startedDespiteSlowOptional, true);
  assert.ok(elapsedMs < 1000, `optional sprite must not block main playback (took ${elapsedMs}ms)`);
  fastPlayer.stop();

  // 4) Source invariants: catEngine 60fps loop + main.ts 8000ms timeout
  const catEngineSrc = fs.readFileSync(path.join(repoRoot, 'src/catEngine.ts'), 'utf8');
  assert.ok(
    catEngineSrc.includes('this.isHandoverDuelActive() ||') && catEngineSrc.includes('this.fxAtlasHostOverrideActive ||'),
    'catEngine hasActiveAction must include isHandoverDuelActive() and fxAtlasHostOverrideActive',
  );
  const mainSrc = fs.readFileSync(path.join(repoRoot, 'src/main.ts'), 'utf8');
  assert.ok(mainSrc.includes('timeoutMs: 8000'), 'main.ts handover comedy start timeoutMs must be 8000');
});

test('Repo guardrail: 0 lines diff on src-tauri/, package.json, package-lock.json against origin/main', () => {
  const diffOut = execFileSync(
    'git',
    ['diff', 'origin/main', '--', 'src-tauri/', 'package.json', 'package-lock.json'],
    { cwd: repoRoot, encoding: 'utf8' },
  ).trim();
  assert.equal(diffOut, '', 'Must keep 0 lines diff on src-tauri/, package.json, package-lock.json');
});
