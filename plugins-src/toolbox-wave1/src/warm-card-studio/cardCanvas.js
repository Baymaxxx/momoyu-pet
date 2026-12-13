/**
 * #3「暖纸知识卡片 & 小红书干货排版器」900 × 1200（3:4）编辑部杂志卡渲染器
 * 严格对齐 wave1-free-tools-design-spec.md 第 3.2 & 3.3 节：
 * - 4 套去 AI 紫蓝风编辑部配色（奶油暖纸 / 黑曜金句 / 古籍墨竹 / 陶土杂志）
 * - 2 套强停滑封面版式（杂志刊头版 / 极简金句版）+ 高呼吸感正文页（字号死锁 30-32px, 行高 1.72）
 * - 重点词渲染为底部 35% 高度暖色马克笔底划线，引语渲染为圆角块 + 左侧 5px 强调竖杠
 * - 零 Markdown 源码残留、默认真正无水印、支持 1x/2x 导出及零依赖 ZIP 批量导出全部页面
 */
import {
  FONT_MONO,
  FONT_SANS,
  buildStoreZip,
  canvasToPngBlob,
  drawDotGrid,
  rrect,
} from '../shared/canvasKit.js';
import { CARD_THEMES, DEFAULT_CARD_OPTIONS } from './cardParser.js';

/**
 * 将富文本 runs 按最大像素宽折行，保留每段的 highlight 标记
 */
function wrapRichRuns(ctx, runs, maxWidth, fontNormal, fontBold, maxLines = 40) {
  const lines = [];
  let curLine = [];
  let curWidth = 0;

  for (const run of runs || []) {
    const rawText = String(run.text || '');
    ctx.font = run.highlight ? fontBold : fontNormal;

    // Keep short highlighted key phrases (<= 8 chars, e.g. 「不花钱」「1 件关键产出」) atomic so they never split awkwardly across lines
    const chars = Array.from(rawText);
    if (run.highlight && chars.length > 1 && chars.length <= 8 && !rawText.includes('\n')) {
      const phraseW = ctx.measureText(rawText).width;
      if (phraseW <= maxWidth && curWidth > 0 && curWidth + phraseW > maxWidth) {
        lines.push(curLine);
        curLine = [];
        curWidth = 0;
        if (lines.length >= maxLines) return lines;
      }
      if (phraseW <= maxWidth) {
        curLine.push({ text: rawText, highlight: true, width: phraseW });
        curWidth += phraseW;
        continue;
      }
    }

    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(curLine);
        curLine = [];
        curWidth = 0;
        if (lines.length >= maxLines) return lines;
        continue;
      }
      const cw = ctx.measureText(ch).width;
      if (curWidth + cw > maxWidth && curLine.length > 0) {
        lines.push(curLine);
        curLine = [];
        curWidth = 0;
        if (lines.length >= maxLines) return lines;
      }
      // Merge adjacent chars with same highlight flag
      const prev = curLine[curLine.length - 1];
      if (prev && prev.highlight === run.highlight) {
        prev.text += ch;
        prev.width += cw;
      } else {
        curLine.push({ text: ch, highlight: run.highlight, width: cw });
      }
      curWidth += cw;
    }
  }
  if (curLine.length > 0 && lines.length < maxLines) {
    lines.push(curLine);
  }
  return lines;
}

/**
 * 绘制一行带暖色马克笔底划线（底部 35% 高度）的富文本
 */
