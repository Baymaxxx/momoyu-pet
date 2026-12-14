#!/usr/bin/env node
/**
 * Unit tests for Momoyu "海边工位" (seaside) official website theme:
 * - src/appleTheme.ts registration, ordering (1 featured + 9 legacy 3x3), light/dark flags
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

test('seaside theme is registered as featured first item followed by 9 legacy themes in exact order', async () => {
  installDomMock();
  const mod = await loadAppleTheme();

  assert.equal(mod.MOMOYU_THEME_OPTIONS.length, 10, 'must have 1 featured + 9 legacy = 10 themes');
  const first = mod.MOMOYU_THEME_OPTIONS[0];
  assert.equal(first.id, 'seaside');
  assert.equal(first.label, '海边工位');
  assert.equal(first.subtitle, '官网同款 · 晴空键帽');
  assert.equal(first.featured, true);
  assert.equal(first.isDark, false);
  assert.equal(first.accent, '#ffcf45');

  const legacyIds = mod.MOMOYU_THEME_OPTIONS.slice(1).map((o) => o.id);
  assert.deepEqual(legacyIds, [
    'auto',
    'light',
    'osmanthus',
    'matcha',
    'sakura',
    'mist',
    'dark',
    'midnight',
    'forest',
  ]);
});

test('resolveAppleTheme & applyAppleTheme handle seaside as light theme without dark flags', async () => {
  const { dataset, style } = installDomMock();
  const mod = await loadAppleTheme();

  assert.equal(mod.resolveAppleTheme('seaside'), 'seaside');
  const applied = mod.applyAppleTheme('seaside');
  assert.equal(applied, 'seaside');
  assert.equal(dataset.momoyuThemePref, 'seaside');
  assert.equal(dataset.momoyuTheme, 'seaside');
  assert.equal(dataset.momoyuDark, '0');
  assert.equal(style.colorScheme, 'light');

  // Verify persistence round-trip
  mod.saveAndBroadcastAppleTheme('seaside');
  assert.equal(mod.loadAppleThemePreference(), 'seaside');
});

test('CSS seaside blocks are strictly scoped and never pair arcade gold #ffcf45 with white text', () => {
  const companionCss = fs.readFileSync(path.join(repoRoot, 'src/companion.css'), 'utf8');
  const studioCss = fs.readFileSync(path.join(repoRoot, 'src/catStudio.css'), 'utf8');
  const petCss = fs.readFileSync(path.join(repoRoot, 'src/pet.css'), 'utf8');

  // 1. Fixed 3-column theme grid + featured banner span
  assert.match(companionCss, /\.cp-theme-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(companionCss, /\.cp-theme-pill\.is-featured\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/);

  // 2. Custom scale slider rules under seaside
  assert.match(companionCss, /:root\[data-momoyu-theme="seaside"\]\s+#rng-scale::-webkit-slider-runnable-track/);
  assert.match(companionCss, /:root\[data-momoyu-theme="seaside"\]\s+#rng-scale::-webkit-slider-thumb/);

  // 3. Check every CSS rule block inside the seaside sections of all 3 stylesheets
  for (const [name, css] of [
    ['companion.css', companionCss],
    ['catStudio.css', studioCss],
    ['pet.css', petCss],
  ]) {
    const marker = 'Momoyu Official Website Theme: "海边工位" (seaside)';
    const idx = css.indexOf(marker);
    assert.ok(idx > 0, `${name} must contain seaside section marker`);
    const commentEnd = css.indexOf('*/', idx);
    assert.ok(commentEnd > idx, `${name} seaside section comment must close`);
    const section = css.slice(commentEnd + 2);

    // Strip comments and @keyframes / @media wrappers to inspect rule blocks
    const cleaned = section.replace(/\/\*[\s\S]*?\*\//g, '');
    const ruleRegex = /([^{}@]+)\{([^{}]+)\}/g;
    let m;
    while ((m = ruleRegex.exec(cleaned)) !== null) {
      const selector = m[1].trim();
      const body = m[2];
      // Skip keyframe steps like "from" / "to" / "0%" / "100%"
      if (/^(from|to|\d+%)$/.test(selector)) continue;

      const selectors = selector
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      for (const s of selectors) {
        assert.ok(
          s.startsWith(':root[data-momoyu-theme="seaside"]'),
          `${name}: seaside rule must be scoped to :root[data-momoyu-theme="seaside"], got "${s}"`,
        );
      }

      // Guard against white text on arcade gold #ffcf45 / var(--sea-gold)
      const hasGoldBg = /background(?:-color)?:\s*(?:#ffcf45|var\(--sea-gold\))/i.test(body);
      if (hasGoldBg) {
        assert.equal(
          /(?:^|;)\s*color:\s*(?:#fff(?:fff)?|white)\b/i.test(body),
          false,
          `${name}: gold background rule "${selector}" must never use white text`,
        );
      }
    }
  }

  // 4. Desktop pet transparent body red line in pet.css
  const petSeaside = petCss.slice(petCss.indexOf('Momoyu Official Website Theme'));
  for (const forbidden of ['html', 'body', '.pet-stage', '#pet-canvas', '#pet-canvas-3d']) {
    const re = new RegExp(`:root\\[data-momoyu-theme="seaside"\\]\\s+${forbidden.replace('.', '\\.')}(?![\\w-])`);
    assert.equal(re.test(petSeaside), false, `pet.css must NEVER style ${forbidden} in seaside theme`);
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
