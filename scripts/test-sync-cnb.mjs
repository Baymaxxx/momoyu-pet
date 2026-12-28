#!/usr/bin/env node
/**
 * Unit tests for scripts/sync-cnb-release.py
 * Verifies zero legacy KuroCat leakage and clean --dry-run execution without credentials.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const scriptPath = path.join(repoRoot, 'scripts/sync-cnb-release.py');
const src = fs.readFileSync(scriptPath, 'utf8');

test('sync-cnb-release.py has zero legacy kurocat.org / qianyiai / KUROCAT_CNB_TOKEN leakage', () => {
  for (const forbidden of [
    /kurocat\.org/i,
    /kurocat\.net/i,
    /kurocat\/KuroCat/i,
    /qianyiai\/KuroCat/i,
    /qianyi\.one/i,
    /KUROCAT_CNB_TOKEN/,
    /KUROCAT_CNB_REPO/,
    /\.kurocat-secrets/,
    /KuroCat-CNB-Sync/,
  ]) {
    assert.doesNotMatch(src, forbidden, `Found legacy pattern in sync-cnb-release.py: ${forbidden}`);
  }

  assert.match(src, /DEFAULT_REPO\s*=\s*"Baymaxxx\/momoyu-pet"/);
  assert.match(src, /OFFICIAL_SITE\s*=\s*"https:\/\/lingjidan\.cn"/);
  assert.match(src, /MOMOYU_CNB_TOKEN/);
  assert.match(src, /https:\/\/github\.com\/Baymaxxx\/momoyu-pet\/releases\/download/);
});

test('sync-cnb-release.py --dry-run runs cleanly without credentials (standalone & with --latest-json)', () => {
  const cleanEnv = { ...process.env };
  delete cleanEnv.MOMOYU_CNB_TOKEN;
  delete cleanEnv.MOMOYU_CNB_REPO;

  const standaloneOut = execFileSync('python3', [scriptPath, '--dry-run'], {
    cwd: repoRoot,
    env: cleanEnv,
    encoding: 'utf8',
  });
  assert.match(standaloneOut, /repo=Baymaxxx\/momoyu-pet/);
  assert.match(standaloneOut, /site=https:\/\/lingjidan\.cn/);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-cnb-test-'));
  try {
    const sampleLatest = {
      tag_name: 'v0.6.8',
      body: 'Momoyu v0.6.8',
      assets: [
        {
          name: 'Momoyu_0.6.8_macos.dmg',
          size: 16 * 1024 * 1024,
          browser_download_url: 'https://lingjidan.cn/downloads/Momoyu_0.6.8_macos.dmg',
        },
        {
          name: 'Momoyu_0.6.8_x64-setup.exe',
          size: 12 * 1024 * 1024,
          browser_download_url: 'https://lingjidan.cn/downloads/Momoyu_0.6.8_x64-setup.exe',
        },
      ],
    };
    const latestPath = path.join(tmpDir, 'latest.json');
    fs.writeFileSync(latestPath, JSON.stringify(sampleLatest, null, 2), 'utf8');

    const planOut = execFileSync(
      'python3',
      [scriptPath, '--latest-json', latestPath, '--dry-run'],
      { cwd: repoRoot, env: cleanEnv, encoding: 'utf8' },
    );
    assert.match(planOut, /repo=Baymaxxx\/momoyu-pet/);
    assert.match(planOut, /site=https:\/\/lingjidan\.cn/);
    assert.match(planOut, /tag=v0\.6\.8/);
    assert.match(planOut, /assets_to_sync=2/);
    assert.match(planOut, /Momoyu_0\.6\.8_macos\.dmg/);
    assert.match(planOut, /Momoyu_0\.6\.8_x64-setup\.exe/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
