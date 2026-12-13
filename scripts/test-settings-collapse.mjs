#!/usr/bin/env node
/**
 * Unit tests for Momoyu Settings collapsible low-frequency cards:
 * - src/settingsSections.ts
 * - src/companionMain.ts structural ordering & zero-regression selectors
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { createRequire } from 'node:module';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

async function loadSettingsSections() {
  const res = await esbuild.build({
    entryPoints: [path.join(repoRoot, 'src/settingsSections.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });
  const code = res.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

const BANNED_COPY = [
  '热更',
  'Layer A',
  'Layer B',
  'Layer C',
  'SHA-256',
  'manifest',
  'OTA',
  'Ed25519',
  '按需加载',
  'localhost',
  'undefined',
  'NaN',
];

function assertCleanCopy(label, text) {
  assert.ok(typeof text === 'string' && text.trim().length > 0, `${label} must be non-empty`);
  for (const w of BANNED_COPY) {
    assert.equal(text.includes(w), false, `${label} must not contain "${w}", got "${text}"`);
  }
}

test('default collapsible state keeps both passport and OBS collapsed and toggles independently', async () => {
  const mod = await loadSettingsSections();
  const initial = mod.createDefaultSettingsCollapsibleState();
  assert.deepEqual(initial, { passport: false, obs: false });

  const openPassport = mod.toggleSettingsCollapsibleSection(initial, 'passport');
  assert.deepEqual(openPassport, { passport: true, obs: false });
  assert.deepEqual(initial, { passport: false, obs: false }, 'toggle must not mutate previous state');

  const openBoth = mod.toggleSettingsCollapsibleSection(openPassport, 'obs');
  assert.deepEqual(openBoth, { passport: true, obs: true });

  const closePassport = mod.toggleSettingsCollapsibleSection(openBoth, 'passport');
  assert.deepEqual(closePassport, { passport: false, obs: true });

  const closeBoth = mod.toggleSettingsCollapsibleSection(closePassport, 'obs');
  assert.deepEqual(closeBoth, { passport: false, obs: false });
});

test('canonical card order places passport below general settings and OBS at the very bottom', async () => {
  const mod = await loadSettingsSections();
  const order = [...mod.SETTINGS_CARD_ORDER];
  assert.deepEqual(order, ['general', 'version', 'passport', 'obs']);
  assert.ok(order.indexOf('passport') > order.indexOf('general'));
  assert.ok(order.indexOf('passport') < order.indexOf('obs'));
  assert.equal(order[order.length - 1], 'obs');
});

test('collapsible metadata generates clean warm user-facing copy across OBS off/on states', async () => {
  const mod = await loadSettingsSections();

  const passport = mod.buildSettingsCollapsibleMeta('passport');
  assert.equal(passport.title, '小猫护照备份码');
  assert.equal(passport.badgeTone, 'muted');
  assertCleanCopy('passport.title', passport.title);
  assertCleanCopy('passport.hint', passport.hint);
  assertCleanCopy('passport.badgeText', passport.badgeText);

  const obsOff = mod.buildSettingsCollapsibleMeta('obs', { obsEnabled: false, obsAspect: '16x9' });
  assert.equal(obsOff.title, '直播挂件（OBS 透明源）');
  assert.equal(obsOff.badgeText, '按需启用');
  assert.equal(obsOff.badgeTone, 'muted');
  assertCleanCopy('obsOff.title', obsOff.title);
  assertCleanCopy('obsOff.hint', obsOff.hint);

  const obsOn = mod.buildSettingsCollapsibleMeta('obs', { obsEnabled: true, obsAspect: '9x16' });
  assert.equal(obsOn.badgeText, '已开启');
  assert.equal(obsOn.badgeTone, 'green');
  assert.match(obsOn.hint, /9:16/);
  assertCleanCopy('obsOn.hint', obsOn.hint);
});

test('companionMain settings view keeps OBS at the bottom and preserves all legacy controls', () => {
  const src = fs.readFileSync(path.join(repoRoot, 'src/companionMain.ts'), 'utf8');
  const start = src.indexOf('function renderSettingsView(): void');
  const end = src.indexOf('const TB_ARRANGE_ICON', start);
  assert.ok(start > 0 && end > start, 'renderSettingsView block should exist');
  const block = src.slice(start, end);

  const idxGeneral = block.indexOf('id="cp-settings-general-card"');
  const idxVersion = block.indexOf('id="cp-settings-version-card"');
  const idxPassport = block.indexOf('data-settings-section="passport"');
  const idxObs = block.indexOf('data-settings-section="obs"');

  assert.ok(idxGeneral > 0, 'general settings card missing');
  assert.ok(idxVersion > idxGeneral, 'version card should follow general card');
  assert.ok(idxPassport > idxVersion, 'passport card should follow general/version settings');
  assert.ok(idxObs > idxPassport, 'OBS card should be placed below passport card at the bottom');

  for (const requiredToken of [
    'data-obs-aspect="16x9"',
    'data-obs-aspect="9x16"',
    'id="sw-obs-watermark"',
    'id="btn-copy-obs-url"',
    'id="btn-export-pass"',
    'id="cp-import-pass-form"',
    'id="cp-import-pass-input"',
    'id="btn-settings-check-update"',
  ]) {
    assert.ok(block.includes(requiredToken), `Missing required settings control: ${requiredToken}`);
  }
});
