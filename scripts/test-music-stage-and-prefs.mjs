#!/usr/bin/env node
/**
 * Comprehensive unit & compliance tests for:
 * - src/deskPrefs.ts
 * - src/hydrateReminder.ts
 * - src/plugins/deskMusicStageBridge.ts
 * - src/plugins/deskMusicStageEngine.ts
 * - src/plugins/deskMusicStagePlugin.ts
 * - src/plugins/registry.ts & src/plugins/toolboxOrder.ts registration
 *
 * Run with:
 *   /opt/homebrew/bin/node --experimental-strip-types --test scripts/test-music-stage-and-prefs.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

// Direct native Node --experimental-strip-types imports for zero-Tauri pure TS modules
import {
  HYDRATE_ACTIVE_DURATION_MS,
  HYDRATE_REMINDER_MESSAGES,
  createHydrateReminderController,
  isInQuietNightWindow,
  shouldFireHydrateReminder,
} from '../src/hydrateReminder.ts';
import {
  DJ_STYLES,
  DJ_STYLE_LIST,
  DeskMusicStageEngine,
  PIANO_SONGS,
  PIANO_SONG_LIST,
  createDeskMusicStageEngine,
  noteToFrequency,
} from '../src/plugins/deskMusicStageEngine.ts';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadBundledTs(relPath, tauriHooks = null) {
  globalThis.__MOMOYU_TEST_TAURI__ = tauriHooks || {
    emitted: [],
    listeners: new Map(),
  };
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    loader: { '.webp': 'dataurl', '.png': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri-and-other-plugins',
        setup(build) {
          build.onResolve(
            { filter: /^@tauri-apps\/api\/(event|core)$/ },
            (args) => ({ path: args.path, namespace: 'tauri-mock' }),
          );
          build.onResolve(
            { filter: /\?url$/ },
            (args) => ({ path: args.path, namespace: 'url-stub' }),
          );
          build.onResolve(
            {
              filter:
                /^\.\/(workdayMoneyDrawerPlugin|roomLayoutSimPlugin|catHabitRpgPlugin|warmReceiptMakerPlugin|warmCardStudioPlugin|travelFrogPlugin|lunchWheelPlugin|focusTimerPlugin|catImageStudioPlugin|paperPdfWorkshopPlugin)$/,
            },
            (args) => ({ path: args.path, namespace: 'plugin-stub' }),
          );
          build.onLoad({ filter: /.*/, namespace: 'url-stub' }, () => ({
            contents: 'export default "stub-url";',
            loader: 'js',
          }));
          build.onLoad({ filter: /.*/, namespace: 'tauri-mock' }, () => ({
            contents: `
              export async function invoke() { return null; }
              export async function emit(event, payload) {
                const h = globalThis.__MOMOYU_TEST_TAURI__;
                if (h) h.emitted.push({ event, payload });
              }
              export async function listen(event, cb) {
                const h = globalThis.__MOMOYU_TEST_TAURI__;
                if (!h) return () => {};
                if (!h.listeners.has(event)) h.listeners.set(event, new Set());
                h.listeners.get(event).add(cb);
                return () => {
                  const s = h.listeners.get(event);
                  if (s) s.delete(cb);
                };
              }
            `,
            loader: 'js',
          }));
          build.onLoad({ filter: /.*/, namespace: 'plugin-stub' }, () => ({
            contents: 'export default { id: "stub", version: "1.0.0", renderView() {} };',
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

function installBrowserEnv({ withTauri = false } = {}) {
  const prevWindow = globalThis.window;
  const prevStorage = globalThis.localStorage;
  const prevCustomEvent = globalThis.CustomEvent;

  const store = new Map();
  const listeners = new Map();

  class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  }

  const localStorageMock = {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };

  const win = {
    localStorage: localStorageMock,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      const set = listeners.get(type);
      if (set) set.delete(fn);
    },
    dispatchEvent(ev) {
      const set = listeners.get(ev.type);
      if (!set) return true;
      for (const fn of Array.from(set)) fn(ev);
      return true;
    },
  };
  if (withTauri) {
    win.__TAURI_INTERNALS__ = {};
  }

  globalThis.window = win;
  globalThis.localStorage = localStorageMock;
  globalThis.CustomEvent = MockCustomEvent;

  return {
    store,
    win,
    restore() {
      globalThis.window = prevWindow;
      globalThis.localStorage = prevStorage;
      globalThis.CustomEvent = prevCustomEvent;
    },
  };
}

function createFakeAudioContext() {
  const createdNodes = [];
  const startedSources = [];
  let closed = false;

  const makeParam = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });

  const trackNode = (kind) => {
    const node = {
      kind,
      connected: false,
      disconnected: false,
      onended: null,
      connect() {
        this.connected = true;
      },
      disconnect() {
        this.disconnected = true;
      },
    };
    createdNodes.push(node);
    return node;
  };

  const ctx = {
    sampleRate: 44100,
    currentTime: 0,
    get state() {
      return closed ? 'closed' : 'running';
    },
    destination: { kind: 'destination' },
    async resume() {},
    async close() {
      closed = true;
    },
    createGain() {
      const n = trackNode('gain');
      n.gain = makeParam();
      return n;
    },
    createBiquadFilter() {
      const n = trackNode('filter');
      n.type = 'lowpass';
      n.frequency = makeParam();
      n.Q = makeParam();
      return n;
    },
    createOscillator() {
      const n = trackNode('osc');
      n.type = 'sine';
      n.frequency = makeParam();
      n.start = () => startedSources.push(n);
      n.stop = () => {};
      return n;
    },
    createBuffer(channels, length, sampleRate) {
      const arr = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData() {
          return arr;
        },
      };
    },
    createBufferSource() {
      const n = trackNode('bufferSource');
      n.buffer = null;
      n.start = () => startedSources.push(n);
      n.stop = () => {};
      return n;
    },
  };

  return {
    ctx,
    createdNodes,
    startedSources,
    isClosed: () => closed,
    flushEnded() {
      for (const s of startedSources) {
        if (typeof s.onended === 'function') s.onended();
      }
    },
  };
}

function createFakeCanvas2D() {
  const ops = [];
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    translate() { ops.push('translate'); },
    rotate() { ops.push('rotate'); },
    beginPath() { ops.push('beginPath'); },
    closePath() { ops.push('closePath'); },
    moveTo() { ops.push('moveTo'); },
    lineTo() { ops.push('lineTo'); },
    arcTo() { ops.push('arcTo'); },
    arc() { ops.push('arc'); },
    fill() { ops.push('fill'); },
    stroke() { ops.push('stroke'); },
    fillRect() { ops.push('fillRect'); },
    fillText() { ops.push('fillText'); },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    roundRect() {
      throw new Error('Safari 13-15 incompatibility: ctx.roundRect must NOT be called');
    },
  };
  return { ctx, ops };
}

