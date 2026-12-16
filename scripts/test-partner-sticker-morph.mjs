#!/usr/bin/env node
/**
 * Unit tests for Momoyu Partner Sticker + Collections + Desktop Cat 3-Stage Morph:
 * - src/stickers/stickerMeta.ts & stickerCatalog.ts (16 WebP budget <= 400KB, category & motion mapping)
 * - src/stickers/stickerStore.ts (favorites, collections CRUD, reorder, persistence, export/import)
 * - src/stickers/stickerProtocol.ts (wire encode/decode, legacy client fallback, coach auto-reply)
 * - src/stickers/stickerMorphLogic.ts (3400ms timeline, 5-burst maxPending=2 hot-swap, 0 timer leaks, suppression)
 */
import assert from 'node:assert/strict';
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
    loader: { '.webp': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {};',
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

function createFakeClock() {
  let nowMs = 0;
  let nextId = 1;
  const timers = new Map();

  const clock = {
    now: () => nowMs,
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: nowMs + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
  };

  function advance(deltaMs) {
    const target = nowMs + deltaMs;
    while (true) {
      let earliestId = null;
      let earliest = null;
      for (const [id, entry] of timers.entries()) {
        if (entry.at <= target && (!earliest || entry.at < earliest.at)) {
          earliest = entry;
          earliestId = id;
        }
      }
      if (!earliest || earliestId === null) break;
      timers.delete(earliestId);
      nowMs = earliest.at;
      earliest.fn();
    }
    nowMs = target;
  }

  return { clock, advance, pendingCount: () => timers.size, now: () => nowMs };
}

test('24 transparent WebP V2 assets exist, ip-v1 removed, stay <= 450KB, and catalog mappings match V2 spec', async () => {
  const legacyDir = path.join(repoRoot, 'src/assets/stickers/ip-v1');
  assert.equal(fs.existsSync(legacyDir), false, 'legacy src/assets/stickers/ip-v1 must be removed');

  const dir = path.join(repoRoot, 'src/assets/stickers/ip-v2');
  let totalBytes = 0;
  for (let i = 1; i <= 24; i += 1) {
    const fname = `${String(i).padStart(2, '0')}.webp`;
    const full = path.join(dir, fname);
    assert.ok(fs.existsSync(full), `missing ${fname}`);
    const stat = fs.statSync(full);
    assert.ok(stat.size > 1000, `${fname} unexpectedly tiny`);
    totalBytes += stat.size;
  }
  assert.ok(totalBytes <= 450 * 1024, `total WebP size ${totalBytes} exceeds 450KB budget`);

  const catalog = await loadTsModule('src/stickers/stickerCatalog.ts');
  assert.equal(catalog.STICKER_PACK_ID, 'momoyu-ip-v2');
  assert.equal(catalog.STICKER_CATALOG.length, 24);
  assert.equal(catalog.filterStickersByCategory('all').length, 24);
  assert.deepEqual(
    catalog.filterStickersByCategory('heimi').map((s) => s.id),
    ['01', '02', '03', '04', '05', '06', '07', '08'],
  );
  assert.deepEqual(
    catalog.filterStickersByCategory('naigai').map((s) => s.id),
    ['09', '10', '11', '12', '13', '14', '15', '16'],
  );
  assert.deepEqual(
    catalog.filterStickersByCategory('huajuan').map((s) => s.id),
    ['17', '18', '19', '20', '21', '22', '23', '24'],
  );

  // Exact motion map verification for all 24 V2 stickers
  const expectedMotions = {
    '01': 'float',
    '02': 'shrug',
    '03': 'burn',
    '04': 'bounce',
    '05': 'shrug',
    '06': 'bounce',
    '07': 'shrug',
    '08': 'shrug',
    '09': 'burn',
    '10': 'burn',
    '11': 'shrug',
    '12': 'cozy',
    '13': 'poke',
    '14': 'float',
    '15': 'cozy',
    '16': 'bounce',
    '17': 'poke',
    '18': 'bounce',
    '19': 'poke',
    '20': 'poke',
    '21': 'bounce',
    '22': 'bounce',
    '23': 'bounce',
    '24': 'float',
  };
  for (const [id, motion] of Object.entries(expectedMotions)) {
    const entry = catalog.getStickerById(id);
    assert.ok(entry, `missing sticker ${id}`);
    assert.equal(entry.motion, motion, `sticker ${id} motion mismatch`);
    assert.ok(entry.url.startsWith('data:image/webp;base64,'), `sticker ${id} asset url should resolve`);
  }

  // Zero system color emoji in sticker modules
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const file of ['stickerMeta.ts', 'stickerIcons.ts', 'stickerStore.ts', 'stickerPanelUI.ts', 'stickerMorphStage.ts']) {
    const src = fs.readFileSync(path.join(repoRoot, 'src/stickers', file), 'utf8');
    assert.equal(emojiRe.test(src), false, `System emoji detected in ${file}`);
  }
});

