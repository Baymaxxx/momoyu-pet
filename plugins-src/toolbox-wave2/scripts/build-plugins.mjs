#!/usr/bin/env node
/**
 * 摸摸鱼第 2 波免费工具构建与包体门禁校验脚本（零新增第三方依赖）
 * - 百宝箱 Layer C 仅打包：workday-money-drawer (#6) 与 room-layout-sim (#4 轻量速测)
 *   严禁打包字帖 (#14) 与简历 (#15) 进入 344px 桌宠百宝箱！
 * - 官网 /tools/ 共享懒加载引擎：salary / room / copybook / resume
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const workspaceRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const repoRoot = path.resolve(workspaceRoot, '..', '..');
const require = createRequire(path.join(repoRoot, 'package.json'));
const esbuild = require('esbuild');

// 严格双载体分流：仅 #6 与 #4 轻量速测进入百宝箱 Layer C
const PLUGINS = [
  {
    id: 'workday-money-drawer',
    entry: path.join(workspaceRoot, 'src', 'workday-money-drawer', 'plugin.js'),
    maxTarGzBytes: 150 * 1024,
  },
  {
    id: 'room-layout-sim',
    entry: path.join(workspaceRoot, 'src', 'room-layout-sim', 'plugin.js'),
    maxTarGzBytes: 150 * 1024,
  },
];

function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function measureTarGz(pluginDir, id) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `momoyu-w2-${id}-`));
  try {
    const tarPath = path.join(tmpDir, `plugin-${id}.tar.gz`);
    execFileSync('tar', ['--format=ustar', '-czf', tarPath, '-C', pluginDir, '.'], {
      env: { ...process.env, COPYFILE_DISABLE: '1' },
      stdio: 'pipe',
    });
    const bytes = fs.readFileSync(tarPath);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    return { tarGzBytes: bytes.length, sha256 };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function run() {
  const report = {
    builtAt: new Date().toISOString(),
    thirdPartyDependencies: 0,
    plugins: [],
    webEngines: [],
  };

  for (const spec of PLUGINS) {
    const outDir = path.join(repoRoot, 'plugins-src', spec.id);
    cleanDir(outDir);
    const outFile = path.join(outDir, 'index.js');

    await esbuild.build({
      entryPoints: [spec.entry],
      outfile: outFile,
      bundle: true,
      format: 'esm',
      platform: 'browser',
      target: ['es2020', 'safari14', 'chrome90'],
      minify: true,
      legalComments: 'none',
    });

    const rawBytes = fs.statSync(outFile).size;
    const { tarGzBytes, sha256 } = measureTarGz(outDir, spec.id);
    const pass = tarGzBytes < spec.maxTarGzBytes;

    report.plugins.push({
      id: spec.id,
      rawBytes,
      rawKiB: Number((rawBytes / 1024).toFixed(2)),
      tarGzBytes,
      tarGzKiB: Number((tarGzBytes / 1024).toFixed(2)),
      budgetKiB: Math.round(spec.maxTarGzBytes / 1024),
      sha256: sha256.slice(0, 16),
      status: pass ? 'PASS' : 'FAIL',
    });

    console.log(
      `[${pass ? 'PASS' : 'FAIL'}] ${spec.id}: raw=${(rawBytes / 1024).toFixed(2)} KiB, tar.gz=${(tarGzBytes / 1024).toFixed(2)} KiB (budget < ${Math.round(spec.maxTarGzBytes / 1024)} KiB)`,
    );
    if (!pass) {
      throw new Error(`插件 ${spec.id} 超出包体预算：${tarGzBytes} >= ${spec.maxTarGzBytes}`);
    }
  }

  const toolsOutDir = path.join(repoRoot, 'src', 'tools');
  fs.mkdirSync(toolsOutDir, { recursive: true });
  const webEntries = [
    { name: 'salaryEngine.bundle.js', entry: path.join(workspaceRoot, 'src', 'web-salary-engine.js') },
    { name: 'roomEngine.bundle.js', entry: path.join(workspaceRoot, 'src', 'web-room-engine.js') },
    { name: 'copybookEngine.bundle.js', entry: path.join(workspaceRoot, 'src', 'web-copybook-engine.js') },
    { name: 'resumeEngine.bundle.js', entry: path.join(workspaceRoot, 'src', 'web-resume-engine.js') },
  ];

  for (const web of webEntries) {
    const outFile = path.join(toolsOutDir, web.name);
    await esbuild.build({
      entryPoints: [web.entry],
      outfile: outFile,
      bundle: true,
      format: 'esm',
      platform: 'browser',
      target: ['es2020', 'safari14', 'chrome90'],
      minify: true,
      legalComments: 'none',
    });
    const rawBytes = fs.statSync(outFile).size;
    report.webEngines.push({
      file: `src/tools/${web.name}`,
      rawBytes,
      rawKiB: Number((rawBytes / 1024).toFixed(2)),
    });
    console.log(`[OK] web engine src/tools/${web.name}: ${(rawBytes / 1024).toFixed(2)} KiB`);
  }

  const reportPath = path.join(workspaceRoot, 'bundle-size-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(`[DONE] 第 2 波包体报告已写入 ${reportPath}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
