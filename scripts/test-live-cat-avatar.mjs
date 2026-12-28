import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

const ROOT = process.cwd();

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(ROOT, relPath)],
    platform: 'node',
    bundle: true,
    format: 'esm',
    write: false,
    define: { 'import.meta.glob': 'emptyAssets' },
    banner: { js: 'const emptyAssets = () => ({});' },
    loader: { '.mp3': 'empty', '.webp': 'dataurl', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(res.outputFiles[0].contents).toString('base64')}`);
}

test('catIcons removes ATELIER_CAT_ART and renders official Option B trio Retina img portraits', async () => {
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  const icons = await loadTsModule('src/social/catIcons.ts');
  assert.equal('ATELIER_CAT_ART' in icons, false, 'ATELIER_CAT_ART must be removed');

  const html = icons.renderCatPortraitSvg('black', 44, 'red', { syncMine: true, groupMemberId: 'peer_42' });
  assert.match(html, /data-trio-avatar="1"/);
  assert.match(html, /data-group-member-id="peer_42"/);
  assert.match(html, /data-avatar-renderer="official-trio"/);
  assert.match(html, /data-breed="black"/);
  assert.match(html, /data-sync-mine="1"/);
  assert.match(html, /<img class="cp-cat-portrait-img"/);
  assert.doesNotMatch(html, /<canvas\b/);
  assert.match(html, /cp-cat-portrait is-dark-coat/);
  assert.match(html, /cp-cat-bell-dot/);
});

test('src/social/ has zero catEngine imports and zero legacy static cat avatar files remain', () => {
  const socialDir = path.join(ROOT, 'src/social');
  const catEngineOffenders = [];
  for (const ent of fs.readdirSync(socialDir, { withFileTypes: true })) {
    if (!ent.isFile() || !/\.(?:ts|tsx|js|mjs)$/.test(ent.name)) continue;
    const text = fs.readFileSync(path.join(socialDir, ent.name), 'utf8');
    if (/(?:from\s+['"][^'"]*catEngine['"]|import\s*\(\s*['"][^'"]*catEngine['"]\s*\))/.test(text)) {
      catEngineOffenders.push(`src/social/${ent.name}`);
    }
  }
  assert.deepEqual(catEngineOffenders, [], `Found forbidden catEngine imports in src/social/: ${catEngineOffenders.join(', ')}`);

  const deletedLegacyWebps = [
    'src/assets/atelier/cats/black.webp',
    'src/assets/atelier/cats/calico.webp',
    'src/assets/atelier/cats/golden-chinchilla.webp',
    'src/assets/atelier/cats/orange-tabby.webp',
    'src/assets/atelier/cats/ragdoll.webp',
    'src/assets/atelier/cats/sakura-mochi.webp',
    'src/assets/atelier/cats/siamese.webp',
    'src/assets/atelier/cats/tuxedo.webp',
    'src/assets/atelier/stamps/breed_golden_chinchilla.webp',
    'src/assets/atelier/stamps/breed_sakura_mochi.webp',
    'src/landing-v2/thumb/black.webp',
    'src/landing-v2/thumb/calico.webp',
    'src/landing-v2/thumb/ragdoll.webp',
    'wechat-game/assets/black.webp',
    'wechat-game/assets/calico.webp',
    'wechat-game/assets/ragdoll.webp',
  ];
  for (const rel of deletedLegacyWebps) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), false, `Legacy cat avatar must stay deleted: ${rel}`);
  }

  for (const trio of ['black', 'calico', 'ragdoll']) {
    const trioFile = path.join(ROOT, 'src/assets/trio-avatars', `${trio}.webp`);
    assert.equal(fs.existsSync(trioFile), true, `Official trio avatar missing: ${trioFile}`);
  }
});

test('no ATELIER_CAT_ART references or Tangyuan legacy sample remain', () => {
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

  const sampleText = fs.readFileSync(path.join(ROOT, 'scripts/ui-craft-sample.ts'), 'utf8');
  assert.doesNotMatch(sampleText, /汤圆|orange-tabby/);
});

test('landing-v2 uses official trio avatar pipeline and official trio names (奶盖/花卷/黑米)', () => {
  const landingMain = fs.readFileSync(path.join(ROOT, 'src/landing-v2/main.ts'), 'utf8');
  assert.doesNotMatch(landingMain, /thumb\/(?:ragdoll|calico|black)\.webp/);
  assert.match(landingMain, /liveCatAvatar/);
  assert.match(landingMain, /奶盖（布偶）/);
  assert.match(landingMain, /花卷（三花）/);
  assert.match(landingMain, /黑米（小黑）/);
});

test('renderLiveCatPortraitDataUrl maps all breeds onto the official trio Option B portraits', async () => {
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  const mod = await loadTsModule('src/social/liveCatAvatar.ts');
  const blackUrl = mod.renderLiveCatPortraitDataUrl('black');
  const calicoUrl = mod.renderLiveCatPortraitDataUrl('calico');
  const ragdollUrl = mod.renderLiveCatPortraitDataUrl('ragdoll');
  assert.ok(blackUrl.startsWith('data:image/webp;base64,'));
  assert.ok(calicoUrl.startsWith('data:image/webp;base64,'));
  assert.ok(ragdollUrl.startsWith('data:image/webp;base64,'));
  assert.notEqual(blackUrl, calicoUrl);
  assert.notEqual(calicoUrl, ragdollUrl);
  assert.equal(mod.renderLiveCatPortraitDataUrl('orange-tabby'), calicoUrl);
  assert.equal(mod.renderLiveCatPortraitDataUrl('tuxedo'), blackUrl);
  assert.equal(mod.renderLiveCatPortraitDataUrl('siamese'), ragdollUrl);
});
