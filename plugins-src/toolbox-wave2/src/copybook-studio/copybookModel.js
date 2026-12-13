/**
 * #14 自定义字帖生成打印工坊（copybook-studio · 严格仅官网 /tools/copybook/）
 * 严格对齐 wave2-free-tools-design-spec.md 第 2 节：
 * - 4 套模式：田字格 (tian) | 米字格 (mi) | 古诗练字 (poem，可选拼音格) | 英文四线三格 (english)
 * - 严格标准 A4 (210mm × 297mm)，物理打印安全边距 >= 14mm（默认 16mm），按整行自动干净分页
 * - 内置 3 首经典古诗与常用练字汉字带声调拼音映射表（0 外部依赖）
 * - 100% 真零水印：纸张抬头仅显示用户所填标题/姓名（留空即无），页脚彻底空白
 */
import { A4_HEIGHT_PT, A4_WIDTH_PT, MM_TO_PT } from '../shared/pdfWriter.js';

export const COPYBOOK_MARGIN_MM = 16; // >= 14mm 物理安全边距硬红线

export const COPYBOOK_MODES = [
  { id: 'tian', label: '田字格', desc: '小学硬笔 / 姓名生字练字' },
  { id: 'mi', label: '米字格', desc: '成人楷书结构对称参考' },
  { id: 'poem', label: '古诗练字', desc: '横排古诗版（可选拼音格）' },
  { id: 'english', label: '英文四线三格', desc: '衡水体 / 意大利斜体' },
];

export const GRID_COLOR_PRESETS = [
  { id: 'green', label: '护眼淡绿', stroke: '#74A886', guide: '#A8CCB4', swatch: '#74A886' },
  { id: 'red', label: '经典朱红', stroke: '#D97766', guide: '#EAB4AA', swatch: '#D97766' },
  { id: 'gray', label: '暖纸浅灰', stroke: '#B8B0A4', guide: '#D4CEC5', swatch: '#B8B0A4' },
];

export const ENGLISH_LINE_PALETTES = [
  { id: 'classic', label: '红蓝经典四线', topBot: '#6E8FA8', midTop: '#8FAAC0', base: '#D97766', swatch: '#D97766' },
  { id: 'gray', label: '淡灰印刷四线', topBot: '#B0A89C', midTop: '#CCC6BC', base: '#9A9185', swatch: '#B8B0A4' },
];

export const TRACE_OPACITY_LEVELS = [
  { id: 'light', label: '浅淡描红 (22%)', alpha: 0.22, blankAfterFirst: false },
  { id: 'standard', label: '标准描红 (34%)', alpha: 0.34, blankAfterFirst: false },
  { id: 'blank', label: '首字示范+空临', alpha: 0.0, blankAfterFirst: true },
];

export const DENSITY_LEVELS = [
  { id: 'large', label: '大格初学 (10列)', cols: 10 },
  { id: 'standard', label: '标准练字 (12列)', cols: 12 },
  { id: 'compact', label: '古诗紧凑 (14列)', cols: 14 },
];

export const COPYBOOK_SAMPLES = {
  tian: [
    {
      title: '高频易错字练习',
      content: '春夏秋冬风雨雷电山水花鸟清晨暖阳',
    },
    {
      title: '常用好词每日一练',
      content: '静心笃行温润如玉行稳致远细水长流',
    },
    {
      title: '笔顺结构基础字',
      content: '永字八法点横竖撇捺折钩提日月明朗',
    },
  ],
  mi: [
    {
      title: '楷书间架结构练字',
      content: '云淡风轻水木清华岁岁平安宁静致远',
    },
    {
      title: '节气雅词硬笔临摹',
      content: '立春雨水惊蛰春分清明谷雨立夏小满',
    },
  ],
  poem: [
    {
      id: 'chunxiao',
      title: '春晓 · 孟浩然',
      content: '春眠不觉晓\n处处闻啼鸟\n夜来风雨声\n花落知多少',
    },
    {
      id: 'jingyesi',
      title: '静夜思 · 李白',
      content: '床前明月光\n疑是地上霜\n举头望明月\n低头思故乡',
    },
    {
      id: 'dengguanquelou',
      title: '登鹳雀楼 · 王之涣',
      content: '白日依山尽\n黄河入海流\n欲穷千里目\n更上一层楼',
    },
  ],
  english: [
    {
      title: 'Daily English Practice',
      content:
        'Keep a quiet mind and write with steady rhythm.\nGood habits grow quietly, one gentle line a day.\nBright morning light falls across the warm desk.\nSmall steps every afternoon build lasting confidence.',
    },
    {
      title: 'Alphabet & Pangram',
      content:
        'Aa Bb Cc Dd Ee Ff Gg Hh Ii Jj Kk Ll Mm\nNn Oo Pp Qq Rr Ss Tt Uu Vv Ww Xx Yy Zz\nThe quick brown fox jumps over the lazy dog.\nPack my box with five dozen liquor jugs.',
    },
  ],
};