test('deskPrefs: quiet defaults, validation, persistence, browser fallback & cross-window sync', async () => {
  const tauri = { emitted: [], listeners: new Map() };
  const env = installBrowserEnv({ withTauri: true });
  try {
    const mod = await loadBundledTs('src/deskPrefs.ts', tauri);

    assert.equal(mod.DESK_PREFS_STORAGE_KEY, 'momoyu_desk_prefs_v1');
    assert.equal(mod.DESK_PREFS_EVENT, 'momoyu-desk-prefs-updated');
    assert.deepEqual(mod.DEFAULT_DESK_PREFS, {
      keyboardRgbMode: 'off',
      comboStarsEnabled: false,
      holidayHeadwearEnabled: true,
      softHoverFadeEnabled: false,
      hydrateReminderMinutes: 0,
    });

    assert.deepEqual(mod.loadDeskPrefs(), mod.DEFAULT_DESK_PREFS);

    // Invalid values are sanitized cleanly back to defaults
    env.store.set(
      mod.DESK_PREFS_STORAGE_KEY,
      JSON.stringify({
        keyboardRgbMode: 'invalid-rainbow',
        comboStarsEnabled: 'yes',
        hydrateReminderMinutes: 15,
        softHoverFadeEnabled: true,
      }),
    );
    const sanitized = mod.loadDeskPrefs();
    assert.equal(sanitized.keyboardRgbMode, 'off');
    assert.equal(sanitized.comboStarsEnabled, false);
    assert.equal(sanitized.hydrateReminderMinutes, 0);
    assert.equal(sanitized.softHoverFadeEnabled, true);

    const received = [];
    const unsub = mod.subscribeDeskPrefs((p) => received.push(p));

    // Wait a microtask so async Tauri listen attaches
    await Promise.resolve();

    const saved = mod.saveDeskPrefs({
      keyboardRgbMode: 'starlight',
      comboStarsEnabled: true,
      hydrateReminderMinutes: 45,
    });
    assert.equal(saved.keyboardRgbMode, 'starlight');
    assert.equal(saved.comboStarsEnabled, true);
    assert.equal(saved.hydrateReminderMinutes, 45);
    assert.equal(saved.softHoverFadeEnabled, true);
    assert.equal(tauri.emitted.length, 1);
    assert.equal(tauri.emitted[0].event, 'momoyu-desk-prefs-updated');
    assert.equal(received.length, 1);
    assert.equal(received[0].keyboardRgbMode, 'starlight');

    // Cross-window Tauri event delivery
    const tauriCallbacks = Array.from(tauri.listeners.get('momoyu-desk-prefs-updated') || []);
    assert.equal(tauriCallbacks.length, 1);
    tauriCallbacks[0]({ payload: { ...saved, hydrateReminderMinutes: 60 } });
    assert.equal(received.length, 2);
    assert.equal(received[1].hydrateReminderMinutes, 60);

    // Browser storage event delivery
    env.store.set(
      mod.DESK_PREFS_STORAGE_KEY,
      JSON.stringify({ ...saved, hydrateReminderMinutes: 0, keyboardRgbMode: 'warm' }),
    );
    env.win.dispatchEvent({ type: 'storage', key: mod.DESK_PREFS_STORAGE_KEY });
    assert.equal(received.length, 3);
    assert.equal(received[2].keyboardRgbMode, 'warm');

    unsub();
    mod.saveDeskPrefs({ keyboardRgbMode: 'cyber' });
    assert.equal(received.length, 3, 'unsubscribed listener must stop receiving updates');
  } finally {
    env.restore();
  }

  // Pure browser preview mode (no Tauri internals) works cleanly without throwing
  const browserOnly = installBrowserEnv({ withTauri: false });
  try {
    const mod = await loadBundledTs('src/deskPrefs.ts', { emitted: [], listeners: new Map() });
    const next = mod.saveDeskPrefs({ keyboardRgbMode: 'warm' });
    assert.equal(next.keyboardRgbMode, 'warm');
    assert.equal(mod.loadDeskPrefs().keyboardRgbMode, 'warm');
  } finally {
    browserOnly.restore();
  }
});

test('hydrateReminder: 23:00-07:00 quiet night window, all external gates, 30s auto-hide, and acknowledge reset', () => {
  assert.ok(HYDRATE_REMINDER_MESSAGES.length >= 4);
  assert.equal(HYDRATE_ACTIVE_DURATION_MS, 30_000);

  // Night quiet window boundary checks
  assert.equal(isInQuietNightWindow(new Date(2026, 11, 18, 22, 59, 59)), false);
  assert.equal(isInQuietNightWindow(new Date(2026, 11, 18, 23, 0, 0)), true);
  assert.equal(isInQuietNightWindow(new Date(2026, 11, 19, 0, 0, 0)), true);
  assert.equal(isInQuietNightWindow(new Date(2026, 11, 19, 6, 59, 59)), true);
  assert.equal(isInQuietNightWindow(new Date(2026, 11, 19, 7, 0, 0)), false);
  assert.equal(isInQuietNightWindow(new Date(2026, 11, 19, 14, 30, 0)), false);

  const dayStart = new Date(2026, 11, 18, 10, 0, 0).getTime();
  const after45m = dayStart + 45 * 60 * 1000;

  // Every external suppression gate must block firing
  const baseState = { active: false, lastCycleResetMs: dayStart };
  assert.equal(shouldFireHydrateReminder(baseState, { intervalMinutes: 0, nowMs: after45m }), false);
  assert.equal(shouldFireHydrateReminder(baseState, { intervalMinutes: 45, nowMs: after45m }), true);
  for (const flag of [
    'quietMode',
    'dnd',
    'privacyActive',
    'fullscreenYielded',
    'displaySleeping',
    'draggingOrSulking',
  ]) {
    assert.equal(
      shouldFireHydrateReminder(baseState, {
        intervalMinutes: 45,
        nowMs: after45m,
        [flag]: true,
      }),
      false,
      `gate ${flag} must block hydrate reminder`,
    );
  }

  // Night window blocks firing even when elapsed >= 45m
  const nightDue = new Date(2026, 11, 18, 23, 15, 0).getTime();
  assert.equal(
    shouldFireHydrateReminder(
      { active: false, lastCycleResetMs: nightDue - 50 * 60 * 1000 },
      { intervalMinutes: 45, nowMs: nightDue },
    ),
    false,
  );

  // Full controller lifecycle
  const shown = [];
  const hidden = [];
  const ctrl = createHydrateReminderController({
    onShow: (msg) => shown.push(msg),
    onHide: (reason) => hidden.push(reason),
  });

  // First tick anchors cycle start instead of popping immediately
  const t0 = ctrl.tick({ intervalMinutes: 45, nowMs: dayStart });
  assert.equal(t0.fired, false);
  assert.equal(t0.active, false);

  // At +44m55s still waiting
  const tEarly = ctrl.tick({ intervalMinutes: 45, nowMs: after45m - 5000 });
  assert.equal(tEarly.fired, false);

  // At +45m while fullscreen -> silently deferred
  const tDeferred = ctrl.tick({
    intervalMinutes: 45,
    nowMs: after45m,
    fullscreenYielded: true,
  });
  assert.equal(tDeferred.fired, false);
  assert.equal(tDeferred.deferred, true);

  // Fullscreen ends at +45m10s -> fires smoothly!
  const fireAt = after45m + 10_000;
  const tFire = ctrl.tick({ intervalMinutes: 45, nowMs: fireAt });
  assert.equal(tFire.fired, true);
  assert.equal(tFire.active, true);
  assert.ok(tFire.message && HYDRATE_REMINDER_MESSAGES.includes(tFire.message));
  assert.equal(shown.length, 1);

  // Active within 30s
  const tMid = ctrl.tick({ intervalMinutes: 45, nowMs: fireAt + 15_000 });
  assert.equal(tMid.active, true);
  assert.equal(tMid.remainingMs, 15_000);

  // Auto-hides silently at 30s
  const tExpire = ctrl.tick({ intervalMinutes: 45, nowMs: fireAt + 30_000 });
  assert.equal(tExpire.active, false);
  assert.equal(tExpire.expired, true);
  assert.equal(hidden[0], 'timeout');

  // Next cycle on 60m interval rotates to next gentle copy and supports acknowledge()
  const nextFireAt = fireAt + 30_000 + 60 * 60 * 1000;
  const tFire2 = ctrl.tick({ intervalMinutes: 60, nowMs: nextFireAt });
  assert.equal(tFire2.fired, true);
  assert.notEqual(tFire2.message, tFire.message);

  const acked = ctrl.acknowledge(nextFireAt + 5000);
  assert.equal(acked, true);
  assert.equal(ctrl.getState().active, false);
  assert.equal(ctrl.getState().acknowledgedCount, 1);
  assert.equal(hidden[1], 'acknowledged');
});

