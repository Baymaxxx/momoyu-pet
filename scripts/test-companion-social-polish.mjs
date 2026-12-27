#!/usr/bin/env node
/**
 * Unit & structural regression tests for companion social polish:
 * 1. Invite postcard with attached invite link (canvas link formatting, share text, preview modal)
 * 2. WeChat-desktop-style multi-line textarea composer (Enter / Shift+Enter / Ctrl+Cmd+Enter / IME / @ mention / reset)
 * 3. Large-window & thick-border group card non-squish & footer non-clipping layout invariants
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

const read = (rel) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    loader: { '.webp': 'empty', '.png': 'empty', '.mp3': 'empty' },
    plugins: [
      {
        name: 'stub-canvas',
        setup(build) {
          build.onLoad({ filter: /squareCatCanvas\.ts$/ }, () => ({
            contents: 'export function mountSquareCatStage() { return { destroy() {} }; }',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

test('inviteLink helpers format postcard link lines cleanly and build complete share text', async () => {
  const mod = await loadTsModule('src/social/inviteLink.ts');

  const shortUrl = 'https://momoyu.dianmm.site/invite/#inv_abc12345';
  const shortLines = mod.formatPostcardInviteLines(shortUrl, 34);
  assert.ok(shortLines.length >= 1 && shortLines.length <= 2);
  assert.ok(shortLines.join('').includes('inv_abc12345'), 'Invite token fragment must be preserved');
  assert.equal(shortLines.join('').startsWith('https://'), false, 'Display lines strip scheme cleanly');

  const legacyLongUrl =
    'https://lingjidan.cn/invite/?b=ragdoll&n=%E5%A5%B6%E7%9B%96#inv_0123456789abcdef0123456789abcdef';
  const wrapped = mod.formatPostcardInviteLines(legacyLongUrl, 34);
  assert.equal(wrapped.length, 2);
  assert.ok(wrapped[0].includes('momoyu.dianmm.site/invite/'), 'Legacy domain must normalize to momoyu.dianmm.site');
  assert.ok(wrapped[1].includes('0123456789abcdef'), 'Long invite token tail must stay visible');

  const shareText = mod.buildInvitePostcardShareText({
    petName: '花卷',
    inviteUrl: legacyLongUrl,
    petId: 'MM7N2A59P3C8',
  });
  assert.ok(shareText.includes('「花卷」'));
  assert.ok(shareText.includes('https://momoyu.dianmm.site/invite/'));
  assert.ok(shareText.includes('inv_0123456789abcdef0123456789abcdef'));
  assert.ok(shareText.includes('MM7N2A59P3C8'));
  assert.doesNotMatch(shareText, /\p{Extended_Pictographic}/u);

  const shareNoPlaceholder = mod.buildInvitePostcardShareText({
    petName: '奶盖',
    inviteUrl: shortUrl,
    petId: '正在生成…',
  });
  assert.equal(shareNoPlaceholder.includes('正在生成'), false);
});

test('postcard canvas and preview modal wire invite link display and copy/save actions', () => {
  const posterSrc = read('src/social/posterGenerator.ts');
  const mainSrc = read('src/companionMain.ts');

  assert.match(posterSrc, /formatPostcardInviteLines\(qrUrl/);
  assert.match(posterSrc, /专属邀请链接/);
  assert.match(posterSrc, /drawRealQrCode\(ctx, w - 306, 864, 200, qrUrl\)/);
  assert.match(posterSrc, /export async function copyPosterImageOnly/);
  assert.match(posterSrc, /export function downloadPosterBlob/);

  for (const id of [
    'cp-postcard-backdrop',
    'cp-postcard-sheet',
    'cp-postcard-link-input',
    'btn-postcard-copy-link',
    'btn-postcard-copy-share',
    'btn-postcard-copy-img',
    'btn-postcard-save-img',
    'btn-postcard-close',
  ]) {
    assert.ok(mainSrc.includes(id), `companionMain.ts must include ${id}`);
  }
  assert.match(mainSrc, /URL\.revokeObjectURL\(generatedInvitePostcard\.objectUrl\)/);
  assert.match(mainSrc, /buildInvitePostcardShareText\(\{ petName, inviteUrl, petId \}\)/);
});

test('chatComposer keyboard, IME, newline, and reset helpers work accurately', async () => {
  const mod = await loadTsModule('src/social/chatComposer.ts');

  // Plain Enter sends
  assert.equal(mod.isPlainEnterSend({ key: 'Enter' }), true);
  // Modifiers do NOT send
  assert.equal(mod.isPlainEnterSend({ key: 'Enter', shiftKey: true }), false);
  assert.equal(mod.isPlainEnterSend({ key: 'Enter', ctrlKey: true }), false);
  assert.equal(mod.isPlainEnterSend({ key: 'Enter', metaKey: true }), false);
  assert.equal(mod.isPlainEnterSend({ key: 'Enter', altKey: true }), false);
  // IME composition does NOT send
  assert.equal(mod.isPlainEnterSend({ key: 'Enter', isComposing: true }), false);
  assert.equal(mod.isPlainEnterSend({ key: 'Enter', keyCode: 229 }), false);
  assert.equal(mod.isPlainEnterSend({ key: 'Enter' }, true), false);

  // Ctrl+Enter / Cmd+Enter triggers explicit newline, never during IME
  assert.equal(mod.isModEnterNewline({ key: 'Enter', ctrlKey: true }), true);
  assert.equal(mod.isModEnterNewline({ key: 'Enter', metaKey: true }), true);
  assert.equal(mod.isModEnterNewline({ key: 'Enter' }), false);
  assert.equal(mod.isModEnterNewline({ key: 'Enter', ctrlKey: true, isComposing: true }), false);

  // insertNewlineAtCaret inserts \n cleanly and respects maxLength
  const field = {
    value: '第一行第二行',
    selectionStart: 3,
    selectionEnd: 3,
    maxLength: 10,
    setSelectionRange(s, e) {
      this.selectionStart = s;
      this.selectionEnd = e;
    },
  };
  assert.equal(mod.insertNewlineAtCaret(field), true);
  assert.equal(field.value, '第一行\n第二行');
  assert.equal(field.selectionStart, 4);
  assert.equal(field.selectionEnd, 4);

  field.value = '0123456789';
  field.selectionStart = 10;
  field.selectionEnd = 10;
  assert.equal(mod.insertNewlineAtCaret(field), false, 'Must respect maxLength');

  // resetComposerAfterSend clears text, resets scrollTop, and restores focus
  let focused = false;
  const resetTarget = {
    value: 'line1\nline2\nline3',
    scrollTop: 48,
    focus() { focused = true; },
  };
  mod.resetComposerAfterSend(resetTarget, true);
  assert.equal(resetTarget.value, '');
  assert.equal(resetTarget.scrollTop, 0);
  assert.equal(focused, true);
});

test('group chat composer handles Shift/Ctrl+Enter newline, IME guard, and @ mention selection without sending', async () => {
  const ui = await loadTsModule('src/social/groupChatUi.ts');
  const members = [
    { petId: 'me', name: '奶盖', breed: 'ragdoll', role: 'owner', online: true },
    { petId: 'peer1', name: '花卷', breed: 'calico', role: 'member', online: true },
    { petId: 'peer2', name: '黑米', breed: 'black', role: 'member', online: false },
  ];
  const group = {
    id: 'g1',
    name: '工位摸鱼小分队',
    memberCount: 3,
    ownerPetId: 'me',
    previewMembers: members,
    latestSeq: 0,
    lastReadSeq: 0,
    unreadCount: 0,
    muted: false,
  };
  let sentPayloads = [];
  const api = {
    listGroups: async () => ({ ok: true, data: { groups: [group] } }),
    getGroupDetail: async () => ({ ok: true, data: { group, members } }),
    listMessages: async () => ({ ok: true, data: { messages: [], hasMore: false } }),
    markRead: async () => ({ ok: true, data: {} }),
    sendTextMessage: async (...args) => {
      sentPayloads.push(args);
      return { ok: true, data: { message: { id: 'm1', seq: 1, kind: 'text', body: args[1], senderPetId: 'me', senderName: '奶盖', senderBreed: 'ragdoll', mine: true } } };
    },
  };

  const listeners = {};
  let sendClicks = 0;
  const field = {
    dataset: {},
    value: '',
    maxLength: 200,
    scrollTop: 24,
    selectionStart: 0,
    selectionEnd: 0,
    isConnected: true,
    disabled: false,
    focus() {},
    setAttribute() {},
    removeAttribute() {},
    setSelectionRange(s, e) { this.selectionStart = s; this.selectionEnd = e; },
    addEventListener(type, fn) { listeners[type] = fn; },
  };
  const sendBtn = {
    disabled: true,
    click() {
      sendClicks += 1;
      void listeners.submit?.({ preventDefault() {} });
    },
  };
  const mentionPop = {
    classList: {
      hidden: true,
      add(c) { if (c === 'hidden') this.hidden = true; },
      remove(c) { if (c === 'hidden') this.hidden = false; },
    },
    innerHTML: '',
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const box = { dataset: {}, scrollHeight: 400, clientHeight: 200, scrollTop: 0 };
  const body = {
    ownerDocument: {},
    querySelectorAll: () => [],
    querySelector(sel) {
      if (sel === '#cp-group-chat-box') return box;
      if (sel === '#cp-group-msg-input') return field;
      if (sel === '#btn-group-send') return sendBtn;
      if (sel === '#cp-mention-popover') return mentionPop;
      if (sel === '#cp-group-composer-form') return { addEventListener: (t, fn) => { listeners[t] = fn; } };
      return null;
    },
    set innerHTML(v) {
      this._html = v;
      box.dataset.groupId = v.match(/data-group-id="([^"]+)"/)?.[1];
    },
    get innerHTML() { return this._html || ''; },
  };

  const ctrl = new ui.GroupChatController({
    api,
    shellEl: { appendChild() {} },
    getMyPetId: () => 'me',
    getMyBreed: () => 'ragdoll',
    getMyName: () => '奶盖',
    getMyLoadout: () => ({}),
    getCustomSkins: () => [],
    getFriends: () => [],
    isGlobalDnd: () => false,
    isQuietCatMode: () => false,
    isActiveGroupRoom: () => true,
    openGroupRoomView: () => ctrl.renderGroupRoom(body),
    goBackToFriendsView: () => {},
    openAddFriendView: () => {},
    sendFriendRequest: async () => true,
    onTypingTap: () => {},
    onEmitDesktopSignal: () => {},
    onStateChanged: () => ctrl.renderGroupRoom(body),
    onChromeChanged: () => {},
    showToast: () => {},
    getStickerController: () => ({ mount() {}, close() {} }),
  });

  await ctrl.openGroupRoom('g1');
  assert.match(body.innerHTML, /class="cp-composer cp-chat-composer"/);
  assert.match(body.innerHTML, /rows="3"/);
  assert.match(body.innerHTML, /Enter 发送 · Shift\+Enter 换行/);

  // 1. Trigger @ mention popover, press Enter -> selects mention, NEVER sends
  field.value = '一起喝咖啡 @';
  field.setSelectionRange(field.value.length, field.value.length);
  listeners.input();
  assert.equal(mentionPop.classList.hidden, false);

  let prevented = false;
  listeners.keydown({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(sendClicks, 0, 'Enter while @ mention popover is open must select mention, not send');
  assert.equal(field.value, '一起喝咖啡 @花卷 ');
  assert.equal(mentionPop.classList.hidden, true);

  // 2. Ctrl+Enter inserts newline without sending
  prevented = false;
  listeners.keydown({ key: 'Enter', ctrlKey: true, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(sendClicks, 0);
  assert.equal(field.value, '一起喝咖啡 @花卷 \n');

  // 3. IME composition Enter does NOT send
  field.dataset.composing = '1';
  listeners.keydown({ key: 'Enter', isComposing: true, preventDefault() { assert.fail('IME Enter must not preventDefault'); } });
  assert.equal(sendClicks, 0);
  delete field.dataset.composing;

  // 4. Plain Enter sends and resets textarea + scrollTop
  field.scrollTop = 36;
  prevented = false;
  listeners.keydown({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(sendClicks, 1);
  assert.equal(field.value, '');
  assert.equal(field.scrollTop, 0);
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(sentPayloads.length, 1);
  assert.deepEqual(sentPayloads[0][2], ['peer1']);
});

test('DM, split DM, and Group Chat all use WeChat-style multi-line textarea composer CSS', () => {
  const mainSrc = read('src/companionMain.ts');
  const groupSrc = read('src/social/groupChatUi.ts');
  const imCss = read('src/imThemes.css');

  assert.match(mainSrc, /<form class="cp-composer cp-chat-composer" id="cp-whisper-form">/);
  assert.match(mainSrc, /<form class="cp-composer cp-chat-composer" id="cp-split-composer">/);
  assert.match(groupSrc, /<form class="cp-composer cp-chat-composer" id="cp-group-composer-form">/);

  assert.match(imCss, /\.cp-room-action-dock \.cp-composer\.cp-chat-composer\s*\{[^}]*flex-direction:\s*column;/);
  assert.match(imCss, /\.cp-room-action-dock textarea\.cp-input\s*\{[^}]*height:\s*64px;[^}]*resize:\s*none;[^}]*overflow-y:\s*auto;/);
  assert.match(imCss, /\.cp-composer-foot\s*\{[^}]*justify-content:\s*space-between;/);
});

test('group list, friend list, buddy list pane, and footer prevent vertical squish and clipping', () => {
  const compCss = read('src/companion.css');
  const groupsCss = read('src/ui/companion/groups.css');
  const seasideCss = read('src/ui/seaside.css');

  assert.match(groupsCss, /\.cp-group-list\s*\{[^}]*flex-shrink:\s*0;/);
  assert.match(groupsCss, /\.cp-group-card\s*\{[^}]*flex-shrink:\s*0;[^}]*min-height:\s*60px;/);
  assert.match(compCss, /\.cp-buddy-list-pane\s*>\s*\*\s*\{\s*flex-shrink:\s*0;/);
  assert.match(compCss, /\.cp-friend-list\s*\{[^}]*flex-shrink:\s*0;/);
  assert.match(compCss, /\.cp-invite-banner-card\s*\{[^}]*flex-shrink:\s*0;/);
  assert.match(compCss, /\.cp-body\.friends-split-mode \.cp-buddy-list-pane\s*\{[^}]*height:\s*100%;[^}]*min-height:\s*0;[^}]*overflow-y:\s*auto;/);
  assert.match(compCss, /\.cp-panel-foot\s*\{[^}]*flex:\s*none;[^}]*flex-shrink:\s*0;/);
  assert.doesNotMatch(seasideCss, /\.cp-friend-list\s*\{\s*gap:\s*10px;/);
  assert.match(seasideCss, /:root\[data-momoyu-theme="seaside"\]\s+\.cp-panel-foot\s*\{[^}]*padding-bottom:\s*10px;/);
});

test('segmented tab slider suppresses cold-start ghost slide and aligns across all 3 tabs', () => {
  const compCss = read('src/companion.css');
  const mainSrc = read('src/companionMain.ts');

  assert.match(compCss, /\.cp-tabs:not\(\[data-ready="1"\]\)::before\s*\{\s*transition:\s*none;/);
  assert.match(compCss, /\.cp-tabs\[data-active="friends"\]::before\s*\{\s*transform:\s*translateX\(0\);/);
  assert.match(compCss, /\.cp-tabs\[data-active="cats"\]::before\s*\{\s*transform:\s*translateX\(100%\);/);
  assert.match(compCss, /\.cp-tabs\[data-active="toolbox"\]::before\s*\{\s*transform:\s*translateX\(200%\);/);
  assert.match(mainSrc, /const v = qp\.get\('view'\) \|\| qp\.get\('tab'\);/);
  assert.match(mainSrc, /tabsNav\.dataset\.ready = '1';/);
});