function drawRichLine(ctx, segments, x, baselineY, fontSize, theme, opts = {}) {
  const align = opts.align || 'left';
  const fontNormal = opts.fontNormal || `500 ${fontSize}px ${FONT_SANS}`;
  const fontBold = opts.fontBold || `800 ${fontSize}px ${FONT_SANS}`;
  const colorNormal = opts.colorNormal || theme.ink;
  // On dark themes (e.g. 黑曜金句), highlighted body words use luminous warm apricot ink + soft amber backing for crystal contrast!
  const colorHighlight = opts.colorHighlight || (theme.isDark ? '#F5A26B' : theme.ink);
  const useMarker = opts.useMarker !== false;

  let totalW = 0;
  for (const seg of segments) totalW += seg.width;
  let drawX = align === 'center' ? x - totalW / 2 : x;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  for (const seg of segments) {
    if (seg.highlight && useMarker) {
      if (theme.isDark) {
        const padY = Math.round(fontSize * 0.16);
        const pillH = Math.round(fontSize * 1.18);
        ctx.fillStyle = 'rgba(228, 104, 53, 0.22)';
        rrect(ctx, drawX - 6, baselineY - fontSize * 0.92 - padY * 0.3, seg.width + 12, pillH, 8);
        ctx.fill();
      } else {
        const markH = Math.round(fontSize * 0.36);
        ctx.fillStyle = theme.markBg;
        rrect(ctx, drawX - 4, baselineY - markH + 5, seg.width + 8, markH, 6);
        ctx.fill();
      }
    }
    ctx.font = seg.highlight ? fontBold : fontNormal;
    ctx.fillStyle = seg.highlight ? colorHighlight : colorNormal;
    ctx.fillText(seg.text, drawX, baselineY);
    drawX += seg.width;
  }
}

function drawCardBase(ctx, w, h, theme) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, h);
  drawDotGrid(ctx, w, h, {
    spacing: 30,
    margin: 44,
    radius: 1.2,
    color: theme.dotColor,
  });

  // Subtle editorial border frame (32px inset)
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.6;
  rrect(ctx, 32, 32, w - 64, h - 64, 28);
  ctx.stroke();
}

function renderCoverEditorial(ctx, card, theme, opts) {
  const w = 900;
  const h = 1200;
  const marginX = 76;
  const contentW = w - marginX * 2; // 748px

  // 1) Top Kicker & Editorial Rule (y: 84..128)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.accentText;
  ctx.font = `700 22px ${FONT_SANS}`;
  const kicker = opts.kicker || '暖纸干货笔记 · VOL.01';
  ctx.fillText(kicker, marginX, 112);

  // Subtle page count indicator in upper right (safely inside margin, muted)
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.ink2;
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.fillText(`01 / ${String(card.totalPages).padStart(2, '0')}`, w - marginX, 112);

  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX, 134);
  ctx.lineTo(w - marginX, 134);
  ctx.stroke();

  // 2) Super Large Focal Title (y: 230..620, 92-104px/900, line-height 1.22, readable at 270x360!)
  const titleLen = card.titlePlain.length;
  let titleSize = titleLen <= 10 ? 104 : titleLen <= 16 ? 94 : 86;
  let fNorm = `900 ${titleSize}px ${FONT_SANS}`;
  let fBold = `900 ${titleSize}px ${FONT_SANS}`;
  let titleLines = wrapRichRuns(ctx, card.titleRuns, contentW, fNorm, fBold, 4);
  // Prevent single-character orphan last line in Chinese editorial cover titles
  if (titleLines.length >= 2) {
    const lastLineText = titleLines[titleLines.length - 1].map((s) => s.text).join('').trim();
    if (Array.from(lastLineText).length === 1 && titleSize > 86) {
      const nextSize = Math.max(86, titleSize - 6);
      const nf = `900 ${nextSize}px ${FONT_SANS}`;
      const trial = wrapRichRuns(ctx, card.titleRuns, contentW, nf, nf, 4);
      if (trial.length < titleLines.length) {
        titleSize = nextSize;
        fNorm = nf;
        fBold = nf;
        titleLines = trial;
      }
    }
  }
  const titleLH = Math.round(titleSize * 1.24);

  const blockH = titleLines.length * titleLH;
  const titleStartY = Math.max(255, Math.min(340, 240 + Math.round((360 - blockH) * 0.35)));

  titleLines.forEach((lineSegs, idx) => {
    const by = titleStartY + idx * titleLH + titleSize * 0.82;
    drawRichLine(ctx, lineSegs, marginX, by, titleSize, theme, {
      fontNormal: fNorm,
      fontBold: fBold,
      colorNormal: theme.ink,
      colorHighlight: theme.accent,
      useMarker: true,
    });
  });

  // 3) Subtitle / Lead Quote with 4px left accent bar (y: 660..790)
  if (card.subtitleRuns && card.subtitleRuns.length > 0) {
    const subY = Math.max(664, titleStartY + blockH + 54);
    const subSize = 32;
    const subLH = 48;
    const subFont = `600 ${subSize}px ${FONT_SANS}`;
    const subBold = `750 ${subSize}px ${FONT_SANS}`;
    const subLines = wrapRichRuns(ctx, card.subtitleRuns, contentW - 34, subFont, subBold, 3);
    const barH = Math.max(46, subLines.length * subLH - 6);

    ctx.fillStyle = theme.accent;
    rrect(ctx, marginX, subY, 5, barH, 3);
    ctx.fill();

    subLines.forEach((segs, idx) => {
      drawRichLine(ctx, segs, marginX + 26, subY + idx * subLH + 32, subSize, theme, {
        fontNormal: subFont,
        fontBold: subBold,
        colorNormal: theme.ink2,
        colorHighlight: theme.ink,
        useMarker: false,
      });
    });
  }

  // 4) Bottom Editorial Binding Bar (y: 984..1116)
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX, 984);
  ctx.lineTo(w - marginX, 984);
  ctx.stroke();

  // Left: tags pills or author signature (strictly zero forced watermark)
  let tagX = marginX;
  const pillY = 1028;
  if (card.tags && card.tags.length > 0) {
    ctx.font = `700 20px ${FONT_SANS}`;
    for (const tag of card.tags.slice(0, 3)) {
      const tw = Math.ceil(ctx.measureText(tag).width);
      const pw = tw + 30;
      if (tagX + pw > w - marginX - 180) break;
      ctx.fillStyle = theme.soft;
      rrect(ctx, tagX, pillY, pw, 44, 22);
      ctx.fill();
      ctx.strokeStyle = theme.rule;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = theme.ink2;
      ctx.textAlign = 'center';
      ctx.fillText(tag, tagX + pw / 2, pillY + 29);
      tagX += pw + 12;
    }
  }

  const authorStr = String(opts.author || '').trim();
  if (authorStr) {
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.ink2;
    ctx.font = `600 21px ${FONT_SANS}`;
    ctx.fillText(authorStr, marginX, 1110);
  } else if (opts.showMomoyuBadge) {
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.ink2;
    ctx.font = `600 19px ${FONT_SANS}`;
    ctx.fillText('摸摸鱼暖纸排版', marginX, 1110);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.accentText;
  ctx.font = `800 25px ${FONT_SANS}`;
  ctx.fillText(`共 ${card.totalPages} 页 →`, w - marginX, 1058);
}