test('stickerStore: favorites, collections CRUD, ordering, persistence, and export/import', async () => {
  const storeMod = await loadTsModule('src/stickers/stickerStore.ts');
  const backing = new Map();
  const mockStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
  };

  let state = storeMod.loadStickerState(mockStorage);
  assert.deepEqual(state, { version: 1, favorites: [], collections: [], recentIds: [] });

  // Favorites toggle + invalid id guard
  let fav = storeMod.toggleFavoriteSticker(state, '05');
  assert.equal(fav.added, true);
  state = fav.state;
  assert.deepEqual(state.favorites, ['05']);
  fav = storeMod.toggleFavoriteSticker(state, '99');
  assert.equal(fav.added, false);
  assert.deepEqual(fav.state.favorites, ['05']);
  fav = storeMod.toggleFavoriteSticker(state, '05');
  assert.equal(fav.added, false);
  state = fav.state;
  assert.deepEqual(state.favorites, []);

  // Recent stickers capped at 5 with dedupe
  for (const id of ['01', '02', '03', '04', '05', '06', '02']) {
    state = storeMod.recordRecentSticker(state, id);
  }
  assert.deepEqual(state.recentIds, ['02', '06', '05', '04', '03']);

  // Create collection (clamps to 8 chars, rejects empty/duplicate)
  const emptyRes = storeMod.createCollection(state, '   ');
  assert.equal(emptyRes.collection, null);
  const created = storeMod.createCollection(state, '摸鱼专用超级无敌长名字', ['05', '07', '02'], 1000);
  assert.ok(created.collection);
  assert.equal(created.collection.name, '摸鱼专用超级无敌');
  assert.deepEqual(created.collection.stickerIds, ['05', '07', '02']);
  state = created.state;

  const dup = storeMod.createCollection(state, '摸鱼专用超级无敌', [], 1001);
  assert.equal(dup.collection, null);

  // Rename collection
  const renamed = storeMod.renameCollection(state, created.collection.id, '摸鱼专用');
  assert.equal(renamed.ok, true);
  state = renamed.state;
  assert.equal(state.collections[0].name, '摸鱼专用');

  // Toggle membership + reorder left/right + quick remove
  const added = storeMod.toggleStickerInCollection(state, created.collection.id, '12');
  assert.equal(added.added, true);
  state = added.state;
  assert.deepEqual(state.collections[0].stickerIds, ['05', '07', '02', '12']);

  state = storeMod.moveStickerInCollection(state, created.collection.id, '02', -1);
  assert.deepEqual(state.collections[0].stickerIds, ['05', '02', '07', '12']);
  // Boundary no-op
  state = storeMod.moveStickerInCollection(state, created.collection.id, '05', -1);
  assert.deepEqual(state.collections[0].stickerIds, ['05', '02', '07', '12']);
  state = storeMod.moveStickerInCollection(state, created.collection.id, '05', 1);
  assert.deepEqual(state.collections[0].stickerIds, ['02', '05', '07', '12']);
  state = storeMod.removeStickerFromCollection(state, created.collection.id, '07');
  assert.deepEqual(state.collections[0].stickerIds, ['02', '05', '12']);

  // Persist to localStorage['momoyu_partner_stickers_v1'] and reload
  storeMod.saveStickerState(state, mockStorage);
  assert.ok(backing.has('momoyu_partner_stickers_v1'));
  const reloaded = storeMod.loadStickerState(mockStorage);
  assert.deepEqual(reloaded, state);

  // Export & Import round-trip + invalid JSON rejection
  const exported = storeMod.exportStickerState(state);
  const imported = storeMod.importStickerState(exported);
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.state, state);
  assert.equal(storeMod.importStickerState('not-json').ok, false);
  assert.equal(storeMod.importStickerState(JSON.stringify({ version: 99 })).ok, false);

  // Delete collection
  const del = storeMod.deleteCollection(state, created.collection.id);
  assert.equal(del.deleted, true);
  assert.equal(del.state.collections.length, 0);
});

