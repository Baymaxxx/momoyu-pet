#!/usr/bin/env node
/**
 * Unit tests for scripts/push-indexnow.mjs and scripts/push-baidu.mjs
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_KEY_FILE_PATH,
  DEFAULT_SITEMAP_PATH,
  INDEXNOW_HOST,
  INDEXNOW_KEY,
  INDEXNOW_KEY_LOCATION,
  INDEXNOW_URLS,
  buildIndexNowPayload,
  extractSitemapUrls,
} from './push-indexnow.mjs';
import { BAIDU_SITE, buildBaiduPushRequest } from './push-baidu.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

test('INDEXNOW_HOST uses canonical lingjidan.cn and key file matches INDEXNOW_KEY', () => {
  assert.equal(INDEXNOW_HOST, 'lingjidan.cn');
  assert.equal(INDEXNOW_KEY_LOCATION, `https://lingjidan.cn/${INDEXNOW_KEY}.txt`);
  assert.equal(fs.existsSync(DEFAULT_KEY_FILE_PATH), true, `Missing IndexNow key file: ${DEFAULT_KEY_FILE_PATH}`);
  assert.equal(fs.readFileSync(DEFAULT_KEY_FILE_PATH, 'utf8').trim(), INDEXNOW_KEY);
});

test('extractSitemapUrls dynamically parses every https://lingjidan.cn/ <loc> from sitemap.xml', () => {
  const xml = fs.readFileSync(DEFAULT_SITEMAP_PATH, 'utf8');
  const rawLocs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].trim());
  const expected = [...new Set(rawLocs.filter((u) => u.startsWith('https://lingjidan.cn/')))];

  const extracted = extractSitemapUrls(DEFAULT_SITEMAP_PATH, 'lingjidan.cn');
  assert.deepEqual(extracted, expected);
  assert.deepEqual(INDEXNOW_URLS, expected);
  assert.ok(extracted.length >= 10, 'sitemap should yield at least 10 URLs');
  assert.ok(extracted.includes('https://lingjidan.cn/'));
  assert.ok(extracted.includes('https://lingjidan.cn/play/'));
  assert.ok(extracted.includes('https://lingjidan.cn/cat-age-sign/'));
  assert.ok(extracted.includes('https://lingjidan.cn/cat-purr-sound/'));
  assert.ok(extracted.every((u) => u.startsWith('https://lingjidan.cn/')));

  const payload = buildIndexNowPayload();
  assert.equal(payload.host, 'lingjidan.cn');
  assert.deepEqual(payload.urlList, expected);
});

test('push-indexnow.mjs --dry-run succeeds offline and outputs lingjidan.cn sitemap payload', () => {
  const out = execFileSync(process.execPath, [path.join(repoRoot, 'scripts/push-indexnow.mjs'), '--dry-run'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.dryRun, true);
  assert.equal(parsed.payload.host, 'lingjidan.cn');
  assert.equal(parsed.payload.keyLocation, INDEXNOW_KEY_LOCATION);
  assert.deepEqual(parsed.payload.urlList, INDEXNOW_URLS);
});

test('push-baidu.mjs builds canonical payload and defaults safely to --dry-run when token is unset', () => {
  assert.equal(BAIDU_SITE, 'https://lingjidan.cn');
  const req = buildBaiduPushRequest({ token: '' });
  assert.equal(req.hasToken, false);
  assert.deepEqual(req.urls, INDEXNOW_URLS);
  assert.equal(req.body.trim().split('\n').length, INDEXNOW_URLS.length);

  const env = { ...process.env };
  delete env.BAIDU_PUSH_TOKEN;
  const out = execFileSync(process.execPath, [path.join(repoRoot, 'scripts/push-baidu.mjs')], {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.dryRun, true);
  assert.equal(parsed.reason, 'missing_token');
  assert.equal(parsed.site, 'https://lingjidan.cn');
  assert.deepEqual(parsed.urls, INDEXNOW_URLS);

  const outFlag = execFileSync(process.execPath, [path.join(repoRoot, 'scripts/push-baidu.mjs'), '--dry-run'], {
    cwd: repoRoot,
    env: { ...env, BAIDU_PUSH_TOKEN: 'dummy-token-for-dry-run' },
    encoding: 'utf8',
  });
  const parsedFlag = JSON.parse(outFlag);
  assert.equal(parsedFlag.ok, true);
  assert.equal(parsedFlag.dryRun, true);
  assert.equal(parsedFlag.reason, 'dry_run_flag');
  assert.equal(parsedFlag.endpoint.includes('dummy-token-for-dry-run'), false, 'Token must never be printed');
});
