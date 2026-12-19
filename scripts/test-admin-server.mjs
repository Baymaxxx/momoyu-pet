import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  createAdminServer,
  fnv1a32,
  normalizeId,
  computeRolloutBucket,
  evaluateRolloutFlag,
  createDefaultRolloutConfig,
  generateNextPackVersion,
  compareDotVersions,
  isAllowedCommunityProxyPath,
  redactSensitiveText,
  ROLLOUT_FEATURE_KEYS,
} from './momoyu-admin-server.mjs';
import * as frontendApp from './admin-ui/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function makeTempDirs() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-admin-test-'));
  return {
    root,
    rolloutFile: path.join(root, 'config', 'rollout-config.json'),
    directoryFile: path.join(root, 'secrets', 'whitelist-directory.json'),
    historyDir: path.join(root, 'history'),
    analyticsCacheDir: path.join(root, 'ops-health'),
    siteMirrorDir: path.join(root, 'site-mirror'),
    hotUpdateOutDir: path.join(root, 'dist-hot-update'),
    cleanup() {
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
}

function rawHttpRequest({ port, method = 'GET', reqPath = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const bodyBuf = body === null ? null : Buffer.isBuffer(body) ? body : Buffer.from(String(body), 'utf8');
    const finalHeaders = { ...headers };
    if (!finalHeaders.Host && !finalHeaders.host) {
      finalHeaders.Host = `127.0.0.1:${port}`;
    }
    if (bodyBuf && !finalHeaders['Content-Length'] && !finalHeaders['content-length']) {
      finalHeaders['Content-Length'] = String(bodyBuf.length);
    }
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method,
        headers: finalHeaders,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          const text = buf.toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({ status: res.statusCode, headers: res.headers, body: buf, text, json });
        });
      },
    );
    req.on('error', reject);
    if (bodyBuf) req.write(bodyBuf);
    req.end();
  });
}

function makeMockAnalyticsReport(days) {
  return {
    windowDays: days,
    generatedAt: '2026-12-19 11:30:00',
    excludeSmoke: true,
    smokeFilteredEvents: 0,
    dailyTrend: [
      { date: '2026-12-18', webPv: 40, webUv: 25, webDownloads: 6, desktopDau: 12, desktopEvents: 320 },
      { date: '2026-12-19', webPv: 60, webUv: 38, webDownloads: 9, desktopDau: 15, desktopEvents: 410 },
    ],
    recentEvents: [
      {
        createdAt: '2026-12-19 11:29:00',
        scope: 'desktop',
        eventName: 'app_heartbeat',
        platform: 'macos',
        appVersion: '0.6.5-hot.14',
        path: '',
        city: '上海市',
        os: '',
        browser: '',
        utmSource: '',
      },
    ],
    webFunnel: {
      pv: 100,
      uv: 63,
      totalEvents: 220,
      byDevice: { web_desktop: 50, web_mobile: 13 },
      mobileCopies: 2,
      byPage: [{ path: '/', pv: 70, uv: 50 }],
      byUtmSource: [{ source: 'direct', pv: 80, uv: 50, downloads: 12, dlClickers: 10 }],
      byTool: [{ toolId: 'copybook', users: 3, runs: 5, exports: 1, downloads: 0, copies: 0, total: 6 }],
      downloads: {
        totalClicks: 15,
        uniqueClickers: 12,
        conversionRatePct: 19.0,
        byTarget: { mac_dmg: 8, win_zip: 7 },
        byPlacement: { hero: 10, footer: 5 },
      },
      badgeShare: {
        challengeStart: 10,
        challengeDone: 8,
        saveCard: 2,
        copyLink: 1,
        postChallengeDownloads: 3,
        uniquePlayers: 6,
      },
      os: { macOS: 35, Windows: 20, iOS: 8 },
      browser: { chrome: 42, wechat: 12, xiaohongshu: 9 },
      country: { 中国: 60 },
      province: { 上海: 30 },
      city: { 上海市: 30 },
      network: { uniqueIps: 55, uvPerIp: 1.15 },
      engage: { samples: 50, avgDwellSec: 28.4, avgScrollPct: 48.2 },
    },
    desktopFunnel: {
      activeDevices: 15,
      totalEvents: 730,
      devices: { new: 5, returning: 10 },
      retention: {
        d1: { eligible: 12, returned: 9, ratePct: 75.0 },
        d7: { eligible: 4, returned: 2, ratePct: 50.0 },
      },
      byPlatform: { macos: 8, windows: 7 },
      byAppVersion: { '0.6.5-hot.14': 10, '0.6.5': 5 },
      pluginRanking: [{ pluginId: 'travel-frog', activeCats: 8, opens: 20, enables: 8, disables: 1 }],
      signals: { heartbeats: 400, workshopUses: 12, applyOk: 19, applyFail: 1, jsErrors: 0 },
      updateFailures: { '0.6.5-hot.14/timeout': 1 },
      updateSuccesses: { '0.6.5-hot.14': 19 },
      errors: {},
    },
  };
}

