import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({ entryPoints: ['src/social/inviteLink.ts'], bundle: true, write: false, format: 'esm' });
const { canonicalInvite, posterInvite } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const page = 'https://lingjidan.cn/invite/';
const fragment = '#' + 'a'.repeat(64);

test('新旧邀请保留昵称、品种与完整片段，自托管地址保持原样', () => {
  const suffix = '?b=calico&n=' + encodeURIComponent('三花猫') + fragment;
  for (const origin of [page, 'https://momoyu.dianmm.site/invite/', 'https://www.lingjidan.cn/invite/', 'https://www.dianmm.site/black-cat/invite/']) {
    assert.equal(canonicalInvite(origin + suffix), page + suffix);
    assert.equal(posterInvite(origin + suffix), page + suffix);
  }
  const custom = 'https://custom.example/invite/' + suffix;
  assert.equal(canonicalInvite(custom), custom);
});

test('海报二维码超长时保留完整邀请码', () => {
  const link = page + '?b=momoyu-custom-cat-2d&n=' + encodeURIComponent('猫'.repeat(12)) + fragment;
  assert.ok(link.length > 213);
  assert.equal(posterInvite(link), page + '?b=momoyu-custom-cat-2d' + fragment);
});
