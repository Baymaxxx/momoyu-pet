// Used both by Vite and by the local release staging step. Never upload here.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const sources = Object.freeze({
  'momoyu-cn': 'https://momoyu.dianmm.site/downloads/',
  shanghai: 'https://www.dianmm.site/momoyu/downloads/',
  edgeone: 'https://lingjidan.cn/downloads/',
  dl: 'https://dl.dianmm.site/momoyu/downloads/',
});

export function downloadBase(name = process.env.MOMOYU_DOWNLOAD_SOURCE || 'momoyu-cn') {
  if (!Object.hasOwn(sources, name)) throw new Error('MOMOYU_DOWNLOAD_SOURCE 仅支持 momoyu-cn / shanghai / edgeone / dl');
  return sources[name];
}

// Only redirect files actually staged under downloads/ and align legacy top-level
// display html_url to lingjidan.cn. Preserve checksums, signatures, versioned
// releases/ paths, Tauri updater fields, and third-party store URLs.
export function rewriteLatest(latest, base = downloadBase()) {
  if (!Array.isArray(latest.assets)) throw new Error('缺少 assets');
  if (
    latest.html_url === 'https://www.dianmm.site/momoyu/' ||
    latest.html_url === 'https://www.dianmm.site/momoyu'
  ) {
    latest.html_url = 'https://lingjidan.cn/';
  }
  let count = 0;
  for (const asset of latest.assets) {
    const old = asset.browser_download_url;
    const from = Object.values(sources).find(prefix => old?.startsWith(prefix));
    if (!from) continue;
    const file = old.slice(from.length);
    if (!/^Momoyu_[0-9][\w.-]*\.(dmg|exe|zip|msi)$/i.test(file)) throw new Error('非法下载文件名');
    asset.browser_download_url = base + file;
    asset.mirror_urls = [...new Set([sources.shanghai + file, old, ...(asset.mirror_urls || [])])]
      .filter(url => url !== asset.browser_download_url);
    count++;
  }
  if (!count) throw new Error('没有可切换的 downloads/ 资产，请先核对发布目录映射');
  return latest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , input, output] = process.argv;
  if (!input || !output) throw new Error('用法 node scripts/download-sources.mjs 输入.json 新文件.json');
  const result = rewriteLatest(JSON.parse(fs.readFileSync(input, 'utf8')));
  fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n', {flag:'wx'});
}
