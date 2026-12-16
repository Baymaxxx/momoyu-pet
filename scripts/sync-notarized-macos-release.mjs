#!/usr/bin/env node
/**
 * Syncs a locally Xcode-Cloud-notarized Universal macOS DMG into a GitHub Release
 * (clobbering the unsigned CI ad-hoc DMG and updating SHA256SUMS.txt), optionally
 * publishing the draft release and verifying byte-for-byte round-trip SHA-256.
 *
 * Usage:
 *   node scripts/sync-notarized-macos-release.mjs \
 *     --tag v0.6.x \
 *     --dmg /path/to/Momoyu_0.6.x_macos.dmg \
 *     [--repo Baymaxxx/momoyu-pet] \
 *     [--asset-name Momoyu_0.6.x_universal.dmg] \
 *     [--publish] \
 *     [--dry-run]
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const EXPECTED_BUNDLE_ID = 'site.dianmm.momoyu';
export const EXPECTED_TEAM_ID = '4M83399R23';
export const DEFAULT_REPO = 'Baymaxxx/momoyu-pet';

export function parseArgs(argv) {
  const opts = {
    tag: '',
    dmg: '',
    repo: DEFAULT_REPO,
    assetName: '',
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
    } else if (arg === '--tag') {
      opts.tag = argv[++i] ?? '';
    } else if (arg === '--dmg') {
      opts.dmg = argv[++i] ?? '';
    } else if (arg === '--repo') {
      opts.repo = argv[++i] ?? '';
    } else if (arg === '--asset-name') {
      opts.assetName = argv[++i] ?? '';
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
    if (!opts.assetName) {
      opts.assetName = deriveUniversalAssetName(opts.tag);
    }
  }
  return opts;
}

export function deriveUniversalAssetName(tag) {
  const ver = String(tag).replace(/^v/, '');
  return `Momoyu_${ver}_universal.dmg`;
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

export function validateGateOutputs({
  bundleId,
  lipoOutput,
  codesignOutput,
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

function runCmd(cmd, args, { allowNonZero = false } = {}) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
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

function verifyNotarizedDmg(dmgPath) {
  if (!fs.existsSync(dmgPath)) {
    throw new Error(`DMG not found: ${dmgPath}`);
  }
  const mountDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-dmg-verify-'));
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
    const appPath = path.join(mountDir, appName);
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
    // codesign -dvvv prints metadata to stderr
    const csRes = runCmd('/usr/bin/codesign', ['-dvvv', appPath], { allowNonZero: true });
    // spctl -a -vvv -t execute prints verdict to stderr
    const spctlRes = runCmd('/usr/sbin/spctl', ['-a', '-vvv', '-t', 'execute', appPath], {
      allowNonZero: true,
    });
    const staplerDmg = runCmd('/usr/bin/xcrun', ['stapler', 'validate', dmgPath], {
      allowNonZero: true,
    });
    const staplerApp = staplerDmg.ok
      ? staplerDmg
      : runCmd('/usr/bin/xcrun', ['stapler', 'validate', appPath], { allowNonZero: true });

    const gate = validateGateOutputs({
      bundleId,
      lipoOutput: lipoRes.combined,
      codesignOutput: csRes.combined,
      spctlOutput: spctlRes.combined,
      staplerOk: staplerDmg.ok || staplerApp.ok,
    });

    if (!gate.ok) {
      throw new Error(`Notarized DMG gate failed:\n- ${gate.errors.join('\n- ')}`);
    }

    return {
      appName,
      bundleId,
      lipo: lipoRes.combined.trim(),
      stapledTarget: staplerDmg.ok ? 'dmg' : 'app',
    };
  } finally {
    if (mounted) {
      runCmd('/usr/bin/hdiutil', ['detach', mountDir, '-force'], { allowNonZero: true });
    }
    fs.rmSync(mountDir, { recursive: true, force: true });
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/sync-notarized-macos-release.mjs --tag v0.6.x --dmg /path/to/Momoyu_0.6.x_macos.dmg [--repo Baymaxxx/momoyu-pet] [--asset-name Momoyu_0.6.x_universal.dmg] [--publish] [--dry-run]',
      ].join('\n'),
    );
    return;
  }

  const dmgAbs = path.resolve(opts.dmg);
  console.log(`[1/4] Verifying notarized DMG gate: ${dmgAbs}`);
  const gateInfo = verifyNotarizedDmg(dmgAbs);
  const { sha256, size } = computeFileSha256(dmgAbs);
  console.log(
    `      PASS: bundle=${gateInfo.bundleId}, team=${EXPECTED_TEAM_ID}, universal=yes, stapled=${gateInfo.stapledTarget}, size=${size}, sha256=${sha256}`,
  );

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-gh-sync-'));
  try {
    console.log(`[2/4] Reading existing SHA256SUMS.txt from ${opts.repo}@${opts.tag}`);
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
        `      NOTE: SHA256SUMS.txt not found on ${opts.tag} (${dlSums.stderr.trim() || 'empty'}); will generate fresh entry.`,
      );
    }

    const updatedSums = updateSha256SumsContent(existingSums, opts.assetName, sha256);
    fs.writeFileSync(sumsPath, updatedSums, 'utf8');

    if (opts.dryRun) {
      console.log('[3/4] --dry-run enabled: skipping gh release upload / publish.');
      console.log('      Planned upload asset:', opts.assetName);
      console.log('      Planned SHA256SUMS.txt:\n' + updatedSums.trimEnd());
      console.log('[4/4] Dry-run complete (no remote mutation performed).');
      return;
    }

    const stagedDmg = path.join(workDir, opts.assetName);
    fs.copyFileSync(dmgAbs, stagedDmg);

    console.log(`[3/4] Uploading ${opts.assetName} and SHA256SUMS.txt to ${opts.repo}@${opts.tag}`);
    runCmd('gh', [
      'release',
      'upload',
      opts.tag,
      stagedDmg,
      sumsPath,
      '-R',
      opts.repo,
      '--clobber',
    ]);

    if (opts.publish) {
      console.log(`      Publishing draft release ${opts.repo}@${opts.tag}`);
      runCmd('gh', ['release', 'edit', opts.tag, '-R', opts.repo, '--draft=false']);
    }

    console.log('[4/4] Round-trip verifying uploaded GitHub Release asset...');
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
      'SHA256SUMS.txt',
      '-D',
      verifyDir,
    ]);
    const remoteDmg = path.join(verifyDir, opts.assetName);
    const remoteCheck = computeFileSha256(remoteDmg);
    if (remoteCheck.size !== size || remoteCheck.sha256 !== sha256) {
      throw new Error(
        `Round-trip mismatch! local=(${size}, ${sha256}) vs remote=(${remoteCheck.size}, ${remoteCheck.sha256})`,
      );
    }
    const remoteSums = fs.readFileSync(path.join(verifyDir, 'SHA256SUMS.txt'), 'utf8');
    if (!remoteSums.includes(`${sha256}  ${opts.assetName}`)) {
      throw new Error('Remote SHA256SUMS.txt does not contain updated hash line');
    }
    console.log(
      `      VERIFIED: ${opts.repo}@${opts.tag} ${opts.assetName} matches byte-for-byte (${size} B, ${sha256}).`,
    );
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
