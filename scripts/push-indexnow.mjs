#!/usr/bin/env node
/**
 * 必应 / IndexNow 全自动 URL 推送脚本
 * 用法：
 *   node scripts/push-indexnow.mjs              # 从 momoyu-web/static/sitemap.xml 动态提取并推送全部规范 URL
 *   node scripts/push-indexnow.mjs --dry-run    # 仅校验本地 key 文件与待推送载荷，不发网络请求
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

export const INDEXNOW_HOST = 'lingjidan.cn';
export const INDEXNOW_KEY = 'a8c4e9f2b7d140639e5c2a1f8b4d6e30';
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;
export const DEFAULT_SITEMAP_PATH = path.join(repoRoot, 'momoyu-web', 'static', 'sitemap.xml');
export const DEFAULT_KEY_FILE_PATH = path.join(repoRoot, 'momoyu-web', 'static', `${INDEXNOW_KEY}.txt`);

export const ENDPOINTS = [
  'https://api.indexnow.org/indexnow',
  'https://www.bing.com/indexnow',
];

/**
 * 动态解析 sitemap.xml 中的 <loc> 节点，仅保留匹配目标 host 的 https 规范 URL（去重保序）。
 */
export function extractSitemapUrls(
  sitemapPath = DEFAULT_SITEMAP_PATH,
  host = INDEXNOW_HOST,
) {
  if (!fs.existsSync(sitemapPath)) {
    throw new Error(`缺少 sitemap.xml 文件: ${sitemapPath}`);
  }
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  const expectedPrefix = `https://${host}/`;
  const urls = [];
  const seen = new Set();
  const locRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let match;
  while ((match = locRe.exec(xml)) !== null) {
    const rawUrl = match[1].trim();
    if (!rawUrl.startsWith(expectedPrefix)) continue;
    if (seen.has(rawUrl)) continue;
    seen.add(rawUrl);
    urls.push(rawUrl);
  }
  if (urls.length === 0) {
    throw new Error(`sitemap.xml 中未解析到 ${expectedPrefix} 域名的 <loc> 条目: ${sitemapPath}`);
  }
  return urls;
}

export const INDEXNOW_URLS = extractSitemapUrls(DEFAULT_SITEMAP_PATH, INDEXNOW_HOST);

export function buildIndexNowPayload({
  sitemapPath = DEFAULT_SITEMAP_PATH,
  keyFilePath = DEFAULT_KEY_FILE_PATH,
  host = INDEXNOW_HOST,
  key = INDEXNOW_KEY,
} = {}) {
  if (!fs.existsSync(keyFilePath)) {
    throw new Error(`缺少静态 IndexNow key 文件: ${keyFilePath}`);
  }
  const keyContent = fs.readFileSync(keyFilePath, 'utf8').trim();
  if (keyContent !== key) {
    throw new Error(`key 文件内容不匹配: 期望 ${key}，实际 ${keyContent}`);
  }
  const urlList = extractSitemapUrls(sitemapPath, host);
  return {
    host,
    key,
    keyLocation: `https://${host}/${key}.txt`,
    urlList,
  };
}

export async function main(argv = process.argv.slice(2)) {
  const dryRun = argv.includes('--dry-run');
  const payload = buildIndexNowPayload();

  if (dryRun) {
    console.log(JSON.stringify({ ok: true, dryRun: true, urlCount: payload.urlList.length, payload }, null, 2));
    return;
  }

  // 先验证线上 keyLocation 已可读回 200
  const verifyRes = await fetch(payload.keyLocation, {
    headers: { 'User-Agent': 'Momoyu-IndexNow/1.0' },
  });
  const verifyText = (await verifyRes.text()).trim();
  if (!verifyRes.ok || verifyText !== payload.key) {
    throw new Error(
      `线上 keyLocation 校验失败: HTTP ${verifyRes.status}, body="${verifyText.slice(0, 60)}" (${payload.keyLocation})`,
    );
  }

  const results = [];
  let anySuccess = false;
  for (const endpoint of ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'User-Agent': 'Momoyu-IndexNow/1.0',
        },
        body: JSON.stringify(payload),
      });
      const body = (await res.text()).slice(0, 200);
      const ok = res.status === 200 || res.status === 202;
      if (ok) anySuccess = true;
      results.push({ endpoint, status: res.status, ok, body });
    } catch (err) {
      results.push({
        endpoint,
        status: 0,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  console.log(
    JSON.stringify(
      { ok: anySuccess, keyLocation: payload.keyLocation, urls: payload.urlList, results },
      null,
      2,
    ),
  );
  if (!anySuccess) {
    process.exitCode = 1;
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