test('stickerProtocol: wire encode/decode, legacy v1 compatibility, and coach reply', async () => {
  const proto = await loadTsModule('src/stickers/stickerProtocol.ts');

  const wire = proto.encodeStickerWireMessage('12');
  assert.equal(wire.kind, 'whisper');
  assert.equal(wire.fallbackText, '[表情] 优雅摸鱼');
  assert.ok(wire.body.startsWith('[表情] 优雅摸鱼'));
  assert.equal(wire.body.includes('{'), false, 'Legacy clients must not see raw JSON');

  // Round-trip decode via whisper + zero-width marker
  const decoded = proto.decodeStickerMessage(wire.kind, wire.body);
  assert.ok(decoded);
  assert.equal(decoded.id, '12');
  assert.equal(decoded.packId, 'momoyu-ip-v2');
  assert.equal(decoded.motion, 'cozy');
  assert.equal(decoded.label, '优雅摸鱼');

  // Resilient fallback if transport strips zero-width characters
  const stripped = proto.stripStickerWireMarker(wire.body);
  assert.equal(stripped, '[表情] 优雅摸鱼');
  const decodedFromPlain = proto.decodeStickerMessage('whisper', stripped);
  assert.ok(decodedFromPlain);
  assert.equal(decodedFromPlain.id, '12');

  // Legacy v1 JSON payload (01..16) smoothly maps to V2 to prevent broken images
  for (let i = 1; i <= 16; i += 1) {
    const legacyId = String(i).padStart(2, '0');
    const legacyJson = JSON.stringify({
      v: 1,
      packId: 'momoyu-ip-v1',
      id: legacyId,
      label: '旧表情',
      text: '[表情] 旧表情',
    });
    const compat = proto.decodeStickerMessage('sticker', legacyJson);
    assert.ok(compat, `legacy v1 sticker ${legacyId} should decode`);
    assert.equal(compat.id, legacyId);
    assert.equal(compat.packId, 'momoyu-ip-v2');
  }
  // Legacy v1 plain text label fallback also maps without broken images
  const legacyPlain = proto.decodeStickerMessage('whisper', '[表情] 摸鱼中勿扰');
  assert.ok(legacyPlain);
  assert.equal(legacyPlain.id, '05');
  assert.equal(legacyPlain.packId, 'momoyu-ip-v2');

  // Future kind='sticker' JSON payload support
  const jsonMsg = proto.encodeStickerJsonMessage('21');
  assert.equal(jsonMsg.kind, 'sticker');
  const decodedJson = proto.decodeStickerMessage(jsonMsg.kind, jsonMsg.body);
  assert.ok(decodedJson);
  assert.equal(decodedJson.id, '21');
  assert.equal(decodedJson.motion, 'bounce');

  // Unknown future sticker degrades cleanly to readable Chinese text
  const unknownJson = JSON.stringify({
    v: 1,
    packId: 'momoyu-ip-v99',
    id: '99',
    label: '神秘彩蛋',
    text: '[表情] 神秘彩蛋',
  });
  assert.equal(proto.decodeStickerMessage('sticker', unknownJson), null);
  assert.equal(proto.getReadableStickerFallbackText('sticker', unknownJson), '[表情] 神秘彩蛋');

  // Regular text does not false-positive as sticker
  assert.equal(proto.decodeStickerMessage('whisper', '喝杯冰拿铁歇五分钟？'), null);

  // Coach reply never echoes identical sticker id across all 24
  for (let i = 1; i <= 24; i += 1) {
    const sentId = String(i).padStart(2, '0');
    const reply = proto.pickCoachReplySticker(sentId, () => 0.3);
    assert.ok(reply);
    assert.notEqual(reply.id, sentId);
  }
});

