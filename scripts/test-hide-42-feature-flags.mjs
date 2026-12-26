#!/usr/bin/env node
/**
 * Unit tests for Momoyu 42-item hide specification (2026-12-16 08:32 revision):
 * - src/featureFlags.ts
 * - src/plugins/toolboxOrder.ts integration
 * - menu.html & companion.css structural guards
 * - src-tauri/src/feature_flags.rs consistency check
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
    loader: { '.webp': 'dataurl', '.png': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri-and-plugins',
        setup(build) {
          build.onResolve(
            {
              filter:
                /^@tauri-apps\/api\/|^\.\/(workdayMoneyDrawerPlugin|roomLayoutSimPlugin|catHabitRpgPlugin|warmReceiptMakerPlugin|warmCardStudioPlugin|travelFrogPlugin|lunchWheelPlugin|focusTimerPlugin|catImageStudioPlugin|paperPdfWorkshopPlugin|deskMusicStagePlugin)$/,
            },
            (args) => ({
              path: args.path,
              namespace: 'stub',
            }),
          );
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {}; export default { id: "stub", version: "1.0.0", renderView() {} };',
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

test('Core features stay discoverable while secondary chrome and optional plugins remain hidden', async () => {
  const ff = await loadTsModule('src/featureFlags.ts');
  const f = ff.FEATURE_FLAGS;

  // Version and quit live in Settings, not a permanent bottom toolbar.
  assert.equal(f.footerBar, false);
  assert.equal(f.toolboxTab, true, 'toolbox tab must be preserved per 08:31 revision');
  assert.equal(f.squareTopTab, false, 'square top tab moved into toolbox top entry');
  assert.equal(f.settingsCommunityEntry, true, 'settings community entry must be preserved');

  // A. Header & Footer (5 hidden)
  assert.equal(f.headerStatusLine, false);
  assert.equal(f.headerPinButton, false);
  assert.equal(f.autostartNudge, false);
  assert.equal(f.weeklyFoldBar, false);
  assert.equal(f.trustStrip, false);

  // C. Friends (3 hidden)
  assert.equal(f.friendsHotBanner, false);
  assert.equal(f.friendsCoachCat, false);
  assert.equal(f.friendsCommunityEntry, false);

  // D. Square (3 hidden)
  assert.equal(f.squareWebLink, false);
  assert.equal(f.squareOfficialBadge, false);
  assert.equal(f.squareQuietPlaceholder, false);

  // E. Toolbox chrome (4 hidden) + 8 hidden plugins
  assert.equal(f.toolboxSearchAndArrange, false);
  assert.equal(f.toolboxCategoryPills, false);
  assert.equal(f.toolboxClipboardTip, false);
  assert.equal(f.toolboxStatusStrips, false);
  assert.equal(f.restrictToolboxToFeaturedPlugins, true);
  assert.deepEqual([...ff.VISIBLE_TOOLBOX_PLUGIN_IDS], [
    'travel-frog',
    'offwork-clock',
    'workday-money-drawer',
    'lunch-wheel',
    'desk-weather',
  ]);
  assert.equal(ff.HIDDEN_TOOLBOX_PLUGIN_IDS.length, 8);

  // F. Cats & Shell Factions (6 hidden)
  assert.equal(f.catProfileCapabilities, false);
  assert.equal(f.catBodyPresetSelector, false);
  assert.equal(f.catShellGrowthEntry, false);
  assert.equal(f.shellLootBoxPage, false);
  assert.equal(f.catFactionsPage, false);
  assert.equal(f.growthStampsPage, false);

  // G. Settings (2 hidden)
  assert.equal(f.settingsClipboardCompress, false);
  assert.equal(f.settingsObsCard, true, 'advanced OBS tools are available inside collapsed Settings');

  // I. Standalone windows (2 hidden)
  assert.equal(f.legacyWardrobeWindow, false);
  assert.equal(f.obsWindow, false);
});

test('toolbox filter keeps exact 5 featured plugins in deterministic order', async () => {
  const ff = await loadTsModule('src/featureFlags.ts');
  const orderMod = await loadTsModule('src/plugins/toolboxOrder.ts');

  const all13 = orderMod.TOOLBOX_DEFAULT_ORDER.map((id) => ({ id }));
  assert.equal(all13.length, 13);

  const visible = ff.filterVisibleToolboxPlugins(all13);
  const sorted = orderMod.sortToolboxCatalog(visible, null);
  assert.deepEqual(
    sorted.map((x) => x.id),
    ['travel-frog', 'offwork-clock', 'workday-money-drawer', 'lunch-wheel', 'desk-weather'],
  );

  for (const hiddenId of ff.HIDDEN_TOOLBOX_PLUGIN_IDS) {
    assert.equal(ff.isToolboxPluginVisible(hiddenId), false, `${hiddenId} must be hidden`);
  }
  for (const keepId of ff.VISIBLE_TOOLBOX_PLUGIN_IDS) {
    assert.equal(ff.isToolboxPluginVisible(keepId), true, `${keepId} must be visible`);
  }
});

test('resolveSafeCompanionView safely falls back hidden routes without blank screens', async () => {
  const ff = await loadTsModule('src/featureFlags.ts');

  assert.equal(ff.resolveSafeCompanionView('stamps'), 'cats');
  assert.equal(ff.resolveSafeCompanionView('square'), 'square');
  assert.equal(ff.resolveSafeCompanionView('toolbox'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'cat-image-studio'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'focus-timer'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'desk-calendar'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', null), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'travel-frog'), 'plugin');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'desk-weather'), 'plugin');
  assert.equal(ff.resolveSafeCompanionView('unknown-route'), 'friends');
});

test('menu.html has 3 core tabs, one settings entry and no permanent footer', () => {
  const html = fs.readFileSync(path.join(repoRoot, 'menu.html'), 'utf8');
  const css = fs.readFileSync(path.join(repoRoot, 'src/companion.css'), 'utf8');

  assert.ok(html.includes('class="cp-tabs cp-tabs-3" id="cp-tabs"'));
  assert.ok(html.includes('id="tab-btn-friends"'));
  assert.equal(html.includes('id="tab-btn-square"'), false, 'tab-btn-square must be removed from top nav');
  assert.ok(html.includes('id="tab-btn-toolbox"'));
  assert.ok(html.includes('id="tab-btn-cats"'));
  assert.doesNotMatch(html, /<footer|id="btn-quit-app"/);
  assert.equal(html.match(/id="btn-header-settings"/g)?.length, 1);
  const main = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');
  const settings = main.slice(main.indexOf('function renderSettingsView()'));
  for (const id of ['settings-version-title', 'btn-settings-check-update', 'btn-quit-app']) {
    assert.ok(settings.includes('id="' + id + '"'), id);
  }
  const advanced = settings.match(/<details class="cp-advanced"[\s\S]*?<\/details>/)?.[0];
  assert.match(advanced, /id="sw-obs"/);
  assert.match(advanced, /id="sw-mcp"/);
  assert.match(advanced, /data-settings-section="passport"/);

  // P2 #3: FOUC prevention — default hidden class on hidden chrome elements in menu.html
  assert.ok(html.includes('<small id="header-status-line" class="hidden">'));
  assert.ok(html.includes('class="cp-round-btn hidden" id="btn-header-pin"'));
  assert.ok(html.includes('class="cp-trust-strip hidden" id="cp-trust-strip"'));

  assert.match(css, /\.hidden,\s*\[hidden\]\s*\{\s*display: none !important/);
  assert.match(css, /\.cp-tabs\s*\{[^}]*--tabs: 3;/);
  const square = fs.readFileSync(path.join(repoRoot, 'src/ui/companion/square.css'), 'utf8');
  assert.match(square, /\.cp-sq-actions\.cols-2\s*\{/);
});

test('P1 #1: dropzoneHost filters hidden image/PDF actions BEFORE mutating activeBatch and clears batch', async () => {
  const dz = await loadTsModule('src/plugins/dropzoneHost.ts');
  const imgActions = dz.getVisibleDropzoneActionsForFiles([
    { path: '/tmp/a.png', name: 'a.png', ext: 'png', size: 1024, kind: 'image' },
  ]);
  const pdfActions = dz.getVisibleDropzoneActionsForFiles([
    { path: '/tmp/a.pdf', name: 'a.pdf', ext: 'pdf', size: 2048, kind: 'pdf' },
  ]);
  const otherActions = dz.getVisibleDropzoneActionsForFiles([
    { path: '/tmp/a.txt', name: 'a.txt', ext: 'txt', size: 128, kind: 'other' },
  ]);

  assert.equal(imgActions.length, 0, 'image drop must yield 0 actions when cat-image-studio is hidden');
  assert.equal(pdfActions.length, 0, 'pdf drop must yield 0 actions when paper-pdf-workshop is hidden');
  assert.ok(
    otherActions.some((a) => a.pluginId === 'stash'),
    'generic file drop still keeps stash action',
  );

  // Structural guard: filtering and host_dropzone_clear_batch happen before activeBatch assignment
  const dzSrc = fs.readFileSync(path.join(repoRoot, 'src/plugins/dropzoneHost.ts'), 'utf8');
  const fnStart = dzSrc.indexOf('const showDropPopoverForBatch =');
  assert.ok(fnStart > 0);
  const fnSlice = dzSrc.slice(fnStart, fnStart + 800);
  const idxFilter = fnSlice.indexOf('getVisibleDropzoneActionsForFiles');
  const idxClear = fnSlice.indexOf("host_dropzone_clear_batch");
  const idxAssign = fnSlice.indexOf('activeBatch = batch;');
  const idxPin = fnSlice.indexOf('syncCornerPinVisibility()');
  assert.ok(idxFilter > 0 && idxClear > idxFilter && idxAssign > idxClear && idxPin > idxAssign);
});

test('P1 #2: legacy enabled hidden plugins are excluded from count, hydration, tick, room pomodoro, and pending-open', async () => {
  const ff = await loadTsModule('src/featureFlags.ts');
  const legacyEnabled = ['travel-frog', 'focus-timer', 'cat-image-studio', 'desk-weather', 'desk-calendar'];
  assert.deepEqual(ff.getVisibleEnabledPluginIds(legacyEnabled), ['travel-frog', 'desk-weather']);

  const src = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');

  // Hydration & 1s tick must skip hidden plugins
  assert.ok(src.includes('async function hydrateEnabledPlugins(): Promise<void> {\n  for (const id of pluginSnapshot.enabled) {\n    if (!isToolboxPluginVisible(id)) continue;'));
  assert.ok(src.includes('window.setInterval(() => {\n  for (const id of pluginSnapshot.enabled) {\n    if (!isToolboxPluginVisible(id)) continue;'));

  // Room pomodoro action & chip must gate on isToolboxPluginVisible('focus-timer')
  assert.ok(src.includes("!isToolboxPluginVisible('focus-timer') || !pluginSnapshot.enabled.includes('focus-timer')"));
  assert.ok(src.includes("isToolboxPluginVisible('focus-timer') && pluginSnapshot.enabled.includes('focus-timer')"));

  // enabledPluginCount must never use raw pluginSnapshot.enabled.length
  assert.equal(src.includes('enabledPluginCount: pluginSnapshot.enabled.length'), false);
  assert.ok(src.includes('enabledPluginCount: getVisibleEnabledPluginIds(pluginSnapshot.enabled).length'));

  // Boot PLUGIN_PENDING_OPEN_KEY must check isToolboxPluginVisible and fall back via resolveSafeCompanionView
  assert.ok(
    src.includes(
      "if (isToolboxPluginVisible(pendingPid) && pluginSnapshot.enabled.includes(pendingPid)) {\n        activePluginId = pendingPid;\n        activeView = 'plugin';\n      } else {\n        activePluginId = null;\n        activeView = resolveSafeCompanionView('toolbox');",
    ),
  );

  // P2 #4: settingsCommunityEntry guarded & hidden feature copy gated
  assert.ok(src.includes('FEATURE_FLAGS.settingsCommunityEntry'));
  assert.ok(src.includes("FEATURE_FLAGS.weeklyFoldBar ? '关闭广场回馈、摸头纸条与周五周报' : '关闭广场回馈与摸头纸条'"));
  assert.ok(src.includes('FEATURE_FLAGS.growthStampsPage ?'));
  assert.ok(src.includes('FEATURE_FLAGS.catShellGrowthEntry'));
});

test('Rust feature_flags.rs keeps all 11 tray/window flags disabled by default', () => {
  const rs = fs.readFileSync(path.join(repoRoot, 'src-tauri/src/feature_flags.rs'), 'utf8');
  const requiredFalseFlags = [
    'SHOW_TRAY_OPEN_FRIENDS',
    'SHOW_TRAY_CLICK_THROUGH',
    'SHOW_TRAY_HOVER_FADE_MENU',
    'SHOW_TRAY_POINTER_DEVICE_MENU',
    'SHOW_TRAY_TAIL_MENU',
    'SHOW_TRAY_OBS_MENU',
    'SHOW_TRAY_MCP_TOGGLE',
    'SHOW_TRAY_FPS_MENU',
    'SHOW_TRAY_LANG_MENU',
    'ENABLE_LEGACY_WARDROBE_WINDOW',
    'ENABLE_OBS_WINDOW',
    'ENABLE_CLIPBOARD_COMPRESS_HOTKEY',
  ];
  for (const name of requiredFalseFlags) {
    assert.ok(
      rs.includes(`pub const ${name}: bool = false;`),
      `Rust flag ${name} must default to false`,
    );
  }
});
