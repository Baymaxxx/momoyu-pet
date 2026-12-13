#!/usr/bin/env node
/**
 * 摸摸鱼百宝箱 P0 依赖 License 严格合规扫描器
 *
 * 规则（对接 AGENTS.md MIT 开源与 SignPath 签名红线）：
 * 1. 遍历 package-lock.json 与 node_modules 全量一级 + 二级 + N 级传递依赖；
 * 2. 仅允许白名单宽松协议：MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Zlib / CC0-1.0 / Unlicense；
 * 3. 强拦截任何 GPL / AGPL / LGPL / SSPL / BUSL / MPL / 未知协议，并核对每个包根目录 LICENSE 文件；
 * 4. 产出 Markdown + JSON 审计报告；出现任何违规直接以非 0 退出码阻断构建。
 */
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const lockPath = path.join(rootDir, 'package-lock.json');
const nmDir = path.join(rootDir, 'node_modules');
const outJsonPath = path.join(rootDir, 'license-audit-report.json');

const ALLOWED_TOKENS = new Set([
  'MIT',
  'APACHE-2.0',
  'BSD-2-CLAUSE',
  'BSD-3-CLAUSE',
  'ISC',
  '0BSD',
  'ZLIB',
  'CC0-1.0',
  'UNLICENSE',
]);

const FORBIDDEN_RE = /\b(A?GPL|LGPL|SSPL|BUSL|CPAL|EUPL|CC-BY-SA|MPL-2\.0)\b/i;

