import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  EXPECTED_BUNDLE_ID,
  EXPECTED_TEAM_ID,
  deriveAppTarballAssetName,
  deriveUniversalAssetName,
  packageAppDirectoryToTarGz,
  parseArgs,
  updateSha256SumsContent,
  updateSha256SumsEntries,
  validateGateOutputs,
} from './sync-notarized-macos-release.mjs';

test('parseArgs validates tag/dmg and derives both universal DMG and app.tar.gz asset names', () => {
  const parsed = parseArgs([
    '--tag',
    'v0.6.8',
    '--dmg',
    '/tmp/Momoyu_0.6.8_macos.dmg',
    '--publish',
    '--dry-run',
  ]);
  assert.equal(parsed.tag, 'v0.6.8');
  assert.equal(parsed.dmg, '/tmp/Momoyu_0.6.8_macos.dmg');
  assert.equal(parsed.assetName, 'Momoyu_0.6.8_universal.dmg');
  assert.equal(parsed.tarballAssetName, 'Momoyu_0.6.8-macos-universal.app.tar.gz');
  assert.equal(parsed.publish, true);
  assert.equal(parsed.dryRun, true);
  assert.equal(deriveUniversalAssetName('v0.6.5'), 'Momoyu_0.6.5_universal.dmg');
  assert.equal(deriveAppTarballAssetName('v0.6.8'), 'Momoyu_0.6.8-macos-universal.app.tar.gz');

  const custom = parseArgs([
    '--tag',
    'v0.6.8',
    '--dmg',
    '/tmp/a.dmg',
    '--tarball-asset-name',
    'Custom.app.tar.gz',
  ]);
  assert.equal(custom.tarballAssetName, 'Custom.app.tar.gz');

  assert.throws(() => parseArgs(['--dmg', '/tmp/a.dmg']), /Invalid or missing --tag/);
  assert.throws(() => parseArgs(['--tag', '0.6.5', '--dmg', '/tmp/a.dmg']), /Invalid or missing --tag/);
  assert.throws(() => parseArgs(['--tag', 'v0.6.5']), /Missing required --dmg/);
  assert.throws(() => parseArgs(['--tag', 'v0.6.5', '--dmg', '/tmp/a.dmg', '--unknown']), /Unknown argument/);
});

test('updateSha256SumsContent and updateSha256SumsEntries write both DMG and app.tar.gz hashes', () => {
  const oldHash = '1'.repeat(64);
  const newDmgHash = 'a'.repeat(64);
  const newTarHash = 'b'.repeat(64);
  const winHash = '2'.repeat(64);
  const existing = [
    `${oldHash}  Momoyu_0.6.8_universal.dmg`,
    `${winHash}  Momoyu_0.6.8_x64-setup.exe`,
  ].join('\n');

  const updated = updateSha256SumsContent(existing, 'Momoyu_0.6.8_universal.dmg', newDmgHash);
  assert.equal(
    updated,
    `${newDmgHash}  Momoyu_0.6.8_universal.dmg\n${winHash}  Momoyu_0.6.8_x64-setup.exe\n`,
  );

  const both = updateSha256SumsEntries(existing, [
    { assetName: 'Momoyu_0.6.8_universal.dmg', sha256: newDmgHash },
    { assetName: 'Momoyu_0.6.8-macos-universal.app.tar.gz', sha256: newTarHash },
  ]);
  assert.equal(
    both,
    [
      `${newDmgHash}  Momoyu_0.6.8_universal.dmg`,
      `${winHash}  Momoyu_0.6.8_x64-setup.exe`,
      `${newTarHash}  Momoyu_0.6.8-macos-universal.app.tar.gz`,
      '',
    ].join('\n'),
  );

  assert.throws(
    () => updateSha256SumsContent(existing, 'Momoyu_0.6.8_universal.dmg', 'not-a-hash'),
    /Invalid SHA-256/,
  );
});

test('validateGateOutputs enforces bundle id, universal arch, team id, strict codesign, spctl, and stapler', () => {
  const pass = validateGateOutputs({
    bundleId: EXPECTED_BUNDLE_ID,
    lipoOutput: 'Architectures in the fat file: Momoyu are: x86_64 arm64',
    codesignOutput: `Identifier=${EXPECTED_BUNDLE_ID}\nTeamIdentifier=${EXPECTED_TEAM_ID}\n`,
    codesignStrictOk: true,
    spctlOutput: '/Volumes/Momoyu/Momoyu.app: accepted\nsource=Notarized Developer ID\n',
    staplerOk: true,
  });
  assert.equal(pass.ok, true);
  assert.deepEqual(pass.errors, []);

  const fail = validateGateOutputs({
    bundleId: 'com.kurocat.pet',
    lipoOutput: 'Non-fat file: Momoyu is architecture: arm64',
    codesignOutput: 'Signature=adhoc\nTeamIdentifier=not set\n',
    codesignStrictOk: false,
    spctlOutput: '/Volumes/Momoyu/Momoyu.app: rejected\nsource=no usable signature\n',
    staplerOk: false,
  });
  assert.equal(fail.ok, false);
  assert.equal(fail.errors.length, 6);
});

test('packageAppDirectoryToTarGz builds clean tar.gz with COPYFILE_DISABLE=1', { skip: process.platform !== 'darwin' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-tar-unit-'));
  try {
    const appDir = path.join(tmp, 'Momoyu.app', 'Contents');
    fs.mkdirSync(appDir, { recursive: true });
    fs.writeFileSync(path.join(appDir, 'Info.plist'), '<plist/>', 'utf8');

    const outTar = path.join(tmp, 'Momoyu_0.6.8-macos-universal.app.tar.gz');
    const hash = packageAppDirectoryToTarGz(tmp, 'Momoyu.app', outTar);
    assert.match(hash.sha256, /^[0-9a-f]{64}$/);
    assert.ok(hash.size > 0);

    const list = spawnSync('/usr/bin/tar', ['-tzf', outTar], { encoding: 'utf8' });
    assert.equal(list.status, 0);
    assert.ok(list.stdout.includes('Momoyu.app/Contents/Info.plist'));
    assert.equal(list.stdout.includes('._'), false, 'tarball must not include AppleDouble ._ files');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
