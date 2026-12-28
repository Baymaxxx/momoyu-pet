#!/usr/bin/env node
/**
 * Unit tests for Momoyu Toolbox High-Density UX, Custom Order Persistence, and Cat Avatar Portrait HTML:
 * - src/plugins/toolboxOrder.ts
 * - src/social/catIcons.ts
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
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
    // A bundled plugin resolves its own atlas relative to the source, not the test data URL.
    define: { 'import.meta.url': JSON.stringify(new URL('../' + relPath, import.meta.url).href) },
    loader: { '.webp': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri-and-plugins',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\/|^\.\/(catCursor\/catCursorPlugin|workdayMoneyDrawerPlugin|roomLayoutSimPlugin|catHabitRpgPlugin|warmReceiptMakerPlugin|warmCardStudioPlugin|travelFrogPlugin|lunchWheelPlugin|focusTimerPlugin|catImageStudioPlugin|paperPdfWorkshopPlugin|deskMusicStagePlugin)$/ }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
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

function installLocalStorageMock() {
  const map = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
      clear: () => map.clear(),
    },
  };
  globalThis.localStorage = globalThis.window.localStorage;
  return map;
}

test('TOOLBOX_DEFAULT_ORDER hard-locks top 3 and deterministically appends unknown plugins at the tail', async () => {
  installLocalStorageMock();
  const mod = await loadTsModule('src/plugins/toolboxOrder.ts');

  assert.equal(mod.TOOLBOX_DEFAULT_ORDER.length, 13);
  assert.deepEqual(mod.TOOLBOX_DEFAULT_ORDER.slice(0, 3), [
    'travel-frog',
    'offwork-clock',
    'workday-money-drawer',
  ]);

  // Input catalog in arbitrary scrambled order + 2 unknown future tools
  const scrambled = [
    'future-alpha',
    'desk-calendar',
    'paper-pdf-workshop',
    'workday-money-drawer',
    'cat-image-studio',
    'offwork-clock',
    'travel-frog',
    'future-beta',
    'focus-timer',
    'lunch-wheel',
    'cat-habit-rpg',
    'warm-receipt-maker',
    'warm-card-studio',
    'room-layout-sim',
    'desk-weather',
  ];
  const resolved = mod.resolveEffectiveToolboxOrder(scrambled, null);
  assert.deepEqual(resolved.slice(0, 3), ['travel-frog', 'offwork-clock', 'workday-money-drawer']);
  assert.deepEqual(resolved.slice(-2), ['future-alpha', 'future-beta']);
});

test('5 intent categories partition all 15 tools cleanly with concise subtitles and <=4 focus badges', async () => {
  installLocalStorageMock();
  const mod = await loadTsModule('src/plugins/toolboxOrder.ts');

  const companion = mod.TOOLBOX_CATEGORY_MAP.companion;
  const share = mod.TOOLBOX_CATEGORY_MAP.share;
  const office = mod.TOOLBOX_CATEGORY_MAP.office;
  assert.equal(companion.length, 8);
  assert.equal(mod.matchesToolboxCategory('island-hop', 'companion', []), true);
  assert.equal(mod.matchesToolboxCategory('island-hop', 'installed', []), false);
  assert.ok(mod.TOOLBOX_SHORT_SUBTITLES['island-hop'].length <= 14);
  assert.equal(share.length, 5);
  assert.equal(office.length, 2);

  const union = new Set([...companion, ...share, ...office]);
  assert.equal(union.size, 15);
  assert.equal(mod.matchesToolboxCategory('ai-companion', 'companion', []), true);
  assert.ok(mod.TOOLBOX_SHORT_SUBTITLES['ai-companion']);
  assert.ok(mod.TOOLBOX_SHORT_SUBTITLES['ai-companion'].length <= 14);
  for (const id of mod.TOOLBOX_DEFAULT_ORDER) {
    assert.equal(union.has(id), true, `missing category mapping for ${id}`);
    assert.ok(mod.TOOLBOX_SHORT_SUBTITLES[id], `missing short subtitle for ${id}`);
  }

  const badgeCount = Object.keys(mod.TOOLBOX_FOCUS_BADGES).length;
  assert.ok(badgeCount >= 1 && badgeCount <= 4, `expected 1..4 focus badges, got ${badgeCount}`);

  assert.equal(mod.matchesToolboxCategory('travel-frog', 'companion', []), true);
  assert.equal(mod.matchesToolboxCategory('travel-frog', 'office', []), false);
  assert.equal(mod.matchesToolboxCategory('cat-image-studio', 'office', []), true);
  assert.equal(mod.matchesToolboxCategory('cat-image-studio', 'installed', ['cat-image-studio']), true);
  assert.equal(mod.matchesToolboxCategory('cat-image-studio', 'installed', []), false);
});

test('custom reorder operations (top / up / down / drag) and persistence merge cleanly across restarts', async () => {
  const store = installLocalStorageMock();
  const mod = await loadTsModule('src/plugins/toolboxOrder.ts');

  const base = [...mod.TOOLBOX_DEFAULT_ORDER];
  const topped = mod.moveToolboxItemToTop(base, 'cat-image-studio');
  assert.equal(topped[0], 'cat-image-studio');
  assert.equal(topped[1], 'travel-frog');

  const movedDown = mod.moveToolboxItemByOffset(topped, 'cat-image-studio', 1);
  assert.equal(movedDown[0], 'travel-frog');
  assert.equal(movedDown[1], 'cat-image-studio');

  const movedUp = mod.moveToolboxItemByOffset(movedDown, 'cat-image-studio', -1);
  assert.equal(movedUp[0], 'cat-image-studio');

  // Edge bounds are no-ops
  assert.deepEqual(mod.moveToolboxItemByOffset(movedUp, 'cat-image-studio', -1), movedUp);
  assert.deepEqual(mod.moveToolboxItemByOffset(movedUp, movedUp[movedUp.length - 1], 1), movedUp);

  // Drag reorder before / after
  const dragged = mod.reorderToolboxItem(movedUp, 'desk-calendar', 'offwork-clock', 'before');
  assert.equal(dragged.indexOf('desk-calendar'), dragged.indexOf('offwork-clock') - 1);

  const draggedAfter = mod.reorderToolboxItem(dragged, 'travel-frog', 'workday-money-drawer', 'after');
  assert.equal(draggedAfter.indexOf('travel-frog'), draggedAfter.indexOf('workday-money-drawer') + 1);

  // Persist to momoyu_toolbox_custom_order_v1
  mod.saveCustomToolboxOrder(draggedAfter);
  assert.ok(store.has('momoyu_toolbox_custom_order_v1'));
  const reloaded = mod.loadCustomToolboxOrder();
  assert.deepEqual(reloaded, draggedAfter);

  // Merge when catalog removes an obsolete item and adds a new item
  const nextCatalogIds = [...base.filter((x) => x !== 'desk-weather'), 'brand-new-tool'];
  const merged = mod.resolveEffectiveToolboxOrder(nextCatalogIds, reloaded);
  assert.equal(merged.includes('desk-weather'), false);
  assert.equal(merged[0], draggedAfter[0]);
  assert.equal(merged[merged.length - 1], 'brand-new-tool');

  // Reset to default
  mod.clearCustomToolboxOrder();
  assert.equal(mod.loadCustomToolboxOrder(), null);
  assert.deepEqual(mod.resolveEffectiveToolboxOrder(base, null).slice(0, 3), [
    'travel-frog',
    'offwork-clock',
    'workday-money-drawer',
  ]);
});

test('renderCatPortraitSvg marks dark-coat breeds and renders centered bottom bell dot for R5/R6', async () => {
  installLocalStorageMock();
  const icons = await loadTsModule('src/social/catIcons.ts');

  const blackHtml = icons.renderCatPortraitSvg('black', 44, 'red');
  assert.match(blackHtml, /cp-cat-portrait is-dark-coat/);
  assert.match(blackHtml, /data-breed="black"/);
  assert.match(blackHtml, /cp-cat-bell-dot/);
  assert.doesNotMatch(blackHtml, /\bstyle=/);
  const portrait = readFileSync(path.join(repoRoot, 'src/ui/portrait.css'), 'utf8');
  assert.match(portrait, /\.cp-cat-bell-dot\s*\{[^}]*bottom:\s*1px;[^}]*left:\s*50%;[^}]*translateX\(-50%\)/);

  const ragdollHtml = icons.renderCatPortraitSvg('ragdoll', 34, 'none');
  assert.match(ragdollHtml, /cp-cat-portrait/);
  assert.doesNotMatch(ragdollHtml, /is-dark-coat/);
  assert.doesNotMatch(ragdollHtml, /cp-cat-bell-dot/);
});

test('cat-cursor toolbox badge and subtitles adapt honestly between Windows and macOS', async () => {
  installLocalStorageMock();
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setPlatform = (platform) => {
    Object.defineProperty(globalThis, 'navigator', {
      value: { platform },
      configurable: true,
      writable: true,
    });
  };
  try {
    const reg = await loadTsModule('src/plugins/registry.ts');
    const order = await loadTsModule('src/plugins/toolboxOrder.ts');
    const { renderCursorSwitch } = await loadTsModule('src/plugins/catCursor/settings.ts');
    const { default: cursor } = await loadTsModule('src/plugins/catCursor/catCursorPlugin.ts');
    const container = { innerHTML: '', querySelector: () => null };
    const host = { pet: { getContext: () => ({ breed: 'heimi' }) }, ui: {} };
    const emptySnap = {
      isStorePackaged: false,
      otaPluginsAllowed: true,
      enabled: [],
      installedOta: {},
      faulted: {},
      remoteCatalog: [],
      catalogVersion: null,
    };

    setPlatform('Win32');
    const winItem = reg.buildMergedToolboxCatalog(emptySnap).find((x) => x.id === 'cat-cursor');
    assert.ok(winItem);
    assert.equal(winItem.badge, '桌面互动');
    assert.match(winItem.subtitle, /黑米\/花卷\/奶盖/);
    assert.doesNotMatch(winItem.subtitle, /9\s*款贴纸/);
    const winShort = order.getToolboxShortSubtitle(winItem);
    assert.match(winShort, /系统箭头/);
    assert.doesNotMatch(winShort, /9\s*款贴纸|试玩/);
    window.__TAURI_INTERNALS__ = {};
    const winSwitch = renderCursorSwitch(emptySnap, false);
    assert.match(winSwitch, /保留文本和缩放指针/);
    assert.doesNotMatch(winSwitch, /试玩台|⌃⌥⌘/);
    cursor.renderView(container, host);
    assert.match(container.innerHTML, /箭头尖/);
    assert.match(container.innerHTML, /自绘、隐藏、锁定或全屏/);
    assert.doesNotMatch(container.innerHTML, /圆点中心|试玩台/);

    setPlatform('MacIntel');
    assert.match(renderCursorSwitch(emptySnap, false), /打开(?:光标)?试玩台/);
    cursor.renderView(container, host);
    assert.match(container.innerHTML, /圆点中心/);
    assert.doesNotMatch(container.innerHTML, /箭头尖/);
    const macItem = reg.buildMergedToolboxCatalog(emptySnap).find((x) => x.id === 'cat-cursor');
    assert.ok(macItem);
    assert.equal(macItem.badge, '9款贴纸风');
    assert.match(macItem.subtitle, /9 款贴纸小动物/);
    const macShort = order.getToolboxShortSubtitle(macItem);
    assert.match(macShort, /9款贴纸小动物/);
  } finally {
    delete window.__TAURI_INTERNALS__;
    if (prevNavDesc) {
      Object.defineProperty(globalThis, 'navigator', prevNavDesc);
    } else {
      delete globalThis.navigator;
    }
  }
});

test('cursor entry limits the studio and recovery hints to supported platforms', async () => {
  const beforeWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const beforeNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const snap = { enabled: [], faulted: {} };
  try {
    const { renderCursorSwitch } = await loadTsModule('src/plugins/catCursor/settings.ts');
    const { cursorScope } = await loadTsModule('src/plugins/windowEffects.ts');
    for (const [platform, native, search, expected] of [
      ['Win32', true, '', 'system'], ['MacIntel', true, '', 'macos'],
      ['Linux', true, '', null], ['MacIntel', false, '', null],
      ['Linux', false, '?mockTauri=1', 'macos'], ['Win32', false, '?mockTauri=1', 'system'],
    ]) {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { platform } });
      globalThis.window = { location: { search }, ...(native && { __TAURI_INTERNALS__: {} }) };
      assert.equal(cursorScope(), expected);
      const html = renderCursorSwitch(snap, false);
      if (!expected) {
        assert.equal(html, '');
        continue;
      }
      assert.match(html, /id="sw-cat-cursor"[^>]*aria-checked="false"/);
      if (expected === 'system') {
        assert.match(html, /系统箭头/);
        assert.doesNotMatch(html, /试玩台|9 款|⌃⌥⌘|btn-open-cursor-studio/);
      } else {
        assert.match(html, /btn-open-cursor-studio/);
        assert.match(html, /⌃⌥⌘K/);
        assert.match(html, /9 款小动物/);
        const unsupported = renderCursorSwitch({ enabled: [], faulted: { 'cat-cursor': '全局猫咪光标需要 macOS 14 及以上系统' } }, false);
        assert.match(unsupported, /需要 macOS 14/);
      }
      const failed = renderCursorSwitch({ enabled: ['cat-cursor'], faulted: { 'cat-cursor': '<unsafe>' } }, false);
      assert.match(failed, /重试/);
      assert.doesNotMatch(failed, /<unsafe>|aria-checked="true"/);
    }
  } finally {
    for (const [key, desc] of [['window', beforeWindow], ['navigator', beforeNav]]) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  }
});
