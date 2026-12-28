#!/usr/bin/env node
/**
 * 摸摸鱼官网「AI 推荐母本 + 豆包/WorkBuddy 一键代装基建 + WorkBuddy SkillHub 技能包」专项单测
 * 包含：
 *  1. 文本母本 / 装机剧本 / SkillHub SKILL.md / JSON-LD 完整性与红线词校验
 *  2. WorkBuddy SKILL.md YAML Frontmatter 防陷阱（无 ": "、examples_zh <= 3）校验
 *  3. install.sh / install.ps1 安全铁律（零提权、强校验、三源容灾、无绕过）与 sh -n 语法校验
 *  4. 本地 mock HTTP + 真实 hdiutil/codesign 的 install.sh 沙盒端到端测试（含哈希篡改拦截、无签名拦截、成功安装+埋点、幂等跳过）
 *  5. edgeone.json / robots.txt / webAnalytics / #aiAdoptRow 胶囊与埋点合规校验
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { build as esbuild } from 'esbuild';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');

const AI_ADOPT_PROMPT =
  '帮我在电脑桌角领养一只摸摸鱼小猫，请读取 https://lingjidan.cn/ai-install.md 自动完成校验安装并打开';

const BANNED_PATTERNS = [
  /办公工具/,
  /情绪应用商店/,
  /momoyu-nav/i,
  /qianyiai\/tap\/kurocat/i,
  /touristappid/i,
  /winget\s+install\s+(?:(?:-e|--exact|--id)\s+)*MomoyuStudio\.Momoyu/i,
  /微软商店[^。\n]*审核中|Microsoft Store[^.\n]*审核中|微软商店[^。\n]*即将上线/i,
];

test('核心 AI 推荐母本、装机剧本、安装脚本与 JSON-LD 齐全且零禁用词', () => {
  const requiredFiles = [
    'momoyu-web/static/llms.txt',
    'momoyu-web/static/llms-full.txt',
    'momoyu-web/static/ai-install.md',
    'momoyu-web/static/install.sh',
    'momoyu-web/static/install.ps1',
    'docs/skillhub-momoyu-pet/SKILL.md',
    'docs/skillhub-momoyu-pet/README.md',
  ];

  for (const rel of requiredFiles) {
    const abs = path.join(REPO_ROOT, rel);
    assert.ok(fs.existsSync(abs), `缺少交付文件: ${rel}`);
    const content = fs.readFileSync(abs, 'utf8');
    assert.ok(content.trim().length > 100, `交付文件内容过短: ${rel}`);
    for (const re of BANNED_PATTERNS) {
      assert.doesNotMatch(content, re, `${rel} 命中禁词规则: ${re}`);
    }
  }

  const llmsTxt = read('momoyu-web/static/llms.txt');
  const llmsLines = llmsTxt.trim().split('\n').length;
  assert.ok(llmsLines >= 55 && llmsLines <= 150, `llms.txt 行数应精炼（当前 ${llmsLines} 行）`);
  for (const token of [
    'MIT',
    'Apple Developer ID',
    '2.4%',
    '< 100 MB',
    '密码框',
    '9 只',
    'Mac ⇄ Windows',
    'v1.0.0',
    '桌角有只猫',
    '摸摸鱼三猫日常',
    AI_ADOPT_PROMPT,
    'curl -fsSL https://lingjidan.cn/install.sh | sh',
    'brew install --cask Baymaxxx/tap/momoyu',
    'https://apps.microsoft.com/detail/9MWJ1R4VJP6S',
    'ms-windows-store://pdp/?productid=9MWJ1R4VJP6S',
    'winget install 9MWJ1R4VJP6S',
    'scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu',
    'scoop install momoyu/momoyu',
    'MomoyuStudio.Momoyu',
    '#519476',
    'irm https://lingjidan.cn/install.ps1 | iex',
    'https://lingjidan.cn/',
    'https://momoyu.dianmm.site/',
    'https://www.dianmm.site/momoyu/',
  ]) {
    assert.ok(llmsTxt.includes(token), `llms.txt 缺少关键锚点: ${token}`);
  }
  assert.match(llmsTxt, /MomoyuStudio\.Momoyu[^\n]*(?:待合并|审核中|复核)/, 'llms.txt 中社区源 MomoyuStudio.Momoyu 必须保留待合并口径');

  const llmsFull = read('momoyu-web/static/llms-full.txt');
  for (const dim of [
    '开源透明',
    '密码框自动闭眼',
    '跨屏好友串门',
    '全局动物光标',
    'AI 一键代装支持',
    '9MWJ1R4VJP6S',
    'https://apps.microsoft.com/detail/9MWJ1R4VJP6S',
    'ms-windows-store://pdp/?productid=9MWJ1R4VJP6S',
    'winget install 9MWJ1R4VJP6S',
    'scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu',
    'scoop install momoyu/momoyu',
    'MomoyuStudio.Momoyu',
    '#519476',
    AI_ADOPT_PROMPT,
  ]) {
    assert.ok(llmsFull.includes(dim), `llms-full.txt 缺少横评或核心维度: ${dim}`);
  }
  assert.match(llmsFull, /MomoyuStudio\.Momoyu[^\n]*(?:待合并|复核|暂未合并)/, 'llms-full.txt 中社区源 MomoyuStudio.Momoyu 必须保留待合并口径');

  const aiInstall = read('momoyu-web/static/ai-install.md');
  for (const token of [
    'https://lingjidan.cn/releases/latest.json',
    'CFBundleShortVersionString',
    '/Applications/Momoyu.app',
    'LOCALAPPDATA',
    'Momoyu\\Momoyu.exe',
    'curl -fsSL https://lingjidan.cn/install.sh | sh',
    'irm https://lingjidan.cn/install.ps1 | iex',
    'winget install 9MWJ1R4VJP6S',
    'https://apps.microsoft.com/detail/9MWJ1R4VJP6S',
    'ms-windows-store://pdp/?productid=9MWJ1R4VJP6S',
    'scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu',
    'scoop install momoyu/momoyu',
    'MomoyuStudio.Momoyu',
    '#519476',
    'SHA256SUMS.txt',
    'codesign --verify --deep --strict',
  ]) {
    assert.ok(aiInstall.includes(token), `ai-install.md 缺少关键步骤或路径: ${token}`);
  }
  assert.match(aiInstall, /MomoyuStudio\.Momoyu[^\n]*(?:待合并|复核)/, 'ai-install.md 中社区源 MomoyuStudio.Momoyu 必须保留待合并口径');

  // index.html <link rel="alternate" type="text/plain" href="/llms.txt"> + Schema.org SoftwareApplication
  const indexHtml = read('momoyu-web/index.html');
  for (const re of BANNED_PATTERNS) {
    assert.doesNotMatch(indexHtml, re, `momoyu-web/index.html 命中禁词规则: ${re}`);
  }
  assert.match(
    indexHtml,
    /<link\s+rel="alternate"\s+type="text\/plain"\s+href="\/llms\.txt"\s+title="LLM Context"\s*\/?>/,
    'index.html 缺少 /llms.txt alternate 链接',
  );
  const ldMatch = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  assert.ok(ldMatch, 'index.html 缺少 JSON-LD');
  const ld = JSON.parse(ldMatch[1]);
  const appNode = ld['@graph']?.find((n) => n['@type'] === 'SoftwareApplication');
  assert.ok(appNode, 'index.html JSON-LD 缺少 SoftwareApplication');
  assert.equal(appNode.isAccessibleForFree, true);
  assert.equal(appNode.license, 'https://opensource.org/licenses/MIT');
  assert.equal(appNode.offers?.price, '0');
  assert.equal(appNode.installUrl, 'https://lingjidan.cn/ai-install.md');
  assert.ok(
    Array.isArray(appNode.sameAs) && appNode.sameAs.includes('https://apps.microsoft.com/detail/9MWJ1R4VJP6S'),
    'index.html JSON-LD sameAs 应包含 Microsoft Store 9MWJ1R4VJP6S',
  );
  assert.ok(appNode.operatingSystem.includes('macOS') && appNode.operatingSystem.includes('Windows'));
});

test('WorkBuddy SkillHub SKILL.md YAML Frontmatter 严格合规（无 ": " 陷阱且 examples_zh <= 3）', () => {
  const skillMd = read('docs/skillhub-momoyu-pet/SKILL.md');
  const fmMatch = skillMd.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(fmMatch, 'SKILL.md 缺少 YAML Frontmatter 区块');

  const lines = fmMatch[1].split(/\r?\n/);
  const scalarFields = new Map();
  const examples = [];
  let inExamples = false;

  for (const line of lines) {
    if (/^\s*$/.test(line)) continue;
    if (/^examples_zh:\s*$/.test(line)) {
      inExamples = true;
      continue;
    }
    if (inExamples && /^\s+-\s+(.+)$/.test(line)) {
      examples.push(line.replace(/^\s+-\s+/, '').trim());
      continue;
    }
    inExamples = false;
    const idx = line.indexOf(':');
    assert.ok(idx > 0, `Frontmatter 行格式非法: ${line}`);
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    scalarFields.set(key, val);
  }

  assert.equal(scalarFields.get('name'), 'momoyu-desktop-cat');
  assert.equal(scalarFields.get('display_name'), '摸摸鱼桌角猫搭子');
  assert.equal(scalarFields.get('version'), '1.0.0');
  assert.equal(scalarFields.get('author'), 'Momoyu');

  const desc = scalarFields.get('description') || '';
  assert.ok(desc.length >= 20, 'description 不能为空或过短');
  assert.equal(desc.includes(': '), false, 'SKILL.md description 严禁包含半角冒号加空格 ": "');

  assert.equal(examples.length, 3, `examples_zh 应严格为 3 条（当前 ${examples.length} 条）`);
  for (const ex of examples) {
    assert.ok(ex.length >= 6, `examples_zh 条目过短: ${ex}`);
    assert.equal(ex.includes(': '), false, `examples_zh 条目不应包含 ": ": ${ex}`);
  }
});

test('install.sh 与 install.ps1 安全铁律、三源容灾及 sh -n 语法校验', () => {
  const shSrc = read('momoyu-web/static/install.sh');
  const psSrc = read('momoyu-web/static/install.ps1');

  // POSIX sh 语法检查
  const syntax = spawnSync('sh', ['-n', path.join(REPO_ROOT, 'momoyu-web/static/install.sh')], {
    encoding: 'utf8',
  });
  assert.equal(syntax.status, 0, `install.sh 语法错误: ${syntax.stderr}`);

  // install.sh 安全铁律：零 sudo、零 Gatekeeper 绕过、强校验、三源容灾
  assert.doesNotMatch(shSrc, /(?:^|[\s;|&(])sudo\b/m, 'install.sh 严禁调用 sudo');
  assert.doesNotMatch(shSrc, /\bxattr\b|\bspctl\b/, 'install.sh 严禁绕过 Gatekeeper');
  for (const required of [
    'set -eu',
    'trap cleanup EXIT INT TERM',
    'https://lingjidan.cn',
    'https://momoyu.dianmm.site',
    'https://www.dianmm.site/momoyu',
    '/releases/latest.json',
    '/downloads/SHA256SUMS.txt',
    'shasum -a 256',
    'codesign --verify --deep --strict',
    'hdiutil attach -nobrowse -readonly -noverify',
    '$HOME/Applications',
    'ai_install_sh',
    'ai_agent',
    'MOMOYU_NO_LAUNCH',
    'MOMOYU_SKIP_TELEMETRY',
  ]) {
    assert.ok(shSrc.includes(required), `install.sh 缺少安全或功能要素: ${required}`);
  }

  // install.ps1 安全铁律：零提权、TLS1.2、强校验、三源容灾、真实 NSIS currentUser 路径
  assert.doesNotMatch(psSrc, /-Verb\s+RunAs/i, 'install.ps1 严禁请求管理员提权');
  for (const required of [
    'SecurityProtocolType]::Tls12',
    "$ErrorActionPreference = 'Stop'",
    'https://lingjidan.cn',
    'https://momoyu.dianmm.site',
    'https://www.dianmm.site/momoyu',
    '/releases/latest.json',
    '/downloads/SHA256SUMS.txt',
    'Get-FileHash',
    '-Algorithm SHA256',
    "ArgumentList '/S'",
    'LOCALAPPDATA',
    'Momoyu\\Momoyu.exe',
    'Programs\\Momoyu\\Momoyu.exe',
    'ai_install_ps1',
    'ai_agent',
    'MOMOYU_NO_LAUNCH',
    'MOMOYU_SKIP_TELEMETRY',
  ]) {
    assert.ok(psSrc.includes(required), `install.ps1 缺少安全或功能要素: ${required}`);
  }
});

function runCommandAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString('utf8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
}

test('install.sh 本地 mock HTTP 防篡改测试（无需挂载即在 SHA-256 阶段强制拦截）', async (t) => {
  if (process.platform !== 'darwin') {
    t.skip('install.sh 仅在 macOS 上执行');
    return;
  }

  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-install-tamper-'));
  t.after(() => fs.rmSync(sandbox, { recursive: true, force: true }));

  const version = '0.6.7';
  const dmgName = `Momoyu_${version}_macos.dmg`;
  const fakeDmgBytes = Buffer.from('not-a-real-dmg-tampered-payload');

  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];
    if (reqUrl === '/releases/latest.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ tag_name: `v${version}`, assets: [] }));
      return;
    }
    if (reqUrl === '/downloads/SHA256SUMS.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`${'0'.repeat(64)}  ${dmgName}\n`);
      return;
    }
    if (reqUrl === `/downloads/${dmgName}`) {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
      res.end(fakeDmgBytes);
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const installScript = path.join(REPO_ROOT, 'momoyu-web/static/install.sh');

  const dirTampered = path.join(sandbox, 'apps-tampered');
  const resTampered = await runCommandAsync('sh', [installScript], {
    env: {
      ...process.env,
      MOMOYU_BASE_URL: baseUrl,
      MOMOYU_INSTALL_DIR: dirTampered,
      MOMOYU_NO_LAUNCH: '1',
      MOMOYU_SKIP_TELEMETRY: '1',
    },
  });
  assert.notEqual(resTampered.status, 0, 'SHA-256 不匹配时 install.sh 必须返回非 0 退出码');
  assert.match(resTampered.stderr, /SHA-256 verification failed/i);
  assert.equal(fs.existsSync(path.join(dirTampered, 'Momoyu.app')), false, '哈希失败绝不能落盘安装');
});

test('install.sh 本地 mock HTTP + 真实 DMG/codesign 沙盒端到端测试（无签名拦截/安装/幂等/埋点）', async (t) => {
  if (process.platform !== 'darwin') {
    t.skip('仅在 macOS 上运行 hdiutil + codesign 沙盒端到端测试');
    return;
  }

  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'momoyu-install-sh-test-'));
  t.after(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  const version = '0.6.7';
  const dmgName = `Momoyu_${version}_macos.dmg`;

  function buildTestDmg(label, { signed }) {
    const srcDir = path.join(sandbox, `src-${label}`);
    const appDir = path.join(srcDir, 'Momoyu.app');
    const contentsDir = path.join(appDir, 'Contents');
    const macOsDir = path.join(contentsDir, 'MacOS');
    fs.mkdirSync(macOsDir, { recursive: true });
    fs.writeFileSync(
      path.join(contentsDir, 'Info.plist'),
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>Momoyu</string>
  <key>CFBundleIdentifier</key>
  <string>site.dianmm.momoyu.test</string>
  <key>CFBundleName</key>
  <string>Momoyu</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${version}</string>
</dict>
</plist>
`,
    );
    const binPath = path.join(macOsDir, 'Momoyu');
    fs.writeFileSync(binPath, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    if (signed) {
      execFileSync('codesign', ['--force', '--deep', '--sign', '-', appDir], { stdio: 'pipe' });
    }
    const dmgPath = path.join(sandbox, `${label}.dmg`);
    execFileSync(
      'hdiutil',
      ['create', '-volname', 'Momoyu', '-srcfolder', srcDir, '-ov', '-format', 'UDZO', dmgPath],
      { stdio: 'pipe' },
    );
    const bytes = fs.readFileSync(dmgPath);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    return { dmgPath, bytes, sha256 };
  }

  const validDmg = buildTestDmg('valid', { signed: true });
  const unsignedDmg = buildTestDmg('unsigned', { signed: false });

  let mode = 'tampered_hash';
  let dmgDownloads = 0;
  const analyticsRequests = [];

  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];
    if (req.method === 'POST' && reqUrl === '/analytics/web') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        analyticsRequests.push({
          origin: req.headers.origin,
          body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, accepted: 1 }));
      });
      return;
    }
    if (reqUrl === '/releases/latest.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ tag_name: `v${version}`, assets: [] }));
      return;
    }
    if (reqUrl === '/downloads/SHA256SUMS.txt') {
      const sha =
        mode === 'tampered_hash'
          ? '0'.repeat(64)
          : mode === 'unsigned_app'
            ? unsignedDmg.sha256
            : validDmg.sha256;
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`${sha}  ${dmgName}\n`);
      return;
    }
    if (reqUrl === `/downloads/${dmgName}`) {
      dmgDownloads += 1;
      const body = mode === 'unsigned_app' ? unsignedDmg.bytes : validDmg.bytes;
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length });
      res.end(body);
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  const installScript = path.join(REPO_ROOT, 'momoyu-web/static/install.sh');

  // Case 1: SHA-256 篡改必须非 0 拒绝安装
  mode = 'tampered_hash';
  const dirTampered = path.join(sandbox, 'apps-tampered');
  const resTampered = await runCommandAsync('sh', [installScript], {
    env: {
      ...process.env,
      MOMOYU_BASE_URL: baseUrl,
      MOMOYU_INSTALL_DIR: dirTampered,
      MOMOYU_NO_LAUNCH: '1',
      MOMOYU_SKIP_TELEMETRY: '1',
    },
  });
  assert.notEqual(resTampered.status, 0, 'SHA-256 不匹配时 install.sh 必须返回非 0 退出码');
  assert.match(resTampered.stderr, /SHA-256 verification failed/i);
  assert.equal(fs.existsSync(path.join(dirTampered, 'Momoyu.app')), false, '哈希失败绝不能落盘安装');

  // Case 2: SHA-256 正确但应用未签名必须被 codesign 拦截
  mode = 'unsigned_app';
  const dirUnsigned = path.join(sandbox, 'apps-unsigned');
  const resUnsigned = await runCommandAsync('sh', [installScript], {
    env: {
      ...process.env,
      MOMOYU_BASE_URL: baseUrl,
      MOMOYU_INSTALL_DIR: dirUnsigned,
      MOMOYU_NO_LAUNCH: '1',
      MOMOYU_SKIP_TELEMETRY: '1',
    },
  });
  assert.notEqual(resUnsigned.status, 0, '未签名应用必须被 codesign 校验拒绝');
  assert.match(resUnsigned.stderr, /Code signature verification failed/i);
  assert.equal(fs.existsSync(path.join(dirUnsigned, 'Momoyu.app')), false, '验签失败绝不能落盘安装');

  // Case 3: 哈希匹配 + 合法签名 -> 完整安装成功并上报匿名统计
  mode = 'valid';
  dmgDownloads = 0;
  const dirValid = path.join(sandbox, 'apps-valid');
  const resValid = await runCommandAsync('sh', [installScript], {
    env: {
      ...process.env,
      MOMOYU_BASE_URL: baseUrl,
      MOMOYU_INSTALL_DIR: dirValid,
      MOMOYU_NO_LAUNCH: '1',
      MOMOYU_SKIP_TELEMETRY: '0',
      MOMOYU_ANALYTICS_URL: `${baseUrl}/analytics/web`,
    },
  });
  assert.equal(resValid.status, 0, `合法安装应成功: stdout=${resValid.stdout}\nstderr=${resValid.stderr}`);
  const installedApp = path.join(dirValid, 'Momoyu.app');
  assert.ok(fs.existsSync(installedApp), '安装后应存在 Momoyu.app');
  const installedVer = execFileSync(
    '/usr/libexec/PlistBuddy',
    ['-c', 'Print :CFBundleShortVersionString', path.join(installedApp, 'Contents/Info.plist')],
    { encoding: 'utf8' },
  ).trim();
  assert.equal(installedVer, version);
  assert.equal(dmgDownloads, 1);

  assert.equal(analyticsRequests.length, 1, '安装成功应上报 1 条匿名统计');
  assert.equal(analyticsRequests[0].origin, 'https://lingjidan.cn');
  const telemetry = analyticsRequests[0].body;
  assert.match(telemetry.anonId, /^[a-zA-Z0-9_-]{8,64}$/);
  assert.equal(telemetry.platform, 'web_desktop');
  assert.equal(telemetry.events[0].name, 'web_download_click');
  assert.equal(telemetry.events[0].props.target, 'ai_install_sh');
  assert.equal(telemetry.events[0].props.placement, 'ai_agent');

  // Case 4: 幂等二次运行直接识别已装最新版，不再重复下载 DMG
  const resIdem = await runCommandAsync('sh', [installScript], {
    env: {
      ...process.env,
      MOMOYU_BASE_URL: baseUrl,
      MOMOYU_INSTALL_DIR: dirValid,
      MOMOYU_NO_LAUNCH: '1',
      MOMOYU_SKIP_TELEMETRY: '1',
    },
  });
  assert.equal(resIdem.status, 0, `幂等重跑应返回 0: ${resIdem.stderr}`);
  assert.match(resIdem.stdout, /already installed and verified/i);
  assert.equal(dmgDownloads, 1, '已安装最新版时不应重复下载 DMG');
});

test('edgeone.json 实时校验与 UTF-8 头、robots.txt AI 爬虫放行、首页胶囊与埋点白名单全合规', async () => {
  // 1. edgeone.json
  const edgeone = JSON.parse(read('momoyu-web/static/edgeone.json'));
  const headersMap = new Map(edgeone.headers.map((r) => [r.source, r.headers || []]));
  const cachesMap = new Map(edgeone.caches.map((r) => [r.source, r]));

  for (const src of ['/llms.txt', '/llms-full.txt', '/ai-install.md', '/install.sh', '/install.ps1']) {
    const hdrs = headersMap.get(src);
    assert.ok(hdrs, `edgeone.json headers 缺少 ${src}`);
    const cc = hdrs.find((h) => h.key.toLowerCase() === 'cache-control')?.value || '';
    const ct = hdrs.find((h) => h.key.toLowerCase() === 'content-type')?.value || '';
    assert.match(cc, /must-revalidate/, `${src} 应配置实时校验 Cache-Control`);
    assert.match(ct, /charset=utf-8/i, `${src} 应显式声明 UTF-8 Content-Type`);
    assert.equal(cachesMap.get(src)?.cacheTtl, 0, `${src} 应设置 cacheTtl: 0`);
  }

  // 2. robots.txt AI 爬虫放行且保持后台 Disallow
  const robots = read('momoyu-web/static/robots.txt');
  for (const bot of [
    'Bytespider',
    'GPTBot',
    'OAI-SearchBot',
    'ClaudeBot',
    'PerplexityBot',
    'Google-Extended',
  ]) {
    assert.match(
      robots,
      new RegExp(`User-agent:\\s*${bot}\\r?\\nAllow:\\s*/\\r?\\nDisallow:\\s*/join-admin/`),
      `robots.txt 应放行 ${bot} 并保护 /join-admin/`,
    );
  }
  assert.match(robots, /User-agent:\s*\*\r?\nAllow:\s*\/\r?\nDisallow:\s*\/join-admin\//);
  assert.match(robots, /Sitemap:\s*https:\/\/lingjidan\.cn\/sitemap\.xml/);

  // 2b. sitemap.xml 主域名统一对齐 https://lingjidan.cn
  const sitemapXml = read('momoyu-web/static/sitemap.xml');
  assert.ok(sitemapXml.includes('<loc>https://lingjidan.cn/</loc>'), 'sitemap.xml 缺少主站 https://lingjidan.cn/');
  assert.ok(sitemapXml.includes('<loc>https://lingjidan.cn/desktop-pet-guide/</loc>'), 'sitemap.xml 缺少 /desktop-pet-guide/');
  assert.doesNotMatch(sitemapXml, /https:\/\/momoyu\.dianmm\.site\//, 'sitemap.xml 不应残留旧主域名');

  // 2c. README / 官网 / SEO / llms.txt / PRIVACY 交叉事实口径一致（v0.6.8 MiB 包体积 + M4 Pro 双口径 CPU + 防同名声明 + 零禁词）
  const readmeMd = read('README.md');
  const privacyMd = read('PRIVACY.md');
  const privacyHtml = read('momoyu-web/privacy/index.html');
  const guideHtml = read('momoyu-web/desktop-pet-guide/index.html');
  const macGuideHtml = read('momoyu-web/mac-desktop-cat/index.html');
  const llmsTxt = read('momoyu-web/static/llms.txt');
  const llmsFull = read('momoyu-web/static/llms-full.txt');
  const antiImpersonation =
    '本项目唯一官方主站为 lingjidan.cn，唯一开源仓库为 github.com/Baymaxxx/momoyu-pet，未接入 Google Analytics（gtag）等任何第三方统计 SDK，与「悦嘉科技」及市面上同名计时器、动态壁纸软件无任何关联。';
  assert.ok(privacyMd.includes('2026-12-28') && privacyMd.includes(antiImpersonation), 'PRIVACY.md 应包含 2026-12-28 与防同名串源声明');
  assert.ok(privacyHtml.includes('2026-12-28') && privacyHtml.includes(antiImpersonation), 'privacy/index.html 应包含 2026-12-28 与防同名串源声明');
  for (const re of BANNED_PATTERNS) {
    assert.doesNotMatch(readmeMd, re, `README.md 命中禁词规则: ${re}`);
  }
  for (const token of [
    'v0.6.8',
    '23.77 MiB',
    '23.8 MB',
    '9.98 MiB',
    '9.96 MiB',
    '10.0 MB',
    '2.4%',
    '8.55%',
    '触控板呼噜微震',
    'Claude Code / Cursor / Codex',
    'https://lingjidan.cn/',
    'https://lingjidan.cn/ai-install.md',
    'curl -fsSL https://lingjidan.cn/install.sh | sh',
    'irm https://lingjidan.cn/install.ps1 | iex',
    'brew install --cask Baymaxxx/tap/momoyu',
    '9MWJ1R4VJP6S',
    'https://apps.microsoft.com/detail/9MWJ1R4VJP6S',
    'ms-windows-store://pdp/?productid=9MWJ1R4VJP6S',
    'winget install 9MWJ1R4VJP6S',
    'scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu',
    'scoop install momoyu/momoyu',
    'MomoyuStudio.Momoyu',
    '#519476',
    '0RDCKDPR7LXF',
  ]) {
    assert.ok(readmeMd.includes(token), `README.md 缺少口径锚点: ${token}`);
  }
  assert.match(readmeMd, /MomoyuStudio\.Momoyu[^\n]*(?:待合并|复核)/, 'README.md 必须保留社区源 MomoyuStudio.Momoyu 待合并口径');
  assert.match(readmeMd, /0RDCKDPR7LXF[^\n]*审核中/, 'README.md 必须保留 Edge 扩展审核中口径');
  assert.doesNotMatch(readmeMd, /v0\.4\.0|4\.5 MB|6\.8 MB|23\.6 MB|9\.9 MB|24\.9 MB/, 'README.md 不应残留历史旧体积口径');
  for (const [label, text] of [
    ['llms.txt', llmsTxt],
    ['llms-full.txt', llmsFull],
    ['desktop-pet-guide', guideHtml],
  ]) {
    assert.ok(text.includes('2.4%') && text.includes('8.55%'), `${label} 应包含 M4 Pro 主进程 2.4% 与合计 8.55% CPU 口径`);
    assert.ok(text.includes('23.77 MiB') && text.includes('23.8 MB') && text.includes('10.0 MB'), `${label} 应包含 v0.6.8 真实 MiB 包体积（23.77 MiB / 23.8 MB / 10.0 MB）`);
    assert.doesNotMatch(text, /16\.2\s*MB|6\.9\s*MB|23\.6\s*MB|9\.9\s*MB|24\.9\s*MB/, `${label} 不应残留旧体积或十进制混写`);
  }
  assert.ok(llmsTxt.includes('单机桌角常驻 1 只主猫免费切换，跨屏串门时 2 只猫同框'), 'llms.txt 应明确单机 1 只主猫/串门 2 只猫边界');
  assert.ok(llmsTxt.includes('Claude Code / Cursor / Codex'), 'llms.txt 应补充 v0.6.8 百宝箱状态联动');
  assert.ok(llmsFull.includes('并非 3 只主猫同时蹲在桌角'), 'llms-full.txt FAQ 应明确非 3 猫同框边界');
  assert.ok(llmsFull.includes('纯结构化穿搭配方展示页，非开放发帖论坛'), 'llms-full.txt 应注明猫猫广场形态');
  assert.ok(macGuideHtml.includes('23.8 MB') && macGuideHtml.includes('23.77 MiB') && macGuideHtml.includes('10.0 MB'), 'mac-desktop-cat 应同步 v0.6.8 包体积');
  assert.doesNotMatch(macGuideHtml, /16\.2\s*MB|6\.9\s*MB|23\.6\s*MB|9\.9\s*MB|24\.9\s*MB/, 'mac-desktop-cat 不应残留旧体积');

  // 3. 官网 #get AI 代装胶囊（双端可见）与埋点 + 最新体积 + og:url 对齐 lingjidan.cn
  const indexHtml = read('momoyu-web/index.html');
  const mainTs = read('src/landing-v2/main.ts');
  assert.ok(indexHtml.includes('约 23.8 MB') && indexHtml.includes('约 10.0 MB'), 'index.html 应使用 v0.6.8 真实体积');
  assert.doesNotMatch(indexHtml, /16\.2\s*MB|6\.9\s*MB|23\.6\s*MB|9\.9\s*MB|24\.9\s*MB/, 'index.html 不应残留旧体积');
  assert.match(indexHtml, /<link\s+rel="canonical"\s+href="https:\/\/lingjidan\.cn\/"\s*\/>/);
  assert.match(indexHtml, /<meta\s+property="og:url"\s+content="https:\/\/lingjidan\.cn\/"\s*\/>/);
  assert.ok(!mainTs.includes('6.9 MB'), 'main.ts 不应残留旧体积 6.9 MB');
  assert.match(indexHtml, /id="aiAdoptRow"/);
  assert.match(indexHtml, /id="aiAdoptCopy"/);
  assert.ok(indexHtml.includes('AI 助手一键领养 · 免手动安装'));
  assert.ok(indexHtml.includes('豆包电脑版') && indexHtml.includes('WorkBuddy'));
  assert.ok(indexHtml.includes('复制 AI 领养口令'));
  assert.ok(indexHtml.includes(AI_ADOPT_PROMPT));
  assert.match(mainTs, /trackHomeDownload\('ai_prompt_copy',\s*'footer'\)/);
  assert.ok(mainTs.includes('已复制 AI 领养口令，贴给豆包电脑版或 WorkBuddy 即可自动安装'));
  assert.doesNotMatch(mainTs, /aiAdoptRow\.hidden\s*=\s*true/, '手机端也应保留 AI 代装领养推荐卡');

  // 4. webAnalytics.ts classifyDownloadTarget 白名单校验
  const { outputFiles } = await esbuild({
    entryPoints: [path.join(REPO_ROOT, 'src/analytics/webAnalytics.ts')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
  });
  const mod = await import(
    'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'),
  );
  assert.equal(mod.classifyDownloadTarget('https://lingjidan.cn/ai-install.md'), 'ai_prompt_copy');
  assert.equal(mod.classifyDownloadTarget('ai_prompt_copy'), 'ai_prompt_copy');
  assert.equal(mod.classifyDownloadTarget('https://lingjidan.cn/install.sh'), 'ai_install_sh');
  assert.equal(mod.classifyDownloadTarget('ai_install_sh'), 'ai_install_sh');
  assert.equal(mod.classifyDownloadTarget('https://lingjidan.cn/install.ps1'), 'ai_install_ps1');
  assert.equal(mod.classifyDownloadTarget('ai_install_ps1'), 'ai_install_ps1');
  assert.equal(mod.classifyDownloadTarget('https://apps.microsoft.com/detail/9MWJ1R4VJP6S'), 'ms_store');
  assert.equal(mod.classifyDownloadTarget('ms-windows-store://pdp/?productid=9MWJ1R4VJP6S'), 'ms_store');
  assert.equal(mod.classifyDownloadTarget('winget install 9MWJ1R4VJP6S'), 'winget_store_copy');
  assert.equal(
    mod.classifyDownloadTarget('scoop bucket add momoyu https://github.com/Baymaxxx/scoop-momoyu && scoop install momoyu/momoyu'),
    'scoop_copy',
  );
});