// 内置经典古诗及常用练字汉字带声调拼音表（0 第三方依赖）
export const PINYIN_DICT = {
  春: 'chūn', 眠: 'mián', 不: 'bù', 觉: 'jué', 晓: 'xiǎo',
  处: 'chù', 闻: 'wén', 啼: 'tí', 鸟: 'niǎo', 夜: 'yè',
  来: 'lái', 风: 'fēng', 雨: 'yǔ', 声: 'shēng', 花: 'huā',
  落: 'luò', 知: 'zhī', 多: 'duō', 少: 'shǎo', 床: 'chuáng',
  前: 'qián', 明: 'míng', 月: 'yuè', 光: 'guāng', 疑: 'yí',
  是: 'shì', 地: 'dì', 上: 'shàng', 霜: 'shuāng', 举: 'jǔ',
  头: 'tóu', 望: 'wàng', 低: 'dī', 思: 'sī', 故: 'gù',
  乡: 'xiāng', 白: 'bái', 日: 'rì', 依: 'yī', 山: 'shān',
  尽: 'jìn', 黄: 'huáng', 河: 'hé', 入: 'rù', 海: 'hǎi',
  流: 'liú', 欲: 'yù', 穷: 'qióng', 千: 'qiān', 里: 'lǐ',
  目: 'mù', 更: 'gèng', 一: 'yī', 层: 'céng', 楼: 'lóu',
  夏: 'xià', 秋: 'qiū', 冬: 'dōng', 雷: 'léi', 电: 'diàn',
  水: 'shuǐ', 清: 'qīng', 晨: 'chén', 暖: 'nuǎn', 阳: 'yáng',
  静: 'jìng', 心: 'xīn', 笃: 'dǔ', 行: 'xíng', 温: 'wēn',
  润: 'rùn', 如: 'rú', 玉: 'yù', 稳: 'wěn', 致: 'zhì',
  远: 'yuǎn', 细: 'xì', 长: 'cháng', 云: 'yún', 淡: 'dàn',
  轻: 'qīng', 木: 'mù', 华: 'huá', 岁: 'suì', 平: 'píng',
  安: 'ān', 宁: 'níng', 立: 'lì', 惊: 'jīng', 蛰: 'zhé',
  分: 'fēn', 谷: 'gǔ', 小: 'xiǎo', 满: 'mǎn', 永: 'yǒng',
  字: 'zì', 八: 'bā', 法: 'fǎ', 点: 'diǎn', 横: 'héng',
  竖: 'shù', 撇: 'piě', 捺: 'nà', 折: 'zhé', 钩: 'gōu',
  提: 'tí', 朗: 'lǎng', 天: 'tiān', 人: 'rén', 大: 'dà',
  中: 'zhōng', 国: 'guó', 好: 'hǎo', 学: 'xué', 习: 'xí',
  书: 'shū', 写: 'xiě', 诗: 'shī', 歌: 'gē', 孟: 'mèng',
  浩: 'hào', 然: 'rán', 李: 'lǐ', 王: 'wáng', 之: 'zhī',
  涣: 'huàn', 鹅: 'é', 曲: 'qū', 项: 'xiàng', 向: 'xiàng',
  红: 'hóng', 掌: 'zhǎng', 拨: 'bō', 波: 'bō', 锄: 'chú',
  禾: 'hé', 当: 'dāng', 午: 'wǔ', 汗: 'hàn', 滴: 'dī',
  下: 'xià', 土: 'tǔ', 谁: 'shuí', 盘: 'pán', 餐: 'cān',
  粒: 'lì', 皆: 'jiē', 辛: 'xīn', 苦: 'kǔ', 离: 'lí',
  原: 'yuán', 草: 'cǎo', 枯: 'kū', 荣: 'róng', 野: 'yě',
  火: 'huǒ', 烧: 'shāo', 吹: 'chuī', 又: 'yòu', 生: 'shēng',
  看: 'kàn', 有: 'yǒu', 色: 'sè', 近: 'jìn',
  听: 'tīng', 无: 'wú', 去: 'qù', 犹: 'yóu', 在: 'zài',
  林: 'lín', 猫: 'māo', 鱼: 'yú',
  家: 'jiā', 乐: 'lè', 读: 'dú', 勤: 'qín', 奋: 'fèn',
  阴: 'yīn', 寸: 'cùn', 金: 'jīn', 难: 'nán',
  买: 'mǎi', 惜: 'xī', 时: 'shí', 珍: 'zhēn', 爱: 'ài',
};