// ============================================================================
// 1. Static Syntax Check & Pure Algorithm Verification
// ============================================================================

test('syntax check: server and frontend app.js pass node --check with zero syntax errors', () => {
  execFileSync(process.execPath, ['--check', path.join(__dirname, 'momoyu-admin-server.mjs')], { stdio: 'pipe' });
  execFileSync(process.execPath, ['--check', path.join(__dirname, 'admin-ui', 'app.js')], { stdio: 'pipe' });
});

test('FNV-1a deterministic bucketing: backend & frontend produce identical vector & priority semantics', () => {
  const vectorInput = 'comedy_v1:2026-12-19:TEST00000001';
  const expectedHash = fnv1a32(vectorInput);
  const expectedBucket = expectedHash % 10000;

  // Verify frontend app.js matches backend bit-for-bit
  assert.equal(frontendApp.fnv1a32(vectorInput), expectedHash);
  assert.equal(frontendApp.computeRolloutBucket('comedy_v1', '2026-12-19', 'test00000001'), expectedBucket);
  assert.equal(computeRolloutBucket('comedy_v1', '2026-12-19', '  test00000001  '), expectedBucket);
  assert.ok(Number.isInteger(expectedBucket) && expectedBucket >= 0 && expectedBucket < 10000);

  // Known standard FNV-1a 32-bit sanity vectors
  assert.equal(fnv1a32(''), 0x811c9dc5);
  assert.equal(fnv1a32('a'), 0xe40c292c);
  assert.equal(fnv1a32('foobar'), 0xbf9cf968);

  // Verify exact priority chain
  const cfg = createDefaultRolloutConfig();
  // Default: 0% + allowPetIds=['42123CA90150']
  assert.equal(evaluateRolloutFlag('comedy_v1', cfg, { petId: '42123ca90150' }).hit, true);
  assert.equal(evaluateRolloutFlag('comedy_v1', cfg, { petId: '42123CA90150' }).reason, 'allow_pet_id');
  assert.equal(evaluateRolloutFlag('comedy_v1', cfg, { petId: 'TEST00000001' }).hit, false);
  assert.equal(evaluateRolloutFlag('comedy_v1', cfg, { petId: 'TEST00000001' }).reason, 'zero_percent');

  // allowAnonIds
  cfg.features.comedy_v1.allowAnonIds = ['ANON12345678'];
  assert.equal(evaluateRolloutFlag('comedy_v1', cfg, { anonId: 'anon12345678' }).hit, true);
  assert.equal(evaluateRolloutFlag('comedy_v1', cfg, { anonId: 'anon12345678' }).reason, 'allow_anon_id');

  // denyPetIds overrides allowPetIds and 100%
  cfg.features.comedy_v1.percent = 100;
  cfg.features.comedy_v1.denyPetIds = ['42123CA90150'];
  const denied = evaluateRolloutFlag('comedy_v1', cfg, { petId: '42123CA90150' });
  assert.equal(denied.hit, false);
  assert.equal(denied.reason, 'denied');
  assert.deepEqual(frontendApp.evaluateRolloutFlag('comedy_v1', cfg, { petId: '42123CA90150' }), denied);

  // killSwitch overrides everything
  cfg.features.comedy_v1.killSwitch = true;
  const killed = evaluateRolloutFlag('comedy_v1', cfg, { petId: '42123CA90150' });
  assert.equal(killed.hit, false);
  assert.equal(killed.reason, 'kill_switch');

  // Monotonic ramp: 5% -> 20% -> 50% -> 100% (once in, never dropped)
  cfg.features.comedy_v1.killSwitch = false;
  cfg.features.comedy_v1.denyPetIds = [];
  cfg.features.comedy_v1.allowPetIds = [];
  cfg.features.comedy_v1.allowAnonIds = [];
  const sampleIds = Array.from({ length: 200 }, (_, i) => `PET${String(i).padStart(9, '0')}`);
  const stages = [5, 20, 50, 100];
  let prevHits = new Set();
  for (const pct of stages) {
    cfg.features.comedy_v1.percent = pct;
    const curHits = new Set(sampleIds.filter((id) => evaluateRolloutFlag('comedy_v1', cfg, { petId: id }).hit));
    for (const id of prevHits) {
      assert.ok(curHits.has(id), `monotonic violation: ${id} dropped at ${pct}%`);
    }
    prevHits = curHits;
  }
  assert.equal(prevHits.size, sampleIds.length);
});

