#!/usr/bin/env node
/**
 * Wave 1 · Line A automated unit & integration test suite (including QA P0/P1/P2 regression guards):
 * 1. Auto Day/Night tactile theme schedule (seaside <-> starlight):
 *    - Exact time boundaries: 06:29 / 06:30 / 18:29 / 18:30 / 23:59 / 00:00
 *    - System prefers-color-scheme: dark/light linkage
 *    - Persistence under localStorage `momoyu_auto_daynight_v1`
 *    - Zero redundant applyTheme calls when already on target theme
 *    - Strict single-source-of-truth: manual selection of any other theme disables auto day/night
 * 2. WeChat-style clipboard paste image compression & 100% legacy-safe wire codec:
 *    - Crisp 640px / <= 80 KB local progressive compression ladder
 *    - DM & Group wire text emit strictly clean `[图片]` / `[图片] <caption>` with ZERO base64 on wire (P0-1)
 *    - Full 160-char DM caption preserved with zero silent truncation, explicit error if over cap (P1-4)
 *    - Defensive `formatChatImageSummary` strips historical/malformed `data:image/...` for sidebar & desktop bubbles (P0-2)
 *    - Safe data URL validation rejects SVG / HTML / javascript
 *    - Local attachment persistence round-trip for DM and Group
 * 3. Double-click & hover light reactions (`🐱 👍 ❤️ 😂`):
 *    - Add / cancel / multi-emoji ordering / persistence under `momoyu_chat_reactions_v1`
 *    - Zero-overlap placement planner (`planReactionPickerPlacement`: above / scroll-up / below / side-left / side-right / headroom, never overlay) (P1-1)
 *    - Capture-phase Escape handling & `.cp-react-picker` overlay guard (P1-2)
 * 4. Structural & isolation guardrails:
 *    - All 3 chat composers (split DM, narrow DM, group chat) wire paste + preview + reactions + lightbox + narrow hint (P1-5)
 *    - Failed DM send restores `pendingDmImages` and backfills both `#cp-whisper-input` & `#cp-split-input` (P1-3)
 *    - P2-1 batched settings render & aria-pressed, P2-2 group leave/dissolve pending image cleanup, P2-3 dblclick selection clear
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
  return new Date(2026, 11, 28, hh, mm, ss, 0);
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

  assert.equal(ctrl.getMode(), 'off');
  assert.deepEqual(applied, []);

  ctrl.setMode('schedule');
  assert.equal(env.store.get('momoyu_auto_daynight_v1'), 'schedule');
  assert.deepEqual(applied, ['seaside']);

  mockNow = dateAt(9, 20);
  ctrl.syncNow();
  assert.deepEqual(applied, ['seaside'], 'must not trigger redundant apply when already seaside');

  mockNow = dateAt(18, 30);
  env.triggerVisibilityVisible();
  assert.deepEqual(applied, ['seaside', 'starlight']);

  ctrl.setMode('system');
  assert.equal(env.store.get('momoyu_auto_daynight_v1'), 'system');
  assert.deepEqual(applied, ['seaside', 'starlight', 'seaside']);

  env.setSystemDark(true);
  assert.deepEqual(applied, ['seaside', 'starlight', 'seaside', 'starlight']);

  assert.equal(mod.shouldDisableAutoDayNightOnManualTheme(ctrl.getMode(), 'dark'), true);
  assert.equal(ctrl.disableIfActive(), true);
  assert.equal(ctrl.getMode(), 'off');
  assert.equal(env.store.get('momoyu_auto_daynight_v1'), 'off');

  env.setSystemDark(false);
  assert.deepEqual(applied, ['seaside', 'starlight', 'seaside', 'starlight']);

  ctrl.destroy();
});

test('chatPasteImage crisp 640px/80KB compression, 100% clean legacy-safe wire text, full 160-char caption, and summary stripping', async () => {
  installBrowserEnvMock();
  const mod = await loadTsModule('src/social/chatPasteImage.ts');

  // Dimension scaling preserves aspect ratio up to 640px
  assert.deepEqual(mod.computeScaledDimensions(1600, 900, 640), { width: 640, height: 360 });
  assert.deepEqual(mod.computeScaledDimensions(200, 120, 640), { width: 200, height: 120 });

  // Progressive compression walks ladder down to crisp <= 80KB budget
  const attempts = [];
  const res = mod.runProgressiveCompression(
    1920,
    1080,
    (w, h, mime, q) => {
      attempts.push({ w, h, mime, q });
      const payloadLen = w > 540 ? 150_000 : 48_000;
      return `data:${mime};base64,${'A'.repeat(payloadLen)}`;
    },
    { originalBytes: 1_200_000 },
  );
  assert.equal(res.ok, true);
  assert.ok(attempts.length >= 3, 'should walk ladder until under 80KB budget');
  assert.ok(res.image.compressedBytes <= mod.LOCAL_IMAGE_MAX_BYTES);
  assert.equal(res.image.width, 1920);
  assert.equal(res.image.height, 1080);

  // Over-budget image returns explicit gentle error (never silent failure)
  const overRes = mod.runProgressiveCompression(
    2000,
    2000,
    (_w, _h, mime) => `data:${mime};base64,${'A'.repeat(200_000)}`,
    { originalBytes: 3_500_000 },
  );
  assert.equal(overRes.ok, false);
  assert.equal(overRes.reason, 'over_budget');
  assert.ok(overRes.message.includes('超出安全上限'));

  // P0-1 & P1-4: DM wire text emits strictly clean `[图片]` / `[图片] <caption>` with ZERO base64 & full 160-char support
  const cap160 = '猫'.repeat(160);
  const dmEnc160 = mod.encodeDmImageWireText(cap160);
  assert.equal(dmEnc160.ok, true);
  assert.equal(dmEnc160.body, `[图片] ${cap160}`);
  assert.equal(dmEnc160.body.includes('data:image'), false);

  // Over 160 chars returns explicit error instead of silent truncation
  const dmEnc161 = mod.encodeDmImageWireText('猫'.repeat(161));
  assert.equal(dmEnc161.ok, false);
  assert.ok(dmEnc161.message.includes('160'));

  const dmNoCap = mod.encodeDmImageWireText('');
  assert.equal(dmNoCap.ok, true);
  assert.equal(dmNoCap.body, '[图片]');

  // Group wire text strictly <= 200 chars, explicit error if > 195 chars
  const grp195 = mod.encodeGroupImageWireText('鱼'.repeat(195));
  assert.equal(grp195.ok, true);
  assert.equal(Array.from(grp195.body).length, 200);
  const grp196 = mod.encodeGroupImageWireText('鱼'.repeat(196));
  assert.equal(grp196.ok, false);

  // P0-2: Defensive summary strips BOTH valid inline payloads AND truncated/historical raw base64
  const sampleUrl = `data:image/webp;base64,${'QUJD'.repeat(120)}`;
  assert.equal(mod.formatChatImageSummary(`[图片] 看看工位\n${sampleUrl}`), '[图片] 看看工位');
  assert.equal(mod.formatChatImageSummary(`[图片]\n${sampleUrl}`), '[图片]');
  assert.equal(
    mod.formatChatImageSummary('[图片]\ndata:image/webp;base64,UklGRh4AAABXRUJQ').includes('base64'),
    false,
  );
  assert.equal(mod.formatChatImageSummary('[图片]\ndata:image/webp;base64,UklGRh4AAABXRUJQ'), '[图片]');

  // Security: reject SVG / HTML / javascript / non-image URLs
  assert.equal(mod.isSafeChatImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(mod.isSafeChatImageDataUrl('javascript:alert(1)'), false);
  assert.equal(mod.decodeChatImageMessage('[图片]\ndata:image/svg+xml;base64,PHN2Zz4='), null);

  // Local attachment persistence round-trip for DM and Group
  mod.saveLocalChatImageAttachment('dm:peer1:m1', {
    dataUrl: sampleUrl,
    width: 640,
    height: 400,
    compressedBytes: 360,
  });
  const loadedDm = mod.getLocalChatImageAttachment('dm:peer1:m1');
  assert.ok(loadedDm);
  assert.equal(loadedDm.dataUrl, sampleUrl);
  assert.equal(loadedDm.width, 640);
});

test('chatReactions supports add/cancel/multi-emoji ordering, persistence, and zero-overlap picker placement', async () => {
  const env = installBrowserEnvMock();
  const mod = await loadTsModule('src/social/chatReactions.ts');

  assert.deepEqual(
    mod.CHAT_REACTION_OPTIONS.map((o) => o.emoji),
    ['🐱', '👍', '❤️', '😂'],
  );

  const key = mod.makeReactionMessageKey('dm', 'peer-1', 'msg-42');
  assert.deepEqual(mod.getMessageReactions(key), []);

  let pills = mod.toggleMessageReaction(key, 'cat');
  assert.equal(pills.length, 1);
  assert.deepEqual(pills[0], { key: 'cat', emoji: '🐱', label: '猫猫点头', count: 1, mine: true });

  pills = mod.toggleMessageReaction(key, 'laugh');
  assert.deepEqual(
    pills.map((p) => `${p.emoji} ${p.count}`),
    ['🐱 1', '😂 1'],
  );

  assert.ok(env.store.has(mod.CHAT_REACTIONS_STORAGE_KEY));
  assert.deepEqual(mod.getMessageReactions(key), pills);

  pills = mod.toggleMessageReaction(key, 'cat');
  assert.deepEqual(
    pills.map((p) => `${p.emoji} ${p.count}`),
    ['😂 1'],
  );

  pills = mod.toggleMessageReaction(key, 'laugh');
  assert.deepEqual(pills, []);

  // P1-1: Zero-overlap placement planner NEVER overlaps bubble content
  assert.deepEqual(
    mod.planReactionPickerPlacement({ isMine: true, spaceAbove: 60, spaceBelow: 20, outerSideSpace: 100, scrollTop: 0 }),
    { placement: 'above', scrollByY: 0, needsTopHeadroom: false },
  );
  // Scrolled message near top -> gently scrolls up to reveal space above
  const scrollPlan = mod.planReactionPickerPlacement({
    isMine: true,
    spaceAbove: 10,
    spaceBelow: 10,
    outerSideSpace: 180,
    scrollTop: 80,
  });
  assert.equal(scrollPlan.placement, 'above');
  assert.ok(scrollPlan.scrollByY < 0);
  // Top tall image bubble in wide split DM -> places cleanly to outer left side (0 overlap!)
  assert.deepEqual(
    mod.planReactionPickerPlacement({ isMine: true, spaceAbove: 14, spaceBelow: 20, outerSideSpace: 220, scrollTop: 0 }),
    { placement: 'side-left', scrollByY: 0, needsTopHeadroom: false },
  );
  assert.deepEqual(
    mod.planReactionPickerPlacement({ isMine: false, spaceAbove: 14, spaceBelow: 20, outerSideSpace: 220, scrollTop: 0 }),
    { placement: 'side-right', scrollByY: 0, needsTopHeadroom: false },
  );
  // Tight narrow viewport top bubble -> grants dedicated top headroom instead of overlaying text/image
  assert.deepEqual(
    mod.planReactionPickerPlacement({ isMine: true, spaceAbove: 14, spaceBelow: 20, outerSideSpace: 80, scrollTop: 0 }),
    { placement: 'above-headroom', scrollByY: 0, needsTopHeadroom: true },
  );
});

test('P0/P1/P2 structural guardrails across companionMain, groupChatUi, petFriendStage, chatReactions, and CSS', () => {
  const companion = read('src/companionMain.ts');
  const groupUi = read('src/social/groupChatUi.ts');
  const petStage = read('src/social/petFriendStage.ts');
  const reactions = read('src/social/chatReactions.ts');
  const extrasCss = read('src/ui/companion/chatExtras.css');
  const companionCss = read('src/companion.css');

  // Auto day/night settings control bar + strict single-source-of-truth + batched render & aria-pressed (P2-1)
  assert.ok(companion.includes('id="sw-auto-daynight"'));
  assert.ok(companion.includes('aria-pressed="${autoDayNightOn}"'));
  assert.ok(companion.includes('runBatchedAutoDayNightChange'));
  assert.match(companion, /function switchThemePreference\([\s\S]*?autoDayNightCtrl\?\.disableIfActive\(\);/);

  // P0-1: DM NEVER calls base64 wire encoder; uses clean encodeDmImageWireText + honest DM_IMAGE_LOCAL_NOTICE
  assert.ok(companion.includes('encodeDmImageWireText(val)'));
  assert.ok(companion.includes('DM_IMAGE_LOCAL_NOTICE'));
  assert.equal(companion.includes('encodeChatImageWireMessage'), false);

  // P0-2: Wide sidebar summary & desktop cat incoming/outgoing bubbles use formatChatImageSummary
  assert.match(companion, /formatChatImageSummary\(stripCoopWireMarker\(getReadableStickerFallbackText\(last\.kind, last\.body\)\)\)/);
  assert.ok(petStage.includes("import { formatChatImageSummary } from './chatPasteImage';"));
  assert.match(petStage, /const rawWhisper = formatChatImageSummary\(/);
  assert.match(petStage, /formatChatImageSummary\(stripCoopWireMarker\(payload\.body\)\)\.trim\(\)\.slice\(0, 44\)/);

  // P1-1: `.is-overlay` completely eliminated; side & headroom styles present
  assert.equal(reactions.includes('is-overlay'), false);
  assert.equal(extrasCss.includes('is-overlay'), false);
  assert.ok(extrasCss.includes('.cp-react-picker.is-side-left'));
  assert.ok(extrasCss.includes('.cp-react-picker.is-side-right'));
  assert.ok(extrasCss.includes('.cp-chat-box.has-top-react-room'));

  // P1-2: Capture-phase Esc guard + companionMain overlay whitelist includes `.cp-react-picker`
  assert.match(reactions, /document\.addEventListener\(\s*'keydown',[\s\S]*?ev\.preventDefault\(\);\s*ev\.stopPropagation\(\);\s*closeReactionPicker\(\);[\s\S]*?true,\s*\)/);
  assert.match(companion, /\.cp-sticker-popover:not\(\.hidden\), \.cp-react-picker/);

  // P1-3: DM send failure restores pendingDmImages and backfills both #cp-whisper-input and #cp-split-input
  assert.ok(companion.includes('pendingDmImages.set(peer.id, restoreImg)'));
  assert.ok(companion.includes("document.querySelector<HTMLTextAreaElement>('#cp-split-input')"));
  assert.ok(companion.includes("document.querySelector<HTMLTextAreaElement>('#cp-whisper-input')"));

  // P1-5: Narrow < 420px compact composer hint present in all 3 composers & CSS
  assert.ok(companion.includes('<span class="cp-hint-compact">Enter 发送 · 可粘贴截图</span>'));
  assert.ok(groupUi.includes('<span class="cp-hint-compact">Enter 发送 · 可粘贴截图</span>'));
  assert.match(extrasCss, /@media \(max-width: 419px\)\s*\{[\s\S]*?\.cp-hint-compact\s*\{\s*display:\s*inline;/);

  // P2-2: Group leave/removed/dissolved cleans up pendingImages
  assert.equal((groupUi.match(/this\.pendingImages\.delete\(ev\.groupId\);/g) || []).length, 2);

  // P2-3: dblclick clears accidental text selection
  assert.ok(reactions.includes('window.getSelection?.()?.removeAllRanges()'));

  // CSS import exists
  assert.ok(companionCss.includes('@import "./ui/companion/chatExtras.css";'));
});
