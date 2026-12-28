import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import gateway from '../server/gateway.cjs';

const salt = randomBytes(32).toString('hex');
const ip = '120.24.78.68';

test('离线地域、加盐哈希、内网与伪造字段过滤', () => {
  const p = gateway.profile(ip, salt);
  assert.equal(p.city, '深圳市');
  assert.equal(
    p.ip_hash,
    createHash('sha256')
      .update(salt + ip)
      .digest('hex')
      .slice(0, 12),
  );
  assert.notEqual(p.ip_hash, gateway.profile(ip, salt + 'x').ip_hash);
  for (const addr of ['::1', 'fc00::1', '10.0.1.1', '::ffff:192.168.1.2', '172.18.1.2']) {
    assert.equal(gateway.profile(addr, salt).country, 'local');
  }
  assert.equal(gateway.profile('invalid', salt).country, 'unknown');
  assert.deepEqual(
    gateway.sanitizeWebEventProps({
      ip,
      ip_hash: 'forged',
      city: 'bad',
      q: 'address ' + ip,
      ipv6: '::1',
      nested: { ip },
      referrer_host: 'a.co/secret',
      os: ' ios ',
      browser: 'wechat',
      count: 3,
      flag: false,
      'bad!': 0,
    }),
    { os: 'ios', browser: 'wechat', count: 3, flag: false },
  );
  assert.equal(
    gateway.sanitizeWebEventProps(Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i, 'a'.repeat(100)]))),
    null,
  );
});

async function bundle(name) {
  const { outputFiles } = await build({
    entryPoints: ['src/analytics/' + name + '.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    define: { 'import.meta.env': '{}' },
  });
  return import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
}

test('官网来源、内置浏览器、挑战、停留单次发送', async (t) => {
  const web = await bundle('webAnalytics');
  for (const [ua, browser] of [
    ['iPhone Safari XiaoHongShu/9', 'xiaohongshu'],
    ['Android Chrome/1 MicroMessenger', 'wechat'],
    ['Chrome/1 Edg/1', 'edge'],
    ['Firefox/1', 'firefox'],
    ['Safari/1', 'safari'],
    ['Chrome/1', 'chrome'],
  ]) {
    assert.equal(web.detectBrowser(ua), browser);
  }
  assert.equal(web.extractRefHost('https://X.com/path?k=a'), 'x.com');
  assert.equal(web.extractRefHost('http://' + ip), '');
  const blobs = [];
  const orig = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    if (orig) Object.defineProperty(globalThis, 'navigator', orig);
    else delete globalThis.navigator;
  });
  globalThis.window = Object.assign(new EventTarget(), {
    innerHeight: 100,
    scrollY: 80,
    location: { hostname: 'lingjidan.cn', pathname: '/' },
  });
  globalThis.document = Object.assign(new EventTarget(), {
    documentElement: { scrollHeight: 200 },
    visibilityState: 'hidden',
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: 'Android Chrome/1 MicroMessenger',
      sendBeacon(_, blob) {
        blobs.push(blob);
        return true;
      },
    },
  });
  web.initWebAnalytics();
  web.startChallenge(5);
  web.trackBadgeShare('challenge_done');
  web.trackDownloadClick('mac_dmg', 'hero');
  window.dispatchEvent(new Event('scroll'));
  window.scrollY = 0;
  document.dispatchEvent(new Event('visibilitychange'));
  window.dispatchEvent(new Event('pagehide'));
  const events = await Promise.all(blobs.map(async (b) => JSON.parse(await b.text()).events[0]));
  assert.deepEqual(
    events.map((e) => e.name),
    ['web_pv', 'web_challenge_start', 'web_badge_share', 'web_download_click', 'web_engage'],
  );
  assert.ok(events.every((e) => e.props.os === 'android' && e.props.browser === 'wechat'));
  assert.equal(events[1].props.challengeId, events[3].props.challengeId);
  assert.equal(events[4].props.max_scroll_pct, 80);
});

