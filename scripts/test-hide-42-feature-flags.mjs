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
    loader: { '.webp': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri-and-plugins',
        setup(build) {
          build.onResolve(
            {
              filter:
                /^@tauri-apps\/api\/|^\.\/(workdayMoneyDrawerPlugin|roomLayoutSimPlugin|catHabitRpgPlugin|warmReceiptMakerPlugin|warmCardStudioPlugin|travelFrogPlugin|lunchWheelPlugin|focusTimerPlugin|catImageStudioPlugin|paperPdfWorkshopPlugin)$/,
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

test('FEATURE_FLAGS matches 2026-12-16 08:32 42-item hide spec defaults', async () => {
  const ff = await loadTsModule('src/featureFlags.ts');
  const f = ff.FEATURE_FLAGS;

  // Preserved core entries (must stay true)
  assert.equal(f.footerBar, true, 'footer.cp-footer must be preserved');
  assert.equal(f.toolboxTab, true, 'toolbox tab must be preserved per 08:31 revision');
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
  assert.equal(f.settingsObsCard, false);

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
  assert.equal(ff.resolveSafeCompanionView('toolbox'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'cat-image-studio'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'focus-timer'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'desk-calendar'), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', null), 'toolbox');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'travel-frog'), 'plugin');
  assert.equal(ff.resolveSafeCompanionView('plugin', 'desk-weather'), 'plugin');
  assert.equal(ff.resolveSafeCompanionView('unknown-route'), 'friends');
});

test('menu.html preserves 4 tabs and 44px footer.cp-footer while CSS guards hidden elements', () => {
  const html = fs.readFileSync(path.join(repoRoot, 'menu.html'), 'utf8');
  const css = fs.readFileSync(path.join(repoRoot, 'src/companion.css'), 'utf8');

  assert.ok(html.includes('id="tab-btn-friends"'));
  assert.ok(html.includes('id="tab-btn-square"'));
  assert.ok(html.includes('id="tab-btn-toolbox"'));
  assert.ok(html.includes('id="tab-btn-cats"'));
  assert.ok(html.includes('<footer class="cp-footer">'));
  assert.ok(html.includes('id="cp-version-label"'));
  assert.ok(html.includes('id="btn-check-update"'));
  assert.ok(html.includes('id="btn-quit-app"'));

  assert.ok(css.includes('.cp-trust-strip.hidden'));
  assert.ok(css.includes('.cp-sq-actions.cols-2'));
  assert.ok(css.includes('.cp-tabs.cp-tabs-3'));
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
