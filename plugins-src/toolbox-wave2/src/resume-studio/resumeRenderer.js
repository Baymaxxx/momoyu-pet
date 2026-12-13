/**
 * #15 零水印暖纸简历生成器 · 一页纸精确排版引擎 & ATS 友好可检索矢量 A4 PDF 导出器
 * 严格对齐 wave2-free-tools-design-spec.md 第 3.1 & 3.2 节：
 * - 两套克制高级模板：商务墨黑 (Classic Print) | 极简暖纸 (Editorial Cream + 打印纯白省墨勾选)
 * - 一页纸装填度实时精确计算 + 「一键收紧行距回 1 页」自动收敛（绝不末两行孤零零溢出到第 2 页）
 * - 铁血零水印、零进度条/星星、零粗侧栏、零卡通猫入纸
 * - 导出严格 A4 (595.28 × 841.89 pt)：原生 PDF 矢量底纸与细线 + 300 DPI 无损排版文字 + Type0/ToUnicode CMap 可选中可复制可检索 ATS 文本层！
 */
import {
  FONT_SANS,
  loadImageBestEffort,
  wrapTextLines,
} from '../../../toolbox-wave1/src/shared/canvasKit.js';
import {
  A4_HEIGHT_PT,
  A4_WIDTH_PT,
  PdfVectorBuilder,
  buildPdfDocument,
  encodeCanvasForPdf,
} from '../shared/pdfWriter.js';
import { RESUME_TEMPLATES, normalizeResumeState } from './resumeModel.js';

const RESUME_FONT =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';

// 4 progressive compactness tiers (comfortable 10.5pt -> tight 9.6pt) keeping HR-friendly readability
const COMPACT_PROFILES = [
  { level: 0, marginX: 44, marginY: 42, namePt: 23, rolePt: 11.5, metaPt: 10.0, secPt: 12.2, itemTitlePt: 11.0, bodyPt: 10.5, lineH: 1.64, secGap: 18, itemGap: 12, bulletGap: 5.2 },
  { level: 1, marginX: 40, marginY: 36, namePt: 21, rolePt: 10.8, metaPt: 9.6, secPt: 11.4, itemTitlePt: 10.4, bodyPt: 10.0, lineH: 1.50, secGap: 13.5, itemGap: 8.5, bulletGap: 3.6 },
  { level: 2, marginX: 36, marginY: 30, namePt: 19.5, rolePt: 10.2, metaPt: 9.2, secPt: 10.6, itemTitlePt: 10.0, bodyPt: 9.6, lineH: 1.38, secGap: 10, itemGap: 6.0, bulletGap: 2.2 },
  { level: 3, marginX: 34, marginY: 26, namePt: 18.2, rolePt: 9.8, metaPt: 8.9, secPt: 10.0, itemTitlePt: 9.6, bodyPt: 9.2, lineH: 1.28, secGap: 7.5, itemGap: 4.5, bulletGap: 1.4 },
];

let textMeasureCanvas = null;
function getTextMeasureCtx() {
  if (typeof document === 'undefined') return null;
  if (!textMeasureCanvas) {
    textMeasureCanvas = document.createElement('canvas');
    textMeasureCanvas.width = 64;
    textMeasureCanvas.height = 64;
  }
  return textMeasureCanvas.getContext('2d');
}

const NO_LINE_START_PUNCT = new Set(Array.from('，。、；：！？）》」】,.!?;:%)'));

function tokenizeForTypography(text) {
  // Keep ASCII words, numbers, URLs, emails, percentages intact; keep CJK single-char with attached trailing punctuation!
  const rawTokens = String(text || '').match(/[A-Za-z0-9@._/:+-]+(?:,[0-9]+)*\+*%?|./g) || [];
  const tokens = [];
  for (const tok of rawTokens) {
    if (tokens.length > 0 && tok.length === 1 && NO_LINE_START_PUNCT.has(tok)) {
      tokens[tokens.length - 1] += tok;
    } else {
      tokens.push(tok);
    }
  }
  return tokens;
}

