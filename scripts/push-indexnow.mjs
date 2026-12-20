#!/usr/bin/env node
/**
 * 必应 / IndexNow 全自动 URL 推送脚本
 * 用法：
 *   node scripts/push-indexnow.mjs              # 推送默认核心爱猫页面列表
 *   node scripts/push-indexnow.mjs --dry-run    # 仅校验本地 key 文件与待推送载荷，不发网络请求
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

export const INDEXNOW_HOST = 'momoyu.dianmm.site';
export const INDEXNOW_KEY = 'a8c4e9f2b7d140639e5c2a1f8b4d6e30';
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;
export const INDEXNOW_URLS = [
  `https://${INDEXNOW_HOST}/`,
  `https://${INDEXNOW_HOST}/cat/`,
  `https://${INDEXNOW_HOST}/square/`,
  `https://${INDEXNOW_HOST}/mac-desktop-cat/`,
  `https://${INDEXNOW_HOST}/office-typing-cat/`,
  `https://${INDEXNOW_HOST}/dual-cat-visit/`,
  `https://${INDEXNOW_HOST}/desktop-pet-guide/`,
  `https://${INDEXNOW_HOST}/breed-cats/`,
  `https://${INDEXNOW_HOST}/invite/`,
  `https://${INDEXNOW_HOST}/privacy/`,
];

const ENDPOINTS = [
  'https://api.indexnow.org/indexnow',
  'https://www.bing.com/indexnow',
];

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const keyFile = path.join(repoRoot, 'momoyu-web', 'static', `${INDEXNOW_KEY}.txt`);
  if (!fs.existsSync(keyFile)) {
    throw new Error(`缺少静态 IndexNow key 文件: ${keyFile}`);
  }
  const keyContent = fs.readFileSync(keyFile, 'utf8').trim();
  if (keyContent !== INDEXNOW_KEY) {
    throw new Error(`key 文件内容不匹配: 期望 ${INDEXNOW_KEY}，实际 ${keyContent}`);
  }

  const payload = {
    host: INDEXNOW_HOST,
    key: INDEXNOW_KEY,
    keyLocation: INDEXNOW_KEY_LOCATION,
    urlList: INDEXNOW_URLS,
  };

  if (dryRun) {
    console.log(JSON.stringify({ ok: true, dryRun: true, payload }, null, 2));
    return;
  }

  // 先验证线上 keyLocation 已可读回 200
  const verifyRes = await fetch(INDEXNOW_KEY_LOCATION, {
    headers: { 'User-Agent': 'Momoyu-IndexNow/1.0' },
  });
  const verifyText = (await verifyRes.text()).trim();
  if (!verifyRes.ok || verifyText !== INDEXNOW_KEY) {
    throw new Error(
      `线上 keyLocation 校验失败: HTTP ${verifyRes.status}, body="${verifyText.slice(0, 60)}" (${INDEXNOW_KEY_LOCATION})`,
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

  console.log(JSON.stringify({ ok: anySuccess, keyLocation: INDEXNOW_KEY_LOCATION, urls: INDEXNOW_URLS, results }, null, 2));
  if (!anySuccess) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
