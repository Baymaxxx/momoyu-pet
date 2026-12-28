import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_CASK_PATH,
  DEFAULT_TAP_REPO,
  HOMEBREW_CASK_APP,
  HOMEBREW_CASK_DESC,
  HOMEBREW_CASK_URL_TEMPLATE,
  HOMEBREW_HOMEPAGE,
  HOMEBREW_ZAP_TRASH,
  buildTapUpdatePayload,
  deriveUniversalDmgAssetName,
  extractAssetSha256FromSums,
  normalizeSha256,
  normalizeVersion,
  parseCliArgs,
  parseHomebrewCask,
  renderHomebrewCask,
  syncHomebrewTapCask,
  verifyHomebrewCask,
} from './render-homebrew-cask.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function extractWorkflowPublishRunScript(workflowYml) {
  const marker = '- name: Generate SHA256SUMS and Release Body';
  const start = workflowYml.indexOf(marker);
  assert.notEqual(start, -1, 'release.yml missing "Generate SHA256SUMS and Release Body" step');
  const afterStep = workflowYml.slice(start);
  const runMatch = afterStep.match(/\n\s+run:\s*\|\n([\s\S]*?)\n\s+- uses:\s*softprops\/action-gh-release@v2/);
  assert.ok(runMatch, 'Could not locate run block before softprops/action-gh-release@v2');
  const rawLines = runMatch[1].split('\n');
  const minIndent = Math.min(
    ...rawLines.filter((l) => l.trim().length > 0).map((l) => l.match(/^\s*/)[0].length),
  );
  return rawLines.map((l) => (l.length >= minIndent ? l.slice(minIndent) : '')).join('\n');
}

function gitBlobSha1(text) {
  const buf = Buffer.from(text, 'utf8');
  return crypto
    .createHash('sha1')
    .update(`blob ${buf.length}\0`)
    .update(buf)
    .digest('hex');
}

