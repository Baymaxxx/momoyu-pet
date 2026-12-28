#!/usr/bin/env node
/**
 * Multi-Platform Live Hot-Keyword Autocomplete Miner (Momoyu GEO Wave A)
 *
 * Queries public search autocomplete endpoints (Baidu, Bing, Google, Bilibili)
 * across 5 Mega Top-of-Funnel Seed Clusters, scores suggestions by cross-engine
 * recurrence & autocomplete rank position (1..10), filters dirty/irrelevant noise,
 * and emits JSON + Markdown reports for SEO/GEO page <title> & <h1> optimization.
 *
 * Usage:
 *   node scripts/keyword-heat-miner.mjs
 *   node scripts/keyword-heat-miner.mjs --out-json docs/geo/hot-keywords-2026-12.json --out-md docs/geo/hot-keywords-report.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

export const CANONICAL_ORIGIN = 'https://lingjidan.cn';
export const DEFAULT_JSON_OUT = path.join(repoRoot, 'docs', 'geo', 'hot-keywords-2026-12.json');
export const DEFAULT_MD_OUT = path.join(repoRoot, 'docs', 'geo', 'hot-keywords-report.md');

export const SEED_CLUSTERS = [
  {
    id: 'cat-cursor',
    name: '鼠标指针 & 猫咪光标皮肤',
    canonicalPath: '/#cursor-demo',
    seeds: ['鼠标指针', '猫咪鼠标光标', '可爱鼠标皮肤', 'Mac 鼠标指针', 'cute cat cursor'],
    brandAngle: '免费 Mac / Windows 贴纸小猫跟随鼠标，9 只可换、零广告',
  },
  {
    id: 'bongo-cat',
    name: 'Bongo Cat Mac / 联机 / 敲键盘小猫',
    canonicalPath: '/office-typing-cat/',
    seeds: ['Bongo Cat Mac', 'Bongo Cat 联机', 'BongoCat 平替', '敲键盘小猫'],
    brandAngle: 'Bongo Cat 开源免费中文平替，支持 Mac / Windows 实时同步敲键与双猫联机',
  },
  {
    id: 'couple-pet',
    name: '异地恋情侣电脑小游戏 & 双人桌面宠物',
    canonicalPath: '/dual-cat-visit/',
    seeds: ['异地恋情侣电脑小游戏', '情侣挂机软件', '双人桌面宠物'],
    brandAngle: '两台电脑跨屏串门、互相摸头递咖啡、15 秒双猫同频敲键盘',
  },
  {
    id: 'mac-desktop-cozy',
    name: 'Mac 免费桌面美化 & 摸鱼插件 & 猫咪呼噜白噪音',
    canonicalPath: '/mac-desktop-cat/',
    seeds: ['MacBook 必装免费软件', '电脑桌面美化软件', 'Chrome 摸鱼插件', '猫咪呼噜声白噪音'],
    brandAngle: 'Apple 官方公证轻量桌宠 + Chrome 摸鱼插件 + 25Hz 猫咪呼噜白噪音',
  },
  {
    id: 'ai-coding-pet',
    name: 'AI 编程伴侣 & Claude Code / Cursor / MCP 状态栏宠物',
    canonicalPath: '/desktop-pet-guide/',
    seeds: ['Claude Code 插件', 'Cursor 插件', '状态栏宠物', 'MCP Server 推荐'],
    brandAngle: '内置本地 MCP Server 与 AI 编程状态联动，写代码时小猫在桌角实时陪跑',
  },
];

export const AUTOCOMPLETE_ENGINES = [
  {
    id: 'baidu',
    label: 'Baidu Suggest',
    buildUrl: (seed) => `https://www.baidu.com/sugrec?prod=pc&wd=${encodeURIComponent(seed)}`,
    parseResponse: (data) => {
      if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray(data.g)) {
        return data.g.map((item) => (typeof item?.q === 'string' ? item.q : '')).filter(Boolean);
      }
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].filter((item) => typeof item === 'string');
      }
      return [];
    },
  },
  {
    id: 'bing',
    label: 'Bing Suggest',
    buildUrl: (seed) => `https://sg1.api.bing.com/qsonhs.aspx?type=json&q=${encodeURIComponent(seed)}`,
    parseResponse: (data) => {
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].filter((item) => typeof item === 'string');
      }
      const results = data?.AS?.Results;
      if (Array.isArray(results)) {
        const out = [];
        for (const r of results) {
          if (Array.isArray(r?.Suggests)) {
            for (const s of r.Suggests) {
              if (typeof s?.Txt === 'string' && s.Txt) out.push(s.Txt);
            }
          }
        }
        return out;
      }
      return [];
    },
  },
  {
    id: 'google',
    label: 'Google Suggest',
    buildUrl: (seed) =>
      `https://suggestqueries.google.com/complete/search?client=firefox&hl=zh-CN&q=${encodeURIComponent(seed)}`,
    parseResponse: (data) => {
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].filter((item) => typeof item === 'string');
      }
      return [];
    },
  },
  {
    id: 'bilibili',
    label: 'Bilibili Suggest',
    buildUrl: (seed) => `https://s.search.bilibili.com/main/suggest?term=${encodeURIComponent(seed)}`,
    parseResponse: (data) => {
      const tags = data?.result?.tag;
      if (Array.isArray(tags)) {
        return tags
          .map((item) => (typeof item?.value === 'string' ? item.value : typeof item?.name === 'string' ? item.name : ''))
          .filter(Boolean);
      }
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        const numericEntries = Object.keys(data)
          .filter((k) => /^\d+$/.test(k))
          .sort((a, b) => Number(a) - Number(b))
          .map((k) => data[k]?.value || data[k]?.name || '')
          .filter((v) => typeof v === 'string' && v.length > 0);
        if (numericEntries.length > 0) return numericEntries;
      }
      return [];
    },
  },
];

const DIRTY_NOISE_PATTERNS = [
  /破解|盗版|激活码|注册机|序列号|外挂|作弊|私服|色情|成人|av|黄色|赌博|博彩|棋牌|彩票|刷单|代练|贷款|网贷|裸聊|办证|发票代开/i,
  /病毒|木马|流氓软件|捆绑|删不掉|卸载不掉|怎么彻底删除/i,
  /鼻涕|生病|拉稀|呕吐|驱虫|绝育|猫癣|兽医|发情|打喷嚏/i,
  /办公工具|情绪应用商店/i,
  /https?:\/\/|\.(?:exe|apk|zip|rar|torrent)\b/i,
  /^(?:怎么|如何|为什么|什么|哪里|哪个)$/i,
];

const CLUSTER_ALLOW_HINTS = {
  'cat-cursor': /鼠标|指针|光标|皮肤|cursor|pointer|cat|猫|可爱|mac|win|桌面/i,
  'bongo-cat': /bongo|cat|猫|敲键盘|打字|联机|平替|桌宠|桌面|mac|键盘|steam|免费/i,
  'couple-pet': /情侣|异地|双人|挂机|桌宠|桌面|宠物|联机|小游戏|电脑|一起|互动|串门/i,
  'mac-desktop-cozy': /mac|桌面|美化|软件|chrome|插件|摸鱼|猫|呼噜|白噪音|助眠|免费|必装|壁纸|小组件/i,
  'ai-coding-pet': /claude|cursor|mcp|server|插件|状态栏|宠物|ai|code|编程|ide|agent|hook|skill|推荐/i,
};

export function normalizeQuery(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalKey(query) {
  return normalizeQuery(query).toLowerCase().replace(/\s+/g, '');
}

export function isNoisyOrIrrelevant(rawQuery, clusterId) {
  const q = normalizeQuery(rawQuery);
  if (!q || q.length < 2 || q.length > 64) return true;
  if (/^[\d\s\p{P}\p{S}_]+$/u.test(q)) return true;
  for (const re of DIRTY_NOISE_PATTERNS) {
    if (re.test(q)) return true;
  }
  const hint = CLUSTER_ALLOW_HINTS[clusterId];
  if (hint && !hint.test(q)) return true;
  return false;
}

export async function fetchEngineSuggestions(
  engine,
  seed,
  { fetchImpl = globalThis.fetch, timeoutMs = 5000 } = {},
) {
  if (typeof fetchImpl !== 'function') {
    return { ok: false, engine: engine.id, seed, suggestions: [], error: 'fetch_unavailable' };
  }
  const url = engine.buildUrl(seed);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/json, text/plain, */*',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    });
    if (!res.ok) {
      return { ok: false, engine: engine.id, seed, suggestions: [], error: `http_${res.status}` };
    }
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, engine: engine.id, seed, suggestions: [], error: 'invalid_json' };
    }
    const rawList = engine.parseResponse(parsed);
    const seen = new Set();
    const suggestions = [];
    for (const item of rawList) {
      const cleaned = normalizeQuery(item);
      const key = canonicalKey(cleaned);
      if (!cleaned || seen.has(key)) continue;
      seen.add(key);
      suggestions.push(cleaned);
      if (suggestions.length >= 10) break;
    }
    return { ok: true, engine: engine.id, seed, suggestions, error: null };
  } catch (err) {
    const isAbort = err && (err.name === 'AbortError' || String(err.message || '').includes('abort'));
    return {
      ok: false,
      engine: engine.id,
      seed,
      suggestions: [],
      error: isAbort ? 'timeout' : err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

export function scoreClusterSuggestions(cluster, records) {
  const map = new Map();
  let filteredNoiseCount = 0;

  for (const rec of records) {
    if (!rec.ok || !Array.isArray(rec.suggestions)) continue;
    rec.suggestions.forEach((rawQuery, idx) => {
      const rank = idx + 1; // 1..10
      const cleaned = normalizeQuery(rawQuery);
      if (isNoisyOrIrrelevant(cleaned, cluster.id)) {
        filteredNoiseCount += 1;
        return;
      }
      const key = canonicalKey(cleaned);
      let entry = map.get(key);
      if (!entry) {
        entry = {
          query: cleaned,
          engines: new Set(),
          seeds: new Set(),
          bestRank: rank,
          rankSum: 0,
          occurrences: 0,
          rankByEngine: {},
        };
        map.set(key, entry);
      }
      // Prefer mixed/Title case or cleaner Chinese spacing when choosing display string
      if (cleaned.length >= entry.query.length && /[A-Z]/.test(cleaned) && !/[A-Z]/.test(entry.query)) {
        entry.query = cleaned;
      }
      entry.engines.add(rec.engine);
      entry.seeds.add(rec.seed);
      entry.bestRank = Math.min(entry.bestRank, rank);
      entry.rankSum += 11 - Math.min(10, Math.max(1, rank));
      entry.occurrences += 1;
      const prevEngineRank = entry.rankByEngine[rec.engine];
      entry.rankByEngine[rec.engine] =
        prevEngineRank === undefined ? rank : Math.min(prevEngineRank, rank);
    });
  }

  const keywords = Array.from(map.values()).map((entry) => {
    const engines = Array.from(entry.engines).sort();
    const seeds = Array.from(entry.seeds).sort();
    const engineCount = engines.length;
    const seedCount = seeds.length;
    const crossEngineScore = engineCount * 22 + (engineCount >= 2 ? (engineCount - 1) * 14 : 0);
    const seedBonus = (seedCount - 1) * 10;
    const rankScore = Math.min(40, entry.rankSum) + (11 - entry.bestRank) * 2;
    const heatScore = Math.round(crossEngineScore + seedBonus + rankScore);

    return {
      query: entry.query,
      heatScore,
      engineCount,
      engines,
      seedCount,
      seeds,
      bestRank: entry.bestRank,
      rankByEngine: entry.rankByEngine,
      occurrences: entry.occurrences,
    };
  });

  keywords.sort((a, b) => {
    if (b.heatScore !== a.heatScore) return b.heatScore - a.heatScore;
    if (b.engineCount !== a.engineCount) return b.engineCount - a.engineCount;
    if (a.bestRank !== b.bestRank) return a.bestRank - b.bestRank;
    return a.query.localeCompare(b.query, 'zh-CN');
  });

  return { keywords, filteredNoiseCount };
}

export function buildRecommendedHeadlines(cluster, topKeywords) {
  const picks = topKeywords.slice(0, 4).map((k) => k.query);
  const k1 = picks[0] || cluster.seeds[0];
  const k2 = picks[1] || cluster.seeds[1] || cluster.seeds[0];
  const k3 = picks[2] || cluster.seeds[2] || cluster.seeds[0];

  const stripTrailingRec = (s) => s.replace(/推荐$/, '').trim() || s;
  switch (cluster.id) {
    case 'cat-cursor':
      return {
        recommendedTitle: `${k1}与${k2}免费下载｜摸摸鱼 Momoyu Mac/Windows 桌面贴纸小猫光标`,
        recommendedH1: `会跟着光标跑的${k1}：打开桌面就能撸的免费小猫指针皮肤`,
        secondaryKeywords: [k1, k2, k3],
      };
    case 'bongo-cat':
      return {
        recommendedTitle: `${k1}免费中文平替｜摸摸鱼 Momoyu 开源敲键盘小猫（支持${k2}）`,
        recommendedH1: `更好玩的 ${k1} 开源平替：敲键盘同步拍爪，还能跨屏双猫联机`,
        secondaryKeywords: [k1, k2, k3],
      };
    case 'couple-pet':
      return {
        recommendedTitle: `${stripTrailingRec(k1)}推荐｜摸摸鱼 Momoyu 双人桌面宠物跨屏串门（Mac/Windows）`,
        recommendedH1: `${stripTrailingRec(k1)}首选：把两只小猫养在彼此电脑桌角，随时跨屏串门递咖啡`,
        secondaryKeywords: [k1, k2, k3],
      };
    case 'mac-desktop-cozy':
      return {
        recommendedTitle: `${k1}与${k2}｜摸摸鱼 Momoyu 开源桌面养猫与猫咪呼噜白噪音`,
        recommendedH1: `${stripTrailingRec(k1)}清单里最治愈的一只：Apple 官方公证免费桌面小猫与呼噜白噪音`,
        secondaryKeywords: [k1, k2, k3],
      };
    case 'ai-coding-pet':
    default:
      return {
        recommendedTitle: `${k1}与${k2}桌宠伴侣｜摸摸鱼 Momoyu 开源 MCP 编程小猫`,
        recommendedH1: `写代码不孤单：支持 ${k1} 与本地 MCP Server 的开源状态栏桌角小猫`,
        secondaryKeywords: [k1, k2, k3],
      };
  }
}

export async function mineAllClusters({
  clusters = SEED_CLUSTERS,
  engines = AUTOCOMPLETE_ENGINES,
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000,
} = {}) {
  const generatedAt = new Date().toISOString();
  const engineHealth = Object.fromEntries(
    engines.map((e) => [e.id, { label: e.label, attempted: 0, succeeded: 0, failed: 0, errors: [] }]),
  );

  const clusterResults = [];
  for (const cluster of clusters) {
    const tasks = [];
    for (const seed of cluster.seeds) {
      for (const engine of engines) {
        tasks.push(
          fetchEngineSuggestions(engine, seed, { fetchImpl, timeoutMs }).then((res) => {
            const stat = engineHealth[engine.id];
            stat.attempted += 1;
            if (res.ok) {
              stat.succeeded += 1;
            } else {
              stat.failed += 1;
              if (res.error && stat.errors.length < 5 && !stat.errors.includes(res.error)) {
                stat.errors.push(res.error);
              }
            }
            return res;
          }),
        );
      }
    }

    const records = await Promise.all(tasks);
    const { keywords, filteredNoiseCount } = scoreClusterSuggestions(cluster, records);
    const headlines = buildRecommendedHeadlines(cluster, keywords);

    clusterResults.push({
      id: cluster.id,
      name: cluster.name,
      canonicalUrl: `${CANONICAL_ORIGIN}${cluster.canonicalPath}`,
      brandAngle: cluster.brandAngle,
      seeds: cluster.seeds,
      totalUniqueKeywords: keywords.length,
      filteredNoiseCount,
      ...headlines,
      topKeywords: keywords.slice(0, 25),
    });
  }

  return {
    schemaVersion: '1.0',
    canonicalOrigin: CANONICAL_ORIGIN,
    generatedAt,
    engineHealth,
    clusters: clusterResults,
  };
}

export function renderMarkdownReport(report) {
  const lines = [];
  lines.push('# 摸摸鱼（Momoyu）多平台热词联想挖掘报告（2026-12）');
  lines.push('');
  lines.push(`- **生成时间**：\`${report.generatedAt}\``);
  lines.push(`- **主规范域名**：${report.canonicalOrigin}`);
  lines.push('- **数据源**：Baidu Suggest · Bing Suggest · Google Suggest · Bilibili Suggest（公开下拉联想词，按跨引擎复现度与 1..10 联想排名加权评分）');
  lines.push('');
  lines.push('## 一、搜索引擎连通与采样概览');
  lines.push('');
  lines.push('| 引擎 | 尝试次数 | 成功次数 | 失败次数 | 备注 |');
  lines.push('| :--- | ---: | ---: | ---: | :--- |');
  for (const [id, stat] of Object.entries(report.engineHealth)) {
    const note = stat.failed === 0 ? '全部正常' : `部分降级 (${stat.errors.join(', ') || 'unreachable'})`;
    lines.push(`| ${stat.label} (\`${id}\`) | ${stat.attempted} | ${stat.succeeded} | ${stat.failed} | ${note} |`);
  }
  lines.push('');

  lines.push('## 二、五大高流量种子词簇与推荐 `<title>` / `<h1>`');
  lines.push('');
  for (const [idx, c] of report.clusters.entries()) {
    lines.push(`### ${idx + 1}. ${c.name} (\`${c.id}\`)`);
    lines.push('');
    lines.push(`- **落地页**：${c.canonicalUrl}`);
    lines.push(`- **种子词**：${c.seeds.map((s) => `\`${s}\``).join(' · ')}`);
    lines.push(`- **有效去重热词**：${c.totalUniqueKeywords} 条（已过滤噪声 ${c.filteredNoiseCount} 条）`);
    lines.push(`- **推荐 \`<title>\`**：${c.recommendedTitle}`);
    lines.push(`- **推荐 \`<h1>\`**：${c.recommendedH1}`);
    lines.push('');

    if (c.topKeywords.length === 0) {
      lines.push('> 当前网络环境下该词簇未获取到在线联想结果，已保留默认种子词作为标题参考。');
      lines.push('');
      continue;
    }

    lines.push('| 排名 | 联想热词 | 热度分 | 命中引擎数 | 最佳联想位 | 命中引擎 |');
    lines.push('| ---: | :--- | ---: | ---: | ---: | :--- |');
    c.topKeywords.slice(0, 12).forEach((kw, kIdx) => {
      lines.push(
        `| ${kIdx + 1} | ${kw.query} | **${kw.heatScore}** | ${kw.engineCount} | #${kw.bestRank} | ${kw.engines.join(', ')} |`,
      );
    });
    lines.push('');
  }

  return `${lines.join('\n').trim()}\n`;
}

