#!/usr/bin/env node
/**
 * 《合成大摸鱼小游戏》V1.0 软著鉴别源代码自动抽取脚本
 * - 自动扫描 src/play-merge-cat/core/ 与 wechat-game/（排除第三方依赖、README 与生成产物）
 * - 清理空白行与非必要注释行，保留真实可运行源码
 * - 严格按中国版权保护中心每页 50 行规则抽取前 30 页（1500 行）+ 后 30 页（1500 行）
 *   （若总有效代码不足 3000 行，则完整输出全部代码并明确标注总行数与总页数）
 * - 同时输出纯文本 .txt 与带标准页眉/页码/分页符、可直接打印为 PDF 的 .html
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const outDir = path.join(__dirname, 'generated');
fs.mkdirSync(outDir, { recursive: true });

const SOFTWARE_HEADER = '《合成大摸鱼小游戏》V1.0';
const LINES_PER_PAGE = 50;
const HALF_PAGES = 30;
const MAX_EXTRACT_LINES = LINES_PER_PAGE * HALF_PAGES * 2; // 3000 行（60 页）

const SCAN_ROOTS = [
  path.join(repoRoot, 'src/play-merge-cat/core'),
  path.join(repoRoot, 'wechat-game'),
];

const INCLUDE_EXTS = new Set(['.ts', '.js', '.json']);
const EXCLUDE_DIRS = new Set(['dist-core', 'assets', 'node_modules', '.git']);
const EXCLUDE_FILES = new Set(['README.md', 'package.json', 'project.config.json']);

function collectFiles(dir, list = []) {
  if (!fs.existsSync(dir)) return list;
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (EXCLUDE_DIRS.has(ent.name)) continue;
      collectFiles(full, list);
    } else if (ent.isFile()) {
      if (EXCLUDE_FILES.has(ent.name)) continue;
      const ext = path.extname(ent.name).toLowerCase();
      if (INCLUDE_EXTS.has(ext)) {
        list.push(full);
      }
    }
  }
  return list;
}

/** 清理多行注释、纯单行注释和空行，保留有效源码行 */
function stripCommentsAndEmptyLines(content, ext) {
  let cleaned = content;
  if (ext === '.ts' || ext === '.js') {
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\//g, '');
  }
  const rawLines = cleaned.split(/\r?\n/);
  const kept = [];
  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if ((ext === '.ts' || ext === '.js') && trimmed.startsWith('//')) continue;
    kept.push(raw.replace(/\t/g, '  '));
  }
  return kept;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const files = [];
for (const root of SCAN_ROOTS) {
  collectFiles(root, files);
}

// 排序确保 wechat-game/game.js 位于最后，以真实主循环代码自然收尾
files.sort((a, b) => {
  const relA = path.relative(repoRoot, a).replace(/\\/g, '/');
  const relB = path.relative(repoRoot, b).replace(/\\/g, '/');
  if (relA === 'wechat-game/game.js') return 1;
  if (relB === 'wechat-game/game.js') return -1;
  return relA.localeCompare(relB);
});

const allLines = [];
const fileStats = [];
for (const file of files) {
  const rel = path.relative(repoRoot, file).replace(/\\/g, '/');
  const ext = path.extname(file).toLowerCase();
  const content = fs.readFileSync(file, 'utf8');
  const lines = stripCommentsAndEmptyLines(content, ext);
  fileStats.push({ file: rel, lines: lines.length });
  allLines.push(...lines);
}

const totalValidLines = allLines.length;
const totalPagesRaw = Math.ceil(totalValidLines / LINES_PER_PAGE);
let selectedLines = allLines;
let modeNote = '';

