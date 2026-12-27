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

test('direct install update preserves full UpdateInfo payload, switches action to install-update, and sanitizes GitHub URLs', async () => {
  const mod = await loadUpdateModel();

  const norm = mod.normalizeUpdateInfo({
    currentVersion: '0.6.4',
    latestVersion: '0.6.5',
    hasUpdate: true,
    releaseUrl: 'https://github.com/Baymaxxx/momoyu-pet/releases/tag/v0.6.5',
    changelogUrl: 'https://github.com/Baymaxxx/momoyu-pet/releases/tag/v0.6.5',
    assetName: 'Momoyu_0.6.5-macos-universal.dmg',
    downloadUrl: 'https://momoyu.dianmm.site/downloads/Momoyu_0.6.5_macos.dmg',
    downloadUrls: [
      'https://momoyu.dianmm.site/downloads/Momoyu_0.6.5_macos.dmg',
      'https://www.dianmm.site/momoyu/downloads/Momoyu_0.6.5_macos.dmg',
    ],
    assetSha256: '0fdbdd8d44a9ba216be6f44bd49643bff18796fa6c401e8bd78602d84c2a3d23',
    assetSize: 17324815,
    installKind: 'macos-dmg',
    notesSummary: '防打扰默认设置优化',
    releaseNotes: ['8项防打扰默认设置优化'],
  });

  assert.equal(norm.assetName, 'Momoyu_0.6.5-macos-universal.dmg');
  assert.equal(norm.downloadUrl, 'https://momoyu.dianmm.site/downloads/Momoyu_0.6.5_macos.dmg');
  assert.equal(norm.downloadUrls.length, 2);
  assert.equal(norm.assetSha256, '0fdbdd8d44a9ba216be6f44bd49643bff18796fa6c401e8bd78602d84c2a3d23');
  assert.equal(norm.assetSize, 17324815);
  assert.deepEqual(norm.releaseNotes, ['8项防打扰默认设置优化']);
  assert.equal(norm.rawInfo.assetName, 'Momoyu_0.6.5-macos-universal.dmg');

  assert.equal(mod.canDirectInstallUpdate(makeHotStatus(), norm), true);
  assert.equal(
    mod.canDirectInstallUpdate(makeHotStatus({ isStorePackaged: true }), norm),
    false,
  );

  const directCtrl = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus(),
    pendingUpdate: norm,
    contentPack: null,
    feedback: null,
  });
  assert.equal(directCtrl.action, 'install-update');
  assert.equal(directCtrl.disabled, false);
  assert.equal(directCtrl.settingsButtonLabel, '立即更新');
  assert.equal(directCtrl.footerButtonLabel, '新版 v0.6.5 →');
  assertNoBannedCopy('directCtrl.footer', directCtrl.footerButtonLabel);

  const downloadingCtrl = mod.deriveUpdateControlState({
    busy: 'downloading',
    hotStatus: makeHotStatus(),
    pendingUpdate: norm,
    contentPack: null,
    feedback: { kind: 'native-update', message: '正在下载 v0.6.5 安装包…', tone: 'accent' },
  });
  assert.equal(downloadingCtrl.action, 'none');
  assert.equal(downloadingCtrl.disabled, true);
  assert.equal(downloadingCtrl.settingsButtonLabel, '下载中…');
  assert.equal(downloadingCtrl.footerButtonLabel, '下载中…');

  const payload = mod.toRustUpdateInfoPayload(norm);
  assert.equal(payload.releaseUrl, 'https://momoyu.dianmm.site/');
  assert.equal(payload.changelogUrl, 'https://momoyu.dianmm.site/');
  assert.equal(payload.downloadUrl, 'https://momoyu.dianmm.site/downloads/Momoyu_0.6.5_macos.dmg');
  assert.equal(payload.assetSize, 17324815);

  assert.equal(
    mod.sanitizeDomesticReleaseUrl('https://github.com/Baymaxxx/momoyu-pet/releases/tag/v0.6.5'),
    'https://momoyu.dianmm.site/',
  );
  assert.equal(
    mod.sanitizeDomesticReleaseUrl('https://momoyu.dianmm.site/'),
    'https://momoyu.dianmm.site/',
  );
  assert.equal(
    mod.sanitizeDomesticReleaseUrl('https://www.dianmm.site/momoyu/'),
    'https://momoyu.dianmm.site/',
  );
  assert.equal(
    mod.sanitizeDomesticReleaseUrl('https://lingjidan.cn/'),
    'https://momoyu.dianmm.site/',
  );
  assert.equal(mod.sanitizeDomesticReleaseUrl(''), 'https://momoyu.dianmm.site/');
});

