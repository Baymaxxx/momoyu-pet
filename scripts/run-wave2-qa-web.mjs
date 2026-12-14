#!/usr/bin/env node
/**
 * 针对第 2 波全部新增与扩容页面逐页运行 personal-qa `qa-web` 4 档视口全检（1440 / 1280 / 344 / 390）：
 * - /tools/          (8 款总览卡墙)
 * - /tools/pdf/      (PDF 工坊独立页)
 * - /tools/salary/   (#6 工位算账小抽屉)
 * - /tools/room/     (#4 租房摆家具模拟器)
 * - /tools/copybook/ (#14 自定义字帖打印工坊)
 * - /tools/resume/   (#15 零水印暖纸简历)
 * - /menu.html       (百宝箱面板)
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const outBase = path.join(repoRoot, '.cache', 'wave2-qa-web');
fs.rmSync(outBase, { recursive: true, force: true });
fs.mkdirSync(outBase, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
};

function serve(rootDir) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let u = decodeURIComponent((req.url || '/').split('?')[0]);
      if (u.endsWith('/')) u += 'index.html';
      const full = path.resolve(rootDir, '.' + u);
      if (!full.startsWith(rootDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port }));
  });
}

const landing = await serve(path.join(repoRoot, 'dist-landing'));
const app = await serve(path.join(repoRoot, 'dist'));

const targets = [
  { name: 'home', url: `http://127.0.0.1:${landing.port}/` },
  { name: 'invite', url: `http://127.0.0.1:${landing.port}/invite/` },
  { name: 'privacy', url: `http://127.0.0.1:${landing.port}/privacy/` },
  { name: 'tools-hub', url: `http://127.0.0.1:${landing.port}/tools/` },
  { name: 'tools-pdf', url: `http://127.0.0.1:${landing.port}/tools/pdf/` },
  { name: 'tools-receipt', url: `http://127.0.0.1:${landing.port}/tools/receipt/` },
  { name: 'tools-card', url: `http://127.0.0.1:${landing.port}/tools/card/` },
  { name: 'tools-salary', url: `http://127.0.0.1:${landing.port}/tools/salary/` },
  { name: 'tools-room', url: `http://127.0.0.1:${landing.port}/tools/room/` },
  { name: 'tools-copybook', url: `http://127.0.0.1:${landing.port}/tools/copybook/` },
  { name: 'tools-resume', url: `http://127.0.0.1:${landing.port}/tools/resume/` },
  { name: 'companion-menu', url: `http://127.0.0.1:${app.port}/menu.html` },
];

const QA_WEB_BIN = process.env.QA_WEB_BIN || 'qa-web';
const summary = [];
let allOk = true;
try {
  for (const t of targets) {
    const dir = path.join(outBase, t.name);
    fs.mkdirSync(dir, { recursive: true });
    // Some qa-web versions exit before a large piped stdout has drained.
    const report = path.join(dir, 'report.json');
    const fd = fs.openSync(report, 'w');
    let exitCode;
    let stderr = '';
    try {
      exitCode = await new Promise((resolve, reject) => {
        const child = spawn(QA_WEB_BIN, [t.url, '--out-dir', dir, '--json'], {
          stdio: ['ignore', fd, 'pipe'], timeout: 90000,
        });
        child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
        child.once('error', reject);
        child.once('close', resolve);
      });
    } finally {
      fs.closeSync(fd);
    }
    const stdout = fs.readFileSync(report, 'utf8');
    const jsonIdx = stdout.indexOf('{');
    if (jsonIdx < 0) {
      console.error(`[FAIL] qa-web ${t.name} 无 JSON 输出 (code=${exitCode}): stderr=${stderr}`);
      allOk = false;
      continue;
    }
    const parsed = JSON.parse(stdout.slice(jsonIdx));
    const item = {
      name: t.name,
      ok: parsed.ok,
      errors: parsed.summary?.errors ?? -1,
      warnings: parsed.summary?.warnings ?? 0,
      viewports: parsed.viewports,
      issues: parsed.issues,
    };
    summary.push(item);
    if (!parsed.ok || exitCode !== 0) allOk = false;
    console.log(
      `[${parsed.ok ? 'PASS' : 'FAIL'}] qa-web ${t.name}: errors=${item.errors}, warnings=${item.warnings}, viewports=${item.viewports?.length}`,
    );
    if (item.issues?.length) {
      for (const iss of item.issues) {
        console.log(`  - [${iss.severity || iss.check}] ${iss.check}: ${iss.detail}`);
      }
    }
  }
  fs.writeFileSync(path.join(outBase, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  if (!allOk) process.exit(1);
} finally {
  landing.server.close();
  app.server.close();
}