function measureLinesPt(text, fontSizePt, weight, maxWidthPt) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const tokens = tokenizeForTypography(clean);
  const ctx = getTextMeasureCtx();

  const measureTokenWidth = (str) => {
    if (!ctx) {
      let w = 0;
      for (const ch of Array.from(str)) {
        w += ch.charCodeAt(0) < 128 ? fontSizePt * 0.54 : fontSizePt * 0.98;
      }
      return w;
    }
    const s = 2;
    ctx.font = `${weight} ${(fontSizePt * s).toFixed(1)}px ${RESUME_FONT}`;
    return ctx.measureText(str).width / s;
  };

  const out = [];
  let line = '';
  for (const tok of tokens) {
    const candidate = line + tok;
    if (!line || measureTokenWidth(candidate) <= maxWidthPt) {
      line = candidate;
    } else {
      out.push(line.trimEnd());
      line = tok.trimStart();
    }
  }
  if (line) out.push(line.trimEnd());
  return out.length ? out : [clean];
}

function measureWidthPt(text, fontSizePt, weight) {
  const ctx = getTextMeasureCtx();
  if (!ctx) {
    let w = 0;
    for (const ch of Array.from(String(text || ''))) {
      w += ch.charCodeAt(0) < 128 ? fontSizePt * 0.54 : fontSizePt * 0.98;
    }
    return w;
  }
  const s = 2;
  ctx.font = `${weight} ${(fontSizePt * s).toFixed(1)}px ${RESUME_FONT}`;
  return ctx.measureText(String(text || '')).width / s;
}

/**
 * 确定性单页 A4 排版布局计算（同时驱动实时预览、装填度胶囊、矢量线与 ATS 文本层）
 */
