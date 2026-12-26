import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function loadTsModule(absPath) {
  const res = await esbuild.build({
    entryPoints: [absPath],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

const friendReqHelperPath = path.join(ROOT, 'src/social/friendRequestsHelper.ts');
const topOverlayPath = path.join(ROOT, 'src/topOverlayLayout.ts');
const petFriendStagePath = path.join(ROOT, 'src/social/petFriendStage.ts');
const companionMainPath = path.join(ROOT, 'src/companionMain.ts');
const groupChatUiPath = path.join(ROOT, 'src/social/groupChatUi.ts');
const mainTsPath = path.join(ROOT, 'src/main.ts');
const petCssPath = path.join(ROOT, 'src/pet.css');

test('Bug 1: friendRequestsHelper cleanly partitions incoming vs outgoing and strips already-accepted friends', async () => {
  const mod = await loadTsModule(friendReqHelperPath);
  const res = mod.partitionFriendRequests(
    [
      { id: 'PET_A', name: '黑米', incoming: true },
      { id: 'PET_B', name: '花卷', incoming: false },
      { id: 'PET_C', name: '奶盖', incoming: true },
      { id: 'PET_A', name: '黑米重复', incoming: true },
      { id: '', name: '无效空ID', incoming: true },
    ],
    new Set(['PET_C']),
  );
  assert.deepEqual(res.incoming.map((r) => r.id), ['PET_A']);
  assert.deepEqual(res.outgoing.map((r) => r.id), ['PET_B']);

  assert.equal(mod.isStaleRequestOrInviteError('Error: request not found'), true);
  assert.equal(mod.isStaleRequestOrInviteError('这条好友申请已不存在。'), true);
  assert.equal(mod.isStaleRequestOrInviteError('invalid invite'), true);
  assert.equal(mod.isStaleRequestOrInviteError('invite already used'), true);
  assert.equal(mod.isStaleRequestOrInviteError('network timeout'), false);
});

test('Bug 1: companionMain clears summary.pendingInvite on dismiss and wires cancel for outgoing requests', () => {
  const src = fs.readFileSync(companionMainPath, 'utf8');
  assert.match(src, /partitionFriendRequests\(/);
  assert.match(src, /data-cancel-req=/);
  assert.match(src, /operation:\s*'cancel'/);
  assert.match(src, /if \(summary\) summary = \{ \.\.\.summary, pendingInvite: null \};/);
  assert.doesNotMatch(src, /data-decline[\s\S]{0,300}catch\s*\{\s*\}/);
});

test('Bug 2: groupChatUi supports member alias display, inline editing, and mention matching', () => {
  const uiSrc = fs.readFileSync(groupChatUiPath, 'utf8');
  const mainSrc = fs.readFileSync(companionMainPath, 'utf8');
  assert.match(uiSrc, /getMemberDisplayName\?:/);
  assert.match(uiSrc, /setMemberAlias\?:/);
  assert.match(uiSrc, /data-edit-group-alias=/);
  assert.match(uiSrc, /data-save-group-alias=/);
  assert.match(uiSrc, /原昵称「/);
  assert.match(mainSrc, /getMemberDisplayName:\s*\(petId:\s*string,\s*fallbackName:\s*string\)/);
  assert.match(mainSrc, /setMemberAlias:\s*\(petId:\s*string,\s*alias:\s*string\)/);
});

test('Bug 3: momoyu-unread-badge & friend-interaction-bubble are registered as interactive top overlays', async () => {
  const mod = await loadTsModule(topOverlayPath);
  const unreadSpec = mod.DESKTOP_TOP_OVERLAY_SPECS.find((s) => s.id === 'momoyu-unread-badge');
  const bubbleSpec = mod.DESKTOP_TOP_OVERLAY_SPECS.find((s) => s.id === 'friend-interaction-bubble');
  assert.ok(unreadSpec, 'momoyu-unread-badge must be in DESKTOP_TOP_OVERLAY_SPECS');
  assert.equal(unreadSpec.interactive, true);
  assert.ok(bubbleSpec, 'friend-interaction-bubble must be in DESKTOP_TOP_OVERLAY_SPECS');
  assert.equal(bubbleSpec.interactive, true);

  const needs = mod.computeDesktopTopOverlayNeeds({
    stageWidth: 260,
    builtInHeadroomPx: 30,
    agentStackHeightPx: 0,
    hasAgentOrSanta: false,
    santaInteractive: false,
    handoverActive: false,
    minAgentStageWidthLog: 260,
    activeTopOverlays: [
      { id: 'momoyu-unread-badge', topPx: 10, heightPx: 30, minStageWidthLog: 220, interactive: true },
    ],
  });
  assert.equal(needs.headroomBannerOpen, true);

  const css = fs.readFileSync(petCssPath, 'utf8');
  assert.match(css, /\.momoyu-unread-badge\s*\{[\s\S]*?top:\s*10px;/);
  const mainSrc = fs.readFileSync(mainTsPath, 'utf8');
  assert.match(mainSrc, /#momoyu-unread-badge/);
  assert.match(mainSrc, /tryHandleOverlayClick\(cx,\s*cy\)/);
});

test('Bug 4: the chat action menu opens with no falsely selected action', () => {
  const src = fs.readFileSync(companionMainPath, 'utf8');
  assert.match(src, /id="cp-moves"[^>]*hidden/);
  for (const kind of ['mischief', 'offer']) {
    const button = src.match(new RegExp('<button[^>]+data-room-act="' + kind + '"[^>]*>'))?.[0];
    assert.ok(button, kind);
    assert.doesNotMatch(button, /\bactive\b|aria-pressed="true"/);
  }
});

test('Bug 5: petFriendStage never forces pinned:true and companion panel resists legacy Windows topmost lock', () => {
  const stageSrc = fs.readFileSync(petFriendStagePath, 'utf8');
  assert.doesNotMatch(stageSrc, /pinned:\s*true/);
  const compSrc = fs.readFileSync(companionMainPath, 'utf8');
  assert.match(compSrc, /set_companion_pinned',\s*\{\s*pinned:\s*false\s*\}/);
  assert.match(compSrc, /function resolveEffectiveCompanionPinned\(/);
  assert.match(compSrc, /addEventListener\('blur'[\s\S]{0,160}scheduleSubwindowAlwaysOnTop/);
  assert.match(compSrc, /applySubwindowAlwaysOnTop\(false\);\s*await invoke\('open_cat_studio_window', \{ tab \}\)/);
});
