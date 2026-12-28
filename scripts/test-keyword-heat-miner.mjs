#!/usr/bin/env node
/**
 * Deterministic unit tests for scripts/keyword-heat-miner.mjs
 * Uses mocked HTTP responses so CI/offline runs always pass 100%.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  AUTOCOMPLETE_ENGINES,
  CANONICAL_ORIGIN,
  SEED_CLUSTERS,
  isNoisyOrIrrelevant,
  mineAllClusters,
  normalizeQuery,
  renderMarkdownReport,
  scoreClusterSuggestions,
} from './keyword-heat-miner.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function makeMockResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async text() {
      return typeof body === 'string' ? body : JSON.stringify(body);
    },
  };
}

test('covers all 5 required top-of-funnel seed clusters and 4 public engines', () => {
  assert.equal(SEED_CLUSTERS.length, 5);
  assert.deepEqual(
    AUTOCOMPLETE_ENGINES.map((e) => e.id),
    ['baidu', 'bing', 'google', 'bilibili'],
  );
  const allSeeds = SEED_CLUSTERS.flatMap((c) => c.seeds);
  for (const required of [
    '鼠标指针',
    '猫咪鼠标光标',
    'cute cat cursor',
    'Bongo Cat Mac',
    'BongoCat 平替',
    '异地恋情侣电脑小游戏',
    '双人桌面宠物',
    'MacBook 必装免费软件',
    'Chrome 摸鱼插件',
    '猫咪呼噜声白噪音',
    'Claude Code 插件',
    'Cursor 插件',
    'MCP Server 推荐',
  ]) {
    assert.ok(allSeeds.includes(required), `Missing required seed: ${required}`);
  }
});

test('normalizeQuery strips HTML tags and isNoisyOrIrrelevant filters dirty/off-topic noise', () => {
  assert.equal(normalizeQuery('<b>猫咪</b>  鼠标光标\n'), '猫咪 鼠标光标');
  assert.equal(isNoisyOrIrrelevant('Bongo Cat 破解版激活码', 'bongo-cat'), true);
  assert.equal(isNoisyOrIrrelevant('桌面宠物病毒卸载不掉', 'couple-pet'), true);
  assert.equal(isNoisyOrIrrelevant('办公工具推荐', 'mac-desktop-cozy'), true);
  assert.equal(isNoisyOrIrrelevant('情绪应用商店', 'mac-desktop-cozy'), true);
  assert.equal(isNoisyOrIrrelevant('天气预报明天', 'cat-cursor'), true);
  assert.equal(isNoisyOrIrrelevant('猫咪鼠标指针可爱免费', 'cat-cursor'), false);
  assert.equal(isNoisyOrIrrelevant('Claude Code 插件推荐', 'ai-coding-pet'), false);
});

test('scores cross-engine recurrence and higher autocomplete rank above single-engine low-rank queries', () => {
  const cluster = SEED_CLUSTERS[0];
  const { keywords, filteredNoiseCount } = scoreClusterSuggestions(cluster, [
    {
      ok: true,
      engine: 'baidu',
      seed: '鼠标指针',
      suggestions: ['猫咪鼠标指针免费', '可爱鼠标指针皮肤', '鼠标指针破解版'],
    },
    {
      ok: true,
      engine: 'bing',
      seed: '鼠标指针',
      suggestions: ['猫咪鼠标指针免费', 'Mac 鼠标指针美化'],
    },
    {
      ok: true,
      engine: 'bilibili',
      seed: '可爱鼠标皮肤',
      suggestions: ['猫咪鼠标指针免费', '可爱鼠标皮肤合集'],
    },
  ]);

  assert.equal(filteredNoiseCount, 1);
  assert.equal(keywords[0].query, '猫咪鼠标指针免费');
  assert.equal(keywords[0].engineCount, 3);
  assert.equal(keywords[0].bestRank, 1);
  assert.ok(keywords[0].heatScore > keywords[1].heatScore);
});

test('mineAllClusters handles partial engine failures gracefully and renders clean Markdown report', async () => {
  const mockFetch = async (url) => {
    if (url.includes('baidu.com/sugrec')) {
      const wd = new URL(url).searchParams.get('wd') || '';
      return makeMockResponse({
        g: [
          { q: `${wd} 免费` },
          { q: `${wd} 推荐` },
          { q: `${wd} 破解版` },
        ],
      });
    }
    if (url.includes('bing.com')) {
      const q = new URL(url).searchParams.get('q') || new URL(url).searchParams.get('query') || '';
      return makeMockResponse({
        AS: {
          Results: [
            {
              Suggests: [{ Txt: `${q} 免费` }, { Txt: `${q} 官网` }],
            },
          ],
        },
      });
    }
    if (url.includes('suggestqueries.google.com')) {
      // Simulate Google blocked/timeout in CN network
      throw Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
    }
    if (url.includes('s.search.bilibili.com')) {
      const term = new URL(url).searchParams.get('term') || '';
      return makeMockResponse({
        result: {
          tag: [{ value: `<b>${term}</b> 免费` }, { value: `${term} 教程` }],
        },
      });
    }
    return makeMockResponse({}, 404);
  };

  const report = await mineAllClusters({ fetchImpl: mockFetch, timeoutMs: 1000 });
  assert.equal(report.canonicalOrigin, CANONICAL_ORIGIN);
  assert.equal(report.clusters.length, 5);
  assert.equal(report.engineHealth.google.succeeded, 0);
  assert.ok(report.engineHealth.google.failed > 0);
  assert.ok(report.engineHealth.baidu.succeeded > 0);
  assert.ok(report.engineHealth.bing.succeeded > 0);
  assert.ok(report.engineHealth.bilibili.succeeded > 0);

  for (const c of report.clusters) {
    assert.ok(c.canonicalUrl.startsWith('https://lingjidan.cn/'));
    assert.ok(c.topKeywords.length > 0, `Cluster ${c.id} should have scored keywords`);
    assert.equal(c.topKeywords[0].engineCount, 3, 'Top keyword should merge baidu+bing+bilibili');
    assert.doesNotMatch(c.recommendedTitle, /办公工具|情绪应用商店/);
    assert.doesNotMatch(c.recommendedH1, /办公工具|情绪应用商店/);
  }

  const md = renderMarkdownReport(report);
  assert.match(md, /https:\/\/lingjidan\.cn/);
  assert.match(md, /推荐 `<title>`/);
  assert.match(md, /推荐 `<h1>`/);
  assert.doesNotMatch(md, /办公工具|情绪应用商店/);
});

test('generated docs/geo/hot-keywords-2026-12.json and report exist and follow schema', () => {
  const jsonPath = path.join(repoRoot, 'docs/geo/hot-keywords-2026-12.json');
  const mdPath = path.join(repoRoot, 'docs/geo/hot-keywords-report.md');
  assert.equal(fs.existsSync(jsonPath), true, 'hot-keywords-2026-12.json must exist');
  assert.equal(fs.existsSync(mdPath), true, 'hot-keywords-report.md must exist');

  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  assert.equal(data.canonicalOrigin, 'https://lingjidan.cn');
  assert.equal(data.clusters.length, 5);
  const md = fs.readFileSync(mdPath, 'utf8');
  assert.doesNotMatch(md, /办公工具|情绪应用商店/);
});
