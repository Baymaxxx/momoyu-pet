// Run after vite build --config vite.landing.config.ts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { parseAst } from 'rollup/parseAst';
import { downloadBase, rewriteLatest, sources } from './download-sources.mjs';

const base = downloadBase();
const version = JSON.parse(fs.readFileSync('package.json','utf8')).version;
const installers = ['macos.dmg','windows_x64.zip','x64-setup.exe'].map(s => 'Momoyu_' + version + '_' + s);
assert.throws(() => downloadBase('unknown'));
for (const name of Object.keys(sources)) {
  const file = 'Momoyu_1.0.0_macos.dmg';
  const old = sources.shanghai + file;
  const latest = { html_url: 'https://www.dianmm.site/momoyu/', assets: [{browser_download_url:old, digest:'unchanged'},
    { browser_download_url:'https://example.org/releases/other.zip'}] };
  const rewritten = rewriteLatest(latest, downloadBase(name));
  assert.equal(rewritten.html_url, 'https://lingjidan.cn/');
  const [a,b] = rewritten.assets;
  assert.equal(a.browser_download_url, sources[name] + file);
  assert.equal(a.digest, 'unchanged');
  assert.equal(b.browser_download_url, 'https://example.org/releases/other.zip');
  assert.deepEqual(a.mirror_urls, name === 'shanghai' ? [] : [old]);
}
assert.throws(() => rewriteLatest({assets:[{browser_download_url:base+'../../escape.zip'}]}));

const dir = path.resolve(process.argv[2] || 'dist-landing');
const STRICT_25K_PAGES = new Set([
  '',
  'cat-cursor',
  'vs-bongocat',
  'security',
  'ai-coding-cat',
  'en',
  'mac-desktop-cat',
  'office-typing-cat',
  'dual-cat-visit',
  'desktop-pet-guide',
  'breed-cats',
]);
for (const page of ['','cat','join','join-admin','mac-desktop-cat','office-typing-cat','dual-cat-visit','desktop-pet-guide','breed-cats',
  'cat-age-sign','cat-purr-sound','cat-cursor','vs-bongocat','security','ai-coding-cat','en',
  'tools','tools/pdf','tools/card','tools/receipt','tools/salary','tools/room',
  'tools/copybook','tools/resume','invite','privacy']) {
  const root = path.join(dir,page);
  const html = fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.ok(!html.includes('%MOMOYU_DOWNLOAD_BASE%'));
  assert.ok(!html.includes('%MOMOYU_ICP_NUMBER%'));
  const headHtml = html.split(/<\/head>/i)[0] || '';
  assert.ok(!/<(?:rect|circle|path|svg)\b|<\/svg>"/i.test(headHtml), page + ' broken head markup');
  for (const [,href] of html.matchAll(/href="([^"]*Momoyu_[^"]*)"/g)) {
    assert.ok(installers.some(file => href === base + file), href);
  }
  if (['','invite'].includes(page)) {
    for (const file of installers.slice(0, page ? 2 : 3)) assert.ok(html.includes(base + file), file);
  }
  const scripts = new Set();
  let gzip = 0;
  function visit(file) {
    if (scripts.has(file)) return;
    scripts.add(file);
    assert.doesNotMatch(path.basename(file), /^(progression|catEngine|liveCat|guestCatStage|qrMatrix)-/);
    const code = fs.readFileSync(file,'utf8');
    assert.doesNotMatch(code,/data:audio\/[^;]+;base64/);
    gzip += gzipSync(code).length;
    for (const node of parseAst(code).body) {
      if (node.source && ['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration'].includes(node.type)) {
        visit(path.resolve(path.dirname(file),node.source.value));
      }
    }
  }
  for (const match of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+\.js)"/g)) {
    visit(path.resolve(root,match[1]));
  }
  const maxGzip = STRICT_25K_PAGES.has(page) ? 25000 : 55000;
  assert.ok(scripts.size > 0 && gzip <= maxGzip, page + ' initial JS ' + gzip + ' > ' + maxGzip);
  if (page === 'tools') {
    const code = [...scripts].map(f=>fs.readFileSync(f,'utf8')).join('\n');
    assert.ok(code.includes(base) && installers.slice(0,2).every(file => code.includes(file)));
  }
  console.log('PASS',page || '/',scripts.size,gzip);
}
assert.equal(fs.existsSync(path.join(dir, 'preview/astra/index.html')), false, 'preview/astra must not be in dist-landing');
assert.equal(fs.existsSync(path.join(dir, 'preview/neon/index.html')), false, 'preview/neon must not be in dist-landing');