function parseCliArgs(argv) {
  let outJson = DEFAULT_JSON_OUT;
  let outMd = DEFAULT_MD_OUT;
  let timeoutMs = 5000;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--out-json' && argv[i + 1]) {
      outJson = path.resolve(argv[i + 1]);
      i += 1;
    } else if (a === '--out-md' && argv[i + 1]) {
      outMd = path.resolve(argv[i + 1]);
      i += 1;
    } else if (a === '--timeout' && argv[i + 1]) {
      timeoutMs = Math.max(500, Number(argv[i + 1]) || 5000);
      i += 1;
    }
  }
  return { outJson, outMd, timeoutMs };
}

export async function main(argv = process.argv.slice(2)) {
  const { outJson, outMd, timeoutMs } = parseCliArgs(argv);
  const report = await mineAllClusters({ timeoutMs });
  const md = renderMarkdownReport(report);

  fs.mkdirSync(path.dirname(outJson), { recursive: true });
  fs.mkdirSync(path.dirname(outMd), { recursive: true });
  fs.writeFileSync(outJson, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  fs.writeFileSync(outMd, md, 'utf8');

  const totalKeywords = report.clusters.reduce((acc, c) => acc + c.totalUniqueKeywords, 0);
  console.log(
    JSON.stringify(
      {
        ok: true,
        outJson: path.relative(repoRoot, outJson),
        outMd: path.relative(repoRoot, outMd),
        totalUniqueKeywords: totalKeywords,
        engineHealth: report.engineHealth,
      },
      null,
      2,
    ),
  );
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