export function lookupCharPinyin(ch) {
  return PINYIN_DICT[ch] || '';
}

export function createDefaultCopybookState(mode = 'tian') {
  const sample = COPYBOOK_SAMPLES[mode]?.[0] || COPYBOOK_SAMPLES.tian[0];
  return {
    mode, // 'tian' | 'mi' | 'poem' | 'english'
    content: sample.content,
    repeatPerRow: mode === 'tian' || mode === 'mi' || mode === 'english', // 每行首字加深示范，其余自动转描红/空临
    gridColorId: 'green', // 'green' | 'red' | 'gray'
    traceLevelId: 'standard', // 'light' | 'standard' | 'blank'
    densityId: 'standard', // 'large' | 'standard' | 'compact'
    poemPinyin: true, // 古诗模式上方带拼音格
    englishFontStyle: 'hengshui', // 'hengshui' | 'italic'
    englishPaletteId: 'classic', // 'classic' | 'gray'
    headerTitle: sample.title,
    headerMeta: '', // 姓名 / 日期，留空即无
    sampleIdx: 0,
  };
}

export function normalizeCopybookState(raw) {
  const mode = ['tian', 'mi', 'poem', 'english'].includes(raw?.mode) ? raw.mode : 'tian';
  const def = createDefaultCopybookState(mode);
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    mode,
    content: typeof s.content === 'string' && s.content.trim() ? s.content : def.content,
    repeatPerRow: s.repeatPerRow !== undefined ? Boolean(s.repeatPerRow) : def.repeatPerRow,
    gridColorId: GRID_COLOR_PRESETS.some((g) => g.id === s.gridColorId) ? s.gridColorId : 'green',
    traceLevelId: TRACE_OPACITY_LEVELS.some((t) => t.id === s.traceLevelId) ? s.traceLevelId : 'standard',
    densityId: DENSITY_LEVELS.some((d) => d.id === s.densityId) ? s.densityId : 'standard',
    poemPinyin: s.poemPinyin !== false,
    englishFontStyle: s.englishFontStyle === 'italic' ? 'italic' : 'hengshui',
    englishPaletteId: s.englishPaletteId === 'gray' ? 'gray' : 'classic',
    headerTitle: typeof s.headerTitle === 'string' ? s.headerTitle.slice(0, 32) : def.headerTitle,
    headerMeta: typeof s.headerMeta === 'string' ? s.headerMeta.slice(0, 28) : '',
    sampleIdx: Math.max(0, Math.floor(Number(s.sampleIdx) || 0)),
  };
}

/**
 * 确定性严格 A4 分页排版（210×297mm，安全边距 16mm >= 14mm，绝不腰斩任何一行字格）
 */
