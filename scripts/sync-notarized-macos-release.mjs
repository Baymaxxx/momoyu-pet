#!/usr/bin/env node
/**
 * Syncs a locally Xcode-Cloud-notarized Universal macOS DMG into a GitHub Release:
 * - Verifies DMG signature, Universal architecture, notarization & stapling
 * - Extracts the notarized Momoyu.app and packages Momoyu_<ver>-macos-universal.app.tar.gz
 *   with COPYFILE_DISABLE=1 tar -czf for in-app instant updates
 * - Re-extracts & self-verifies the tarball (codesign --verify --deep --strict,
 *   xcrun stapler validate, spctl, lipo universal)
 * - Uploads BOTH .dmg and .app.tar.gz + updated SHA256SUMS.txt to GitHub Release
 *   (and keeps the marked SHA-256 block in the Release body in sync when present)
 *   and round-trip verifies both assets byte-for-byte.
 * - Renders & verifies Baymaxxx/homebrew-tap Casks/momoyu.rb against SHA256SUMS.txt,
 *   and optionally syncs the tap when --sync-homebrew-tap is passed.
 *
 * Usage:
 *   node scripts/sync-notarized-macos-release.mjs \
 *     --tag v0.6.x \
 *     --dmg /path/to/Momoyu_0.6.x_macos.dmg \
 *     [--repo Baymaxxx/momoyu-pet] \
 *     [--asset-name Momoyu_0.6.x_universal.dmg] \
 *     [--tarball-asset-name Momoyu_0.6.x-macos-universal.app.tar.gz] \
 *     [--cask-out /path/to/Casks/momoyu.rb] \
 *     [--sync-homebrew-tap] \
 *     [--homebrew-tap-repo Baymaxxx/homebrew-tap] \
 *     [--homebrew-cask-path Casks/momoyu.rb] \
 *     [--publish] \
 *     [--dry-run]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_CASK_PATH,
  DEFAULT_TAP_REPO,
  renderHomebrewCask,
  syncHomebrewTapCask,
  verifyHomebrewCask,
} from './render-homebrew-cask.mjs';

export const EXPECTED_BUNDLE_ID = 'site.dianmm.momoyu';
export const EXPECTED_TEAM_ID = '4M83399R23';
export const DEFAULT_REPO = 'Baymaxxx/momoyu-pet';
export const SHA256_BLOCK_START = '<!-- momoyu:sha256sums:start -->';
export const SHA256_BLOCK_END = '<!-- momoyu:sha256sums:end -->';

export function parseArgs(argv) {
  const opts = {
    tag: '',
    dmg: '',
    repo: DEFAULT_REPO,
    assetName: '',
    tarballAssetName: '',
    caskOut: '',
    syncHomebrewTap: false,
    homebrewTapRepo: DEFAULT_TAP_REPO,
    homebrewCaskPath: DEFAULT_CASK_PATH,
    publish: false,
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--publish') {
      opts.publish = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--sync-homebrew-tap') {
      opts.syncHomebrewTap = true;
    } else if (arg === '--tag') {
      opts.tag = argv[++i] ?? '';
    } else if (arg === '--dmg') {
      opts.dmg = argv[++i] ?? '';
    } else if (arg === '--repo') {
      opts.repo = argv[++i] ?? '';
    } else if (arg === '--asset-name') {
      opts.assetName = argv[++i] ?? '';
    } else if (arg === '--tarball-asset-name') {
      opts.tarballAssetName = argv[++i] ?? '';
    } else if (arg === '--cask-out') {
      opts.caskOut = argv[++i] ?? '';
    } else if (arg === '--homebrew-tap-repo') {
      opts.homebrewTapRepo = argv[++i] ?? '';
    } else if (arg === '--homebrew-cask-path') {
      opts.homebrewCaskPath = argv[++i] ?? '';
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!opts.help) {
    if (!opts.tag || !/^v\d+\.\d+\.\d+([-.][0-9A-Za-z.]+)?$/.test(opts.tag)) {
      throw new Error(`Invalid or missing --tag (expected vX.Y.Z): "${opts.tag}"`);
    }
    if (!opts.dmg) {
      throw new Error('Missing required --dmg <path>');
    }
    if (!opts.repo || !opts.repo.includes('/')) {
      throw new Error(`Invalid --repo (expected owner/name): "${opts.repo}"`);
    }
    if (!opts.homebrewTapRepo || !opts.homebrewTapRepo.includes('/')) {
      throw new Error(
        `Invalid --homebrew-tap-repo (expected owner/name): "${opts.homebrewTapRepo}"`,
      );
    }
    if (!opts.assetName) {
      opts.assetName = deriveUniversalAssetName(opts.tag);
    }
    if (!opts.tarballAssetName) {
      opts.tarballAssetName = deriveAppTarballAssetName(opts.tag);
    }
  }
  return opts;
}

export function deriveUniversalAssetName(tag) {
  const ver = String(tag).replace(/^v/, '');
  return `Momoyu_${ver}_universal.dmg`;
}

export function deriveAppTarballAssetName(tag) {
  const ver = String(tag).replace(/^v/, '');
  return `Momoyu_${ver}-macos-universal.app.tar.gz`;
}

export function updateSha256SumsContent(existingText, assetName, sha256Hex) {
  const normalizedHash = String(sha256Hex).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalizedHash)) {
    throw new Error(`Invalid SHA-256 hex: ${sha256Hex}`);
  }
  const targetLine = `${normalizedHash}  ${assetName}`;
  const rawLines = String(existingText || '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  let replaced = false;
  const outLines = rawLines.map((line) => {
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (match && match[2].trim() === assetName) {
      replaced = true;
      return targetLine;
    }
    return line;
  });
  if (!replaced) {
    outLines.push(targetLine);
  }
  return `${outLines.join('\n')}\n`;
}

export function updateSha256SumsEntries(existingText, entries) {
  let content = String(existingText || '');
  for (const { assetName, sha256 } of entries) {
    content = updateSha256SumsContent(content, assetName, sha256);
  }
  return content;
}

export function syncReleaseBodySha256Block(existingBody, sha256SumsContent) {
  const body = String(existingBody ?? '');
  const startIdx = body.indexOf(SHA256_BLOCK_START);
  const endIdx = body.indexOf(SHA256_BLOCK_END);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    return { updated: false, hasMarkers: false, body };
  }
  const normalizedSums = String(sha256SumsContent ?? '').trim();
  const replacement = [
    SHA256_BLOCK_START,
    '```text',
    normalizedSums,
    '```',
    SHA256_BLOCK_END,
  ].join('\n');
  const nextBody =
    body.slice(0, startIdx) + replacement + body.slice(endIdx + SHA256_BLOCK_END.length);
  return {
    updated: nextBody !== body,
    hasMarkers: true,
    body: nextBody,
  };
}

export function validateGateOutputs({
  bundleId,
  lipoOutput,
  codesignOutput,
  codesignStrictOk = true,
  spctlOutput,
  staplerOk,
}) {
  const errors = [];
  if (String(bundleId || '').trim() !== EXPECTED_BUNDLE_ID) {
    errors.push(
      `CFBundleIdentifier mismatch: expected "${EXPECTED_BUNDLE_ID}", got "${String(bundleId || '').trim()}"`,
    );
  }
  const lipoStr = String(lipoOutput || '');
  if (!lipoStr.includes('x86_64') || !lipoStr.includes('arm64')) {
    errors.push(`Binary is not Universal (missing x86_64/arm64): ${lipoStr.trim()}`);
  }
  const csStr = String(codesignOutput || '');
  if (!csStr.includes(`TeamIdentifier=${EXPECTED_TEAM_ID}`)) {
    errors.push(`codesign missing TeamIdentifier=${EXPECTED_TEAM_ID}`);
  }
  if (!codesignStrictOk) {
    errors.push('codesign --verify --deep --strict failed');
  }
  const spctlStr = String(spctlOutput || '');
  if (!spctlStr.includes('Notarized Developer ID') || !spctlStr.includes('accepted')) {
    errors.push(`spctl did not report accepted Notarized Developer ID: ${spctlStr.trim()}`);
  }
  if (!staplerOk) {
    errors.push('xcrun stapler validate failed');
  }
  return { ok: errors.length === 0, errors };
}

export function computeFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const data = fs.readFileSync(filePath);
  hash.update(data);
  return { sha256: hash.digest('hex'), size: data.length };
}

function runCmd(cmd, args, { allowNonZero = false, env = undefined } = {}) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: env ? { ...process.env, ...env } : process.env,
  });
  const stdout = res.stdout ? String(res.stdout) : '';
  const stderr = res.stderr ? String(res.stderr) : '';
  const combined = [stdout, stderr].filter(Boolean).join('\n');
  if (!res.error && res.status === 0) {
    return { ok: true, stdout, stderr, combined };
  }
  if (allowNonZero) {
    return { ok: false, stdout, stderr, combined };
  }
  throw new Error(
    `Command failed: ${cmd} ${args.join(' ')}\n${stderr || stdout || res.error?.message || `exit ${res.status}`}`,
  );
}

export function packageAppDirectoryToTarGz(parentDir, appName, outputTarGzPath) {
  runCmd(
    '/usr/bin/tar',
    ['-czf', outputTarGzPath, '-C', parentDir, appName],
    { env: { COPYFILE_DISABLE: '1' } },
  );
  return computeFileSha256(outputTarGzPath);
}

function inspectAppBundleGate(appPath, dmgPathForStapler = null) {
  const plistPath = path.join(appPath, 'Contents', 'Info.plist');
  const bundleId = runCmd('/usr/libexec/PlistBuddy', [
    '-c',
    'Print :CFBundleIdentifier',
    plistPath,
  ]).stdout.trim();

  let exeName = 'Momoyu';
  const exeProbe = runCmd(
    '/usr/libexec/PlistBuddy',
    ['-c', 'Print :CFBundleExecutable', plistPath],
    { allowNonZero: true },
  );
  if (exeProbe.ok && exeProbe.stdout.trim()) {
    exeName = exeProbe.stdout.trim();
  }
  const exePath = path.join(appPath, 'Contents', 'MacOS', exeName);
  const lipoRes = runCmd('/usr/bin/lipo', ['-info', exePath], { allowNonZero: true });
  const csStrictRes = runCmd(
    '/usr/bin/codesign',
    ['--verify', '--deep', '--strict', '--verbose=2', appPath],
    { allowNonZero: true },
  );
  const csRes = runCmd('/usr/bin/codesign', ['-dvvv', appPath], { allowNonZero: true });
  const spctlRes = runCmd('/usr/sbin/spctl', ['-a', '-vvv', '-t', 'execute', appPath], {
    allowNonZero: true,
  });
  const staplerApp = runCmd('/usr/bin/xcrun', ['stapler', 'validate', appPath], {
    allowNonZero: true,
  });
  const staplerDmg =
    !staplerApp.ok && dmgPathForStapler
      ? runCmd('/usr/bin/xcrun', ['stapler', 'validate', dmgPathForStapler], {
          allowNonZero: true,
        })
      : { ok: false };

  const gate = validateGateOutputs({
    bundleId,
    lipoOutput: lipoRes.combined,
    codesignOutput: csRes.combined,
    codesignStrictOk: csStrictRes.ok,
    spctlOutput: spctlRes.combined,
    staplerOk: staplerApp.ok || staplerDmg.ok,
  });

  return {
    gate,
    bundleId,
    lipo: lipoRes.combined.trim(),
    stapledTarget: staplerApp.ok ? 'app' : 'dmg',
  };
}

function verifyNotarizedDmgAndBuildTarball(dmgPath, tarballOutputPath) {
  if (!fs.existsSync(dmgPath)) {
    throw new Error(`DMG not found: ${dmgPath}`);
  }
  const mountDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-dmg-verify-'));
  const tarballVerifyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-tarball-verify-'));
  let mounted = false;
  try {
    runCmd('/usr/bin/hdiutil', [
      'attach',
      '-nobrowse',
      '-readonly',
      '-mountpoint',
      mountDir,
      dmgPath,
    ]);
    mounted = true;

    const entries = fs.readdirSync(mountDir);
    const appName = entries.find((e) => e.endsWith('.app'));
    if (!appName) {
      throw new Error(`No .app bundle found inside DMG: ${dmgPath}`);
    }
    const mountedAppPath = path.join(mountDir, appName);
    const dmgInspection = inspectAppBundleGate(mountedAppPath, dmgPath);
    if (!dmgInspection.gate.ok) {
      throw new Error(`Notarized DMG gate failed:\n- ${dmgInspection.gate.errors.join('\n- ')}`);
    }

    // Build notarized .app.tar.gz directly from mounted notarized .app with COPYFILE_DISABLE=1
    const tarballHash = packageAppDirectoryToTarGz(mountDir, appName, tarballOutputPath);

    // Self-check extracted .app.tar.gz to guarantee codesign + stapler + spctl + universal survive tar
    runCmd('/usr/bin/tar', ['-xzf', tarballOutputPath, '-C', tarballVerifyDir]);
    const extractedAppPath = path.join(tarballVerifyDir, appName);
    if (!fs.existsSync(extractedAppPath)) {
      throw new Error(`Extracted tarball did not contain ${appName}`);
    }
    const tarballInspection = inspectAppBundleGate(extractedAppPath, null);
    if (!tarballInspection.gate.ok) {
      throw new Error(
        `Generated .app.tar.gz self-verification failed:\n- ${tarballInspection.gate.errors.join('\n- ')}`,
      );
    }

    return {
      appName,
      bundleId: dmgInspection.bundleId,
      lipo: dmgInspection.lipo,
      stapledTarget: dmgInspection.stapledTarget,
      tarballSha256: tarballHash.sha256,
      tarballSize: tarballHash.size,
    };
  } finally {
    if (mounted) {
      runCmd('/usr/bin/hdiutil', ['detach', mountDir, '-force'], { allowNonZero: true });
    }
    fs.rmSync(mountDir, { recursive: true, force: true });
    fs.rmSync(tarballVerifyDir, { recursive: true, force: true });
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/sync-notarized-macos-release.mjs --tag v0.6.x --dmg /path/to/Momoyu_0.6.x_macos.dmg [--repo Baymaxxx/momoyu-pet] [--asset-name Momoyu_0.6.x_universal.dmg] [--tarball-asset-name Momoyu_0.6.x-macos-universal.app.tar.gz] [--cask-out /path/to/Casks/momoyu.rb] [--sync-homebrew-tap] [--homebrew-tap-repo Baymaxxx/homebrew-tap] [--homebrew-cask-path Casks/momoyu.rb] [--publish] [--dry-run]',
      ].join('\n'),
    );
    return;
  }

  const dmgAbs = path.resolve(opts.dmg);
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-gh-sync-'));
  const totalSteps = opts.syncHomebrewTap ? 5 : 4;
  try {
    const stagedTarball = path.join(workDir, opts.tarballAssetName);
    console.log(
      `[1/${totalSteps}] Verifying notarized DMG & building ${opts.tarballAssetName}: ${dmgAbs}`,
    );
    const gateInfo = verifyNotarizedDmgAndBuildTarball(dmgAbs, stagedTarball);
    const { sha256, size } = computeFileSha256(dmgAbs);
    console.log(
      `      PASS DMG: bundle=${gateInfo.bundleId}, team=${EXPECTED_TEAM_ID}, universal=yes, stapled=${gateInfo.stapledTarget}, size=${size}, sha256=${sha256}`,
    );
    console.log(
      `      PASS TAR: ${opts.tarballAssetName}, codesign+stapler+spctl+lipo=OK, size=${gateInfo.tarballSize}, sha256=${gateInfo.tarballSha256}`,
    );

    console.log(`[2/${totalSteps}] Reading existing SHA256SUMS.txt from ${opts.repo}@${opts.tag}`);
    const sumsPath = path.join(workDir, 'SHA256SUMS.txt');
    const dlSums = runCmd(
      'gh',
      [
        'release',
        'download',
        opts.tag,
        '-R',
        opts.repo,
        '-p',
        'SHA256SUMS.txt',
        '-O',
        sumsPath,
      ],
      { allowNonZero: true },
    );
    const existingSums = dlSums.ok && fs.existsSync(sumsPath)
      ? fs.readFileSync(sumsPath, 'utf8')
      : '';
    if (!dlSums.ok) {
      console.log(
        `      NOTE: SHA256SUMS.txt not found on ${opts.tag} (${dlSums.stderr.trim() || 'empty'}); will generate fresh entries.`,
      );
    }

    const updatedSums = updateSha256SumsEntries(existingSums, [
      { assetName: opts.assetName, sha256 },
      { assetName: opts.tarballAssetName, sha256: gateInfo.tarballSha256 },
    ]);
    fs.writeFileSync(sumsPath, updatedSums, 'utf8');

    const renderedCask = renderHomebrewCask({ version: opts.tag, sha256 });
    const caskCheck = verifyHomebrewCask(renderedCask, {
      version: opts.tag,
      sha256,
      sha256SumsText: updatedSums,
      assetName: opts.assetName,
    });
    if (!caskCheck.ok) {
      throw new Error(
        `Rendered Homebrew Cask self-check failed:\n- ${caskCheck.errors.join('\n- ')}`,
      );
    }
    if (opts.caskOut) {
      const caskOutAbs = path.resolve(opts.caskOut);
      fs.mkdirSync(path.dirname(caskOutAbs), { recursive: true });
      fs.writeFileSync(caskOutAbs, renderedCask, 'utf8');
      console.log(`      WROTE Homebrew Cask preview: ${caskOutAbs}`);
    }

    if (opts.dryRun) {
      console.log(`[3/${totalSteps}] --dry-run enabled: skipping gh release upload / publish.`);
      console.log('      Planned upload assets:', opts.assetName, '&', opts.tarballAssetName);
      console.log('      Planned SHA256SUMS.txt:\n' + updatedSums.trimEnd());
      console.log(
        `      Planned ${opts.homebrewTapRepo}/${opts.homebrewCaskPath} (SHA-256 verified against SHA256SUMS.txt):\n` +
          renderedCask.trimEnd(),
      );
      if (opts.syncHomebrewTap) {
        console.log(
          `      --sync-homebrew-tap requested (dry-run): would update ${opts.homebrewTapRepo}/${opts.homebrewCaskPath}.`,
        );
      }
      console.log(`[${totalSteps}/${totalSteps}] Dry-run complete (no remote mutation performed).`);
      return;
    }

    const stagedDmg = path.join(workDir, opts.assetName);
    fs.copyFileSync(dmgAbs, stagedDmg);

    console.log(
      `[3/${totalSteps}] Uploading ${opts.assetName}, ${opts.tarballAssetName}, and SHA256SUMS.txt to ${opts.repo}@${opts.tag}`,
    );
    runCmd('gh', [
      'release',
      'upload',
      opts.tag,
      stagedDmg,
      stagedTarball,
      sumsPath,
      '-R',
      opts.repo,
      '--clobber',
    ]);

    const releaseBodyRes = runCmd(
      'gh',
      ['release', 'view', opts.tag, '-R', opts.repo, '--json', 'body', '-q', '.body'],
      { allowNonZero: true },
    );
    if (releaseBodyRes.ok) {
      const syncedBody = syncReleaseBodySha256Block(releaseBodyRes.stdout, updatedSums);
      if (syncedBody.hasMarkers && syncedBody.updated) {
        const bodyPath = path.join(workDir, 'release-body.md');
        fs.writeFileSync(bodyPath, syncedBody.body, 'utf8');
        console.log(
          `      Syncing marked SHA256SUMS block in ${opts.repo}@${opts.tag} release body`,
        );
        runCmd('gh', ['release', 'edit', opts.tag, '-R', opts.repo, '--notes-file', bodyPath]);
      }
    }

    if (opts.publish) {
      console.log(`      Publishing draft release ${opts.repo}@${opts.tag}`);
      runCmd('gh', ['release', 'edit', opts.tag, '-R', opts.repo, '--draft=false']);
    }

    console.log(`[4/${totalSteps}] Round-trip verifying uploaded GitHub Release assets...`);
    const verifyDir = path.join(workDir, 'verify');
    fs.mkdirSync(verifyDir, { recursive: true });
    runCmd('gh', [
      'release',
      'download',
      opts.tag,
      '-R',
      opts.repo,
      '-p',
      opts.assetName,
      '-p',
      opts.tarballAssetName,
      '-p',
      'SHA256SUMS.txt',
      '-D',
      verifyDir,
    ]);
    const remoteDmg = path.join(verifyDir, opts.assetName);
    const remoteDmgCheck = computeFileSha256(remoteDmg);
    if (remoteDmgCheck.size !== size || remoteDmgCheck.sha256 !== sha256) {
      throw new Error(
        `DMG round-trip mismatch! local=(${size}, ${sha256}) vs remote=(${remoteDmgCheck.size}, ${remoteDmgCheck.sha256})`,
      );
    }
    const remoteTar = path.join(verifyDir, opts.tarballAssetName);
    const remoteTarCheck = computeFileSha256(remoteTar);
    if (
      remoteTarCheck.size !== gateInfo.tarballSize ||
      remoteTarCheck.sha256 !== gateInfo.tarballSha256
    ) {
      throw new Error(
        `Tarball round-trip mismatch! local=(${gateInfo.tarballSize}, ${gateInfo.tarballSha256}) vs remote=(${remoteTarCheck.size}, ${remoteTarCheck.sha256})`,
      );
    }
    const remoteSums = fs.readFileSync(path.join(verifyDir, 'SHA256SUMS.txt'), 'utf8');
    if (
      !remoteSums.includes(`${sha256}  ${opts.assetName}`) ||
      !remoteSums.includes(`${gateInfo.tarballSha256}  ${opts.tarballAssetName}`)
    ) {
      throw new Error('Remote SHA256SUMS.txt is missing updated DMG or app.tar.gz hash line');
    }
    console.log(
      `      VERIFIED: ${opts.repo}@${opts.tag} ${opts.assetName} (${size} B) & ${opts.tarballAssetName} (${gateInfo.tarballSize} B) match byte-for-byte.`,
    );

    if (opts.syncHomebrewTap) {
      console.log(
        `[5/${totalSteps}] Syncing ${opts.homebrewTapRepo}/${opts.homebrewCaskPath} and double-checking SHA-256 against SHA256SUMS.txt...`,
      );
      const tapRes = syncHomebrewTapCask({
        version: opts.tag,
        sha256,
        sha256SumsText: remoteSums,
        assetName: opts.assetName,
        tapRepo: opts.homebrewTapRepo,
        caskPath: opts.homebrewCaskPath,
        dryRun: false,
      });
      const label = tapRes.alreadyUpToDate ? 'ALREADY UP TO DATE' : 'UPDATED & VERIFIED';
      console.log(
        `      ${label}: ${tapRes.tapRepo}/${tapRes.caskPath} (v${tapRes.version}, sha256=${tapRes.sha256}, SHA256SUMS=MATCH).`,
      );
    } else {
      console.log(
        [
          `      NEXT STEP (required before closing release): sync ${opts.homebrewTapRepo}/${opts.homebrewCaskPath} and double-check SHA-256 against SHA256SUMS.txt:`,
          `      node scripts/render-homebrew-cask.mjs --tag ${opts.tag} --dmg ${dmgAbs} --verify-sums <SHA256SUMS.txt> --sync-tap`,
        ].join('\n'),
      );
    }
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  try {
    main();
  } catch (err) {
    console.error(`[sync-notarized-macos-release] ERROR: ${err.message}`);
    process.exit(1);
  }
}
