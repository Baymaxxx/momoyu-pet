import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '..');
const tsSource = fs.readFileSync(path.join(root, 'src/cat-adopt/attribution.ts'), 'utf8');
const transpiled = ts.transpileModule(tsSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const mod = { exports: {} };
vm.runInNewContext(transpiled, { module: mod, exports: mod.exports, URLSearchParams });
const {
  DEFAULT_ADOPT_SRC,
  MAX_ADOPT_SRC_LEN,
  sanitizeAdoptSrc,
  resolveInitialBreedId,
  getSrcWelcomeCopy,
  buildAdoptHandoverUrl,
  buildDesktopAdoptHref,
} = mod.exports;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('sanitizeAdoptSrc falls back to cat_test when empty or invalid', () => {
  assert.equal(sanitizeAdoptSrc(null), DEFAULT_ADOPT_SRC);
  assert.equal(sanitizeAdoptSrc(undefined), DEFAULT_ADOPT_SRC);
  assert.equal(sanitizeAdoptSrc('   '), DEFAULT_ADOPT_SRC);
  assert.equal(sanitizeAdoptSrc('!!!@@@###'), DEFAULT_ADOPT_SRC);
});

test('sanitizeAdoptSrc preserves valid campaign srcs and strips unsafe chars', () => {
  assert.equal(sanitizeAdoptSrc('xhs_felt_ep1'), 'xhs_felt_ep1');
  assert.equal(sanitizeAdoptSrc('  vc_felt_ep1  '), 'vc_felt_ep1');
  assert.equal(sanitizeAdoptSrc('wx_sticker_v2<script>'), 'wx_sticker_v2script');
  assert.equal(sanitizeAdoptSrc('a.b-c_123'), 'a.b-c_123');
});

test('sanitizeAdoptSrc enforces max length <= 48', () => {
  const longSrc = 'xhs_felt_' + 'a'.repeat(80);
  const res = sanitizeAdoptSrc(longSrc);
  assert.equal(res.length, MAX_ADOPT_SRC_LEN);
  assert.equal(res.startsWith('xhs_felt_'), true);
});

test('resolveInitialBreedId defaults to black for featured srcs when no ?cat=', () => {
  for (const src of ['xhs_felt_ep1', 'vc_felt_ep1', 'dy_felt_ep1', 'wx_sticker_v2', 'wx_redpacket_felt']) {
    assert.equal(resolveInitialBreedId(null, src), 'black');
    assert.equal(resolveInitialBreedId('', src), 'black');
    assert.equal(resolveInitialBreedId('invalid', src), 'black');
  }
});

test('resolveInitialBreedId respects explicit ?cat= override even on featured srcs', () => {
  assert.equal(resolveInitialBreedId('ragdoll', 'xhs_felt_ep1'), 'ragdoll');
  assert.equal(resolveInitialBreedId('calico', 'vc_felt_ep1'), 'calico');
  assert.equal(resolveInitialBreedId('black', 'cat_test'), 'black');
  assert.equal(resolveInitialBreedId(null, 'cat_test'), 'ragdoll');
});

test('getSrcWelcomeCopy distinguishes video vs sticker/redpacket, <=17 chars, and tracks breed', () => {
  for (const src of ['xhs_felt_ep1', 'vc_felt_ep1', 'dy_felt_ep1']) {
    const copy = getSrcWelcomeCopy(src, 'black');
    assert.equal(copy, '刷到同款拽猫？3 秒办证请黑米回桌角');
    assert.equal(copy.replace(/\s+/g, '').length <= 17, true);
    assert.equal(getSrcWelcomeCopy(src, 'calico'), '刷到同款拽猫？3 秒办证请花卷回桌角');
    assert.equal(getSrcWelcomeCopy(src, 'ragdoll'), '刷到同款拽猫？3 秒办证请奶盖回桌角');
  }
  for (const src of ['wx_sticker_v2', 'wx_redpacket_felt']) {
    const copy = getSrcWelcomeCopy(src, 'black');
    assert.equal(copy, '领完同款拽猫？3 秒办证请黑米回桌角');
    assert.equal(copy.replace(/\s+/g, '').length <= 17, true);
    assert.equal(/工具|番茄|效率|待办|toolbox|pomodoro/i.test(copy), false);
  }
  assert.equal(getSrcWelcomeCopy('cat_test', 'black'), null);
  assert.equal(getSrcWelcomeCopy('other_channel', 'ragdoll'), null);
});

test('buildAdoptHandoverUrl and buildDesktopAdoptHref preserve inbound src', () => {
  const url = buildAdoptHandoverUrl({ breedId: 'black', catName: '冰美式', src: 'xhs_felt_ep1' });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://momoyu.dianmm.site');
  assert.equal(parsed.searchParams.get('cat'), 'black');
  assert.equal(parsed.searchParams.get('name'), '冰美式');
  assert.equal(parsed.searchParams.get('src'), 'xhs_felt_ep1');

  const href = buildDesktopAdoptHref({ breedId: 'black', catName: '冰美式', src: 'wx_redpacket_felt' });
  assert.equal(href, '../?cat=black&name=%E5%86%B0%E7%BE%8E%E5%BC%8F&src=wx_redpacket_felt');

  const fallbackHref = buildDesktopAdoptHref({ breedId: 'ragdoll', catName: '小鱼干', src: '' });
  assert.equal(fallbackHref.endsWith('&src=cat_test'), true);
});

console.log(`ALL ${passed} TESTS PASSED`);