test('异常指纹限流及堆栈脱敏（含 win/kind/code 枚举与 ResizeObserver 过滤）', async () => {
  const { errorReporter } = await bundle('clientSignals');
  const sent = [];
  const report = errorReporter((name, props) => sent.push({ name, props }), 'main');
  // Benign ResizeObserver loop warnings must be suppressed completely
  report(null, 'ResizeObserver loop completed with undelivered notifications.', 'error');
  report(null, 'ResizeObserver loop limit exceeded', 'error');
  assert.equal(sent.length, 0);

  for (let i = 0; i < 12; i++) {
    const e = new TypeError('private' + Math.floor(i / 2));
    const fakeStackPath = ['', 'Users', 'private', 'source.js:12:34'].join('/');
    e.stack = `TypeError: private\n    at secret (${fakeStackPath})`;
    report(e, '', 'error');
  }
  assert.equal(sent.length, 5);
  assert.deepEqual(sent[0], {
    name: 'client_js_error',
    props: { name: 'TypeError', stack: '12:34', win: 'main', kind: 'error', code: 'js_exception' },
  });
  assert.doesNotMatch(JSON.stringify(sent), /private|secret/);

  // Verify DOMException / Tauri string rejection / ChunkLoadError classification (zero PII)
  const sent2 = [];
  const report2 = errorReporter((name, props) => sent2.push({ name, props }), 'menu');
  report2('secret rust error path /Users/foo', '', 'rejection');
  report2({ name: 'NotAllowedError', message: 'play blocked' }, '', 'rejection');
  report2(new Error('Failed to fetch dynamically imported module: /secret.js'), '', 'rejection');
  assert.deepEqual(
    sent2.map((x) => x.props),
    [
      { name: 'Error', stack: '', win: 'menu', kind: 'rejection', code: 'tauri_invoke_str' },
      { name: 'Error', stack: '', win: 'menu', kind: 'rejection', code: 'dom_not_allowed' },
      { name: 'Error', stack: sent2[2].props.stack, win: 'menu', kind: 'rejection', code: 'chunk_load' },
    ],
  );
  assert.doesNotMatch(JSON.stringify(sent2), /secret|Users|play blocked/);
});