test('overlay home corner update button stays hidden when up-to-date and syncs across available, staged, busy, and retry states', async () => {
  const mod = await loadUpdateModel();

  // 1. Quiet default: up-to-date hides corner button
  const quiet = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7' }),
    pendingUpdate: mod.normalizeUpdateInfo({
      currentVersion: '0.6.7',
      latestVersion: '0.6.7',
      hasUpdate: false,
    }),
    contentPack: null,
    feedback: null,
  });
  assert.equal(quiet.cornerVisible, false);
  assert.equal(quiet.cornerLabel, '');

  // 2. Store-managed app keeps corner button hidden even if native metadata reports hasUpdate
  const storeQuiet = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7', isStorePackaged: true, webOtaAllowed: false }),
    pendingUpdate: mod.normalizeUpdateInfo({
      currentVersion: '0.6.7',
      latestVersion: '0.6.8',
      hasUpdate: true,
      installKind: 'windows-msix-store',
    }),
    contentPack: null,
    feedback: null,
  });
  assert.equal(storeQuiet.cornerVisible, false);

  // 3. Background checking with no update keeps corner button hidden
  const quietChecking = mod.deriveUpdateControlState({
    busy: 'checking',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7' }),
    pendingUpdate: null,
    contentPack: null,
    feedback: null,
  });
  assert.equal(quietChecking.cornerVisible, false);

  // 4. Native new version shows compact corner capsule with version & syncs action with settings button
  const nativeInfo = mod.normalizeUpdateInfo({
    currentVersion: '0.6.7',
    latestVersion: '0.6.8',
    hasUpdate: true,
    downloadUrl: 'https://momoyu.dianmm.site/downloads/Momoyu_0.6.8_macos.dmg',
    releaseUrl: 'https://momoyu.dianmm.site/',
    installKind: 'macos-dmg',
  });
  const nativeAvail = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7' }),
    pendingUpdate: nativeInfo,
    contentPack: null,
    feedback: null,
  });
  assert.equal(nativeAvail.cornerVisible, true);
  assert.equal(nativeAvail.cornerLabel, '更新 v0.6.8');
  assert.equal(nativeAvail.cornerTone, 'accent');
  assert.equal(nativeAvail.action, 'install-update');
  assert.equal(nativeAvail.settingsButtonLabel, '立即更新');
  assertNoBannedCopy('nativeAvail.cornerLabel', nativeAvail.cornerLabel);
  assertNoBannedCopy('nativeAvail.cornerTitle', nativeAvail.cornerTitle);

  // 5. Clicking corner button enters downloading state (disabled & synced with settings)
  const downloading = mod.deriveUpdateControlState({
    busy: 'downloading',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7' }),
    pendingUpdate: nativeInfo,
    contentPack: null,
    feedback: { kind: 'native-update', message: '正在下载 v0.6.8 安装包…', tone: 'accent' },
  });
  assert.equal(downloading.cornerVisible, true);
  assert.equal(downloading.disabled, true);
  assert.equal(downloading.cornerLabel, '下载中…');
  assert.equal(downloading.settingsButtonLabel, '下载中…');
  assert.equal(downloading.cornerTone, 'accent');

  // 6. Failed download surfaces synchronized retry state on both corner and settings buttons
  const retryNative = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7' }),
    pendingUpdate: nativeInfo,
    contentPack: null,
    feedback: { kind: 'error', message: '自动下载未成功，已为你打开国内官网下载页', tone: 'error' },
  });
  assert.equal(retryNative.cornerVisible, true);
  assert.equal(retryNative.disabled, false);
  assert.equal(retryNative.action, 'install-update');
  assert.equal(retryNative.cornerLabel, '重试更新');
  assert.equal(retryNative.settingsButtonLabel, '重试更新');
  assert.equal(retryNative.cornerTone, 'error');
  assert.equal(retryNative.feedbackTone, 'error');

  // 7. Staged Layer B small update shows refresh pill & supports applying / retry states without geek copy
  const stagedReady = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7', stagedWebVersion: '0.6.7-hot.1' }),
    pendingUpdate: null,
    contentPack: null,
    feedback: null,
  });
  assert.equal(stagedReady.cornerVisible, true);
  assert.equal(stagedReady.action, 'apply-staged');
  assert.equal(stagedReady.cornerLabel, '刷新生效');
  assert.equal(stagedReady.settingsButtonLabel, '刷新生效');
  assertNoBannedCopy('stagedReady.cornerLabel', stagedReady.cornerLabel);
  assertNoBannedCopy('stagedReady.cornerTitle', stagedReady.cornerTitle);

  const applying = mod.deriveUpdateControlState({
    busy: 'applying',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7', stagedWebVersion: '0.6.7-hot.1' }),
    pendingUpdate: null,
    contentPack: null,
    feedback: null,
  });
  assert.equal(applying.cornerVisible, true);
  assert.equal(applying.disabled, true);
  assert.equal(applying.cornerLabel, '刷新生效中…');
  assert.equal(applying.settingsButtonLabel, '刷新生效中…');

  const retryStaged = mod.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus({ nativeVersion: '0.6.7', stagedWebVersion: '0.6.7-hot.1' }),
    pendingUpdate: null,
    contentPack: null,
    feedback: { kind: 'error', message: '暂时未能应用小更新，请重启后再试', tone: 'error' },
  });
  assert.equal(retryStaged.cornerVisible, true);
  assert.equal(retryStaged.action, 'apply-staged');
  assert.equal(retryStaged.cornerLabel, '重试刷新');
  assert.equal(retryStaged.settingsButtonLabel, '重试刷新');
  assert.equal(retryStaged.cornerTone, 'error');
});
