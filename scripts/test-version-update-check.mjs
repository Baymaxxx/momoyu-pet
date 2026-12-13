#!/usr/bin/env node
/**
 * Unit tests for Momoyu version display & manual update check model:
 * - src/updateStatusModel.ts
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadUpdateModel() {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/updateStatusModel.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'stub-tauri',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents: 'export const invoke = async () => null; export const listen = async () => () => {};',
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

const BANNED_GEEK_WORDS = [
  '热更',
  '热更包',
  '热更新',
  'Layer A',
  'Layer B',
  'Layer C',
  'SHA-256',
  'manifest',
  'OTA',
  'Ed25519',
  '按需加载',
  'undefined',
  'NaN',
];

function assertNoBannedCopy(label, text) {
  for (const w of BANNED_GEEK_WORDS) {
    assert.equal(
      text.includes(w),
      false,
      `${label} must not contain banned copy "${w}", got: "${text}"`,
    );
  }
}

function makeHotStatus(overrides = {}) {
  return {
    isStorePackaged: false,
    webOtaAllowed: true,
    nativeVersion: '0.6.1',
    activeWebVersion: null,
    stagedWebVersion: null,
    pendingVerification: false,
    contentPackVersion: null,
    lastCheckedAt: null,
    lastError: null,
    lastRolledBackFrom: null,
    ...overrides,
  };
}

test('normalizeUpdateInfo reads Rust camelCase payloads and preserves snake_case compatibility', async () => {
  const mod = await loadUpdateModel();

  const camel = mod.normalizeUpdateInfo({
    currentVersion: '0.6.1',
    latestVersion: '0.6.2',
    hasUpdate: true,
    releaseUrl: 'https://lingjidan.cn/',
    installKind: 'macos-dmg',
    notesSummary: '新功能',
  });
  assert.equal(camel.currentVersion, '0.6.1');
  assert.equal(camel.latestVersion, '0.6.2');
  assert.equal(camel.hasUpdate, true);
  assert.equal(camel.releaseUrl, 'https://lingjidan.cn/');
  assert.equal(camel.installKind, 'macos-dmg');

  const snake = mod.normalizeUpdateInfo({
    current_version: 'v0.6.1',
    latest_version: 'v0.7.0',
    has_update: true,
    release_url: 'https://www.dianmm.site/momoyu/',
    install_kind: 'windows-installer',
  });
  assert.equal(snake.currentVersion, '0.6.1');
  assert.equal(snake.latestVersion, '0.7.0');
  assert.equal(snake.hasUpdate, true);
  assert.equal(snake.releaseUrl, 'https://www.dianmm.site/momoyu/');

  assert.equal(mod.normalizeUpdateInfo(null), null);
  assert.equal(mod.normalizeUpdateInfo({}), null);
});

test('buildVersionOverview formats warm user-facing version labels and badges without jargon', async () => {
  const mod = await loadUpdateModel();

  const base = mod.buildVersionOverview('0.6.1', makeHotStatus(), null, null);
  assert.equal(base.brandVersionLabel, '摸摸鱼 v0.6.1');
  assert.equal(base.statusBadge, '官方正式版');
  assertNoBannedCopy('base.brandVersionLabel', base.brandVersionLabel);
  assertNoBannedCopy('base.statusBadge', base.statusBadge);

  const synced = mod.buildVersionOverview(
    'v0.6.1',
    makeHotStatus({ activeWebVersion: '0.6.1-hot.2', contentPackVersion: '2026.12.13.8' }),
    { packVersion: '2026.12.13.8', updatedAt: '', extraQuickReplies: [], travelDestinations: [] },
    null,
  );
  assert.equal(synced.brandVersionLabel, '摸摸鱼 v0.6.1');
  assert.equal(synced.statusBadge, '已同步最新内容');
  assert.equal(synced.statusTone, 'green');
  assert.equal(synced.experiencePatchLabel, '0.6.1-hot.2');
  assertNoBannedCopy('synced.statusBadge', synced.statusBadge);

  const staged = mod.buildVersionOverview(
    '0.6.1',
    makeHotStatus({ stagedWebVersion: '0.6.1-hot.3' }),
    null,
    null,
  );
  assert.equal(staged.statusBadge, '小更新待生效');
  assert.equal(staged.statusTone, 'accent');
  assertNoBannedCopy('staged.statusBadge', staged.statusBadge);

  const store = mod.buildVersionOverview(
    '0.6.1',
    makeHotStatus({ isStorePackaged: true, webOtaAllowed: false }),
    null,
    null,
  );
  assert.equal(store.statusBadge, '商店版自动更新');
  assertNoBannedCopy('store.channelLabel', store.channelLabel);
});

test('evaluateManualUpdateCheck honestly classifies up-to-date, native update, staged update, store, and network errors', async () => {
  const mod = await loadUpdateModel();

  // 1. Up to date (no active hot patch)
  const upToDate = mod.evaluateManualUpdateCheck({
    hotStatus: makeHotStatus(),
    nativeInfo: mod.normalizeUpdateInfo({ currentVersion: '0.6.1', latestVersion: '0.6.1', hasUpdate: false }),
    contentPack: null,
  });
  assert.equal(upToDate.kind, 'up-to-date');
  assert.equal(upToDate.message, '已是最新版本');
  assertNoBannedCopy('upToDate', upToDate.message);

  // 2. Up to date + synced content
  const upToDateSynced = mod.evaluateManualUpdateCheck({
    hotStatus: makeHotStatus({ activeWebVersion: '0.6.1-hot.2' }),
    nativeInfo: mod.normalizeUpdateInfo({ currentVersion: '0.6.1', latestVersion: '0.6.1', hasUpdate: false }),
    contentPack: { packVersion: '2026.12.13.8', updatedAt: '', extraQuickReplies: [], travelDestinations: [] },
  });
  assert.equal(upToDateSynced.kind, 'up-to-date');
  assert.match(upToDateSynced.message, /已是最新版本.*已同步最新内容/);
  assertNoBannedCopy('upToDateSynced', upToDateSynced.message);

  // 3. New native version discovered
  const nativeUpdate = mod.evaluateManualUpdateCheck({
    hotStatus: makeHotStatus(),
    nativeInfo: mod.normalizeUpdateInfo({
      currentVersion: '0.6.1',
      latestVersion: '0.6.2',
      hasUpdate: true,
      releaseUrl: 'https://lingjidan.cn/',
    }),
    contentPack: null,
  });
  assert.equal(nativeUpdate.kind, 'native-update');
  assert.equal(nativeUpdate.message, '发现新版本 v0.6.2，前往更新');
  assertNoBannedCopy('nativeUpdate', nativeUpdate.message);

  // 4. Staged small update takes priority
  const staged = mod.evaluateManualUpdateCheck({
    hotStatus: makeHotStatus({ stagedWebVersion: '0.6.1-hot.3' }),
    nativeInfo: mod.normalizeUpdateInfo({ currentVersion: '0.6.1', latestVersion: '0.6.1', hasUpdate: false }),
    contentPack: null,
  });
  assert.equal(staged.kind, 'staged-update');
  assert.match(staged.message, /已同步最新小更新/);
  assert.match(staged.message, /重启后生效/);
  assertNoBannedCopy('staged', staged.message);

  // 5. Full network failure must never falsely claim "已是最新版本"
  const netErr = mod.evaluateManualUpdateCheck({
    hotStatus: makeHotStatus({ lastError: 'timeout' }),
    hotError: null,
    nativeInfo: null,
    nativeError: 'network down',
    contentPack: null,
  });
  assert.equal(netErr.kind, 'error');
  assert.equal(netErr.tone, 'error');
  assert.equal(netErr.message.includes('已是最新'), false);
  assertNoBannedCopy('netErr', netErr.message);

  // 6. Native check failed while content pack synced
  const partialErr = mod.evaluateManualUpdateCheck({
    hotStatus: makeHotStatus({ contentPackVersion: '2026.12.13.8' }),
    nativeInfo: null,
    nativeError: 'connect refused',
    contentPack: { packVersion: '2026.12.13.8', updatedAt: '', extraQuickReplies: [], travelDestinations: [] },
  });
  assert.equal(partialErr.kind, 'error');
  assert.match(partialErr.message, /暂未查到主程序版本/);
  assertNoBannedCopy('partialErr', partialErr.message);

  // 7. Store-managed channel
  const storeOk = mod.evaluateManualUpdateCheck({
    hotStatus: makeHotStatus({ isStorePackaged: true, webOtaAllowed: false, contentPackVersion: '2026.12.13.8' }),
    nativeInfo: mod.normalizeUpdateInfo({
      currentVersion: '0.6.1',
      latestVersion: '0.6.1',
      hasUpdate: false,
      installKind: 'windows-msix-store',
    }),
    contentPack: { packVersion: '2026.12.13.8', updatedAt: '', extraQuickReplies: [], travelDestinations: [] },
  });
  assert.equal(storeOk.kind, 'store-managed');
  assert.match(storeOk.message, /已同步最新内容/);
  assertNoBannedCopy('storeOk', storeOk.message);
});

test('deriveUpdateControlState synchronizes settings button and footer pill across all states', async () => {
  const mod = await loadUpdateModel();

  const checking = mod.deriveUpdateControlState({
    busy: 'checking',
    hotStatus: makeHotStatus(),
    pendingUpdate: null,
    contentPack: null,
    feedback: null,
  });
  assert.equal(checking.disabled, true);
  assert.equal(checking.action, 'none');
  assert.equal(checking.settingsButtonLabel, '检查中…');
  assert.equal(checking.footerButtonLabel, '检查中…');

  const staged = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus({ stagedWebVersion: '0.6.1-hot.3' }),
    pendingUpdate: null,
    contentPack: null,
    feedback: null,
  });
  assert.equal(staged.action, 'apply-staged');
  assert.equal(staged.highlight, true);
  assert.equal(staged.settingsButtonLabel, '刷新生效');
  assertNoBannedCopy('staged.footer', staged.footerButtonLabel);

  const hasNewVer = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus(),
    pendingUpdate: mod.normalizeUpdateInfo({
      currentVersion: '0.6.1',
      latestVersion: '0.6.2',
      hasUpdate: true,
      releaseUrl: 'https://lingjidan.cn/',
    }),
    contentPack: null,
    feedback: null,
  });
  assert.equal(hasNewVer.action, 'open-release');
  assert.equal(hasNewVer.highlight, true);
  assert.equal(hasNewVer.settingsButtonLabel, '前往更新');
  assert.equal(hasNewVer.footerButtonLabel, '新版 v0.6.2 →');

  const retryOnErr = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus(),
    pendingUpdate: null,
    contentPack: null,
    feedback: { kind: 'error', message: '网络不太顺畅，暂时无法检查更新，请稍后再试', tone: 'error' },
  });
  assert.equal(retryOnErr.action, 'check');
  assert.equal(retryOnErr.settingsButtonLabel, '重试检查');
  assert.equal(retryOnErr.feedbackTone, 'error');
});