export function buildCopybookPages(rawState) {
  const s = normalizeCopybookState(rawState);
  const marginPt = COPYBOOK_MARGIN_MM * MM_TO_PT;
  const contentW = A4_WIDTH_PT - marginPt * 2;
  const hasHeader = Boolean(s.headerTitle.trim() || s.headerMeta.trim());
  const headerH = hasHeader ? 30 : 0;
  const topStartPt = marginPt + headerH;
  const bottomLimitPt = A4_HEIGHT_PT - marginPt;
  const usableH = bottomLimitPt - topStartPt;

  if (s.mode === 'english') {
    const lineHeightPt = s.densityId === 'large' ? 40 : s.densityId === 'compact' ? 28 : 34;
    const rowGapPt = s.densityId === 'large' ? 14 : s.densityId === 'compact' ? 9 : 12;
    const stridePt = lineHeightPt + rowGapPt;
    const rowsPerPage = Math.max(4, Math.floor((usableH + rowGapPt) / stridePt));

    const inputLines = s.content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const trace = TRACE_OPACITY_LEVELS.find((t) => t.id === s.traceLevelId) || TRACE_OPACITY_LEVELS[1];

    // Expand each English line into: 1 guide line + optional trace/blank practice lines
    const allRows = [];
    for (const line of inputLines) {
      allRows.push({ text: line, role: 'model', alpha: 0.92 });
      if (s.repeatPerRow) {
        if (trace.blankAfterFirst) {
          allRows.push({ text: '', role: 'blank', alpha: 0 });
        } else {
          allRows.push({ text: line, role: 'trace', alpha: trace.alpha });
        }
      }
    }
    // Fill remaining rows on the last page with clean blank practice lines so A4 sheet feels full & printable
    const minTotalRows = Math.max(rowsPerPage, Math.ceil(allRows.length / rowsPerPage) * rowsPerPage);
    while (allRows.length < minTotalRows) {
      allRows.push({ text: '', role: 'blank', alpha: 0 });
    }

    const pages = [];
    for (let i = 0; i < allRows.length; i += rowsPerPage) {
      const pageRows = allRows.slice(i, i + rowsPerPage).map((row, rIdx) => ({
        ...row,
        yTopPt: topStartPt + rIdx * stridePt,
        bandHeightPt: lineHeightPt,
      }));
      pages.push({
        pageIndex: pages.length,
        mode: 'english',
        marginPt,
        contentW,
        headerTitle: s.headerTitle.trim(),
        headerMeta: s.headerMeta.trim(),
        headerYTopPt: marginPt,
        rows: pageRows,
      });
    }
    return {
      state: s,
      marginMm: COPYBOOK_MARGIN_MM,
      marginPt,
      pageWidthPt: A4_WIDTH_PT,
      pageHeightPt: A4_HEIGHT_PT,
      pages,
    };
  }

  // Chinese Grid Modes: tian / mi / poem
  const density = DENSITY_LEVELS.find((d) => d.id === s.densityId) || DENSITY_LEVELS[1];
  const cols = density.cols;
  const cellSizePt = contentW / cols;
  const hasPinyinBar = s.mode === 'poem' && s.poemPinyin;
  const pinyinH = hasPinyinBar ? cellSizePt * 0.44 : 0;
  const rowGapPt = hasPinyinBar ? 8 : 6.5;
  const rowTotalH = pinyinH + cellSizePt;
  const stridePt = rowTotalH + rowGapPt;
  const rowsPerPage = Math.max(4, Math.floor((usableH + rowGapPt) / stridePt));
  const trace = TRACE_OPACITY_LEVELS.find((t) => t.id === s.traceLevelId) || TRACE_OPACITY_LEVELS[1];

  const allGridRows = [];

  if (s.mode === 'poem') {
    const rawLines = s.content
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, '').trim())
      .filter(Boolean);
    for (const line of rawLines) {
      const chars = Array.from(line);
      // Split long poem line cleanly across rows without breaking cells
      for (let off = 0; off < chars.length; off += cols) {
        const chunk = chars.slice(off, off + cols);
        const cells = [];
        // Center short poem lines gracefully if repeatPerRow is off, or repeat full poem line
        const startCol = !s.repeatPerRow && chunk.length < cols ? Math.floor((cols - chunk.length) / 2) : 0;
        for (let c = 0; c < cols; c += 1) {
          const idxInChunk = c - startCol;
          const ch = idxInChunk >= 0 && idxInChunk < chunk.length ? chunk[idxInChunk] : '';
          cells.push({
            ch,
            pinyin: ch ? lookupCharPinyin(ch) : '',
            alpha: ch ? 0.9 : 0,
            role: ch ? 'model' : 'blank',
          });
        }
        allGridRows.push({ cells });

        // Practice row directly underneath each poem line
        if (s.repeatPerRow) {
          const practiceCells = [];
          for (let c = 0; c < cols; c += 1) {
            const idxInChunk = c - startCol;
            const ch = idxInChunk >= 0 && idxInChunk < chunk.length ? chunk[idxInChunk] : '';
            practiceCells.push({
              ch: trace.blankAfterFirst ? '' : ch,
              pinyin: ch ? lookupCharPinyin(ch) : '',
              alpha: ch && !trace.blankAfterFirst ? trace.alpha : 0,
              role: ch && !trace.blankAfterFirst ? 'trace' : 'blank',
            });
          }
          allGridRows.push({ cells: practiceCells });
        }
      }
    }
  } else if (s.repeatPerRow) {
    // Classic character practice: 1 character per row — 1st cell solid model, remaining trace or blank!
    const chars = Array.from(s.content.replace(/[\s\r\n]/g, '')).filter(Boolean);
    for (const ch of chars) {
      const cells = [];
      for (let c = 0; c < cols; c += 1) {
        if (c === 0) {
          cells.push({ ch, pinyin: '', alpha: 0.92, role: 'model' });
        } else if (trace.blankAfterFirst) {
          cells.push({ ch: '', pinyin: '', alpha: 0, role: 'blank' });
        } else {
          // Gentle fade: first half tracing, last 2 cells blank for independent writing if cols >= 10
          const isFreeEnd = cols >= 10 && c >= cols - 2;
          cells.push({
            ch: isFreeEnd ? '' : ch,
            pinyin: '',
            alpha: isFreeEnd ? 0 : trace.alpha,
            role: isFreeEnd ? 'blank' : 'trace',
          });
        }
      }
      allGridRows.push({ cells });
    }
  } else {
    // Continuous passage mode (fill cells left-to-right across rows)
    const chars = Array.from(s.content.replace(/[\r\n]/g, '')).filter((ch) => ch !== '\t');
    for (let i = 0; i < chars.length; i += cols) {
      const slice = chars.slice(i, i + cols);
      const cells = [];
      for (let c = 0; c < cols; c += 1) {
        const ch = slice[c] || '';
        const isSpace = !ch || ch === ' ';
        cells.push({
          ch: isSpace ? '' : ch,
          pinyin: '',
          alpha: isSpace ? 0 : trace.blankAfterFirst ? 0.9 : trace.alpha,
          role: isSpace ? 'blank' : 'trace',
        });
      }
      allGridRows.push({ cells });
    }
  }

  // Pad last page with clean empty practice rows so A4 print sheet is balanced & complete
  const minTotalRows = Math.max(rowsPerPage, Math.ceil(allGridRows.length / rowsPerPage) * rowsPerPage);
  while (allGridRows.length < minTotalRows) {
    allGridRows.push({
      cells: Array.from({ length: cols }, () => ({ ch: '', pinyin: '', alpha: 0, role: 'blank' })),
    });
  }

  const pages = [];
  for (let i = 0; i < allGridRows.length; i += rowsPerPage) {
    const slice = allGridRows.slice(i, i + rowsPerPage).map((r, rIdx) => ({
      ...r,
      yTopPt: topStartPt + rIdx * stridePt,
      pinyinH,
      cellSizePt,
    }));
    pages.push({
      pageIndex: pages.length,
      mode: s.mode,
      marginPt,
      contentW,
      cols,
      cellSizePt,
      pinyinH,
      headerTitle: s.headerTitle.trim(),
      headerMeta: s.headerMeta.trim(),
      headerYTopPt: marginPt,
      rows: slice,
    });
  }

  return {
    state: s,
    marginMm: COPYBOOK_MARGIN_MM,
    marginPt,
    pageWidthPt: A4_WIDTH_PT,
    pageHeightPt: A4_HEIGHT_PT,
    pages,
  };
}
