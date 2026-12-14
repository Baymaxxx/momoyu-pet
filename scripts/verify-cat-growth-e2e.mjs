#!/usr/bin/env node
/**
 * 摸摸鱼纯爱猫 SEO + /cat/ 手机裂变页 + ?src= 归因 双端 Playwright E2E 验证与截图脚本
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PLAYWRIGHT_MODULE =
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/zhongshuai/Documents/ChatGPT/zimt/personal-qa/node_modules/playwright-core/index.mjs';
const CHROME_BIN =
  process.env.CHROME_BIN ||
  '/Users/zhongshuai/Library/Caches/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-mac-arm64/chrome-headless-shell';

const root = path.resolve(process.argv[2] || 'dist-landing');
const shotDir = path.resolve(process.argv[3] || '/tmp/momoyu-cat-growth-qa');
fs.mkdirSync(shotDir, { recursive: true });

const origin = 'https://momoyu.dianmm.site';
const FORBIDDEN_SEO = /(8\s*款|离线办公|办公工具|压图|PDF|拼豆|简历|反会员税)/i;

const { chromium } = await import(PLAYWRIGHT_MODULE);
const browser = await chromium.launch({
  executablePath: CHROME_BIN,
  args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND'],
});

const issues = [];

try {
  // 1. 静态 SEO 文件校验
  const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const headMatch = indexHtml.match(/<head>[\s\S]*?<\/head>/i);
  assert.ok(headMatch, 'index.html 缺少 <head>');
  const headHtml = headMatch[0];
  assert.doesNotMatch(headHtml, FORBIDDEN_SEO, 'index.html <head> 仍有办公工具措辞');
  assert.match(headHtml, /property="og:image" content="https:\/\/momoyu\.dianmm\.site\/og-cat-desk\.png"/);
  assert.match(headHtml, /application\/ld\+json/);

  const robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8');
  assert.match(robots, /Sitemap:\s*https:\/\/momoyu\.dianmm\.site\/sitemap\.xml/);
  const sitemap = fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /https:\/\/momoyu\.dianmm\.site\/cat\//);
  const keyTxt = fs.readFileSync(path.join(root, 'a8c4e9f2b7d140639e5c2a1f8b4d6e30.txt'), 'utf8').trim();
  assert.equal(keyTxt, 'a8c4e9f2b7d140639e5c2a1f8b4d6e30');

  // 2. 双端全流程实测
  for (const mobile of [true, false]) {
    const label = mobile ? 'mobile-390x844' : 'desktop-1440x900';
    const context = await browser.newContext({
      isMobile: mobile,
      hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);

    const events = [];
    await page.route('**/*', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === '/black-cat/analytics/web') {
        try {
          const body = req.postDataJSON();
          if (Array.isArray(body?.events)) events.push(...body.events);
        } catch {}
        return route.fulfill({ status: 204 });
      }
      if (url.origin !== origin) {
        issues.push(`[${label}] external request: ${req.url()}`);
        return route.abort();
      }
      const rel = url.pathname + (url.pathname.endsWith('/') ? 'index.html' : '');
      const file = path.resolve(root, '.' + rel);
      if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) {
        issues.push(`[${label}] 404: ${url.pathname}`);
        return route.fulfill({ status: 404, body: 'Not Found' });
      }
      return route.fulfill({ path: file });
    });

    page.on('pageerror', (e) => issues.push(`[${label}] pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') issues.push(`[${label}] console.error: ${msg.text()}`);
    });

    // 2a. 打开 /cat/?src=wechat
    await page.goto(`${origin}/cat/?src=wechat`, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts?.ready);

    // 校验 0 横向溢出 & 仅三猫 & 纯情绪零工具
    const layoutInfo = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      breedCount: document.querySelectorAll('#breedPicker .breed-card').length,
      bodyText: document.body.innerText,
    }));
    assert.ok(
      layoutInfo.scrollW <= layoutInfo.innerW,
      `[${label}] /cat/ 横向溢出: scrollW=${layoutInfo.scrollW} > innerW=${layoutInfo.innerW}`,
    );
    assert.equal(layoutInfo.breedCount, 3, `[${label}] 必须仅有 3 只猫`);
    assert.doesNotMatch(layoutInfo.bodyText, FORBIDDEN_SEO, `[${label}] /cat/ 正文含禁用办公工具词`);

    // 截首屏图
    await page.screenshot({ path: path.join(shotDir, `cat-${label}-top.png`), fullPage: false });

    // 戳猫头 3 次
    for (let i = 0; i < 3; i++) {
      await page.click('#petBtn');
    }
    assert.equal(await page.locator('#purrCount').innerText(), '3');

    // 切到三花猫并换个高梗猫名
    await page.locator('#breedPicker .breed-card').nth(1).click();
    await page.click('#shuffleName');
    const chosenName = await page.locator('#catName').inputValue();
    assert.ok(chosenName.length > 0);

    // 切海边晴空底色并截完整长图
    await page.click('[data-card-theme="seaside"]');
    await page.screenshot({ path: path.join(shotDir, `cat-${label}-seaside-full.png`), fullPage: true });

    // 生成海边晴空 3:4 工位养猫证 PNG
    await page.click('#generateBtn');
    await page.waitForSelector('#certDialog[open]');
    const certMeta = await page.locator('#certImg').evaluate(async (img) => {
      await img.decode();
      return { w: img.naturalWidth, h: img.naturalHeight, src: img.src };
    });
    assert.deepEqual([certMeta.w, certMeta.h], [900, 1200]);
    assert.match(certMeta.src, /^data:image\/png;base64,/);

    if (mobile) {
      // 保存两张高清 3:4 工位养猫证原图（海边晴空 + 奶油暖纸）供设计总监实审
      const seasideB64 = certMeta.src.replace(/^data:image\/png;base64,/, '');
      fs.writeFileSync(path.join(shotDir, 'cert-seaside-900x1200.png'), Buffer.from(seasideB64, 'base64'));
      await page.screenshot({ path: path.join(shotDir, `cat-${label}-dialog.png`) });
      await page.click('#closeDialog');

      // 切回奶油暖纸 + 布偶猫再生成一张
      await page.locator('#breedPicker .breed-card').nth(0).click();
      await page.click('[data-card-theme="paper"]');
      await page.click('#generateBtn');
      await page.waitForSelector('#certDialog[open]');
      const paperSrc = await page.locator('#certImg').getAttribute('src');
      fs.writeFileSync(
        path.join(shotDir, 'cert-paper-900x1200.png'),
        Buffer.from(paperSrc.replace(/^data:image\/png;base64,/, ''), 'base64'),
      );
      await page.click('#closeDialog');
    } else {
      await page.click('#closeDialog');
    }

    // 点击复制领养口令并等待 toast 完成反馈
    const tokenText = await page.locator('#tokenPreview').innerText();
    assert.match(tokenText, /https:\/\/momoyu\.dianmm\.site\/\?cat=(ragdoll|calico|black)&name=.*&src=cat_test/);
    await page.click('#copyTokenBtn');
    await page.waitForSelector('#toast.show');
    await page.waitForTimeout(150);

    // 2b. 测试首页承接 ?cat=calico&name=冰美式&src=cat_test
    await page.goto(`${origin}/?cat=calico&name=%E5%86%B0%E7%BE%8E%E5%BC%8F&src=cat_test`, {
      waitUntil: 'networkidle',
    });
    const relayVisible = await page.locator('#relay').isVisible();
    assert.ok(relayVisible, `[${label}] 首页未展示领养回访欢迎卡片`);
    const relayTitle = await page.locator('#relay strong').innerText();
    assert.match(relayTitle, /冰美式/);
    const homeOverflow = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    }));
    assert.ok(homeOverflow.scrollW <= homeOverflow.innerW, `[${label}] 首页横向溢出`);
    await page.screenshot({ path: path.join(shotDir, `home-adopt-return-${label}.png`), fullPage: false });

    // 等待空闲上报刷出埋点
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(400);

    // 验证 ?src= 渠道归因写入了 utm_source 与 src
    const wechatPv = events.find((e) => e.name === 'web_pv' && e.props?.path === '/cat/' && e.props?.utm_source === 'wechat');
    assert.ok(wechatPv, `[${label}] 未捕获 /cat/?src=wechat 的 web_pv 归因事件`);
    const copyEv = events.find((e) => e.name === 'web_mobile_copy_link');
    assert.ok(copyEv, `[${label}] 未捕获 web_mobile_copy_link 事件`);
    const catTestPv = events.find((e) => e.name === 'web_pv' && e.props?.path === '/' && e.props?.utm_source === 'cat_test');
    assert.ok(catTestPv, `[${label}] 未捕获 /?src=cat_test 的 web_pv 归因事件`);

    console.log(`PASS ${label}: /cat/ + 3:4 cert + copy token + home adopt return + ?src= telemetry (${events.length} events)`);
    await context.close();
  }

  assert.deepEqual(issues, [], `发现控制台/网络错误:\n${issues.join('\n')}`);
  console.log(`ALL PASS! Screenshots saved to ${shotDir}`);
} finally {
  await browser.close();
}
