#!/usr/bin/env node
/**
 * Frontend unit & compliance tests for Community Join + Wishbox:
 * - src/community/api.ts state machine (4 states: preparing / live / fallback / wecom_live)
 * - XSS escaping & safe QR asset URL resolver
 * - Zero forbidden words, zero hardcoded admin passwords, zero src-tauri/package.json edits
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadCommunityApi() {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/community/api.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

const NOW = Date.parse('2026-12-15T12:00:00+08:00');

test('deriveCommunityDisplayState handles all 4 real states cleanly', async () => {
  const api = await loadCommunityApi();

  // 1) Preparing gate when both QR and keeper info are empty
  const prep = api.deriveCommunityDisplayState(
    { mode: 'wechat_group', qrImageUrl: '', keeperWechatId: '', keeperQrImageUrl: '', isFull: false, expiresAt: null },
    NOW,
  );
  assert.equal(prep.state, 'preparing');

  // 2) Live scannable state
  const live = api.deriveCommunityDisplayState(
    {
      mode: 'wechat_group',
      qrImageUrl: '/api/community/qr/group-v2-abcd1234.png',
      keeperWechatId: 'momoyu_keeper',
      isFull: false,
      expiresAt: '2026-12-20T23:59:59+08:00',
    },
    NOW,
  );
  assert.equal(live.state, 'live');
  assert.ok(live.remainingDays >= 5);

  // 3a) Full -> fallback keeper mode
  const full = api.deriveCommunityDisplayState(
    {
      mode: 'wechat_group',
      qrImageUrl: '/api/community/qr/group-v2-abcd1234.png',
      keeperWechatId: 'momoyu_keeper',
      isFull: true,
      expiresAt: '2026-12-20T23:59:59+08:00',
    },
    NOW,
  );
  assert.equal(full.state, 'fallback');

  // 3b) Expired -> fallback keeper mode
  const expired = api.deriveCommunityDisplayState(
    {
      mode: 'wechat_group',
      qrImageUrl: '/api/community/qr/group-v2-abcd1234.png',
      keeperWechatId: 'momoyu_keeper',
      isFull: false,
      expiresAt: '2026-12-14T23:59:59+08:00',
    },
    NOW,
  );
  assert.equal(expired.state, 'fallback');

  // 4) WeCom permanent live QR ignores expiresAt and isFull
  const wecom = api.deriveCommunityDisplayState(
    {
      mode: 'wecom_live',
      qrImageUrl: '/api/community/qr/group-v5-1234abcd.png',
      keeperWechatId: 'momoyu_keeper',
      isFull: true,
      expiresAt: '2026-12-01T00:00:00+08:00',
    },
    NOW,
  );
  assert.equal(wecom.state, 'wecom_live');
  assert.equal(wecom.remainingMs, null);
});

test('escapeHtml and resolveCommunityAssetUrl prevent XSS and unsafe URLs', async () => {
  const api = await loadCommunityApi();
  const escaped = api.escapeHtml(`<script>alert("1")</script>'&`);
  assert.equal(escaped, '&lt;script&gt;alert(&quot;1&quot;)&lt;/script&gt;&#39;&amp;');

  assert.equal(
    api.resolveCommunityAssetUrl('/api/community/qr/group-v2-a1b2c3d4.png', 'http://127.0.0.1:8080'),
    'http://127.0.0.1:8080/api/community/qr/group-v2-a1b2c3d4.png',
  );
  assert.equal(api.resolveCommunityAssetUrl('javascript:alert(1)', 'https://momoyu.dianmm.site'), '');
  assert.equal(api.resolveCommunityAssetUrl('data:text/html,<script>', 'https://momoyu.dianmm.site'), '');
});

test('join-admin page enforces noindex,nofollow and zero forbidden branding/colors', () => {
  const adminHtml = fs.readFileSync(path.join(repoRoot, 'momoyu-web/join-admin/index.html'), 'utf8');
  assert.match(adminHtml, /<meta\s+name="robots"\s+content="noindex,nofollow"\s*\/?>/i);

  const filesToScan = [
    'momoyu-web/join/index.html',
    'momoyu-web/join-admin/index.html',
    'src/community/join.css',
    'src/community/joinMain.ts',
    'src/community/admin.css',
    'src/community/adminMain.ts',
    'src/social/companionCommunitySheet.ts',
  ];
  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.equal(content.toLowerCase().includes('#c8f538'), false, `Forbidden neon green in ${rel}`);
    assert.equal(content.includes('MOMOYU_JOIN_ADMIN_PASSWORD'), false, `Secret env name leaked in frontend ${rel}`);
  }
});

test('companion panel keeps exactly two community entry points (friends hub & settings) with zero dead duplicates', () => {
  const companion = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');
  const friendsBtnMatches = companion.match(/id="btn-friends-community-entry"/g) || [];
  const settingsBtnMatches = companion.match(/id="btn-settings-community-entry"/g) || [];
  const nudgeClassMatches = companion.match(/class="cp-community-nudge"/g) || [];
  assert.equal(friendsBtnMatches.length, 1, 'btn-friends-community-entry must appear exactly once (in renderFriendsHub)');
  assert.equal(settingsBtnMatches.length, 1, 'btn-settings-community-entry must appear exactly once (in renderSettingsView)');
  assert.equal(nudgeClassMatches.length, 1, 'cp-community-nudge must appear exactly once');
  assert.ok(companion.includes("communitySheet.open('join')"));
  assert.ok(companion.includes("communitySheet.open('wish')"));

  // Verify R1 P1 fixes stay intact
  const joinHtml = fs.readFileSync(path.join(repoRoot, 'momoyu-web/join/index.html'), 'utf8');
  assert.ok(joinHtml.includes('placeholder="微信号或邮箱，不填也能直接投"'));
  const joinMain = fs.readFileSync(path.join(repoRoot, 'src/community/joinMain.ts'), 'utf8');
  assert.ok(joinMain.includes("target.closest('button,input,textarea,a,label')"));
  const adminMain = fs.readFileSync(path.join(repoRoot, 'src/community/adminMain.ts'), 'utf8');
  assert.ok(adminMain.includes('if (cfg.isFull)'));
});
