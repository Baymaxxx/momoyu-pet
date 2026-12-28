#!/usr/bin/env node
/**
 * 摸摸鱼官网 SEO/GEO 落地页集群 & Wave 2 热门词能力页静态验收脚本（纯 Node，不启动 Chromium）
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'dist-landing');
const repoRoot = path.resolve(import.meta.dirname, '..');

const PURE_CAT_PAGES = [
  { slug: 'mac-desktop-cat', src: 'seo_mac', label: 'Mac 免费桌面养猫' },
  { slug: 'office-typing-cat', src: 'seo_office', label: '办公室打字小猫' },
  { slug: 'dual-cat-visit', src: 'seo_dual', label: '双人桌面宠物串门' },
  { slug: 'breed-cats', src: 'seo_breed', label: '桌面三猫图鉴' },
];

const POWER_PAGES = [
  {
    slug: 'cat-cursor',
    src: 'seo_cursor',
    requiredSchema: ['SoftwareApplication', 'HowTo', 'FAQPage'],
    requiredTokens: ['data-playable="cursor-studio"', '9MWJ1R4VJP6S', '23.8 MB', '10.0 MB', '2.4%'],
  },
  {
    slug: 'vs-bongocat',
    src: 'seo_vs_bongocat',
    requiredSchema: ['SoftwareApplication', 'ItemList', 'FAQPage'],
    requiredTokens: [
      'data-playable="typing-cat"',
      'Steam Bongo Cat',
      'ayangweb/BongoCat',
      'CatTuber',
      'BitBuddy',
      'KuroCat',
      '2.4%',
      '8.55%',
    ],
  },
  {
    slug: 'security',
    src: 'seo_security',
    requiredSchema: ['TechArticle', 'FAQPage'],
    requiredTokens: [
      'data-playable="password-guard"',
      'secPasswordInput',
      'ES_PASSWORD',
      'IsSecureEventInputEnabled',
      'AXSecureTextField',
      'AT-SPI2',
      'Ed25519',
      '4M83399R23',
      'src-tauri/src/privacy.rs',
      'src-tauri/src/input_hook.rs',
    ],
  },
  {
    slug: 'ai-coding-cat',
    src: 'seo_ai_coding',
    requiredSchema: ['SoftwareApplication', 'HowTo', 'FAQPage'],
    requiredTokens: [
      'data-playable="ai-coding"',
      'Claude Code',
      'Cursor',
      'npx',
      '--mcp',
      '豆包',
      'WorkBuddy',
      'data-ai-adopt-copy',
    ],
  },
  {
    slug: 'en',
    src: 'seo_en',
    requiredSchema: ['SoftwareApplication', 'FAQPage'],
    requiredTokens: [
      'lang="en"',
      'hreflang="zh-CN"',
      'hreflang="en"',
      'data-playable="typing-cat"',
      'brew install --cask Baymaxxx/tap/momoyu',
      'scoop install momoyu/momoyu',
      '9MWJ1R4VJP6S',
    ],
  },
];

const TOOLS_ROUTES = [
  'tools',
  'tools/pdf',
  'tools/receipt',
  'tools/card',
  'tools/salary',
  'tools/room',
  'tools/copybook',
  'tools/resume',
];

const FORBIDDEN_TOOLS =
  /(压图|PDF|拼豆|番茄钟|番茄|工坊|百宝箱|小工具|免费工具|简历|字帖|小票|算账|租房|插件|反会员税|办公工具)/i;
const FORBIDDEN_BREEDS = /(大橘|橘猫|奶牛猫|奶牛|暹罗|美短|英短|无毛猫)/i;
const GLOBAL_BANNED = /(办公工具|情绪应用商店|\u6c64\u5706)/;

const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
const llmsTxt = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
const llmsFull = fs.readFileSync(path.join(root, 'llms-full.txt'), 'utf8');
const homeHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const catHtml = fs.readFileSync(path.join(root, 'cat/index.html'), 'utf8');

const summary = [];

function parseJsonLd(html, label) {
  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  assert.ok(ldMatch, `${label} 缺少 JSON-LD`);
  const ld = JSON.parse(ldMatch[1]);
  assert.ok(Array.isArray(ld['@graph']), `${label} JSON-LD 缺少 @graph`);
  return ld['@graph'];
}

// 1. 官网首页 canonical / og:image / hreflang / Organization + FAQPage 校验
assert.match(homeHtml, /property="og:image" content="https:\/\/lingjidan\.cn\/og-cat-desk\.png"/);
assert.match(homeHtml, /rel="alternate" hreflang="en" href="https:\/\/lingjidan\.cn\/en\/"/);
assert.match(homeHtml, /rel="alternate" hreflang="zh-CN" href="https:\/\/lingjidan\.cn\/"/);
const homeGraph = parseJsonLd(homeHtml, '/');
assert.ok(homeGraph.some((n) => n['@type'] === 'Organization'), '首页缺少 Organization JSON-LD');
assert.ok(homeGraph.some((n) => n['@type'] === 'FAQPage'), '首页缺少 FAQPage JSON-LD');
assert.ok(sitemap.includes('https://lingjidan.cn/join/'), 'sitemap.xml 缺少 /join/');

// 2. 4 个纯爱猫 SEO 长尾页校验
for (const page of PURE_CAT_PAGES) {
  const htmlPath = path.join(root, page.slug, 'index.html');
  assert.ok(fs.existsSync(htmlPath), `缺少构建产物: ${htmlPath}`);
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.doesNotMatch(html, FORBIDDEN_TOOLS, `${page.slug} 命中办公工具禁词`);
  assert.doesNotMatch(html, FORBIDDEN_BREEDS, `${page.slug} 命中禁用猫种`);
  assert.ok(html.includes('奶盖') && html.includes('花卷') && html.includes('黑米'), `${page.slug} 缺少官方三猫定名`);
  assert.match(html, new RegExp(`<link rel="canonical" href="https://lingjidan\\.cn/${page.slug}/"`));
  assert.match(html, /property="og:image" content="https:\/\/lingjidan\.cn\/og-cat-desk\.png"/);
  assert.ok(html.includes(`src=${page.src}`), `${page.slug} 缺少 ?src=${page.src} 归因链接`);

  const graph = parseJsonLd(html, page.slug);
  const appNode = graph.find((n) => n['@type'] === 'SoftwareApplication');
  const faqNode = graph.find((n) => n['@type'] === 'FAQPage');
  assert.ok(appNode && appNode.offers?.price === '0', `${page.slug} JSON-LD 缺少免费 SoftwareApplication`);
  assert.equal(appNode.url, `https://lingjidan.cn/${page.slug}/`, `${page.slug} SoftwareApplication.url 应指向 lingjidan.cn`);
  assert.ok(faqNode && Array.isArray(faqNode.mainEntity) && faqNode.mainEntity.length >= 4, `${page.slug} JSON-LD FAQPage 少于 4 题`);

  assert.ok(sitemap.includes(`https://lingjidan.cn/${page.slug}/`), `sitemap.xml 缺少 ${page.slug}`);
  assert.ok(homeHtml.includes(`./${page.slug}/`), `首页 footer 缺少 ${page.slug} 内链`);
  assert.ok(catHtml.includes(`../${page.slug}/`), `/cat/ footer 缺少 ${page.slug} 内链`);
  summary.push({ route: `/${page.slug}/`, kind: 'pure-cat', ok: true });
}

// 3. 5 个 Wave 2 热门词能力页校验
for (const page of POWER_PAGES) {
  const htmlPath = path.join(root, page.slug, 'index.html');
  assert.ok(fs.existsSync(htmlPath), `缺少 Wave 2 构建产物: ${htmlPath}`);
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.doesNotMatch(html, GLOBAL_BANNED, `${page.slug} 命中全局禁词`);
  assert.match(html, new RegExp(`<link rel="canonical" href="https://lingjidan\\.cn/${page.slug}/"`));
  assert.match(html, /property="og:image" content="https:\/\/lingjidan\.cn\/og-cat-desk\.png"/);
  assert.match(html, /name="twitter:image" content="https:\/\/lingjidan\.cn\/og-cat-desk\.png"/);
  assert.ok(html.includes('data-momoyu-icp'), `${page.slug} 缺少 ICP 合规备案页脚`);

  const graph = parseJsonLd(html, page.slug);
  for (const schemaType of page.requiredSchema) {
    assert.ok(
      graph.some((n) => n['@type'] === schemaType),
      `${page.slug} JSON-LD 缺少 ${schemaType}`,
    );
  }
  for (const token of page.requiredTokens) {
    assert.ok(html.includes(token), `${page.slug} 缺少关键内容锚点: ${token}`);
  }

  assert.ok(sitemap.includes(`https://lingjidan.cn/${page.slug}/`), `sitemap.xml 缺少 /${page.slug}/`);
  assert.ok(llmsTxt.includes(`https://lingjidan.cn/${page.slug}/`), `llms.txt 缺少 /${page.slug}/`);
  assert.ok(llmsFull.includes(`https://lingjidan.cn/${page.slug}/`), `llms-full.txt 缺少 /${page.slug}/`);
  assert.ok(homeHtml.includes(`./${page.slug}/`), `首页 footer 缺少 /${page.slug}/ 内链`);
  summary.push({ route: `/${page.slug}/`, kind: 'power-page', ok: true });
}

// 4. /tools/* noindex,follow + canonical + 不进 sitemap
for (const route of TOOLS_ROUTES) {
  const htmlPath = path.join(root, route, 'index.html');
  assert.ok(fs.existsSync(htmlPath), `缺少 tools 构建产物: ${htmlPath}`);
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /<meta name="robots" content="noindex,follow"\s*\/?>/, `${route} 缺少 noindex,follow`);
  assert.match(
    html,
    new RegExp(`<link rel="canonical" href="https://lingjidan\\.cn/${route}/"\\s*/?>`),
    `${route} 缺少规范 canonical`,
  );
  assert.equal(sitemap.includes(`/${route}/`), false, `sitemap.xml 不应包含 /${route}/`);
}

// 5. /preview/* 隔离（不进 dist-landing、源码含 noindex,nofollow、robots.txt Disallow）
assert.equal(fs.existsSync(path.join(root, 'preview/astra/index.html')), false, 'dist-landing 不应包含 preview/astra');
assert.equal(fs.existsSync(path.join(root, 'preview/neon/index.html')), false, 'dist-landing 不应包含 preview/neon');
for (const prev of ['momoyu-web/preview/astra/index.html', 'momoyu-web/preview/neon/index.html']) {
  const srcHtml = fs.readFileSync(path.join(repoRoot, prev), 'utf8');
  assert.match(srcHtml, /<meta name="robots" content="noindex,nofollow"\s*\/?>/, `${prev} 缺少 noindex,nofollow`);
}
assert.match(robots, /Disallow:\s*\/preview\//, 'robots.txt 缺少 Disallow: /preview/');
for (const spider of ['Baiduspider', 'Bingbot', 'Sogou web spider']) {
  assert.ok(robots.includes(`User-agent: ${spider}`), `robots.txt 缺少 ${spider} 显式放行`);
}

// 6. 全站 dist-landing HTML 零残留旧 og-cat-desk 域名
function walkHtml(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkHtml(full);
    else if (ent.isFile() && ent.name.endsWith('.html')) {
      const html = fs.readFileSync(full, 'utf8');
      assert.equal(
        html.includes('https://momoyu.dianmm.site/og-cat-desk.png'),
        false,
        `${path.relative(root, full)} 残留旧域名 og-cat-desk.png`,
      );
    }
  }
}
walkHtml(root);

console.log(JSON.stringify({ ok: true, routesVerified: summary.length, toolsNoindex: TOOLS_ROUTES.length, summary }, null, 2));