test('release.yml defines gh_release attribution header, attachment guide, SHA256SUMS block, and body_path', () => {
  const workflowPath = path.join(REPO_ROOT, '.github', 'workflows', 'release.yml');
  const yml = fs.readFileSync(workflowPath, 'utf8');

  assert.ok(yml.includes('draft: true'), 'release.yml must keep draft: true');
  assert.ok(yml.includes('generate_release_notes: true'), 'release.yml must keep generate_release_notes: true');
  assert.ok(yml.includes('body_path: release-body.md'), 'release.yml must pass body_path: release-body.md');
  assert.ok(yml.includes('files: artifacts/*'), 'release.yml must upload only artifacts/*');
  assert.ok(
    yml.includes('https://lingjidan.cn/?src=gh_release#get') ||
      yml.includes('https://momoyu.dianmm.site/?src=gh_release#get'),
    'release.yml must include gh_release attributed download URL',
  );
  assert.ok(
    yml.includes('<!-- momoyu:sha256sums:start -->') && yml.includes('<!-- momoyu:sha256sums:end -->'),
    'release.yml must wrap SHA256SUMS block in updateable HTML comment markers',
  );

  // Execute the actual shell step extracted from release.yml in an isolated temp dir (v0.6.8 mock)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-release-body-test-'));
  try {
    const artifactsDir = path.join(tmpDir, 'artifacts');
    fs.mkdirSync(artifactsDir, { recursive: true });
    fs.writeFileSync(path.join(artifactsDir, 'Momoyu_0.6.8_universal.dmg'), 'mock-dmg-v068');
    fs.writeFileSync(path.join(artifactsDir, 'Momoyu_0.6.8_windows_x64.zip'), 'mock-zip-v068');
    fs.writeFileSync(path.join(artifactsDir, 'Momoyu_0.6.8_x64-setup.exe'), 'mock-exe-v068');

    // Provide a portable sha256sum shim on macOS if sha256sum is not installed
    const binDir = path.join(tmpDir, 'bin');
    fs.mkdirSync(binDir, { recursive: true });
    const shimPath = path.join(binDir, 'sha256sum');
    fs.writeFileSync(
      shimPath,
      '#!/usr/bin/env bash\nif command -v shasum >/dev/null 2>&1; then exec shasum -a 256 "$@"; else exec /usr/bin/sha256sum "$@"; fi\n',
      { mode: 0o755 },
    );

    const script = extractWorkflowPublishRunScript(yml);
    const res = spawnSync('/bin/bash', ['-euo', 'pipefail', '-c', script], {
      cwd: tmpDir,
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH || ''}`,
        RELEASE_TAG: 'v0.6.8',
        RELEASE_REPO: 'Baymaxxx/momoyu-pet',
      },
    });
    assert.equal(res.status, 0, `release.yml publish step failed:\n${res.stderr}\n${res.stdout}`);

    const bodyPath = path.join(tmpDir, 'release-body.md');
    assert.ok(fs.existsSync(bodyPath), 'release-body.md must be generated at workspace root');
    assert.equal(
      fs.existsSync(path.join(artifactsDir, 'release-body.md')),
      false,
      'release-body.md must NOT be placed inside artifacts/',
    );
    assert.equal(
      fs.existsSync(path.join(tmpDir, 'release-body.template.md')),
      false,
      'temporary release-body.template.md should be cleaned up',
    );

    const body = fs.readFileSync(bodyPath, 'utf8');
    const primaryUrlIdx = body.indexOf('https://lingjidan.cn/?src=gh_release#get');
    const mirrorUrlIdx = body.indexOf('https://momoyu.dianmm.site/?src=gh_release#get');
    const urlIdx = primaryUrlIdx !== -1 ? primaryUrlIdx : mirrorUrlIdx;
    const assetsIdx = body.indexOf('Assets');
    const shaIdx = body.indexOf('SHA256SUMS.txt');

    assert.ok(urlIdx !== -1, 'rendered body must contain gh_release attributed download URL');
    if (primaryUrlIdx !== -1 && mirrorUrlIdx !== -1) {
      assert.ok(primaryUrlIdx < mirrorUrlIdx, 'lingjidan.cn primary CTA must precede momoyu.dianmm.site backup mirror');
    }
    assert.ok(assetsIdx !== -1, 'rendered body must retain GitHub Release Assets guidance');
    assert.ok(shaIdx !== -1, 'rendered body must retain SHA256SUMS.txt section');
    assert.ok(urlIdx < assetsIdx && assetsIdx < shaIdx, 'gh_release CTA must appear at top before Assets & SHA-256');
    assert.match(body, /自动识别.*国内加速/, 'top CTA must explain system auto-detection and CN accelerated download');
    assert.ok(body.includes('brew install --cask Baymaxxx/tap/momoyu'), 'should mention Homebrew Cask install');
    assert.ok(body.includes('Momoyu_0.6.8_universal.dmg'), 'should interpolate v0.6.8 macOS universal DMG name');
    assert.ok(body.includes('Momoyu_0.6.8_windows_x64.zip'), 'should interpolate v0.6.8 Windows zip name');
    assert.ok(body.includes('Momoyu_0.6.8_x64-setup.exe'), 'should interpolate v0.6.8 Windows exe name');
    assert.ok(
      body.includes('https://github.com/Baymaxxx/momoyu-pet/releases/download/v0.6.8/SHA256SUMS.txt'),
      'should link directly to release SHA256SUMS.txt',
    );
    assert.ok(
      body.includes('shasum -a 256 -c SHA256SUMS.txt') && body.includes('sha256sum -c SHA256SUMS.txt'),
      'should include SHA-256 verification commands',
    );
    assert.equal(/__RELEASE_|__SHA256SUMS__/.test(body), false, 'no unresolved template placeholders may remain');

    const expectedDmgSha = crypto.createHash('sha256').update('mock-dmg-v068').digest('hex');
    assert.ok(
      body.includes(`${expectedDmgSha}  Momoyu_0.6.8_universal.dmg`),
      'rendered body must embed actual SHA256SUMS.txt checksum lines',
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('renderHomebrewCask renders canonical Baymaxxx/homebrew-tap Casks/momoyu.rb with lingjidan.cn homepage', () => {
  const rendered068 = renderHomebrewCask({
    version: 'v0.6.8',
    sha256: 'EE0F2570A7DCF31A59DF1066E627282940BECD2DA29BDF6DB9691578EA920E09',
  });
  assert.equal(HOMEBREW_HOMEPAGE, 'https://lingjidan.cn/?src=homebrew');
  assert.equal(Buffer.byteLength(rendered068, 'utf8'), 896);
  assert.ok(rendered068.includes('homepage "https://lingjidan.cn/?src=homebrew"'));
  assert.ok(gitBlobSha1(rendered068).length === 40);

  const parsed = parseHomebrewCask(rendered068);
  assert.equal(parsed.version, '0.6.8');
  assert.equal(parsed.sha256, 'ee0f2570a7dcf31a59df1066e627282940becd2da29bdf6db9691578ea920e09');
  assert.equal(parsed.url, HOMEBREW_CASK_URL_TEMPLATE);
  assert.equal(parsed.homepage, 'https://lingjidan.cn/?src=homebrew');
  assert.equal(parsed.desc, HOMEBREW_CASK_DESC);
  assert.equal(parsed.app, HOMEBREW_CASK_APP);
  assert.deepEqual(parsed.names, ['Momoyu', '摸摸鱼']);
  assert.equal(parsed.dependsOnMacos, '>= :catalina');
  assert.equal(parsed.hasLivecheck, true);
  assert.deepEqual(parsed.zapTrash, [...HOMEBREW_ZAP_TRASH]);
});

test('renderHomebrewCask, normalize helpers, and verifyHomebrewCask validate version, sha256, and SHA256SUMS parity', () => {
  assert.equal(normalizeVersion('v0.6.8'), '0.6.8');
  assert.equal(normalizeVersion('0.6.8'), '0.6.8');
  assert.equal(deriveUniversalDmgAssetName('v0.6.8'), 'Momoyu_0.6.8_universal.dmg');
  assert.throws(() => normalizeVersion('bad'), /Invalid version/);
  assert.throws(() => normalizeSha256('xyz'), /Invalid SHA-256/);

  const sha068 = 'f'.repeat(64);
  const cask068 = renderHomebrewCask({ version: '0.6.8', sha256: sha068 });
  const validSums = [
    `${sha068}  Momoyu_0.6.8_universal.dmg`,
    `${'e'.repeat(64)}  Momoyu_0.6.8-macos-universal.app.tar.gz`,
  ].join('\n');

  assert.equal(extractAssetSha256FromSums(validSums, 'Momoyu_0.6.8_universal.dmg'), sha068);
  assert.equal(
    extractAssetSha256FromSums(`${sha068} *Momoyu_0.6.8_universal.dmg\n`, 'Momoyu_0.6.8_universal.dmg'),
    sha068,
  );
  assert.equal(extractAssetSha256FromSums(validSums, 'missing.dmg'), null);

  const pass = verifyHomebrewCask(cask068, {
    version: 'v0.6.8',
    sha256: sha068,
    sha256SumsText: validSums,
  });
  assert.equal(pass.ok, true);
  assert.deepEqual(pass.errors, []);
  assert.equal(pass.sumsSha, sha068);

  // Mismatched SHA256SUMS.txt entry must fail double-check
  const wrongSums = `${'1'.repeat(64)}  Momoyu_0.6.8_universal.dmg\n`;
  const failSums = verifyHomebrewCask(cask068, {
    version: '0.6.8',
    sha256: sha068,
    sha256SumsText: wrongSums,
  });
  assert.equal(failSums.ok, false);
  assert.ok(failSums.errors.some((e) => e.includes('SHA-256 mismatch against SHA256SUMS.txt')));

  // Altered homepage or wrong version must fail
  const tampered = cask068.replace('?src=homebrew', '');
  const failTampered = verifyHomebrewCask(tampered, { version: '0.6.8', sha256: sha068 });
  assert.equal(failTampered.ok, false);
  assert.ok(failTampered.errors.some((e) => e.includes('homepage mismatch')));
});

test('syncHomebrewTapCask supports dry-run, pre-sync SHA256SUMS abort, and mocked round-trip update', () => {
  const sha068 = 'c'.repeat(64);
  const sums068 = `${sha068}  Momoyu_0.6.8_universal.dmg\n`;

  // 1. Dry-run never invokes gh
  let called = 0;
  const dryRes = syncHomebrewTapCask({
    version: 'v0.6.8',
    sha256: sha068,
    sha256SumsText: sums068,
    dryRun: true,
    runCmdImpl: () => {
      called += 1;
      throw new Error('should not call external command during dry-run');
    },
  });
  assert.equal(called, 0);
  assert.equal(dryRes.dryRun, true);
  assert.equal(dryRes.verified, true);
  assert.equal(dryRes.tapRepo, DEFAULT_TAP_REPO);
  assert.equal(dryRes.caskPath, DEFAULT_CASK_PATH);

  // 2. Pre-sync mismatch aborts before any gh API call
  assert.throws(
    () =>
      syncHomebrewTapCask({
        version: 'v0.6.8',
        sha256: sha068,
        sha256SumsText: `${'0'.repeat(64)}  Momoyu_0.6.8_universal.dmg\n`,
        dryRun: false,
        runCmdImpl: () => {
          throw new Error('must not run gh when pre-sync validation fails');
        },
      }),
    /pre-sync validation failed/,
  );

  // 3. Mocked remote PUT + round-trip GET verification
  const expectedCask = renderHomebrewCask({ version: '0.6.8', sha256: sha068 });
  const { payload } = buildTapUpdatePayload({
    version: '0.6.8',
    sha256: sha068,
    existingBlobSha: 'oldblobsha',
  });
  assert.equal(payload.message, 'chore(cask): bump momoyu to v0.6.8');
  assert.equal(payload.sha, 'oldblobsha');
  assert.equal(Buffer.from(payload.content, 'base64').toString('utf8'), expectedCask);

  let remoteContent = renderHomebrewCask({ version: '0.6.7', sha256: '1'.repeat(64) });
  const calls = [];
  const mockRun = (cmd, args) => {
    calls.push([cmd, ...args]);
    if (args[0] === 'api' && args[1] === '-X' && args[2] === 'PUT') {
      const inputIdx = args.indexOf('--input');
      const sent = JSON.parse(fs.readFileSync(args[inputIdx + 1], 'utf8'));
      assert.equal(sent.sha, 'blob-v067');
      assert.equal(sent.message, 'chore(cask): bump momoyu to v0.6.8');
      remoteContent = Buffer.from(sent.content, 'base64').toString('utf8');
      return { ok: true, stdout: '{}', stderr: '' };
    }
    return {
      ok: true,
      stdout: JSON.stringify({
        sha: 'blob-v067',
        content: Buffer.from(remoteContent, 'utf8').toString('base64'),
      }),
      stderr: '',
    };
  };

  const updated = syncHomebrewTapCask({
    version: 'v0.6.8',
    sha256: sha068,
    sha256SumsText: sums068,
    dryRun: false,
    runCmdImpl: mockRun,
  });
  assert.equal(updated.updated, true);
  assert.equal(updated.alreadyUpToDate, false);
  assert.equal(updated.verified, true);
  assert.equal(calls.length, 3); // GET existing -> PUT update -> GET round-trip verify

  // 4. Subsequent sync with same content is idempotent (only 1 GET, no PUT)
  calls.length = 0;
  const noop = syncHomebrewTapCask({
    version: 'v0.6.8',
    sha256: sha068,
    sha256SumsText: sums068,
    dryRun: false,
    runCmdImpl: mockRun,
  });
  assert.equal(noop.updated, false);
  assert.equal(noop.alreadyUpToDate, true);
  assert.equal(calls.length, 1);
});

test('render-homebrew-cask.mjs CLI supports --dmg, --verify-sums, --output, --check, and --sync-tap --dry-run', () => {
  const parsed = parseCliArgs(['--tag', 'v0.6.8', '--sha256', 'd'.repeat(64)]);
  assert.equal(parsed.version, '0.6.8');
  assert.equal(parsed.assetName, 'Momoyu_0.6.8_universal.dmg');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-cask-cli-'));
  try {
    const dmgPath = path.join(tmpDir, 'Momoyu_0.6.8_macos.dmg');
    fs.writeFileSync(dmgPath, 'notarized-universal-dmg-bytes-068');
    const dmgSha = crypto.createHash('sha256').update('notarized-universal-dmg-bytes-068').digest('hex');
    const sumsPath = path.join(tmpDir, 'SHA256SUMS.txt');
    fs.writeFileSync(sumsPath, `${dmgSha}  Momoyu_0.6.8_universal.dmg\n`, 'utf8');
    const outPath = path.join(tmpDir, 'Casks', 'momoyu.rb');
    const scriptPath = path.join(REPO_ROOT, 'scripts', 'render-homebrew-cask.mjs');

    // Render to --output with --dmg + --verify-sums
    const renderRes = spawnSync(
      process.execPath,
      [scriptPath, '--tag', 'v0.6.8', '--dmg', dmgPath, '--verify-sums', sumsPath, '--output', outPath],
      { encoding: 'utf8' },
    );
    assert.equal(renderRes.status, 0, renderRes.stderr);
    assert.ok(fs.existsSync(outPath));

    // Check rendered file with --sums + --check
    const checkRes = spawnSync(
      process.execPath,
      [scriptPath, '--tag', 'v0.6.8', '--sums', sumsPath, '--check', outPath],
      { encoding: 'utf8' },
    );
    assert.equal(checkRes.status, 0, checkRes.stderr);
    assert.match(checkRes.stdout, /\[PASS\] Homebrew Cask verified/);

    // Dry-run --sync-tap prints rendered cask without mutating remote
    const drySyncRes = spawnSync(
      process.execPath,
      [scriptPath, '--tag', 'v0.6.8', '--dmg', dmgPath, '--verify-sums', sumsPath, '--sync-tap', '--dry-run'],
      { encoding: 'utf8' },
    );
    assert.equal(drySyncRes.status, 0, drySyncRes.stderr);
    assert.ok(drySyncRes.stdout.includes(`sha256 "${dmgSha}"`));
    assert.match(drySyncRes.stderr, /--dry-run enabled/);

    // Mismatched SHA256SUMS.txt fails with non-zero exit
    const badSumsPath = path.join(tmpDir, 'BAD_SHA256SUMS.txt');
    fs.writeFileSync(badSumsPath, `${'9'.repeat(64)}  Momoyu_0.6.8_universal.dmg\n`, 'utf8');
    const badRes = spawnSync(
      process.execPath,
      [scriptPath, '--tag', 'v0.6.8', '--dmg', dmgPath, '--verify-sums', badSumsPath],
      { encoding: 'utf8' },
    );
    assert.notEqual(badRes.status, 0);
    assert.match(badRes.stderr, /SHA-256 mismatch/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('release docs record gh_release attribution and Baymaxxx/homebrew-tap Casks/momoyu.rb closing step', () => {
  const agents = fs.readFileSync(path.join(REPO_ROOT, 'AGENTS.md'), 'utf8');
  const distDoc = fs.readFileSync(
    path.join(REPO_ROOT, 'docs', 'distribution-and-hot-update-architecture.md'),
    'utf8',
  );
  for (const [label, content] of [
    ['AGENTS.md', agents],
    ['docs/distribution-and-hot-update-architecture.md', distDoc],
  ]) {
    assert.ok(
      content.includes('https://lingjidan.cn/?src=gh_release#get'),
      `${label} should document primary lingjidan.cn gh_release attributed download URL`,
    );
    assert.ok(
      content.includes('Baymaxxx/homebrew-tap') && content.includes('Casks/momoyu.rb'),
      `${label} should document Baymaxxx/homebrew-tap Casks/momoyu.rb sync`,
    );
    assert.ok(
      content.includes('SHA256SUMS.txt'),
      `${label} should require SHA-256 parity check with SHA256SUMS.txt`,
    );
  }
  assert.ok(
    distDoc.includes('momoyu-web/static/edgeone.json') && distDoc.includes('cacheTtl'),
    'distribution-and-hot-update-architecture.md should document edgeone.json cache rules',
  );
});

test('momoyu-web/static/edgeone.json configures CORS, mutable no-cache + cacheTtl:0, and immutable archive headers', () => {
  const edgeonePath = path.join(REPO_ROOT, 'momoyu-web', 'static', 'edgeone.json');
  const raw = fs.readFileSync(edgeonePath, 'utf8');
  const cfg = JSON.parse(raw);

  assert.ok(Array.isArray(cfg.headers), 'edgeone.json must have headers array');
  assert.ok(Array.isArray(cfg.caches), 'edgeone.json must have caches array');

  // EdgeOne source pattern constraint: at most 1 wildcard "*" per source rule
  for (const rule of [...cfg.headers, ...cfg.caches]) {
    assert.equal(typeof rule.source, 'string', 'every rule must define string source');
    const starCount = (rule.source.match(/\*/g) || []).length;
    assert.ok(
      starCount <= 1,
      `EdgeOne source rule may contain at most 1 "*": "${rule.source}" has ${starCount}`,
    );
  }

  const headerRuleBySource = new Map(cfg.headers.map((r) => [r.source, r.headers || []]));
  const cacheRuleBySource = new Map(cfg.caches.map((r) => [r.source, r]));
  const getHeaderValue = (source, key) => {
    const entries = headerRuleBySource.get(source);
    if (!entries) return null;
    const found = entries.find((h) => String(h.key).toLowerCase() === key.toLowerCase());
    return found ? found.value : null;
  };

  // Preserve existing /fx-packs/* and /fx-packs/v1/assets/* CORS headers
  for (const corsSource of ['/fx-packs/*', '/fx-packs/v1/assets/*']) {
    assert.equal(
      getHeaderValue(corsSource, 'Access-Control-Allow-Origin'),
      '*',
      `${corsSource} must preserve Access-Control-Allow-Origin: *`,
    );
    assert.equal(
      getHeaderValue(corsSource, 'Access-Control-Allow-Methods'),
      'GET, HEAD, OPTIONS',
      `${corsSource} must preserve Access-Control-Allow-Methods`,
    );
  }

  // 7 mutable manifest / checksum endpoints: no-cache + cacheTtl: 0
  const mutableSources = [
    '/hot-update/manifest.json',
    '/hot-update/manifest-canary.json',
    '/hot-update/content-pack.json',
    '/hot-update/plugins-catalog.json',
    '/releases/latest.json',
    '/downloads/SHA256SUMS.txt',
    '/fx-packs/v1/fx-catalog.v1.json',
  ];
  for (const source of mutableSources) {
    assert.equal(
      getHeaderValue(source, 'Cache-Control'),
      'no-cache, must-revalidate',
      `${source} must set Cache-Control: no-cache, must-revalidate`,
    );
    const cacheRule = cacheRuleBySource.get(source);
    assert.ok(cacheRule, `${source} must be present in caches[]`);
    assert.equal(cacheRule.cacheTtl, 0, `${source} must set cacheTtl: 0`);
  }

  // 5 immutable versioned/hashed archive rules: 30d immutable cache
  const immutableSources = [
    '/downloads/*.dmg',
    '/downloads/*.zip',
    '/downloads/*.exe',
    '/downloads/*.tar.gz',
    '/hot-update/*.tar.gz',
  ];
  for (const source of immutableSources) {
    const cc = getHeaderValue(source, 'Cache-Control');
    assert.equal(
      cc,
      'public, max-age=2592000, immutable',
      `${source} must set Cache-Control: public, max-age=2592000, immutable`,
    );
  }

  // Verify vite.landing.config.ts mirrors momoyu-web/static into dist-landing
  const viteLanding = fs.readFileSync(path.join(REPO_ROOT, 'vite.landing.config.ts'), 'utf8');
  assert.ok(
    viteLanding.includes("momoyu-web/static") && viteLanding.includes('mirrorLandingStaticFiles'),
    'vite.landing.config.ts must mirror momoyu-web/static (including edgeone.json) into dist-landing',
  );
});