export function layoutResumeOnA4(rawResume, overrideCompactLevel = null) {
  const data = normalizeResumeState(rawResume);
  const tpl = RESUME_TEMPLATES.find((t) => t.id === data.templateId) || RESUME_TEMPLATES[0];
  const paperBg = data.printWhitePaper ? '#FFFFFF' : tpl.paperBg;
  const level =
    overrideCompactLevel !== null
      ? Math.max(0, Math.min(3, overrideCompactLevel))
      : data.compactLevel;
  const p = COMPACT_PROFILES[level] || COMPACT_PROFILES[0];

  const xL = p.marginX;
  const xR = A4_WIDTH_PT - p.marginX;
  const contentW = xR - xL;
  const availH = A4_HEIGHT_PT - p.marginY * 2;

  const lines = []; // vector lines / accent bars
  const texts = []; // { text, xPt, yTopPt, fontSizePt, weight, color, align, widthPt }
  let photoBox = null;

  let y = p.marginY;
  const hasPhoto = Boolean(data.showPhoto && data.photoDataUrl);
  const photoW = hasPhoto ? 66 : 0;
  const photoH = hasPhoto ? 86 : 0;
  const headerTextW = hasPhoto ? contentW - photoW - 18 : contentW;

  if (hasPhoto) {
    photoBox = { x: xR - photoW, y, w: photoW, h: photoH };
  }

  // 1. Header Block (Name + Target Role + Contact Lines)
  const nameStr = data.basics.name || '姓名';
  const nameW = measureWidthPt(nameStr, p.namePt, 800);
  texts.push({
    text: nameStr,
    xPt: xL,
    yTopPt: y,
    fontSizePt: p.namePt,
    weight: 800,
    color: tpl.ink,
    align: 'left',
    widthPt: nameW,
  });

  if (data.basics.role) {
    const roleX = xL + nameW + 14;
    const roleW = measureWidthPt(data.basics.role, p.rolePt, 600);
    if (roleX + roleW <= xL + headerTextW) {
      texts.push({
        text: data.basics.role,
        xPt: roleX,
        yTopPt: y + (p.namePt - p.rolePt) * 0.72,
        fontSizePt: p.rolePt,
        weight: 600,
        color: tpl.accentBar ? tpl.accent : tpl.subInk,
        align: 'left',
        widthPt: roleW,
      });
      y += p.namePt * 1.28;
    } else {
      y += p.namePt * 1.24;
      texts.push({
        text: data.basics.role,
        xPt: xL,
        yTopPt: y,
        fontSizePt: p.rolePt,
        weight: 600,
        color: tpl.accentBar ? tpl.accent : tpl.subInk,
        align: 'left',
        widthPt: Math.min(headerTextW, roleW),
      });
      y += p.rolePt * 1.38;
    }
  } else {
    y += p.namePt * 1.28;
  }

  const metaParts = [data.basics.phone, data.basics.email, data.basics.city, data.basics.extra]
    .map((x) => String(x || '').trim())
    .filter(Boolean);
  if (metaParts.length > 0) {
    const joined = metaParts.join('  |  ');
    const metaLines = measureLinesPt(joined, p.metaPt, 400, headerTextW);
    for (const ml of metaLines) {
      texts.push({
        text: ml,
        xPt: xL,
        yTopPt: y,
        fontSizePt: p.metaPt,
        weight: 400,
        color: tpl.mutedInk,
        align: 'left',
        widthPt: measureWidthPt(ml, p.metaPt, 400),
      });
      y += p.metaPt * 1.44;
    }
  }

  if (hasPhoto) {
    y = Math.max(y, p.marginY + photoH + 6);
  }

  // Crisp divider line below header
  y += 4;
  lines.push({
    kind: 'line',
    x1: xL,
    y1: y,
    x2: xR,
    y2: y,
    color: tpl.accentBar ? tpl.rule : '#1A1A1A',
    width: tpl.accentBar ? 0.9 : 1.1,
  });
  y += p.secGap;

  function addSectionHeader(title) {
    if (tpl.accentBar) {
      // 极简暖纸：落日陶土细竖线 #C94B1E
      lines.push({
        kind: 'rect',
        x: xL,
        y: y + 1.5,
        w: 2.8,
        h: p.secPt * 1.05,
        color: tpl.accent,
      });
    }
    const tx = tpl.accentBar ? xL + 9 : xL;
    texts.push({
      text: title,
      xPt: tx,
      yTopPt: y,
      fontSizePt: p.secPt,
      weight: 800,
      color: tpl.ink,
      align: 'left',
      widthPt: measureWidthPt(title, p.secPt, 800),
    });
    y += p.secPt * 1.32;
    lines.push({
      kind: 'line',
      x1: xL,
      y1: y,
      x2: xR,
      y2: y,
      color: tpl.rule,
      width: 0.65,
    });
    y += 6.5;
  }

  function addBulletList(bulletArr) {
    const bulletIndent = 10;
    const bulletMaxW = contentW - bulletIndent;
    for (const rawB of bulletArr) {
      const bText = String(rawB || '').trim();
      if (!bText) continue;
      const wrapped = measureLinesPt(bText, p.bodyPt, 400, bulletMaxW);
      wrapped.forEach((wl, idx) => {
        if (idx === 0) {
          texts.push({
            text: '•',
            xPt: xL + 1,
            yTopPt: y,
            fontSizePt: p.bodyPt,
            weight: 700,
            color: tpl.accentBar ? tpl.accent : tpl.subInk,
            align: 'left',
            widthPt: 6,
          });
        }
        texts.push({
          text: wl,
          xPt: xL + bulletIndent,
          yTopPt: y,
          fontSizePt: p.bodyPt,
          weight: 400,
          color: tpl.subInk,
          align: 'left',
          widthPt: measureWidthPt(wl, p.bodyPt, 400),
        });
        y += p.bodyPt * p.lineH;
      });
      y += p.bulletGap;
    }
  }

  // 2. Education
  if (data.education.length > 0) {
    addSectionHeader('教育背景');
    data.education.forEach((edu, idx) => {
      const leftHead = [edu.school, edu.degree].filter(Boolean).join('  ·  ');
      const periodW = measureWidthPt(edu.period, p.metaPt, 500);
      texts.push({
        text: leftHead,
        xPt: xL,
        yTopPt: y,
        fontSizePt: p.itemTitlePt,
        weight: 700,
        color: tpl.ink,
        align: 'left',
        widthPt: Math.min(contentW - periodW - 10, measureWidthPt(leftHead, p.itemTitlePt, 700)),
      });
      if (edu.period) {
        texts.push({
          text: edu.period,
          xPt: xR - periodW,
          yTopPt: y + (p.itemTitlePt - p.metaPt) * 0.5,
          fontSizePt: p.metaPt,
          weight: 500,
          color: tpl.mutedInk,
          align: 'left',
          widthPt: periodW,
        });
      }
      y += p.itemTitlePt * 1.4;

      if (edu.detail) {
        const dLines = measureLinesPt(edu.detail, p.bodyPt, 400, contentW);
        for (const dl of dLines) {
          texts.push({
            text: dl,
            xPt: xL,
            yTopPt: y,
            fontSizePt: p.bodyPt,
            weight: 400,
            color: tpl.subInk,
            align: 'left',
            widthPt: measureWidthPt(dl, p.bodyPt, 400),
          });
          y += p.bodyPt * p.lineH;
        }
      }
      y += idx === data.education.length - 1 ? p.secGap - 3 : p.itemGap;
    });
  }

  // 3. Work & Internship Experiences
  if (data.experiences.length > 0) {
    addSectionHeader('实习与工作经历');
    data.experiences.forEach((ex, idx) => {
      const leftHead = [ex.org, ex.role].filter(Boolean).join('  ·  ');
      const periodW = measureWidthPt(ex.period, p.metaPt, 500);
      texts.push({
        text: leftHead,
        xPt: xL,
        yTopPt: y,
        fontSizePt: p.itemTitlePt,
        weight: 700,
        color: tpl.ink,
        align: 'left',
        widthPt: Math.min(contentW - periodW - 10, measureWidthPt(leftHead, p.itemTitlePt, 700)),
      });
      if (ex.period) {
        texts.push({
          text: ex.period,
          xPt: xR - periodW,
          yTopPt: y + (p.itemTitlePt - p.metaPt) * 0.5,
          fontSizePt: p.metaPt,
          weight: 500,
          color: tpl.mutedInk,
          align: 'left',
          widthPt: periodW,
        });
      }
      y += p.itemTitlePt * 1.42;
      addBulletList(ex.bullets);
      y += idx === data.experiences.length - 1 ? p.secGap - 4 : p.itemGap - 2;
    });
  }

  // 4. Projects
  if (data.projects.length > 0) {
    addSectionHeader('项目经历');
    data.projects.forEach((prj, idx) => {
      const leftHead = [prj.name, prj.role].filter(Boolean).join('  ·  ');
      const periodW = measureWidthPt(prj.period, p.metaPt, 500);
      texts.push({
        text: leftHead,
        xPt: xL,
        yTopPt: y,
        fontSizePt: p.itemTitlePt,
        weight: 700,
        color: tpl.ink,
        align: 'left',
        widthPt: Math.min(contentW - periodW - 10, measureWidthPt(leftHead, p.itemTitlePt, 700)),
      });
      if (prj.period) {
        texts.push({
          text: prj.period,
          xPt: xR - periodW,
          yTopPt: y + (p.itemTitlePt - p.metaPt) * 0.5,
          fontSizePt: p.metaPt,
          weight: 500,
          color: tpl.mutedInk,
          align: 'left',
          widthPt: periodW,
        });
      }
      y += p.itemTitlePt * 1.42;
      addBulletList(prj.bullets);
      y += idx === data.projects.length - 1 ? p.secGap - 4 : p.itemGap - 2;
    });
  }

  // 5. Skills & Honors (Strict text-only — ZERO progress bars or stars!)
  if (data.skills.length > 0) {
    addSectionHeader('个人技能与荣誉');
    addBulletList(data.skills);
  }

  const usedContentH = Math.max(0, y - p.marginY);
  const fillPct = Math.round((usedContentH / availH) * 100);
  const overflows = fillPct > 100;

  return {
    data,
    tpl,
    paperBg,
    profile: p,
    pageWidthPt: A4_WIDTH_PT,
    pageHeightPt: A4_HEIGHT_PT,
    usedContentH,
    availH,
    fillPct,
    overflows,
    lines,
    texts,
    photoBox,
  };
}

