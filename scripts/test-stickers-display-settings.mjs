#!/usr/bin/env node
/**
 * Unit & structural regression tests for:
 * 1. Wide split-screen DM sticker restoration & 3-entry sticker parity (wide DM / narrow DM / group chat)
 * 2. Cursor-only desktop display mode ("不展示桌宠、只用猫咪光标") state machine, auto-enable cursor, persistence, & Layer B sync
 * 3. Redesigned Settings IA (Hero display mode dual-card, 3-category nav, wide 2-col layout, zero-conflict 3-tier theme picker)
 * 4. New tactile dark theme "星夜工位" (starlight) completeness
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

function installStorageMock() {
  const store = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    },
  };
  return store;
}

test('wide split DM, narrow DM, and group chat all wire sticker picker button, host, and sticker bubble decoding', () => {
  const companion = read('src/companionMain.ts');
  const groupUi = read('src/social/groupChatUi.ts');
  const companionCss = read('src/companion.css');

  // Wide split DM
  assert.ok(companion.includes('id="cp-split-sticker-popover-host"'));
  assert.ok(companion.includes('id="btn-split-sticker-picker"'));
  assert.match(
    companion,
    /getStickerController\(\)\.mount\(\s*document\.getElementById\('cp-split-sticker-popover-host'\),\s*document\.getElementById\('btn-split-sticker-picker'\)/,
  );
  assert.ok(companion.includes('renderDmMessagesHtml(splitMsgs, splitName)'));
  assert.ok(companion.includes('renderDmMessagesHtml(msgs, displayName)'));
  assert.match(companion, /activeView === 'room' \|\| activeView === 'group-room' \|\| \(activeView === 'friends' && wideLayout\(\)\)/);
  assert.match(companion, /\(activeView === 'room' \|\| \(activeView === 'friends' && wideLayout\(\)\)\) && selectedPeerId === peer\.id/);

  // Narrow DM & Group chat parity preserved
  assert.ok(companion.includes('id="cp-sticker-popover-host"'));
  assert.ok(companion.includes('id="btn-sticker-picker"'));
  assert.ok(groupUi.includes('id="cp-group-sticker-popover-host"'));
  assert.ok(groupUi.includes('id="btn-group-sticker-picker"'));

  // Split pane popover positioning stays bounded inside right pane
  assert.match(companionCss, /\.cp-buddy-preview-pane \.cp-room-action-dock\s*\{[^}]*position:\s*relative;/);
  assert.match(companionCss, /\.cp-buddy-preview-pane \.cp-sticker-popover\s*\{[^}]*width:\s*min\(336px/);

  // All 24 official ip-v2 sticker assets exist on disk
  for (let i = 1; i <= 24; i += 1) {
    const name = `${String(i).padStart(2, '0')}.webp`;
    assert.ok(fs.existsSync(path.join(repoRoot, 'src/assets/stickers/ip-v2', name)), `Missing sticker asset ${name}`);
  }
});

test('displayMode planner auto-enables cursor when entering cursor_only, rejects unsupported OS, and formats footer cleanly', async () => {
  const store = installStorageMock();
  const mod = await loadTsModule('src/ui/displayMode.ts');

  assert.equal(mod.loadDesktopDisplayMode(), 'pet');
  assert.equal(mod.saveAndBroadcastDesktopDisplayMode('cursor_only'), 'cursor_only');
  assert.equal(store.get(mod.DISPLAY_MODE_STORAGE_KEY), 'cursor_only');
  assert.equal(mod.loadDesktopDisplayMode(), 'cursor_only');
  assert.equal(mod.normalizeDesktopDisplayMode('invalid'), 'pet');

  // Cursor off -> switching to cursor_only must auto-enable cursor & hide pet
  const autoEnablePlan = mod.planDisplayModeTransition({
    targetMode: 'cursor_only',
    cursorSupported: true,
    cursorEnabled: false,
    cursorFaulted: false,
  });
  assert.deepEqual(autoEnablePlan, {
    accepted: true,
    nextMode: 'cursor_only',
    petVisible: false,
    shouldEnableCursor: true,
  });

  // Cursor already running cleanly -> no redundant re-enable
  const alreadyOnPlan = mod.planDisplayModeTransition({
    targetMode: 'cursor_only',
    cursorSupported: true,
    cursorEnabled: true,
    cursorFaulted: false,
  });
  assert.deepEqual(alreadyOnPlan, {
    accepted: true,
    nextMode: 'cursor_only',
    petVisible: false,
    shouldEnableCursor: false,
  });

  // Unsupported platform -> refused safely, pet stays visible
  const unsupportedPlan = mod.planDisplayModeTransition({
    targetMode: 'cursor_only',
    cursorSupported: false,
    cursorEnabled: false,
    cursorFaulted: false,
  });
  assert.equal(unsupportedPlan.accepted, false);
  assert.equal(unsupportedPlan.nextMode, 'pet');
  assert.equal(unsupportedPlan.petVisible, true);
  assert.equal(unsupportedPlan.reason, 'cursor_unsupported');

  // Switching back to pet restores visibility without touching cursor
  const restorePlan = mod.planDisplayModeTransition({
    targetMode: 'pet',
    cursorSupported: true,
    cursorEnabled: true,
    cursorFaulted: false,
  });
  assert.deepEqual(restorePlan, {
    accepted: true,
    nextMode: 'pet',
    petVisible: true,
    shouldEnableCursor: false,
  });

  // Footer status copy
  assert.equal(
    mod.formatDisplayModeFooterStatus({
      mode: 'cursor_only',
      cursorActive: true,
      catName: '奶盖',
      moodText: '在线',
      scalePct: 60,
    }),
    '仅猫咪光标运行中 · 桌宠已隐藏',
  );
  assert.equal(
    mod.formatDisplayModeFooterStatus({
      mode: 'pet',
      cursorActive: false,
      catName: '奶盖',
      moodText: '在线',
      scalePct: 60,
    }),
    '奶盖在线 · 桌面缩放 60%',
  );
});

test('main.ts and companionMain.ts wire startup restore, presentation guard re-hide, and cursor-off safety restore', () => {
  const mainTs = read('src/main.ts');
  const companion = read('src/companionMain.ts');

  // Boot-time cursor_only restore + presentation return guard + external tray/hotkey sync
  assert.match(mainTs, /if \(isTauriRuntime && loadDesktopDisplayMode\(\) === 'cursor_only'\)/);
  assert.ok(mainTs.includes("invoke('set_pet_visible_from_menu', { visible: false })"));
  assert.ok(mainTs.includes("await listen('momoyu-presentation-returned'"));
  assert.ok(mainTs.includes('saveAndBroadcastDesktopDisplayMode(\'pet\')'));

  // Turning off cat-cursor while in cursor_only mode automatically restores pet visibility
  assert.match(companion, /if \(desktopDisplayMode === 'cursor_only'\) \{\s*desktopDisplayMode = saveAndBroadcastDesktopDisplayMode\('pet'\);/);
  assert.ok(companion.includes('id="btn-mode-pet"'));
  assert.ok(companion.includes('id="btn-mode-cursor-only"'));
  assert.ok(companion.includes('id="btn-mode-restore-pet"'));
});

test('redesigned Settings IA has 3 categories, wide 2-column layout, and strictly exclusive 3-tier theme picker', () => {
  const companion = read('src/companionMain.ts');
  const css = read('src/companion.css');
  const starSvg = read('src/ui/starlight-sky.svg');

  const start = companion.indexOf('function renderSettingsView(): void');
  const end = companion.indexOf('const TB_ARRANGE_ICON', start);
  const block = companion.slice(start, end);

  for (const token of [
    'class="cp-set-layout"',
    'class="cp-set-nav"',
    'data-set-cat="display"',
    'data-set-cat="interaction"',
    'data-set-cat="general"',
    'data-set-pane="display"',
    'data-set-pane="interaction"',
    'data-set-pane="general"',
    'id="cp-settings-display-mode"',
    'class="cp-tactile-grid"',
    "getThemesByGroup('tactile')",
    "getThemesByGroup('glass')",
    "getThemesByGroup('palette')",
    'id="chat-appearance"',
  ]) {
    assert.ok(block.includes(token), `Missing redesigned settings token: ${token}`);
  }

  // Wide 2-column responsive layout rules exist
  assert.match(css, /\.cp-body\.settings-mode > \.cp-set-layout\s*\{[^}]*flex-direction:\s*row;/);
  assert.match(css, /\.cp-body\.settings-mode \.cp-set-nav\s*\{[^}]*width:\s*186px;/);
  assert.match(css, /\.cp-body\.settings-mode \.cp-set-pane\s*\{[^}]*max-width:\s*488px;/);

  // Starlight pixel night sky SVG exists and is crisp pixel art
  assert.match(starSvg, /shape-rendering="crispEdges"/);
  assert.match(starSvg, /viewBox="0 0 688 56"/);
});
