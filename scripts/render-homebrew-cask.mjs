#!/usr/bin/env node
/**
 * Renders, verifies, and optionally syncs Baymaxxx/homebrew-tap Casks/momoyu.rb
 * using the notarized Universal macOS DMG version and SHA-256.
 *
 * Format is aligned 100% with the live Baymaxxx/homebrew-tap Casks/momoyu.rb.
 *
 * Usage:
 *   # Dry-run render to stdout from DMG or explicit SHA-256
 *   node scripts/render-homebrew-cask.mjs --tag v0.6.8 --dmg /path/to/Momoyu_0.6.8_macos.dmg
 *   node scripts/render-homebrew-cask.mjs --version 0.6.8 --sha256 <64-hex>
 *
 *   # Render and cross-check SHA-256 against SHA256SUMS.txt
 *   node scripts/render-homebrew-cask.mjs --tag v0.6.8 --dmg /path/to/Momoyu_0.6.8_macos.dmg --verify-sums /path/to/SHA256SUMS.txt
 *
 *   # Verify an existing local Casks/momoyu.rb file
 *   node scripts/render-homebrew-cask.mjs --tag v0.6.8 --sums /path/to/SHA256SUMS.txt --check /path/to/Casks/momoyu.rb
 *
 *   # Explicitly sync Baymaxxx/homebrew-tap (only when --sync-tap is passed without --dry-run)
 *   node scripts/render-homebrew-cask.mjs --tag v0.6.8 --dmg /path/to/Momoyu_0.6.8_macos.dmg --verify-sums /path/to/SHA256SUMS.txt --sync-tap
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const DEFAULT_TAP_REPO = 'Baymaxxx/homebrew-tap';
export const DEFAULT_CASK_PATH = 'Casks/momoyu.rb';
export const DEFAULT_RELEASE_REPO = 'Baymaxxx/momoyu-pet';
export const HOMEBREW_HOMEPAGE = 'https://momoyu.dianmm.site/?src=homebrew';
export const HOMEBREW_CASK_URL_TEMPLATE =
  'https://github.com/Baymaxxx/momoyu-pet/releases/download/v#{version}/Momoyu_#{version}_universal.dmg';
export const HOMEBREW_VERIFIED_HOST = 'github.com/Baymaxxx/momoyu-pet/';
export const HOMEBREW_CASK_DESC =
  "Quiet desktop cat companion that types along and visits your work buddy's screen";
export const HOMEBREW_CASK_APP = 'Momoyu.app';
export const HOMEBREW_ZAP_TRASH = Object.freeze([
  '~/Library/Application Support/site.dianmm.momoyu',
  '~/Library/Caches/site.dianmm.momoyu',
  '~/Library/Logs/site.dianmm.momoyu',
  '~/Library/Preferences/site.dianmm.momoyu.plist',
  '~/Library/Saved Application State/site.dianmm.momoyu.savedState',
  '~/Library/WebKit/site.dianmm.momoyu',
]);

export function normalizeVersion(tagOrVersion) {
  const raw = String(tagOrVersion ?? '').trim();
  const ver = raw.startsWith('v') ? raw.slice(1) : raw;
  if (!/^\d+\.\d+\.\d+([-.][0-9A-Za-z.]+)?$/.test(ver)) {
    throw new Error(`Invalid version/tag (expected X.Y.Z or vX.Y.Z): "${raw}"`);
  }
  return ver;
}

export function normalizeSha256(sha256Hex) {
  const normalized = String(sha256Hex ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    throw new Error(`Invalid SHA-256 hex: "${sha256Hex}"`);
  }
  return normalized;
}

export function deriveUniversalDmgAssetName(tagOrVersion) {
  const ver = normalizeVersion(tagOrVersion);
  return `Momoyu_${ver}_universal.dmg`;
}

export function computeFileSha256Hex(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

export function renderHomebrewCask({ version, sha256 }) {
  const ver = normalizeVersion(version);
  const hash = normalizeSha256(sha256);
  const zapLines = HOMEBREW_ZAP_TRASH.map((entry) => `    "${entry}",`).join('\n');

  return [
    'cask "momoyu" do',
    `  version "${ver}"`,
    `  sha256 "${hash}"`,
    '',
    `  url "${HOMEBREW_CASK_URL_TEMPLATE}",`,
    `      verified: "${HOMEBREW_VERIFIED_HOST}"`,
    '  name "Momoyu"',
    '  name "摸摸鱼"',
    `  desc "${HOMEBREW_CASK_DESC}"`,
    `  homepage "${HOMEBREW_HOMEPAGE}"`,
    '',
    '  livecheck do',
    '    url :url',
    '    strategy :github_latest',
    '  end',
    '',
    '  depends_on macos: ">= :catalina"',
    '',
    `  app "${HOMEBREW_CASK_APP}"`,
    '',
    '  zap trash: [',
    zapLines,
    '  ]',
    'end',
    '',
  ].join('\n');
}

export function parseHomebrewCask(content) {
  const text = String(content ?? '');
  const versionMatch = text.match(/^\s*version\s+"([^"]+)"\s*$/m);
  const shaMatch = text.match(/^\s*sha256\s+"([^"]+)"\s*$/m);
  const urlMatch = text.match(/^\s*url\s+"([^"]+)"/m);
  const verifiedMatch = text.match(/verified:\s+"([^"]+)"/);
  const descMatch = text.match(/^\s*desc\s+"([^"]+)"\s*$/m);
  const homepageMatch = text.match(/^\s*homepage\s+"([^"]+)"\s*$/m);
  const appMatch = text.match(/^\s*app\s+"([^"]+)"\s*$/m);
  const dependsMatch = text.match(/^\s*depends_on\s+macos:\s+"([^"]+)"\s*$/m);
  const names = [...text.matchAll(/^\s*name\s+"([^"]+)"\s*$/gm)].map((m) => m[1]);
  const zapBlockMatch = text.match(/^\s*zap\s+trash:\s+\[([\s\S]*?)^\s*\]/m);
  const zapTrash = zapBlockMatch
    ? [...zapBlockMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1])
    : [];

  return {
    version: versionMatch ? versionMatch[1] : null,
    sha256: shaMatch ? shaMatch[1] : null,
    url: urlMatch ? urlMatch[1] : null,
    verified: verifiedMatch ? verifiedMatch[1] : null,
    names,
    desc: descMatch ? descMatch[1] : null,
    homepage: homepageMatch ? homepageMatch[1] : null,
    app: appMatch ? appMatch[1] : null,
    dependsOnMacos: dependsMatch ? dependsMatch[1] : null,
    hasLivecheck: /livecheck\s+do[\s\S]*?strategy\s+:github_latest[\s\S]*?end/.test(text),
    zapTrash,
  };
}

export function extractAssetSha256FromSums(sha256SumsText, assetName) {
  const target = String(assetName ?? '').trim();
  if (!target) {
    throw new Error('Missing assetName for SHA256SUMS lookup');
  }
  const lines = String(sha256SumsText ?? '').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/);
    if (match && match[2].trim() === target) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

export function verifyHomebrewCask(
  content,
  { version, sha256, sha256SumsText = null, assetName = null } = {},
) {
  const errors = [];
  let expectedVer;
  let expectedSha;
  try {
    expectedVer = normalizeVersion(version);
  } catch (err) {
    errors.push(err.message);
  }
  try {
    expectedSha = normalizeSha256(sha256);
  } catch (err) {
    errors.push(err.message);
  }

  const parsed = parseHomebrewCask(content);

  if (expectedVer && parsed.version !== expectedVer) {
    errors.push(`version mismatch: expected "${expectedVer}", got "${parsed.version}"`);
  }
  if (expectedSha && parsed.sha256 !== expectedSha) {
    errors.push(`sha256 mismatch: expected "${expectedSha}", got "${parsed.sha256}"`);
  }
  if (parsed.url !== HOMEBREW_CASK_URL_TEMPLATE) {
    errors.push(`url mismatch: expected "${HOMEBREW_CASK_URL_TEMPLATE}", got "${parsed.url}"`);
  }
  if (parsed.verified !== HOMEBREW_VERIFIED_HOST) {
    errors.push(
      `verified host mismatch: expected "${HOMEBREW_VERIFIED_HOST}", got "${parsed.verified}"`,
    );
  }
  if (parsed.homepage !== HOMEBREW_HOMEPAGE) {
    errors.push(`homepage mismatch: expected "${HOMEBREW_HOMEPAGE}", got "${parsed.homepage}"`);
  }
  if (parsed.desc !== HOMEBREW_CASK_DESC) {
    errors.push(`desc mismatch: expected "${HOMEBREW_CASK_DESC}", got "${parsed.desc}"`);
  }
  if (parsed.app !== HOMEBREW_CASK_APP) {
    errors.push(`app mismatch: expected "${HOMEBREW_CASK_APP}", got "${parsed.app}"`);
  }
  if (!parsed.hasLivecheck) {
    errors.push('missing livecheck block with strategy :github_latest');
  }
  if (JSON.stringify(parsed.zapTrash) !== JSON.stringify(HOMEBREW_ZAP_TRASH)) {
    errors.push('zap trash entries do not match expected Momoyu bundle paths');
  }

  let sumsSha = null;
  if (sha256SumsText !== null && sha256SumsText !== undefined && expectedVer) {
    const targetAsset = assetName || deriveUniversalDmgAssetName(expectedVer);
    sumsSha = extractAssetSha256FromSums(sha256SumsText, targetAsset);
    if (!sumsSha) {
      errors.push(`SHA256SUMS.txt is missing entry for ${targetAsset}`);
    } else if (expectedSha && sumsSha !== expectedSha) {
      errors.push(
        `SHA-256 mismatch against SHA256SUMS.txt (${targetAsset}): cask="${expectedSha}" vs SHA256SUMS="${sumsSha}"`,
      );
    }
  }

  const expected =
    expectedVer && expectedSha
      ? renderHomebrewCask({ version: expectedVer, sha256: expectedSha })
      : null;
  if (expected && String(content ?? '') !== expected) {
    errors.push('Casks/momoyu.rb formatting differs from canonical template');
  }

  return {
    ok: errors.length === 0,
    errors,
    parsed,
    sumsSha,
    expected,
  };
}

export function buildTapUpdatePayload({
  version,
  sha256,
  existingBlobSha = '',
  message = '',
}) {
  const ver = normalizeVersion(version);
  const hash = normalizeSha256(sha256);
  const rendered = renderHomebrewCask({ version: ver, sha256: hash });
  const payload = {
    message: message || `chore(cask): bump momoyu to v${ver}`,
    content: Buffer.from(rendered, 'utf8').toString('base64'),
  };
  if (existingBlobSha) {
    payload.sha = String(existingBlobSha).trim();
  }
  return { payload, rendered };
}

function defaultRunCmd(cmd, args, { allowNonZero = false } = {}) {
  const res = spawnSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stdout = res.stdout ? String(res.stdout) : '';
  const stderr = res.stderr ? String(res.stderr) : '';
  if (!res.error && res.status === 0) {
    return { ok: true, stdout, stderr };
  }
  if (allowNonZero) {
    return { ok: false, stdout, stderr };
  }
  throw new Error(
    `Command failed: ${cmd} ${args.join(' ')}\n${stderr || stdout || res.error?.message || `exit ${res.status}`}`,
  );
}

export function syncHomebrewTapCask({
  version,
  sha256,
  sha256SumsText = null,
  assetName = null,
  tapRepo = DEFAULT_TAP_REPO,
  caskPath = DEFAULT_CASK_PATH,
  dryRun = false,
  runCmdImpl = defaultRunCmd,
}) {
  const ver = normalizeVersion(version);
  const hash = normalizeSha256(sha256);
  const rendered = renderHomebrewCask({ version: ver, sha256: hash });

  const localCheck = verifyHomebrewCask(rendered, {
    version: ver,
    sha256: hash,
    sha256SumsText,
    assetName,
  });
  if (!localCheck.ok) {
    throw new Error(`Homebrew Cask pre-sync validation failed:\n- ${localCheck.errors.join('\n- ')}`);
  }

  if (dryRun) {
    return {
      dryRun: true,
      updated: false,
      alreadyUpToDate: false,
      verified: true,
      tapRepo,
      caskPath,
      version: ver,
      sha256: hash,
      rendered,
    };
  }

  const endpoint = `repos/${tapRepo}/contents/${caskPath}`;
  const existingRes = runCmdImpl('gh', ['api', endpoint], { allowNonZero: true });
  let existingBlobSha = '';
  if (existingRes.ok) {
    const existingMeta = JSON.parse(existingRes.stdout);
    existingBlobSha = String(existingMeta.sha || '');
    const remoteText = existingMeta.content
      ? Buffer.from(String(existingMeta.content).replace(/\s+/g, ''), 'base64').toString('utf8')
      : '';
    if (remoteText === rendered) {
      return {
        dryRun: false,
        updated: false,
        alreadyUpToDate: true,
        verified: true,
        tapRepo,
        caskPath,
        version: ver,
        sha256: hash,
        rendered,
      };
    }
  }

  const { payload } = buildTapUpdatePayload({
    version: ver,
    sha256: hash,
    existingBlobSha,
  });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-homebrew-tap-'));
  try {
    const payloadPath = path.join(tmpDir, 'payload.json');
    fs.writeFileSync(payloadPath, JSON.stringify(payload), 'utf8');
    runCmdImpl('gh', ['api', '-X', 'PUT', endpoint, '--input', payloadPath]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Round-trip verify remote Casks/momoyu.rb matches expected version, sha256, and SHA256SUMS.txt
  const verifyRes = runCmdImpl('gh', ['api', endpoint]);
  const verifyMeta = JSON.parse(verifyRes.stdout);
  const remoteRendered = Buffer.from(
    String(verifyMeta.content || '').replace(/\s+/g, ''),
    'base64',
  ).toString('utf8');
  const remoteCheck = verifyHomebrewCask(remoteRendered, {
    version: ver,
    sha256: hash,
    sha256SumsText,
    assetName,
  });
  if (!remoteCheck.ok) {
    throw new Error(
      `Homebrew Tap round-trip verification failed (${tapRepo}/${caskPath}):\n- ${remoteCheck.errors.join('\n- ')}`,
    );
  }

  return {
    dryRun: false,
    updated: true,
    alreadyUpToDate: false,
    verified: true,
    tapRepo,
    caskPath,
    version: ver,
    sha256: hash,
    rendered: remoteRendered,
  };
}

export function parseCliArgs(argv) {
  const opts = {
    version: '',
    sha256: '',
    dmg: '',
    sums: '',
    verifySums: '',
    assetName: '',
    check: '',
    output: '',
    syncTap: false,
    dryRun: false,
    tapRepo: DEFAULT_TAP_REPO,
    caskPath: DEFAULT_CASK_PATH,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--version' || arg === '--tag') {
      opts.version = argv[++i] ?? '';
    } else if (arg === '--sha256') {
      opts.sha256 = argv[++i] ?? '';
    } else if (arg === '--dmg') {
      opts.dmg = argv[++i] ?? '';
    } else if (arg === '--sums') {
      opts.sums = argv[++i] ?? '';
    } else if (arg === '--verify-sums') {
      opts.verifySums = argv[++i] ?? '';
    } else if (arg === '--asset-name') {
      opts.assetName = argv[++i] ?? '';
    } else if (arg === '--check') {
      opts.check = argv[++i] ?? '';
    } else if (arg === '--output' || arg === '-o') {
      opts.output = argv[++i] ?? '';
    } else if (arg === '--sync-tap') {
      opts.syncTap = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--tap-repo') {
      opts.tapRepo = argv[++i] ?? '';
    } else if (arg === '--cask-path') {
      opts.caskPath = argv[++i] ?? '';
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!opts.help) {
    opts.version = normalizeVersion(opts.version);
    if (!opts.sha256 && !opts.dmg && !opts.sums) {
      throw new Error('Provide one of --sha256 <64-hex>, --dmg <path>, or --sums <SHA256SUMS.txt>');
    }
    if (opts.sha256) {
      opts.sha256 = normalizeSha256(opts.sha256);
    }
    if (!opts.assetName) {
      opts.assetName = deriveUniversalDmgAssetName(opts.version);
    }
    if (!opts.tapRepo || !opts.tapRepo.includes('/')) {
      throw new Error(`Invalid --tap-repo (expected owner/name): "${opts.tapRepo}"`);
    }
  }

  return opts;
}

function resolveInputs(opts) {
  let sumsText = null;
  const sumsFile = opts.verifySums || opts.sums;
  if (sumsFile) {
    sumsText = fs.readFileSync(path.resolve(sumsFile), 'utf8');
  }

  let sha256 = opts.sha256;
  if (opts.dmg) {
    const dmgSha = computeFileSha256Hex(path.resolve(opts.dmg));
    if (sha256 && sha256 !== dmgSha) {
      throw new Error(`--sha256 (${sha256}) does not match computed DMG SHA-256 (${dmgSha})`);
    }
    sha256 = dmgSha;
  }

  if (!sha256 && sumsText) {
    const extracted = extractAssetSha256FromSums(sumsText, opts.assetName);
    if (!extracted) {
      throw new Error(`SHA256SUMS.txt does not contain an entry for ${opts.assetName}`);
    }
    sha256 = extracted;
  }

  sha256 = normalizeSha256(sha256);

  if (sumsText) {
    const sumsSha = extractAssetSha256FromSums(sumsText, opts.assetName);
    if (!sumsSha) {
      throw new Error(`SHA256SUMS.txt does not contain an entry for ${opts.assetName}`);
    }
    if (sumsSha !== sha256) {
      throw new Error(
        `SHA-256 mismatch for ${opts.assetName}: target=${sha256} vs SHA256SUMS.txt=${sumsSha}`,
      );
    }
  }

  return { sha256, sumsText };
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      [
        'Usage: node scripts/render-homebrew-cask.mjs --tag v0.6.x (--dmg <path> | --sha256 <hex> | --sums <SHA256SUMS.txt>) [--verify-sums <SHA256SUMS.txt>] [--check <Casks/momoyu.rb>] [--output <path>] [--sync-tap] [--dry-run] [--tap-repo Baymaxxx/homebrew-tap] [--cask-path Casks/momoyu.rb]',
      ].join('\n'),
    );
    return;
  }

  const { sha256, sumsText } = resolveInputs(opts);

  if (opts.check) {
    const existing = fs.readFileSync(path.resolve(opts.check), 'utf8');
    const result = verifyHomebrewCask(existing, {
      version: opts.version,
      sha256,
      sha256SumsText: sumsText,
      assetName: opts.assetName,
    });
    if (!result.ok) {
      throw new Error(`Homebrew Cask check failed (${opts.check}):\n- ${result.errors.join('\n- ')}`);
    }
    console.log(
      `[PASS] Homebrew Cask verified: version=${opts.version}, sha256=${sha256}` +
        (sumsText ? `, SHA256SUMS(${opts.assetName})=MATCH` : ''),
    );
    return;
  }

  const rendered = renderHomebrewCask({ version: opts.version, sha256 });

  if (opts.output) {
    const outAbs = path.resolve(opts.output);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    fs.writeFileSync(outAbs, rendered, 'utf8');
    console.error(`[render-homebrew-cask] Wrote ${outAbs} (v${opts.version}, sha256=${sha256})`);
  }

  if (opts.syncTap) {
    const res = syncHomebrewTapCask({
      version: opts.version,
      sha256,
      sha256SumsText: sumsText,
      assetName: opts.assetName,
      tapRepo: opts.tapRepo,
      caskPath: opts.caskPath,
      dryRun: opts.dryRun,
    });
    if (res.dryRun) {
      console.error(
        `[render-homebrew-cask] --dry-run enabled: skipping PUT ${res.tapRepo}/${res.caskPath}`,
      );
      process.stdout.write(res.rendered);
      return;
    }
    const actionLabel = res.alreadyUpToDate ? 'ALREADY UP TO DATE' : 'UPDATED & VERIFIED';
    console.log(
      `[render-homebrew-cask] ${actionLabel}: ${res.tapRepo}/${res.caskPath} (v${res.version}, sha256=${res.sha256})`,
    );
    return;
  }

  if (!opts.output) {
    process.stdout.write(rendered);
  }
}

const isEntrypoint =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  try {
    main();
  } catch (err) {
    console.error(`[render-homebrew-cask] ERROR: ${err.message}`);
    process.exit(1);
  }
}
