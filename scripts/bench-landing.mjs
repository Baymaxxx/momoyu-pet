// Run against a built site. All non-local requests are intercepted, including analytics.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(process.argv[2] || 'dist-landing');
const out = path.resolve(process.argv[3] || '.cache/bench');
fs.mkdirSync(out, { recursive: true });
const mime = { html:'text/html', js:'text/javascript', css:'text/css', webp:'image/webp',
  png:'image/png', wasm:'application/wasm', mjs:'text/javascript', mp3:'audio/mpeg', svg:'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost').pathname;
  const file = path.resolve(root, '.' + url + (url.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep) || !fs.statSync(file, {throwIfNoEntry:false})?.isFile()) {
    return res.writeHead(404).end();
  }
  const ext = file.split('.').pop();
  const data = fs.readFileSync(file);
  const zip = ['js','html','css','mjs','svg','wasm'].includes(ext);
  res.writeHead(200, {'Content-Type':mime[ext] || 'application/octet-stream',
    'Cache-Control':'no-store', ...(zip && {'Content-Encoding':'gzip'})});
  res.end(zip ? gzipSync(data) : data);
}).listen(0, '127.0.0.1');
await once(server,'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({executablePath:process.env.CHROME_BIN,
  args:['--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
const results = [];
try {
  for (let n = 0; n < Number(process.env.RUNS || 3); n++) {
    for (const mobile of [false,true]) {
      for (const route of (process.env.ROUTES || '/,/tools/,/invite/,/privacy/').split(',')) {
        const context = await browser.newContext({isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',
          deviceScaleFactor:mobile ? 2 : 1, viewport:mobile ? {width:390,height:844} : {width:1440,height:900}});
        const page = await context.newPage();
        const issues = [];
        page.on('pageerror', e => issues.push(e.message));
        page.on('console', msg => { if (msg.type() === 'error') issues.push(msg.text()); });
        page.on('response', res => { if (res.status() >= 400) issues.push(res.url()); });
        await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/, r => r.fulfill({status:204,headers:{'access-control-allow-origin':'*'}}));
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.emulateNetworkConditions', {offline:false, latency:150,
          downloadThroughput:200000, uploadThroughput:93750, connectionType:'cellular4g'});
        await cdp.send('Emulation.setCPUThrottlingRate', {rate:mobile ? 4 : 2});
        await page.addInitScript(() => {
          const stats = window.vitals = {lcp:0,cls:0,tasks:[]};
          for (const type of ['largest-contentful-paint','layout-shift','longtask']) {
            new PerformanceObserver(list => {
              for (const e of list.getEntries()) {
                if (type === 'largest-contentful-paint') {
                  stats.lcp = e.startTime;
                  stats.element = e.element?.id || e.element?.tagName;
                } else if (type === 'layout-shift') {
                  if (!e.hadRecentInput) stats.cls += e.value;
                } else stats.tasks.push([e.startTime,e.duration]);
              }
            }).observe({type,buffered:true});
          }
        });
        await page.goto(origin + route);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(600);
        const stats = await page.evaluate(() => {
          const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
          const {lcp,cls,tasks,element} = window.vitals;
          const tbt = tasks.reduce((sum,[t,d]) => sum + Math.max(0,t+d-Math.max(t,fcp)-50),0);
          const resources = ['navigation','resource'].flatMap(type=>performance.getEntriesByType(type))
            .filter(e=>e.name.startsWith(location.origin+'/')).map(e=>[new URL(e.name).pathname,e.encodedBodySize]);
          const size = files => files.reduce((s,[,b])=>s+b,0);
          return {fcp,lcp,element,tbt,cls,requests:resources.length,bytes:size(resources),
            js:size(resources.filter(([f])=>f.endsWith('.js'))),resources};
        });
        const id = (mobile?'mobile':'desktop') + route.replaceAll('/','-');
        if (!n) await page.screenshot({path:path.join(out,id+'.png')});
        results.push({id,n,...stats,issues});
        fs.writeFileSync(path.join(out,'runs.json'),JSON.stringify(results,null,2));
        console.log(id,n,stats.fcp,stats.lcp,stats.js,stats.bytes,issues);
        assert.ok(stats.fcp && stats.lcp);
        assert.deepEqual(issues,[]);
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
