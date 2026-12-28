#!/usr/bin/env node
/**
 * Unit & structural tests for Momoyu Ceiling Update Experience (v0.6.8):
 * - 7-day snooze & legacy dismissed key migration (src/updateSnooze.ts)
 * - Value-first home update card visibility rules
 * - native_staged bottom-right corner capsule ("重启更新") & tooltip
 * - macOS installPathIssue (translocated / dmg_volume / read_only) guidance & reveal action
 * - Settings autoUpdateOnQuit toggle & structural wiring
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
    plugins: [
      {
        name: 'stub-tauri',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\// }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {};',
            loader: 'js',
          }));
        },
      },
    ],
  });
  const code = res.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

const BANNED_GEEK_WORDS = [
  '热更',
  '热更新',
  'Layer A',
  'Layer B',
  'Layer C',
  'SHA-256',
  'manifest',
  'OTA',
  'Ed25519',
  'undefined',
  'NaN',
];

function assertNoBannedCopy(label, text) {
  for (const w of BANNED_GEEK_WORDS) {
    assert.equal(
      String(text).includes(w),
      false,
      `${label} must not contain banned copy "${w}", got: "${text}"`,
    );
  }
}

function makeHotStatus(overrides = {}) {
  return {
    isStorePackaged: false,
    webOtaAllowed: true,
    nativeVersion: '0.6.7',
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

test('updateSnooze enforces 7-day expiry, migrates legacy dismissed key, and resets on newer version', async () => {
  const snooze = await loadTsModule('src/updateSnooze.ts');
  const t0 = 1_760_000_000_000;
  const storage = createMemoryStorage();

  assert.equal(snooze.isUpdateVersionSnoozed('0.6.8', { storage, nowMs: t0 }), false);

  const rec = snooze.snoozeUpdateVersion('v0.6.8', { storage, nowMs: t0 });
  assert.equal(rec.version, '0.6.8');
  assert.equal(rec.expiresAt - rec.snoozedAt, 7 * snooze.DAY_MS);

  // Still snoozed within 7 days for same version
  assert.equal(
    snooze.isUpdateVersionSnoozed('0.6.8', { storage, nowMs: t0 + 6 * snooze.DAY_MS }),
    true,
  );
  // Newer version bypasses snooze immediately
  assert.equal(
    snooze.isUpdateVersionSnoozed('0.6.9', { storage, nowMs: t0 + 1000 }),
    false,
  );
  // Expires cleanly after 7 days
  assert.equal(
    snooze.isUpdateVersionSnoozed('0.6.8', { storage, nowMs: t0 + 7 * snooze.DAY_MS + 1 }),
    false,
  );
  assert.equal(storage.getItem(snooze.UPDATE_SNOOZE_STORAGE_KEY), null);

  // Legacy permanent dismiss key migrates into 7-day snooze and cleans legacy key
  const legacyStorage = createMemoryStorage({
    [snooze.LEGACY_DISMISSED_UPDATE_KEY]: 'v0.6.8',
  });
  assert.equal(
    snooze.isUpdateVersionSnoozed('0.6.8', { storage: legacyStorage, nowMs: t0 }),
    true,
  );
  assert.equal(legacyStorage.getItem(snooze.LEGACY_DISMISSED_UPDATE_KEY), null);
  assert.ok(legacyStorage.getItem(snooze.UPDATE_SNOOZE_STORAGE_KEY));
  assert.equal(
    snooze.isUpdateVersionSnoozed('0.6.8', {
      storage: legacyStorage,
      nowMs: t0 + 7 * snooze.DAY_MS + 10,
    }),
    false,
  );

  // Explicit clear works
  snooze.snoozeUpdateVersion('0.6.8', { storage, nowMs: t0 });
  snooze.clearUpdateSnooze(storage);
  assert.equal(snooze.isUpdateVersionSnoozed('0.6.8', { storage, nowMs: t0 + 10 }), false);
});

test('shouldShowUpdateValueCard shows only on overlay home tabs when actionable and unsnoozed', async () => {
  const snooze = await loadTsModule('src/updateSnooze.ts');
  const model = await loadTsModule('src/updateStatusModel.ts');

  const stagedInfo = model.normalizeUpdateInfo({
    currentVersion: '0.6.7',
    latestVersion: '0.6.8',
    hasUpdate: true,
    stagedReady: true,
    releaseNotes: ['后台静默预下载，2 秒原地重启更新', '星夜工位与新版设置页同步打磨'],
    releaseUrl: 'https://momoyu.dianmm.site/',
    installKind: 'macos-app',
  });

  // Visible on home tabs (friends / cats / toolbox)
  for (const tab of ['friends', 'cats', 'toolbox']) {
    assert.equal(
      snooze.shouldShowUpdateValueCard({
        updateInfo: stagedInfo,
        hotStatus: makeHotStatus(),
        activeView: tab,
        busy: 'none',
        snoozed: false,
      }),
      true,
      `should show on ${tab}`,
    );
  }

  // Hidden on settings / subviews, when snoozed, when busy, or on MSIX Store builds
  assert.equal(
    snooze.shouldShowUpdateValueCard({
      updateInfo: stagedInfo,
      hotStatus: makeHotStatus(),
      activeView: 'settings',
      busy: 'none',
      snoozed: false,
    }),
    false,
  );
  assert.equal(
    snooze.shouldShowUpdateValueCard({
      updateInfo: stagedInfo,
      hotStatus: makeHotStatus(),
      activeView: 'toolbox',
      busy: 'none',
      snoozed: true,
    }),
    false,
  );
  assert.equal(
    snooze.shouldShowUpdateValueCard({
      updateInfo: stagedInfo,
      hotStatus: makeHotStatus(),
      activeView: 'toolbox',
      busy: 'downloading',
      snoozed: false,
    }),
    false,
  );
  assert.equal(
    snooze.shouldShowUpdateValueCard({
      updateInfo: stagedInfo,
      hotStatus: makeHotStatus({ isStorePackaged: true }),
      activeView: 'toolbox',
      busy: 'none',
      snoozed: false,
    }),
    false,
  );
});

test('native_staged state produces warm corner capsule "重启更新", rich tooltip, and 2s restart controls', async () => {
  const model = await loadTsModule('src/updateStatusModel.ts');

  const stagedInfo = model.normalizeUpdateInfo({
    currentVersion: '0.6.7',
    latestVersion: '0.6.8',
    hasUpdate: true,
    stagedReady: true,
    stagedFileSize: 16_800_000,
    installKind: 'macos-app',
    assetName: 'Momoyu_0.6.8-macos-universal.app.tar.gz',
    downloadUrl: 'https://momoyu.dianmm.site/downloads/Momoyu_0.6.8-macos-universal.app.tar.gz',
    releaseNotes: ['退出时自动静默升级，打字零打断', '新增星夜工位深色质感主题'],
  });
  assert.equal(stagedInfo.stagedReady, true);
  assert.equal(stagedInfo.stagedFileSize, 16_800_000);
  assert.equal(stagedInfo.installPathIssue, null);

  const overview = model.buildVersionOverview('0.6.7', makeHotStatus(), null, stagedInfo);
  assert.equal(overview.statusBadge, 'v0.6.8 已就绪');
  assert.equal(overview.statusTone, 'accent');
  assertNoBannedCopy('overview.statusBadge', overview.statusBadge);

  const ctrlAutoOn = model.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus(),
    pendingUpdate: stagedInfo,
    contentPack: null,
    feedback: null,
    autoUpdateOnQuit: true,
  });
  assert.equal(ctrlAutoOn.action, 'install-update');
  assert.equal(ctrlAutoOn.cornerVisible, true);
  assert.equal(ctrlAutoOn.cornerLabel, '重启更新');
  assert.equal(ctrlAutoOn.cornerTone, 'accent');
  assert.equal(ctrlAutoOn.settingsButtonLabel, '2 秒重启更新');
  assert.match(ctrlAutoOn.cornerTitle, /v0\.6\.8 已准备就绪：退出时自动静默升级，打字零打断/);
  assert.match(ctrlAutoOn.cornerTitle, /2 秒重启，或退出时自动升级/);
  assert.match(ctrlAutoOn.feedbackText, /退出自动装，或点此 2 秒重启/);
  assertNoBannedCopy('ctrlAutoOn.cornerTitle', ctrlAutoOn.cornerTitle);
  assertNoBannedCopy('ctrlAutoOn.feedbackText', ctrlAutoOn.feedbackText);

  const ctrlAutoOff = model.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus(),
    pendingUpdate: stagedInfo,
    contentPack: null,
    feedback: null,
    autoUpdateOnQuit: false,
  });
  assert.equal(ctrlAutoOff.cornerTitle.includes('退出时自动升级'), false);
  assert.match(ctrlAutoOff.feedbackText, /点此 2 秒原地重启/);
});

test('installPathIssue surfaces macOS dmg_volume / translocated / read_only guidance cleanly', async () => {
  const model = await loadTsModule('src/updateStatusModel.ts');

  for (const issue of ['dmg_volume', 'translocated']) {
    const info = model.normalizeUpdateInfo({
      currentVersion: '0.6.7',
      latestVersion: '0.6.8',
      hasUpdate: true,
      installKind: 'macos-app',
      installPathIssue: issue,
    });
    assert.equal(info.installPathIssue, issue);
    assert.equal(model.canDirectInstallUpdate(makeHotStatus(), info), false);

    const overview = model.buildVersionOverview('0.6.7', makeHotStatus(), null, info);
    assert.equal(overview.statusBadge, '应用位置受限');

    const ctrl = model.deriveUpdateControlState({
      busy: 'none',
      hotStatus: makeHotStatus(),
      pendingUpdate: info,
      contentPack: null,
      feedback: null,
    });
    assert.equal(ctrl.action, 'reveal-applications');
    assert.equal(ctrl.settingsButtonLabel, '打开应用程序');
    assert.equal(ctrl.cornerVisible, true);
    assert.equal(ctrl.cornerLabel, '移入应用');
    assertNoBannedCopy(`ctrl(${issue}).feedbackText`, ctrl.feedbackText);

    const guide = model.describeInstallPathIssue(issue);
    assert.equal(guide.canRevealApplications, true);
    assert.equal(guide.buttonLabel, '打开应用程序文件夹');
    assertNoBannedCopy(`guide(${issue}).body`, guide.body);
  }

  const roInfo = model.normalizeUpdateInfo({
    currentVersion: '0.6.7',
    latestVersion: '0.6.8',
    hasUpdate: true,
    installKind: 'macos-app',
    installPathIssue: 'read_only',
  });
  const roCtrl = model.deriveUpdateControlState({
    busy: 'none',
    hotStatus: makeHotStatus(),
    pendingUpdate: roInfo,
    contentPack: null,
    feedback: null,
  });
  assert.equal(roCtrl.action, 'open-release');
  assert.equal(roCtrl.settingsButtonLabel, '前往官网');
});

test('companion UI, desktop main, and NSIS hooks wire all ceiling update controls', () => {
  const menuHtml = read('menu.html');
  const companion = read('src/companionMain.ts');
  const mainTs = read('src/main.ts');
  const hooksNsh = read('src-tauri/windows/hooks.nsh');
  const libRs = read('src-tauri/src/lib.rs');

  assert.ok(menuHtml.includes('id="cp-update-card-host"'));
  assert.ok(companion.includes('id="cp-update-value-card"'));
  assert.ok(companion.includes('id="btn-update-card-primary"'));
  assert.ok(companion.includes('id="btn-update-card-snooze"'));
  assert.ok(companion.includes('id="sw-auto-update-on-quit"'));
  assert.ok(companion.includes('id="cp-settings-path-issue"'));
  assert.ok(companion.includes('id="btn-settings-reveal-apps"'));
  assert.ok(companion.includes("payload.stage === 'native_staged'"));
  assert.ok(companion.includes("invoke('reveal_macos_applications_setup')"));
  assert.ok(companion.includes('后台自动准备更新，退出时静默安装'));

  // main.ts uses 7-day snooze instead of permanent dismiss key
  assert.ok(mainTs.includes("from './updateSnooze'"));
  assert.equal(mainTs.includes('kurocat_dismissed_update_version'), false);
  assert.ok(mainTs.includes("case 'native_staged':"));

  // Rust command & NSIS /S /R hook wired
  assert.ok(libRs.includes('fn reveal_macos_applications_setup()'));
  assert.ok(libRs.includes('updater::try_apply_staged_update_on_quit'));
  assert.ok(hooksNsh.includes('IfSilent'));
  assert.ok(hooksNsh.includes('${GetOptions} $R0 "/R" $R1'));
});
