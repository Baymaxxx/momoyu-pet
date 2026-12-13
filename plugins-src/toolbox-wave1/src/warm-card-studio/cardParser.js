/**
 * #3 暖纸知识卡片 & 小红书干货排版器（warm-card-studio）解析与分卡引擎
 * 严格对齐 wave1-free-tools-design-spec.md 第 3.1 / 3.2 节：
 * - 开箱默认 100% 自然中文干货示范笔记（《打工人 3 个不花钱提效习惯》）
 * - 零源码符号残留：成图绝不残留 `#`、`*`、`-`、`>`、`` ` `` 等原始符号
 * - 自动解析 `# 封面`、`## 小节`、`--- 分页`、`> 引语`、`- / 1. 列表`、`**重点高亮**`
 * - 单页字数 > 140 预警，支持一键智能拆页
 */

export const CARD_THEMES = [
  {
    id: 'cream',
    label: '奶油暖纸',
    bg: '#FAF6EF',
    soft: '#F2EBE0',
    ink: '#27201B',
    ink2: '#76695E',
    accent: '#E46835',
    accentText: '#B84417',
    markBg: 'rgba(228, 104, 53, 0.24)',
    rule: 'rgba(114, 86, 56, 0.22)',
    dotColor: 'rgba(138, 108, 76, 0.08)',
    swatch: '#FAF6EF',
    isDark: false,
  },
  {
    id: 'obsidian',
    label: '黑曜金句',
    bg: '#141210',
    soft: '#211D19',
    ink: '#FAF6EF',
    ink2: '#A8998C',
    accent: '#F07E4C',
    accentText: '#F07E4C',
    markBg: 'rgba(240, 126, 76, 0.30)',
    rule: 'rgba(255, 228, 198, 0.16)',
    dotColor: 'rgba(255, 228, 198, 0.05)',
    swatch: '#141210',
    isDark: true,
  },
  {
    id: 'bamboo',
    label: '古籍墨竹',
    bg: '#F3F5F0',
    soft: '#E6EBE2',
    ink: '#1C2620',
    ink2: '#5C6B61',
    accent: '#2C8F5D',
    accentText: '#217148',
    markBg: 'rgba(44, 143, 93, 0.22)',
    rule: 'rgba(44, 92, 66, 0.20)',
    dotColor: 'rgba(44, 92, 66, 0.07)',
    swatch: '#E6EBE2',
    isDark: false,
  },
  {
    id: 'terracotta',
    label: '陶土杂志',
    bg: '#F7F1E8',
    soft: '#EFE5D6',
    ink: '#221D1A',
    ink2: '#73645A',
    accent: '#B83B28',
    accentText: '#9E2E1D',
    markBg: 'rgba(184, 59, 40, 0.20)',
    rule: 'rgba(120, 74, 54, 0.22)',
    dotColor: 'rgba(120, 74, 54, 0.08)',
    swatch: '#B83B28',
    isDark: false,
  },
];

export const DEFAULT_DEMO_NOTE = `# 打工人 3 个**不花钱**提效习惯
每天多偷出 1 小时，准点合盖下班

## 01 · 先写收尾，再开干
每天打开电脑前，先用 3 分钟写下今天只要交付哪 **1 件关键产出**。
- 避开一上来就被群消息牵着走
- 把模糊任务拆成 25 分钟能干完的小块
> 真正让人累的不是活多，而是同时开着七件事却一件没收尾。

## 02 · 常用文件固定进桌角
不要每天在十几个文件夹里反复翻找证件照、报销发票和模板。
- 固定建立「本周在办」与「常用底稿」两个目录
- 图片压进 200KB、发票拼 A4 全部 **纯本地 3 秒搞定**
> 少一次无效切换，就少掉一次打断专注的成本。

## 03 · 留 15 分钟给下班前复盘
下午 6 点前花一刻钟把明天第一步写清楚，合盖就能彻底松弛下来。
- 记下今天卡住的地方，明天直接跳过弯路
- 下班以后不把未完成焦虑带回家
> 好的自律不是咬牙硬撑，而是给明天铺好顺手的第一块砖。`;

export const DEFAULT_CARD_OPTIONS = {
  themeId: 'cream',
  coverLayout: 'editorial', // 'editorial' | 'minimal'
  includeCover: true,
  kicker: '职场提效笔记 · VOL.01',
  author: '',
  tagsText: '效率习惯 · 工位自救 · 准点下班',
  showMomoyuBadge: false, // 默认关闭：真正零水印承诺
};

/**
 * 解析行内重点标记 `**重点词**`，并清理残留星号/反引号，绝不把源码符号泄漏进成图
 * @returns {Array<{ text: string, highlight: boolean }>}
 */
