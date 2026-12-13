#!/usr/bin/env node
/**
 * 摸摸鱼第 1 波免费工具（cat-habit-rpg / warm-receipt-maker / warm-card-studio）
 * 独立 Layer C 插件 + 官网 /tools/ 共享引擎打包与包体门禁校验脚本
 *
 * 硬上限校验：
 * - cat-habit-rpg       < 150 KiB (.tar.gz)
 * - warm-receipt-maker  < 150 KiB (.tar.gz)
 * - warm-card-studio    < 180 KiB (.tar.gz)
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

const PLUGINS = [
  {
    id: 'cat-habit-rpg',
    entry: path.join(workspaceRoot, 'src', 'cat-habit-rpg', 'plugin.js'),
    maxTarGzBytes: 150 * 1024,
  },
  {
    id: 'warm-receipt-maker',
    entry: path.join(workspaceRoot, 'src', 'warm-receipt-maker', 'plugin.js'),
    maxTarGzBytes: 150 * 1024,
  },
  {
    id: 'warm-card-studio',
    entry: path.join(workspaceRoot, 'src', 'warm-card-studio', 'plugin.js'),
    maxTarGzBytes: 180 * 1024,
  },
];

function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function measureTarGz(pluginDir, id) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `momoyu-w1-${id}-`));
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

  // Emit shared browser lazy bundles for momoyu-web/tools/
  const toolsOutDir = path.join(repoRoot, 'src', 'tools');
  fs.mkdirSync(toolsOutDir, { recursive: true });
  const webEntries = [
    {
      name: 'receiptEngine.bundle.js',
      entry: path.join(workspaceRoot, 'src', 'web-receipt-engine.js'),
    },
    {
      name: 'cardEngine.bundle.js',
      entry: path.join(workspaceRoot, 'src', 'web-card-engine.js'),
    },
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
  console.log(`[DONE] 包体报告已写入 ${reportPath}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
