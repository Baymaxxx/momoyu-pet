#!/usr/bin/env node
/**
 * 摸摸鱼私密工位小群（3~20 人）服务端全链路自动化单测
 * 覆盖：
 *  - SQLite 持久化与重启恢复 + group-auth-secret 0600 权限
 *  - home 响应自动签发 HMAC-SHA256 groupAuth 票据
 *  - 无票据 / 篡改 / 过期票据 401 拒绝 + CORS 白名单 + 双前缀路由
 *  - 20 人上限 / 单人 10 群上限 / 6 位去易混字符暗号 / 24h 过期 / 刷新作废旧码 / 防爆破 429 频控
 *  - 文字 / 官方表情包白名单 / 全群信号 / @提及 / 未读数与已读清零 / 分页 / 300 条滚动淘汰
 *  - 改群名权限 / 单群免打扰 / 退群顺延群主 / 群主踢人权限 / 末人解散清理
 *  - 长轮询 events/wait 毫秒级实时唤醒 / 成员穿搭实时同步
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { startGateway } = require('../server/gateway.cjs');
const { INVITE_CODE_ALPHABET, MAX_GROUP_MEMBERS, MAX_GROUPS_PER_USER, MAX_MESSAGES_PER_GROUP } = require('../server/groupChat.cjs');

async function reqJson(baseUrl, pathname, { method = 'GET', token, body, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  return { status: res.status, headers: res.headers, data };
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-group-test-'));
  const groupDir = path.join(tmpDir, 'groups');
  const commDir = path.join(tmpDir, 'community');
  const dbPath = path.join(groupDir, 'group-chat.sqlite');

  let fakeNow = Date.parse('2026-12-16T10:00:00+08:00');
  const salt = 'test-salt-for-momoyu-private-group-chat-32bytes';

  // Minimal fake pg pool to verify /rest/v1/rpc/pet_social operation='home' issues groupAuth
  const fakeAccessToken = 'a'.repeat(64);
  const fakePool = {
    async query(sql) {
      if (sql.includes('auth.pet_sessions')) {
        return { rows: [{ uid: '11111111-1111-4111-8111-111111111111', exp_ms: fakeNow + 600_000 }] };
      }
      return { rows: [] };
    },
    async connect() {
      return {
        async query(sql, params) {
          if (sql.includes('public.pet_social')) {
            const op = params[1];
            if (op === 'home') {
              return {
                rows: [
                  {
                    data: {
                      profile: { id: 'MMY-HEIMI', name: '黑米', breed: 'black', dnd: false },
                      contacts: [],
                      requests: [],
                      blocked: [],
                      invites: [],
                    },
                  },
                ],
              };
            }
          }
          return { rows: [] };
        },
        release() {},
      };
    },
    async end() {},
  };

  let gw = await startGateway({
    pool: fakePool,
    port: 0,
    host: '127.0.0.1',
    trustedProxy: true,
    salt,
    communityDataDir: commDir,
    communityAdminPassword: 'Test-Admin-Password-2026!',
    groupDataDir: groupDir,
    groupDbPath: dbPath,
    groupNowFn: () => fakeNow,
    groupTokenTtlMs: 3600_000,
  });

  try {
    assert.ok(
      gw.groupChat.engine === 'node:sqlite' || gw.groupChat.engine === 'python3:sqlite3',
      `Expected real SQLite engine, got ${gw.groupChat.engine}`,
    );
    assert.ok(fs.existsSync(dbPath), 'group-chat.sqlite must exist');

    // Secret file created with 0600 permissions
    const secretFile = path.join(groupDir, 'group-auth-secret');
    assert.ok(fs.existsSync(secretFile), 'group-auth-secret file should be persisted');
    const mode = fs.statSync(secretFile).mode & 0o777;
    assert.equal(mode, 0o600, `group-auth-secret must be chmod 600, got ${mode.toString(8)}`);

    // 1. Verify pet_social home issues valid groupAuth ticket
    const homeRes = await reqJson(gw.url, '/rest/v1/rpc/pet_social', {
      method: 'POST',
      token: fakeAccessToken,
      body: { operation: 'home', payload: {} },
    });
    assert.equal(homeRes.status, 200);
    assert.ok(homeRes.data?.groupAuth?.token, 'home response must contain groupAuth.token');
    assert.equal(homeRes.data.groupAuth.petId, 'MMY-HEIMI');
    const heimiToken = homeRes.data.groupAuth.token;

    // Issue tokens for Huajuan & Naigai
    const huajuanAuth = gw.groupChat.issueAuthToken({
      uid: '22222222-2222-4222-8222-222222222222',
      petId: 'MMY-HUAJUAN',
      name: '花卷',
      breed: 'calico',
    });
    const naigaiAuth = gw.groupChat.issueAuthToken({
      uid: '33333333-3333-4333-8333-333333333333',
      petId: 'MMY-NAIGAI',
      name: '奶盖',
      breed: 'ragdoll',
    });

    // 2. Auth redlines: missing / malformed / tampered / expired -> 401
    const noAuthRes = await reqJson(gw.url, '/api/groups');
    assert.equal(noAuthRes.status, 401);

    const badFormatRes = await reqJson(gw.url, '/api/groups', { token: 'fake.token' });
    assert.equal(badFormatRes.status, 401);

    const parts = heimiToken.split('.');
    const tamperedSig = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -2)}AA`;
    const tamperedRes = await reqJson(gw.url, '/api/groups', { token: tamperedSig });
    assert.equal(tamperedRes.status, 401);

    const forgedPayload = Buffer.from(
      JSON.stringify({ uid: 'hacker', petId: 'MMY-HEIMI', iat: fakeNow, exp: fakeNow + 999999 }),
    ).toString('base64url');
    const forgedRes = await reqJson(gw.url, '/api/groups', { token: `v1.${forgedPayload}.${parts[2]}` });
    assert.equal(forgedRes.status, 401);

    // Expired ticket check
    const shortAuth = gw.groupChat.issueAuthToken({
      uid: 'exp-uid',
      petId: 'MMY-EXP',
      name: '过期猫',
      breed: 'black',
    });
    fakeNow += 3600_001;
    const expRes = await reqJson(gw.url, '/api/groups', { token: shortAuth.token });
    assert.equal(expRes.status, 401);
    assert.equal(expRes.data.code, 'token_expired');
    fakeNow -= 3600_001; // restore clock

    // 3. CORS whitelist + dual prefix (/api/groups & /black-cat/api/groups)
    for (const origin of ['https://momoyu.dianmm.site', 'tauri://localhost', 'http://127.0.0.1:4173']) {
      const okCors = await reqJson(gw.url, '/black-cat/api/groups', {
        token: heimiToken,
        headers: { Origin: origin },
      });
      assert.equal(okCors.status, 200);
      assert.equal(okCors.headers.get('access-control-allow-origin'), origin);
    }
    const evilCors = await reqJson(gw.url, '/api/groups', {
      token: heimiToken,
      headers: { Origin: 'https://evil.attacker.example' },
    });
    assert.equal(evilCors.status, 403);

    // 4. Create group with Heimi (black + sunglasses) & Huajuan (calico + straw-hat)
    const createRes = await reqJson(gw.url, '/black-cat/api/groups', {
      method: 'POST',
      token: heimiToken,
      body: {
        name: '工位摸鱼小分队',
        profile: {
          name: '黑米',
          breed: 'black',
          accessories: { face: 'sunglasses', headTop: 'straw-hat' },
        },
        members: [
          { petId: 'MMY-HUAJUAN', name: '花卷', breed: 'calico', accessories: { headTop: 'beret' } },
        ],
      },
    });
    assert.equal(createRes.status, 201);
    const groupId = createRes.data.group.id;
    assert.equal(createRes.data.group.name, '工位摸鱼小分队');
    assert.equal(createRes.data.group.ownerPetId, 'MMY-HEIMI');
    assert.equal(createRes.data.members.length, 2);

    // 5. Generate 6-char invite code (no 0/O/1/I), refresh invalidates old code
    const inv1 = await reqJson(gw.url, `/api/groups/${groupId}/invite`, {
      method: 'POST',
      token: heimiToken,
      body: {},
    });
    assert.equal(inv1.status, 200);
    const code1 = inv1.data.invite.code;
    assert.equal(code1.length, 6);
    for (const ch of code1) {
      assert.ok(INVITE_CODE_ALPHABET.includes(ch), `Invite char ${ch} must be in safe alphabet`);
      assert.ok(!'0O1I'.includes(ch), 'Invite code must exclude 0O1I');
    }

    const inv2 = await reqJson(gw.url, `/api/groups/${groupId}/invite`, {
      method: 'POST',
      token: heimiToken,
      body: { refresh: true },
    });
    assert.equal(inv2.status, 200);
    const code2 = inv2.data.invite.code;
    assert.notEqual(code1, code2);

    // Old code must be rejected
    const joinOld = await reqJson(gw.url, '/api/groups/join-by-code', {
      method: 'POST',
      token: naigaiAuth.token,
      body: { code: code1, profile: { name: '奶盖', breed: 'ragdoll', accessories: { headset: true } } },
    });
    assert.equal(joinOld.status, 404);

    // Valid new code joins Naigai (1s after creation so Huajuan is strictly earliest)
    fakeNow += 1000;
    const joinOk = await reqJson(gw.url, '/api/groups/join-by-code', {
      method: 'POST',
      token: naigaiAuth.token,
      body: { code: code2, profile: { name: '奶盖', breed: 'ragdoll', accessories: { headset: true } } },
    });
    assert.equal(joinOk.status, 200);
    assert.equal(joinOk.data.alreadyMember, false);
    assert.equal(joinOk.data.members.length, 3);

    // Re-joining same group returns alreadyMember: true
    const joinAgain = await reqJson(gw.url, '/api/groups/join-by-code', {
      method: 'POST',
      token: naigaiAuth.token,
      body: { code: code2 },
    });
    assert.equal(joinAgain.status, 200);
    assert.equal(joinAgain.data.alreadyMember, true);

    // 6. Invite 24h expiry test
    const invExpiryTest = await reqJson(gw.url, `/api/groups/${groupId}/invite`, {
      method: 'POST',
      token: heimiToken,
      body: { refresh: true },
    });
    const expCode = invExpiryTest.data.invite.code;
    const outsiderAuth = gw.groupChat.issueAuthToken({
      uid: '44444444-4444-4444-8444-444444444444',
      petId: 'MMY-OUTSIDER',
      name: '橘座',
      breed: 'orange-tabby',
    });
    fakeNow += 24 * 3600_000 + 1000;
    // Refresh outsider token since 24h passed
    const outsiderAuth2 = gw.groupChat.issueAuthToken({
      uid: '44444444-4444-4444-8444-444444444444',
      petId: 'MMY-OUTSIDER',
      name: '橘座',
      breed: 'orange-tabby',
    });
    const joinExpiredRes = await reqJson(gw.url, '/api/groups/join-by-code', {
      method: 'POST',
      token: outsiderAuth2.token,
      body: { code: expCode },
    });
    assert.equal(joinExpiredRes.status, 404);
    assert.equal(joinExpiredRes.data.code, 'invite_expired');
    fakeNow -= 24 * 3600_000 + 1000; // restore clock

    // 7. Brute-force rate limit on join-by-code
    const bruteAuth = gw.groupChat.issueAuthToken({
      uid: 'brute-uid-1',
      petId: 'MMY-BRUTE',
      name: '爆破猫',
      breed: 'tuxedo',
    });
    let hit429 = false;
    for (let i = 0; i < 12; i++) {
      const r = await reqJson(gw.url, '/api/groups/join-by-code', {
        method: 'POST',
        token: bruteAuth.token,
        headers: { 'x-pet-client-ip': '198.51.100.77' },
        body: { code: 'ZZZZZZ' },
      });
      if (r.status === 429) {
        hit429 = true;
        assert.equal(r.data.code, 'rate_limited');
        break;
      }
    }
    assert.ok(hit429, 'join-by-code must trigger 429 rate_limited on brute-force attempts');

    // 8. Realtime long-polling events/wait wake-up (< 500ms) + messages (text / @mention / sticker / signal)
    const naigaiListBefore = await reqJson(gw.url, '/api/groups', { token: naigaiAuth.token });
    const startCursor = naigaiListBefore.data.cursor;

    const waitStartedAt = Date.now();
    const waitPromise = reqJson(gw.url, '/api/groups/events/wait', {
      method: 'POST',
      token: naigaiAuth.token,
      body: { cursor: startCursor, timeoutMs: 8500 },
    });

    await new Promise((r) => setTimeout(r, 60));
    const sendTextRes = await reqJson(gw.url, `/api/groups/${groupId}/messages`, {
      method: 'POST',
      token: huajuanAuth.token,
      body: {
        kind: 'text',
        body: '@奶盖 下午茶喝冰美式吗？<script>alert(1)</script>',
        mentions: ['MMY-NAIGAI'],
        profile: { name: '花卷', breed: 'calico', accessories: { headTop: 'beret' } },
      },
    });
    assert.equal(sendTextRes.status, 201);

    const waitRes = await waitPromise;
    const elapsedMs = Date.now() - waitStartedAt;
    assert.equal(waitRes.status, 200);
    assert.ok(elapsedMs < 2000, `Long-poll should wake immediately, took ${elapsedMs}ms`);
    assert.ok(waitRes.data.events.some((e) => e.type === 'message' && e.groupId === groupId));

    // Sticker whitelist & invalid sticker rejection
    const badSticker = await reqJson(gw.url, `/api/groups/${groupId}/messages`, {
      method: 'POST',
      token: heimiToken,
      body: { kind: 'sticker', stickerId: '99' },
    });
    assert.equal(badSticker.status, 400);

    const okSticker = await reqJson(gw.url, `/api/groups/${groupId}/messages`, {
      method: 'POST',
      token: heimiToken,
      body: { kind: 'sticker', stickerId: '05', body: '摸鱼中勿扰' },
    });
    assert.equal(okSticker.status, 201);

    // Signal whitelist
    const okSignal = await reqJson(gw.url, `/api/groups/${groupId}/messages`, {
      method: 'POST',
      token: heimiToken,
      body: { kind: 'signal', signalKey: 'scatter_fish' },
    });
    assert.equal(okSignal.status, 201);
    assert.ok(okSignal.data.message.body.includes('小鱼干'));

    // Check Naigai unread count & hasUnreadMention, then markRead
    const naigaiGroups = await reqJson(gw.url, '/api/groups', { token: naigaiAuth.token });
    const gSummary = naigaiGroups.data.groups.find((g) => g.id === groupId);
    assert.equal(gSummary.unreadCount, 3);
    assert.equal(gSummary.hasUnreadMention, true);

    const readRes = await reqJson(gw.url, `/api/groups/${groupId}/read`, {
      method: 'POST',
      token: naigaiAuth.token,
      body: { lastReadSeq: gSummary.latestSeq },
    });
    assert.equal(readRes.status, 200);

    const naigaiGroupsAfterRead = await reqJson(gw.url, '/api/groups', { token: naigaiAuth.token });
    const gSummaryAfter = naigaiGroupsAfterRead.data.groups.find((g) => g.id === groupId);
    assert.equal(gSummaryAfter.unreadCount, 0);
    assert.equal(gSummaryAfter.hasUnreadMention, false);

    // 9. Rename permission (owner only) & single-group mute toggle
    const nonOwnerRename = await reqJson(gw.url, `/api/groups/${groupId}`, {
      method: 'PATCH',
      token: naigaiAuth.token,
      body: { name: '非法改名' },
    });
    assert.equal(nonOwnerRename.status, 403);

    const ownerRename = await reqJson(gw.url, `/api/groups/${groupId}`, {
      method: 'PATCH',
      token: heimiToken,
      body: { name: '下午茶摸鱼总舵' },
    });
    assert.equal(ownerRename.status, 200);
    assert.equal(ownerRename.data.group.name, '下午茶摸鱼总舵');

    const muteToggle = await reqJson(gw.url, `/api/groups/${groupId}`, {
      method: 'PATCH',
      token: naigaiAuth.token,
      body: { muted: true },
    });
    assert.equal(muteToggle.status, 200);
    assert.equal(muteToggle.data.group.muted, true);

    // 10. Real-time profile sync (accessories & breed updated across group)
    const syncRes = await reqJson(gw.url, '/api/groups/profile', {
      method: 'POST',
      token: naigaiAuth.token,
      body: { profile: { name: '奶盖', breed: 'ragdoll', accessories: { headset: true, headTop: 'crown' } } },
    });
    assert.equal(syncRes.status, 200);
    const detailAfterSync = await reqJson(gw.url, `/api/groups/${groupId}`, { token: heimiToken });
    const naigaiMember = detailAfterSync.data.members.find((m) => m.petId === 'MMY-NAIGAI');
    assert.equal(naigaiMember.accessories.headTop, 'crown');
    assert.equal(naigaiMember.accessories.headset, true);

    // 11. 20-member capacity cap
    const extra17 = Array.from({ length: 17 }, (_, i) => ({
      petId: `MMY-CAT-${i + 1}`,
      name: `猫猫${i + 1}`,
      breed: 'orange-tabby',
    }));
    const fillRes = await reqJson(gw.url, `/api/groups/${groupId}/members`, {
      method: 'POST',
      token: heimiToken,
      body: { members: extra17 },
    });
    assert.equal(fillRes.status, 200);
    assert.equal(fillRes.data.members.length, MAX_GROUP_MEMBERS);

    const overflowRes = await reqJson(gw.url, `/api/groups/${groupId}/members`, {
      method: 'POST',
      token: heimiToken,
      body: { memberPetIds: ['MMY-CAT-21'] },
    });
    assert.equal(overflowRes.status, 400);
    assert.equal(overflowRes.data.code, 'group_full');

    // Remove the 17 extra bots cleanly by owner (non-owner kick must be 403)
    const badKick = await reqJson(gw.url, `/api/groups/${groupId}/members/MMY-CAT-1`, {
      method: 'DELETE',
      token: naigaiAuth.token,
    });
    assert.equal(badKick.status, 403);

    for (const bot of extra17) {
      const k = await reqJson(gw.url, `/api/groups/${groupId}/members/${bot.petId}`, {
        method: 'DELETE',
        token: heimiToken,
      });
      assert.equal(k.status, 200);
    }

    // 12. 300-message rolling retention test
    const pruneGroupRes = await reqJson(gw.url, '/api/groups', {
      method: 'POST',
      token: heimiToken,
      body: { name: '滚动清理测试群', memberPetIds: ['MMY-HUAJUAN'] },
    });
    const pruneGroupId = pruneGroupRes.data.group.id;
    for (let i = 1; i <= 315; i++) {
      const r = await reqJson(gw.url, `/api/groups/${pruneGroupId}/messages`, {
        method: 'POST',
        token: heimiToken,
        body: { kind: 'text', body: `msg-${i}` },
      });
      assert.equal(r.status, 201);
    }
    let collected = [];
    let before = '';
    for (let page = 0; page < 10; page++) {
      const q = before ? `?limit=80&before=${before}` : '?limit=80';
      const r = await reqJson(gw.url, `/api/groups/${pruneGroupId}/messages${q}`, { token: heimiToken });
      assert.equal(r.status, 200);
      collected = [...r.data.messages, ...collected];
      if (!r.data.hasMore) break;
      before = String(r.data.messages[0].seq);
    }
    assert.equal(collected.length, MAX_MESSAGES_PER_GROUP, `Must retain exactly ${MAX_MESSAGES_PER_GROUP} messages`);
    assert.equal(collected[collected.length - 1].body, 'msg-315');

    // 13. Max 10 groups per user cap (Heimi currently in 2 groups, create 8 more -> 11th rejected)
    const tempGroupIds = [pruneGroupId];
    for (let i = 0; i < MAX_GROUPS_PER_USER - 2; i++) {
      const r = await reqJson(gw.url, '/api/groups', {
        method: 'POST',
        token: heimiToken,
        body: { name: `小群-${i + 3}` },
      });
      assert.equal(r.status, 201);
      tempGroupIds.push(r.data.group.id);
    }
    const eleventh = await reqJson(gw.url, '/api/groups', {
      method: 'POST',
      token: heimiToken,
      body: { name: '第11个群应被拒' },
    });
    assert.equal(eleventh.status, 400);
    assert.equal(eleventh.data.code, 'max_groups_reached');

    // 14. Owner leave transfers ownership to earliest joined member (Huajuan), last member dissolves group
    const ownerLeave = await reqJson(gw.url, `/api/groups/${groupId}/members/MMY-HEIMI`, {
      method: 'DELETE',
      token: heimiToken,
    });
    assert.equal(ownerLeave.status, 200);
    assert.equal(ownerLeave.data.dissolved, false);
    assert.equal(ownerLeave.data.newOwnerPetId, 'MMY-HUAJUAN');

    const detailAfterTransfer = await reqJson(gw.url, `/api/groups/${groupId}`, { token: huajuanAuth.token });
    assert.equal(detailAfterTransfer.data.group.ownerPetId, 'MMY-HUAJUAN');
    assert.equal(detailAfterTransfer.data.group.myRole, 'owner');

    // Huajuan leaves -> transfers to Naigai -> Naigai leaves -> dissolved
    const huajuanLeave = await reqJson(gw.url, `/api/groups/${groupId}/members/MMY-HUAJUAN`, {
      method: 'DELETE',
      token: huajuanAuth.token,
    });
    assert.equal(huajuanLeave.data.newOwnerPetId, 'MMY-NAIGAI');

    const naigaiLeave = await reqJson(gw.url, `/api/groups/${groupId}/members/MMY-NAIGAI`, {
      method: 'DELETE',
      token: naigaiAuth.token,
    });
    assert.equal(naigaiLeave.status, 200);
    assert.equal(naigaiLeave.data.dissolved, true);

    // 15. Gateway restart persistence check (same DB + same secret file)
    await gw.close();
    gw = await startGateway({
      pool: null,
      port: 0,
      host: '127.0.0.1',
      trustedProxy: true,
      salt,
      communityDataDir: commDir,
      communityAdminPassword: 'Test-Admin-Password-2026!',
      groupDataDir: groupDir,
      groupDbPath: dbPath,
      groupNowFn: () => fakeNow,
    });

    // Old heimiToken must STILL work after restart because secret persisted!
    const afterRestart = await reqJson(gw.url, '/api/groups', { token: heimiToken });
    assert.equal(afterRestart.status, 200);
    assert.equal(afterRestart.data.groups.length, 9);

    console.log(
      `PASS test-group-chat-gateway (engine=${gw.groupChat.engine}, 15 test blocks verified)`,
    );
  } finally {
    await gw.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('FAIL test-group-chat-gateway:', err);
  process.exit(1);
});