test('deskMusicStageBridge: lightweight state sync, validation, and <2KB compiled footprint', async () => {
  const tauri = { emitted: [], listeners: new Map() };
  const env = installBrowserEnv({ withTauri: true });
  try {
    const mod = await loadBundledTs('src/plugins/deskMusicStageBridge.ts', tauri);
    assert.equal(mod.MUSIC_STAGE_EVENT, 'momoyu-music-stage-state');
    assert.equal(mod.MUSIC_STAGE_STORAGE_KEY, 'momoyu_music_stage_v1');
    assert.equal(mod.DEFAULT_MUSIC_STAGE_STATE.active, false);
    assert.equal(mod.DEFAULT_MUSIC_STAGE_STATE.mode, 'piano');
    assert.equal(mod.DEFAULT_MUSIC_STAGE_STATE.songId, 'canon');
    assert.equal(mod.DEFAULT_MUSIC_STAGE_STATE.djBeatStyle, 'cyber');

    const updates = [];
    const unsub = mod.subscribeMusicStageState((s) => updates.push(s));
    await Promise.resolve();

    const next = await mod.publishMusicStageState({
      active: true,
      mode: 'dj',
      djBeatStyle: 'lofi',
      volume: 1.5, // clamped to 1
    });
    assert.equal(next.active, true);
    assert.equal(next.mode, 'dj');
    assert.equal(next.djBeatStyle, 'lofi');
    assert.equal(next.volume, 1);
    assert.equal(mod.loadMusicStageState().djBeatStyle, 'lofi');
    assert.equal(updates.length, 1);
    assert.equal(tauri.emitted.length, 1);
    assert.equal(tauri.emitted[0].event, 'momoyu-music-stage-state');

    unsub();

    // Verify minified bridge bundle is strictly < 2 KB (excluding Tauri external)
    const minRes = await esbuild.build({
      entryPoints: [path.join(repoRoot, 'src/plugins/deskMusicStageBridge.ts')],
      bundle: true,
      minify: true,
      write: false,
      format: 'esm',
      external: ['@tauri-apps/api/event'],
    });
    const byteLen = Buffer.byteLength(minRes.outputFiles[0].text, 'utf8');
    assert.ok(byteLen < 2048, `deskMusicStageBridge minified size must be < 2048B, got ${byteLen}B`);
  } finally {
    env.restore();
  }
});

test('deskMusicStageEngine: 4 full songs (48-80 notes), 3 DJ styles, leak-free audio & Safari-safe 2D overlay', () => {
  // 1) Verify all 4 classical piano songs have 48-80 steps with harmonic bass notes
  assert.equal(PIANO_SONG_LIST.length, 4);
  for (const id of ['canon', 'fur-elise', 'mariage', 'blue-porcelain']) {
    const song = PIANO_SONGS[id];
    assert.ok(song, `missing piano song ${id}`);
    assert.ok(
      song.steps.length >= 48 && song.steps.length <= 80,
      `song ${id} should have 48-80 steps, got ${song.steps.length}`,
    );
    assert.ok(
      song.steps.some((s) => typeof s.bass === 'number'),
      `song ${id} should include warm left-hand bass accompaniment`,
    );
  }
  assert.equal(DJ_STYLE_LIST.length, 3);
  assert.ok(Math.abs(noteToFrequency(69) - 440) < 0.001);

  // 2) Audio synthesis + strict zero-leak node disconnect check + onBeat callback
  const fakeAudio = createFakeAudioContext();
  const beats = [];
  const engine = createDeskMusicStageEngine({
    state: { active: true, mode: 'piano', songId: 'canon', volume: 0.6 },
    onBeat: (intensity, mode) => beats.push({ intensity, mode }),
    audioContextFactory: () => fakeAudio.ctx,
  });

  const first = engine.triggerKey();
  assert.equal(first.mode, 'piano');
  assert.equal(first.stepIndex, 0);
  assert.equal(first.totalSteps, PIANO_SONGS.canon.steps.length);
  assert.equal(beats.length, 1);
  assert.ok(fakeAudio.createdNodes.length > 0);
  fakeAudio.flushEnded();
  for (const n of fakeAudio.createdNodes) {
    assert.equal(n.disconnected, true, `piano ${n.kind} node must disconnect onended`);
  }

  // Advance full song smoothly and verify wrap-around
  for (let i = 1; i < PIANO_SONGS.canon.steps.length; i += 1) {
    engine.triggerKey({ muted: true });
  }
  const wrapped = engine.triggerKey({ muted: true });
  assert.equal(wrapped.stepIndex, 0, 'piano cursor must wrap cleanly after final step');

  // 3) Piano 2D overlay drawing (Safari 13-15 safe: uses arcTo, never roundRect)
  const fakeCanvas = createFakeCanvas2D();
  engine.drawOverlay(fakeCanvas.ctx, 420, 440, 1.0);
  assert.ok(fakeCanvas.ops.includes('arcTo'), 'piano overlay must use Safari-safe arcTo');
  assert.ok(fakeCanvas.ops.includes('fillText'), 'piano overlay must draw floating musical notes');

  // 4) Switch to Party Time DJ mode across all 3 styles & verify Vinyl Scratch trigger
  let sawScratch = false;
  for (const djStyle of ['cyber', 'disco', 'lofi']) {
    engine.updateState({ mode: 'dj', djBeatStyle: djStyle });
    engine.resetSong();
    const beforeCount = fakeAudio.createdNodes.length;
    for (let k = 0; k < DJ_STYLES[djStyle].scratchEvery; k += 1) {
      const res = engine.triggerKey();
      assert.equal(res.mode, 'dj');
      if (res.isScratch) sawScratch = true;
    }
    fakeAudio.flushEnded();
    const djNodes = fakeAudio.createdNodes.slice(beforeCount);
    assert.ok(djNodes.length > 0);
    for (const n of djNodes) {
      assert.equal(n.disconnected, true, `DJ (${djStyle}) ${n.kind} node must disconnect onended`);
    }
    engine.drawOverlay(fakeCanvas.ctx, 480, 450, 2.0);
  }
  assert.equal(sawScratch, true, 'DJ mode must trigger periodic Vinyl Scratch effect');
  assert.ok(beats.some((b) => b.mode === 'dj' && b.intensity >= 0.9));

  // 5) dispose() closes AudioContext cleanly
  engine.dispose();
  assert.equal(fakeAudio.isClosed(), true, 'dispose() must close AudioContext');
});

