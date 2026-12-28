#!/usr/bin/env node
/**
 * 百度搜索资源平台主动推送脚本（读取 momoyu-web/static/sitemap.xml）
 * 用法：
 *   BAIDU_PUSH_TOKEN=xxx node scripts/push-baidu.mjs           # 真实推送至 data.zz.baidu.com
 *   node scripts/push-baidu.mjs --dry-run                      # 仅预览推送载荷，不发网络请求
 *   node scripts/push-baidu.mjs                                # 未设置 BAIDU_PUSH_TOKEN 时自动回退 --dry-run
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_SITEMAP_PATH,
  INDEXNOW_HOST,
  extractSitemapUrls,
} from './push-indexnow.mjs';

const __filename = fileURLToPath(import.meta.url);

export const BAIDU_SITE = `https://${INDEXNOW_HOST}`;
export const BAIDU_ENDPOINT_BASE = 'http://data.zz.baidu.com/urls';

export function buildBaiduPushRequest({
  sitemapPath = DEFAULT_SITEMAP_PATH,
  site = BAIDU_SITE,
  token = process.env.BAIDU_PUSH_TOKEN || '',
} = {}) {
  const host = new URL(site).hostname;
  const urls = extractSitemapUrls(sitemapPath, host);
  const cleanToken = String(token || '').trim();
  const endpoint = `${BAIDU_ENDPOINT_BASE}?site=${encodeURIComponent(site)}&token=${encodeURIComponent(cleanToken)}`;
  const endpointRedacted = `${BAIDU_ENDPOINT_BASE}?site=${site}&token=${cleanToken ? '***' : '<unset>'}`;
  return {
    site,
    hasToken: Boolean(cleanToken),
    endpoint,
    endpointRedacted,
    urls,
    body: `${urls.join('\n')}\n`,
  };
}

export async function main(argv = process.argv.slice(2), { fetchImpl = globalThis.fetch } = {}) {
  const explicitDryRun = argv.includes('--dry-run');
  const req = buildBaiduPushRequest();
  const dryRun = explicitDryRun || !req.hasToken;

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          ok: true,
          dryRun: true,
          reason: explicitDryRun ? 'dry_run_flag' : 'missing_token',
          site: req.site,
          endpoint: req.endpointRedacted,
          urlCount: req.urls.length,
          urls: req.urls,
        },
        null,
        2,
      ),
    );
    return;
  }

  const res = await fetchImpl(req.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'User-Agent': 'Momoyu-BaiduPush/1.0',
    },
    body: req.body,
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { raw: text.slice(0, 300) };
  }

  const ok = res.ok && (!parsed || typeof parsed.error === 'undefined');
  console.log(
    JSON.stringify(
      {
        ok,
        status: res.status,
        site: req.site,
        endpoint: req.endpointRedacted,
        urlCount: req.urls.length,
        response: parsed,
      },
      null,
      2,
    ),
  );
  if (!ok) {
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
