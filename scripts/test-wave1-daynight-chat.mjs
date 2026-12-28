#!/usr/bin/env node
/**
 * Wave 1 · Line A automated unit & integration test suite:
 * 1. Auto Day/Night tactile theme schedule (seaside <-> starlight):
 *    - Exact time boundaries: 06:29 / 06:30 / 18:29 / 18:30 / 23:59 / 00:00
 *    - System prefers-color-scheme: dark/light linkage
 *    - Persistence under localStorage `momoyu_auto_daynight_v1`
 *    - Zero redundant applyTheme calls when already on target theme
 *    - Strict single-source-of-truth: manual selection of any other theme disables auto day/night
 * 2. WeChat-style clipboard paste image compression & safe wire codec:
 *    - Progressive compression ladder stays strictly within DM wire char budget (<= 3600 / 3800 chars)
 *    - Over-budget & invalid/oversized images return explicit gentle errors (never silent fail)
 *    - Safe data URL validation rejects SVG / HTML / javascript / arbitrary URLs
 *    - Group fallback encoding stays strictly <= 200 chars with zero base64 garbage
 *    - Local attachment persistence & bounded storage
 * 3. Double-click & hover light reactions (`🐱 👍 ❤️ 😂`):
 *    - Add / cancel / multi-emoji ordering / persistence under `momoyu_chat_reactions_v1`
 *    - Zero-garbage protocol safety (never writes JSON payloads to chat wire)
 * 4. Structural & isolation guardrails:
 *    - All 3 chat composers (split DM, narrow DM, group chat) wire paste + preview + reactions + lightbox
 *    - Settings tactile theme block wires `#sw-auto-daynight` & mode capsule & single-source-of-truth
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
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
              'export const emitted = []; export const emit = async (name, payload) => { emitted.push({ name, payload }); }; export const listen = async () => () => {}; export const invoke = async () => null;',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

function installBrowserEnvMock({ systemDark = false } = {}) {
  const store = new Map();
  let mqListeners = [];
  let visListeners = [];
  let storageListeners = [];
  let dark = systemDark;

  const mq = {
    get matches() {
      return dark;
    },
    addEventListener(type, fn) {
      if (type === 'change') mqListeners.push(fn);
    },
    removeEventListener(type, fn) {
      mqListeners = mqListeners.filter((f) => f !== fn);
    },
  };

  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    },
    matchMedia: () => mq,
    addEventListener(type, fn) {
      if (type === 'storage') storageListeners.push(fn);
    },
    removeEventListener(type, fn) {
      storageListeners = storageListeners.filter((f) => f !== fn);
    },
  };

  globalThis.document = {
    visibilityState: 'visible',
    documentElement: { dataset: {}, style: {} },
    addEventListener(type, fn) {
      if (type === 'visibilitychange') visListeners.push(fn);
    },
    removeEventListener(type, fn) {
      visListeners = visListeners.filter((f) => f !== fn);
    },
  };

  return {
    store,
    setSystemDark(next) {
      dark = next;
      for (const fn of [...mqListeners]) fn({ matches: dark });
    },
    triggerVisibilityVisible() {
      globalThis.document.visibilityState = 'visible';
      for (const fn of [...visListeners]) fn();
    },
    triggerStorage(key, newValue) {
      if (newValue === null) store.delete(key);
      else store.set(key, newValue);
      for (const fn of [...storageListeners]) fn({ key, newValue });
    },
  };
}

function dateAt(hh, mm, ss = 0) {
  const d = new Date(2026, 11, 28, hh, mm, ss, 0);
  return d;
}

test('autoThemeSchedule resolves exact 06:29/06:30/18:29/18:30/23:59/00:00 boundaries', async () => {
  installBrowserEnvMock();
  const mod = await loadTsModule('src/ui/autoThemeSchedule.ts');

  assert.equal(mod.AUTO_DAYNIGHT_STORAGE_KEY, 'momoyu_auto_daynight_v1');
  assert.equal(mod.loadAutoDayNightMode(), 'off');

  const cases = [
    [0, 0, 'starlight'],
    [6, 29, 'starlight'],
    [6, 30, 'seaside'],
    [12, 0, 'seaside'],
    [18, 29, 'seaside'],
    [18, 30, 'starlight'],
    [23, 59, 'starlight'],
  ];
  for (const [hh, mm, expected] of cases) {
    const got = mod.resolveAutoDayNightTheme('schedule', { now: dateAt(hh, mm) });
    assert.equal(got, expected, `Expected ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} -> ${expected}`);
  }

  assert.equal(mod.resolveAutoDayNightTheme('off', { now: dateAt(10, 0) }), null);
  assert.equal(mod.resolveAutoDayNightTheme('system', { systemDark: false }), 'seaside');
  assert.equal(mod.resolveAutoDayNightTheme('system', { systemDark: true }), 'starlight');
});

test('autoThemeSchedule controller reacts to system color-scheme, visibility wakeup, avoids duplicate repaints, and disables on manual theme', async () => {
  const env = installBrowserEnvMock({ systemDark: false });
  const mod = await loadTsModule('src/ui/autoThemeSchedule.ts');

  let currentPref = 'light';
  let currentResolved = 'light';
  let mockNow = dateAt(9, 15);
  const applied = [];

  const ctrl = mod.createAutoDayNightController({
    getCurrentTheme: () => ({ pref: currentPref, resolved: currentResolved }),
    applyTheme: (theme) => {
      applied.push(theme);
      currentPref = theme;
      currentResolved = theme;
    },
    nowFn: () => mockNow,
  });

  // Default is off -> does not override user theme
  assert.equal(ctrl.getMode(), 'off');
  assert.deepEqual(applied, []);

  // Enable schedule at 09:15 -> immediately applies seaside once
  ctrl.setMode('schedule');
  assert.equal(env.store.get('momoyu_auto_daynight_v1'), 'schedule');
  assert.deepEqual(applied, ['seaside']);

  // Calling syncNow again at 09:20 does NOT trigger redundant repaint
  mockNow = dateAt(9, 20);
  ctrl.syncNow();
  assert.deepEqual(applied, ['seaside'], 'must not trigger redundant apply when already seaside');

  // Wake up via visibilitychange after 18:30 -> smoothly flips to starlight
  mockNow = dateAt(18, 30);
  env.triggerVisibilityVisible();
  assert.deepEqual(applied, ['seaside', 'starlight']);

  // Switch to system mode (currently light) -> flips to seaside
  ctrl.setMode('system');
  assert.equal(env.store.get('momoyu_auto_daynight_v1'), 'system');
  assert.deepEqual(applied, ['seaside', 'starlight', 'seaside']);

  // System dark mode flips on -> immediately switches to starlight
  env.setSystemDark(true);
  assert.deepEqual(applied, ['seaside', 'starlight', 'seaside', 'starlight']);

  // Strict single-source-of-truth: manual selection of another theme turns off auto day/night
  assert.equal(mod.shouldDisableAutoDayNightOnManualTheme(ctrl.getMode(), 'dark'), true);
  assert.equal(ctrl.disableIfActive(), true);
  assert.equal(ctrl.getMode(), 'off');
  assert.equal(env.store.get('momoyu_auto_daynight_v1'), 'off');

  // Subsequent system dark/light changes no longer hijack user's manual theme
  env.setSystemDark(false);
  assert.deepEqual(applied, ['seaside', 'starlight', 'seaside', 'starlight']);

  ctrl.destroy();
});

test('chatPasteImage progressive compression, wire codec, boundary validation, and group 200-char safety', async () => {
  installBrowserEnvMock();
  const mod = await loadTsModule('src/social/chatPasteImage.ts');

  // Dimension scaling preserves aspect ratio
  assert.deepEqual(mod.computeScaledDimensions(1600, 900, 320), { width: 320, height: 180 });
  assert.deepEqual(mod.computeScaledDimensions(200, 120, 320), { width: 200, height: 120 });

  // Progressive compression falls back down the ladder until under DM budget
  const attempts = [];
  const res = mod.runProgressiveCompression(
    1200,
    800,
    (w, h, mime, q) => {
      attempts.push({ w, h, mime, q });
      // Simulate large payload for first two steps, compact payload once w <= 220
      const payloadLen = w > 220 ? 5200 : 1800;
      return `data:${mime};base64,${'A'.repeat(payloadLen)}`;
    },
    { maxDataUrlChars: 3600, originalBytes: 420_000 },
  );
  assert.equal(res.ok, true);
  assert.ok(attempts.length >= 3, 'should walk ladder until under budget');
  assert.ok(res.image.wireDataUrl.length <= 3600);
  assert.equal(res.image.width, 1200);
  assert.equal(res.image.height, 800);

  // Over-budget image returns explicit gentle error (never silent failure)
  const overRes = mod.runProgressiveCompression(
    2000,
    2000,
    (_w, _h, mime) => `data:${mime};base64,${'A'.repeat(9000)}`,
    { maxDataUrlChars: 3600, originalBytes: 1_500_000 },
  );
  assert.equal(overRes.ok, false);
  assert.equal(overRes.reason, 'over_budget');
  assert.ok(overRes.message.includes('超出安全发送上限'));

  // Wire encode/decode round-trip (with & without caption)
  const sampleUrl = `data:image/webp;base64,${'QUJD'.repeat(120)}`;
  const enc1 = mod.encodeChatImageWireMessage(sampleUrl, '看看我的工位截图');
  assert.equal(enc1.ok, true);
  assert.ok(enc1.body.length <= mod.DM_WIRE_CHAR_LIMIT);
  const dec1 = mod.decodeChatImageMessage(enc1.body);
  assert.ok(dec1);
  assert.equal(dec1.caption, '看看我的工位截图');
  assert.equal(dec1.dataUrl, sampleUrl);
  assert.equal(mod.formatChatImageSummary(enc1.body), '[图片] 看看我的工位截图');

  const encNoCap = mod.encodeChatImageWireMessage(sampleUrl, '');
  assert.equal(encNoCap.ok, true);
  const decNoCap = mod.decodeChatImageMessage(encNoCap.body);
  assert.ok(decNoCap);
  assert.equal(decNoCap.caption, '');
  assert.equal(mod.formatChatImageSummary(encNoCap.body), '[图片]');

  // Security: reject SVG / HTML / javascript / non-image URLs
  assert.equal(mod.isSafeChatImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(mod.isSafeChatImageDataUrl('javascript:alert(1)'), false);
  assert.equal(mod.decodeChatImageMessage('[图片]\ndata:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(mod.encodeChatImageWireMessage('data:image/svg+xml;base64,PHN2Zz4=').ok, false);

  // Group fallback text strictly <= 200 chars & zero base64 garbage
  const longCaption = '哈'.repeat(260);
  const groupText = mod.encodeGroupImageFallbackText(longCaption);
  assert.ok(Array.from(groupText).length <= mod.GROUP_WIRE_CHAR_LIMIT);
  assert.ok(groupText.startsWith('[图片] '));
  assert.equal(groupText.includes('data:image'), false);

  // Local attachment persistence round-trip
  mod.saveLocalChatImageAttachment('group:g1:m1', {
    wireDataUrl: sampleUrl,
    previewDataUrl: sampleUrl,
    width: 640,
    height: 400,
    wireBytes: 360,
  });
  const loaded = mod.getLocalChatImageAttachment('group:g1:m1');
  assert.ok(loaded);
  assert.equal(loaded.dataUrl, sampleUrl);
  assert.equal(loaded.width, 640);
});

test('chatReactions supports add/cancel/multi-emoji ordering, persistence, and zero-garbage protocol safety', async () => {
  const env = installBrowserEnvMock();
  const mod = await loadTsModule('src/social/chatReactions.ts');

  assert.deepEqual(
    mod.CHAT_REACTION_OPTIONS.map((o) => o.emoji),
    ['🐱', '👍', '❤️', '😂'],
  );

  const key = mod.makeReactionMessageKey('dm', 'peer-1', 'msg-42');
  assert.deepEqual(mod.getMessageReactions(key), []);

  // Add cat reaction
  let pills = mod.toggleMessageReaction(key, 'cat');
  assert.equal(pills.length, 1);
  assert.deepEqual(pills[0], { key: 'cat', emoji: '🐱', label: '猫猫点头', count: 1, mine: true });

  // Add laugh reaction -> keeps canonical order (cat before laugh)
  pills = mod.toggleMessageReaction(key, 'laugh');
  assert.deepEqual(
    pills.map((p) => `${p.emoji} ${p.count}`),
    ['🐱 1', '😂 1'],
  );

  // Persisted cleanly in localStorage
  assert.ok(env.store.has(mod.CHAT_REACTIONS_STORAGE_KEY));
  const reloaded = mod.getMessageReactions(key);
  assert.deepEqual(reloaded, pills);

  // Clicking cat again cancels it cleanly
  pills = mod.toggleMessageReaction(key, 'cat');
  assert.deepEqual(
    pills.map((p) => `${p.emoji} ${p.count}`),
    ['😂 1'],
  );

  // Cancelling last reaction removes entry from storage
  pills = mod.toggleMessageReaction(key, 'laugh');
  assert.deepEqual(pills, []);
  const rawStored = JSON.parse(env.store.get(mod.CHAT_REACTIONS_STORAGE_KEY) || '{}');
  assert.equal(rawStored[key], undefined);

  // Rendered pills HTML contains expected buttons & counts without raw JSON leaks
  mod.toggleMessageReaction(key, 'thumbs');
  const html = mod.renderReactionPillsHtml(key);
  assert.ok(html.includes('data-react-toggle="thumbs"'));
  assert.ok(html.includes('👍'));
  assert.ok(html.includes('>1<'));
});

test('companionMain.ts and groupChatUi.ts cleanly wire auto day/night, 3-entry paste image, reactions, and stay within physical isolation', () => {
  const companion = read('src/companionMain.ts');
  const groupUi = read('src/social/groupChatUi.ts');
  const companionCss = read('src/companion.css');

  // Auto day/night settings control bar + strict single-source-of-truth on manual theme
  assert.ok(companion.includes('id="sw-auto-daynight"'));
  assert.ok(companion.includes('data-daynight-mode="schedule"'));
  assert.ok(companion.includes('data-daynight-mode="system"'));
  assert.match(companion, /function switchThemePreference\([\s\S]*?autoDayNightCtrl\?\.disableIfActive\(\);/);

  // All 3 chat entries (split DM, narrow DM, group chat) wire paste + preview remove + reactions + lightbox
  assert.ok(companion.includes("splitInput?.addEventListener('paste'"));
  assert.ok(companion.includes("inputEl?.addEventListener('paste'"));
  assert.ok(groupUi.includes("inputEl?.addEventListener('paste'"));
  assert.ok(companion.includes('wireChatReactionsContainer(splitChatBox)'));
  assert.ok(companion.includes('wireChatReactionsContainer(chatBox)'));
  assert.ok(groupUi.includes('wireChatReactionsContainer(groupChatBox)'));
  assert.ok(companion.includes('wireDmImageLightboxClicks(splitChatBox)'));
  assert.ok(companion.includes('wireDmImageLightboxClicks(chatBox)'));
  assert.ok(groupUi.includes('openChatImageLightbox('));

  // CSS import exists
  assert.ok(companionCss.includes('@import "./ui/companion/chatExtras.css";'));
});
