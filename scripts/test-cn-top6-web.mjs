#!/usr/bin/env node
/**
 * 摸摸鱼纯国内 Top 6 官网静态改造验收测试（纯 Node，不启动任何浏览器）
 * 校验项：
 * 1. /desktop-pet-guide/、/dual-cat-visit/、/cat/、/invite/ 100% 纯爱猫无办公工具禁词、无非官方猫种
 * 2. 5 大国内高意图词覆盖（摸摸鱼桌宠 / 两台电脑怎么一起养猫 / 工位搭子双人联机桌宠 / BongoCat 平替 Mac 免费打字猫 / Windows 11 免费猫咪桌宠）
 * 3. /desktop-pet-guide/ 对比表维度、SoftwareApplication + FAQPage JSON-LD、?src=geo_guide 默认值与 sitemap / IndexNow 收录
 * 4. /cat/ 移动端微信收藏 & 非微信截图跨端指引 + 微信/小红书内置浏览器降级与 click/success/fallback 分段埋点
 * 5. /invite/ OpenGraph 展开卡片（飞书/钉钉/企微/微信）与一键复制「递猫名片」短句逻辑
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist-landing');

const FORBIDDEN_TOOLS =
  /(压图|PDF|拼豆|番茄钟|番茄|工坊|百宝箱|小工具|免费工具|简历|字帖|小票|算账|租房|插件|反会员税|办公工具)/i;
const FORBIDDEN_BREEDS = /(大橘|橘猫|奶牛猫|奶牛|暹罗|美短|英短|无毛猫)/i;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function loadTsModule(relPath, extraGlobals = {}) {
  const source = fs.readFileSync(path.join(root, relPath), 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const mod = { exports: {} };
  vm.runInNewContext(transpiled, {
    module: mod,
    exports: mod.exports,
    URLSearchParams,
    URL,
    ...extraGlobals,
  });
  return mod.exports;
}

test('dist-landing build artifacts exist for all upgraded & new routes', () => {
  for (const rel of [
    'index.html',
    'cat/index.html',
    'invite/index.html',
    'dual-cat-visit/index.html',
    'desktop-pet-guide/index.html',
    'mac-desktop-cat/index.html',
    'office-typing-cat/index.html',
    'breed-cats/index.html',
    'sitemap.xml',
  ]) {
    assert.ok(fs.existsSync(path.join(dist, rel)), `缺少构建产物: ${rel}`);
  }
});

test('100% pure cat emotion value: zero forbidden office-tool words & breeds on upgraded pure-cat pages', () => {
  for (const rel of [
    'desktop-pet-guide/index.html',
    'dual-cat-visit/index.html',
    'mac-desktop-cat/index.html',
    'office-typing-cat/index.html',
    'breed-cats/index.html',
    'cat/index.html',
    'invite/index.html',
  ]) {
    const html = fs.readFileSync(path.join(dist, rel), 'utf8');
    assert.doesNotMatch(html, FORBIDDEN_TOOLS, `${rel} 命中办公工具禁词`);
    assert.doesNotMatch(html, FORBIDDEN_BREEDS, `${rel} 命中禁用猫种`);
    assert.ok(
      html.includes('黑米') && html.includes('花卷') && html.includes('奶盖'),
      `${rel} 缺少官方三猫（黑米/花卷/奶盖）`,
    );
  }
});

test('5 domestic high-intent search keywords covered naturally across index, dual-cat-visit, mac/office & desktop-pet-guide', () => {
  const combined = [
    'index.html',
    'dual-cat-visit/index.html',
    'desktop-pet-guide/index.html',
    'mac-desktop-cat/index.html',
    'office-typing-cat/index.html',
  ]
    .map((rel) => fs.readFileSync(path.join(dist, rel), 'utf8'))
    .join('\n');

  for (const kw of [
    '摸摸鱼桌宠',
    '两台电脑怎么一起养猫',
    '工位搭子双人联机桌宠',
    'BongoCat 平替 Mac 免费打字猫',
    'Windows 11 免费猫咪桌宠',
  ]) {
    assert.ok(combined.includes(kw), `缺少国内高意图搜索词: ${kw}`);
  }
});

test('/desktop-pet-guide/ has comparison table, JSON-LD SoftwareApplication + FAQPage, geo_guide src, sitemap & IndexNow', () => {
  const html = fs.readFileSync(path.join(dist, 'desktop-pet-guide/index.html'), 'utf8');
  assert.match(html, /<link rel="canonical" href="https:\/\/lingjidan\.cn\/desktop-pet-guide\/"/);
  assert.ok(html.includes('data-seo-src="geo_guide"'), '缺少 data-seo-src="geo_guide"');
  assert.ok(html.includes('src=geo_guide'), '缺少 ?src=geo_guide 归因链接');
  assert.ok(html.includes('<table class="compare-table">'), '缺少对比表格');
  for (const label of [
    '传统单机键盘猫',
    'Steam 大型桌宠模拟器',
    '摸摸鱼 Momoyu',
    '两台电脑双猫跨屏串门',
    '0 弹窗 0 红点',
    '是否免费开源',
    '安装包体积',
  ]) {
    assert.ok(html.includes(label), `/desktop-pet-guide/ 对比表缺少维度: ${label}`);
  }

  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  assert.ok(ldMatch, '/desktop-pet-guide/ 缺少 JSON-LD');
  const ld = JSON.parse(ldMatch[1]);
  assert.ok(Array.isArray(ld['@graph']), 'JSON-LD 缺少 @graph');
  const appNode = ld['@graph'].find((n) => n['@type'] === 'SoftwareApplication');
  const faqNode = ld['@graph'].find((n) => n['@type'] === 'FAQPage');
  assert.ok(appNode && appNode.offers?.price === '0', 'JSON-LD 缺少免费 SoftwareApplication');
  assert.ok(faqNode && Array.isArray(faqNode.mainEntity) && faqNode.mainEntity.length >= 4, 'JSON-LD FAQPage 少于 4 题');
  assert.ok(
    faqNode.mainEntity.some((q) => q.name.includes('Mac 和 Windows 两台电脑怎么一起养猫串门')),
    'JSON-LD FAQ 缺少 Mac/Windows 两台电脑一起养猫串门问题',
  );
  assert.ok(
    faqNode.mainEntity.some((q) => q.name.includes('有没有不弹窗免费的电脑打字小猫')),
    'JSON-LD FAQ 缺少不弹窗免费电脑打字小猫问题',
  );

  const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
  assert.ok(sitemap.includes('https://lingjidan.cn/desktop-pet-guide/'), 'sitemap.xml 缺少 /desktop-pet-guide/');

  const indexNowSrc = fs.readFileSync(path.join(root, 'scripts/push-indexnow.mjs'), 'utf8');
  assert.ok(
    indexNowSrc.includes('sitemap.xml') && indexNowSrc.includes("INDEXNOW_HOST = 'lingjidan.cn'"),
    'push-indexnow.mjs 应基于 lingjidan.cn 与 sitemap.xml 动态提取（包含 /desktop-pet-guide/）',
  );

  const homeHtml = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const catHtml = fs.readFileSync(path.join(dist, 'cat/index.html'), 'utf8');
  assert.ok(homeHtml.includes('./desktop-pet-guide/'), '首页 footer 缺少 /desktop-pet-guide/ 内链');
  assert.ok(catHtml.includes('../desktop-pet-guide/'), '/cat/ footer 缺少 /desktop-pet-guide/ 内链');
});

test('/cat/ cross-device mobile guide & WeChat/XHS fallback logic', () => {
  const ux = loadTsModule('src/cat-adopt/handoverUx.ts');

  const wechatEnv = ux.detectCatBrowserEnv(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.50',
    5,
    390,
  );
  assert.equal(wechatEnv.isWechat, true);
  assert.equal(wechatEnv.isInAppWebView, true);
  assert.equal(wechatEnv.isMobile, true);
  assert.equal(wechatEnv.browser, 'wechat');
  const wxGuide = ux.getMobileCrossDeviceGuide(wechatEnv);
  assert.ok(wxGuide && wxGuide.mode === 'wechat');
  assert.ok(wxGuide.headline.includes('点右上角 ··· → 收藏') && wxGuide.headline.includes('电脑微信『收藏』'));

  const xhsEnv = ux.detectCatBrowserEnv(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 xhsdiscover/8.20.0',
    5,
    390,
  );
  assert.equal(xhsEnv.isXiaohongshu, true);
  assert.equal(xhsEnv.isInAppWebView, true);
  assert.equal(xhsEnv.isMobile, true);
  const xhsGuide = ux.getMobileCrossDeviceGuide(xhsEnv);
  assert.ok(xhsGuide && xhsGuide.mode === 'mobile_other');
  assert.equal(xhsGuide.headline, '截图保存，回电脑搜：摸摸鱼桌宠');

  const desktopEnv = ux.detectCatBrowserEnv(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
    0,
    1440,
  );
  assert.equal(desktopEnv.isMobile, false);
  assert.equal(desktopEnv.isInAppWebView, false);
  assert.equal(ux.getMobileCrossDeviceGuide(desktopEnv), null);

  const catMain = fs.readFileSync(path.join(root, 'src/cat-adopt/main.ts'), 'utf8');
  for (const token of [
    "save_card_click",
    "save_card_success",
    "save_card_fallback",
    "stage: 'click'",
    "stage: 'success'",
    "stage: 'fallback'",
  ]) {
    assert.ok(catMain.includes(token), `src/cat-adopt/main.ts 缺少分段埋点: ${token}`);
  }
});

test('/invite/ OpenGraph card for IM unfurl & one-click cat pass card copy', () => {
  const html = fs.readFileSync(path.join(dist, 'invite/index.html'), 'utf8');
  assert.doesNotMatch(html, /<rect\s+width=/, '/invite/ 仍残留非法 <rect> 标签');
  assert.match(html, /<link rel="canonical" href="https:\/\/lingjidan\.cn\/invite\/"/);
  assert.match(html, /property="og:title"\s+content="我家小猫想去你电脑桌角串门/);
  assert.match(html, /property="og:description"\s+content="[^"]*双猫跨屏串门[^"]*"/);
  assert.match(html, /property="og:image"\s+content="https:\/\/momoyu\.dianmm\.site\/og-cat-desk\.png"/);
  assert.ok(html.includes('id="btn-copy-card"'), '/invite/ 缺少一键复制递猫名片按钮');
  assert.ok(html.includes('递猫名片'), '/invite/ 缺少递猫名片文案');

  const inviteMod = loadTsModule('src/inviteMain.ts', {
    require(id) {
      if (id === './social/inviteLink') {
        return { INVITE_PAGE: 'https://momoyu.dianmm.site/invite/' };
      }
      if (id === './social/catIcons') {
        return { ATELIER_STAMP_ART: { headphones: '' }, getBreedMeta: () => ({ id: 'black', name: '黑米（小黑猫）' }) };
      }
      if (id === './analytics/webAnalytics') {
        return { initWebAnalytics() {}, trackDownloadClick() {}, trackWebEvent() {} };
      }
      return {};
    },
  });

  const tok = 'a'.repeat(64);
  const linkWithTok = inviteMod.buildInviteShareLink({
    token: tok,
    breedId: 'black',
    fromName: '黑米',
    src: 'im_card',
  });
  assert.equal(linkWithTok, `https://momoyu.dianmm.site/invite/?b=black&n=%E9%BB%91%E7%B1%B3&src=im_card#${tok}`);

  const cardCopy = inviteMod.buildCatPassCardCopy({
    token: tok,
    breedId: 'calico',
    fromName: '',
    src: '',
  });
  assert.equal(
    cardCopy,
    `我家小猫想去你工位屏幕串门，装好就能见一面：https://momoyu.dianmm.site/invite/#${tok}`,
  );
});

console.log(`ALL ${passed} CN TOP6 WEB TESTS PASSED`);
