#!/usr/bin/env node
/**
 * Unit tests for Momoyu "海边工位" (seaside) official website theme:
 * - src/appleTheme.ts registration, ordering (1 featured + 9 other global themes), light/dark flags
 * - src/companion.css, src/catStudio.css, src/pet.css scoping, no gold+white contrast bug, transparent pet canvas red line
 * - Zero hardcoded sunset orange rgba(228,104,53,...) remaining in companionMain & travelFrogPlugin
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadAppleTheme() {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/appleTheme.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'stub-tauri-event',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\/event$/ }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export const emit = async () => {}; export const listen = async () => () => {};',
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

function installDomMock() {
  const store = new Map();
  const dataset = {};
  const style = {};
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear(),
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {},
  };
  globalThis.document = {
    documentElement: { dataset, style },
  };
  return { store, dataset, style };
}

test('themes are cleanly partitioned into 2 tactile + 3 glass + 8 exclusive palette themes with zero duplicates', async () => {
  installDomMock();
  const mod = await loadAppleTheme();

  const allOptions = mod.MOMOYU_THEME_OPTIONS;
  assert.equal(allOptions.length, 13, 'must have 2 tactile + 3 glass + 8 palette = 13 unique themes');
  assert.equal(new Set(allOptions.map((o) => o.id)).size, allOptions.length, 'every theme id must be unique');
  assert.equal(
    allOptions.filter((o) => o.label === '跟随系统').length,
    1,
    '跟随系统 must appear exactly once',
  );

  const tactile = mod.getThemesByGroup('tactile');
  assert.deepEqual(tactile.map((o) => o.id), ['seaside', 'starlight']);
  assert.equal(tactile[0].label, '海边工位');
  assert.equal(tactile[0].subtitle, '官网同款 · 晴空键帽');
  assert.equal(tactile[0].featured, true);
  assert.equal(tactile[0].isDark, false);
  assert.equal(tactile[0].accent, '#ffcf45');

  assert.equal(tactile[1].label, '星夜工位');
  assert.equal(tactile[1].featured, true);
  assert.equal(tactile[1].isDark, true);
  assert.equal(tactile[1].accent, '#f6c445');

  const glass = mod.getThemesByGroup('glass');
  assert.deepEqual(glass.map((o) => o.id), ['light', 'dark', 'auto']);

  const palette = mod.getThemesByGroup('palette');
  assert.deepEqual(palette.map((o) => o.id), [
    'cream',
    'osmanthus',
    'matcha',
    'sakura',
    'mist',
    'walnut',
    'midnight',
    'forest',
  ]);

  assert.ok(allOptions.every(o => !o.id.startsWith('im-')));
});

test('legacy office themes migrate to chat once, without changing existing choices or masking names', async () => {
  for (const [id, appearance] of [['im-blue', 'blue'], ['im-green', 'green']]) {
    const { store } = installDomMock();
    store.set('momoyu_apple_theme_v1', id);
    const mod = await loadAppleTheme();
    assert.equal(mod.loadAppleThemePreference(), 'light');
    assert.equal(store.get('momoyu_chat_style_v2'), appearance);
    assert.equal(store.get('momoyu_apple_theme_v1'), 'light');
    assert.equal(store.has('momoyu_chat_mask_v2'), false);
    store.set('momoyu_chat_style_v2', 'regular');
    store.set('momoyu_apple_theme_v1', id);
    assert.equal(mod.loadAppleThemePreference(), 'light');
    assert.equal(store.get('momoyu_chat_style_v2'), 'regular');
  }
  const { store } = installDomMock();
  store.set('momoyu_apple_theme_v1', 'im-legacy-unknown');
  const mod = await loadAppleTheme();
  assert.equal(mod.loadAppleThemePreference(), 'light');
  assert.equal(store.get('momoyu_apple_theme_v1'), 'light');
});

test('resolveAppleTheme & applyAppleTheme handle seaside (light) and starlight (dark) cleanly with persistence', async () => {
  const { dataset, style } = installDomMock();
  const mod = await loadAppleTheme();

  assert.equal(mod.resolveAppleTheme('seaside'), 'seaside');
  const applied = mod.applyAppleTheme('seaside');
  assert.equal(applied, 'seaside');
  assert.equal(dataset.momoyuThemePref, 'seaside');
  assert.equal(dataset.momoyuTheme, 'seaside');
  assert.equal(dataset.momoyuDark, '0');
  assert.equal(style.colorScheme, 'light');

  mod.saveAndBroadcastAppleTheme('seaside');
  assert.equal(mod.loadAppleThemePreference(), 'seaside');

  assert.equal(mod.resolveAppleTheme('starlight'), 'starlight');
  const appliedStar = mod.applyAppleTheme('starlight');
  assert.equal(appliedStar, 'starlight');
  assert.equal(dataset.momoyuThemePref, 'starlight');
  assert.equal(dataset.momoyuTheme, 'starlight');
  assert.equal(dataset.momoyuDark, '1');
  assert.equal(style.colorScheme, 'dark');

  mod.saveAndBroadcastAppleTheme('starlight');
  assert.equal(mod.loadAppleThemePreference(), 'starlight');
});

test('CSS seaside and starlight blocks are strictly scoped and never pair gold keycap with white text', () => {
  const companionCss = fs.readFileSync(path.join(repoRoot, 'src/companion.css'), 'utf8');
  const studioCss = fs.readFileSync(path.join(repoRoot, 'src/catStudio.css'), 'utf8');
  const petCss = fs.readFileSync(path.join(repoRoot, 'src/pet.css'), 'utf8');

  const tokenCss = fs.readFileSync(path.join(repoRoot, 'src/ui/tokens.css'), 'utf8');
  const seaCss = fs.readFileSync(path.join(repoRoot, 'src/ui/seaside.css'), 'utf8');
  const starCss = fs.readFileSync(path.join(repoRoot, 'src/ui/starlight.css'), 'utf8');
  assert.match(tokenCss, /@import ["']\.\/seaside\.css["']/);
  assert.match(tokenCss, /@import ["']\.\/starlight\.css["']/);
  assert.match(tokenCss, /--sea-sky: url\("\.\/seaside-sky\.svg"\)/);
  assert.match(tokenCss, /--star-sky: url\("\.\/starlight-sky\.svg"\)/);
  assert.match(companionCss, /\.cp-tactile-card\[data-tactile-theme="seaside"\]/);
  assert.match(companionCss, /\.cp-tactile-card\[data-tactile-theme="starlight"\]/);
  for (const selector of ['.cp-header', '.st-header', '.wardrobe-header']) {
    assert.ok(seaCss.split(selector).at(1)?.split('}')[0].includes('background: var(--sea-sky)'), selector);
    assert.ok(starCss.split(selector).at(1)?.split('}')[0].includes('background: var(--star-sky)'), selector);
  }
  for (const selector of ['.cp-tabs::before', '.st-tabs::before', '.menu-tabs::before', '.pet-shortcuts button:first-child']) {
    const rule = seaCss.slice(seaCss.lastIndexOf(selector)).split('}')[0];
    assert.match(rule, /background: var\(--sea-gold\)/);
    assert.match(rule, /box-shadow: var\(--sea-key\)/);
    assert.match(rule, /color: var\(--cp-ink\)/);
    const starRule = starCss.slice(starCss.lastIndexOf(selector)).split('}')[0];
    assert.match(starRule, /background: var\(--star-gold\)/);
    assert.match(starRule, /box-shadow: var\(--star-key\)/);
    assert.match(starRule, /color: #14192b/);
  }
  assert.match(companionCss, /\.cp-theme-grid\s*\{[^}]*grid-template-columns:\s*1fr 1fr/);
  assert.match(companionCss, /#rng-scale\s*\{[^}]*accent-color:\s*var\(--cp-accent\)/);
  assert.match(tokenCss, /:root\[data-momoyu-theme="seaside"\]\s*\{[^}]*--cp-paper:\s*#[0-9a-f]+;[^}]*--cp-accent:/);
  assert.match(tokenCss, /:root\[data-momoyu-theme="starlight"\]\s*\{[^}]*--cp-paper:\s*#[0-9a-f]+;[^}]*--cp-accent:/);
  for (const css of [companionCss, studioCss, petCss]) {
    assert.match(css, /@import ["']\.\/ui\/tokens\.css["']/);
  }
  for (const css of [tokenCss, seaCss, starCss, companionCss, studioCss, petCss]) {
    for (const [, selector, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
      if (/background(?:-color)?:\s*(?:#ffcf45|#f6c445|var\(--(?:sea|star)-gold\))/i.test(body)) {
        assert.doesNotMatch(body, /(?:^|;)\s*color:\s*(?:#fff(?:fff)?|white)\b/i, selector);
      }
      if (!selector.includes('data-momoyu-theme="seaside"') && !selector.includes('data-momoyu-theme="starlight"')) continue;
      for (const part of selector.split(',')) {
        assert.match(part.trim(), /^:root\[data-momoyu-theme="(?:seaside|starlight)"\]/);
        if (css === petCss) assert.doesNotMatch(part, /\s(?:html|body|\.pet-stage|#pet-canvas(?:-3d)?)(?![\w-])/);
      }
    }
  }
});

test('companionMain.ts and travelFrogPlugin.ts have zero hardcoded sunset orange rgba(228,104,53,...)', () => {
  for (const rel of ['src/companionMain.ts', 'src/plugins/travelFrogPlugin.ts']) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.equal(
      /rgba\(\s*228\s*,\s*104\s*,\s*53/i.test(src),
      false,
      `${rel} must not contain hardcoded rgba(228,104,53,...)`,
    );
  }
});
