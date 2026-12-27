#!/usr/bin/env node
/**
 * Unit & structural regression tests for Plan C Native Frosted Glass Companion Panel:
 * - Light & dark glass tokens + macOS native vibrancy double-blur guard
 * - Multi-level return stack (cats -> settings -> cursor -> back -> back)
 * - Keyboard navigation (Enter/Space on spotlight & tool cards, Escape popSubview)
 * - Compatibility with 7 system-op cat reactions (#sw-system-op-reactions)
 * - Resize rAF coalescing & drag transition guard
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { transformSync } from 'esbuild';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

test('Plan C tokens define light & dark frosted glass variables including vibrancy backing', () => {
  const tokens = read('src/ui/tokens.css');
  for (const key of [
    '--glass-bg:',
    '--glass-bg-vibrancy:',
    '--glass-elev:',
    '--glass-border:',
    '--glass-ring:',
    '--glass-spot-warm:',
    '--glass-spot-cool:',
    '--glass-seg-bg:',
    '--glass-seg-pill:',
    '--glass-amber-soft:',
    '--glass-emerald:',
  ]) {
    assert.ok(tokens.includes(key), `Missing token ${key}`);
  }
  const darkBlock = tokens.slice(tokens.indexOf(':root[data-momoyu-dark="1"]'));
  assert.ok(darkBlock.includes('--glass-bg-vibrancy:'), 'Dark theme must define vibrancy backing');
  assert.ok(darkBlock.includes('--glass-spot-warm:'), 'Dark theme must define warm spotlight');
  assert.ok(darkBlock.includes('--glass-spot-cool:'), 'Dark theme must define cool spotlight');
  const seasideBlock = tokens.slice(tokens.indexOf(':root[data-momoyu-theme="seaside"]'));
  assert.ok(seasideBlock.includes('--glass-bg-vibrancy: #fff9ec;'), 'Seaside theme must stay opaque under vibrancy');
});

test('Tauri capability permits native window theme sync for macOS NSVisualEffectView', () => {
  const cap = JSON.parse(read('src-tauri/capabilities/default.json'));
  assert.ok(
    Array.isArray(cap.permissions) && cap.permissions.includes('core:window:allow-set-theme'),
    'capabilities/default.json must include core:window:allow-set-theme for macOS vibrancy appearance sync',
  );
});

test('Plan C CSS disables redundant WebView backdrop-filter under macOS native vibrancy and pauses transitions while resizing', () => {
  const css = read('src/companion.css');
  assert.match(
    css,
    /:root\[data-native-vibrancy="1"\]\s+\.companion-shell\s*\{[^}]*backdrop-filter:\s*none;/,
    'macOS native vibrancy must disable redundant CSS backdrop-filter',
  );
  assert.match(
    css,
    /\.companion-shell\[data-resizing="1"\]\s+\*[\s\S]*?transition-duration:\s*0s\s*!important/,
    'active resize must suppress expensive CSS transitions',
  );
  assert.match(css, /\.cp-body\s*\{[^}]*contain:\s*layout style;/, 'cp-body should isolate layout/style containment');
});

test('Companion Panel preserves 7-sysop toggle, multi-level return stack, keyboard nav, and resize rAF coalescing', () => {
  const main = read('src/companionMain.ts');
  const html = read('menu.html');
  const libRs = read('src-tauri/src/lib.rs');

  // Header cat pill, global try-on bar, whisper footer, and bottom-right corner update pill
  assert.ok(html.includes('id="header-cat-pill"'));
  assert.ok(html.includes('id="cp-tryon-strip"'));
  assert.ok(html.includes('id="btn-global-tryon-restore"'));
  assert.ok(html.includes('id="cp-panel-foot"'));
  assert.ok(html.includes('id="btn-home-update-corner"'));
  assert.match(html, /class="cp-foot-update-btn hidden"[\s\S]*?id="btn-home-update-corner"/);
  assert.ok(main.includes("const btnHomeUpdateCorner = document.getElementById('btn-home-update-corner')"));
  assert.ok(main.includes("btnHomeUpdateCorner?.addEventListener('click'"));
  assert.match(read('src/ui/companion/controls.css'), /\.cp-resize-corner\.se\s*\{[^}]*clip-path:\s*polygon/);

  // Dual spotlight cards & cursor playground
  assert.ok(main.includes('id="cp-tb-square-card"'));
  assert.ok(main.includes('id="cp-tb-cursor-card"'));
  assert.ok(main.includes('id="sw-tb-cursor"'));
  assert.ok(main.includes('function renderCursorPlaygroundView()'));

  // Multi-level return stack & keyboard Escape / Enter / Space
  assert.ok(main.includes('const viewStack: ReturnPoint[] = []'));
  assert.ok(main.includes('viewStack.push(returnPoint(next))'));
  assert.ok(main.includes('if (point) restoreReturnPoint(point)'));
  assert.ok(main.includes('function pushSubview(next: CompanionViewId)'));
  assert.ok(main.includes('function popSubview('));
  assert.ok(main.includes("if (event.key !== 'Escape' || event.defaultPrevented) return;"));
  assert.ok(main.includes("if (e.key !== 'Enter' && e.key !== ' ') return;"));

  // Performance guards
  assert.ok(main.includes("document.documentElement.dataset.nativeVibrancy = '1'"));
  assert.ok(main.includes("shellEl.dataset.resizing = '1'"));
  assert.ok(main.includes('if (document.hidden) break;'));

  // 7 system-op reactions compatibility preserved
  assert.ok(main.includes('id="sw-system-op-reactions"'));
  assert.ok(main.includes('systemOpReactionsEnabled'));
  assert.ok(libRs.includes('mod system_ops_monitor;'));
  assert.ok(libRs.includes('trigger_cursor_system_reaction'));

  // macOS native vibrancy effect in Rust
  assert.ok(libRs.includes('tauri::window::Effect::Popover'));
  assert.ok(libRs.includes('.radius(22.0)'));

  // 720px wide split-screen chat history loading & buddy switching
  assert.ok(
    main.includes("activeView === 'room' || (activeView === 'friends' && wideLayout())"),
    'loadRoomMessages must accept wide split-screen friends view',
  );
});

test('return stack restores fresh controls, nested settings and the visible fallback after a rerender', () => {
  // Run the actual navigation functions with a new DOM generation on every render.
  const source = read('src/companionMain.ts');
  const start = source.indexOf('let previousView: CompanionViewId');
  const end = source.indexOf("document.addEventListener('keydown'", start);
  assert.ok(start >= 0 && end > start);
  const { code } = transformSync(source.slice(start, end), { loader: 'ts', target: 'es2022' });
  const nav = new Function(`
    let activeView = 'toolbox', activePluginId, missing = false;
    let generation = 0, focused;
    const control = id => ({
      id, generation, matches: () => false, getClientRects: () => [{}],
      focus() { focused = [this.id, this.generation]; }, scrollIntoView() {},
    });
    const document = { getElementById: id => missing ? null : control(id) };
    const bodyEl = { scrollTop: 80, querySelector: () => control('back') };
    const btnSettings = control('btn-header-settings'), tabToolboxBtn = control('tab-btn-toolbox');
    const resolveSafeCompanionView = view => view;
    function renderView() { generation++; bodyEl.scrollTop = 0; focused = null; }
    ${code}
    return { push: pushSubview, pop: popSubview, loseTarget() { missing = true; },
      result: () => [activeView, ...focused, bodyEl.scrollTop] };
  `)();
  nav.push('cursor');
  nav.pop();
  assert.deepEqual(nav.result(), ['toolbox', 'cp-tb-cursor-card', 2, 80]);
  nav.push('settings');
  nav.push('cursor');
  nav.pop();
  assert.deepEqual(nav.result(), ['settings', 'btn-open-cursor-studio', 5, 0]);
  nav.pop();
  assert.deepEqual(nav.result(), ['toolbox', 'btn-header-settings', 6, 80]);
  nav.push('square');
  nav.loseTarget();
  nav.pop();
  assert.deepEqual(nav.result(), ['toolbox', 'tab-btn-toolbox', 0, 80]);
});

test('compact header reflows before zoomed controls collide and keeps the resize edges clear', () => {
  const css = read('src/companion.css');
  const compact = css.slice(css.lastIndexOf('@media (max-width: 260px)'));
  assert.match(css, /\.cp-title-col strong\s*\{[^}]*min-width:\s*0;[^}]*text-overflow:\s*ellipsis/);
  assert.match(compact, /\.cp-header\s*\{[^}]*flex-wrap:\s*wrap;[^}]*height:\s*auto/);
  assert.match(compact, /\.cp-header-acts\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(compact, /\.cp-sub-title\s*\{[^}]*width:\s*100%/);
  assert.match(compact, /\.cp-tab \.ui-icon\s*\{\s*display:\s*none/);
  assert.match(compact, /@media \(max-width: 210px\)[\s\S]*\.cp-dual-spot\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/);
  assert.match(read('src/ui/companion/controls.css'), /\.cp-resize-corner\.ne\s*\{[^}]*clip-path:\s*polygon/);
});

test('native size toggle tracks screen scale independently of zoom, viewport layout and manual resize', async () => {
  const main = read('src/companionMain.ts');
  const start = main.indexOf('let panelScale');
  const end = main.indexOf('function syncConversationLayout', start);
  assert.ok(start > 0 && end > start);
  const code = transformSync(main.slice(start, end), { loader: 'ts' }).code;
  let resize, changeScale;
  const screen = { availWidth: 1920, availHeight: 1080 };
  const window = { innerWidth: 344, devicePixelRatio: 1 };
  const win = {
    scaleFactor: async () => 1,
    onScaleChanged: async f => { changeScale = f; },
    setSize: async target => { win.width = target.width; },
  };
  const button = {
    classList: { toggle() {} },
    addEventListener: (event, f) => { if (event === 'click') resize = f; },
    setAttribute(key, val) { this[key] = val; },
  };
  const sync = new Function('window', 'screen', 'sizeChat', 'win', `
    const getCurrentWindow = () => win, isTauriDesktopEnv = () => true, activeView = 'friends';
    class LogicalSize { constructor(width) { this.width = width; } }
    ${code}
    return syncPanelSizeButton;
  `)(window, screen, button, win);
  await Promise.resolve();
  for (const scaleFactor of [1, 2, 1.5]) {
    changeScale({ payload: { scaleFactor } });
    for (const zoom of [1, 1.25, 1.5, 2, 1]) {
      window.devicePixelRatio = scaleFactor * zoom;
      for (const width of [344, 720, 344, 680, 510]) {
        window.innerWidth = Math.floor(width / zoom);
        sync();
        assert.equal(button['aria-label'], button.title);
        assert.equal(button['aria-pressed'], String(width >= 620));
        await resize();
        assert.equal(win.width, width >= 620 ? 344 : 720);
      }
    }
  }
  const css = read('src/companion.css');
  const edge = Number(read('src/ui/companion/controls.css').match(/\.cp-resize-edge\.n\s*\{[^}]*height: (\d+)px/)[1]);
  const compact = css.slice(css.lastIndexOf('@media (max-width: 260px)'));
  assert.ok(Number(compact.match(/\.cp-sub-hdr\s*\{[^}]*padding: (\d+)px/)[1]) > edge);
  const short = css.slice(css.indexOf('@media (max-height: 450px)'));
  assert.ok((Number(short.match(/\.cp-header\s*\{ height: (\d+)px/)[1]) - 28) / 2 > edge);
});