test('每日聚合心跳、退出去重、热更和工坊成功操作', async (t) => {
  const signals = await bundle('clientSignals');
  const state = new Map();
  let tick;
  const storage = {
    getItem: (k) => state.get(k) ?? null,
    setItem: (k, v) => state.set(k, v),
    removeItem: (k) => state.delete(k),
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  globalThis.window = Object.assign(new EventTarget(), {
    localStorage: storage,
    setInterval: (fn) => {
      tick = fn;
    },
    setTimeout: () => 1,
  });
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  t.after(() => {
    delete globalThis.window;
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  signals.startHeartbeat();
  signals.countInput('pets');
  for (let i = 0; i < 110; i++) signals.countInput('keys');
  for (let i = 0; i < 30; i++) {
    now += 60000;
    tick();
  }
  window.dispatchEvent(new Event('beforeunload'));
  window.dispatchEvent(new Event('pagehide'));
  signals.workshopAction('cat-image-studio', '已保存 private.jpg');
  signals.reportHealthyBundle({ activeWebVersion: null });
  signals.reportHealthyBundle({ activeWebVersion: '1.2.3' });
  signals.reportHealthyBundle({ activeWebVersion: '1.2.3' });
  signals.updateResult('1.2.4', '签名错误 private');
  const q = JSON.parse(storage.getItem('momoyu_analytics_queue_v1'));
  assert.deepEqual(
    q.map((e) => e.name),
    ['app_heartbeat', 'app_heartbeat', 'plugin_action', 'hot_update_apply_ok', 'hot_update_apply_fail'],
  );
  assert.deepEqual(q[0].props, { online: '30_120m', keys: '100_999', pets: 1 });
  assert.doesNotMatch(JSON.stringify(q), /private/);
});

test('本地 PostgreSQL 验证两种网关入口及报表 SQL', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'momoyu-'));
  const run = (cmd, args, input) => execFileSync(cmd, args, { encoding: 'utf8', input });
  const data = join(dir, 'pg');
  run('initdb', ['-D', data, '-U', 'postgres', '--no-locale', '-E', 'UTF8']);
  run('pg_ctl', ['-D', data, '-l', join(dir, 'log'), '-o', '-k ' + dir + " -c listen_addresses=''", '-w', 'start']);
  t.after(() => {
    run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  });
  const query = (sql) => run('psql', ['-XAt', '-h', dir, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], sql);
  query(
    'create table analytics_events(anon_id text,created_at timestamptz,event_name text,platform text,props jsonb,app_version text);' +
      "insert into analytics_events select id, date_trunc('day',now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai' - days*interval '1 day', 'app_boot','windows','{}','1' from (values ('a',8),('a',7),('a',1),('b',8),('c',0)) v(id,days);" +
      "insert into analytics_events values('smoke',now(),'web_pv','web','{" +
      '"utm_source":"smoke_test","os":"ios"' +
      "}','web'),('w',now(),'web_pv','web','{" +
      '"browser":"wechat","ip_hash":"123456abcdef","os":"ios","city":"上海市","path":"/"' +
      "}','web'),('w2',now(),'web_pv','web','{" +
      '"browser":"safari","os":"iOS","path":"/tools/"' +
      "}','web'),('w3',now(),'web_pv','web','{" +
      '"browser":"chrome","os":"macos","path":"/"' +
      "}','web'),('w4',now(),'web_pv','web','{" +
      '"browser":"chrome","os":"macOS","path":"/"' +
      "}','web'),('w5',now(),'web_pv','web','{" +
      '"browser":"edge","os":"windows","path":"/"' +
      "}','web'),('w6',now(),'web_pv','web','{" +
      '"browser":"wechat","os":"android","path":"/"' +
      "}','web'),('w',now(),'web_download_click','web','{" +
      '"target":"mac_dmg","placement":"hero","os":"ios","demo_last_section":"switch","demo_sections":"f,s","demo_actions":2' +
      "}','web'),('w3',now() - interval '5 minutes','web_download_click','web','{" +
      '"target":"mac_dmg","placement":"hero","os":"macos","ip_hash":"aabbccddeeff","utm_source":"zhihu","ref_host":"www.zhihu.com","path":"/mac-desktop-cat/"' +
      "}','web'),('w4',now(),'web_download_click','web','{" +
      '"target":"anchor_get","placement":"hero","os":"macos"' +
      "}','web'),('w5',now(),'web_download_click','web','{" +
      '"target":"github","placement":"hero","os":"windows"' +
      "}','web'),('d_matched',now() - interval '2 minutes','app_boot','macos','{" +
      '"ip_hash":"aabbccddeeff","platform":"macos","install_channel":"mac_dmg_direct"' +
      "}','0.6.8'),('d_late',now() + interval '45 minutes','app_boot','macos','{" +
      '"ip_hash":"aabbccddeeff","platform":"macos","install_channel":"homebrew_cask"' +
      "}','0.6.8'),('w',now(),'web_demo_action','web','{" +
      '"section":"switch","action":"section_view"' +
      "}','web'),('w',now(),'web_demo_action','web','{" +
      '"section":"switch","action":"fx_play","mode":"comedy_webp"' +
      "}','web');",
  );
  const sql = run(process.execPath, ['scripts/analytics-report.mjs', '7', '--sql']);
  const report = JSON.parse(query(sql));
  const { webFunnel: w, desktopFunnel: d, clickToInstallFunnel: c2i, dailyTrend, recentEvents } = report;
  assert.equal(w.pv, 6);
  assert.equal(w.network.uvPerIp, 1);
  assert.equal(w.browser.wechat, 2);
  assert.deepEqual(w.os, { iOS: 2, macOS: 2, Windows: 1, Android: 1 });
  // anchor_get & github excluded from primary installer conversion rate and reported separately
  assert.equal(w.downloads.totalClicks, 2);
  assert.equal(w.downloads.uniqueClickers, 2);
  assert.equal(w.downloads.navAndGithubClicks, 2);
  assert.equal(w.downloads.navAndGithubClickers, 2);
  assert.deepEqual(w.downloads.nonInstallerByTarget, { anchor_get: 1, github: 1 });
  assert.equal(w.downloads.byTarget.anchor_get, undefined);
  assert.equal(w.downloads.byTarget.github, undefined);
  assert.equal(w.downloads.byTarget.mac_dmg, 2);
  // clickToInstallFunnel matches (ip_hash, os) within 30 minutes and excludes >30m late launch
  assert.equal(c2i.windowMinutes, 30);
  assert.equal(c2i.installerClicks, 2);
  assert.equal(c2i.installerClickers, 2);
  assert.equal(c2i.matchedInstalls, 1);
  assert.equal(c2i.clickToInstallRatePct, 50);
  assert.equal(c2i.bySource.some((s) => s.utmSource === 'zhihu' && s.refHost === 'www.zhihu.com' && s.matchedInstalls === 1), true);
  assert.equal(c2i.byPath.some((p) => p.path === '/mac-desktop-cat/' && p.matchedInstalls === 1), true);
  assert.equal(w.demoFunnel.overall.viewUv, 1);
  assert.equal(w.demoFunnel.overall.interactUv, 1);
  assert.equal(w.demoFunnel.overall.attributedDlUv, 1);
  assert.equal(w.demoFunnel.overall.dlConversionPct, 100);
  assert.equal(w.demoFunnel.fxModes.comedy_webp, 1);
  assert.equal(d.devices.new, 3);
  assert.equal(d.devices.returning, 1);
  assert.equal(d.byInstallChannel.mac_dmg_direct, 1);
  assert.equal(d.byInstallChannel.homebrew_cask, 1);
  assert.equal(d.retention.d7.ratePct, 50);
  assert.equal(d.retention.d1.ratePct, 50);
  assert.equal(Array.isArray(dailyTrend), true);
  assert.equal(dailyTrend.length, 7);
  assert.equal(dailyTrend[dailyTrend.length - 1].webPv, 6);
  assert.equal(dailyTrend[dailyTrend.length - 1].webDownloads, 2);
  assert.equal(dailyTrend[dailyTrend.length - 1].desktopDau, 3);
  assert.equal(dailyTrend.some((row) => row.webPv === 0 && row.desktopEvents === 0), true);
  assert.equal(Array.isArray(recentEvents), true);
  assert.ok(recentEvents.length > 0 && recentEvents.length <= 20);
  assert.equal(recentEvents.some((e) => e.utmSource === 'smoke_test'), false);
  assert.equal(recentEvents.some((e) => e.scope === 'web' && e.os === 'iOS' && e.city === '上海市'), true);
  assert.equal(recentEvents.every((e) => !('ip' in e) && !('ip_hash' in e)), true);
  process.env.PGHOST = dir;
  process.env.PGUSER = 'postgres';
  process.env.PGDATABASE = 'postgres';
  const received = [];
  const pool = {
    options: {},
    query: async (q, args) => {
      if (q.includes('insert into')) received.push(JSON.parse(args[2])[0]);
      return { rows: [{ uid: 'dummy' }] };
    },
    connect: async () => ({
      release() {},
      query: async (q, args) => {
        if (args) received.push(JSON.parse(args[2]).events[0]);
        return { rows: [{ data: { ok: true } }] };
      },
    }),
    end: async () => {},
  };
  const svc = await gateway.startGateway({ pool, salt, trustedProxy: true });
  try {
    for (const origin of ['https://momoyu.dianmm.site', 'https://lingjidan.cn', 'https://momoyu.dianmm.site.invalid']) {
      const allowed = !origin.endsWith('.invalid');
      const response = await fetch(svc.url + '/analytics/web', { method: 'OPTIONS', headers: { origin } });
      assert.equal(response.status, allowed ? 204 : 403);
      assert.equal(response.headers.get('access-control-allow-origin'), allowed ? origin : null);
    }
    for (const evName of ['web_engage', 'web_demo_action']) {
      const payload = {
        anonId: 'abcdefgh',
        events: [{ name: evName, props: { ip, ip_hash: 'fake', section: 'switch', action: 'fx_play' } }],
      };
      const res = await fetch(svc.url + '/analytics/web', {
        method: 'POST',
        headers: { 'x-pet-client-ip': ip, authorization: 'Bearer ' + randomBytes(32).toString('hex') },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 200);
      assert.equal((await res.json()).ok, true);
    }
    {
      const payload = {
        anonId: 'abcdefgh',
        events: [{ name: 'app_heartbeat', props: { ip, ip_hash: 'fake' } }],
      };
      const res = await fetch(svc.url + '/rest/v1/rpc/pet_social', {
        method: 'POST',
        headers: { 'x-forwarded-for': `${ip}, 10.0.0.1`, authorization: 'Bearer ' + randomBytes(32).toString('hex') },
        body: JSON.stringify({ operation: 'analytics_batch', payload }),
      });
      assert.equal(res.status, 200);
      assert.equal((await res.json()).ok, true);
    }
    assert.equal(received.length, 3);
    assert.deepEqual(received[0].props, { section: 'switch', action: 'fx_play', ...gateway.profile(ip, salt) });
    assert.deepEqual(received[1].props, { section: 'switch', action: 'fx_play', ...gateway.profile(ip, salt) });
    assert.deepEqual(received[2].props, gateway.profile(ip, salt));
    assert.equal(received[0].props.ip_hash, received[2].props.ip_hash, 'web & desktop analytics must share identical salted ip_hash');
    assert.equal(JSON.stringify(received[2].props).includes(ip), false, 'raw IP must never be stored');
  } finally {
    await svc.close();
  }
});

test('install_channel 规范化与 Web/测试环境优雅兜底', async () => {
  const telemetry = await bundle('telemetry');
  for (const ch of [
    'ms_store_msix',
    'homebrew_cask',
    'scoop',
    'ai_install_script',
    'win_nsis_exe',
    'win_portable_zip',
    'mac_dmg_direct',
  ]) {
    assert.equal(telemetry.normalizeInstallChannel(ch, 'windows'), ch);
  }
  assert.equal(telemetry.normalizeInstallChannel('unknown_channel', 'macos'), 'mac_dmg_direct');
  assert.equal(telemetry.normalizeInstallChannel('', 'windows'), 'win_portable_zip');
  assert.equal(await telemetry.resolveInstallChannel('macos'), 'mac_dmg_direct');
  assert.equal(await telemetry.resolveInstallChannel('windows'), 'win_portable_zip');
});
