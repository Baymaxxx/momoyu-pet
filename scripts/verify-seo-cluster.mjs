#!/usr/bin/env node
/**
 * 摸摸鱼官网程序化 SEO/GEO 纯爱猫长尾落地页集群 E2E 验证与截图脚本
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PLAYWRIGHT_MODULE =
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/zhongshuai/Documents/ChatGPT/zimt/personal-qa/node_modules/playwright-core/index.mjs';
const CHROME_BIN =
  process.env.CHROME_BIN ||
  '/Users/zhongshuai/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const root = path.resolve(process.argv[2] || 'dist-landing');
const shotDir = path.resolve(process.argv[3] || '/tmp/momoyu-seo-cluster-qa');
fs.mkdirSync(shotDir, { recursive: true });

const PAGES = [
  { slug: 'mac-desktop-cat', src: 'seo_mac', label: 'Mac 免费桌面养猫' },
  { slug: 'office-typing-cat', src: 'seo_office', label: '办公室打字小猫' },
  { slug: 'dual-cat-visit', src: 'seo_dual', label: '双人桌面宠物串门' },
  { slug: 'breed-cats', src: 'seo_breed', label: '桌面三猫图鉴' },
];

const FORBIDDEN_TOOLS = /(压图|PDF|拼豆|番茄钟|番茄|工坊|百宝箱|小工具|免费工具|简历|字帖|小票|算账|租房|插件|反会员税|办公工具)/i;
const FORBIDDEN_BREEDS = /(大橘|橘猫|奶牛猫|奶牛|暹罗|美短|英短|无毛猫)/i;
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json; charset=utf-8',
};

// 1. 静态 HTML / SEO Meta / JSON-LD / 红线词 / 内链校验
const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const homeHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const catHtml = fs.readFileSync(path.join(root, 'cat/index.html'), 'utf8');

for (const page of PAGES) {
  const htmlPath = path.join(root, page.slug, 'index.html');
  assert.ok(fs.existsSync(htmlPath), `缺少构建产物: ${htmlPath}`);
  const html = fs.readFileSync(htmlPath, 'utf8');

  assert.doesNotMatch(html, FORBIDDEN_TOOLS, `${page.slug} 命中办公工具禁词`);
  assert.doesNotMatch(html, FORBIDDEN_BREEDS, `${page.slug} 命中禁用猫种`);
  assert.ok(html.includes('奶盖') && html.includes('花卷') && html.includes('黑米'), `${page.slug} 缺少官方三猫定名`);
  assert.match(html, new RegExp(`<link rel="canonical" href="https://momoyu\\.dianmm\\.site/${page.slug}/"`));
  assert.match(html, /property="og:image" content="https:\/\/momoyu\.dianmm\.site\/og-cat-desk\.png"/);
  assert.ok(html.includes(`src=${page.src}`), `${page.slug} 缺少 ?src=${page.src} 归因链接`);

  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  assert.ok(ldMatch, `${page.slug} 缺少 JSON-LD`);
  const ld = JSON.parse(ldMatch[1]);
  assert.ok(Array.isArray(ld['@graph']), `${page.slug} JSON-LD 缺少 @graph`);
  const appNode = ld['@graph'].find((n) => n['@type'] === 'SoftwareApplication');
  const faqNode = ld['@graph'].find((n) => n['@type'] === 'FAQPage');
  assert.ok(appNode && appNode.offers?.price === '0', `${page.slug} JSON-LD 缺少免费 SoftwareApplication`);
  assert.ok(faqNode && Array.isArray(faqNode.mainEntity) && faqNode.mainEntity.length >= 4, `${page.slug} JSON-LD FAQPage 少于 4 题`);

  assert.ok(sitemap.includes(`https://momoyu.dianmm.site/${page.slug}/`), `sitemap.xml 缺少 ${page.slug}`);
  assert.ok(homeHtml.includes(`./${page.slug}/`), `首页 footer 缺少 ${page.slug} 内链`);
  assert.ok(catHtml.includes(`../${page.slug}/`), `/cat/ footer 缺少 ${page.slug} 内链`);
}

// 2. 启动本地静态服务并用 Playwright 双端实测 + 截屏
const server = http.createServer((req, res) => {
  const clean = decodeURIComponent((req.url || '/').split('?')[0]);
  let rel = clean.replace(/^\/+/, '');
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  const full = path.resolve(root, rel);
  if (!full.startsWith(root) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(full).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

const { chromium } = await import(PLAYWRIGHT_MODULE);
const browser = await chromium.launch({
  executablePath: CHROME_BIN,
  args: ['--no-proxy-server'],
});

const summary = [];

try {
  for (const vp of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobile', width: 390, height: 844 },
  ]) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2 });
    for (const p of [...PAGES, { slug: '', src: 'home', label: '官网首页页脚' }, { slug: 'cat', src: 'cat', label: '/cat/ 页脚' }]) {
      const page = await context.newPage();
      const errors = [];
      const failed = [];
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });

      const url = p.slug ? `${baseUrl}/${p.slug}/` : `${baseUrl}/`;
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(250);

      const metrics = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img')).filter((i) => !i.closest('[hidden]') && i.offsetParent !== null);
        const brokenImgs = imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src || i.alt);
        return {
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          brokenImgs,
          imgCount: imgs.length,
        };
      });

      assert.equal(errors.length, 0, `${p.slug || '/'} (${vp.name}) console/pageerror: ${errors.join('; ')}`);
      assert.equal(failed.length, 0, `${p.slug || '/'} (${vp.name}) HTTP>=400: ${failed.join('; ')}`);
      assert.ok(metrics.scrollWidth <= metrics.clientWidth + 1, `${p.slug || '/'} (${vp.name}) 横向溢出: ${metrics.scrollWidth} > ${metrics.clientWidth}`);
      assert.equal(metrics.brokenImgs.length, 0, `${p.slug || '/'} (${vp.name}) 图片加载失败: ${metrics.brokenImgs.join(', ')}`);

      // 对 4 个 SEO 页面测试互动并截屏
      if (p.slug && p.slug !== 'cat') {
        const beforeBubble = await page.locator('#stageBubble').textContent();
        await page.locator('#stagePetBtn').click();
        const afterBubble = await page.locator('#stageBubble').textContent();
        assert.notEqual(beforeBubble, afterBubble, `${p.slug} 点击猫头未切换气泡`);

        await page.screenshot({
          path: path.join(shotDir, `${p.slug}-${vp.name}-top.png`),
          fullPage: false,
        });
        await page.screenshot({
          path: path.join(shotDir, `${p.slug}-${vp.name}-full.png`),
          fullPage: true,
        });
      } else if (vp.name === 'desktop' && p.slug === '') {
        // 截首页页脚区域，确认低调内链不破坏首页克制感
        await page.locator('footer').scrollIntoViewIfNeeded();
        await page.screenshot({
          path: path.join(shotDir, 'home-footer-desktop.png'),
          fullPage: false,
        });
      }

      summary.push({
        route: p.slug ? `/${p.slug}/` : '/',
        viewport: vp.name,
        overflow: metrics.scrollWidth - metrics.clientWidth,
        imgs: metrics.imgCount,
        ok: true,
      });
      await page.close();
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log(JSON.stringify({ ok: true, shotDir, checks: summary.length, summary }, null, 2));
