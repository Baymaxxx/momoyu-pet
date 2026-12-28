#!/usr/bin/env node
/**
 * 摸摸鱼私密工位小群前端自动化单测
 * 覆盖：
 *  - featureFlags 放行 'group-room' 且不破坏 42 项隐藏开关
 *  - GroupChatApiClient 票据缓存、过期前续期、401 单次自动无感续期重试、测试覆写 URL
 *  - 6 位群暗号智能提取（纯码 / 空格 / 整句邀请话术）与文案零极客禁词校验
 *  - 活猫拼图排序稳定性、1/2/3 几何坐标、暗毛色背光检测、实时穿搭缓存失效 Key
 *  - XSS 转义与 @提及高亮安全性、@输入法匹配、未读红点免打扰隔离、四重防打扰桌面信号门禁
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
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
    loader: { '.webp': 'dataurl', '.png': 'dataurl', '.mp3': 'dataurl' },
    plugins: [
      {
        name: 'stub-tauri-and-assets',
        setup(build) {
          build.onResolve({ filter: /\?url$/ }, (args) => ({
            path: args.path,
            namespace: 'asset-url',
          }));
          build.onLoad({ filter: /.*/, namespace: 'asset-url' }, (args) => ({
            contents: `export default ${JSON.stringify(args.path)};`,
            loader: 'js',
          }));
          build.onResolve({ filter: /^\.\/squareCatCanvas$/ }, (args) => ({
            path: args.path,
            namespace: 'stub-canvas',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub-canvas' }, () => ({
            contents:
              'export function mountSquareCatStage() { return { triggerPurrSmile() {}, refresh() {}, isRunning: () => false, destroy() {} }; }',
            loader: 'js',
          }));
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {}; export const getCurrentWindow = () => ({ setAlwaysOnTop: async () => {} });',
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

test('featureFlags allows group-room route without regressing hidden routes', async () => {
  const ff = await loadTsModule('src/featureFlags.ts');
  assert.equal(ff.resolveSafeCompanionView('group-room'), 'group-room');
  assert.equal(ff.resolveSafeCompanionView('stamps'), 'cats');
  assert.equal(ff.resolveSafeCompanionView('unknown'), 'friends');
});

test('extractGroupInviteCode extracts 6-char codes cleanly and copy text has zero geek words', async () => {
  const api = await loadTsModule('src/social/groupChatApi.ts');

  assert.equal(api.extractGroupInviteCode('M8K4NP'), 'M8K4NP');
  assert.equal(api.extractGroupInviteCode('m8k 4np'), 'M8K4NP');
  assert.equal(
    api.extractGroupInviteCode('来「工位摸鱼小分队」一起摸鱼吧！输入 6 位群暗号：M8K4NP（24 小时内有效）'),
    'M8K4NP',
  );
  // 0, O, 1, I are excluded from alphabet
  assert.equal(api.extractGroupInviteCode('0O1IAB'), null);

  assert.equal(api.formatInviteCodeDisplay('M8K4NP'), 'M8K 4NP');
  const copyText = api.formatGroupInviteCopyText('下午茶碰头处', 'M8K4NP');
  assert.ok(copyText.includes('M8K4NP'));
  assert.ok(copyText.includes('下午茶碰头处'));
  for (const forbidden of ['办公工具', '免费开源', '不占内存', 'Canvas', 'Token', 'HMAC', 'RPC']) {
    assert.equal(copyText.includes(forbidden), false, `Copy text must not contain "${forbidden}"`);
  }
});

