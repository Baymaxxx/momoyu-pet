// Offline regression for the interactive landing page. No network or real invite.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {downloadBase} from './download-sources.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath: process.env.CHROME_BIN,
  args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND']});
const root = path.resolve(process.argv[2] || 'dist-landing');
const origin = 'https://momoyu.test';
const issues = [];
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({ isMobile: mobile, hasTouch: mobile,
      viewport: mobile ? {width:390,height:844} : {width:1440,height:900} });
    page.setDefaultTimeout(8000);
    const requests = [], events = [];
    await page.route('**/*', async route => {
      const req = route.request(), url = new URL(req.url());
      if (url.pathname === '/black-cat/analytics/web') {
        events.push(...req.postDataJSON().events);
        return route.fulfill({status:204});
      }
      const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
      if (url.origin !== origin || !file.startsWith(root + path.sep) || !fs.existsSync(file)) {
        issues.push(url.pathname);
        return route.abort();
      }
      requests.push(url.pathname);
      return route.fulfill({path:file});
    });
    page.on('pageerror', e => issues.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error') issues.push(msg.text()); });
    await page.goto(origin + '/?score=2&cat=black&name=Test', {waitUntil:'networkidle'});
    assert.equal(await page.locator('#grid a').count(), 8);
    assert.equal(await page.locator('#breeds button').count(), 3);
    assert.ok((await page.locator('#mac').getAttribute('href')).startsWith(downloadBase()));
    assert.ok(!requests.some(p => /catEngine-|progression-|\.mp3|guestCatStage-|qrMatrix-/.test(p)));
    // Start without hover so the first tap must also work on a cold engine.
    await page.locator('#accept').evaluate(el => el.click());
    for (let i = 0; i < 5; i++) await page.keyboard.press('a');
    await page.waitForSelector('#pet.live');
    await page.waitForSelector('dialog[open]');
    assert.match(await page.locator('#summary').innerText(), /5 秒 5 爪.*赢啦/);
    await page.click('.close');
    for (let i = 0; i < 3; i++) {
      await page.locator('#breeds button').nth(i).click();
      await page.click('#badge');
      await page.waitForSelector('dialog[open]');
      assert.deepEqual(await page.locator('#print').evaluate(async img => {
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }), [900,1200]);
      assert.match(await page.locator('#save').getAttribute('href'), /^data:image\/png/);
      await page.click('.close');
    }
    for (const id of ['audio','board','food','shades','visit','boss','back']) await page.click('#' + id);
    assert.ok(requests.some(p=>p.includes('guestCatStage-')));
    await page.click('#next');
    await page.waitForFunction(() => [...document.querySelectorAll('.photos img')].every(img=>img.naturalWidth));
    const start = events.find(e => e.name === 'web_challenge_start');
    const done = events.find(e => e.name === 'web_badge_share' && e.props.action === 'challenge_done');
    assert.ok(start?.props.challengeId && done?.props.challengeId === start.props.challengeId);
    assert.ok(events.some(e => e.name === 'web_pv' && e.props.os && e.props.browser));
    assert.ok(events.some(e => e.name === 'web_badge_share' && e.props.action === 'challenge_visit'));
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await page.waitForLoadState('networkidle');
    await page.goto(origin + '/tools/', {waitUntil:'networkidle'});
    assert.ok(events.some(e => e.name === 'web_engage' && e.props.dwell_sec >= 5 && e.props.max_scroll_pct >= 0));
    assert.equal(await page.locator('[data-hub-tool]').count(), 8);
    if (!mobile) {
      await page.click('#tw-live-cat-canvas');
      await page.waitForSelector('#tw-live-cat-canvas.live');
    }
    await page.goto(origin + '/invite/?b=black#' + 'a'.repeat(64));
    assert.match(await page.locator('#token-box').innerText(), /专属邀请凭证/);
    await page.goto(origin + '/privacy/');
    assert.match(await page.locator('h1').innerText(), /隐私政策/);
    assert.deepEqual(issues, []);
    console.log('PASS', mobile ? 'mobile' : 'desktop', 'relay, 5s, 3 cards, cat controls, tools, invite, privacy, telemetry');
    await page.close();
  }
} finally {
  await browser.close();
}