test('version generator & sensitive redaction helpers', () => {
  assert.equal(compareDotVersions('2026.12.19.1', '2026.12.14.5'), 1);
  assert.equal(compareDotVersions('2026.12.19.113500', '2026.12.19.2'), 1);
  const next = generateNextPackVersion(['2026.12.14.5', '2026.12.19.235959'], new Date('2026-12-19T12:00:00Z'));
  assert.equal(compareDotVersions(next, '2026.12.19.235959'), 1);

  const rawLog =
    '-----BEGIN PRIVATE KEY-----\nSECRET_KEY_BODY\n-----END PRIVATE KEY-----\nAuthorization: Bearer abcdef1234567890xyz\n{"password":"my-secret"}';
  const scrubbed = redactSensitiveText(rawLog);
  assert.ok(!scrubbed.includes('SECRET_KEY_BODY'));
  assert.ok(!scrubbed.includes('abcdef1234567890xyz'));
  assert.ok(!scrubbed.includes('my-secret'));
  assert.ok(scrubbed.includes('[REDACTED_PRIVATE_KEY]'));
});

test('community proxy path whitelist strictly allows only documented routes', () => {
  assert.equal(isAllowedCommunityProxyPath('GET', '/api/community/config'), true);
  assert.equal(isAllowedCommunityProxyPath('GET', '/api/community/qr/group_v12.png'), true);
  assert.equal(isAllowedCommunityProxyPath('POST', '/api/community/admin/login'), true);
  assert.equal(isAllowedCommunityProxyPath('PUT', '/api/community/admin/config'), true);
  assert.equal(isAllowedCommunityProxyPath('POST', '/api/community/admin/upload-qr'), true);
  assert.equal(isAllowedCommunityProxyPath('GET', '/api/community/admin/wishes'), true);
  assert.equal(isAllowedCommunityProxyPath('PATCH', '/api/community/admin/wishes/123'), true);

  // Blocked paths & traversal attempts
  assert.equal(isAllowedCommunityProxyPath('GET', '/api/community/qr/../secret.pem'), false);
  assert.equal(isAllowedCommunityProxyPath('GET', '/api/community/qr/a%2fb.png'), false);
  assert.equal(isAllowedCommunityProxyPath('DELETE', '/api/community/admin/wishes/123'), false);
  assert.equal(isAllowedCommunityProxyPath('POST', '/api/community/wishbox'), false);
  assert.equal(isAllowedCommunityProxyPath('GET', '/api/community/admin/other'), false);
  assert.equal(isAllowedCommunityProxyPath('PATCH', '/api/community/admin/wishes/abc'), false);
});

// ============================================================================
// 2. End-to-End Isolated HTTP Server Tests
// ============================================================================

