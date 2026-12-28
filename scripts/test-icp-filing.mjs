#!/usr/bin/env node
/**
 * 摸摸鱼官网 ICP 备案号合规挂载与域名切换专项验收测试（纯 Node，不启动任何浏览器）
 *
 * 覆盖：
 * 1. src/web/icpFiling.ts 单一配置常量与 resolveIcpFiling() 域名匹配边界
 * 2. dist-landing 全部 25 个官网 HTML 静态首屏均含备案号文案与工信部合规链接
 * 3. 构建生成的同步内联脚本在不同 hostname（dianmm.site / lingjidan.cn / localhost）下精准切换且零报错
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.resolve(process.argv[2] || path.join(root, 'dist-landing'));

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function loadIcpModule() {
  const source = fs.readFileSync(path.join(root, 'src/web/icpFiling.ts'), 'utf8');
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
    URL,
  });
  return mod.exports;
}

const icp = loadIcpModule();

const ALL_ROUTES = [
  '',
  'cat',
  'square',
  'mac-desktop-cat',
  'office-typing-cat',
  'dual-cat-visit',
  'desktop-pet-guide',
  'breed-cats',
  'cat-age-sign',
  'cat-purr-sound',
  'cat-cursor',
  'vs-bongocat',
  'security',
  'ai-coding-cat',
  'en',
  'play',
  'tools',
  'tools/pdf',
  'tools/receipt',
  'tools/card',
  'tools/salary',
  'tools/room',
  'tools/copybook',
  'tools/resume',
  'invite',
  'join',
  'join-admin',
  'privacy',
];

test('single-source ICP constants & domain resolution cover exact, subdomain, fallback, and spoofing boundaries', () => {
  assert.equal(icp.ICP_MIIT_URL, 'https://beian.miit.gov.cn/');
  assert.equal(icp.ICP_NUMBER_DIANMM_SITE, '沪ICP备2026008831号-2');
  assert.equal(icp.ICP_NUMBER_LINGJIDAN_CN, '沪ICP备2026008831号-3');
  assert.equal(icp.ICP_NUMBER_DEFAULT, icp.ICP_NUMBER_LINGJIDAN_CN);

  // dianmm.site & subdomains
  for (const host of [
    'dianmm.site',
    'momoyu.dianmm.site',
    'www.dianmm.site',
    'MOMOYU.DIANMM.SITE.',
    'https://momoyu.dianmm.site/tools/?a=1',
  ]) {
    const res = icp.resolveIcpFiling(host);
    assert.equal(res.icpNumber, icp.ICP_NUMBER_DIANMM_SITE, `host=${host}`);
    assert.equal(res.href, 'https://beian.miit.gov.cn/');
    assert.equal(res.matchedDomain, 'dianmm.site');
  }

  // lingjidan.cn & subdomains
  for (const host of [
    'lingjidan.cn',
    'www.lingjidan.cn',
    'LINGJIDAN.CN',
    'https://lingjidan.cn/privacy/',
  ]) {
    const res = icp.resolveIcpFiling(host);
    assert.equal(res.icpNumber, icp.ICP_NUMBER_LINGJIDAN_CN, `host=${host}`);
    assert.equal(res.href, 'https://beian.miit.gov.cn/');
    assert.equal(res.matchedDomain, 'lingjidan.cn');
  }

  // local dev, empty, and lookalike spoofing hosts fall back to default
  for (const host of [
    '',
    'localhost',
    '127.0.0.1',
    '127.0.0.1:4173',
    'fakelingjidan.cn',
    'evil-dianmm.site',
    'example.org',
  ]) {
    const res = icp.resolveIcpFiling(host);
    assert.equal(res.icpNumber, icp.ICP_NUMBER_DEFAULT, `host=${host}`);
    assert.equal(res.matchedDomain, null);
  }
});

test(`all ${ALL_ROUTES.length} built landing HTML pages statically include MIIT link, default ICP number, and inline hostname switcher`, () => {
  const linkRe =
    /<a\b[^>]*data-momoyu-icp[^>]*href="https:\/\/beian\.miit\.gov\.cn\/"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>([^<]+)<\/a>/;

  for (const route of ALL_ROUTES) {
    const htmlPath = path.join(dist, route, 'index.html');
    assert.ok(fs.existsSync(htmlPath), `缺少构建产物: ${htmlPath}`);
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.ok(!html.includes('%MOMOYU_ICP_NUMBER%'), `${route || '/'} 残留未替换的 %MOMOYU_ICP_NUMBER%`);

    const match = html.match(linkRe);
    assert.ok(match, `${route || '/'} 缺少合规工信部备案链接`);
    assert.equal(match[1], icp.ICP_NUMBER_DEFAULT, `${route || '/'} 静态备案号与默认值不一致`);

    assert.ok(
      html.includes('document.querySelectorAll("[data-momoyu-icp]")'),
      `${route || '/'} 缺少域名动态切换内联脚本`,
    );
  }
});

test('built inline script accurately switches ICP text across hostnames with zero runtime errors', () => {
  const homeHtml = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const scriptMatch = homeHtml.match(
    /<script>(\(function\(\)\{try\{var h=\(location\.hostname[\s\S]*?\}\)\(\);)<\/script>/,
  );
  assert.ok(scriptMatch, '未在 dist-landing/index.html 中找到内联 ICP 切换脚本');
  const inlineJs = scriptMatch[1];
  assert.ok(inlineJs.length <= 512, `内联脚本应保持极简 (<=512B)，当前 ${inlineJs.length}B`);

  const cases = [
    { hostname: 'momoyu.dianmm.site', expected: icp.ICP_NUMBER_DIANMM_SITE },
    { hostname: 'www.dianmm.site', expected: icp.ICP_NUMBER_DIANMM_SITE },
    { hostname: 'dianmm.site', expected: icp.ICP_NUMBER_DIANMM_SITE },
    { hostname: 'lingjidan.cn', expected: icp.ICP_NUMBER_LINGJIDAN_CN },
    { hostname: 'www.lingjidan.cn', expected: icp.ICP_NUMBER_LINGJIDAN_CN },
    { hostname: '127.0.0.1', expected: icp.ICP_NUMBER_DEFAULT },
    { hostname: 'localhost', expected: icp.ICP_NUMBER_DEFAULT },
    { hostname: 'not-dianmm.site', expected: icp.ICP_NUMBER_DEFAULT },
  ];

  for (const tc of cases) {
    const node = { textContent: icp.ICP_NUMBER_DEFAULT };
    vm.runInNewContext(inlineJs, {
      location: { hostname: tc.hostname },
      document: {
        querySelectorAll(sel) {
          assert.equal(sel, '[data-momoyu-icp]');
          return [node];
        },
      },
    });
    assert.equal(node.textContent, tc.expected, `inline script hostname=${tc.hostname}`);
  }
});

console.log(`ALL ${passed} ICP FILING TESTS PASSED (${ALL_ROUTES.length} routes verified)`);
