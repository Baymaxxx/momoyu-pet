import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const ROOT = process.cwd();

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(ROOT, relPath)],
    platform: 'node', bundle: true, format: 'esm', write: false,
    define: { 'import.meta.glob': 'emptyAssets' }, banner: { js: 'const emptyAssets = () => ({});' },
    loader: { '.mp3': 'empty', '.webp': 'empty', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(res.outputFiles[0].contents).toString('base64')}`);
}

test('catIcons removes ATELIER_CAT_ART and renders Track 0 live cat avatar slots', async () => {
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  const icons = await loadTsModule('src/social/catIcons.ts');
  assert.equal('ATELIER_CAT_ART' in icons, false, 'ATELIER_CAT_ART must be removed');

  const html = icons.renderCatPortraitSvg('black', 44, 'red', { syncMine: true });
  assert.match(html, /data-live-cat-avatar="1"/);
  assert.match(html, /data-breed="black"/);
  assert.match(html, /data-sync-mine="1"/);
  assert.match(html, /<canvas class="cp-live-cat-canvas"/);
  assert.doesNotMatch(html, /<img\b/);
  assert.match(html, /cp-cat-portrait is-dark-coat/);
  assert.match(html, /cp-cat-bell-dot/);
});

test('no ATELIER_CAT_ART references remain in src/ or momoyu-web/', () => {
  const dirs = [path.join(ROOT, 'src'), path.join(ROOT, 'momoyu-web')];
  const offenders = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (/\.(?:ts|tsx|js|mjs|html|css)$/.test(ent.name)) {
        const text = fs.readFileSync(full, 'utf8');
        if (text.includes('ATELIER_CAT_ART')) {
          offenders.push(path.relative(ROOT, full));
        }
      }
    }
  }
  dirs.forEach(walk);
  assert.deepEqual(offenders, [], `Found remaining ATELIER_CAT_ART references: ${offenders.join(', ')}`);
});

test('landing-v2 uses Track 0 live avatars and official trio names (奶盖/花卷/黑米)', () => {
  const landingMain = fs.readFileSync(path.join(ROOT, 'src/landing-v2/main.ts'), 'utf8');
  assert.doesNotMatch(landingMain, /thumb\/(?:ragdoll|calico|black)\.webp/);
  assert.match(landingMain, /liveCatAvatar/);
  assert.match(landingMain, /奶盖（布偶）/);
  assert.match(landingMain, /花卷（三花）/);
  assert.match(landingMain, /黑米（小黑）/);
});

test('stopped embedded avatars repaint once per changed backing size at WK page zoom, then remain idle', async () => {
  const oldWindow = globalThis.window;
  const listeners = new Set();
  globalThis.window = {
    location: { search: '' }, innerWidth: 344, innerHeight: 576, devicePixelRatio: 1,
    addEventListener: (event, fn) => { if (event === 'resize') listeners.add(fn); },
    removeEventListener: (event, fn) => { if (event === 'resize') listeners.delete(fn); },
    requestAnimationFrame: () => assert.fail('stopped portrait scheduled an animation'),
  };
  try {
    const { KuroCatEngine } = await loadTsModule('src/catEngine.ts');
    for (const size of [26, 34]) {
      let pixels = 0, w = 0, h = 0, draws = 0;
      const canvas = {
        get width() { return w; }, set width(value) { w = value; pixels = 0; },
        get height() { return h; }, set height(value) { h = value; pixels = 0; },
        getBoundingClientRect: () => ({ width: size, height: size }),
        getContext: () => ({}),
      };
      const engine = new KuroCatEngine(canvas, { embedded: true, observeResize: false });
      engine.renderOnce = () => { draws++; pixels = w * h; };
      engine.renderOnce();
      assert.equal(listeners.size, 1);
      for (const dpr of [1, 1.25, 1.25, 1.5, 1, 1]) {
        window.devicePixelRatio = dpr;
        for (const resize of listeners) resize();
        assert.equal(pixels, Math.round(size * dpr) ** 2);
      }
      assert.equal(draws, 4);
      engine.destroy();
      assert.equal(listeners.size, 0);
    }
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});