test('full HTTP server integration: security gates, isolated storage, privacy boundary, simulator, analytics cache, origins, publish dry-run & proxy', async (t) => {
  const tmp = makeTempDirs();
  let analyticsRunCount = 0;
  let originsRunCount = 0;
  let publishSignCalls = [];
  let deployFastCalls = [];
  let proxyCalls = [];

  const livePayloadObj = {
    packVersion: '2026.12.14.5',
    updatedAt: '2026-12-14T05:51:29.664Z',
    pluginData: { 'travel-frog': { destinations: [] } },
  };
  const liveEnvelopeStr = JSON.stringify({
    algorithm: 'ed25519',
    payloadBase64: Buffer.from(JSON.stringify(livePayloadObj), 'utf8').toString('base64'),
    signatureHex: '00'.repeat(64),
  });

  const app = createAdminServer({
    port: 0,
    rolloutFile: tmp.rolloutFile,
    directoryFile: tmp.directoryFile,
    historyDir: tmp.historyDir,
    analyticsCacheDir: tmp.analyticsCacheDir,
    siteMirrorDir: tmp.siteMirrorDir,
    hotUpdateOutDir: tmp.hotUpdateOutDir,
    runAnalyticsReport: async (days) => {
      analyticsRunCount += 1;
      await new Promise((r) => setTimeout(r, 30));
      return makeMockAnalyticsReport(days);
    },
    fetchLiveContentPack: async () => ({
      envelope: JSON.parse(liveEnvelopeStr),
      payload: livePayloadObj,
      sha256: 'a'.repeat(64),
    }),
    runPublishContentPack: async ({ packVersion, hotUpdateOutDir }) => {
      publishSignCalls.push(packVersion);
      fs.mkdirSync(hotUpdateOutDir, { recursive: true });
      const currentRollout = JSON.parse(fs.readFileSync(tmp.rolloutFile, 'utf8'));
      const signed = {
        algorithm: 'ed25519',
        payloadBase64: Buffer.from(
          JSON.stringify({ packVersion, pluginData: { rollout: currentRollout } }),
          'utf8',
        ).toString('base64'),
        signatureHex: '11'.repeat(64),
      };
      fs.writeFileSync(path.join(hotUpdateOutDir, 'content-pack.json'), JSON.stringify(signed, null, 2));
      return {
        ok: true,
        code: 0,
        durationMs: 12,
        output: `[OK] signed content-pack.json packVersion=${packVersion}`,
      };
    },
    runDeployFast: async (opts) => {
      deployFastCalls.push(opts);
      return {
        ok: true,
        code: 0,
        durationMs: 18,
        output: opts.dryRun ? '=== [DRY-RUN] PASS ===' : '=== SYNC PASS ===',
      };
    },
    runOriginsVerify: async (mode) => {
      originsRunCount += 1;
      return {
        ok: true,
        verifiedAt: '2026-12-19T11:30:00+08:00',
        durationSec: 1.4,
        getEndpointsChecked: 15,
        non200: 0,
        mismatches: 0,
        issues: [],
        hotUpdate: {
          shanghai: { bundleVersion: '0.6.5-hot.14', manifestSigOk: true },
          'momoyu-cn': { bundleVersion: '0.6.5-hot.14', manifestSigOk: true },
          lingjidan: { bundleVersion: '0.6.5-hot.14', manifestSigOk: true },
        },
        signedEnvelopes: {
          '/hot-update/content-pack.json': {
            shanghai: { sigOk: true, version: '2026.12.14.5', error: '' },
          },
          '/hot-update/plugins-catalog.json': {
            shanghai: { sigOk: true, version: '2026.12.14.2', error: '' },
          },
        },
        releaseGuard: { ok: true, tagName: 'v0.6.5', htmlUrl: 'https://www.dianmm.site/momoyu/' },
        gateway: { skipped: false, healthOk: true, status: 200, elapsedMs: 25 },
        results: {
          '/hot-update/content-pack.json': {
            consistent: true,
            origins: {
              shanghai: { status: 200, bytes: 4054, sha256: 'abcdef1234567890', elapsedMs: 32 },
              'momoyu-cn': { status: 200, bytes: 4054, sha256: 'abcdef1234567890', elapsedMs: 41 },
              lingjidan: { status: 200, bytes: 4054, sha256: 'abcdef1234567890', elapsedMs: 39 },
            },
          },
        },
        modeEcho: mode,
      };
    },
    proxyCommunityRequest: async (reqInfo) => {
      proxyCalls.push(reqInfo);
      if (reqInfo.pathname === '/api/community/qr/test.png') {
        return { status: 200, headers: { 'content-type': 'image/png' }, body: Buffer.from([0x89, 0x50, 0x4e, 0x47]) };
      }
      if (reqInfo.pathname === '/api/community/admin/upload-qr') {
        return {
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: Buffer.from(
            JSON.stringify({
              ok: true,
              version: 9,
              receivedContentType: reqInfo.headers['content-type'],
              receivedBytes: reqInfo.bodyBuf?.length || 0,
            }),
          ),
        };
      }
      return {
        status: 200,
        headers: { 'content-type': 'application/json' },
        body: Buffer.from(
          JSON.stringify({
            ok: true,
            echoPath: reqInfo.pathname,
            echoSearch: reqInfo.search,
            hasAuth: Boolean(reqInfo.headers.authorization),
          }),
        ),
      };
    },
  });

  const info = await app.start();
  t.after(async () => {
    await app.stop();
    tmp.cleanup();
  });

  const port = info.port;
  assert.equal(info.host, '127.0.0.1');
  assert.ok(port > 0);

  // --- A. Static Assets & CSRF Token Injection ---
  const htmlRes = await rawHttpRequest({ port, reqPath: '/' });
  assert.equal(htmlRes.status, 200);
  assert.match(htmlRes.headers['content-type'], /text\/html/);
  assert.equal(htmlRes.headers['x-frame-options'], 'DENY');
  assert.ok(htmlRes.headers['content-security-policy']);
  const csrfMatch = htmlRes.text.match(/<meta name="momoyu-admin-csrf" content="([a-f0-9]{64})">/);
  assert.ok(csrfMatch, 'HTML must inject 32-byte hex CSRF meta token');
  const csrfToken = csrfMatch[1];
  assert.equal(csrfToken, app.getCsrfToken());

  const cssRes = await rawHttpRequest({ port, reqPath: '/styles.css' });
  assert.equal(cssRes.status, 200);
  assert.match(cssRes.headers['content-type'], /text\/css/);

  const jsRes = await rawHttpRequest({ port, reqPath: '/app.js' });
  assert.equal(jsRes.status, 200);
  assert.match(jsRes.headers['content-type'], /application\/javascript/);

  const healthRes = await rawHttpRequest({ port, reqPath: '/api/health' });
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.json.ok, true);
  assert.ok(!healthRes.text.includes(csrfToken), 'CSRF token must never leak in API responses');

  // --- B. Security Gates (Host / Origin / CSRF 403) ---
  const badHostGet = await rawHttpRequest({
    port,
    reqPath: '/api/health',
    headers: { Host: 'evil.rebind.test:8798' },
  });
  assert.equal(badHostGet.status, 403);
  assert.equal(badHostGet.json.error, 'INVALID_HOST');

  const badHostPut = await rawHttpRequest({
    port,
    method: 'PUT',
    reqPath: '/api/rollout',
    headers: { Host: 'evil.rebind.test:8798', 'X-Admin-CSRF': csrfToken },
    body: '{}',
  });
  assert.equal(badHostPut.status, 403);

  const badOriginPut = await rawHttpRequest({
    port,
    method: 'PUT',
    reqPath: '/api/rollout',
    headers: {
      Origin: 'https://evil.attacker.com',
      'X-Admin-CSRF': csrfToken,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  assert.equal(badOriginPut.status, 403);
  assert.equal(badOriginPut.json.error, 'INVALID_ORIGIN');

  const missingCsrfPut = await rawHttpRequest({
    port,
    method: 'PUT',
    reqPath: '/api/rollout',
    headers: { Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(missingCsrfPut.status, 403);
  assert.equal(missingCsrfPut.json.error, 'CSRF_FORBIDDEN');

  const wrongCsrfPut = await rawHttpRequest({
    port,
    method: 'PUT',
    reqPath: '/api/rollout',
    headers: {
      Origin: `http://localhost:${port}`,
      'X-Admin-CSRF': '0'.repeat(64),
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  assert.equal(wrongCsrfPut.status, 403);
  assert.equal(wrongCsrfPut.json.error, 'CSRF_FORBIDDEN');

  const optionsRes = await rawHttpRequest({ port, method: 'OPTIONS', reqPath: '/api/rollout' });
  assert.equal(optionsRes.status, 403);

  const authHeaders = {
    Host: `localhost:${port}`,
    Origin: `http://localhost:${port}`,
    'X-Admin-CSRF': csrfToken,
    'Content-Type': 'application/json',
  };

  // --- C. Rollout Config Read/Write & Strict Privacy Boundary ---
  const initRollout = await rawHttpRequest({ port, reqPath: '/api/rollout' });
  assert.equal(initRollout.status, 200);
  assert.equal(initRollout.json.fileExists, false);
  assert.deepEqual(Object.keys(initRollout.json.config.features), ROLLOUT_FEATURE_KEYS);
  assert.deepEqual(initRollout.json.config.features.comedy_v1.allowPetIds, ['42123CA90150']);

  // Inject forbidden personal notes / directory fields into rollout save payload — MUST BE STRIPPED!
  const craftedPayload = structuredClone(initRollout.json.config);
  craftedPayload.personalNote = '张三微信号 wxid_secret_999';
  craftedPayload.directory = [{ id: '42123CA90150', note: '私有个人备注' }];
  craftedPayload.features.comedy_v1.percent = 20;
  craftedPayload.features.comedy_v1.note = '群友昵称不应入库';
  craftedPayload.features.music_stage.killSwitch = true;
  craftedPayload.features.music_stage.percent = 80; // must be forced to 0 when killSwitch=true

  const saveRollout = await rawHttpRequest({
    port,
    method: 'PUT',
    reqPath: '/api/rollout',
    headers: authHeaders,
    body: JSON.stringify({ config: craftedPayload }),
  });
  assert.equal(saveRollout.status, 200);
  assert.equal(saveRollout.json.config.rolloutRevision, 2);
  assert.equal(saveRollout.json.config.features.comedy_v1.percent, 20);
  assert.equal(saveRollout.json.config.features.music_stage.killSwitch, true);
  assert.equal(saveRollout.json.config.features.music_stage.percent, 0);

  const rawSavedRolloutText = fs.readFileSync(tmp.rolloutFile, 'utf8');
  assert.ok(!rawSavedRolloutText.includes('wxid_secret_999'), 'WeChat ID must NEVER enter rollout-config.json');
  assert.ok(!rawSavedRolloutText.includes('私有个人备注'), 'Personal note must NEVER enter rollout-config.json');
  assert.ok(!rawSavedRolloutText.includes('群友昵称'), 'Feature-level note must NEVER enter rollout-config.json');
  assert.ok(!rawSavedRolloutText.includes('"directory"'), 'Directory key must NEVER enter rollout-config.json');

  // --- D. Off-Repo Whitelist Directory (chmod 0600) ---
  const initDir = await rawHttpRequest({ port, reqPath: '/api/rollout/directory' });
  assert.equal(initDir.status, 200);
  assert.equal(initDir.json.seeded, true);
  assert.equal(initDir.json.entries[0].id, '42123CA90150');

  const addDir = await rawHttpRequest({
    port,
    method: 'POST',
    reqPath: '/api/rollout/directory/entry',
    headers: authHeaders,
    body: JSON.stringify({ id: 'test00000001', kind: 'pet', note: '内测群友甲', group: '种子群' }),
  });
  assert.equal(addDir.status, 200);
  assert.equal(addDir.json.entries.length, 2);
  assert.equal(addDir.json.entry.id, 'TEST00000001');
  const dirMode = fs.statSync(tmp.directoryFile).mode & 0o777;
  assert.equal(dirMode, 0o600, 'whitelist-directory.json MUST have 0600 permissions');
  assert.ok(!fs.readFileSync(tmp.rolloutFile, 'utf8').includes('内测群友甲'));

  // --- E. Simulator HTTP Endpoint Matches Standard Vector ---
  const simRes = await rawHttpRequest({ port, reqPath: '/api/rollout/simulate?petId=TEST00000001' });
  assert.equal(simRes.status, 200);
  const expectedBucket = fnv1a32('comedy_v1:2026-12-19:TEST00000001') % 10000;
  assert.equal(simRes.json.results.comedy_v1.bucket, expectedBucket);
  assert.equal(simRes.json.results.music_stage.hit, false);
  assert.equal(simRes.json.results.music_stage.reason, 'kill_switch');

  // --- F. Live Diff, Dry-Run Publish, History & Rollback ---
  const diffRes = await rawHttpRequest({ port, reqPath: '/api/rollout/live-diff' });
  assert.equal(diffRes.status, 200);
  assert.equal(diffRes.json.livePackVersion, '2026.12.14.5');
  assert.equal(diffRes.json.liveHasRollout, false);
  assert.equal(diffRes.json.hasDiff, true);
  assert.equal(compareDotVersions(diffRes.json.suggestedNextPackVersion, '2026.12.14.5'), 1);

  const pubDryRes = await rawHttpRequest({
    port,
    method: 'POST',
    reqPath: '/api/rollout/publish',
    headers: authHeaders,
    body: JSON.stringify({ dryRun: true, note: '单测演练' }),
  });
  assert.equal(pubDryRes.status, 200);
  assert.equal(pubDryRes.json.ok, true);
  assert.equal(pubDryRes.json.dryRun, true);
  assert.equal(publishSignCalls.length, 1);
  assert.equal(deployFastCalls.length, 1);
  assert.equal(deployFastCalls[0].dryRun, true);
  assert.equal(fs.existsSync(path.join(tmp.siteMirrorDir, 'hot-update', 'content-pack.json')), false);

  const histRes = await rawHttpRequest({ port, reqPath: '/api/rollout/history' });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.json.items.length, 1);
  const snapId = histRes.json.items[0].id;

  // Reject path traversal in rollback
  const badRollback = await rawHttpRequest({
    port,
    method: 'POST',
    reqPath: '/api/rollout/rollback',
    headers: authHeaders,
    body: JSON.stringify({ snapshotId: '../rollout-config' }),
  });
  assert.equal(badRollback.status, 404);

  const okRollback = await rawHttpRequest({
    port,
    method: 'POST',
    reqPath: '/api/rollout/rollback',
    headers: authHeaders,
    body: JSON.stringify({ snapshotId: snapId, publish: false }),
  });
  assert.equal(okRollback.status, 200);
  assert.equal(okRollback.json.restoredFrom, snapId);

  // --- G. Analytics Shared Disk Cache (8797 format) & Re-entrancy Dedupe ---
  fs.mkdirSync(tmp.analyticsCacheDir, { recursive: true });
  const seededCache = {
    ok: true,
    days: 7,
    fetchedAt: Date.now(),
    fetchedAtText: '2026-12-19 11:30:00',
    cacheTtlSec: 300,
    report: makeMockAnalyticsReport(7),
  };
  fs.writeFileSync(path.join(tmp.analyticsCacheDir, 'momoyu-analytics-latest.json'), JSON.stringify(seededCache));

  const cachedAnalytics = await rawHttpRequest({ port, reqPath: '/api/analytics?days=7' });
  assert.equal(cachedAnalytics.status, 200);
  assert.equal(cachedAnalytics.json.source, 'disk-cache');
  assert.equal(analyticsRunCount, 0, 'fresh 8797 disk cache must not spawn analytics-report.mjs');

  // Force refresh concurrently (2 parallel calls must dedupe to 1 subprocess execution)
  const [f1, f2] = await Promise.all([
    rawHttpRequest({ port, reqPath: '/api/analytics?days=7&force=1' }),
    rawHttpRequest({ port, reqPath: '/api/analytics?days=7&force=1' }),
  ]);
  assert.equal(f1.status, 200);
  assert.equal(f2.status, 200);
  assert.equal(analyticsRunCount, 1, 'concurrent force refresh must be deduplicated');

  // --- H. Origins Verify 60s Cache ---
  const ov1 = await rawHttpRequest({ port, reqPath: '/api/origins/verify?mode=fast' });
  const ov2 = await rawHttpRequest({ port, reqPath: '/api/origins/verify?mode=fast' });
  assert.equal(ov1.status, 200);
  assert.equal(ov1.json.cached, false);
  assert.equal(ov2.json.cached, true);
  assert.equal(originsRunCount, 1);

  // --- I. Controlled Community Proxy Whitelist + Multipart ---
  const forbiddenProxy = await rawHttpRequest({ port, reqPath: '/api/community/admin/forbidden-endpoint' });
  assert.equal(forbiddenProxy.status, 403);
  assert.equal(forbiddenProxy.json.error, 'PROXY_PATH_FORBIDDEN');
  assert.equal(proxyCalls.length, 0);

  const wishesRes = await rawHttpRequest({
    port,
    reqPath: '/api/community/admin/wishes?category=hat&status=unread&evil=1',
    headers: { Authorization: 'Bearer tok_1234567890abcdef' },
  });
  assert.equal(wishesRes.status, 200);
  assert.equal(wishesRes.json.hasAuth, true);
  assert.equal(wishesRes.json.echoSearch, '?category=hat&status=unread', 'unsafe query params must be stripped');

  const qrRes = await rawHttpRequest({ port, reqPath: '/api/community/qr/test.png' });
  assert.equal(qrRes.status, 200);
  assert.equal(qrRes.headers['content-type'], 'image/png');
  assert.equal(qrRes.body[0], 0x89);

  // Multipart upload via proxy (requires CSRF token!)
  const boundary = '----MomoyuBoundaryTest';
  const mpBody = `--${boundary}\r\nContent-Disposition: form-data; name="slot"\r\n\r\ngroup\r\n--${boundary}--\r\n`;
  const mpRes = await rawHttpRequest({
    port,
    method: 'POST',
    reqPath: '/api/community/admin/upload-qr',
    headers: {
      Origin: `http://127.0.0.1:${port}`,
      'X-Admin-CSRF': csrfToken,
      Authorization: 'Bearer tok_1234567890abcdef',
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
    },
    body: mpBody,
  });
  assert.equal(mpRes.status, 200);
  assert.equal(mpRes.json.ok, true);
  assert.match(mpRes.json.receivedContentType, /multipart\/form-data/);
  assert.equal(mpRes.json.receivedBytes, Buffer.byteLength(mpBody));
});

test('analytics stale-cache fallback returns 200 with stale=true when live refresh fails', async (t) => {
  const tmp = makeTempDirs();
  fs.mkdirSync(tmp.analyticsCacheDir, { recursive: true });
  const staleEnvelope = {
    ok: true,
    days: 7,
    fetchedAt: Date.now() - 600 * 1000, // expired (>300s)
    fetchedAtText: '2026-12-19 10:00:00',
    cacheTtlSec: 300,
    report: makeMockAnalyticsReport(7),
  };
  fs.writeFileSync(path.join(tmp.analyticsCacheDir, 'momoyu-analytics-latest.json'), JSON.stringify(staleEnvelope));

  const app = createAdminServer({
    port: 0,
    rolloutFile: tmp.rolloutFile,
    directoryFile: tmp.directoryFile,
    historyDir: tmp.historyDir,
    analyticsCacheDir: tmp.analyticsCacheDir,
    runAnalyticsReport: async () => {
      throw new Error('ssh offline');
    },
  });
  const info = await app.start();
  t.after(async () => {
    await app.stop();
    tmp.cleanup();
  });

  const res = await rawHttpRequest({ port: info.port, reqPath: '/api/analytics?days=7' });
  assert.equal(res.status, 200);
  assert.equal(res.json.stale, true);
  assert.equal(res.json.source, 'stale-cache');
  assert.equal(res.json.report.webFunnel.pv, 100);
});

test('CLI entrypoint starts cleanly with MOMOYU_ADMIN_* env overrides on 127.0.0.1', async (t) => {
  const tmp = makeTempDirs();
  fs.mkdirSync(tmp.analyticsCacheDir, { recursive: true });
  fs.writeFileSync(
    path.join(tmp.analyticsCacheDir, 'momoyu-analytics-latest.json'),
    JSON.stringify({
      ok: true,
      days: 7,
      fetchedAt: Date.now(),
      fetchedAtText: '2026-12-19 11:30:00',
      cacheTtlSec: 300,
      report: makeMockAnalyticsReport(7),
    }),
  );

  const child = spawn(process.execPath, [path.join(__dirname, 'momoyu-admin-server.mjs')], {
    env: {
      ...process.env,
      MOMOYU_ADMIN_PORT: '0',
      MOMOYU_ADMIN_ROLLOUT_FILE: tmp.rolloutFile,
      MOMOYU_ADMIN_DIRECTORY_FILE: tmp.directoryFile,
      MOMOYU_ADMIN_HISTORY_DIR: tmp.historyDir,
      MOMOYU_ADMIN_ANALYTICS_CACHE_DIR: tmp.analyticsCacheDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  t.after(() => {
    child.kill('SIGTERM');
    tmp.cleanup();
  });

  const url = await new Promise((resolve, reject) => {
    let out = '';
    const timer = setTimeout(() => reject(new Error(`CLI startup timeout. stdout=${out}`)), 5000);
    child.stdout.on('data', (chunk) => {
      out += chunk.toString('utf8');
      const m = out.match(/http:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[0]);
      }
    });
    child.stderr.on('data', (chunk) => {
      out += chunk.toString('utf8');
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`CLI exited early with code ${code}: ${out}`));
    });
  });

  const port = Number(new URL(url).port);
  assert.ok(port > 0);
  const h = await rawHttpRequest({ port, reqPath: '/api/health' });
  assert.equal(h.status, 200);
  assert.equal(h.json.host, '127.0.0.1');
  const a = await rawHttpRequest({ port, reqPath: '/api/analytics?days=7' });
  assert.equal(a.status, 200);
  assert.equal(a.json.source, 'disk-cache');
});

