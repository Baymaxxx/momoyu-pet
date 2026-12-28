#!/usr/bin/env node
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

// Exercise the real controller without a browser, network or a social account.
const bundle = await build({
  stdin: {
    contents: "export * from './src/social/groupChatUi'; export { chatDisplayName } from './src/imSkinMeta';",
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', platform: 'node',
  loader: { '.webp': 'empty', '.png': 'empty', '.mp3': 'empty' },
  plugins: [{
    name: 'skip-canvas-renderer',
    setup(builder) {
      builder.onLoad({ filter: /squareCatCanvas\.ts$/ }, () => ({
        contents: 'export function mountSquareCatStage() { throw Error("Unexpected canvas mount"); }',
      }));
    },
  }],
});
const source = bundle.outputFiles[0].text + '\n//# sourceURL=group-chat-test.js';
const { GroupChatController, chatDisplayName, extractMentionedPetIdsFromText, renderMentionHighlightedText } =
  await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

const members = [
  { petId: 'me', name: '花', breed: 'black', role: 'owner' },
  { petId: 'other', name: '花卷', breed: 'ragdoll', role: 'member' },
];
const message = {
  id: 'm1', kind: 'text', senderPetId: 'other', senderBreed: 'ragdoll', senderName: '花卷',
  body: '@花卷 午休见', mentions: ['other'], seq: 1,
};
const groups = ['午休小组', '下班小组'].map((name, index) => ({
  id: String(index), name, memberCount: 2, ownerPetId: 'me', previewMembers: members,
  lastMessage: index ? null : message, latestSeq: index ? 0 : 1,
}));
const maskedName = chatDisplayName('other', '花卷', 'dm', true);
const ok = data => ({ ok: true, data });

function room() {
  const appearance = { style: 'regular', maskNames: false };
  const api = {
    listGroups: async () => ok({ groups }),
    getGroupDetail: async id => ok({ group: groups[Number(id)], members }),
    listMessages: async id => ok({ messages: id === '0' ? [message] : [], hasMore: false }),
    markRead: async () => ok({}),
  };
  const listeners = {};
  const field = {
    dataset: {}, value: '', maxLength: 200, isConnected: true,
    focus() { body.ownerDocument.activeElement = this; },
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
    addEventListener(type, listener) { listeners[type] = listener; },
  };
  const box = { dataset: {}, scrollHeight: 600, clientHeight: 200, scrollTop: 0 };
  const body = {
    ownerDocument: {}, querySelectorAll: () => [],
    querySelector(key) {
      if (key === '#cp-group-chat-box') return box;
      return ['#cp-group-msg-input', '#cp-group-composer-form'].includes(key) ? field : null;
    },
    set innerHTML(html) {
      this.markup = html;
      box.dataset.groupId = html.match(/data-group-id="([^"]+)"/)?.[1];
      field.setSelectionRange(0, 0);
      this.ownerDocument.activeElement = null;
    },
    get innerHTML() { return this.markup; },
  };
  const render = () => controller.renderGroupRoom(body);
  const controller = new GroupChatController({
    api, getMyPetId: () => 'me', getFriends: () => [], getChatAppearance: () => appearance,
    isActiveGroupRoom: () => true, openGroupRoomView: render, onStateChanged: render,
    onTypingTap() {}, onChromeChanged() {}, goBackToFriendsView() {},
    getStickerController: () => ({ mount() {}, close() {} }),
    showToast: text => assert.fail(text),
  });
  return {
    api, controller, appearance, render, field, box, listeners, html: () => body.innerHTML,
    type(text) { field.value = text; listeners.input(); },
    send() { return listeners.submit({ preventDefault() {} }); },
  };
}

test('群聊外观默认保留真人资料，代号仅在办公外观下按需开启', async () => {
  const { controller, appearance, render, html } = room();
  await controller.refreshGroups();
  await controller.openGroupRoom('0');
  for (const style of ['regular', 'blue', 'green']) {
    appearance.style = style;
    appearance.maskNames = style === 'regular';
    render();
    assert.match(html(), /午休小组/);
    assert.match(html(), /花卷/);
    assert.match(html(), /data-breed="ragdoll"/);
    assert.match(html(), /data-group-member-id="other"/);
    assert.equal(html().match(/class="cp-chat-tool"/g)?.length, 5);
    assert.equal(html().match(/data-group-signal=/g)?.length, 3);
    if (style === 'regular') continue;
    appearance.maskNames = true;
    render();
    for (const markup of [html(), controller.renderFriendsGroupsSectionHtml(), controller.renderSettingsSheetHtml()]) {
      assert.doesNotMatch(markup, /午休小组|花卷/);
      assert.ok(markup.includes(maskedName));
      assert.ok(markup.includes(chatDisplayName('0', groups[0].name, 'group', true)));
    }
    assert.ok(html().includes('@' + maskedName));
  }
});

