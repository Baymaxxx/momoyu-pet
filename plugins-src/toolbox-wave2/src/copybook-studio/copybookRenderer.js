/**
 * #14 自定义字帖生成打印工坊 · 光学居中渲染 & 印刷级真零水印 A4 PDF 生成引擎
 * 严格对齐 wave2-free-tools-design-spec.md 第 2.2 节 5 条硬红线：
 * 1. 严格 A4 (210mm × 297mm)，四周安全边距 16mm (>= 14mm)
 * 2. 100% 真零水印（页脚彻底空白，仅印用户所填标题/姓名，留空即无）
 * 3. 像素级墨迹包围盒光学居中校正（田字格/米字格汉字严居几何中心绝不飘字；英文四线三格精确贴合 2/3 线 x-height 与 1/4 线上下伸部）
 * 4. 印刷级锐利度：全部格线与虚线用原生 PDF 矢量路径绘制 + 300 DPI (2480×3508) 无损 FlateDecode 笔画层 Multiply 正片叠底
 * 5. 自动按整行干净分页，绝不腰斩半格
 */
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  PdfVectorBuilder,
  buildPdfDocument,
  encodeCanvasForPdf,
} from '../shared/pdfWriter.js';
import {
  ENGLISH_LINE_PALETTES,
  GRID_COLOR_PRESETS,
  buildCopybookPages,
} from './copybookModel.js';

const FONT_CJK_CALLIGRAPHY =
  '"Kaiti SC", "STKaiti", "KaiTi", "BiauKai", "Songti SC", "STSong", "PingFang SC", serif';
const FONT_PINYIN =
  '"Avenir Next", "Helvetica Neue", "Arial", sans-serif';
const FONT_EN_HENGSHUI =
  '"Georgia", "Times New Roman", "Palatino", serif';
const FONT_EN_ITALIC =
  'italic "Georgia", "Palatino", "Times New Roman", serif';
const FONT_HEADER =
  '"PingFang SC", "Microsoft YaHei UI", -apple-system, sans-serif';

// Cache optical bounding-box center offsets per (fontKey + char) so rendering 150 chars is instant!
const glyphOffsetCache = new Map();
let measureCanvas = null;

function getMeasureCtx() {
  if (typeof document === 'undefined') return null;
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
    measureCanvas.width = 160;
    measureCanvas.height = 160;
  }
  return measureCanvas.getContext('2d', { willReadFrequently: true });
}

/**
 * 实测单个汉字真实墨迹像素包围盒，返回相对 (80, 80) 的归一化偏移量 (dxRatio, dyRatio)
 * 彻底消除跨平台字体基线漂移导致的“字偏上顶线 / 偏下压线”顽疾！
 */
