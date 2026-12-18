#!/usr/bin/env node
/**
 * Stage 2 FX Atlas Engine & Social 15-kind Unit Tests
 * Covers:
 * - fxPreferences (flat / felt / random)
 * - fxAssetCache (Web Cache Storage, 40MB LRU eviction, 300ms timeout fallback, single-active ImageBitmap + 3s close)
 * - fxAtlasPlayer (frame advance, hitStopMs freeze, behind-kb/front-kb layering, white-base tinting, accessoryAnchors interpolation)
 * - Social 15-kind routing (coffee/fireworks/pomodoro incoming no longer fall back to wave, counter_slap meteor, whisper sticker mutual exclusion)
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

test('fxPreferences: 3-state persistence and random resolution', async () => {
  const prefs = await loadTsModule('src/fxAtlas/fxPreferences.ts');
  const storage = createMemoryStorage();

  assert.equal(prefs.getFxStylePreference(storage), 'flat');
  assert.equal(prefs.resolveEffectiveFxStyle(undefined, () => 0.1, storage), 'flat');

  prefs.setFxStylePreference('felt', storage);
  assert.equal(prefs.getFxStylePreference(storage), 'felt');
  assert.equal(prefs.resolveEffectiveFxStyle(undefined, () => 0.9, storage), 'felt');

  prefs.setFxStylePreference('random', storage);
  assert.equal(prefs.getFxStylePreference(storage), 'random');
  assert.equal(prefs.resolveEffectiveFxStyle('random', () => 0.2, storage), 'flat');
  assert.equal(prefs.resolveEffectiveFxStyle('random', () => 0.8, storage), 'felt');
  assert.equal(prefs.FX_STYLE_OPTIONS.length, 3);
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
    maxCacheBytes: 1000, // small quota to deterministically test LRU eviction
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
    fetchImpl: async (url) => {
      fetchCalls += 1;
      const payload = new Uint8Array(600);
      return new Response(payload, { status: 200, headers: { 'Content-Type': 'image/webp' } });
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

  // 1) First load fetches from network & writes to Web Cache Storage
  const r1 = await cache.loadPackBitmap(packA);
  assert.equal(r1.ok, true);
  assert.equal(r1.fromCache, false);
  assert.equal(fetchCalls, 1);
  assert.equal(store.size, 1);
  assert.equal(cache.getActiveBitmapPackId(), 'pack-a');

  // 2) Loading packB (600B + 600B > 1000B quota) evicts oldest packA from LRU AND immediately closes packA's ImageBitmap
  const r2 = await cache.loadPackBitmap(packB);
  assert.equal(r2.ok, true);
  assert.equal(cache.getActiveBitmapPackId(), 'pack-b');
  assert.equal(closedBitmaps.length, 1, 'previous ImageBitmap must be closed immediately on pack switch');
  assert.equal(deletes.length, 1, 'oldest packA must be evicted from Cache Storage under LRU cap');
  assert.ok(deletes[0].endsWith('assets/a.webp'));

  // 3) Schedule 3s auto-release after playback finishes -> fires bitmap.close()
  cache.scheduleReleaseAfterPlay('pack-b', 3000);
  const releaseTimer = scheduledTimers.find((t) => !t.cleared && t.ms === 3000);
  assert.ok(releaseTimer, 'must schedule 3000ms grace release timer');
  releaseTimer.fn();
  assert.equal(closedBitmaps.length, 2, 'active ImageBitmap must be closed 3s after playback finishes');
  assert.equal(cache.getActiveBitmapPackId(), null);

  // 4) Reloading packB hits Cache Storage directly (0 extra fetch calls)
  const r2Cached = await cache.loadPackBitmap(packB);
  assert.equal(r2Cached.ok, true);
  assert.equal(r2Cached.fromCache, true);
  assert.equal(fetchCalls, 2);

  // 5) 300ms timeout fallback test
  const slowCache = new mod.FxAssetCache({
    baseUrl: 'https://momoyu.dianmm.site/fx-packs/v1/',
    defaultTimeoutMs: 30,
    cachesImpl: null,
    storageImpl: createMemoryStorage(),
    fetchImpl: () => new Promise(() => {}), // never resolves
  });
  const timedOut = await slowCache.loadPackBitmap(makePack({ packId: 'slow-pack', atlasFile: 'assets/slow.webp' }), {
    timeoutMs: 25,
  });
  assert.equal(timedOut.ok, false);
  assert.equal(timedOut.reason, 'timeout');
  assert.equal(timedOut.bitmap, null);
});

test('fxAtlasPlayer: frame advance, hitStopMs freeze, behind-kb/front-kb layers, white-base tinting & accessoryAnchors interpolation', async () => {
  const playerMod = await loadTsModule('src/fxAtlas/fxAtlasPlayer.ts');
  const cacheMod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');

  // 1) Accessory anchors linear interpolation
  const anchors = {
    keyframes: [
      { frame: 0, headTop: [100, 80, 0, 1.0], face: [100, 120, 0, 1.0], neck: [100, 180, 0, 1.0] },
      { frame: 4, headTop: [140, 60, 0.4, 1.2], face: [140, 100, 0.4, 1.2], neck: [120, 170, 0.2, 1.0], hideFace: true },
    ],
  };
  const mid = playerMod.interpolateAccessoryAnchors(anchors, 2);
  assert.deepEqual(mid.headTop, [120, 70, 0.2, 1.1]);
  assert.deepEqual(mid.neck, [110, 175, 0.1, 1.0]);
  const end = playerMod.interpolateAccessoryAnchors(anchors, 4);
  assert.equal(end.hideFace, true);

  // 2) White-base offscreen tinting
  const ops = [];
  const mockCanvasFactory = (w, h) => ({
    width: w,
    height: h,
    getContext: () => ({
      globalCompositeOperation: 'source-over',
      globalAlpha: 1,
      fillStyle: '',
      clearRect: () => ops.push('clearRect'),
      drawImage: () => ops.push('drawImage'),
      save: () => {},
      restore: () => {},
      fillRect: function () {
        ops.push(`fillRect:${this.globalCompositeOperation}:${this.fillStyle}`);
      },
    }),
  });

  let now = 0;
  let accessoryCalls = 0;
  let completed = false;
  const fakeCache = new cacheMod.FxAssetCache({ cachesImpl: null, storageImpl: createMemoryStorage() });

  const player = new playerMod.FxAtlasPlayer({
    cache: fakeCache,
    nowImpl: () => now,
    canvasFactory: mockCanvasFactory,
    onAccessoryRender: () => {
      accessoryCalls += 1;
    },
    onPlayAudio: () => {},
  });

  const whitePack = makePack({
    packId: 'visit-slap-white-base',
    frameCount: 6,
    fps: 10, // 100ms per frame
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

  assert.ok(ops.some((op) => op.includes('multiply:#f2a452')), 'white-base pack must be tinted via multiply blend');

  // Advance in realistic RAF steps to frame 2 (200ms) -> triggers 120ms hitStop
  for (const t of [60, 120, 180, 220]) {
    now = t;
    player.step(now);
  }
  const snapHit = player.getSnapshot('visit-front');
  assert.equal(snapHit.frameIndex, 2);
  assert.equal(snapHit.isHitStopped, true);

  // Advance 80ms inside hitStop -> frame stays frozen at 2!
  now = 300;
  player.step(now);
  assert.equal(player.getSnapshot('visit-front').frameIndex, 2);

  // Advance past hitStop + render behind-kb vs front-kb separately
  for (const t of [380, 460]) {
    now = t;
    player.step(now);
  }
  assert.ok(player.getSnapshot('visit-front').frameIndex >= 3);

  const drawnCalls = [];
  const mockCtx = {
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    drawImage: (...args) => drawnCalls.push(args),
  };

  assert.equal(player.renderLayer(mockCtx, 'behind-kb', 420, 440), 1);
  assert.equal(player.renderLayer(mockCtx, 'front-kb', 420, 440), 1);
  assert.equal(drawnCalls.length, 2);
  assert.equal(accessoryCalls, 1, 'accessory bridge must run for front-kb slot with anchors');

  // Finish playback
  for (let t = 550; t <= 1200; t += 100) {
    now = t;
    player.step(now);
  }
  assert.equal(completed, true);
});

test('Social 15 kinds: coffee/fireworks/pomodoro incoming preserved, counter_slap meteor & whisper sticker mutual exclusion', async () => {
  const guestMod = await loadTsModule('src/social/guestCatStage.ts');

  // Verify all 15 kinds map cleanly and coffee/fireworks/pomodoro do NOT fall back to wave
  assert.equal(guestMod.resolveGuestVisitKind('coffee'), 'coffee');
  assert.equal(guestMod.resolveGuestVisitKind('fireworks'), 'fireworks');
  assert.equal(guestMod.resolveGuestVisitKind('pomodoro'), 'pomodoro');
  assert.equal(guestMod.resolveGuestVisitKind('mischief'), 'mischief');
  assert.equal(guestMod.resolveGuestVisitKind('offer'), 'offer');
  assert.equal(guestMod.resolveGuestVisitKind('peek'), 'peek');
  assert.equal(guestMod.resolveGuestVisitKind('sync_typing'), 'sync_typing');
  assert.equal(guestMod.resolveGuestVisitKind('highfive'), 'highfive');
  assert.equal(guestMod.resolveGuestVisitKind('wave'), 'wave');
  assert.equal(guestMod.resolveGuestVisitKind('whisper'), 'peek');
  assert.equal(guestMod.resolveGuestVisitKind('counter_slap'), 'counter_slap');
  assert.equal(guestMod.resolveGuestVisitKind('counter_caught'), 'counter_caught');
  assert.equal(guestMod.resolveGuestVisitKind('counter_hug'), 'counter_hug');

  // Verify counter click mapping (clicking coffee or mischief triggers counter_slap meteor!)
  assert.equal(guestMod.resolveCounterKindForVisit('coffee'), 'counter_slap');
  assert.equal(guestMod.resolveCounterKindForVisit('mischief'), 'counter_slap');
  assert.equal(guestMod.resolveCounterKindForVisit('peek'), 'counter_caught');
  assert.equal(guestMod.resolveCounterKindForVisit('offer'), 'counter_hug');

  // Verify petFriendStage enforces strict mutual exclusion with #sticker-morph-stage
  const petFriendSrc = fs.readFileSync(path.join(repoRoot, 'src/social/petFriendStage.ts'), 'utf8');
  assert.ok(petFriendSrc.includes('guestStage?.clear()'), 'sticker morph must clear guestStage');
  assert.ok(
    petFriendSrc.includes('stickerMorphStage.cancel()'),
    'incoming/outgoing visits must cancel active sticker morph',
  );
  assert.ok(
    petFriendSrc.includes("payload.kind === 'travel_postcard' || payload.kind === 'travel_reply'"),
    'travel_postcard/travel_reply must remain lightweight',
  );

  // Verify companion settings only adds 1 compact segmented switch for fx style
  const companionSrc = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');
  assert.ok(companionSrc.includes('id="row-fx-style"'), 'companion settings must include row-fx-style');
  assert.ok(companionSrc.includes('data-fx-style'), 'companion settings must bind data-fx-style buttons');
});

test('Full 24-pack catalog selector coverage (including 4 new Tier 2 heavyweights)', async () => {
  const cacheMod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');
  const fullCatalog = {
    schemaVersion: 1,
    packs: [
      makePack({ packId: 'visit-slap-black', category: 'visit', style: 'flat', actors: ['black'] }),
      makePack({ packId: 'visit-slap-ragdoll', category: 'visit', style: 'flat', actors: ['ragdoll'] }),
      makePack({ packId: 'visit-slap-calico', category: 'visit', style: 'flat', actors: ['calico'] }),
      makePack({ packId: 'visit-slap-white-base', category: 'visit', style: 'universal', actors: ['white-base'] }),
      makePack({ packId: 'visit-mischief-black', category: 'visit', style: 'flat', actors: ['black'], zLayer: 'behind-kb' }),
      makePack({ packId: 'visit-mischief-ragdoll', category: 'visit', style: 'flat', actors: ['ragdoll'], zLayer: 'behind-kb' }),
      makePack({ packId: 'visit-mischief-calico', category: 'visit', style: 'flat', actors: ['calico'], zLayer: 'behind-kb' }),
      makePack({ packId: 'visit-mischief-white-base', category: 'visit', style: 'universal', actors: ['white-base'], zLayer: 'behind-kb' }),
      makePack({ packId: 'visit-offer-black', category: 'visit', style: 'flat', actors: ['black'] }),
      makePack({ packId: 'visit-offer-ragdoll', category: 'visit', style: 'flat', actors: ['ragdoll'] }),
      makePack({ packId: 'visit-offer-calico', category: 'visit', style: 'flat', actors: ['calico'] }),
      makePack({ packId: 'visit-peek-black', category: 'visit', style: 'flat', actors: ['black'], zLayer: 'behind-kb' }),
      makePack({ packId: 'visit-peek-ragdoll', category: 'visit', style: 'flat', actors: ['ragdoll'], zLayer: 'behind-kb' }),
      makePack({ packId: 'visit-peek-calico', category: 'visit', style: 'flat', actors: ['calico'], zLayer: 'behind-kb' }),
      makePack({ packId: 'fx-prop-iced-coffee', category: 'prop', style: 'universal', actors: ['universal'] }),
      makePack({ packId: 'fx-prop-fireworks', category: 'prop', style: 'universal', actors: ['universal'] }),
      makePack({ packId: 'fx-prop-pomodoro', category: 'prop', style: 'universal', actors: ['universal'] }),
      makePack({ packId: 'fx-prop-impact-pow', category: 'prop', style: 'universal', actors: ['universal'] }),
      makePack({ packId: 'handover-flat-black-calico', category: 'handover', style: 'flat', actors: ['black', 'calico'], zLayer: 'behind-kb' }),
      makePack({ packId: 'handover-flat-ragdoll-black', category: 'handover', style: 'flat', actors: ['ragdoll', 'black'], zLayer: 'behind-kb' }),
      makePack({ packId: 'handover-felt-duel', category: 'handover', style: 'felt', actors: ['black', 'calico'], zLayer: 'behind-kb' }),
      makePack({ packId: 'visit-flat-coffee-slap', category: 'visit', style: 'flat', actors: ['black', 'calico'] }),
      makePack({ packId: 'visit-felt-coffee-slap', category: 'visit', style: 'felt', actors: ['black', 'calico'] }),
      makePack({ packId: 'visit-felt-fireworks', category: 'visit', style: 'felt', actors: ['black', 'calico'], zLayer: 'behind-kb' }),
    ],
  };

  assert.equal(fullCatalog.packs.length, 24);
  const hit = new Set();

  // Handover 3 Tier-2 packs (P1: strictly match winner === toBreedId!)
  const h1 = cacheMod.selectHandoverPack(fullCatalog, 'calico', 'black', 'flat');
  const h2 = cacheMod.selectHandoverPack(fullCatalog, 'black', 'ragdoll', 'flat');
  const h3 = cacheMod.selectHandoverPack(fullCatalog, 'calico', 'black', 'felt');
  const hNoWinner = cacheMod.selectHandoverPack(fullCatalog, 'black', 'calico', 'flat');
  assert.equal(h1?.packId, 'handover-flat-black-calico');
  assert.equal(h2?.packId, 'handover-flat-ragdoll-black');
  assert.equal(h3?.packId, 'handover-felt-duel');
  assert.equal(hNoWinner, null, 'must return null when no pack has winner === toBreedId (prevents reversed ending)');
  [h1, h2, h3].forEach((p) => hit.add(p.packId));

  // Visit Tier-2 heavyweights (P1: dual-cat packs only match when {host, guest} strictly match actors)
  const vFlatCoffee = cacheMod.selectVisitPack(fullCatalog, 'coffee', 'calico', 'flat', 'black');
  const vFeltCoffee = cacheMod.selectVisitPack(fullCatalog, 'coffee', 'calico', 'felt', 'black');
  const vFeltFw = cacheMod.selectVisitPack(fullCatalog, 'fireworks', 'calico', 'felt', 'black');
  const vWrongHostCoffee = cacheMod.selectVisitPack(fullCatalog, 'coffee', 'calico', 'flat', 'ragdoll');
  const vSameBreedCoffee = cacheMod.selectVisitPack(fullCatalog, 'coffee', 'black', 'flat', 'black');
  assert.equal(vFlatCoffee?.packId, 'visit-flat-coffee-slap');
  assert.equal(vFeltCoffee?.packId, 'visit-felt-coffee-slap');
  assert.equal(vFeltFw?.packId, 'visit-felt-fireworks');
  assert.equal(vWrongHostCoffee, null, 'dual-cat coffee pack must NOT fire when host is ragdoll');
  assert.equal(vSameBreedCoffee, null, 'dual-cat coffee pack must NOT fire when host === guest');
  [vFlatCoffee, vFeltCoffee, vFeltFw].forEach((p) => hit.add(p.packId));

  // Tier-1 single-cat visits + Tier-2 white-base fallbacks
  for (const actor of ['black', 'ragdoll', 'calico', 'orange-tabby']) {
    const slap = cacheMod.selectVisitPack(fullCatalog, 'counter_slap', actor, 'flat');
    const mischief = cacheMod.selectVisitPack(fullCatalog, 'mischief', actor, 'flat');
    assert.ok(slap);
    assert.ok(mischief);
    hit.add(slap.packId);
    hit.add(mischief.packId);
  }
  for (const actor of ['black', 'ragdoll', 'calico']) {
    const offer = cacheMod.selectVisitPack(fullCatalog, 'offer', actor, 'flat');
    const peek = cacheMod.selectVisitPack(fullCatalog, 'peek', actor, 'flat');
    assert.ok(offer);
    assert.ok(peek);
    hit.add(offer.packId);
    hit.add(peek.packId);
  }

  // 4 universal prop overlays
  for (const prop of ['iced-coffee', 'fireworks', 'pomodoro', 'impact-pow']) {
    const p = cacheMod.selectPropPack(fullCatalog, prop);
    assert.ok(p);
    hit.add(p.packId);
  }

  assert.equal(hit.size, 24, `All 24 packs must be reachable, got ${hit.size}`);
});

test('R1 P0-1~P0-4 & P1 fixes: host override, redundant prop skip, Tier-1 loopCount, orange-tabby tintSkin, mobile anti-zoom', async () => {
  const guestMod = await loadTsModule('src/social/guestCatStage.ts');
  const playerMod = await loadTsModule('src/fxAtlas/fxAtlasPlayer.ts');
  const cacheMod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');

  // P0-1: Dual-cat visit packs and host counter_slap packs MUST take over host cat
  const dualCoffee = makePack({ packId: 'visit-flat-coffee-slap', actors: ['black', 'calico'] });
  const dualFw = makePack({ packId: 'visit-felt-fireworks', actors: ['black', 'calico'] });
  const hostSlap = makePack({ packId: 'visit-slap-black', actors: ['black'] });
  const singleMischief = makePack({ packId: 'visit-mischief-calico', actors: ['calico'] });
  assert.equal(guestMod.shouldTakeOverHostForVisitPack(dualCoffee, 'coffee'), true);
  assert.equal(guestMod.shouldTakeOverHostForVisitPack(dualFw, 'fireworks'), true);
  assert.equal(guestMod.shouldTakeOverHostForVisitPack(hostSlap, 'counter_slap'), true);
  assert.equal(guestMod.shouldTakeOverHostForVisitPack(singleMischief, 'mischief'), false);

  // P0-3: Dual-cat coffee/fireworks skip redundant prop overlays; pomodoro & impact-pow never skipped
  assert.equal(guestMod.shouldSkipRedundantPropPack(dualCoffee, 'iced-coffee'), true);
  assert.equal(guestMod.shouldSkipRedundantPropPack(dualFw, 'fireworks'), true);
  assert.equal(guestMod.shouldSkipRedundantPropPack(null, 'iced-coffee'), false);
  assert.equal(guestMod.shouldSkipRedundantPropPack(dualCoffee, 'pomodoro'), false);
  assert.equal(guestMod.shouldSkipRedundantPropPack(hostSlap, 'impact-pow'), false);

  // P0-4: Orange-tabby resolves real CatSkinConfig with furColor for white-base tinting
  const orangeSkin = guestMod.resolveSkinForVisitActor('orange-tabby');
  assert.ok(orangeSkin, 'orange-tabby must resolve to a valid CatSkinConfig');
  assert.ok(orangeSkin.furColor && orangeSkin.furColor.startsWith('#'));

  // P0-4: Tier 1 loopCount=3 keeps clip alive past 0.8s (1.5s still active!) and completes cleanly after 3 loops
  let now = 0;
  let completed = false;
  const player = new playerMod.FxAtlasPlayer({
    cache: new cacheMod.FxAssetCache({ cachesImpl: null, storageImpl: createMemoryStorage() }),
    nowImpl: () => now,
    onPlayAudio: () => {},
  });
  player.play({
    slotId: 'visit',
    pack: makePack({ packId: 'visit-mischief-white-base', frameCount: 8, fps: 10, hitStopFrames: [] }),
    bitmap: { width: 1280, height: 640 },
    loopCount: 3,
    fadeOutMs: 260,
    onComplete: () => {
      completed = true;
    },
  });
  for (let t = 100; t <= 1500; t += 100) {
    now = t;
    player.step(now);
  }
  assert.equal(completed, false, '8-frame 10fps clip with loopCount=3 must still be active at 1500ms');
  assert.equal(player.getActiveSlots().length, 1);

  for (let t = 1600; t <= 2600; t += 100) {
    now = t;
    player.step(now);
  }
  assert.equal(completed, true, '3-loop clip must complete cleanly around 2400ms');

  // P1: Mobile anti-zoom 3-layer guard in preview HTML/CSS/TS
  const previewHtml = fs.readFileSync(path.join(repoRoot, 'fx-stage2-preview.html'), 'utf8');
  const previewCss = fs.readFileSync(path.join(repoRoot, 'src/fxStage2Preview.css'), 'utf8');
  const previewTs = fs.readFileSync(path.join(repoRoot, 'src/fxStage2PreviewMain.ts'), 'utf8');
  assert.ok(previewHtml.includes('maximum-scale=1, user-scalable=no'));
  assert.ok(previewCss.includes('touch-action: manipulation'));
  assert.ok(previewTs.includes("addEventListener('gesturestart'"));
  assert.ok(previewTs.includes('fxPlayer.getActiveSlots()'), 'layerPill must read live active slots');
});

test('Foley 14-track audio routing: 6 Tier-2 packs use dedicated sfx_t2_*.mp3, audioCount===14, counter_slap durationMs===1900', async () => {
  const guestMod = await loadTsModule('src/social/guestCatStage.ts');
  const playerMod = await loadTsModule('src/fxAtlas/fxAtlasPlayer.ts');
  const cacheMod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');

  // 1) counter_slap durationMs tuned to 1900ms (aligned to 1.6s slap Foley + 2 Atlas loops)
  assert.equal(guestMod.COUNTER_SLAP_DURATION_MS, 1900);
  assert.equal(guestMod.getVisitDurationMs('counter_slap'), 1900);
  assert.equal(guestMod.getVisitDurationMs('counter_slap', 'outgoing'), 1900);

  // 2) Verify fx-catalog.v1.json has audioCount===14 and 6 distinct dedicated Tier-2 sfx_t2_*.mp3
  const scratchRoot =
    process.env.FX_SCRATCH_ROOT ||
    '/Users/zhongshuai/Library/Application Support/orca/chat-scratch/momoyu-fx-upgrade-20261218';
  const catalogCandidates = [
    path.join(scratchRoot, 'stage2-fx-pack', 'fx-catalog.v1.json'),
    '/tmp/momoyu-fx-stage2-preview-dist/fx-packs/v1/fx-catalog.v1.json',
  ];
  const catalogPath = catalogCandidates.find((p) => fs.existsSync(p));
  assert.ok(catalogPath, `Expected fx-catalog.v1.json at one of: ${catalogCandidates.join(', ')}`);

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  assert.equal(catalog.audioCount, 14, 'fx-catalog.v1.json audioCount must be 14');
  assert.equal(catalog.packs.length, 24, 'fx-catalog.v1.json must contain 24 packs');

  const tier2Ids = [
    'handover-flat-black-calico',
    'handover-flat-ragdoll-black',
    'handover-felt-duel',
    'visit-flat-coffee-slap',
    'visit-felt-coffee-slap',
    'visit-felt-fireworks',
  ];

  const playedSfx = [];
  const player = new playerMod.FxAtlasPlayer({
    cache: new cacheMod.FxAssetCache({ cachesImpl: null, storageImpl: createMemoryStorage() }),
    nowImpl: () => 0,
    onPlayAudio: (sfxFile) => playedSfx.push(sfxFile),
  });

  const tier2SfxSet = new Set();
  for (const id of tier2Ids) {
    const pack = catalog.packs.find((p) => p.packId === id);
    assert.ok(pack, `Missing Tier-2 pack ${id} in catalog`);
    assert.match(
      pack.sfxFile || '',
      /^assets\/sfx_t2_[a-z0-9_]+\.mp3$/,
      `Tier-2 pack ${id} must route to dedicated sfx_t2_*.mp3, got ${pack.sfxFile}`,
    );
    tier2SfxSet.add(pack.sfxFile);

    playedSfx.length = 0;
    player.play({
      slotId: 'tier2-audio-check',
      pack,
      bitmap: { width: 1280, height: 640 },
      sfxMuted: false,
    });
    assert.deepEqual(playedSfx, [pack.sfxFile], `FxAtlasPlayer must play exact pack.sfxFile for ${id}`);
  }
  assert.equal(tier2SfxSet.size, 6, 'All 6 Tier-2 packs must have distinct dedicated sfx_t2_*.mp3 files');

  // 3) Preview HTML copy cleaned of Lyria 4 & uses Foley copy + v2 cache-bust badge
  const previewHtml = fs.readFileSync(path.join(repoRoot, 'fx-stage2-preview.html'), 'utf8');
  assert.ok(!/Lyria\s*4/i.test(previewHtml), 'fx-stage2-preview.html must not contain legacy Lyria 4 wording');
  assert.ok(previewHtml.includes('纯物理拟音（14 条 Foley）'), 'fx-stage2-preview.html must mention 纯物理拟音（14 条 Foley）');
  assert.ok(
    previewHtml.includes('音效：纯 Foley v2（14条 0音乐 · 防缓存）'),
    'fx-stage2-preview.html must display top Foley v2 anti-cache badge',
  );
});

test('fxAssetCache v2 anti-cache: purges v1 bucket, catalog network-first no-store + ?t=, audio & atlas ?v=<sha256_12>', async () => {
  const mod = await loadTsModule('src/fxAtlas/fxAssetCache.ts');
  assert.equal(mod.FX_CACHE_STORAGE_NAME, 'momoyu-fx-packs-v2');
  assert.equal(mod.FX_LRU_INDEX_KEY, 'momoyu_fx_cache_lru_v2');

  const openedBuckets = [];
  const deletedBuckets = [];
  const v2Store = new Map();
  const v2CacheObj = {
    async match(url) {
      const entry = v2Store.get(url);
      if (!entry) return undefined;
      return new Response(entry.bytes, {
        status: 200,
        headers: { 'Content-Type': entry.contentType },
      });
    },
    async put(url, resp) {
      const buf = new Uint8Array(await resp.arrayBuffer());
      v2Store.set(url, {
        bytes: buf,
        contentType: resp.headers.get('content-type') || 'application/octet-stream',
      });
    },
    async delete(url) {
      return v2Store.delete(url);
    },
  };
  const cachesImpl = {
    async open(name) {
      openedBuckets.push(name);
      return v2CacheObj;
    },
    async delete(name) {
      deletedBuckets.push(name);
      return true;
    },
  };

  const storage = createMemoryStorage();
  storage.setItem('momoyu_fx_cache_lru_v1', '[{"url":"old","bytes":12,"lastUsedAt":1}]');

  const packSha = '45090a464d49e9847dfdac86eee4d2dfe4901e753d7b04c5d34a326fcc48b5f1';
  const audioSha = '06fd1fbffb68e305d34774fe35b98a5be552b326743fe5bba9f34584bcf77cd9';
  const sampleCatalog = {
    schemaVersion: 1,
    audioCount: 14,
    packs: [
      makePack({
        packId: 'handover-flat-black-calico',
        atlasFile: 'assets/handover-flat-black-calico.atlas.webp',
        sfxFile: 'assets/sfx_01_handover_standoff.mp3',
        sha256: packSha,
      }),
    ],
    audio: [
      {
        file: 'assets/sfx_01_handover_standoff.mp3',
        bytes: 65244,
        sha256: audioSha,
      },
    ],
  };

  const fetchRecords = [];
  let offline = false;
  const cache = new mod.FxAssetCache({
    baseUrl: 'https://example.test/fx-packs/v1/',
    cachesImpl,
    storageImpl: storage,
    nowImpl: () => 1766070000123,
    fetchImpl: async (url, init) => {
      fetchRecords.push({ url: String(url), init });
      if (offline) {
        throw new Error('offline');
      }
      if (String(url).includes('fx-catalog.v1.json')) {
        return new Response(JSON.stringify(sampleCatalog), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (String(url).includes('.mp3')) {
        return new Response(new Uint8Array([1, 2, 3, 4]), {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      }
      return new Response(new Uint8Array([5, 6, 7, 8]), {
        status: 200,
        headers: { 'Content-Type': 'image/webp' },
      });
    },
    createImageBitmapImpl: async () => ({ width: 320, height: 320, close() {} }),
  });

  // 1) Constructor immediately purges v1 bucket & legacy LRU index
  assert.deepEqual(deletedBuckets, ['momoyu-fx-packs-v1']);
  assert.equal(storage.getItem('momoyu_fx_cache_lru_v1'), null);

  // 2) loadCatalog uses cache: 'no-store' + ?t= timestamp and opens momoyu-fx-packs-v2
  const loadedCatalog = await cache.loadCatalog(1000);
  assert.ok(loadedCatalog);
  assert.equal(loadedCatalog.packs.length, 1);
  assert.equal(openedBuckets[0], 'momoyu-fx-packs-v2');
  const catalogReq = fetchRecords[0];
  assert.equal(catalogReq.init?.cache, 'no-store');
  assert.equal(catalogReq.url, 'https://example.test/fx-packs/v1/fx-catalog.v1.json?t=1766070000123');

  // 3) loadPackBitmap & loadAudio append ?v=<sha256前12位> for both fetch URL & Cache Storage key
  const bmpRes = await cache.loadPackBitmap(loadedCatalog.packs[0]);
  assert.equal(bmpRes.ok, true);
  const expectedAtlasUrl = `https://example.test/fx-packs/v1/assets/handover-flat-black-calico.atlas.webp?v=${packSha.slice(0, 12)}`;
  assert.equal(fetchRecords[1].url, expectedAtlasUrl);
  assert.equal(v2Store.has(expectedAtlasUrl), true);

  const audioRes = await cache.loadAudio('assets/sfx_01_handover_standoff.mp3');
  assert.equal(audioRes.ok, true);
  assert.equal(audioRes.fromCache, false);
  const expectedAudioUrl = `https://example.test/fx-packs/v1/assets/sfx_01_handover_standoff.mp3?v=${audioSha.slice(0, 12)}`;
  assert.equal(fetchRecords[2].url, expectedAudioUrl);
  assert.equal(v2Store.has(expectedAudioUrl), true);

  // Second loadAudio hits v2 Cache Storage (0 extra network fetch)
  const audioCached = await cache.loadAudio('assets/sfx_01_handover_standoff.mp3');
  assert.equal(audioCached.ok, true);
  assert.equal(audioCached.fromCache, true);
  assert.equal(fetchRecords.length, 3);

  // 4) Offline loadCatalog falls back cleanly to v2 Cache Storage
  offline = true;
  const offlineCache = new mod.FxAssetCache({
    baseUrl: 'https://example.test/fx-packs/v1/',
    cachesImpl,
    storageImpl: storage,
    nowImpl: () => 1766070000999,
    fetchImpl: async () => {
      throw new Error('network down');
    },
  });
  const fallbackCatalog = await offlineCache.loadCatalog(500);
  assert.ok(fallbackCatalog, 'offline loadCatalog must fall back to v2 Cache Storage');
  assert.equal(fallbackCatalog.packs[0].packId, 'handover-flat-black-calico');
});

test('Repo guardrail: 0 lines diff on src-tauri/, package.json, package-lock.json against origin/main', () => {
  const diffOut = execFileSync(
    'git',
    ['diff', 'origin/main', '--', 'src-tauri/', 'package.json', 'package-lock.json'],
    { cwd: repoRoot, encoding: 'utf8' },
  ).trim();
  assert.equal(diffOut, '', 'Must keep 0 lines diff on src-tauri/, package.json, package-lock.json');
});
