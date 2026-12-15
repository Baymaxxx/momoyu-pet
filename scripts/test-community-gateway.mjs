#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { startGateway } = require('../server/gateway.cjs');
const { escapeHtml, WISH_RATE_LIMIT_MSG } = require('../server/community.cjs');

// Minimal valid 1x1 PNG & WebP buffers (real magic bytes)
const VALID_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0x1a, 0x00, 0x00, 0x00]),
  Buffer.from('WEBPVP8 '),
  Buffer.alloc(18, 0),
]);

function buildMultipart(boundary, fields, fileField, filename, fileBuf, mime) {
  const parts = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  parts.push(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fileField}"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`,
    ),
  );
  parts.push(fileBuf);
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`));
  return Buffer.concat(parts);
}

function rawGetStatus(baseUrl, rawPath) {
  return new Promise((resolve, reject) => {
    const u = new URL(baseUrl);
    const req = http.request(
      { hostname: u.hostname, port: u.port, path: rawPath, method: 'GET' },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      },
    );
    req.on('error', reject);
    req.end();
  });
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-community-test-'));
  let fakeNow = Date.parse('2026-12-15T12:00:00+08:00');
  const testPassword = 'Test-Admin-Secret-Password-2026!';

  let gw = await startGateway({
    pool: null,
    port: 0,
    host: '127.0.0.1',
    trustedProxy: true,
    salt: 'test-salt-for-momoyu-community-gateway-32bytes',
    communityDataDir: tmpDir,
    communityAdminPassword: testPassword,
    communityNowFn: () => fakeNow,
  });

  try {
    assert.ok(
      gw.community.engine === 'node:sqlite' || gw.community.engine === 'python3:sqlite3',
      `Expected real SQLite engine, got ${gw.community.engine}`,
    );
    assert.ok(fs.existsSync(path.join(tmpDir, 'community.sqlite')), 'community.sqlite file should exist');

    // 1. Initial preparing state + no-store + CORS whitelist
    for (const allowedOrigin of [
      'https://momoyu.dianmm.site',
      'https://www.dianmm.site',
      'https://lingjidan.cn',
      'tauri://localhost',
      'http://tauri.localhost',
    ]) {
      const res = await fetch(`${gw.url}/api/community/config`, {
        headers: { Origin: allowedOrigin },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('access-control-allow-origin'), allowedOrigin);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const cfg = await res.json();
      assert.equal(cfg.version, 1);
      assert.equal(cfg.mode, 'wechat_group');
      assert.equal(cfg.qrImageUrl, '');
      assert.equal(cfg.keeperWechatId, '');
    }

    // Disallowed origin rejected
    const badOriginRes = await fetch(`${gw.url}/api/community/config`, {
      headers: { Origin: 'https://evil.example' },
    });
    assert.equal(badOriginRes.status, 403);

    // /black-cat/api/community/* prefix also works
    const prefixedCfg = await fetch(`${gw.url}/black-cat/api/community/config`);
    assert.equal(prefixedCfg.status, 200);

    // 2. Zero public UGC redline: no public GET wishes endpoint
    const pubGetWish = await fetch(`${gw.url}/api/community/wishbox`);
    assert.equal(pubGetWish.status, 405);
    const unauthAdminWishes = await fetch(`${gw.url}/api/community/admin/wishes`);
    assert.equal(unauthAdminWishes.status, 401);
    assert.equal(unauthAdminWishes.headers.get('x-robots-tag'), 'noindex, nofollow');

    // 3. Admin login brute-force lockout (5 consecutive fails -> 15 min lock)
    const attackerIp = '203.0.113.10';
    for (let i = 1; i <= 4; i++) {
      const r = await fetch(`${gw.url}/api/community/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': attackerIp },
        body: JSON.stringify({ password: 'wrong-password-' + i }),
      });
      assert.equal(r.status, 401);
      const data = await r.json();
      assert.equal(data.remainingAttempts, 5 - i);
    }
    const fifthFail = await fetch(`${gw.url}/api/community/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': attackerIp },
      body: JSON.stringify({ password: 'wrong-password-5' }),
    });
    assert.equal(fifthFail.status, 429);
    const fifthData = await fifthFail.json();
    assert.equal(fifthData.locked, true);

    // Even with the right password during lock window -> still locked (429)
    const duringLock = await fetch(`${gw.url}/api/community/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': attackerIp },
      body: JSON.stringify({ password: testPassword }),
    });
    assert.equal(duringLock.status, 429);

    // Advance 15m + 1s -> login succeeds, issues HttpOnly cookie + Secure on https proxy
    fakeNow += 15 * 60 * 1000 + 1000;
    const loginOk = await fetch(`${gw.url}/api/community/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-pet-client-ip': attackerIp,
        'x-forwarded-proto': 'https',
      },
      body: JSON.stringify({ password: testPassword }),
    });
    assert.equal(loginOk.status, 200);
    assert.equal(loginOk.headers.get('x-robots-tag'), 'noindex, nofollow');
    const setCookie = loginOk.headers.get('set-cookie') || '';
    assert.match(setCookie, /momoyu_join_admin=[a-f0-9]{64}/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    assert.match(setCookie, /Secure/i);
    const loginData = await loginOk.json();
    assert.equal(loginData.ok, true);
    assert.ok(loginData.token.length === 64);
    const cookiePair = setCookie.split(';')[0];

    // Cookie authentication works on GET /api/community/admin/config
    const adminCfgRes = await fetch(`${gw.url}/api/community/admin/config`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(adminCfgRes.status, 200);

    // 4. Upload QR magic check, size limit, multipart + base64, version bump
    const fakeSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const badMagic = await fetch(`${gw.url}/api/community/admin/upload-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({ slot: 'group', base64: fakeSvg.toString('base64') }),
    });
    assert.equal(badMagic.status, 400);

    // Over 2MB rejected (413)
    const tooBig = Buffer.concat([VALID_PNG, Buffer.alloc(2 * 1024 * 1024 + 64, 0x41)]);
    const bigBoundary = '----MomoyuBigBoundary';
    const bigBody = buildMultipart(bigBoundary, { slot: 'group' }, 'file', 'big.png', tooBig, 'image/png');
    const tooBigRes = await fetch(`${gw.url}/api/community/admin/upload-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${bigBoundary}`,
        Authorization: `Bearer ${loginData.token}`,
      },
      body: bigBody,
    });
    assert.equal(tooBigRes.status, 413);

    // Valid multipart PNG upload -> version increments 1 -> 2
    const boundary = '----MomoyuTestBoundary99';
    const mpBody = buildMultipart(boundary, { slot: 'group' }, 'file', 'group.png', VALID_PNG, 'image/png');
    const upGroup = await fetch(`${gw.url}/api/community/admin/upload-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        Cookie: cookiePair,
      },
      body: mpBody,
    });
    assert.equal(upGroup.status, 200);
    const upGroupData = await upGroup.json();
    assert.equal(upGroupData.version, 2);
    assert.match(upGroupData.url, /^\/api\/community\/qr\/group-v2-[a-f0-9]{8}\.png$/);

    // Valid JSON WebP upload for keeper slot -> version increments 2 -> 3
    const upKeeper = await fetch(`${gw.url}/api/community/admin/upload-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginData.token}`,
      },
      body: JSON.stringify({
        slot: 'keeper',
        dataUrl: `data:image/webp;base64,${VALID_WEBP.toString('base64')}`,
      }),
    });
    assert.equal(upKeeper.status, 200);
    const upKeeperData = await upKeeper.json();
    assert.equal(upKeeperData.version, 3);
    assert.match(upKeeperData.url, /^\/api\/community\/qr\/keeper-v3-[a-f0-9]{8}\.webp$/);

    // Serve QR image + immutable cache + path traversal protection
    const qrRes = await fetch(`${gw.url}${upGroupData.url}`);
    assert.equal(qrRes.status, 200);
    assert.equal(qrRes.headers.get('content-type'), 'image/png');
    assert.match(qrRes.headers.get('cache-control') || '', /immutable/);
    const qrBuf = Buffer.from(await qrRes.arrayBuffer());
    assert.equal(Buffer.compare(qrBuf, VALID_PNG), 0);

    for (const badPath of [
      '/api/community/qr/../community.sqlite',
      '/api/community/qr/%2e%2e%2fcommunity.sqlite',
      '/api/community/qr/..%2f..%2fetc%2fpasswd',
      '/api/community/qr/evil.svg',
      '/api/community/qr/group-v1-zzzzzzzz.png',
    ]) {
      const status = await rawGetStatus(gw.url, badPath);
      assert.equal(status, 400, `Path traversal / invalid name must be 400: ${badPath}, got ${status}`);
    }

    // Update config via PUT -> version increments 3 -> 4
    const putCfg = await fetch(`${gw.url}/api/community/admin/config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookiePair,
      },
      body: JSON.stringify({
        groupName: '摸摸鱼 · 桌角养猫搭子 1 群',
        expiresAt: '2026-12-22T23:59:59+08:00',
        keeperWechatId: 'momoyu_catkeeper',
        keeperNote: '加猫管家微信备注「桌角小猫」秒拉新群',
        notice: '进群晒桌角小猫领降噪耳机',
      }),
    });
    assert.equal(putCfg.status, 200);
    const putData = await putCfg.json();
    assert.equal(putData.config.version, 4);
    assert.equal(putData.config.keeperWechatId, 'momoyu_catkeeper');

    // 5. Wishbox validation, honeypot, elapsedMs, XSS preservation + escape, rate limits
    const userIp = '198.51.100.42';

    // Honeypot silently dropped (200 ok, not stored)
    const honeyRes = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'hat',
        content: '垃圾机器人的广告内容',
        website: 'https://spam.invalid',
        elapsedMs: 5000,
      }),
    });
    assert.equal(honeyRes.status, 200);

    // Too fast (< 1200ms) rejected
    const fastRes = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'hat',
        content: '太快提交的小纸条',
        elapsedMs: 400,
      }),
    });
    assert.equal(fastRes.status, 400);

    // Too short (< 4 chars) rejected
    const shortRes = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'hat',
        content: '短',
        elapsedMs: 2500,
      }),
    });
    assert.equal(shortRes.status, 400);

    // 3 valid wishes within 10 minutes (including XSS payload & null clientMeta)
    const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)> 想给奶盖加草莓帽';
    const w1 = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'hat',
        content: xssPayload,
        contact: 'wx_cat_01',
        source: 'desktop_panel',
        clientMeta: { version: 'v0.6.5', os: 'macOS 15.2' },
        elapsedMs: 3200,
      }),
    });
    assert.equal(w1.status, 201);
    const w1Data = await w1.json();
    assert.match(w1Data.receiptCode, /^W-20261215-01$/);

    const w2 = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'bug',
        content: '双屏切换时黑米偶尔往右飘一点',
        contact: '',
        source: 'desktop_panel',
        clientMeta: null,
        elapsedMs: 4100,
      }),
    });
    assert.equal(w2.status, 201);

    const w3 = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'buddy',
        content: '求一个早十晚七一起敲键盘的布偶搭子',
        contact: 'cat_buddy_88',
        source: 'web_join',
        clientMeta: null,
        elapsedMs: 2100,
      }),
    });
    assert.equal(w3.status, 201);

    // 4th wish within 10 minutes -> 429 warm Chinese copy
    const w4 = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'hat',
        content: '第四条应该被温柔限频挡下',
        elapsedMs: 2600,
      }),
    });
    assert.equal(w4.status, 429);
    const w4Data = await w4.json();
    assert.equal(w4Data.rateLimited, true);
    assert.equal(w4Data.message, WISH_RATE_LIMIT_MSG);

    // Verify daily limit (10/day) by advancing 11-min windows
    for (let batch = 0; batch < 3; batch++) {
      fakeNow += 11 * 60 * 1000;
      const toSend = batch < 2 ? 3 : 1; // 3 + 3 + 3 + 1 = 10 total
      for (let j = 0; j < toSend; j++) {
        const wr = await fetch(`${gw.url}/api/community/wishbox`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
          body: JSON.stringify({
            category: 'hat',
            content: `同日第 ${batch * 3 + j + 4} 条许愿测试小纸条`,
            elapsedMs: 2200,
          }),
        });
        assert.equal(wr.status, 201);
      }
    }
    // 11th on same day -> 429
    const w11 = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'hat',
        content: '同日第 11 条应当触发每日上限',
        elapsedMs: 2200,
      }),
    });
    assert.equal(w11.status, 429);
    assert.equal((await w11.json()).message, WISH_RATE_LIMIT_MSG);

    // 6. Admin inbox filter, XSS escaping check, PATCH status & note
    const inboxAll = await (
      await fetch(`${gw.url}/api/community/admin/wishes?page=1&pageSize=20`, {
        headers: { Cookie: cookiePair },
      })
    ).json();
    assert.equal(inboxAll.total, 10, 'Honeypot wish must NOT be stored; only 10 real wishes stored');
    assert.equal(inboxAll.counts.unread, 10);

    const xssWish = inboxAll.items.find((w) => w.receiptCode === 'W-20261215-01');
    assert.ok(xssWish);
    assert.equal(xssWish.content, xssPayload);
    assert.equal(xssWish.clientMeta.version, 'v0.6.5');
    assert.equal(xssWish.clientMeta.os, 'macOS 15.2');
    const escaped = escapeHtml(xssWish.content);
    assert.ok(!escaped.includes('<script>') && escaped.includes('&lt;script&gt;'));

    const nullMetaWish = inboxAll.items.find((w) => w.receiptCode === 'W-20261215-02');
    assert.equal(nullMetaWish.clientMeta, null);

    // Filter by category=bug & q search
    const bugList = await (
      await fetch(`${gw.url}/api/community/admin/wishes?category=bug&q=${encodeURIComponent('双屏')}`, {
        headers: { Cookie: cookiePair },
      })
    ).json();
    assert.equal(bugList.total, 1);
    assert.equal(bugList.items[0].id, nullMetaWish.id);

    // PATCH wish status -> planned + adminNote
    const patchRes = await fetch(`${gw.url}/api/community/admin/wishes/${xssWish.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
      body: JSON.stringify({ status: 'planned', adminNote: '下周 0.6.6 画小草莓发卡' }),
    });
    assert.equal(patchRes.status, 200);
    const patchData = await patchRes.json();
    assert.equal(patchData.item.status, 'planned');
    assert.equal(patchData.item.adminNote, '下周 0.6.6 画小草莓发卡');

    // Logout revokes session
    const logoutRes = await fetch(`${gw.url}/api/community/admin/logout`, {
      method: 'POST',
      headers: { Cookie: cookiePair },
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await fetch(`${gw.url}/api/community/admin/config`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(afterLogout.status, 401);

    // 7. Persistence across gateway restart (same SQLite volume)
    await gw.close();
    gw = await startGateway({
      pool: null,
      port: 0,
      host: '127.0.0.1',
      trustedProxy: true,
      salt: 'test-salt-for-momoyu-community-gateway-32bytes',
      communityDataDir: tmpDir,
      communityAdminPassword: testPassword,
      communityNowFn: () => fakeNow,
    });

    const restartedCfg = await (await fetch(`${gw.url}/api/community/config`)).json();
    assert.equal(restartedCfg.version, 4);
    assert.equal(restartedCfg.keeperWechatId, 'momoyu_catkeeper');
    assert.equal(restartedCfg.qrImageUrl, upGroupData.url);

    // Rate limit still enforced after restart
    const stillLimited = await fetch(`${gw.url}/api/community/wishbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-pet-client-ip': userIp },
      body: JSON.stringify({
        category: 'hat',
        content: '重启后同日限频依然生效',
        elapsedMs: 2200,
      }),
    });
    assert.equal(stillLimited.status, 429);

    console.log(
      `PASS: test-community-gateway (engine=${gw.community.engine}, brute-force lock, magic/size upload, version bump, traversal block, honeypot, rate limits, XSS, SQLite persistence)`,
    );
  } finally {
    await gw.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