if (totalValidLines > MAX_EXTRACT_LINES) {
  const firstHalf = allLines.slice(0, LINES_PER_PAGE * HALF_PAGES);
  const secondHalf = allLines.slice(totalValidLines - LINES_PER_PAGE * HALF_PAGES);
  selectedLines = [...firstHalf, ...secondHalf];
  modeNote = `源码总有效行数 ${totalValidLines} 行（超过 3000 行），已按软著规范精准抽取前 30 页（1500 行）+ 后 30 页（1500 行），共 60 页。`;
} else {
  modeNote = `源码总有效行数 ${totalValidLines} 行（不足 3000 行），已按软著规范完整输出全部 ${totalValidLines} 行代码，共 ${totalPagesRaw} 页（每页 ${LINES_PER_PAGE} 行）。`;
}

// 按每页 50 行分页
const pages = [];
for (let i = 0; i < selectedLines.length; i += LINES_PER_PAGE) {
  pages.push(selectedLines.slice(i, i + LINES_PER_PAGE));
}

// 1. 输出纯文本版本 (.txt)
const txtBlocks = [
  `========================================================================`,
  `软件名称：${SOFTWARE_HEADER}`,
  `抽取说明：${modeNote}`,
  `涵盖文件：${fileStats.map((s) => `${s.file}(${s.lines}行)`).join('、')}`,
  `========================================================================`,
  '',
];

pages.forEach((pageLines, idx) => {
  const pageNo = idx + 1;
  txtBlocks.push(`--- ${SOFTWARE_HEADER}    第 ${pageNo} 页 / 共 ${pages.length} 页 ---`);
  pageLines.forEach((line, lineIdx) => {
    const num = String(idx * LINES_PER_PAGE + lineIdx + 1).padStart(4, ' ');
    txtBlocks.push(`${num} | ${line}`);
  });
  txtBlocks.push('');
});

const txtPath = path.join(outDir, 'source-code-60pages.txt');
fs.writeFileSync(txtPath, txtBlocks.join('\n'), 'utf8');

// 2. 输出可直接浏览器打印为 PDF 的标准 A4 HTML 版本 (.html)
const htmlPages = pages
  .map((pageLines, idx) => {
    const pageNo = idx + 1;
    const body = pageLines
      .map((line) => escapeHtml(line))
      .join('\n');
    return `  <section class="page">
    <header class="page-header">
      <span>${escapeHtml(SOFTWARE_HEADER)} 源程序鉴别材料</span>
      <span>第 ${pageNo} 页 / 共 ${pages.length} 页</span>
    </header>
    <pre class="code">${body}</pre>
  </section>`;
  })
  .join('\n');

const htmlDoc = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(SOFTWARE_HEADER)} 鉴别源代码（共 ${pages.length} 页）</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 14mm 14mm 14mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Menlo", "Consolas", "PingFang SC", monospace; color: #111; background: #fff; }
    .meta-banner { padding: 10px 14px; border-bottom: 1px solid #ccc; font-size: 12px; background: #f8f8f8; }
    .page { width: 210mm; min-height: 280mm; margin: 0 auto; padding: 10mm 12mm; page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    .page-header { display: flex; justify-content: space-between; font-size: 10.5pt; font-weight: 700; border-bottom: 1px solid #222; padding-bottom: 4px; margin-bottom: 8px; }
    .code { margin: 0; font-size: 8.5pt; line-height: 1.38; white-space: pre-wrap; word-break: break-all; }
    @media print {
      .meta-banner { display: none; }
      .page { width: auto; min-height: auto; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="meta-banner">${escapeHtml(modeNote)}</div>
${htmlPages}
</body>
</html>
`;

const htmlPath = path.join(outDir, 'source-code-60pages.html');
fs.writeFileSync(htmlPath, htmlDoc, 'utf8');

console.log(`[copyright-source] ${modeNote}`);
console.log(`[copyright-source] Files scanned (${fileStats.length}):`);
for (const s of fileStats) {
  console.log(`  - ${s.file}: ${s.lines} lines`);
}
console.log(`[copyright-source] Output TXT : ${path.relative(repoRoot, txtPath)}`);
console.log(`[copyright-source] Output HTML: ${path.relative(repoRoot, htmlPath)}`);