export function parseInlineRuns(rawLine) {
  const cleaned = String(rawLine ?? '').replace(/`([^`]+)`/g, '$1');
  const runs = [];
  const re = /\*\*([^*]+)\*\*/g;
  let lastIdx = 0;
  let match;
  while ((match = re.exec(cleaned)) !== null) {
    if (match.index > lastIdx) {
      const plain = stripStraySyntax(cleaned.slice(lastIdx, match.index));
      if (plain) runs.push({ text: plain, highlight: false });
    }
    const hi = stripStraySyntax(match[1]);
    if (hi) runs.push({ text: hi, highlight: true });
    lastIdx = re.lastIndex;
  }
  if (lastIdx < cleaned.length) {
    const tail = stripStraySyntax(cleaned.slice(lastIdx));
    if (tail) runs.push({ text: tail, highlight: false });
  }
  return runs;
}

function stripStraySyntax(text) {
  return String(text ?? '')
    .replace(/[*_`~]/g, '')
    .replace(/^#{1,6}\s*/, '')
    .replace(/^>\s*/, '');
}

export function runsToPlainText(runs) {
  return (runs || []).map((r) => r.text).join('');
}

function parseBodyBlocks(lines) {
  const blocks = [];
  let bulletIdx = 0;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      bulletIdx = 0;
      continue;
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      continue;
    }
    if (/^>\s*/.test(trimmed)) {
      bulletIdx = 0;
      const content = trimmed.replace(/^>\s*/, '').trim();
      if (content) {
        blocks.push({ type: 'quote', runs: parseInlineRuns(content) });
      }
      continue;
    }
    const orderedMatch = /^(\d+)[.、)]\s+(.+)$/.exec(trimmed);
    if (orderedMatch) {
      blocks.push({
        type: 'bullet',
        marker: orderedMatch[1],
        ordered: true,
        runs: parseInlineRuns(orderedMatch[2].trim()),
      });
      continue;
    }
    const bulletMatch = /^[-*•·]\s+(.+)$/.exec(trimmed);
    if (bulletMatch) {
      bulletIdx += 1;
      blocks.push({
        type: 'bullet',
        marker: String(bulletIdx),
        ordered: false,
        runs: parseInlineRuns(bulletMatch[1].trim()),
      });
      continue;
    }
    const subH = /^###+\s+(.+)$/.exec(trimmed);
    if (subH) {
      bulletIdx = 0;
      blocks.push({ type: 'subheading', runs: parseInlineRuns(subH[1].trim()) });
      continue;
    }
    bulletIdx = 0;
    blocks.push({ type: 'paragraph', runs: parseInlineRuns(trimmed) });
  }
  return blocks;
}

function countBlocksChars(title, blocks) {
  let total = String(title || '').length;
  for (const b of blocks) {
    total += runsToPlainText(b.runs).length;
  }
  return total;
}

/**
 * 将文本解析为封面卡 + 正文分节卡数组
 * - 严格剥离全部 `#`、`*`、`-`、`>` 原始标记
 * - 返回每页字数与 `isDense`（>140字）护栏标记
 */
