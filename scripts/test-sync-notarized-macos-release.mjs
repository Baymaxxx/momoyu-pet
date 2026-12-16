import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPECTED_BUNDLE_ID,
  EXPECTED_TEAM_ID,
  deriveUniversalAssetName,
  parseArgs,
  updateSha256SumsContent,
  validateGateOutputs,
} from './sync-notarized-macos-release.mjs';

test('parseArgs validates tag/dmg and derives universal asset name', () => {
  const parsed = parseArgs([
    '--tag',
    'v0.6.6',
    '--dmg',
    '/tmp/Momoyu_0.6.6_macos.dmg',
    '--publish',
    '--dry-run',
  ]);
  assert.equal(parsed.tag, 'v0.6.6');
  assert.equal(parsed.dmg, '/tmp/Momoyu_0.6.6_macos.dmg');
  assert.equal(parsed.assetName, 'Momoyu_0.6.6_universal.dmg');
  assert.equal(parsed.publish, true);
  assert.equal(parsed.dryRun, true);
  assert.equal(deriveUniversalAssetName('v0.6.5'), 'Momoyu_0.6.5_universal.dmg');

  assert.throws(() => parseArgs(['--dmg', '/tmp/a.dmg']), /Invalid or missing --tag/);
  assert.throws(() => parseArgs(['--tag', '0.6.5', '--dmg', '/tmp/a.dmg']), /Invalid or missing --tag/);
  assert.throws(() => parseArgs(['--tag', 'v0.6.5']), /Missing required --dmg/);
  assert.throws(() => parseArgs(['--tag', 'v0.6.5', '--dmg', '/tmp/a.dmg', '--unknown']), /Unknown argument/);
});

test('updateSha256SumsContent replaces existing macOS DMG line and preserves other lines', () => {
  const oldHash = '1'.repeat(64);
  const newHash = 'a'.repeat(64);
  const winHash = '2'.repeat(64);
  const existing = [
    `${oldHash}  Momoyu_0.6.5_universal.dmg`,
    `${winHash}  Momoyu_0.6.5_x64-setup.exe`,
  ].join('\n');

  const updated = updateSha256SumsContent(existing, 'Momoyu_0.6.5_universal.dmg', newHash);
  assert.equal(
    updated,
    `${newHash}  Momoyu_0.6.5_universal.dmg\n${winHash}  Momoyu_0.6.5_x64-setup.exe\n`,
  );

  const appended = updateSha256SumsContent(
    `${winHash}  Momoyu_0.6.5_x64-setup.exe\n`,
    'Momoyu_0.6.5_universal.dmg',
    newHash,
  );
  assert.equal(
    appended,
    `${winHash}  Momoyu_0.6.5_x64-setup.exe\n${newHash}  Momoyu_0.6.5_universal.dmg\n`,
  );

  assert.throws(
    () => updateSha256SumsContent(existing, 'Momoyu_0.6.5_universal.dmg', 'not-a-hash'),
    /Invalid SHA-256/,
  );
});

test('validateGateOutputs enforces bundle id, universal arch, team id, spctl, and stapler', () => {
  const pass = validateGateOutputs({
    bundleId: EXPECTED_BUNDLE_ID,
    lipoOutput: 'Architectures in the fat file: Momoyu are: x86_64 arm64',
    codesignOutput: `Identifier=${EXPECTED_BUNDLE_ID}\nTeamIdentifier=${EXPECTED_TEAM_ID}\n`,
    spctlOutput: '/Volumes/Momoyu/Momoyu.app: accepted\nsource=Notarized Developer ID\n',
    staplerOk: true,
  });
  assert.equal(pass.ok, true);
  assert.deepEqual(pass.errors, []);

  const fail = validateGateOutputs({
    bundleId: 'com.kurocat.pet',
    lipoOutput: 'Non-fat file: Momoyu is architecture: arm64',
    codesignOutput: 'Signature=adhoc\nTeamIdentifier=not set\n',
    spctlOutput: '/Volumes/Momoyu/Momoyu.app: rejected\nsource=no usable signature\n',
    staplerOk: false,
  });
  assert.equal(fail.ok, false);
  assert.equal(fail.errors.length, 5);
});
