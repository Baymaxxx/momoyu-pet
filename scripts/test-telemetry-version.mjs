#!/usr/bin/env node
/**
 * Unit tests for:
 * 1. Client telemetry version resolution & flushTelemetry (src/analytics/telemetry.ts)
 * 2. Official website anonymous analytics helpers (src/analytics/webAnalytics.ts)
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const pkgJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadTelemetryModule({
  buildAppVersion = pkgJson.version,
  buildHotBundleVersion = '',
} = {}) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/analytics/telemetry.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    define: {
      __MOMOYU_APP_VERSION__: JSON.stringify(buildAppVersion),
      __MOMOYU_HOT_BUNDLE_VERSION__: JSON.stringify(buildHotBundleVersion),
    },
    plugins: [
      {
        name: 'stub-tauri-core',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\/core$/ }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: `
              export async function invoke(cmd, args) {
                if (typeof globalThis.__TEST_TAURI_INVOKE__ === 'function') {
                  return globalThis.__TEST_TAURI_INVOKE__(cmd, args);
                }
                return null;
              }
            `,
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

async function loadWebAnalyticsModule() {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/analytics/webAnalytics.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
    removeItem(k) {
      store.delete(k);
    },
    clear() {
      store.clear();
    },
  };
}

test('resolveTelemetryAppVersion never falls back to hardcoded 0.6.0 and respects priority', async () => {
  const mod = await loadTelemetryModule({ buildAppVersion: pkgJson.version, buildHotBundleVersion: '' });
  mod.resetTelemetryVersionCacheForTest();

  // Default uses package.json build version (e.g. 0.6.2), never stale 0.6.0
  assert.equal(mod.resolveTelemetryAppVersion(), pkgJson.version);
  assert.notEqual(mod.resolveTelemetryAppVersion(), '0.6.0');

  // Hot-update active bundle wins over native version
  assert.equal(
    mod.resolveTelemetryAppVersion({
      hotStatus: { nativeVersion: '0.6.2', activeWebVersion: '0.6.2-hot.2' },
    }),
    '0.6.2-hot.2',
  );

  // If hot bundle does not start with nativeVersion, combine cleanly
  assert.equal(
    mod.resolveTelemetryAppVersion({
      hotStatus: { nativeVersion: '0.6.2', activeWebVersion: 'patch-9' },
    }),
    '0.6.2+patch-9',
  );

  // Native version without active hot bundle
  assert.equal(
    mod.resolveTelemetryAppVersion({
      hotStatus: { nativeVersion: 'v0.6.3', activeWebVersion: null },
    }),
    '0.6.3',
  );

  // Explicit version overrides everything and strips leading v
  assert.equal(
    mod.resolveTelemetryAppVersion({
      explicitVersion: 'v0.6.9-beta',
      hotStatus: { nativeVersion: '0.6.2', activeWebVersion: '0.6.2-hot.2' },
    }),
    '0.6.9-beta',
  );

  // Build-time hot bundle version injected by Vite define is honored when runtime status absent
  const hotMod = await loadTelemetryModule({
    buildAppVersion: '0.6.2',
    buildHotBundleVersion: '0.6.2-hot.2',
  });
  assert.equal(hotMod.resolveTelemetryAppVersion({ hotStatus: null }), '0.6.2-hot.2');
});

test('flushTelemetry automatically queries hot_update_status and sends real version to analytics_batch', async () => {
  const mod = await loadTelemetryModule({ buildAppVersion: '0.6.2', buildHotBundleVersion: '' });
  mod.resetTelemetryVersionCacheForTest();

  const ls = createMemoryStorage();
  const prevWindow = globalThis.window;
  const prevNav = globalThis.navigator;
  const prevInvoke = globalThis.__TEST_TAURI_INVOKE__;

  try {
    globalThis.window = {
      __TAURI_INTERNALS__: {},
      localStorage: ls,
      setTimeout: () => 1,
    };
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)' },
    });

    const rpcCalls = [];
    globalThis.__TEST_TAURI_INVOKE__ = async (cmd, args) => {
      if (cmd === 'hot_update_status') {
        return { nativeVersion: '0.6.2', activeWebVersion: '0.6.2-hot.2' };
      }
      if (cmd === 'social_rpc') {
        rpcCalls.push(args);
        return { ok: true };
      }
      return null;
    };

    mod.trackEvent('panel_open', { source: 'dblclick' });
    await mod.flushTelemetry();

    assert.equal(rpcCalls.length, 1);
    assert.equal(rpcCalls[0].operation, 'analytics_batch');
    assert.equal(rpcCalls[0].payload.appVersion, '0.6.2-hot.2');
    assert.equal(rpcCalls[0].payload.platform, 'macos');
    assert.equal(rpcCalls[0].payload.events.length, 1);

    // When hot_update_status fails, degrades cleanly to Vite-injected package.json version
    mod.resetTelemetryVersionCacheForTest();
    globalThis.__TEST_TAURI_INVOKE__ = async (cmd, args) => {
      if (cmd === 'hot_update_status') throw new Error('command unavailable');
      if (cmd === 'social_rpc') {
        rpcCalls.push(args);
        return { ok: true };
      }
      return null;
    };
    mod.trackEvent('tab_switch', { tab: 'toolbox' });
    await mod.flushTelemetry();

    assert.equal(rpcCalls.length, 2);
    assert.equal(rpcCalls[1].payload.appVersion, '0.6.2');
  } finally {
    globalThis.window = prevWindow;
    if (prevNav !== undefined) {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
    }
    globalThis.__TEST_TAURI_INVOKE__ = prevInvoke;
  }
});

test('webAnalytics normalizes dual-origin paths, filters self referrers, and persists attribution', async () => {
  const web = await loadWebAnalyticsModule();

  assert.equal(web.normalizeWebPath('/'), '/');
  assert.equal(web.normalizeWebPath('/momoyu'), '/');
  assert.equal(web.normalizeWebPath('/momoyu/'), '/');
  assert.equal(web.normalizeWebPath('/momoyu/tools/pdf'), '/tools/pdf/');
  assert.equal(web.normalizeWebPath('/tools/pdf/index.html'), '/tools/pdf/');
  assert.equal(web.normalizeWebPath('/momoyu/invite/'), '/invite/');
  assert.equal(web.normalizeWebPath('/privacy'), '/privacy/');

  assert.equal(web.extractRefHost('https://lingjidan.cn/tools/'), '');
  assert.equal(web.extractRefHost('https://www.dianmm.site/momoyu/'), '');
  assert.equal(web.extractRefHost('https://www.xiaohongshu.com/explore/123'), 'www.xiaohongshu.com');

  const first = web.extractAttribution({
    search: '?utm_source=xhs&utm_medium=video&utm_campaign=launch',
    referrer: 'https://www.xiaohongshu.com/discovery',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    platform: 'MacIntel',
  });
  assert.equal(first.utm_source, 'xhs');
  assert.equal(first.utm_medium, 'video');
  assert.equal(first.utm_campaign, 'launch');
  assert.equal(first.ref_host, 'www.xiaohongshu.com');
  assert.equal(first.os, 'macOS');
  assert.equal(first.device, 'desktop');

  // Subsequent internal navigation keeps first-touch attribution from sessionStorage
  const second = web.extractAttribution({
    search: '',
    referrer: 'https://lingjidan.cn/',
    stored: first,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148',
    platform: 'iPhone',
  });
  assert.equal(second.utm_source, 'xhs');
  assert.equal(second.ref_host, 'www.xiaohongshu.com');
  assert.equal(second.os, 'iOS');
  assert.equal(second.device, 'mobile');

  // Target classification
  assert.equal(web.classifyDownloadTarget('https://www.dianmm.site/momoyu/downloads/Momoyu_0.6.2_macos.dmg'), 'mac_dmg');
  assert.equal(web.classifyDownloadTarget('https://www.dianmm.site/momoyu/downloads/Momoyu_0.6.2_windows_x64.zip'), 'win_zip');
  assert.equal(web.classifyDownloadTarget('https://www.dianmm.site/momoyu/downloads/Momoyu_0.6.2_x64-setup.exe'), 'win_exe');
  assert.equal(web.classifyDownloadTarget('https://apps.microsoft.com/detail/9MWJ1R4VJP6S'), 'ms_store');
  assert.equal(web.classifyDownloadTarget('https://github.com/Baymaxxx/momoyu-pet'), 'github');
});
