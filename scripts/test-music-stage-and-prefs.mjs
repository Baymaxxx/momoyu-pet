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
            {
              filter:
                /^\.\/(workdayMoneyDrawerPlugin|roomLayoutSimPlugin|catHabitRpgPlugin|warmReceiptMakerPlugin|warmCardStudioPlugin|travelFrogPlugin|lunchWheelPlugin|focusTimerPlugin|catImageStudioPlugin|paperPdfWorkshopPlugin)$/,
            },
            (args) => ({ path: args.path, namespace: 'plugin-stub' }),
          );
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
      emotionDramasEnabled: true,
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
});