function renderCoverMinimal(ctx, card, theme, opts) {
  const w = 900;
  const h = 1200;
  const marginX = 88;
  const contentW = w - marginX * 2;

  // Minimal high-whitespace M3 quote cover (60%~68% negative space)
  // Top subtle accent bar centered
  ctx.fillStyle = theme.accent;
  rrect(ctx, w / 2 - 28, 128, 56, 6, 3);
  ctx.fill();

  const titleLen = card.titlePlain.length;
  const titleSize = titleLen <= 12 ? 108 : titleLen <= 18 ? 92 : 80;
  const titleLH = Math.round(titleSize * 1.28);
  const fNorm = `900 ${titleSize}px ${FONT_SANS}`;
  const fBold = `900 ${titleSize}px ${FONT_SANS}`;
  const titleLines = wrapRichRuns(ctx, card.titleRuns, contentW, fNorm, fBold, 4);

  const totalH = titleLines.length * titleLH;
  const startY = Math.round((h - totalH) / 2) - 24;

  titleLines.forEach((segs, idx) => {
    const by = startY + idx * titleLH + titleSize * 0.8;
    drawRichLine(ctx, segs, w / 2, by, titleSize, theme, {
      align: 'center',
      fontNormal: fNorm,
      fontBold: fBold,
      colorNormal: theme.ink,
      colorHighlight: theme.accent,
      useMarker: false,
    });
  });

  if (card.subtitlePlain) {
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.ink2;
    ctx.font = `600 28px ${FONT_SANS}`;
    ctx.fillText(card.subtitlePlain.slice(0, 24), w / 2, startY + totalH + 62);
  }

  // Bottom muted signature (empty unless user fills author or opts in)
  const footer = String(opts.author || '').trim() || (opts.showMomoyuBadge ? '摸摸鱼暖纸卡片' : '');
  if (footer) {
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.ink2;
    ctx.font = `600 22px ${FONT_SANS}`;
    ctx.fillText(footer, w / 2, 1094);
  }
}