function isAllowedSpdx(rawLicense) {
  if (!rawLicense || typeof rawLicense !== 'string') return false;
  if (FORBIDDEN_RE.test(rawLicense)) return false;
  const cleaned = rawLicense
    .replace(/[()]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (cleaned.length === 0) return false;
  let sawLicenseToken = false;
  for (const tok of cleaned) {
    const upper = tok.toUpperCase();
    if (upper === 'AND' || upper === 'OR' || upper === 'WITH') continue;
    if (!ALLOWED_TOKENS.has(upper)) return false;
    sawLicenseToken = true;
  }
  return sawLicenseToken;
}

function readPackageJson(pkgDir) {
  const p = path.join(pkgDir, 'package.json');
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function inspectLicenseFile(pkgDir) {
  if (!fs.existsSync(pkgDir)) return { file: null, copyleftHits: [] };
  const entries = fs.readdirSync(pkgDir);
  const licFile = entries.find((f) => /^(license|licence|copying)(\..+)?$/i.test(f));
  if (!licFile) return { file: null, copyleftHits: [] };
  const text = fs.readFileSync(path.join(pkgDir, licFile), 'utf8');
  const hits = [];
  for (const line of text.split(/\r?\n/)) {
    if (/\b(GNU\s+GENERAL\s+PUBLIC\s+LICENSE|AFFERO\s+GENERAL\s+PUBLIC|GNU\s+LESSER\s+GENERAL\s+PUBLIC|AGPL|GPLv[23]|LGPLv)/i.test(line)) {
      hits.push(line.trim().slice(0, 140));
    }
  }
  return { file: licFile, copyleftHits: hits };
}

function normalizeLicenseField(pkg) {
  if (!pkg) return '';
  if (typeof pkg.license === 'string') return pkg.license.trim();
  if (pkg.license && typeof pkg.license.type === 'string') return pkg.license.type.trim();
  if (Array.isArray(pkg.licenses)) {
    return pkg.licenses.map((l) => (typeof l === 'string' ? l : l?.type || '')).filter(Boolean).join(' OR ');
  }
  return '';
}

function run() {
  if (!fs.existsSync(lockPath)) {
    console.error(`[FAIL] 缺少 ${lockPath}，请先执行 npm install`);
    process.exit(1);
  }
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  const rootPkg = readPackageJson(rootDir);
  const directDeps = new Set([
    ...Object.keys(rootPkg?.dependencies || {}),
    ...Object.keys(rootPkg?.devDependencies || {}),
  ]);

  const records = [];
  const failures = [];

  for (const [lockKey, meta] of Object.entries(lock.packages || {})) {
    if (!lockKey) continue; // root package itself
    const pkgDir = path.join(rootDir, lockKey);
    const pkgJson = readPackageJson(pkgDir);
    const name = pkgJson?.name || lockKey.replace(/^.*node_modules\//, '');
    const version = pkgJson?.version || meta.version || 'unknown';
    const license = normalizeLicenseField(pkgJson) || String(meta.license || '').trim();
    const depth = (lockKey.match(/node_modules\//g) || []).length;
    const isDirect = depth === 1 && directDeps.has(name);
    const licInfo = inspectLicenseFile(pkgDir);

    const spdxOk = isAllowedSpdx(license);
    const fileOk = licInfo.copyleftHits.length === 0;
    const ok = spdxOk && fileOk;

    const rec = {
      name,
      version,
      tier: isDirect ? '一级直接依赖' : `传递依赖(depth=${depth})`,
      license: license || '(MISSING)',
      licenseFile: licInfo.file || '(none)',
      copyleftHits: licInfo.copyleftHits,
      status: ok ? 'PASS' : 'FAIL',
      path: lockKey,
    };
    records.push(rec);
    if (!ok) {
      failures.push(rec);
    }
  }

  // Also scan actual node_modules directories in case anything isn't in lockfile
  const visitedPaths = new Set(records.map((r) => path.resolve(rootDir, r.path)));
  function walkNodeModules(dir, depth = 1) {
    if (!fs.existsSync(dir)) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.name.startsWith('@')) {
        for (const sub of fs.readdirSync(full, { withFileTypes: true })) {
          if (!sub.isDirectory()) continue;
          checkFsPkg(path.join(full, sub.name), depth);
        }
      } else {
        checkFsPkg(full, depth);
      }
    }
  }
  function checkFsPkg(pkgDir, depth) {
    const abs = path.resolve(pkgDir);
    if (!visitedPaths.has(abs)) {
      const pkgJson = readPackageJson(pkgDir);
      if (pkgJson) {
        const license = normalizeLicenseField(pkgJson);
        const licInfo = inspectLicenseFile(pkgDir);
        const ok = isAllowedSpdx(license) && licInfo.copyleftHits.length === 0;
        const rec = {
          name: pkgJson.name || path.basename(pkgDir),
          version: pkgJson.version || 'unknown',
          tier: `磁盘补充扫描(depth=${depth})`,
          license: license || '(MISSING)',
          licenseFile: licInfo.file || '(none)',
          copyleftHits: licInfo.copyleftHits,
          status: ok ? 'PASS' : 'FAIL',
          path: path.relative(rootDir, pkgDir),
        };
        records.push(rec);
        if (!ok) failures.push(rec);
      }
    }
    const nested = path.join(pkgDir, 'node_modules');
    if (fs.existsSync(nested)) walkNodeModules(nested, depth + 1);
  }
  walkNodeModules(nmDir, 1);

  records.sort((a, b) => a.tier.localeCompare(b.tier) || a.name.localeCompare(b.name));

  const report = {
    auditedAt: new Date().toISOString(),
    workspace: rootDir,
    totalPackages: records.length,
    passed: records.filter((r) => r.status === 'PASS').length,
    failed: failures.length,
    gplAgplCount: failures.filter((r) => FORBIDDEN_RE.test(r.license) || r.copyleftHits.length > 0).length,
    allowedSpdx: Array.from(ALLOWED_TOKENS),
    packages: records,
  };
  fs.writeFileSync(outJsonPath, JSON.stringify(report, null, 2) + '\n');

  console.log(`\n=== 摸摸鱼百宝箱 P0 依赖 License 严审报告 ===`);
  console.log(`扫描总数：${report.totalPackages} 个包（含全部一级 + 多级传递依赖）`);
  console.log(`合规通过：${report.passed} / ${report.totalPackages} | 违规：${report.failed} | GPL/AGPL 污染：${report.gplAgplCount}\n`);
  console.log('| 包名 | 版本 | 层级 | SPDX License | LICENSE 文件 | 结论 |');
  console.log('| --- | --- | --- | --- | --- | --- |');
  for (const r of records) {
    console.log(`| ${r.name} | ${r.version} | ${r.tier} | ${r.license} | ${r.licenseFile} | ${r.status} |`);
  }
  console.log(`\nJSON 报告已落盘：${outJsonPath}`);

  if (failures.length > 0) {
    console.error('\n[FAIL] 存在未通过 License 合规白名单的依赖：');
    for (const f of failures) {
      console.error(` - ${f.name}@${f.version}: license="${f.license}", copyleftHits=${JSON.stringify(f.copyleftHits)}`);
    }
    process.exit(1);
  }
  console.log('\n[PASS] 0 GPL/AGPL 污染，全部直接与传递依赖 100% 符合 MIT/Apache-2.0/BSD/ISC/0BSD/Zlib 白名单！');
}

run();