test('deskMusicStagePlugin: registry integration, warm UI, status strip, and onDisable reset', async () => {
  const tauri = { emitted: [], listeners: new Map() };
  const env = installBrowserEnv({ withTauri: true });
  try {
    const reg = await loadBundledTs('src/plugins/registry.ts', tauri);
    const orderMod = await loadBundledTs('src/plugins/toolboxOrder.ts', tauri);
    const pluginMod = await loadBundledTs('src/plugins/deskMusicStagePlugin.ts', tauri);
    const bridgeMod = await loadBundledTs('src/plugins/deskMusicStageBridge.ts', tauri);

    // Registry & order compatibility
    const meta = reg.BUILTIN_TOOLBOX_CATALOG.find((x) => x.id === 'desk-music-stage');
    assert.ok(meta, 'desk-music-stage must be in BUILTIN_TOOLBOX_CATALOG');
    assert.equal(meta.delivery, 'builtin-lazy');
    assert.equal(meta.hasBuiltinChunk, true);
    assert.equal(orderMod.TOOLBOX_DEFAULT_ORDER.length, 13, 'TOOLBOX_DEFAULT_ORDER must remain 13 items');
    assert.ok(orderMod.TOOLBOX_SHORT_SUBTITLES['desk-music-stage']);
    assert.equal(orderMod.TOOLBOX_FOCUS_BADGES['desk-music-stage'], '新玩法');
    assert.ok(Object.keys(orderMod.TOOLBOX_FOCUS_BADGES).length <= 4);

    // Unknown plugin automatically sorts cleanly after default order
    const resolvedOrder = orderMod.resolveEffectiveToolboxOrder(
      [...orderMod.TOOLBOX_DEFAULT_ORDER, 'desk-music-stage'],
      null,
    );
    assert.equal(resolvedOrder[resolvedOrder.length - 1], 'desk-music-stage');

    // Plugin module behavior
    pluginMod.resetDeskMusicStagePluginForTest();
    const plugin = pluginMod.default;
    assert.equal(plugin.id, 'desk-music-stage');

    let kvSaved = null;
    let rerenders = 0;
    const toasts = [];
    const host = {
      pluginId: 'desk-music-stage',
      pet: {
        getContext: () => ({
          breed: 'ragdoll',
          breedName: '布偶猫',
          petName: '摸摸鱼',
          petId: 'p1',
          collarColor: 'none',
          friendNames: [],
          soundMuted: true,
          isStorePackaged: false,
        }),
        setPresence: async () => {},
        setDesktopMail: async () => {},
        showToast: (m) => toasts.push(m),
        showDesktopNotice: async () => {},
        playSound: () => {},
        awardPoints: () => {},
        copyOrDownloadBlob: async () => 'downloaded',
        renderCatPortrait: () => '',
      },
      storage: {
        load: async (fallback) => (kvSaved === null ? fallback : kvSaved),
        save: async (val) => {
          kvSaved = val;
        },
      },
      content: {
        getPluginData: (f) => f,
      },
      ui: {
        requestRerender: () => {
          rerenders += 1;
        },
        openPluginView: () => {},
        goBackToToolbox: () => {},
      },
    };

    const makeFakeContainer = () => {
      const listeners = new Map();
      return {
        innerHTML: '',
        querySelector(sel) {
          return {
            dataset: {},
            value: '60',
            textContent: '',
            style: {},
            addEventListener(ev, fn) {
              listeners.set(`${sel}:${ev}`, fn);
            },
          };
        },
        querySelectorAll() {
          return [];
        },
        trigger(sel, ev = 'click') {
          const fn = listeners.get(`${sel}:${ev}`);
          if (fn) fn({ stopPropagation() {} });
        },
      };
    };

    // Inactive strip returns null
    const container = makeFakeContainer();
    plugin.renderView(container, host);
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(rerenders >= 1);
    assert.equal(plugin.renderStatusStrip(host), null);

    // Loaded view renders all warm UI controls
    plugin.renderView(container, host);
    assert.ok(container.innerHTML.includes('开启桌面演奏台'));
    assert.ok(container.innerHTML.includes('古典钢琴厅'));
    assert.ok(container.innerHTML.includes('Party Time DJ 打碟'));
    assert.ok(container.innerHTML.includes('《卡农》'));
    assert.ok(container.innerHTML.includes('《致爱丽丝》'));
    assert.ok(container.innerHTML.includes('《梦中的婚礼》'));
    assert.ok(container.innerHTML.includes('《青花瓷》'));
    assert.ok(container.innerHTML.includes('试弹一拍'));
    assert.ok(container.innerHTML.includes('id="rng-music-volume"'));

    // Toggle active ON -> persists + broadcasts + renders status strip
    container.trigger('#btn-music-master-toggle', 'click');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(kvSaved.active, true);
    assert.equal(bridgeMod.loadMusicStageState().active, true);
    const stripHtml = plugin.renderStatusStrip(host);
    assert.ok(stripHtml && stripHtml.includes('cp-plugin-strip') && stripHtml.includes('摸鱼演奏台'));

    // Switch to DJ mode -> shows all 3 DJ styles
    container.trigger('#btn-mode-dj', 'click');
    await new Promise((r) => setTimeout(r, 10));
    plugin.renderView(container, host);
    assert.ok(container.innerHTML.includes('霓虹夜店'));
    assert.ok(container.innerHTML.includes('复古迪斯科'));
    assert.ok(container.innerHTML.includes('深夜 Lo-Fi'));

    // onDisable immediately turns active=false & clears desktop stage
    await plugin.onDisable(host);
    assert.equal(kvSaved.active, false);
    assert.equal(bridgeMod.loadMusicStageState().active, false);
    assert.equal(plugin.renderStatusStrip(host), null);
  } finally {
    env.restore();
  }
});