test('StickerMorphQueueScheduler: exact 3400ms 3-stage timeline, 5-burst maxPending=2 hot-swap, tap extend, 0 timer leaks', async () => {
  const logic = await loadTsModule('src/stickers/stickerMorphLogic.ts');
  const { clock, advance, pendingCount } = createFakeClock();
  const events = [];

  const sched = new logic.StickerMorphQueueScheduler(
    {
      onStartSquash: (r) => events.push(`squash:${r.stickerId}@${clock.now()}`),
      onCatHideAndStickerPop: (r) => events.push(`pop:${r.stickerId}@${clock.now()}`),
      onHotSwapPoof: (r) => events.push(`hotswap:${r.stickerId}@${clock.now()}`),
      onEnterPerform: (r) => events.push(`perform:${r.stickerId}@${clock.now()}`),
      onEnterRestore: (r) => events.push(`restore:${r.stickerId}@${clock.now()}`),
      onRestoreShowCat: (r) => events.push(`showcat:${r.stickerId}@${clock.now()}`),
      onIdle: () => events.push(`idle@${clock.now()}`),
    },
    { clock },
  );

  // 1. Single morph exact 3400ms timeline
  sched.enqueue({ stickerId: '07', label: '戳戳搭子', motion: 'poke', role: 'guest', senderName: '花卷' });
  assert.equal(sched.getPhase(), 'poof-in');
  advance(130);
  advance(120); // t=250ms -> perform
  assert.equal(sched.getPhase(), 'perform');
  // Tap once extends by 400ms (max 1 time)
  assert.deepEqual(sched.handleTap(), { accepted: true, extended: true });
  assert.deepEqual(sched.handleTap(), { accepted: true, extended: false });
  advance(3200); // 2800 + 400 = 3200ms perform -> restore at 3450
  assert.equal(sched.getPhase(), 'restore');
  advance(350); // restore completes at 3800ms
  assert.equal(sched.getPhase(), 'idle');
  assert.equal(sched.getActiveTimerCount(), 0);
  assert.equal(pendingCount(), 0);
  assert.deepEqual(events, [
    'squash:07@0',
    'pop:07@130',
    'perform:07@250',
    'restore:07@3450',
    'showcat:07@3620',
    'idle@3800',
  ]);

  // 2. 5 rapid-fire triggers -> keeps only active #1 + latest 2 (#4, #5), hot-swaps without cat blink
  events.length = 0;
  for (const id of ['01', '02', '03', '04', '05']) {
    sched.enqueue({ stickerId: id, label: id, motion: 'burn', role: 'self' });
  }
  assert.deepEqual(
    sched.getPending().map((p) => p.stickerId),
    ['04', '05'],
  );
  // Advance 700ms -> hot-swap directly to 04 (no restore/showcat blink!)
  advance(700);
  assert.equal(sched.getActive().stickerId, '04');
  assert.equal(sched.getPhase(), 'hot-swap');
  assert.equal(events.some((e) => e.startsWith('restore:') || e.startsWith('showcat:')), false);

  // Advance another 700ms -> hot-swap directly to 05
  advance(700);
  assert.equal(sched.getActive().stickerId, '05');
  assert.equal(sched.getPending().length, 0);

  // Finish 05 completely (160ms hot-swap + 2800ms perform + 350ms restore = 3310ms)
  advance(3400);
  assert.equal(sched.getPhase(), 'idle');
  assert.equal(sched.getActiveTimerCount(), 0);
  assert.equal(pendingCount(), 0);
  assert.equal(events.some((e) => e.includes(':02@') || e.includes(':03@')), false);
  assert.ok(events.some((e) => e.startsWith('hotswap:04@')));
  assert.ok(events.some((e) => e.startsWith('hotswap:05@')));

  // 3. Mid-flight cancel leaves 0 leaked timers
  sched.enqueue({ stickerId: '12', label: '贴贴～', motion: 'cozy', role: 'self' });
  advance(150);
  assert.ok(sched.getActiveTimerCount() > 0);
  sched.cancel();
  assert.equal(sched.getPhase(), 'idle');
  assert.equal(sched.getActiveTimerCount(), 0);
  assert.equal(pendingCount(), 0);
});

test('shouldSuppressStickerMorph: remote/outgoing strict silence vs manual replay rules', async () => {
  const logic = await loadTsModule('src/stickers/stickerMorphLogic.ts');
  const clear = {
    dnd: false,
    quietMode: false,
    privacyActive: false,
    fullscreenYielded: false,
    displaySleeping: false,
  };

  assert.equal(logic.shouldSuppressStickerMorph({ ...clear, source: 'incoming' }), false);
  assert.equal(logic.shouldSuppressStickerMorph({ ...clear, source: 'outgoing' }), false);
  assert.equal(logic.shouldSuppressStickerMorph({ ...clear, source: 'manual_replay' }), false);

  // Any guard suppresses incoming & outgoing
  for (const key of ['dnd', 'quietMode', 'privacyActive', 'fullscreenYielded', 'displaySleeping']) {
    assert.equal(
      logic.shouldSuppressStickerMorph({ ...clear, [key]: true, source: 'incoming' }),
      true,
      `incoming should be suppressed when ${key}=true`,
    );
    assert.equal(
      logic.shouldSuppressStickerMorph({ ...clear, [key]: true, source: 'outgoing' }),
      true,
      `outgoing should be suppressed when ${key}=true`,
    );
  }

  // Manual "再看变身": blocked by hard env guards, allowed under dnd / quietMode for explicit preview
  for (const hardKey of ['privacyActive', 'fullscreenYielded', 'displaySleeping']) {
    assert.equal(
      logic.shouldSuppressStickerMorph({ ...clear, [hardKey]: true, source: 'manual_replay' }),
      true,
      `manual_replay must be suppressed when ${hardKey}=true`,
    );
  }
  assert.equal(
    logic.shouldSuppressStickerMorph({ ...clear, dnd: true, source: 'manual_replay' }),
    false,
    'manual_replay allowed under dnd for explicit local preview',
  );
  assert.equal(
    logic.shouldSuppressStickerMorph({ ...clear, quietMode: true, source: 'manual_replay' }),
    false,
    'manual_replay allowed under quietMode for explicit local preview',
  );
});