export function parseNoteToCards(rawText, options = {}) {
  const opts = { ...DEFAULT_CARD_OPTIONS, ...options };
  const text = String(rawText ?? '').trim();
  if (!text) {
    return parseNoteToCards(DEFAULT_DEMO_NOTE, opts);
  }

  const lines = text.split(/\r?\n/);
  let coverTitleRaw = '';
  const coverSubLines = [];
  const sections = [];
  let curSection = null;
  let seenSection = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^---+$/.test(trimmed)) {
      if (curSection) {
        sections.push(curSection);
        curSection = null;
      }
      seenSection = true;
      continue;
    }

    const h1 = /^#\s+(.+)$/.exec(trimmed);
    if (h1 && !coverTitleRaw && !seenSection) {
      coverTitleRaw = h1[1].trim();
      continue;
    }

    const h2 = /^##\s+(.+)$/.exec(trimmed);
    if (h2) {
      if (curSection) sections.push(curSection);
      seenSection = true;
      curSection = { titleRaw: h2[1].trim(), lines: [] };
      continue;
    }

    if (!seenSection && coverTitleRaw) {
      if (trimmed) {
        if (coverSubLines.length < 2) {
          coverSubLines.push(trimmed.replace(/^>\s*/, ''));
        } else {
          // Spill extra pre-section lines into first body card
          seenSection = true;
          curSection = { titleRaw: '核心要点', lines: [line] };
        }
      }
      continue;
    }

    if (!curSection) {
      if (!trimmed) continue;
      // Plain text without `#` or `##`: first line becomes cover title if cover enabled and none yet
      if (!coverTitleRaw && opts.includeCover && !seenSection) {
        coverTitleRaw = trimmed;
        continue;
      }
      seenSection = true;
      curSection = { titleRaw: '', lines: [line] };
    } else {
      curSection.lines.push(line);
    }
  }
  if (curSection) sections.push(curSection);

  // If user pasted plain paragraphs with only a `# title` and no `##`, still emit a clean body card if needed
  if (sections.length === 0 && coverSubLines.length > 0 && !opts.includeCover) {
    sections.push({ titleRaw: coverTitleRaw || '干货笔记', lines: coverSubLines });
  }

  const cards = [];

  if (opts.includeCover) {
    const titleRuns = parseInlineRuns(coverTitleRaw || sections[0]?.titleRaw || '暖纸干货笔记');
    const subRuns = parseInlineRuns(coverSubLines.join(' '));
    const tags = String(opts.tagsText || '')
      .split(/[·、,，/|]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    cards.push({
      kind: 'cover',
      pageLabel: '封面',
      titleRuns,
      titlePlain: runsToPlainText(titleRuns),
      subtitleRuns: subRuns,
      subtitlePlain: runsToPlainText(subRuns),
      kicker: String(opts.kicker || '').trim(),
      tags,
      charCount: runsToPlainText(titleRuns).length + runsToPlainText(subRuns).length,
      isDense: false,
    });
  }

  sections.forEach((sec, idx) => {
    const blocks = parseBodyBlocks(sec.lines);
    if (!sec.titleRaw && blocks.length === 0) return;
    const rawTitle = sec.titleRaw || `第 ${String(idx + 1).padStart(2, '0')} 页`;
    // Extract optional leading "01 · " chapter prefix cleanly
    const prefixMatch = /^(\d{1,2})\s*[·.、:-]\s*(.+)$/.exec(rawTitle);
    const sectionNo = prefixMatch ? prefixMatch[1].padStart(2, '0') : String(idx + 1).padStart(2, '0');
    const cleanTitleRaw = prefixMatch ? prefixMatch[2].trim() : rawTitle;
    const titleRuns = parseInlineRuns(cleanTitleRaw);
    const titlePlain = runsToPlainText(titleRuns);
    const charCount = countBlocksChars(titlePlain, blocks);
    cards.push({
      kind: 'body',
      pageLabel: sectionNo,
      sectionNo,
      titleRuns,
      titlePlain,
      blocks,
      charCount,
      isDense: charCount > 140,
    });
  });

  // Ensure at least 1 card
  if (cards.length === 0) {
    cards.push({
      kind: 'body',
      pageLabel: '01',
      sectionNo: '01',
      titleRuns: [{ text: '暖纸干货卡片', highlight: false }],
      titlePlain: '暖纸干货卡片',
      blocks: [{ type: 'paragraph', runs: parseInlineRuns(text) }],
      charCount: text.length,
      isDense: text.length > 140,
    });
  }

  return cards.map((card, i) => ({
    ...card,
    pageIndex: i,
    totalPages: cards.length,
  }));
}

/**
 * 防塞满一键智能拆页：把超过 maxChars 字的正文节按段落/列表拆成多页（插入 `---` 与续页标题）
 */
export function autoSplitDenseNote(rawText, maxChars = 135) {
  const lines = String(rawText ?? '').split(/\r?\n/);
  const out = [];
  let inSection = false;
  let currentHeading = '';
  let currentChars = 0;
  let splitCount = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^#\s+/.test(trimmed)) {
      out.push(line);
      inSection = false;
      currentChars = 0;
      continue;
    }
    if (/^##\s+/.test(trimmed)) {
      out.push(line);
      inSection = true;
      currentHeading = trimmed.replace(/^##\s+/, '').trim();
      currentChars = currentHeading.length;
      splitCount = 0;
      continue;
    }
    if (/^---+$/.test(trimmed)) {
      out.push(line);
      currentChars = 0;
      continue;
    }

    const plainLen = trimmed.replace(/[*_`>#-]/g, '').trim().length;
    if (inSection && plainLen > 0 && currentChars > 50 && currentChars + plainLen > maxChars) {
      splitCount += 1;
      out.push('');
      out.push('---');
      out.push(`## ${currentHeading}（续 ${splitCount}）`);
      currentChars = currentHeading.length + plainLen;
    } else {
      currentChars += plainLen;
    }
    out.push(line);
  }

  return out.join('\n');
}