test('static compliance: Safari 13-15 syntax, 10-theme CSS tokens, zero hardcoded orange, zero geek words', () => {
  const newSourceFiles = [
    'src/deskPrefs.ts',
    'src/hydrateReminder.ts',
    'src/plugins/deskMusicStageBridge.ts',
    'src/plugins/deskMusicStageEngine.ts',
    'src/plugins/deskMusicStagePlugin.ts',
  ];

  const safariForbidden = [
    ['Object.hasOwn', /\bObject\.hasOwn\b/],
    ['.at(', /\.at\s*\(/],
    ['.replaceAll(', /\.replaceAll\s*\(/],
    ['structuredClone', /\bstructuredClone\b/],
    ['crypto.randomUUID', /\.randomUUID\b/],
    ['OffscreenCanvas', /\bOffscreenCanvas\b/],
    ['createImageBitmap', /\bcreateImageBitmap\b/],
    ['ctx.roundRect', /\.roundRect\s*\(/],
    ['RegExp lookbehind', /\(\?<[=!]/],
  ];

  for (const rel of newSourceFiles) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    for (const [label, re] of safariForbidden) {
      assert.equal(re.test(src), false, `${rel} uses Safari 13-15 incompatible API: ${label}`);
    }
  }

  // Theme & user-facing copy audit on deskMusicStagePlugin.ts and hydrateReminder.ts
  const pluginSrc = fs.readFileSync(path.join(repoRoot, 'src/plugins/deskMusicStagePlugin.ts'), 'utf8');
  assert.equal(/rgba\(\s*228\s*,\s*104\s*,\s*53/i.test(pluginSrc), false, 'must not hardcode sunset orange');
  assert.equal(/#ffcf45/i.test(pluginSrc), false, 'must use --cp-* tokens instead of raw seaside gold');
  assert.ok(pluginSrc.includes('var(--cp-accent-fg)'), 'accent buttons must use var(--cp-accent-fg) for seaside contrast');

  const forbiddenGeekWords = [
    '热更',
    'Layer',
    'OTA',
    'Ed25519',
    'localStorage',
    'Canvas',
    'MIDI',
    'Schema',
    '冷启动',
    '防刷',
    '哈希',
    'SHA-256',
    'manifest',
    'localhost',
    '按需加载',
    '插件管理器',
  ];

  for (const rel of ['src/plugins/deskMusicStagePlugin.ts', 'src/hydrateReminder.ts']) {
    const raw = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const word of forbiddenGeekWords) {
      assert.equal(stripped.includes(word), false, `forbidden geek word "${word}" found in ${rel}`);
    }
  }

  // Zero per-frame shadowBlur guard on deskMusicStageEngine.ts code body (macOS performance iron rule)
  const engineSrc = fs
    .readFileSync(path.join(repoRoot, 'src/plugins/deskMusicStageEngine.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  assert.equal(/\bshadowBlur\b/.test(engineSrc), false, 'deskMusicStageEngine.ts must never use ctx.shadowBlur');
});

function createStrict25DCanvasMock() {
  const ops = [];
  const ellipses = [];
  const grad = { addColorStop() {} };
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    set shadowBlur(val) {
      if (Number(val) > 0) {
        throw new Error(`Zero shadowBlur rule violated: attempted shadowBlur=${val}`);
      }
    },
    get shadowBlur() {
      return 0;
    },
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    translate() { ops.push('translate'); },
    rotate() { ops.push('rotate'); },
    scale() { ops.push('scale'); },
    beginPath() { ops.push('beginPath'); },
    closePath() { ops.push('closePath'); },
    moveTo() { ops.push('moveTo'); },
    lineTo() { ops.push('lineTo'); },
    quadraticCurveTo() { ops.push('quadraticCurveTo'); },
    bezierCurveTo() { ops.push('bezierCurveTo'); },
    arcTo() { ops.push('arcTo'); },
    arc() { ops.push('arc'); },
    ellipse(cx, cy, rx, ry) {
      ops.push('ellipse');
      ellipses.push({ cx, cy, rx, ry });
    },
    fill() { ops.push('fill'); },
    stroke() { ops.push('stroke'); },
    fillRect() { ops.push('fillRect'); },
    fillText() { ops.push('fillText'); },
    strokeText() { ops.push('strokeText'); },
    clearRect() { ops.push('clearRect'); },
    rect() { ops.push('rect'); },
    clip() { ops.push('clip'); },
    createLinearGradient() { return grad; },
    createRadialGradient() { return grad; },
    roundRect() {
      throw new Error('Safari 13-15 incompatibility: ctx.roundRect must NOT be called');
    },
  };
  return { ctx, ops, ellipses };
}

function makeDeckMetrics(kbWidth = 266, kbHeight = 74, nowSec = 1.0) {
  const tiltRad = (3.4 * Math.PI) / 180;
  const cx = 210;
  const cy = 353;
  const halfH = kbHeight / 2;
  const deskWidthScale = (localY) => 0.995 + (0.08 * localY) / kbHeight;
  const cos = Math.cos(tiltRad);
  const sin = Math.sin(tiltRad);
  return {
    logicalW: 420,
    logicalH: 440,
    nowSec,
    dt: 0.016,
    cx,
    cy,
    kbWidth,
    kbHeight,
    tiltRad,
    topHalfW: (kbWidth * deskWidthScale(-halfH)) / 2,
    botHalfW: (kbWidth * deskWidthScale(halfH)) / 2,
    halfH,
    deskWidthScale,
    kbBounce: 0,
    deskHopY: 0,
    privacyClose: 0,
    chromaKeyBg: false,
    isMacDesktop: true,
    localToWorld: (lx, ly) => ({
      x: cx + lx * cos - ly * sin,
      y: cy + lx * sin + ly * cos,
    }),
  };
}

test('deskMusicStageEngine 2.5D CustomDeskDeckHook: piano keybed, elliptical DJ vinyls (ry/rx=0.60), paw targeting & foreground notes', () => {
  const engine = createDeskMusicStageEngine({
    state: { active: true, mode: 'piano', songId: 'fur-elise', volume: 0 },
  });
  const hook = engine.createDeckHook();

  assert.equal(hook.hideSidePeripherals, true);
  assert.equal(hook.suppressKeyBubbles, true);
  assert.equal(hook.preferFrontPawsOnly, true);
  assert.equal(hook.needsAnimationFrame(), false, 'idle piano must not burn animation frames');

  // Trigger several steps of Fur Elise (contains both white E5 and black D#5) and verify distinct paw targets & strict no-cross invariant
  const pianoTargets = [];
  for (let i = 0; i < 12; i += 1) {
    engine.triggerKey({ muted: true });
    assert.equal(hook.needsAnimationFrame(), true, 'struck piano must request animation frames');
    const metrics = makeDeckMetrics(266, 74, 1.0 + i * 0.05);
    const leftTarget = hook.resolvePawTarget(metrics, { vk: 65 + i, repeat: false, defaultSide: 'left' });
    const rightTarget = hook.resolvePawTarget(metrics, { vk: 76 + (i % 5), repeat: false, defaultSide: 'right' });
    assert.ok(leftTarget && rightTarget, 'piano resolvePawTarget must return coordinates for both hands');
    const bounds = hook.getSurfaceBounds(266, 74);
    for (const target of [leftTarget, rightTarget]) {
      assert.ok(Math.abs(target.localX) <= bounds.halfW, 'piano paw X must stay inside surface bounds');
      assert.ok(target.localY >= bounds.minY && target.localY <= bounds.maxY, 'piano paw Y must stay inside surface bounds');
    }
    assert.equal(leftTarget.side, 'left', 'left keyboard input must strictly drive left paw');
    assert.equal(rightTarget.side, 'right', 'right keyboard input must strictly drive right paw');
    assert.ok(leftTarget.localX <= -10, `left paw must stay strictly left of center, got ${leftTarget.localX}`);
    assert.ok(rightTarget.localX >= 10, `right paw must stay strictly right of center, got ${rightTarget.localX}`);
    assert.ok(
      rightTarget.localX - leftTarget.localX >= 24,
      `both paws must stay comfortably separated without crossing, gap=${rightTarget.localX - leftTarget.localX}`,
    );
    pianoTargets.push(leftTarget, rightTarget);
  }
  assert.ok(pianoTargets.some((t) => t.localY > 5), 'white key strikes must target front ivory zone (v=0.70)');
  assert.ok(pianoTargets.some((t) => t.localY < 0), 'black key strikes must target upper ebony zone (v=0.34)');

  // Render 2.5D piano deck + Layer 4.95 foreground notes on strict canvas mock (0 shadowBlur, 0 roundRect)
  const pianoCanvas = createStrict25DCanvasMock();
  const pianoDeckCtx = { ctx: pianoCanvas.ctx, ...makeDeckMetrics(266, 74, 2.0) };
  hook.drawDeck(pianoDeckCtx);
  hook.drawForeground(pianoDeckCtx);
  assert.ok(pianoCanvas.ops.includes('arcTo'), 'piano 2.5D deck must use Safari-safe arcTo');
  assert.ok(pianoCanvas.ops.includes('quadraticCurveTo'), 'piano 2.5D deck must draw curved perspective trapezoid');
  assert.ok(pianoCanvas.ops.includes('strokeText'), 'foreground notes must draw readable outline strokeText');
  assert.ok(pianoCanvas.ops.includes('fillText'), 'foreground notes must draw fillText');

  // Let piano animations decay completely -> needsAnimationFrame returns to false (zero idle power)
  for (let step = 1; step <= 45; step += 1) {
    hook.drawDeck({ ctx: pianoCanvas.ctx, ...makeDeckMetrics(266, 74, 2.0 + step * 0.05) });
  }
  assert.equal(hook.needsAnimationFrame(), false, 'decayed piano must return to zero-overhead idle');

  // Switch to DJ mode across all 3 palettes & verify elliptical vinyl platters (ry / rx === 0.60) + inner-bottom paw targeting
  for (const djStyle of ['cyber', 'disco', 'lofi']) {
    engine.updateState({ mode: 'dj', djBeatStyle: djStyle });
    engine.resetSong();
    assert.equal(hook.needsAnimationFrame(), true, `DJ (${djStyle}) must keep smooth platter spin alive`);

    const djCanvas = createStrict25DCanvasMock();
    const djBounds = hook.getSurfaceBounds(266, 74);
    const leftTargets = [];
    const rightTargets = [];
    let scratchTarget = null;

    for (let k = 0; k < DJ_STYLES[djStyle].scratchEvery; k += 1) {
      const res = engine.triggerKey({ muted: true });
      const metrics = makeDeckMetrics(266, 74, 5.0 + k * 0.04);
      const t = hook.resolvePawTarget(metrics, { vk: 65 + k, repeat: false, defaultSide: 'left' });
      assert.ok(t);
      assert.ok(Math.abs(t.localX) <= djBounds.halfW);
      assert.ok(t.localY >= djBounds.minY && t.localY <= djBounds.maxY);
      assert.ok(t.localY > 0, 'DJ paw target must land on lower platter rim away from outer-top tonearm');
      if (t.side === 'left') leftTargets.push(t);
      else rightTargets.push(t);
      if (res.isScratch) scratchTarget = t;
    }

    assert.ok(leftTargets.length > 0 && rightTargets.length > 0, 'DJ paws must alternate between left & right vinyl platters');
    assert.ok(leftTargets.every((t) => t.localX < 0), 'left DJ paw must target left platter');
    assert.ok(rightTargets.every((t) => t.localX > 0), 'right DJ paw must target right platter');
    assert.ok(scratchTarget && scratchTarget.impactSquash >= 1.0, 'scratch beat must amplify paw squash');

    const djDeckCtx = { ctx: djCanvas.ctx, ...makeDeckMetrics(266, 74, 6.0) };
    hook.drawDeck(djDeckCtx);
    hook.drawForeground(djDeckCtx);

    // Verify vinyl platters are true perspective ellipses (ry / rx === 0.60, NEVER circular 1:1!)
    const vinylEllipses = djCanvas.ellipses.filter((e) => e.rx >= 24 && e.rx <= 75);
    assert.ok(vinylEllipses.length >= 4, `DJ (${djStyle}) must draw elliptical platters & grooves`);
    for (const e of vinylEllipses) {
      const ratio = e.ry / e.rx;
      assert.ok(
        Math.abs(ratio - 0.6) < 0.04,
        `DJ (${djStyle}) platter ellipse must maintain 2.5D aspect ~0.60 (got rx=${e.rx}, ry=${e.ry}, ratio=${ratio.toFixed(3)})`,
      );
    }
  }

  // Deactivate stage -> needsAnimationFrame becomes false
  engine.updateState({ active: false });
  assert.equal(hook.needsAnimationFrame(), false);
  engine.dispose();
});

test('KuroCatEngine 2.5D deck integration: Layer 1/4.95 Z-order, peripheral/bubble suppression, paw routing & 3-state zero-mic DJ headphones', async () => {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root: repoRoot,
    configFile: false,
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, ws: false },
  });
  try {
  const catMod = await vite.ssrLoadModule('/src/catEngine.ts');
  const { KuroCatEngine } = catMod;
  const { createPetSquashSpring } = await vite.ssrLoadModule('/src/petFeel.ts');

  const musicEngine = createDeskMusicStageEngine({
    state: { active: true, mode: 'piano', songId: 'canon', volume: 0 },
  });
  const hook = musicEngine.createDeckHook();

  // Build a lightweight prototype-backed engine instance matching real runtime fields
  const mockCanvas = createStrict25DCanvasMock();
  const calls = [];
  const makePaw = (side) => ({
    side,
    mode: side === 'left' ? 'mouse' : 'idle',
    pos: { x: 60, y: 330 },
    vel: { x: 0, y: 0 },
    target: { x: 60, y: 330 },
    pokeTime: 0,
    impactSquash: 0,
    lastActiveAt: 0,
    idleWeight: 0,
    curlWeight: 0,
    smears: [{ sx: 10, sy: 10, px: 20, py: 20, alpha: 0.2 }],
  });

  const engine = Object.assign(Object.create(KuroCatEngine.prototype), {
    yarn: { current: null },
    petFeelSpring: createPetSquashSpring(),
    canvas: {
      width: 420,
      height: 440,
      clientWidth: 420,
      clientHeight: 440,
      getBoundingClientRect: () => ({ width: 420, height: 440 }),
    },
    ctx: mockCanvas.ctx,
    logicalW: 420,
    logicalH: 440,
    catCenterX: 196,
    catTopY: 82,
    catBaseY: 308,
    catHeight: 226,
    kbCenterX: 214,
    kbCenterY: 353,
    kbWidth: 266,
    kbHeight: 74,
    kbTiltRad: (3.4 * Math.PI) / 180,
    kbBounce: 0,
    deskHopY: 0,
    keyboardLayout: '65',
    keyboardOrientation: 'cat',
    catBreed: 'black',
    customSkin: null,
    mouseVisible: true,
    tabletActive: false,
    showKeyBubbles: true,
    mouseLeftDown: true,
    mouseRightDown: false,
    mouseMiddleDown: false,
    mouseLeftPress: 1,
    mouseRightPress: 0,
    mouseMiddlePress: 0,
    mouseScrollFlash: 0.5,
    lastMouseMoveAt: 5000,
    lastMouseClickAt: 5000,
    lastMouseNX: 0.5,
    lastMouseNY: 0.5,
    hasGlobalScreenCursor: false,
    embedded: false,
    asleep: false,
    sleepAmount: 0,
    peekAmount: 0,
    peekPreviewEdge: 'none',
    peekSpring: { x: 0, v: 0 },
    peekHover: 0,
    peekHoverSpring: { x: 0, v: 0 },
    spineLeanSpring: { x: 0, v: 0 },
    headTiltSpring: { x: 0, v: 0, kick() {} },
    eyeXSpring: { x: 0, v: 0 },
    eyeYSpring: { x: 0, v: 0 },
    faceTurnSpring: { x: 0, v: 0 },
    squashSpring: { x: 0, v: 0, kick() {} },
    headsetSpring: { x: 1, v: 0 },
    headphonesOn: true,
    externalHeadphonesMode: 'none',
    lastHeadphonesStyle: 'gaming',
    externalHeadphonesOverride: false,
    externalSunglassesOverride: false,
    sunglassesVisible: false,
    sulkBackAmount: 0,
    musicBeatEnergy: 0.65,
    musicBeatPhase: 1.2,
    elapsed: 1.5,
    faceTurnX: 0,
    agilityTuning: { slimFactor: 0.84, eyeLiveliness: 1.0 },
    customDeskDeck: null,
    pad: { enabled: false, points: [], setContacts() {}, press() {}, onPointerMove() {}, onScroll() {} },
    bubbles: [{ id: 1, label: 'A' }],
    mouseBadges: [{ id: 2, label: 'LMB' }],
    tabletStrokes: [{ u: 0.5, v: 0.5, at: 1 }],
    tabletWasDrawing: true,
    leftPaw: makePaw('left'),
    rightPaw: makePaw('right'),
    heldKeys: new Map(),
    keyAnims: new Map(),
    recentKeyTimes: [],
    lastAnyKeyAt: -10000,
    lastRealKeyAt: -10000,
    lastActionAt: -10000,
    lastAmbientAt: -10000,
    wakeAt: -10000,
    curiousUntil: -10000,
    scruffDemoUntil: -10000,
    hydratePoseUntil: -10000,
    lastDt: 0.016,
    breathPhase: 0,
    squintAmount: 0,
    privacyMode: false,
    privacyClose: 0,
    gamepadActive: false,
    hideDeskPeripherals: false,
    chromaKeyBg: null,
    isMacDesktop: true,
    fxAtlasHandoverActive: false,
    fxAtlasHostOverrideActive: false,
    stickerPerf: null,
    fishing2dHook: null,
    treatActive: false,
    treatPopScale: 0,
    treatBlissAmt: 0,
    presenceAway: false,
    crownVisible: false,
    santaHatVisible: false,
    dndMoonVisible: false,
    holidayHeadwearEnabled: false,
    holidayHeadwearOverride: 'off',
    hasUserHeadTop: false,
    hydratePoseAmount: 0,
    petEnergy: 0,
    isCross: false,
    crossAmount: 0,
    curiousAmount: 0,
    huntingAmount: 0,
    cheekPuffAmount: 0,
    rageHeatAmount: 0,
    tailWhipBoost: 0,
    isDragging: false,
    scruffAmount: 0,
    dizzyAmount: 0,
    boopAmount: 0,
    chinAmount: 0,
    tailRecoil: 0,
    tailGlanceAmount: 0,
    tailYowlAmount: 0,
    thinkAmt: 0,
    agentThinking: false,
    idleAct: null,
    yawnAmount: 0,
    stretchAmount: 0,
    groomAmount: 0,
    kneadAmount: 0,
    dozeNod: 0,
    isBlinking: false,
    fxParticles: [],
    hindPaw: { active: false, reach: 0, side: 'left', heldVks: new Set(), heldAt: new Map(), liftSpring: { kick() {} } },
    catTail: { active: false, reach: 0, heldVks: new Set(), patAt: 0, tapAt: 0 },
    catTailHeldAt: new Map(),
    comedyInteractionsEnabled: true,
    comedyState: {
      isSulking: () => false,
      isDraggingOrSulking: () => false,
      getShakeRageStage: () => 0,
      getKeyboardRgbMode: () => 'off',
      recordTypingCombo: () => ({ emitStars: false }),
    },
    handoverDuelRunner: { isActive: () => false },
    animeChibi: { isActive: () => false },
    plazaSprite2d: { isActive: () => false },
    nameTag2d: { onTypingImpulse() {}, isCollarActive: () => false },
    dafeiyu: { resetLeftHandForMouse() {}, onMouseAction() {}, onKeyUp() {} },
    computePeekTransform2D: () => ({ tx: 0, ty: 0, rot: 0, pivotX: 0, pivotY: 0 }),
    getViewportTransform: () => ({ offsetX: 0, offsetY: 0, uniformScale: 1 }),
    getSmallStageAtten: () => 1,
    wakeCat() {},
    wakeAction() {},
    wakeAmbient() {},
    pokeAnnoy() {},
    getLiveShoulder: (paw) => ({ x: paw.side === 'left' ? 168 : 240, y: 229 }),
    getLiveCurledPawPos: (paw) => ({ x: paw.side === 'left' ? 180 : 228, y: 312 }),
    spinePoint: (t) => ({ x: 204, y: 82 + t * 226 }),
    drawTail() { calls.push('drawTail'); },
    drawCatBody() { calls.push('drawCatBody'); },
    drawPaw(_ctx, paw) { calls.push(`drawPaw:${paw.side}`); },
    drawCatAliveFx() { calls.push('drawCatAliveFx'); },
    drawMiniMouse() { calls.push('drawMiniMouse'); },
    drawDrawingTablet() { calls.push('drawDrawingTablet'); },
    drawPadClick() { calls.push('drawPadClick'); },
    drawKeyboard() { calls.push('drawKeyboard'); },
    drawKeyBubbles() { calls.push('drawKeyBubbles'); },
    drawMouseBadges() { calls.push('drawMouseBadges'); },
  });

  // 1) Mounting customDeskDeck hides side peripherals, centers cat & desk, clears mouse residuals & bubbles without mutating user settings!
  engine.setCustomDeskDeck(hook);
  assert.equal(engine.mouseVisible, true, 'must never overwrite user mouseVisible preference');
  assert.equal(engine.showKeyBubbles, true, 'must never overwrite user showKeyBubbles preference');
  assert.equal(engine.kbCenterX, 210, '65 layout must auto-center keyboard to logicalW * 0.5');
  assert.equal(engine.catCenterX, 204, '65 layout must auto-center cat to logicalW * 0.5 - 6');
  assert.equal(engine.mouseLeftDown, false, 'mouse button state must reset on deck mount');
  assert.equal(engine.leftPaw.mode, 'idle', 'leftPaw must smoothly exit mouse mode');
  assert.equal(engine.leftPaw.smears.length, 0, 'leftPaw mouse smears must be cleared');
  assert.equal(engine.bubbles.length, 0, 'existing key bubbles must be cleared');
  assert.equal(engine.mouseBadges.length, 0, 'existing mouse badges must be cleared');

  // 2) Global mouse move keeps eye-tracking coordinates while NEVER hijacking leftPaw back to mouse mode!
  engine.onGlobalMouseMove(0.82, 0.34);
  assert.equal(engine.hasGlobalScreenCursor, true, 'full-screen eye tracking must stay active');
  assert.equal(engine.lastMouseNX, 0.82, 'cursor eye tracking X must update');
  assert.equal(engine.leftPaw.mode, 'idle', 'mouse move must NOT hijack leftPaw while side peripherals suppressed');
  engine.onMouseDown('left');
  assert.equal(engine.mouseLeftDown, false, 'mouse clicks must be ignored while side peripherals suppressed');
  engine.pad.enabled = true;
  engine.onTrackpad([{ x: 0.5, y: 0.5 }]);
  assert.equal(engine.leftPaw.mode, 'idle', 'trackpad must be ignored while side peripherals suppressed');
  engine.pad.enabled = false;

  // 3) 3-state headphones override: suppress overrides user headphonesOn, dj draws zero-mic monitor headphones, kick on exit!
  assert.equal(engine.isEffectiveHeadphonesOn(), true);
  engine.setExternalHeadphonesMode('suppress');
  assert.equal(engine.isEffectiveHeadphonesOn(), false, 'piano mode suppress must hide user headphonesOn');
  assert.ok(engine.headsetSpring.v < -2.0, 'suppressing active headphones must kick spring cleanly down');

  engine.headsetSpring.v = 0;
  engine.setExternalHeadphonesMode('dj');
  assert.equal(engine.isEffectiveHeadphonesOn(), true, 'DJ mode must force headphones ON');
  assert.equal(engine.externalHeadphonesOverride, true, 'legacy override boolean must mirror dj mode');
  assert.ok(engine.headsetSpring.v > 2.0, 'entering DJ mode must spring headphones on');

  // Render zero-mic DJ studio monitor headphones onto strict canvas mock (0 shadowBlur, 0 roundRect)
  const hpCanvas = createStrict25DCanvasMock();
  engine.headsetSpring.x = 1.0;
  engine.drawHeadphonesBack(hpCanvas.ctx);
  engine.drawHeadphonesFront(hpCanvas.ctx);
  assert.ok(hpCanvas.ops.includes('bezierCurveTo'), 'DJ headband arch must render smoothly');
  assert.ok(hpCanvas.ellipses.length >= 6, 'DJ studio monitor earpads & circular shells must render');

  // Exit DJ -> suppress must impart crisp -2.8 downward velocity kick
  engine.headsetSpring.v = 0;
  engine.setExternalHeadphonesMode('suppress');
  assert.ok(engine.headsetSpring.v <= -2.79, 'leaving DJ mode must apply crisp retract kick');

  // Restore to 'none' seamlessly restores user's original headphonesOn
  engine.setExternalHeadphonesMode('none');
  assert.equal(engine.isEffectiveHeadphonesOn(), true, 'none mode must restore user headphonesOn');
  engine.setExternalHeadphonesOverride(true);
  assert.equal(engine.externalHeadphonesMode, 'dj', 'legacy setExternalHeadphonesOverride(true) maps to dj');
  engine.setExternalHeadphonesOverride(false);
  assert.equal(engine.externalHeadphonesMode, 'none', 'legacy setExternalHeadphonesOverride(false) maps to none');

  // 4) Piano key down: preferFrontPawsOnly blocks 3rd-key hind paw & 4th-key tail whip, suppresses bubbles, targets struck key!
  const vks = [65, 83, 68, 70];
  for (let i = 0; i < vks.length; i += 1) {
    musicEngine.triggerKey({ muted: true });
    engine.onKeyDown(vks[i], false, false);
  }
  assert.equal(engine.hindPaw.active, false, 'preferFrontPawsOnly must block 3rd-key raised hind paw');
  assert.equal(engine.catTail.active, false, 'preferFrontPawsOnly must block 4th-key tail whip');
  assert.equal(engine.bubbles.length, 0, 'suppressKeyBubbles must prevent spawning keycap bubbles');

  // 5) Z-Order proof: Layer 1 drawDeck runs BEFORE drawCatBody & drawPaw; Layer 4.95 drawForeground runs AFTER drawPaw!
  const trackedHook = {
    ...hook,
    drawDeck(deck) {
      calls.push('customDeskDeck:drawDeck');
      hook.drawDeck(deck);
    },
    drawForeground(deck) {
      calls.push('customDeskDeck:drawForeground');
      hook.drawForeground(deck);
    },
  };
  engine.setCustomDeskDeck(trackedHook);
  calls.length = 0;
  engine.render();

  const deckIdx = calls.indexOf('customDeskDeck:drawDeck');
  const bodyIdx = calls.indexOf('drawCatBody');
  const leftPawIdx = calls.indexOf('drawPaw:left');
  const rightPawIdx = calls.indexOf('drawPaw:right');
  const fgIdx = calls.indexOf('customDeskDeck:drawForeground');
  assert.ok(deckIdx >= 0, 'customDeskDeck.drawDeck must be invoked in Layer 1');
  assert.ok(deckIdx < bodyIdx && bodyIdx < leftPawIdx && leftPawIdx < rightPawIdx, 'Layer 1 deck must render strictly beneath cat body & front paws');
  assert.ok(fgIdx > rightPawIdx, 'Layer 4.95 foreground notes must render strictly above front paws');
  assert.equal(calls.includes('drawKeyboard'), false, 'mechanical keyboard must be replaced by custom deck');
  assert.equal(calls.includes('drawMiniMouse'), false, 'office mouse must stay hidden');
  assert.equal(calls.includes('drawKeyBubbles'), false, 'key bubbles must stay hidden');

  // 6) computePacingTier keeps DJ spinning in ambient while respecting deep sleep!
  engine.heldKeys.clear();
  engine.leftPaw.mode = 'idle';
  engine.leftPaw.smears = [];
  engine.leftPaw.pos = { ...engine.leftPaw.target };
  engine.rightPaw.mode = 'idle';
  engine.rightPaw.smears = [];
  engine.rightPaw.pos = { ...engine.rightPaw.target };
  engine.musicBeatEnergy = 0;
  engine.headsetSpring.x = 1;
  engine.headsetSpring.v = 0;
  musicEngine.updateState({ mode: 'dj' });
  assert.equal(engine.computePacingTier(100_000), 'ambient', 'idle DJ turntable must stay smooth in ambient tier');
  engine.sleepAmount = 0.99;
  assert.equal(engine.computePacingTier(100_000), 'sleep', 'deep sleep must still enter power-saving sleep tier');

  // Piano idle returns to idle pacing tier (zero overhead when still)
  engine.sleepAmount = 0;
  musicEngine.updateState({ mode: 'piano' });
  assert.equal(engine.computePacingTier(100_000), 'idle', 'idle piano must drop to low-power idle tier');

  // 7) Unmounting restores keyboard layout & mouse seamlessly
  engine.sleepAmount = 0;
  engine.setCustomDeskDeck(null);
  assert.equal(engine.kbCenterX, 214, 'unmounting deck must restore original off-center layout with mouse');
  assert.equal(engine.catCenterX, 196, 'unmounting deck must restore original cat X with mouse');

  musicEngine.dispose();
  } finally {
    await vite.close();
  }
});