function renderBodyPage(ctx, card, theme, opts) {
  const w = 900;
  const h = 1200;
  const marginX = 76;
  const contentW = w - marginX * 2; // 748px
  const pageNumStr = `${String(card.pageIndex + 1).padStart(2, '0')} / ${String(card.totalPages).padStart(2, '0')}`;

  // 1) Top Eyebrow (y: 78..126)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = theme.accentText;
  ctx.font = `700 24px ${FONT_SANS}`;
  const eyebrow = opts.kicker ? `${card.sectionNo} · ${opts.kicker.split('·')[0].trim()}` : `${card.sectionNo} · 干货正文`;
  ctx.fillText(eyebrow, marginX, 112);

  ctx.textAlign = 'right';
  ctx.fillStyle = theme.ink2;
  ctx.font = `600 22px ${FONT_MONO}`;
  ctx.fillText(pageNumStr, w - marginX, 112);

  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(marginX, 132);
  ctx.lineTo(w - marginX, 132);
  ctx.stroke();

  // 2) Section Headline (y: 164..242, 48px / 850)
  const hSize = 46;
  const hLH = 62;
  const hFont = `850 ${hSize}px ${FONT_SANS}`;
  const hLines = wrapRichRuns(ctx, card.titleRuns, contentW, hFont, hFont, 2);
  let cursorY = 178;
  hLines.forEach((segs, idx) => {
    drawRichLine(ctx, segs, marginX, cursorY + idx * hLH + 38, hSize, theme, {
      fontNormal: hFont,
      fontBold: hFont,
      colorNormal: theme.ink,
      colorHighlight: theme.accent,
      useMarker: false,
    });
  });
  cursorY += hLines.length * hLH + 34;

  // 3) Body Blocks (y: 274..1030, locked 30-32px, line-height 1.72, paragraph gap 28px)
  const bodySize = 31;
  const bodyLH = Math.round(bodySize * 1.72); // 53px
  const bodyFont = `500 ${bodySize}px ${FONT_SANS}`;
  const bodyBold = `800 ${bodySize}px ${FONT_SANS}`;
  const maxSafeY = 1036;

  for (const block of card.blocks || []) {
    if (cursorY > maxSafeY - 56) break;

    if (block.type === 'subheading') {
      const subFont = `800 34px ${FONT_SANS}`;
      const lines = wrapRichRuns(ctx, block.runs, contentW, subFont, subFont, 2);
      for (const segs of lines) {
        if (cursorY + 46 > maxSafeY) break;
        drawRichLine(ctx, segs, marginX, cursorY + 34, 34, theme, {
          fontNormal: subFont,
          fontBold: subFont,
          colorNormal: theme.accentText,
          colorHighlight: theme.accent,
          useMarker: false,
        });
        cursorY += 48;
      }
      cursorY += 16;
      continue;
    }

    if (block.type === 'quote') {
      const qSize = 29;
      const qLH = 50;
      const qFont = `600 ${qSize}px ${FONT_SANS}`;
      const qBold = `800 ${qSize}px ${FONT_SANS}`;
      const qLines = wrapRichRuns(ctx, block.runs, contentW - 64, qFont, qBold, 5);
      const boxH = qLines.length * qLH + 44;
      if (cursorY + boxH > maxSafeY) break;

      ctx.fillStyle = theme.soft;
      rrect(ctx, marginX, cursorY, contentW, boxH, 18);
      ctx.fill();

      // 5px left accent bar
      ctx.fillStyle = theme.accent;
      rrect(ctx, marginX, cursorY + 14, 5, boxH - 28, 3);
      ctx.fill();

      qLines.forEach((segs, idx) => {
        drawRichLine(ctx, segs, marginX + 32, cursorY + 26 + idx * qLH + 28, qSize, theme, {
          fontNormal: qFont,
          fontBold: qBold,
          colorNormal: theme.ink,
          colorHighlight: theme.accentText,
          useMarker: true,
        });
      });
      cursorY += boxH + 28;
      continue;
    }

    if (block.type === 'bullet') {
      const textX = marginX + 42;
      const lines = wrapRichRuns(ctx, block.runs, contentW - 42, bodyFont, bodyBold, 6);
      if (cursorY + lines.length * bodyLH > maxSafeY) break;

      if (block.ordered) {
        // Accent numbered circle badge
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.arc(marginX + 14, cursorY + 22, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = theme.isDark ? '#141210' : '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.font = `800 17px ${FONT_SANS}`;
        ctx.fillText(String(block.marker || '1'), marginX + 14, cursorY + 28);
      } else {
        // Solid accent dot
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.arc(marginX + 12, cursorY + 22, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      lines.forEach((segs, idx) => {
        drawRichLine(ctx, segs, textX, cursorY + idx * bodyLH + 32, bodySize, theme, {
          fontNormal: bodyFont,
          fontBold: bodyBold,
        });
      });
      cursorY += lines.length * bodyLH + 20;
      continue;
    }

    // Standard paragraph
    const lines = wrapRichRuns(ctx, block.runs, contentW, bodyFont, bodyBold, 8);
    for (const segs of lines) {
      if (cursorY + bodyLH > maxSafeY) break;
      drawRichLine(ctx, segs, marginX, cursorY + 32, bodySize, theme, {
        fontNormal: bodyFont,
        fontBold: bodyBold,
      });
      cursorY += bodyLH;
    }
    cursorY += 26;
  }

  // 4) Bottom Bar (y: 1084..1124, true zero-watermark by default)
  ctx.strokeStyle = theme.rule;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(marginX, 1068);
  ctx.lineTo(w - marginX, 1068);
  ctx.stroke();

  const authorStr = String(opts.author || '').trim();
  const leftLabel = authorStr || (opts.showMomoyuBadge ? '摸摸鱼暖纸卡片' : '');
  if (leftLabel) {
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.ink2;
    ctx.font = `600 21px ${FONT_SANS}`;
    ctx.fillText(leftLabel, marginX, 1114);
  }

  const isLast = card.pageIndex >= card.totalPages - 1;
  ctx.textAlign = 'right';
  ctx.fillStyle = isLast ? theme.accentText : theme.ink2;
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillText(isLast ? '收藏备用 ✓' : '左滑继续 →', w - marginX, 1114);
}

/**
 * 渲染单张 900 × 1200（可选 2x 1800×2400）杂志感知识卡片
 */
export function renderKnowledgeCardCanvas(canvas, card, options = {}) {
  const opts = { ...DEFAULT_CARD_OPTIONS, ...options };
  const theme = CARD_THEMES.find((t) => t.id === opts.themeId) || CARD_THEMES[0];
  const scale = opts.scale === 2 ? 2 : 1;
  const w = 900;
  const h = 1200;

  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(scale, scale);

  drawCardBase(ctx, w, h, theme);
  if (card.kind === 'cover') {
    if (opts.coverLayout === 'minimal') {
      renderCoverMinimal(ctx, card, theme, opts);
    } else {
      renderCoverEditorial(ctx, card, theme, opts);
    }
  } else {
    renderBodyPage(ctx, card, theme, opts);
  }

  ctx.restore();
  return canvas;
}

export async function exportSingleCardPngBlob(card, options = {}) {
  const canvas = document.createElement('canvas');
  renderKnowledgeCardCanvas(canvas, card, options);
  return canvasToPngBlob(canvas);
}

/**
 * 批量导出全套多页 PNG 并打包为标准 ZIP Blob（零弹窗拦截，直接一键落盘）
 */
export async function exportAllCardsZipBlob(cards, options = {}, onProgress) {
  const entries = [];
  const canvas = document.createElement('canvas');
  for (let i = 0; i < cards.length; i += 1) {
    const card = cards[i];
    renderKnowledgeCardCanvas(canvas, card, options);
    const blob = await canvasToPngBlob(canvas);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const idxStr = String(i + 1).padStart(2, '0');
    const suffix = card.kind === 'cover' ? '封面' : `正文${card.sectionNo || idxStr}`;
    entries.push({ name: `暖纸知识卡-${idxStr}-${suffix}.png`, bytes });
    if (typeof onProgress === 'function') {
      onProgress(i + 1, cards.length);
    }
  }
  const zipBytes = buildStoreZip(entries);
  return {
    zipBlob: new Blob([zipBytes], { type: 'application/zip' }),
    fileCount: entries.length,
    entries,
  };
}