function measureGlyphOpticalOffset(ch, fontFamily) {
  const key = `${fontFamily}|${ch}`;
  const cached = glyphOffsetCache.get(key);
  if (cached) return cached;

  const ctx = getMeasureCtx();
  if (!ctx) return { dx: 0, dy: 0 };

  const size = 100;
  const cx = 80;
  const cy = 80;
  ctx.clearRect(0, 0, 160, 160);
  ctx.fillStyle = '#000000';
  ctx.font = `400 ${size}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, cx, cy);

  const img = ctx.getImageData(0, 0, 160, 160).data;
  let minX = 160;
  let maxX = -1;
  let minY = 160;
  let maxY = -1;
  for (let y = 0; y < 160; y += 1) {
    for (let x = 0; x < 160; x += 1) {
      if (img[(y * 160 + x) * 4 + 3] > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let res = { dx: 0, dy: 0 };
  if (maxX >= minX && maxY >= minY) {
    const inkCx = (minX + maxX) / 2;
    const inkCy = (minY + maxY) / 2;
    res = {
      dx: (cx - inkCx) / size,
      dy: (cy - inkCy) / size,
    };
  }
  glyphOffsetCache.set(key, res);
  return res;
}

/**
 * 实测英文字体 `'x'` 墨迹高度与基线位置，确保 x-height 严丝合缝夹在四线三格第 2、3 线间
 */
const englishMetricCache = new Map();
function measureEnglishFontMetrics(fontStyle) {
  const cached = englishMetricCache.get(fontStyle);
  if (cached) return cached;

  const ctx = getMeasureCtx();
  if (!ctx) return { xHeightRatio: 0.48, baselineAdjustRatio: 0 };

  const testSize = 96;
  const baseY = 115;
  ctx.clearRect(0, 0, 160, 160);
  ctx.fillStyle = '#000000';
  ctx.font = fontStyle === 'italic' ? `italic 400 ${testSize}px ${FONT_EN_HENGSHUI}` : `400 ${testSize}px ${FONT_EN_HENGSHUI}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('x', 80, baseY);

  const img = ctx.getImageData(0, 0, 160, 160).data;
  let minY = 160;
  let maxY = -1;
  for (let y = 0; y < 160; y += 1) {
    for (let x = 0; x < 160; x += 1) {
      if (img[(y * 160 + x) * 4 + 3] > 28) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let res = { xHeightRatio: 0.47, baselineAdjustRatio: 0 };
  if (maxY > minY) {
    res = {
      xHeightRatio: (maxY - minY + 1) / testSize,
      baselineAdjustRatio: (baseY - maxY) / testSize,
    };
  }
  englishMetricCache.set(fontStyle, res);
  return res;
}

function getGridColors(state) {
  return GRID_COLOR_PRESETS.find((g) => g.id === state.gridColorId) || GRID_COLOR_PRESETS[0];
}

function getEnglishPalette(state) {
  return ENGLISH_LINE_PALETTES.find((p) => p.id === state.englishPaletteId) || ENGLISH_LINE_PALETTES[0];
}

/**
 * 构建单页 A4 的原生 PDF 矢量格线命令（无限放大 1000% 锐利零锯齿）
 */
function buildPageVectorGrid(page, state) {
  const vb = new PdfVectorBuilder(A4_WIDTH_PT, A4_HEIGHT_PT);
  // Crisp pure white printable A4 sheet
  vb.fillRect(0, 0, A4_WIDTH_PT, A4_HEIGHT_PT, '#FFFFFF');

  const x0 = page.marginPt;
  const x1 = page.marginPt + page.contentW;

  if (page.headerTitle || page.headerMeta) {
    vb.line(x0, page.headerYTopPt + 22, x1, page.headerYTopPt + 22, '#D8D1C7', 0.6);
  }

  if (page.mode === 'english') {
    const pal = getEnglishPalette(state);
    for (const row of page.rows) {
      const y = row.yTopPt;
      const step = row.bandHeightPt / 3;
      const y1 = y;
      const y2 = y + step;
      const y3 = y + step * 2;
      const y4 = y + step * 3;
      vb.line(x0, y1, x1, y1, pal.topBot, 0.7);
      vb.line(x0, y2, x1, y2, pal.midTop, 0.55, [3.2, 2.6]);
      vb.line(x0, y3, x1, y3, pal.base, 0.85);
      vb.line(x0, y4, x1, y4, pal.topBot, 0.7);
    }
    return vb.toContentString();
  }

  // Chinese 田字格 / 米字格 / 古诗带拼音格
  const gc = getGridColors(state);
  const isMi = page.mode === 'mi';
  for (const row of page.rows) {
    const yTop = row.yTopPt;
    const pyH = row.pinyinH || 0;
    const sz = row.cellSizePt;
    const yBox = yTop + pyH;

    // Optional Pinyin 4-line strip directly above each poem row
    if (pyH > 0) {
      const pStep = pyH / 3;
      vb.line(x0, yTop + 1, x1, yTop + 1, gc.guide, 0.45);
      vb.line(x0, yTop + 1 + pStep, x1, yTop + 1 + pStep, gc.guide, 0.4, [2.2, 2.2]);
      vb.line(x0, yTop + 1 + pStep * 2, x1, yTop + 1 + pStep * 2, gc.guide, 0.4, [2.2, 2.2]);
      vb.line(x0, yBox, x1, yBox, gc.stroke, 0.55);
      // Cell vertical dividers inside pinyin strip
      for (let c = 0; c <= page.cols; c += 1) {
        const cx = x0 + c * sz;
        vb.line(cx, yTop + 1, cx, yBox, gc.guide, 0.45);
      }
    }

    // Outer box for the whole row
    vb.strokeRect(x0, yBox, page.contentW, sz, gc.stroke, 0.85);

    for (let c = 0; c < page.cols; c += 1) {
      const cx = x0 + c * sz;
      if (c > 0) {
        vb.line(cx, yBox, cx, yBox + sz, gc.stroke, 0.75);
      }
      // Inner cross dashed guides (田字格 & 米字格共有)
      vb.line(cx + sz / 2, yBox, cx + sz / 2, yBox + sz, gc.guide, 0.45, [2.2, 2.2]);
      vb.line(cx, yBox + sz / 2, cx + sz, yBox + sz / 2, gc.guide, 0.45, [2.2, 2.2]);
      // Diagonal dashed guides (米字格专属)
      if (isMi) {
        vb.line(cx, yBox, cx + sz, yBox + sz, gc.guide, 0.4, [2.2, 2.4]);
        vb.line(cx + sz, yBox, cx, yBox + sz, gc.guide, 0.4, [2.2, 2.4]);
      }
    }
  }
  return vb.toContentString();
}

/**
 * 在 Canvas 上绘制单页 A4 字帖
 * - `includeGrid = true`：用于网页实时 A4 预览（含网格+文字）
 * - `includeGrid = false`：用于 PDF 导出（仅绘纯白底 + 300 DPI 超清文字，配合 PDF 原生矢量格线 Multiply 正片叠底！）
 */
export function renderCopybookPageToCanvas(canvas, layout, pageIndex, opts = {}) {
  const page = layout.pages[Math.max(0, Math.min(layout.pages.length - 1, pageIndex))];
  const state = layout.state;
  const includeGrid = opts.includeGrid !== false;
  const widthPx = opts.widthPx || 1190;
  const heightPx = Math.round((widthPx * A4_HEIGHT_PT) / A4_WIDTH_PT);
  const scale = widthPx / A4_WIDTH_PT;

  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, widthPx, heightPx);

  const sx = (pt) => pt * scale;
  const x0 = sx(page.marginPt);
  const x1 = sx(page.marginPt + page.contentW);

  // 1. Optional Grid (Preview mode)
  if (includeGrid) {
    if (page.headerTitle || page.headerMeta) {
      ctx.strokeStyle = '#D8D1C7';
      ctx.lineWidth = Math.max(1, 0.6 * scale);
      ctx.beginPath();
      ctx.moveTo(x0, sx(page.headerYTopPt + 22));
      ctx.lineTo(x1, sx(page.headerYTopPt + 22));
      ctx.stroke();
    }

    if (page.mode === 'english') {
      const pal = getEnglishPalette(state);
      for (const row of page.rows) {
        const y = row.yTopPt;
        const step = row.bandHeightPt / 3;
        const drawLine = (yPt, color, wPt, dash = []) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = Math.max(1, wPt * scale);
          ctx.setLineDash(dash.map((d) => d * scale));
          ctx.beginPath();
          ctx.moveTo(x0, sx(yPt));
          ctx.lineTo(x1, sx(yPt));
          ctx.stroke();
        };
        drawLine(y, pal.topBot, 0.7);
        drawLine(y + step, pal.midTop, 0.55, [3.2, 2.6]);
        drawLine(y + step * 2, pal.base, 0.85);
        drawLine(y + step * 3, pal.topBot, 0.7);
        ctx.setLineDash([]);
      }
    } else {
      const gc = getGridColors(state);
      const isMi = page.mode === 'mi';
      for (const row of page.rows) {
        const yTop = row.yTopPt;
        const pyH = row.pinyinH || 0;
        const sz = row.cellSizePt;
        const yBox = yTop + pyH;

        if (pyH > 0) {
          const pStep = pyH / 3;
          ctx.strokeStyle = gc.guide;
          ctx.lineWidth = Math.max(0.8, 0.45 * scale);
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(x0, sx(yTop + 1));
          ctx.lineTo(x1, sx(yTop + 1));
          ctx.stroke();
          ctx.setLineDash([2.2 * scale, 2.2 * scale]);
          for (const k of [1, 2]) {
            ctx.beginPath();
            ctx.moveTo(x0, sx(yTop + 1 + pStep * k));
            ctx.lineTo(x1, sx(yTop + 1 + pStep * k));
            ctx.stroke();
          }
          ctx.setLineDash([]);
          for (let c = 0; c <= page.cols; c += 1) {
            const cx = sx(page.marginPt + c * sz);
            ctx.beginPath();
            ctx.moveTo(cx, sx(yTop + 1));
            ctx.lineTo(cx, sx(yBox));
            ctx.stroke();
          }
        }

        // Row outer stroke
        ctx.strokeStyle = gc.stroke;
        ctx.lineWidth = Math.max(1.2, 0.85 * scale);
        ctx.setLineDash([]);
        ctx.strokeRect(x0, sx(yBox), sx(page.contentW), sx(sz));

        for (let c = 0; c < page.cols; c += 1) {
          const cx = sx(page.marginPt + c * sz);
          const cellPx = sx(sz);
          if (c > 0) {
            ctx.strokeStyle = gc.stroke;
            ctx.lineWidth = Math.max(1, 0.75 * scale);
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(cx, sx(yBox));
            ctx.lineTo(cx, sx(yBox + sz));
            ctx.stroke();
          }
          // Dashed cross
          ctx.strokeStyle = gc.guide;
          ctx.lineWidth = Math.max(0.8, 0.45 * scale);
          ctx.setLineDash([2.2 * scale, 2.2 * scale]);
          ctx.beginPath();
          ctx.moveTo(cx + cellPx / 2, sx(yBox));
          ctx.lineTo(cx + cellPx / 2, sx(yBox + sz));
          ctx.moveTo(cx, sx(yBox) + cellPx / 2);
          ctx.lineTo(cx + cellPx, sx(yBox) + cellPx / 2);
          ctx.stroke();

          if (isMi) {
            ctx.beginPath();
            ctx.moveTo(cx, sx(yBox));
            ctx.lineTo(cx + cellPx, sx(yBox + sz));
            ctx.moveTo(cx + cellPx, sx(yBox));
            ctx.lineTo(cx, sx(yBox + sz));
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
      }
    }
  }

  // 2. Optional User-Supplied Header ONLY (Zero Watermark, Zero Footer!)
  if (page.headerTitle || page.headerMeta) {
    ctx.fillStyle = '#27201B';
    ctx.textBaseline = 'middle';
    if (page.headerTitle) {
      ctx.textAlign = 'left';
      ctx.font = `700 ${Math.round(13.5 * scale)}px ${FONT_HEADER}`;
      ctx.fillText(page.headerTitle, x0, sx(page.headerYTopPt + 10));
    }
    if (page.headerMeta) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#6B5E52';
      ctx.font = `500 ${Math.round(10.5 * scale)}px ${FONT_HEADER}`;
      ctx.fillText(page.headerMeta, x1, sx(page.headerYTopPt + 10.5));
    }
  }

  // 3. Draw Characters / English Sentences with Optical Alignment
  if (page.mode === 'english') {
    const metrics = measureEnglishFontMetrics(state.englishFontStyle);
    const isItalic = state.englishFontStyle === 'italic';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    for (const row of page.rows) {
      if (!row.text || row.alpha <= 0) continue;
      const bandPx = sx(row.bandHeightPt);
      const stepPx = bandPx / 3;
      // Scale font size so measured 'x' ink height matches stepPx (distance between line 2 and line 3)
      const fontSizePx = stepPx / Math.max(0.35, metrics.xHeightRatio);
      const baselineY = sx(row.yTopPt) + stepPx * 2 + metrics.baselineAdjustRatio * fontSizePx;
      ctx.font = `${isItalic ? 'italic ' : ''}400 ${fontSizePx.toFixed(1)}px ${FONT_EN_HENGSHUI}`;
      ctx.fillStyle = `rgba(34, 28, 24, ${row.alpha.toFixed(2)})`;
      ctx.fillText(row.text, x0 + sx(4), baselineY, sx(page.contentW - 8));
    }
  } else {
    for (const row of page.rows) {
      const pyH = row.pinyinH || 0;
      const sz = row.cellSizePt;
      const cellPx = sx(sz);
      const yBoxPx = sx(row.yTopPt + pyH);
      const charFontSize = cellPx * 0.68;

      for (let c = 0; c < row.cells.length; c += 1) {
        const cell = row.cells[c];
        const cellX = sx(page.marginPt + c * sz);

        // Pinyin above poem cell
        if (pyH > 0 && cell.pinyin) {
          ctx.fillStyle = `rgba(74, 63, 54, ${cell.role === 'model' ? 0.85 : 0.45})`;
          ctx.font = `500 ${(sx(pyH) * 0.56).toFixed(1)}px ${FONT_PINYIN}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(cell.pinyin, cellX + cellPx / 2, sx(row.yTopPt + pyH * 0.54), cellPx - 2);
        }

        if (!cell.ch || cell.alpha <= 0) continue;
        // Optical bounding-box centering so character sits dead-center in grid cell!
        const off = measureGlyphOpticalOffset(cell.ch, FONT_CJK_CALLIGRAPHY);
        const cx = cellX + cellPx / 2 + off.dx * charFontSize;
        const cy = yBoxPx + cellPx / 2 + off.dy * charFontSize;

        ctx.fillStyle = `rgba(28, 24, 20, ${cell.alpha.toFixed(2)})`;
        ctx.font = `400 ${charFontSize.toFixed(1)}px ${FONT_CJK_CALLIGRAPHY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cell.ch, cx, cy);
      }
    }
  }

  ctx.restore();
}

/**
 * 导出印刷级真零水印 A4 PDF（矢量格线 + 300 DPI 无损笔画正片叠底，2480×3508 等效）
 */
export async function exportCopybookA4PdfBytes(rawState) {
  const layout = buildCopybookPages(rawState);
  const pdfPages = [];

  const offCanvas = document.createElement('canvas');
  for (let i = 0; i < layout.pages.length; i += 1) {
    const page = layout.pages[i];
    const vectorBefore = buildPageVectorGrid(page, layout.state);

    // 300 DPI equivalent (2480 × 3508 px) lossless glyph layer blended with Multiply over vector grid!
    renderCopybookPageToCanvas(offCanvas, layout, i, {
      includeGrid: false,
      widthPx: 2480,
    });
    const rasterImage = await encodeCanvasForPdf(offCanvas);
    rasterImage.blendMultiply = true;

    pdfPages.push({
      widthPt: A4_WIDTH_PT,
      heightPt: A4_HEIGHT_PT,
      vectorBefore,
      rasterImage,
    });
  }

  return buildPdfDocument({
    title: layout.state.headerTitle || '自定义练字帖',
    pages: pdfPages,
  });
}

export async function exportCopybookA4PdfBlob(rawState) {
  const bytes = await exportCopybookA4PdfBytes(rawState);
  return new Blob([bytes], { type: 'application/pdf' });
}
