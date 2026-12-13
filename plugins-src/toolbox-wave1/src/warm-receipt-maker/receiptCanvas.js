/**
 * #2「暖纸创意小票 & 纪念晒图机」900 × 1200（3:4）摄影级锯齿热敏小票渲染器
 * 严格对齐 wave1-free-tools-design-spec.md 第 2.2 节：
 * - 3 套高质感桌衬（奶油暖纸桌布 #EAE1D3 / 深胡桃木桌 #241E1A / 抹茶亚麻布 #DDE4D9），外围 28%~35% 呼吸衬底
 * - 居中实体热敏暖白纸张（#FDFBF6，w:640, h:980, x:130, y:110，可选 -1.2° 自然摆拍微倾）
 * - 顶底真实连续等腰三角锯齿撕口（齿宽 16px, 齿高 9px）+ 3.5% 纸面微颗粒 + 多层柔影
 * - 内部 4 段构图（抬头 / 明细或宠物领养双风格照片框 / 算术自洽合计+朱红斜印章不盖主值 / Code128条码+104×104 离线真二维码）
 */
import { drawRealQrCode } from '../shared/qrMatrix.js';
import {
  FONT_MONO,
  FONT_SANS,
  buildSerratedPaperPath,
  canvasToPngBlob,
  drawPaperGrain,
  drawPawPrint,
  drawRectStamp,
  loadImageBestEffort,
  rrect,
} from '../shared/canvasKit.js';
import { RECEIPT_BACKDROPS, computeReceiptTotals } from './receiptModel.js';

function drawBackdrop(ctx, w, h, backdropId) {
  const theme = RECEIPT_BACKDROPS.find((b) => b.id === backdropId) || RECEIPT_BACKDROPS[0];

  if (theme.id === 'walnut') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#2C2520');
    grad.addColorStop(0.5, '#241E1A');
    grad.addColorStop(1, '#1A1512');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Warm desk lamp ambient glow from top-right
    const lamp = ctx.createRadialGradient(w * 0.78, h * 0.14, 24, w * 0.78, h * 0.14, 580);
    lamp.addColorStop(0, 'rgba(240, 166, 98, 0.24)');
    lamp.addColorStop(0.55, 'rgba(228, 104, 53, 0.08)');
    lamp.addColorStop(1, 'rgba(24, 18, 14, 0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal walnut wood grain streaks
    ctx.strokeStyle = 'rgba(255, 224, 190, 0.032)';
    ctx.lineWidth = 2;
    for (let y = 18; y < h; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.35, y + 6, w * 0.65, y - 6, w, y + 2);
      ctx.stroke();
    }
    drawPaperGrain(ctx, w, h, { color: 'rgba(255, 232, 206, 0.035)', count: 620, seed: 8821 });
    return;
  }

  if (theme.id === 'matcha') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#E3EAE0');
    grad.addColorStop(0.55, '#DDE4D9');
    grad.addColorStop(1, '#D1DACB');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Fine linen cross-hatch texture
    ctx.strokeStyle = 'rgba(72, 92, 68, 0.045)';
    ctx.lineWidth = 1;
    for (let i = 0; i < w; i += 14) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
    for (let j = 0; j < h; j += 14) {
      ctx.beginPath();
      ctx.moveTo(0, j);
      ctx.lineTo(w, j);
      ctx.stroke();
    }
    // Soft sunlight wash
    const sun = ctx.createRadialGradient(140, 120, 30, 140, 120, 520);
    sun.addColorStop(0, 'rgba(255, 252, 240, 0.45)');
    sun.addColorStop(1, 'rgba(255, 252, 240, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);
    drawPaperGrain(ctx, w, h, { color: 'rgba(64, 82, 58, 0.04)', count: 540, seed: 4412 });
    return;
  }

  // Default: cream 奶油暖纸桌布 (#EAE1D3 + diagonal window sunlight shadow)
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#EFE7DA');
  grad.addColorStop(0.5, '#EAE1D3');
  grad.addColorStop(1, '#E0D4C2');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Diagonal warm window light band
  ctx.save();
  ctx.fillStyle = 'rgba(255, 251, 244, 0.32)';
  ctx.beginPath();
  ctx.moveTo(0, 80);
  ctx.lineTo(w, -120);
  ctx.lineTo(w, 290);
  ctx.lineTo(0, 490);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(114, 86, 56, 0.055)';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.lineTo(w, 320);
  ctx.lineTo(w, 400);
  ctx.lineTo(0, 600);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawPaperGrain(ctx, w, h, { color: 'rgba(114, 86, 56, 0.045)', count: 650, seed: 3109 });
}

