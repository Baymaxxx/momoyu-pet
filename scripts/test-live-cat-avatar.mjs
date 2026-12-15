import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();

async function loadTsModule(relPath) {
  const abs = path.join(ROOT, relPath);
  let src = fs.readFileSync(abs, 'utf8');
  // Stub static asset imports for Node test execution
  src = src.replace(/import\s+(\w+)\s+from\s+['"][^'"]+\.(?:webp|png|jpg|svg)['"];?/g, 'const $1 = "stub://asset";');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(transpiled, 'utf8').toString('base64')}`;
  return await import(dataUrl);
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