test('GroupChatApiClient caches token, auto-refreshes before expiry and retries once on 401', async () => {
  const api = await loadTsModule('src/social/groupChatApi.ts');

  let now = 1_000_000;
  let refreshCount = 0;
  const seenAuthHeaders = [];
  const seenUrls = [];

  const client = new api.GroupChatApiClient({
    nowFn: () => now,
    resolveBase: () => 'http://127.0.0.1:9999/black-cat',
    getMyProfile: () => ({ name: '黑米', breed: 'black', accessories: { face: 'sunglasses' } }),
    refreshAuth: async () => {
      refreshCount += 1;
      return {
        token: `tok_${refreshCount}`,
        expiresAt: now + 300_000,
        petId: 'MMY-HEIMI',
      };
    },
    fetchImpl: async (url, init) => {
      seenUrls.push(String(url));
      const auth = init?.headers?.Authorization || init?.headers?.authorization || '';
      seenAuthHeaders.push(auth);
      // Force 401 on the 2nd request to verify single silent retry
      if (seenAuthHeaders.length === 2) {
        return new Response(JSON.stringify({ ok: false, code: 'token_expired', message: 'expired' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: true, groups: [], cursor: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  // 1st call fetches fresh token
  const r1 = await client.listGroups();
  assert.equal(r1.ok, true);
  assert.equal(refreshCount, 1);
  assert.equal(seenAuthHeaders[0], 'Bearer tok_1');
  assert.equal(seenUrls[0], 'http://127.0.0.1:9999/black-cat/api/groups');

  // 2nd call hits 401 -> auto refreshes to tok_2 and succeeds
  const r2 = await client.listGroups();
  assert.equal(r2.ok, true);
  assert.equal(refreshCount, 2);
  assert.equal(seenAuthHeaders[1], 'Bearer tok_1');
  assert.equal(seenAuthHeaders[2], 'Bearer tok_2');

  // Advance close to expiry (< 60s left) -> proactively refreshes to tok_3
  now += 260_000;
  const r3 = await client.listGroups();
  assert.equal(r3.ok, true);
  assert.equal(refreshCount, 3);
  assert.equal(seenAuthHeaders[3], 'Bearer tok_3');
});

test('groupAvatar picks owner-first deterministic collage members, computes geometry, dark coat & cache keys', async () => {
  const av = await loadTsModule('src/social/groupAvatar.ts');

  const members = [
    { petId: 'p3', name: '奶盖', breed: 'ragdoll', skin: null, accessories: { headset: true }, role: 'member', online: true, joinedAt: 300 },
    { petId: 'p2', name: '花卷', breed: 'calico', skin: null, accessories: { headTop: 'straw-hat' }, role: 'member', online: true, joinedAt: 200 },
    { petId: 'p1', name: '黑米', breed: 'black', skin: null, accessories: { face: 'sunglasses' }, role: 'owner', online: true, joinedAt: 500 },
    { petId: 'p4', name: '大橘', breed: 'orange-tabby', skin: null, accessories: {}, role: 'member', online: false, joinedAt: 400 },
  ];

  const picked = av.pickGroupCollageMembers(members, 'p1');
  assert.deepEqual(picked.map((m) => m.petId), ['p1', 'p2', 'p3']);

  assert.equal(av.getGroupCollageSlots(1).length, 1);
  const slots2 = av.getGroupCollageSlots(2, 42);
  assert.equal(slots2.length, 2);
  assert.ok(
    Math.hypot(slots2[0].cx - slots2[1].cx, slots2[0].cy - slots2[1].cy) >= slots2[0].r + slots2[1].r,
    '2-cat mosaic slots must not overlap',
  );
  const slots3 = av.getGroupCollageSlots(3, 42);
  assert.equal(slots3.length, 3);
  for (let i = 0; i < slots3.length; i++) {
    for (let j = i + 1; j < slots3.length; j++) {
      const dist = Math.hypot(slots3[i].cx - slots3[j].cx, slots3[i].cy - slots3[j].cy);
      assert.ok(dist >= slots3[i].r + slots3[j].r, `3-cat mosaic slots ${i} and ${j} must not overlap`);
    }
  }

  assert.equal(av.isDarkCoatMember({ breed: 'black', skin: null }), true);
  assert.equal(av.isDarkCoatMember({ breed: 'tuxedo', skin: null }), true);
  assert.equal(av.isDarkCoatMember({ breed: 'ragdoll', skin: null }), false);
  assert.equal(av.isDarkCoatMember({ breed: 'custom', skin: { furColor: '#1f2024' } }), true);

  const k1 = av.buildGroupAvatarCacheKey(picked, 'light', 42);
  const mutated = picked.map((m) => (m.petId === 'p1' ? { ...m, accessories: { face: 'sunglasses', headTop: 'crown' } } : m));
  const k2 = av.buildGroupAvatarCacheKey(mutated, 'light', 42);
  const k3 = av.buildGroupAvatarCacheKey(picked, 'dark', 42);
  assert.notEqual(k1, k2, 'Accessory change must invalidate collage cache key');
  assert.notEqual(k1, k3, 'Theme change must invalidate collage cache key');
});

test('groupChatUi XSS escaping, mention highlight, unread mute isolation and 4-gate desktop signal', async () => {
  const ui = await loadTsModule('src/social/groupChatUi.ts');

  // XSS payloads must be 100% escaped
  const members = [
    { petId: 'p1', name: '黑米' },
    { petId: 'p2', name: '花卷' },
    { petId: 'p3', name: '<img src=x onerror=alert(1)>' },
  ];
  const rendered = ui.renderMentionHighlightedText(
    '@花卷 <script>alert("xss")</script> @<img src=x onerror=alert(1)> 你好',
    members,
  );
  assert.ok(rendered.includes('<span class="cp-mention-tag">@花卷</span>'));
  assert.equal(rendered.includes('<script>'), false);
  assert.equal(rendered.includes('<img'), false);
  assert.ok(rendered.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));

  // Mention query parser
  assert.deepEqual(ui.matchMentionQuery('你好 @花', 5), { query: '花', startIdx: 3 });
  assert.deepEqual(ui.matchMentionQuery('@', 1), { query: '', startIdx: 0 });
  assert.equal(ui.matchMentionQuery('email@example.com', 17), null);

  assert.deepEqual(
    ui.extractMentionedPetIdsFromText('@花卷 @黑米 喝咖啡', members, 'p1'),
    ['p2'],
  );

  // Muted group unread MUST NOT count toward Friends tab red badge
  const badge = ui.computeFriendsTabGroupUnread([
    { muted: false, unreadCount: 3 },
    { muted: true, unreadCount: 15 },
    { muted: false, unreadCount: 2 },
  ]);
  assert.equal(badge, 5);

  // Four-gate quiet check for desktop signal bubble
  assert.equal(
    ui.shouldEmitDesktopGroupSignal({ isMine: false, globalDnd: false, quietCatMode: false, groupMuted: false }),
    true,
  );
  assert.equal(
    ui.shouldEmitDesktopGroupSignal({ isMine: true, globalDnd: false, quietCatMode: false, groupMuted: false }),
    false,
  );
  assert.equal(
    ui.shouldEmitDesktopGroupSignal({ isMine: false, globalDnd: true, quietCatMode: false, groupMuted: false }),
    false,
  );
  assert.equal(
    ui.shouldEmitDesktopGroupSignal({ isMine: false, globalDnd: false, quietCatMode: true, groupMuted: false }),
    false,
  );
  assert.equal(
    ui.shouldEmitDesktopGroupSignal({ isMine: false, globalDnd: false, quietCatMode: false, groupMuted: true }),
    false,
  );

  // Preview copy formatting & zero system emoji check
  const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const previewSticker = ui.formatGroupMessagePreview({
    memberCount: 3,
    lastMessage: { kind: 'sticker', senderName: '花卷', stickerId: '21', body: '干饭第一' },
  });
  assert.equal(previewSticker, '花卷：[表情 · 干饭第一]');
  const previewLegacySticker = ui.formatGroupMessagePreview({
    memberCount: 3,
    lastMessage: { kind: 'sticker', senderName: '黑米', stickerId: '08', body: '' },
  });
  assert.equal(previewLegacySticker, '黑米：[表情 · 收到不想干]');
  assert.equal(EMOJI_RE.test(previewSticker), false);

  for (const name of ui.GROUP_NAME_SUGGESTIONS) {
    assert.equal(EMOJI_RE.test(name), false);
  }
  for (const sig of ui.GROUP_SIGNAL_ITEMS) {
    assert.equal(EMOJI_RE.test(sig.label), false);
  }
});