/**
 * 「一键收紧行距回 1 页」：自动选择刚好能装进单页（<= 98%）的最舒适紧凑档位
 */
export function computeAutoFitCompactLevel(rawResume) {
  for (let lv = 0; lv <= 3; lv += 1) {
    const res = layoutResumeOnA4(rawResume, lv);
    if (res.fillPct <= 98) return lv;
  }
  return 3;
}

/**
 * 渲染单页 A4 简历至 Canvas（用于实时预览 & 300 DPI PDF 清晰文字图层）
 */
export async function renderResumeA4Canvas(canvas, rawResume, opts = {}) {
  const layout = opts.layout || layoutResumeOnA4(rawResume);
  const widthPx = opts.widthPx || 1190;
  const heightPx = Math.round((widthPx * A4_HEIGHT_PT) / A4_WIDTH_PT);
  const scale = widthPx / A4_WIDTH_PT;
  const includeBackgroundAndRules = opts.includeBackgroundAndRules !== false;

  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return layout;

  const s = (pt) => pt * scale;

  ctx.save();
  ctx.fillStyle = includeBackgroundAndRules ? layout.paperBg : '#FFFFFF';
  ctx.fillRect(0, 0, widthPx, heightPx);

  if (includeBackgroundAndRules) {
    for (const item of layout.lines) {
      if (item.kind === 'rect') {
        ctx.fillStyle = item.color;
        ctx.fillRect(s(item.x), s(item.y), s(item.w), s(item.h));
      } else {
        ctx.strokeStyle = item.color;
        ctx.lineWidth = Math.max(1, item.width * scale);
        ctx.beginPath();
        ctx.moveTo(s(item.x1), s(item.y1));
        ctx.lineTo(s(item.x2), s(item.y2));
        ctx.stroke();
      }
    }
  }

  // Optional clean ID photo (never any cartoon cat!)
  if (layout.photoBox && layout.data.photoDataUrl) {
    const img = await loadImageBestEffort(layout.data.photoDataUrl);
    if (img) {
      const bx = s(layout.photoBox.x);
      const by = s(layout.photoBox.y);
      const bw = s(layout.photoBox.w);
      const bh = s(layout.photoBox.h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      ctx.clip();
      const ratio = Math.max(bw / img.width, bh / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
      ctx.restore();
      ctx.strokeStyle = layout.tpl.rule;
      ctx.lineWidth = Math.max(1, 0.7 * scale);
      ctx.strokeRect(bx, by, bw, bh);
    }
  }

  // Crisp editorial typography (strictly clipped within A4 page bottom safety boundary)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  for (const span of layout.texts) {
    if (span.yTopPt + span.fontSizePt > A4_HEIGHT_PT - 14) continue;
    ctx.fillStyle = span.color;
    ctx.font = `${span.weight} ${(span.fontSizePt * scale).toFixed(2)}px ${RESUME_FONT}`;
    ctx.fillText(span.text, s(span.xPt), s(span.yTopPt));
  }

  ctx.restore();
  return layout;
}

/**
 * 导出 100% 真零水印、文字可选中可复制、ATS 友好可检索的印刷级 A4 PDF！
 * - 矢量底纸与分割线（PdfVectorBuilder）
 * - 300 DPI (2480×3508) 无损 FlateDecode 文字视觉层（Multiply 叠加，200% 放大极致锐利）
 * - 标准 Type0 CIDFont + ToUnicode CMap `3 Tr` 精确坐标文本层（`pdftotext` & Preview & ATS 完美提取全部中英文！）
 */
export async function exportResumeA4PdfBytes(rawResume) {
  const layout = layoutResumeOnA4(rawResume);

  // 1. Native vector paper background + crisp hairline dividers & warm terracotta bar
  const vb = new PdfVectorBuilder(A4_WIDTH_PT, A4_HEIGHT_PT);
  vb.fillRect(0, 0, A4_WIDTH_PT, A4_HEIGHT_PT, layout.paperBg);
  for (const item of layout.lines) {
    if (item.kind === 'rect') {
      vb.fillRect(item.x, item.y, item.w, item.h, item.color);
    } else {
      vb.line(item.x1, item.y1, item.x2, item.y2, item.color, item.width);
    }
  }

  // 2. High-DPI (2480×3508, 300 DPI equiv) lossless text raster blended via Multiply
  let rasterImage = null;
  if (typeof document !== 'undefined') {
    const offCanvas = document.createElement('canvas');
    await renderResumeA4Canvas(offCanvas, rawResume, {
      layout,
      widthPx: 2480,
      includeBackgroundAndRules: false,
    });
    rasterImage = await encodeCanvasForPdf(offCanvas);
    rasterImage.blendMultiply = true;
  }

  // 3. Searchable / selectable / copyable Unicode ATS text spans (strictly zero watermark!)
  const textSpans = layout.texts
    .filter((t) => t.yTopPt + t.fontSizePt <= A4_HEIGHT_PT - 14 && String(t.text || '').trim() !== '•')
    .map((t) => ({
      text: t.text,
      xPt: t.xPt,
      yTopPt: t.yTopPt,
      fontSizePt: t.fontSizePt,
      widthPt: t.widthPt,
    }));

  return buildPdfDocument({
    title: `${layout.data.basics.name || '个人简历'}-简历`,
    pages: [
      {
        widthPt: A4_WIDTH_PT,
        heightPt: A4_HEIGHT_PT,
        vectorBefore: vb.toContentString(),
        rasterImage,
        textSpans,
      },
    ],
  });
}

export async function exportResumeA4PdfBlob(rawResume) {
  const bytes = await exportResumeA4PdfBytes(rawResume);
  return new Blob([bytes], { type: 'application/pdf' });
}
