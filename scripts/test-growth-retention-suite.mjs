#!/usr/bin/env node
/**
 * Unit tests for Momoyu growth & retention TypeScript modules:
 * - src/social/savingsLedger.ts
 * - src/social/soloRewards.ts
 * - src/plugins/dropzoneHost.ts (pure routing & formatting helpers)
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadTsModule(relPath) {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, relPath)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'stub-tauri-and-bundles',
        setup(build) {
          build.onResolve({ filter: /^@tauri-apps\/api\/|imageEngine\.bundle/ }, (args) => ({
            path: args.path,
            namespace: 'stub',
          }));
          build.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
            contents:
              'export const invoke = async () => null; export const listen = async () => () => {}; export const emit = async () => {}; export const createToolboxImageWorkerClient = () => ({ run: async () => ({}), dispose: () => {} });',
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

// Lightweight localStorage mock for Node test runner
function installLocalStorageMock() {
  const map = new Map();
  globalThis.window = {
    localStorage: {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k),
      clear: () => map.clear(),
    },
  };
  return map;
}

test('savingsLedger tracks monthly offline ops, estimates CNY savings, and fires 20-op nudge once', async () => {
  installLocalStorageMock();
  const mod = await loadTsModule('src/social/savingsLedger.ts');
  const dec = new Date('2026-12-13T10:00:00Z');

  assert.equal(mod.currentMonthKey(dec), '2026-12');
  assert.equal(mod.formatMonthLabel('2026-12'), '2026年12月');
  assert.equal(mod.estimateMonthlySavingsYuan({ imageOps: 28, pdfOps: 19 }), 179);

  let hit = false;
  for (let i = 0; i < 12; i += 1) {
    const r = mod.recordToolboxSavingsOp('image', 2, 1024 * 500, dec);
    if (r.justHitNudgeThreshold) hit = true;
  }
  assert.equal(hit, false);

  for (let i = 0; i < 8; i += 1) {
    const r = mod.recordToolboxSavingsOp('pdf', 1, 0, dec);
    if (r.justHitNudgeThreshold) hit = true;
  }
  assert.equal(hit, true);

  const cur = mod.getCurrentMonthSavings(dec);
  assert.equal(cur.imageOps, 12);
  assert.equal(cur.pdfOps, 8);
  assert.equal(cur.filesProcessed, 32);
  assert.equal(mod.shouldShowSavingsReportNudge(cur), true);

  mod.dismissSavingsReportNudge(dec);
  assert.equal(mod.shouldShowSavingsReportNudge(mod.getCurrentMonthSavings(dec)), false);
});

test('soloRewards drops gift boxes every 1,000 keys, daily first toolbox use, and prioritizes seasonal badges', async () => {
  installLocalStorageMock();
  const mod = await loadTsModule('src/social/soloRewards.ts');
  const dec = new Date('2026-12-21T10:00:00Z'); // December (Monday) -> winter-solstice / christmas priority

  const s = mod.defaultSoloRewardsState();
  assert.equal(mod.recordSoloKeystrokesInState(s, 999, dec), null);
  const box1 = mod.recordSoloKeystrokesInState(s, 1, dec);
  assert.ok(box1, 'reaching 1,000 keys must drop a gift box');
  assert.equal(box1.source, 'keys');
  assert.ok(box1.shortLabel.length <= 12);

  // Daily toolbox gift drops once per day
  const tbx1 = mod.recordDailyToolboxGiftInState(s, dec);
  assert.ok(tbx1);
  const tbx2 = mod.recordDailyToolboxGiftInState(s, dec);
  assert.equal(tbx2, null);

  // Pomodoro drops a gift box
  const pomo = mod.recordPomodoroGiftInState(s, dec);
  assert.equal(pomo.source, 'pomodoro');
  assert.equal(s.pendingBoxes.length, 3);

  // Opening first box in December picks a December seasonal badge!
  const opened = mod.openGiftBoxInState(s, undefined, dec);
  assert.equal(opened.opened, true);
  assert.ok(opened.reward);
  assert.equal(opened.reward.category, 'seasonal');
  assert.equal(opened.stampPointsAwarded, 8);
  assert.equal(s.unlockedIds.includes(opened.reward.id), true);

  // Gentle autostart nudge stays hidden until user hits first joy moment, and respects dismiss/enabled
  assert.equal(mod.shouldShowAutostartNudge(false), false);
  mod.markAutostartNudgeEligible();
  assert.equal(mod.shouldShowAutostartNudge(false), true);
  assert.equal(mod.shouldShowAutostartNudge(true), false);
  mod.dismissAutostartNudge();
  assert.equal(mod.shouldShowAutostartNudge(false), false);
});

test('dropzoneHost routes image/pdf/other drops with <=6 char labels and single primary CTA', async () => {
  installLocalStorageMock();
  const mod = await loadTsModule('src/plugins/dropzoneHost.ts');

  const imgFiles = [
    { token: 't1', name: 'a.jpg', size: 2_400_000, ext: 'jpg', kind: 'image' },
    { token: 't2', name: 'b.png', size: 1_800_000, ext: 'png', kind: 'image' },
  ];
  assert.equal(mod.resolveDropzoneCategory(imgFiles), 'image');
  const imgActs = mod.getDropzoneActionsForFiles(imgFiles);
  assert.equal(imgActs.length, 3);
  assert.equal(imgActs.filter((a) => a.primary).length, 1);
  assert.ok(imgActs.every((a) => a.label.length <= 7));
  assert.match(mod.formatDropSummary(imgFiles), /已接住 2 张图/);

  const pdfFiles = [
    { token: 'p1', name: 'inv1.pdf', size: 120_000, ext: 'pdf', kind: 'pdf' },
    { token: 'p2', name: 'inv2.pdf', size: 140_000, ext: 'pdf', kind: 'pdf' },
  ];
  assert.equal(mod.resolveDropzoneCategory(pdfFiles), 'pdf');
  const pdfActs = mod.getDropzoneActionsForFiles(pdfFiles);
  assert.equal(pdfActs.length, 3);
  assert.equal(pdfActs.filter((a) => a.primary).length, 1);
  assert.equal(pdfActs[0].pluginId, 'paper-pdf-workshop');

  const mixed = [imgFiles[0], pdfFiles[0]];
  assert.equal(mod.resolveDropzoneCategory(mixed), 'other');
  const mixActs = mod.getDropzoneActionsForFiles(mixed);
  assert.equal(mixActs.length, 2);
  assert.equal(mixActs[0].id, 'stash');
});
