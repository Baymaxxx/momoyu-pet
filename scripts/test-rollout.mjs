#!/usr/bin/env node
/**
 * Unit & integration tests for Momoyu zero-shell-change rollout engine (Layer A `pluginData.rollout`):
 * - FNV-1a 32-bit deterministic hashing & basis-point bucketing (0..9999)
 * - Strict monotonic percentage ramp (5% -> 20% -> 50% -> 100%, never evicting earlier cohorts)
 * - Evaluation priority: unconfigured -> killSwitch/disabled -> denyPetIds/denyAnonIds
 *   -> allowPetIds (verifying real config/rollout-config.json with 42123CA90150) -> allowAnonIds
 *   -> full_rollout -> zero_percent -> no_identity -> percent_hit/miss
 * - Tauri production fail-closed vs non-Tauri preview exemption & ?rollout=off/all/flag1,flag2 override
 * - 0ms localStorage hydration, initRolloutEngine() IPC calibration, live push events & 1x/session exposure dedup
 * - petFriendStage graceful whisper degradation when social_coop_v1 is rolled out at 0%
 * - Safari 13-15 syntax static audit + Layer B shell/manifest purity check
 * - publish-hot-update.mjs --content-only --skip-plugins --pack-version auto end-to-end verification
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ROLLOUT_CONFIG_PATH,
  loadRolloutConfig,
  parseArgs,
  publishContentPack,
  resolveNextPackVersion,
  validateRolloutConfig,
} from './publish-hot-update.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadBundledTs(relPath, tauriStub = {}) {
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
        name: 'stub-tauri-and-urls',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\/core$/ }, () => ({
            path: '@tauri-apps/api/core',
            namespace: 'stub-core',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-core' }, () => ({
            contents: `export const invoke = (...args) => globalThis.__rolloutTestTauri.invoke(...args);`,
            loader: 'js',
          }));
          build.onResolve({ filter: /^@tauri-apps\/api\/event$/ }, () => ({
            path: '@tauri-apps/api/event',
            namespace: 'stub-event',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-event' }, () => ({
            contents: `export const listen = (...args) => globalThis.__rolloutTestTauri.listen(...args);
                       export const emit = (...args) => globalThis.__rolloutTestTauri.emit(...args);`,
            loader: 'js',
          }));
          build.onResolve({ filter: /\?url$/ }, (args) => ({
            path: args.path,
            namespace: 'stub-url',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-url' }, (args) => ({
            contents: `export default ${JSON.stringify(`stub://${args.path}`)};`,
            loader: 'js',
          }));
        },
      },
    ],
  });

  const listeners = tauriStub.listeners || new Map();
  const invoked = tauriStub.invoked || [];
  const emitted = tauriStub.emitted || [];
  globalThis.__rolloutTestTauri = {
    invoked,
    emitted,
    listeners,
    async invoke(cmd, args) {
      invoked.push({ cmd, args });
      if (typeof tauriStub.onInvoke === 'function') {
        return tauriStub.onInvoke(cmd, args);
      }
      return null;
    },
    async listen(eventName, cb) {
      if (!listeners.has(eventName)) listeners.set(eventName, new Set());
      listeners.get(eventName).add(cb);
      return () => {
        listeners.get(eventName)?.delete(cb);
      };
    },
    async emit(eventName, payload) {
      emitted.push({ eventName, payload });
    },
  };

  const code = res.outputFiles[0].text;
  const nonce = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  return import(
    `data:text/javascript;base64,${Buffer.from(`${code}\n// ${nonce}`, 'utf8').toString('base64')}`
  );
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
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
    clear() {
      map.clear();
    },
  };
}

function installFakeWindow({ withTauri = false, search = '', initialStorage = {} } = {}) {
  const prevWin = globalThis.window;
  const prevLocalStorage = globalThis.localStorage;
  const prevNavigator = globalThis.navigator;
  const storage = createMemoryStorage(initialStorage);
  const winListeners = new Map();

  const win = {
    localStorage: storage,
    location: { search },
    devicePixelRatio: 1,
    setTimeout(fn) {
      return 1;
    },
    clearTimeout() {},
    requestAnimationFrame() {
      return 1;
    },
    cancelAnimationFrame() {},
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      const list = winListeners.get(ev.type);
      if (list) {
        for (const fn of list) fn(ev);
      }
    },
  };
  if (withTauri) {
    win.__TAURI_INTERNALS__ = {};
  }

  globalThis.window = win;
  globalThis.localStorage = storage;

  return {
    win,
    storage,
    restore() {
      globalThis.window = prevWin;
      globalThis.localStorage = prevLocalStorage;
      if (prevNavigator !== undefined) {
        try {
          Object.defineProperty(globalThis, 'navigator', {
            value: prevNavigator,
            configurable: true,
          });
        } catch {}
      }
    },
  };
}

test('FNV-1a 32-bit deterministic hash, canonical check vector & monotonic percent ramp (5%->20%->50%->100%)', async () => {
  const rollout = await loadBundledTs('src/rollout.ts');

  // Known FNV-1a 32-bit reference vectors
  assert.equal(rollout.fnv1a32(''), 0x811c9dc5);
  assert.equal(rollout.fnv1a32('a'), 0xe40c292c);
  assert.equal(rollout.fnv1a32('foobar'), 0xbf9cf968);

  // Standard cross-team verification vector (client <-> admin simulator parity)
  const vectorInput = 'comedy_v1:2026-12-19:TEST00000001';
  const vectorHash = rollout.fnv1a32(vectorInput);
  const vectorBucket = rollout.computeRolloutBucket('comedy_v1', '2026-12-19', 'test00000001');
  assert.equal(vectorBucket, vectorHash % 10000);
  assert.ok(vectorBucket >= 0 && vectorBucket < 10000);
  assert.equal(
    rollout.computeRolloutBucket('comedy_v1', '2026-12-19', '  test00000001  '),
    vectorBucket,
    'computeRolloutBucket must normalize trim+uppercase',
  );
  console.log(`    (canonical vector: fnv1a32('${vectorInput}') = ${vectorHash}, bucket = ${vectorBucket})`);

  // Monotonic ramp across 2000 synthetic IDs: 5% ⊂ 20% ⊂ 50% ⊂ 100%
  const levels = [5, 20, 50, 100];
  const sets = new Map();
  for (const pct of levels) {
    const cfg = {
      schemaVersion: 1,
      rolloutRevision: 1,
      updatedAt: '2026-12-19T00:00:00.000Z',
      defaultSalt: '2026-12-19',
      features: {
        comedy_v1: {
          enabled: true,
          killSwitch: false,
          percent: pct,
          salt: '2026-12-19',
          allowPetIds: [],
          allowAnonIds: [],
          denyPetIds: [],
        },
      },
    };
    const hitSet = new Set();
    for (let i = 0; i < 2000; i += 1) {
      const id = `PET${String(i).padStart(9, '0')}`;
      const dec = rollout.evaluateRolloutFlag('comedy_v1', cfg, { petId: id });
      if (dec.hit) hitSet.add(id);
    }
    sets.set(pct, hitSet);
  }

  // Strictly monotonic inclusion (never evicts an already-enrolled user as percent increases)
  for (const id of sets.get(5)) {
    assert.equal(sets.get(20).has(id), true, `5% cohort member ${id} must remain in 20%`);
  }
  for (const id of sets.get(20)) {
    assert.equal(sets.get(50).has(id), true, `20% cohort member ${id} must remain in 50%`);
  }
  for (const id of sets.get(50)) {
    assert.equal(sets.get(100).has(id), true, `50% cohort member ${id} must remain in 100%`);
  }
  assert.equal(sets.get(100).size, 2000);
  // Distribution sanity check around target percentages
  assert.ok(sets.get(5).size >= 60 && sets.get(5).size <= 145, `5% count out of range: ${sets.get(5).size}`);
  assert.ok(sets.get(20).size >= 330 && sets.get(20).size <= 470, `20% count out of range: ${sets.get(20).size}`);
  assert.ok(sets.get(50).size >= 900 && sets.get(50).size <= 1100, `50% count out of range: ${sets.get(50).size}`);
});

test('evaluateRolloutFlag strict precedence & real config/rollout-config.json (42123CA90150 allowlist)', async () => {
  const rollout = await loadBundledTs('src/rollout.ts');
  const realConfig = loadRolloutConfig(DEFAULT_ROLLOUT_CONFIG_PATH, true);
  assert.ok(realConfig);
  assert.equal(realConfig.schemaVersion, 1);
  assert.equal(realConfig.rolloutRevision, 1);
  assert.equal(realConfig.defaultSalt, '2026-12-19');

  // Real config: 42123CA90150 hits all 6 flags (case-insensitive); other IDs get 0% miss
  for (const flag of rollout.ROLLOUT_FEATURE_KEYS) {
    const allowHit = rollout.evaluateRolloutFlag(flag, realConfig, { petId: '42123CA90150' });
    assert.equal(allowHit.hit, true, `42123CA90150 must hit ${flag}`);
    assert.equal(allowHit.reason, 'allow_pet_id');

    const lowerHit = rollout.evaluateRolloutFlag(flag, realConfig, { petId: ' 42123ca90150 ' });
    assert.equal(lowerHit.hit, true, `lowercase 42123ca90150 must hit ${flag}`);
    assert.equal(lowerHit.reason, 'allow_pet_id');

    const otherMiss = rollout.evaluateRolloutFlag(flag, realConfig, {
      petId: 'TEST00000001',
      anonId: 'abcdef1234567890abcdef1234567890',
    });
    assert.equal(otherMiss.hit, false, `non-whitelisted ID must miss ${flag} at 0%`);
    assert.equal(otherMiss.reason, 'zero_percent');
  }

  // Unconfigured config / rule -> fail-closed
  assert.equal(rollout.evaluateRolloutFlag('comedy_v1', null, { petId: '42123CA90150' }).reason, 'unconfigured');
  assert.equal(rollout.evaluateRolloutFlag('comedy_v1', null, { petId: '42123CA90150' }).hit, false);

  // killSwitch beats allowPetIds and 100%
  const killedCfg = {
    ...realConfig,
    features: {
      comedy_v1: {
        enabled: true,
        killSwitch: true,
        percent: 100,
        salt: '2026-12-19',
        allowPetIds: ['42123CA90150'],
        allowAnonIds: ['ANON123456789012'],
        denyPetIds: [],
      },
    },
  };
  const killed = rollout.evaluateRolloutFlag('comedy_v1', killedCfg, {
    petId: '42123CA90150',
    anonId: 'ANON123456789012',
  });
  assert.equal(killed.hit, false);
  assert.equal(killed.reason, 'kill_switch');

  // enabled=false behaves like killSwitch
  const disabledCfg = {
    ...killedCfg,
    features: {
      comedy_v1: { ...killedCfg.features.comedy_v1, enabled: false, killSwitch: false },
    },
  };
  const disabledRes = rollout.evaluateRolloutFlag('comedy_v1', disabledCfg, { petId: '42123CA90150' });
  assert.equal(disabledRes.hit, false);
  assert.equal(disabledRes.reason, 'kill_switch');

  // denyPetIds beats allowPetIds, allowAnonIds and 100%
  const denyCfg = {
    ...realConfig,
    features: {
      music_stage: {
        enabled: true,
        killSwitch: false,
        percent: 100,
        salt: '2026-12-19',
        allowPetIds: ['42123CA90150'],
        allowAnonIds: ['ANON123456789012'],
        denyPetIds: ['42123ca90150'],
      },
    },
  };
  const denied = rollout.evaluateRolloutFlag('music_stage', denyCfg, {
    petId: '42123CA90150',
    anonId: 'ANON123456789012',
  });
  assert.equal(denied.hit, false);
  assert.equal(denied.reason, 'denied');

  // allowAnonIds works when petId is absent or not in allowPetIds
  const anonCfg = {
    ...realConfig,
    features: {
      photo_studio: {
        enabled: true,
        killSwitch: false,
        percent: 0,
        salt: '2026-12-19',
        allowPetIds: [],
        allowAnonIds: ['ANON_VIP_999999'],
        denyPetIds: [],
      },
    },
  };
  const anonHit = rollout.evaluateRolloutFlag('photo_studio', anonCfg, {
    petId: '',
    anonId: 'anon_vip_999999',
  });
  assert.equal(anonHit.hit, true);
  assert.equal(anonHit.reason, 'allow_anon_id');

  // no_identity when percent in (0, 100) and both petId & anonId are empty
  const pctCfg = {
    ...realConfig,
    features: {
      desk_fx_v1: {
        enabled: true,
        killSwitch: false,
        percent: 50,
        salt: '2026-12-19',
        allowPetIds: [],
        allowAnonIds: [],
        denyPetIds: [],
      },
    },
  };
  const noId = rollout.evaluateRolloutFlag('desk_fx_v1', pctCfg, { petId: '', anonId: '' });
  assert.equal(noId.hit, false);
  assert.equal(noId.reason, 'no_identity');
});

test('runtime gating: Tauri fail-closed, non-Tauri preview exemption, ?rollout overrides, 0ms cache & live push', async () => {
  const realConfig = loadRolloutConfig(DEFAULT_ROLLOUT_CONFIG_PATH, true);

  // 1) Non-Tauri browser preview: default true across all 6 flags
  {
    const env = installFakeWindow({ withTauri: false, search: '' });
    try {
      const rollout = await loadBundledTs('src/rollout.ts');
      for (const flag of rollout.ROLLOUT_FEATURE_KEYS) {
        assert.equal(rollout.isFeatureRolledOut(flag), true, `non-Tauri preview must enable ${flag}`);
      }
    } finally {
      env.restore();
    }
  }

  // 2) Non-Tauri ?rollout=off & ?rollout=comedy_v1,photo_studio
  {
    const envOff = installFakeWindow({ withTauri: false, search: '?tab=photo&rollout=off' });
    try {
      const rollout = await loadBundledTs('src/rollout.ts');
      for (const flag of rollout.ROLLOUT_FEATURE_KEYS) {
        assert.equal(rollout.isFeatureRolledOut(flag), false, `?rollout=off must disable ${flag}`);
      }
    } finally {
      envOff.restore();
    }

    const envPartial = installFakeWindow({ withTauri: false, search: '?rollout=comedy_v1,photo_studio' });
    try {
      const rollout = await loadBundledTs('src/rollout.ts');
      assert.equal(rollout.isFeatureRolledOut('comedy_v1'), true);
      assert.equal(rollout.isFeatureRolledOut('photo_studio'), true);
      assert.equal(rollout.isFeatureRolledOut('music_stage'), false);
      assert.equal(rollout.isFeatureRolledOut('social_coop_v1'), false);
      assert.equal(rollout.isFeatureRolledOut('desk_fx_v1'), false);
      assert.equal(rollout.isFeatureRolledOut('emotion_dramas_v1'), false);
    } finally {
      envPartial.restore();
    }
  }

  // 3) Tauri production: cold start with no cache -> strict fail-closed (false) even if URL has ?rollout=all
  {
    const tauriStub = {
      listeners: new Map(),
      invoked: [],
      onInvoke(cmd) {
        if (cmd === 'hot_update_get_content_pack') {
          return {
            packVersion: '2026.12.19.1',
            updatedAt: '2026-12-19T00:00:00.000Z',
            extraQuickReplies: [],
            travelDestinations: [],
            pluginData: { rollout: realConfig },
          };
        }
        if (cmd === 'social_status') {
          return { petId: '42123CA90150', signedIn: true };
        }
        return null;
      },
    };
    const env = installFakeWindow({ withTauri: true, search: '?rollout=all' });
    try {
      const rollout = await loadBundledTs('src/rollout.ts', tauriStub);
      // Before initRolloutEngine resolves, cache is empty -> strictly fail-closed!
      for (const flag of rollout.ROLLOUT_FEATURE_KEYS) {
        assert.equal(rollout.isFeatureRolledOut(flag), false, `Tauri cold start must fail-closed on ${flag}`);
      }

      let subCalls = 0;
      const unsub = rollout.subscribeRollout(() => {
        subCalls += 1;
      });
      await rollout.initRolloutEngine();

      assert.equal(subCalls, 1, 'initRolloutEngine must notify subscribers on live pack/petId load');
      assert.equal(env.storage.getItem(rollout.ROLLOUT_PET_ID_CACHE_KEY), '42123CA90150');
      assert.ok(env.storage.getItem(rollout.ROLLOUT_PACK_CACHE_KEY));
      assert.ok((env.storage.getItem('momoyu_analytics_anon_id_v1') || '').length >= 12);

      // Whitelisted petId now hits all 6 flags & records exposure at most once per flag per session
      for (const flag of rollout.ROLLOUT_FEATURE_KEYS) {
        assert.equal(rollout.isFeatureRolledOut(flag), true);
        assert.equal(rollout.isFeatureRolledOut(flag), true);
      }
      const queuedTelemetry = JSON.parse(env.storage.getItem('momoyu_analytics_queue_v1') || '[]');
      const exposureEvents = queuedTelemetry.filter((e) => e.name === 'rollout_exposure');
      // Note: trackEvent flushes at >=6 queued items (which succeeds in stub and empties queue, OR queues <6)
      const batchCalls = tauriStub.invoked.filter((c) => c.cmd === 'social_rpc' && c.args?.operation === 'analytics_batch');
      const totalRecordedExposures =
        exposureEvents.length +
        batchCalls.reduce((sum, c) => sum + (c.args?.payload?.events || []).filter((e) => e.name === 'rollout_exposure').length, 0);
      assert.equal(totalRecordedExposures, 6, 'each of the 6 flags must report rollout_exposure exactly once per session');

      // Live push killSwitch via momoyu-content-pack-updated flips comedy_v1 off immediately!
      const packListeners = Array.from(tauriStub.listeners.get('momoyu-content-pack-updated') || []);
      assert.equal(packListeners.length, 1);
      const killedConfig = JSON.parse(JSON.stringify(realConfig));
      killedConfig.rolloutRevision = 2;
      killedConfig.features.comedy_v1.killSwitch = true;
      packListeners[0]({
        payload: {
          packVersion: '2026.12.19.2',
          updatedAt: '2026-12-19T01:00:00.000Z',
          extraQuickReplies: [],
          travelDestinations: [],
          pluginData: { rollout: killedConfig },
        },
      });
      assert.equal(subCalls, 2);
      assert.equal(rollout.isFeatureRolledOut('comedy_v1'), false);
      assert.equal(rollout.isFeatureRolledOut('music_stage'), true);
      unsub();
    } finally {
      env.restore();
    }
  }

  // 4) 0ms first-frame cache hydration from localStorage (including fallback from momoyu_social_home_cache_v1)
  {
    const env = installFakeWindow({
      withTauri: true,
      initialStorage: {
        momoyu_rollout_pack_cache_v1: JSON.stringify(realConfig),
        momoyu_social_home_cache_v1: JSON.stringify({
          cachedAt: Date.now(),
          home: { profile: { id: '42123ca90150' }, contacts: [] },
        }),
      },
    });
    try {
      const rollout = await loadBundledTs('src/rollout.ts');
      // Synchronous frame 0 before initRolloutEngine() is even called!
      assert.equal(rollout.isFeatureRolledOut('photo_studio'), true);
      assert.equal(env.storage.getItem(rollout.ROLLOUT_PET_ID_CACHE_KEY), '42123CA90150');
    } finally {
      env.restore();
    }
  }
});

test('petFriendStage degrades cat_stack & gift_box cleanly to plain whisper when social_coop_v1 is 0% in Tauri', async () => {
  const realConfig = loadRolloutConfig(DEFAULT_ROLLOUT_CONFIG_PATH, true);
  const env = installFakeWindow({
    withTauri: true,
    initialStorage: {
      momoyu_rollout_pack_cache_v1: JSON.stringify(realConfig),
      momoyu_rollout_pet_id_v1: 'OTHERUSER999',
    },
  });
  const prevDoc = globalThis.document;
  const makeEl = (tag = 'div') => {
    const classes = new Set();
    const children = [];
    return {
      tagName: tag.toUpperCase(),
      className: '',
      type: '',
      textContent: '',
      innerHTML: '',
      offsetWidth: 100,
      children,
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); },
      },
      addEventListener() {},
      appendChild(child) {
        children.push(child);
        return child;
      },
      querySelectorAll() { return []; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; },
      click() {},
    };
  };
  const bubble = makeEl('div');
  bubble.classList.add('hidden');
  const textEl = makeEl('div');
  const actionsEl = makeEl('div');
  const iconEl = makeEl('div');
  const closeBtn = makeEl('button');
  const unreadBadge = makeEl('button');
  unreadBadge.classList.add('hidden');
  const unreadCountEl = makeEl('span');
  const elementsById = {
    'friend-interaction-bubble': bubble,
    'friend-bubble-icon': iconEl,
    'friend-bubble-text': textEl,
    'friend-bubble-actions': actionsEl,
    'btn-friend-bubble-close': closeBtn,
    'momoyu-unread-badge': unreadBadge,
    'momoyu-unread-count': unreadCountEl,
  };
  globalThis.document = {
    getElementById(id) { return elementsById[id] || null; },
    createElement(tag) { return makeEl(tag); },
  };

  try {
    const coop = await loadBundledTs('src/social/coopProtocol.ts');
    const giftMod = await loadBundledTs('src/social/partnerGiftBox.ts');
    const pfs = await loadBundledTs('src/social/petFriendStage.ts');
    const ctrl = await pfs.initPetFriendStage({
      getTarget: () => ({ target: null, is3d: false }),
      isPrivacyActive: () => false,
    });

    // Incoming cat_stack wire degrades cleanly to readable whisper with no 📷 合影 button
    const stackWire = coop.encodeCoopMessage({ v: 1, t: 'cat_stack', mood: '陪你冲刺' });
    ctrl.triggerVisit({
      kind: stackWire.kind,
      sender: '海盐布偶',
      senderId: 'PET_SALT',
      breed: 'ragdoll',
      body: stackWire.body,
    });
    assert.ok(textEl.textContent.includes('海盐布偶'), 'must render readable sender');
    assert.equal(textEl.textContent.includes('\u200b'), false, 'must strip zero-width wire markers');
    assert.equal(textEl.textContent.includes('\u200c'), false, 'must strip zero-width wire markers');
    assert.equal(
      actionsEl.children.some((b) => b.textContent.includes('合影')),
      false,
      'must not expose 📷 合影 button when social_coop_v1 is off',
    );

    // Incoming gift_box wire degrades cleanly without recording partner gift or showing 试戴 button
    const giftWire = coop.encodeCoopMessage({
      v: 1,
      t: 'gift_box',
      itemId: 'straw-hat',
      itemName: '夏日海风草帽',
      rarity: 'rare',
      slot: 'headTop',
    });
    ctrl.triggerVisit({
      kind: giftWire.kind,
      sender: '奶糖三花',
      senderId: 'PET_CALICO',
      breed: 'calico',
      body: giftWire.body,
    });
    assert.ok(textEl.textContent.includes('夏日海风草帽'));
    assert.equal(
      actionsEl.children.some((b) => b.textContent === '试戴'),
      false,
      'must not expose 试戴 button when social_coop_v1 is off',
    );
    assert.equal(
      giftMod.listReceivedPartnerGifts({ storage: env.storage }).length,
      0,
      'must not record partner gift when social_coop_v1 is off',
    );
  } finally {
    globalThis.document = prevDoc;
    env.restore();
  }
});

test('publish-hot-update.mjs: --content-only --skip-plugins --pack-version auto injects rollout without touching plugins', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-rollout-pub-'));
  try {
    // Prepare ephemeral test Ed25519 private key in temp dir (never touches real production key!)
    const privPemPath = path.join(tmp, 'test-ed25519.pem');
    fs.writeFileSync(privPemPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });

    const outDir = path.join(tmp, 'out');
    fs.mkdirSync(outDir, { recursive: true });

    // Seed sentinel plugins-catalog.json and plugin-*.tar.gz to verify --skip-plugins never touches them
    const sentinelCatalogPath = path.join(outDir, 'plugins-catalog.json');
    const sentinelPluginPath = path.join(outDir, 'plugin-demo-1.0.0.tar.gz');
    fs.writeFileSync(sentinelCatalogPath, '{"sentinel":"keep-me"}\n');
    fs.writeFileSync(sentinelPluginPath, 'SENTINEL_TAR_BYTES');

    // Run real CLI with --content-only --skip-plugins --pack-version auto
    execFileSync(
      process.execPath,
      [
        path.join(repoRoot, 'scripts', 'publish-hot-update.mjs'),
        '--content-only',
        '--skip-plugins',
        '--pack-version',
        'auto',
      ],
      {
        env: {
          ...process.env,
          MOMOYU_HOT_OUTPUT_DIR: outDir,
          MOMOYU_HOT_PRIVKEY: privPemPath,
        },
        encoding: 'utf8',
      },
    );

    // 1) Sentinel plugin files must remain untouched
    assert.equal(fs.readFileSync(sentinelCatalogPath, 'utf8'), '{"sentinel":"keep-me"}\n');
    assert.equal(fs.readFileSync(sentinelPluginPath, 'utf8'), 'SENTINEL_TAR_BYTES');
    assert.deepEqual(
      fs.readdirSync(outDir).sort(),
      ['content-pack.json', 'plugin-demo-1.0.0.tar.gz', 'plugins-catalog.json'],
    );

    // 2) content-pack.json envelope verifies with test publicKey & contains both travel-frog and rollout
    const env1 = JSON.parse(fs.readFileSync(path.join(outDir, 'content-pack.json'), 'utf8'));
    assert.equal(env1.schemaVersion, 1);
    const bytes1 = Buffer.from(env1.payloadBase64, 'base64');
    assert.equal(crypto.verify(null, bytes1, publicKey, Buffer.from(env1.signatureHex, 'hex')), true);
    const pack1 = JSON.parse(bytes1.toString('utf8'));
    assert.match(pack1.packVersion, /^\d{4}\.\d{2}\.\d{2}\.1$/);
    assert.ok(Array.isArray(pack1.travelDestinations) && pack1.travelDestinations.length >= 5);
    assert.ok(Array.isArray(pack1.pluginData?.['travel-frog']?.destinations));
    assert.equal(pack1.pluginData?.rollout?.schemaVersion, 1);
    assert.equal(pack1.pluginData?.rollout?.rolloutRevision, 1);
    assert.deepEqual(pack1.pluginData?.rollout?.features?.comedy_v1?.allowPetIds, ['42123CA90150']);
    assert.equal(pack1.pluginData?.rollout?.features?.comedy_v1?.percent, 0);

    // 3) Re-signing same day with --pack-version auto strictly increments .1 -> .2
    execFileSync(
      process.execPath,
      [
        path.join(repoRoot, 'scripts', 'publish-hot-update.mjs'),
        '--content-only',
        '--skip-plugins',
        '--pack-version',
        'auto',
      ],
      {
        env: {
          ...process.env,
          MOMOYU_HOT_OUTPUT_DIR: outDir,
          MOMOYU_HOT_PRIVKEY: privPemPath,
        },
        encoding: 'utf8',
      },
    );
    const env2 = JSON.parse(fs.readFileSync(path.join(outDir, 'content-pack.json'), 'utf8'));
    const pack2 = JSON.parse(Buffer.from(env2.payloadBase64, 'base64').toString('utf8'));
    assert.equal(pack2.packVersion, pack1.packVersion.replace(/\.1$/, '.2'));

    // 4) Direct helper tests: resolveNextPackVersion across older date & same date, plus PII rejection
    const fixedDate = new Date('2026-12-19T08:00:00.000Z');
    assert.equal(resolveNextPackVersion('auto', '2026.12.14.5', fixedDate), '2026.12.19.1');
    assert.equal(resolveNextPackVersion('auto', '2026.12.19.5', fixedDate), '2026.12.19.6');

    const badRollout = JSON.parse(fs.readFileSync(DEFAULT_ROLLOUT_CONFIG_PATH, 'utf8'));
    badRollout.features.comedy_v1.remark = '张三微信号';
    assert.throws(() => validateRolloutConfig(badRollout), /不允许的字段/);

    const opts = parseArgs(['--content-only', '--skip-plugins', '--pack-version', 'auto']);
    assert.equal(opts.contentOnly, true);
    assert.equal(opts.skipPlugins, true);
    assert.equal(opts.packVersion, 'auto');

    // Direct publishContentPack check with custom baseline
    const pubRes = publishContentPack(
      { ...opts, storeProductId: null },
      privateKey,
      outDir,
      { baselinePackVersion: '2026.12.19.9', nowDate: fixedDate },
    );
    assert.equal(pubRes.packVersion, '2026.12.19.10');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('static compliance: Safari 13-15 syntax audit on src/rollout.ts & modified files + 0 shell diff', () => {
  const forbiddenApis = [
    ['Object.hasOwn', /\bObject\.hasOwn\b/],
    ['.at(', /\.at\s*\(/],
    ['Array.prototype.findLast', /\.findLast(Index)?\s*\(/],
    ['Array immutable copy methods', /\.(toSorted|toReversed|toSpliced)\s*\(/],
    ['String.prototype.replaceAll', /\.replaceAll\s*\(/],
    ['structuredClone', /\bstructuredClone\b/],
    ['crypto.randomUUID', /\.randomUUID\b/],
    ['OffscreenCanvas', /\bOffscreenCanvas\b/],
    ['createImageBitmap', /\bcreateImageBitmap\b/],
    ['ctx.roundRect', /\bctx\.roundRect\s*\(/],
    ['RegExp lookbehind', /\(\?<[=!]/],
  ];

  const violations = [];
  const rolloutLines = fs.readFileSync(path.join(repoRoot, 'src/rollout.ts'), 'utf8').split(/\r?\n/);
  rolloutLines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
    for (const [label, re] of forbiddenApis) {
      if (re.test(line)) {
        violations.push(`src/rollout.ts:${idx + 1} [${label}] ${trimmed}`);
      }
    }
  });

  // Also check added lines across modified frontend files
  const diff = execSync(
    'git diff HEAD -- src/catEngine.ts src/main.ts src/companionMain.ts src/catStudioMain.ts src/social/petFriendStage.ts',
    { cwd: repoRoot, encoding: 'utf8' },
  );
  diff.split(/\r?\n/).forEach((line, idx) => {
    if (!line.startsWith('+') || line.startsWith('+++')) return;
    const code = line.slice(1);
    const trimmed = code.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
    for (const [label, re] of forbiddenApis) {
      if (re.test(code)) {
        violations.push(`frontend-diff:${idx + 1} [${label}] ${trimmed}`);
      }
    }
  });
  assert.deepEqual(violations, []);

  // Layer B shell & npm manifest purity guard vs origin/main
  const shellDiff = execSync(
    'git diff origin/main -- src-tauri/ package.json package-lock.json',
    { cwd: repoRoot, encoding: 'utf8' },
  ).trim();
  assert.equal(shellDiff, '', 'must have 0 diff in src-tauri/, package.json, package-lock.json vs origin/main');
});