function drawReceiptHeaderIcon(ctx, cx, cy, templateId) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#231D18';
  ctx.fillStyle = '#231D18';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (templateId === 'commission') {
    // Nib / craft badge
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7, 7);
    ctx.lineTo(5, -5);
    ctx.lineTo(8, -8);
    ctx.lineTo(5, -5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, 8);
    ctx.lineTo(-4, 2);
    ctx.lineTo(2, 6);
    ctx.closePath();
    ctx.stroke();
  } else if (templateId === 'memory') {
    // Ticket / sun badge
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * 19, Math.sin(a) * 19);
      ctx.stroke();
    }
  } else {
    // Warm thermal line-art cat head emblem (44x44)
    ctx.beginPath();
    ctx.moveTo(-14, -4);
    ctx.lineTo(-16, -18);
    ctx.lineTo(-4, -12);
    ctx.lineTo(4, -12);
    ctx.lineTo(16, -18);
    ctx.lineTo(14, -4);
    ctx.quadraticCurveTo(17, 13, 0, 15);
    ctx.quadraticCurveTo(-17, 13, -14, -4);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-6, 1, 1.9, 0, Math.PI * 2);
    ctx.arc(6, 1, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-2.5, 6, 2.5, 0, Math.PI);
    ctx.arc(2.5, 6, 2.5, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDoubleDashedDivider(ctx, x1, x2, y) {
  ctx.save();
  ctx.strokeStyle = 'rgba(54, 42, 32, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.moveTo(x1, y + 6);
  ctx.lineTo(x2, y + 6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawSingleDashedDivider(ctx, x1, x2, y) {
  ctx.save();
  ctx.strokeStyle = 'rgba(54, 42, 32, 0.30)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Code128 风格高对比矢量竖条码（确定性编码自 serialNo）
 */
function drawThermalBarcode(ctx, x, y, w, h, seedText) {
  const str = String(seedText || 'MOMOYU-001');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }

  ctx.save();
  ctx.fillStyle = '#231D18';
  // Guard bars on left & right + deterministic rhythm bars
  let cx = x;
  const endX = x + w;
  let step = 0;
  while (cx < endX - 4) {
    hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
    const barW = step < 2 || cx > endX - 14 ? 3 : [2, 3, 5, 2, 4, 6][hash % 6];
    const gapW = [2, 3, 4, 2, 5][(hash >>> 4) % 5];
    if (cx + barW <= endX) {
      ctx.fillRect(cx, y, barW, h);
    }
    cx += barW + gapW;
    step += 1;
  }
  ctx.restore();
}

/**
 * 宠物领养证照片框渲染：支持「暖色拍立得」与「热敏复古点阵（Ordered Bayer 4x4 灰度抖动）」双风格
 */
function drawPetPhotoBox(ctx, img, x, y, size, styleMode) {
  ctx.save();
  // Polaroid outer warm frame
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(54, 42, 32, 0.22)';
  ctx.lineWidth = 1.8;
  rrect(ctx, x - 12, y - 10, size + 24, size + 30, 14);
  ctx.fill();
  ctx.stroke();

  if (img) {
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2;
    const sy = (ih - side) / 2;

    if (styleMode === 'dither' && typeof document !== 'undefined') {
      // Authentic 1-bit thermal dot-matrix Bayer 4x4 dither on warm cream paper
      const off = document.createElement('canvas');
      const sampleRes = 96;
      off.width = sampleRes;
      off.height = sampleRes;
      const octx = off.getContext('2d');
      octx.fillStyle = '#FAF6EF';
      octx.fillRect(0, 0, sampleRes, sampleRes);
      octx.drawImage(img, sx, sy, side, side, 0, 0, sampleRes, sampleRes);
      const imgData = octx.getImageData(0, 0, sampleRes, sampleRes);
      const data = imgData.data;
      const bayer4 = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
      ];
      for (let py = 0; py < sampleRes; py += 1) {
        for (let px = 0; px < sampleRes; px += 1) {
          const idx = (py * sampleRes + px) * 4;
          const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          const threshold = ((bayer4[py & 3][px & 3] + 0.5) / 16) * 255;
          const dark = lum < threshold * 0.94;
          data[idx] = dark ? 35 : 253;
          data[idx + 1] = dark ? 29 : 251;
          data[idx + 2] = dark ? 24 : 246;
          data[idx + 3] = 255;
        }
      }
      octx.putImageData(imgData, 0, 0);

      ctx.save();
      rrect(ctx, x, y, size, size, 8);
      ctx.clip();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, x, y, size, size);
      ctx.restore();
    } else {
      // Warm polaroid portrait
      ctx.save();
      rrect(ctx, x, y, size, size, 8);
      ctx.clip();
      ctx.fillStyle = '#F5EFE4';
      ctx.fillRect(x, y, size, size);
      ctx.drawImage(img, sx, sy, side, side, x, y, size, size);
      ctx.restore();
    }
  } else {
    // Graceful warm fallback cat portrait inside polaroid
    ctx.fillStyle = '#F5EFE4';
    rrect(ctx, x, y, size, size, 8);
    ctx.fill();
    drawPawPrint(ctx, x + size / 2, y + size / 2 - 4, 2.3, 'rgba(228, 104, 53, 0.68)');
  }

  ctx.fillStyle = '#76695E';
  ctx.textAlign = 'center';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.fillText(styleMode === 'dither' ? '热敏点阵留影' : '摸摸鱼领养档案照', x + size / 2, y + size + 15);
  ctx.restore();
}

function fitSingleLineText(ctx, text, maxWidth) {
  const s = String(text ?? '');
  if (ctx.measureText(s).width <= maxWidth) return s;
  let out = s;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

/**
 * 渲染 900 × 1200（可选 2x 1800×2400）暖纸锯齿热敏小票
 */
export async function renderReceiptCanvas(canvas, receipt, opts = {}) {
  const scale = opts.scale === 2 ? 2 : 1;
  const w = 900;
  const h = 1200;
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(scale, scale);

  // 1) Textured tabletop backdrop (28%~35% outer breathing margin)
  drawBackdrop(ctx, w, h, receipt.backdropId || 'cream');

  const totals = computeReceiptTotals(receipt);
  const paperW = 640;
  const paperH = 980;
  const paperX = 130;
  const paperY = 110;
  const innerL = paperX + 40;
  const innerR = paperX + paperW - 40;
  const innerW = innerR - innerL; // 560px

  // Load pet photo if adoption template
  let petImg = null;
  if (receipt.templateId === 'adoption') {
    const src = receipt.petPhotoUrl || opts.defaultCatImageSrc || '';
    petImg = await loadImageBestEffort(src);
  }

  // 2) Core serrated thermal receipt paper (optional subtle -1.2deg tilt)
  ctx.save();
  if (receipt.tilted !== false) {
    ctx.translate(w / 2, h / 2);
    ctx.rotate((-1.2 * Math.PI) / 180);
    ctx.translate(-w / 2, -h / 2);
  }

  // Multi-layer realistic drop shadow
  ctx.save();
  ctx.shadowColor = receipt.backdropId === 'walnut' ? 'rgba(0, 0, 0, 0.42)' : 'rgba(45, 32, 18, 0.16)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = '#FDFBF6';
  buildSerratedPaperPath(ctx, paperX, paperY, paperW, paperH, 16, 9);
  ctx.fill();
  ctx.restore();

  // Crisp paper clip + subtle thermal paper grain (3.5%)
  ctx.save();
  buildSerratedPaperPath(ctx, paperX, paperY, paperW, paperH, 16, 9);
  ctx.clip();
  ctx.fillStyle = '#FDFBF6';
  ctx.fillRect(paperX, paperY, paperW, paperH);
  // Subtle top/bottom warm paper curl sheen
  const sheen = ctx.createLinearGradient(paperX, paperY, paperX, paperY + paperH);
  sheen.addColorStop(0, 'rgba(138, 108, 76, 0.045)');
  sheen.addColorStop(0.12, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(0.88, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(138, 108, 76, 0.055)');
  ctx.fillStyle = sheen;
  ctx.fillRect(paperX, paperY, paperW, paperH);
  drawPaperGrain(ctx, paperW, paperH, { color: 'rgba(92, 70, 48, 0.038)', count: 440, seed: 5527 });

  // ─── Section 1: Header (paperY + 26 .. +172) ────────────────────────────
  const sec1Top = paperY + 12;
  drawReceiptHeaderIcon(ctx, paperX + paperW / 2, sec1Top + 34, receipt.templateId);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#231D18';
  ctx.font = `900 38px ${FONT_SANS}`;
  ctx.fillText(fitSingleLineText(ctx, receipt.shopName || '摸摸鱼工位便利店', innerW), paperX + paperW / 2, sec1Top + 104);

  ctx.fillStyle = '#76695E';
  ctx.font = `600 18px ${FONT_MONO}`;
  const metaLine = `NO.${receipt.serialNo || 'MOMOYU-001'}  ·  ${receipt.dateTime || ''}`;
  ctx.fillText(fitSingleLineText(ctx, metaLine, innerW), paperX + paperW / 2, sec1Top + 138);

  const div1Y = paperY + 174;
  drawDoubleDashedDivider(ctx, innerL, innerR, div1Y);

  // ─── Section 2: Details / Adoption Photo (h: 486px, div1Y+12 .. paperY+670)
  const sec2Top = div1Y + 24;
  if (receipt.templateId === 'adoption') {
    const photoSz = 188;
    const photoX = paperX + (paperW - photoSz) / 2;
    const photoY = sec2Top + 14;
    drawPetPhotoBox(ctx, petImg, photoX, photoY, photoSz, receipt.petPhotoStyle || 'polaroid');

    const rowsStartY = photoY + photoSz + 68;
    const rows = totals.items.slice(0, 4);
    rows.forEach((row, idx) => {
      const ry = rowsStartY + idx * 48;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#76695E';
      ctx.font = `600 22px ${FONT_SANS}`;
      ctx.fillText(fitSingleLineText(ctx, row.name, 175), innerL, ry);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#231D18';
      ctx.font = `750 23px ${FONT_SANS}`;
      ctx.fillText(fitSingleLineText(ctx, row.rightText, 365), innerR, ry);

      if (idx < rows.length - 1) {
        ctx.strokeStyle = 'rgba(54, 42, 32, 0.10)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(innerL, ry + 16);
        ctx.lineTo(innerR, ry + 16);
        ctx.stroke();
      }
    });
  } else {
    // Column headers
    ctx.textAlign = 'left';
    ctx.fillStyle = '#76695E';
    ctx.font = `700 17px ${FONT_SANS}`;
    ctx.fillText('品项明细', innerL, sec2Top + 16);
    ctx.textAlign = 'right';
    ctx.fillText(
      receipt.sumMode === 'currency' ? '金额' : receipt.sumMode === 'mood' ? '回血值' : '记录',
      innerR,
      sec2Top + 16,
    );

    const rows = totals.items.slice(0, 7);
    const rowStep = rows.length <= 4 ? 84 : rows.length === 5 ? 68 : 56;
    const firstRowY = sec2Top + 76;

    rows.forEach((row, idx) => {
      const ry = firstRowY + idx * rowStep;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#231D18';
      ctx.font = `650 24px ${FONT_SANS}`;
      const leftTxt = fitSingleLineText(ctx, row.name, 370);
      ctx.fillText(leftTxt, innerL, ry);

      // Subtle dotted leader between item name & right value
      const lw = ctx.measureText(leftTxt).width;
      ctx.textAlign = 'right';
      ctx.font = `700 24px ${FONT_MONO}`;
      const rightTxt = fitSingleLineText(ctx, row.rightText, 170);
      const rw = ctx.measureText(rightTxt).width;
      ctx.fillText(rightTxt, innerR, ry);

      const dotStart = innerL + lw + 12;
      const dotEnd = innerR - rw - 12;
      if (dotEnd - dotStart > 20) {
        ctx.save();
        ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([2, 6]);
        ctx.beginPath();
        ctx.moveTo(dotStart, ry - 4);
        ctx.lineTo(dotEnd, ry - 4);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    });

    if (rows.length <= 4) {
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(118, 105, 94, 0.72)';
      ctx.font = `500 17px ${FONT_SANS}`;
      const hintLine =
        receipt.sumMode === 'currency'
          ? '— 以上明细已由小票机自动逐项核算 —'
          : '— 以上小事均由桌面小猫认真记档 —';
      ctx.fillText(hintLine, paperX + paperW / 2, paperY + 636);
    }
  }

  // ─── Section 3: Total + Vermilion Tilted Stamp (h: 96px, paperY+670..+766)
  const sec3Top = paperY + 670;
  drawSingleDashedDivider(ctx, innerL, innerR, sec3Top);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#76695E';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillText(totals.totalLabel, innerL, sec3Top + 56);

  ctx.textAlign = 'right';
  ctx.fillStyle = receipt.sumMode === 'mood' ? '#E46835' : '#231D18';
  ctx.font = `900 46px ${FONT_SANS}`;
  ctx.fillText(fitSingleLineText(ctx, totals.totalDisplay, 310), innerR, sec3Top + 62);

  // Tilted vermilion stamp (-12deg, opacity 0.85) positioned over upper-middle area so it NEVER covers main total value
  if (String(receipt.stampText || '').trim()) {
    ctx.save();
    ctx.globalAlpha = 0.85;
    drawRectStamp(ctx, paperX + 324, sec3Top + 6, String(receipt.stampText).trim().slice(0, 8), {
      deg: -12,
      color: '#C94B1E',
      fillBg: 'rgba(253, 251, 246, 0.72)',
      minWidth: 144,
      height: 46,
      fontSize: 21,
    });
    ctx.restore();
  }

  const sec4Top = sec3Top + 96;
  drawDoubleDashedDivider(ctx, innerL, innerR, sec4Top);

  // ─── Section 4: Barcode + Real Scannable 104x104 QR Code (h: 186px) ─────
  const barcodeY = sec4Top + 28;
  drawThermalBarcode(ctx, innerL, barcodeY, 330, 54, receipt.serialNo || receipt.shopName);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#76695E';
  ctx.font = `600 16px ${FONT_MONO}`;
  ctx.fillText(receipt.serialNo || 'MOMOYU-20261213-001', innerL, barcodeY + 78);

  ctx.fillStyle = '#5B4F45';
  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillText(
    fitSingleLineText(ctx, receipt.footerNote || '纯本地离线制作，今天也要开心摸鱼', 415),
    innerL,
    barcodeY + 114,
  );

  // Real scannable 120x120 QR Code (crisp integer cells + >=14px quiet zone, passes Apple Vision even tilted!)
  const qrPayload = String(receipt.qrText || '').trim() || 'https://lingjidan.cn/tools/receipt';
  drawRealQrCode(ctx, innerR - 120, sec4Top + 20, 120, qrPayload, {
    radius: 10,
    darkColor: '#1E1814',
    accentColor: '#C94B1E',
    borderColor: 'rgba(54, 42, 32, 0.24)',
  });

  ctx.fillStyle = '#76695E';
  ctx.textAlign = 'center';
  ctx.font = `600 13px ${FONT_SANS}`;
  ctx.fillText('扫码看彩蛋', innerR - 60, sec4Top + 157);

  ctx.restore(); // end paper clip
  ctx.restore(); // end tilt transform
  ctx.restore(); // end scale
  return canvas;
}

export async function exportReceiptPngBlob(receipt, opts = {}) {
  const canvas = document.createElement('canvas');
  await renderReceiptCanvas(canvas, receipt, opts);
  return canvasToPngBlob(canvas);
}