test('提及只匹配完整昵称，安全转义，发送时不会把代号带给其他人', async () => {
  assert.deepEqual(extractMentionedPetIdsFromText('@花卷！', members, ''), ['other']);
  assert.doesNotMatch(renderMentionHighlightedText('@花卷！', members, () => '<b>'), /花卷|<b>/);
  const { api, appearance, controller, type, send, render, html } = room();
  await controller.openGroupRoom('0');
  type('@花卷 明天见');
  Object.assign(appearance, { style: 'blue', maskNames: true });
  render();
  assert.ok(html().includes('@' + maskedName + ' 明天见'));
  assert.doesNotMatch(html(), /花卷/);
  type('@' + maskedName + ' 明天见');
  let payload;
  api.sendTextMessage = async (...args) => { payload = args; return ok({ message }); };
  await send();
  assert.deepEqual(payload, ['0', '@花卷 明天见', ['other']]);
});

test('切群期间内容和草稿按群隔离，解散后不再恢复草稿', async () => {
  const { controller, type, html } = room();
  await controller.refreshGroups();
  await controller.openGroupRoom('0');
  type('第一份草稿');
  const opening = controller.openGroupRoom('1');
  assert.equal(controller.getActiveDetail(), null);
  assert.doesNotMatch(html(), /午休小组|午休见|第一份草稿/);
  await opening;
  type('第二份草稿');
  await controller.openGroupRoom('0');
  assert.match(html(), /第一份草稿/);
  assert.doesNotMatch(html(), /第二份草稿/);
  await controller.handleRealtimeEvents([{ type: 'group_dissolved', groupId: '1' }]);
  await controller.openGroupRoom('1');
  assert.doesNotMatch(html(), /第一份草稿|第二份草稿/);
});

test('旧群的发送回执不会出现在新群', async () => {
  const { controller, api, html, type, send } = room();
  await controller.openGroupRoom('0');
  let complete;
  api.sendTextMessage = () => new Promise(resolve => { complete = resolve; });
  type('延迟消息');
  const pending = send();
  await controller.openGroupRoom('1');
  complete(ok({ message: { ...message, id: 'late', body: '延迟消息' } }));
  await pending;
  assert.doesNotMatch(html(), /延迟消息|午休见/);
});

test('群成员能设置免打扰，只有群主可以改名或移出成员', async () => {
  const { controller, api } = room();
  await controller.openGroupRoom('0');
  const owner = controller.renderSettingsSheetHtml();
  assert.match(owner, /id="btn-group-rename-edit"/);
  assert.match(owner, /data-kick-member="other"/);
  assert.doesNotMatch(owner, /data-kick-member="me"/);
  api.getGroupDetail = async () => ok({ group: { ...groups[1], ownerPetId: 'other' }, members });
  await controller.openGroupRoom('1');
  const member = controller.renderSettingsSheetHtml();
  assert.doesNotMatch(member, /btn-group-rename-edit|data-kick-member/);
  assert.match(member, /id="btn-group-mute-toggle"/);
  assert.match(member, /id="btn-open-leave-confirm"/);
});

test('输入法组词期间延迟刷新，刷新后保留光标和历史位置', async () => {
  const { controller, render, type, html, field, box, listeners } = room();
  await controller.openGroupRoom('0');
  field.focus();
  listeners.compositionstart();
  type('猫咪');
  field.setSelectionRange(1, 1);
  box.scrollTop = 103;
  render();
  assert.doesNotMatch(html(), />猫咪<\/textarea>/);
  listeners.compositionend();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(html(), />猫咪<\/textarea>/);
  assert.equal(field.selectionStart, 1);
  assert.equal(box.scrollTop, 103);
});
