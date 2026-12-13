/**
 * #5「本周自律战报」900 × 1200（3:4）暖纸晒图卡渲染器
 * 严格对齐 wave1-free-tools-design-spec.md 第 1.2 节像素坐标蓝图：
 * - 外底 #FAF6EF + 点阵 + 36px 外框（rx: 36）
 * - 顶栏 MOMOYU HABIT · 第 X 个 10 天 + 右上 -8° 朱红邮戳「自律盖章」
 * - 112px 超级大数字主焦 + 34px 基线紧贴文案（270x360 缩略图 0.3 秒读懂）
 * - 暖纸集章舞台卡（x:72, y:324, w:756, h:444）：192px 活猫立绘 + 成长进度 + 7 日实体印章格 + 真实累加汇总
 * - 小猫批注白卡（x:72, y:804, w:756, h:120）
 * - 底部落款 + x:732, y:1008 96×96 离线真二维码（Apple Vision 可解码）
 */
import { drawRealQrCode } from '../shared/qrMatrix.js';
import {
  FONT_SANS,
  canvasToPngBlob,
  drawDotGrid,
  drawPawPrint,
  drawRectStamp,
  loadImageBestEffort,
  rrect,
} from '../shared/canvasKit.js';

function drawMiniStampIcon(ctx, cx, cy, type, color, deg = -6) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((deg * Math.PI) / 180);

  // Outer dashed stamp ring
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'fish') {
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.quadraticCurveTo(-3, -10, 7, -4);
    ctx.lineTo(14, -9);
    ctx.lineTo(14, 9);
    ctx.lineTo(7, 4);
    ctx.quadraticCurveTo(-3, 10, -13, 0);
    ctx.closePath();
    ctx.globalAlpha = 0.2;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-6, -1.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'coffee') {
    rrect(ctx, -10, -4, 16, 13, 4);
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(6, 2, 4.5, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-5, -9);
    ctx.lineTo(-5, -13);
    ctx.moveTo(1, -9);
    ctx.lineTo(1, -13);
    ctx.stroke();
  } else if (type === 'moon') {
    ctx.beginPath();
    ctx.arc(0, 0, 11.5, 0.55 * Math.PI, 1.85 * Math.PI, false);
    ctx.arc(5.5, -2.5, 9.5, 1.68 * Math.PI, 0.72 * Math.PI, true);
    ctx.closePath();
    ctx.globalAlpha = 0.24;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.stroke();
  } else {
    drawPawPrint(ctx, 0, 1, 0.82, color);
  }
  ctx.restore();
}

function drawFallbackCatHead(ctx, cx, cy, radius) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#FAF5EC';
  ctx.strokeStyle = '#725638';
  ctx.lineWidth = 3;
  // Ears
  ctx.beginPath();
  ctx.moveTo(-radius * 0.56, -radius * 0.18);
  ctx.lineTo(-radius * 0.62, -radius * 0.72);
  ctx.lineTo(-radius * 0.14, -radius * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(radius * 0.56, -radius * 0.18);
  ctx.lineTo(radius * 0.62, -radius * 0.72);
  ctx.lineTo(radius * 0.14, -radius * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Face
  ctx.beginPath();
  ctx.ellipse(0, 6, radius * 0.62, radius * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Happy curved eyes
  ctx.strokeStyle = '#27201B';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-22, 0, 10, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(22, 0, 10, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  // Blush
  ctx.fillStyle = 'rgba(228, 104, 53, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-36, 14, 10, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(36, 14, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Mouth
  ctx.strokeStyle = '#725638';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(-6, 15, 6, 0, Math.PI);
  ctx.arc(6, 15, 6, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

/**
 * 在给定 Canvas 上渲染 900×1200 本周自律战报（支持 scale=1 或 scale=2）
 */
export async function renderHabitReportCanvas(canvas, summary, opts = {}) {
  const scale = opts.scale === 2 ? 2 : 1;
  const w = 900;
  const h = 1200;
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(scale, scale);

  // 1) Warm cream parchment base + subtle dot grid + outer frame (36px margin, rx:36)
  ctx.fillStyle = '#FAF6EF';
  ctx.fillRect(0, 0, w, h);
  drawDotGrid(ctx, w, h, { spacing: 28, margin: 36, color: 'rgba(138, 108, 76, 0.08)' });

  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2.5;
  rrect(ctx, 36, 36, w - 72, h - 72, 36);
  ctx.stroke();

  // 2) Top header (y: 76-130)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#B84417';
  ctx.font = `700 20px ${FONT_SANS}`;
  ctx.fillText(`MOMOYU HABIT · 第 ${summary.periodNumber} 个 10 天`, 72, 114);

  // Right-top vermilion stamp (center x:748, y:110, -8deg, safely away from extreme top-right)
  drawRectStamp(ctx, 748, 110, '自律盖章', {
    deg: -8,
    color: '#C94B1E',
    fillBg: 'rgba(250, 246, 239, 0.76)',
    minWidth: 136,
    height: 48,
    fontSize: 20,
  });

  // 3) Emotional headline + 112px mega focal number (y: 168-292, x: 72)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#76695E';
  ctx.font = `600 26px ${FONT_SANS}`;
  ctx.fillText('本周和小猫一起稳稳拿下', 72, 198);

  const heroNum = `${summary.checkedDays} 天`;
  const heroTail = summary.checkedDays >= 7 ? '全勤打卡' : summary.checkedDays > 0 ? '稳稳打卡' : '整装出发';
  ctx.fillStyle = '#E46835';
  ctx.font = `900 112px ${FONT_SANS}`;
  ctx.fillText(heroNum, 68, 294);
  const numW = ctx.measureText(heroNum).width;

  ctx.fillStyle = '#27201B';
  ctx.font = `800 34px ${FONT_SANS}`;
  ctx.fillText(heroTail, 68 + numW + 20, 290);

  // 4) Warm Paper Stamp Stage Card (x:72, y:324, w:756, h:444, rx:32)
  const cardX = 72;
  const cardY = 324;
  const cardW = 756;
  const cardH = 444;
  ctx.fillStyle = '#F2EBE0';
  rrect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Upper half (h: 218px): left 192px cat portrait + right rank & EXP bar
  const catCx = cardX + 132;
  const catCy = cardY + 110;
  ctx.save();
  ctx.fillStyle = '#FAF6EF';
  ctx.beginPath();
  ctx.arc(catCx, catCy, 86, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 104, 53, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const catImg = await loadImageBestEffort(opts.catImageSrc || '');
  if (catImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(62, 40, 18, 0.12)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(catImg, catCx - 96, catCy - 96, 192, 192);
    ctx.restore();
  } else {
    drawFallbackCatHead(ctx, catCx, catCy + 4, 82);
  }

  const infoX = cardX + 256;
  const infoW = cardW - 256 - 42;
  const petName = opts.petName ? `${opts.petName} · ` : '';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201B';
  ctx.font = `800 34px ${FONT_SANS}`;
  ctx.fillText(`Lv.${summary.levelInfo.level} ${summary.levelInfo.title}`, infoX, cardY + 78);

  // 14px thick warm orange EXP progress bar
  const barY = cardY + 104;
  ctx.fillStyle = 'rgba(114, 86, 56, 0.14)';
  rrect(ctx, infoX, barY, infoW, 14, 7);
  ctx.fill();

  const fillW = Math.max(24, Math.round((infoW * summary.levelInfo.progressPct) / 100));
  ctx.fillStyle = '#E46835';
  rrect(ctx, infoX, barY, fillW, 14, 7);
  ctx.fill();

  ctx.fillStyle = '#76695E';
  ctx.font = `600 22px ${FONT_SANS}`;
  ctx.fillText(
    `${petName}本周喂出 +${summary.weeklyExp} 经验 · 连续 ${summary.streakDays} 天`,
    infoX,
    cardY + 158,
  );

  // Subtle dashed divider between upper & lower halves (y = cardY + 218)
  const splitY = cardY + 218;
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(cardX + 34, splitY);
  ctx.lineTo(cardX + cardW - 34, splitY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Lower half (h: 226px): 7-day physical stamp slots (86x116px, gap 14px, total = 7*86 + 6*14 = 686px)
  const slotW = 86;
  const slotH = 116;
  const slotGap = 14;
  const startX = cardX + Math.floor((cardW - (slotW * 7 + slotGap * 6)) / 2);
  const slotY = splitY + 26;
  const stampTilts = [-7, 5, -4, 6, -8, 4, -5];

  summary.days.forEach((d, idx) => {
    const sx = startX + idx * (slotW + slotGap);
    ctx.fillStyle = d.stamped ? '#FFFFFF' : 'rgba(250, 246, 239, 0.72)';
    rrect(ctx, sx, slotY, slotW, slotH, 16);
    ctx.fill();

    ctx.strokeStyle = d.stamped
      ? 'rgba(228, 104, 53, 0.34)'
      : d.isToday
        ? '#E46835'
        : 'rgba(114, 86, 56, 0.18)';
    ctx.lineWidth = d.isToday && !d.stamped ? 2 : 1.5;
    if (!d.stamped) ctx.setLineDash([5, 4]);
    rrect(ctx, sx, slotY, slotW, slotH, 16);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'center';
    ctx.fillStyle = d.stamped ? '#27201B' : '#76695E';
    ctx.font = `700 18px ${FONT_SANS}`;
    ctx.fillText(d.label, sx + slotW / 2, slotY + 28);

    if (d.stamped) {
      const stampColor = idx % 3 === 2 ? '#2C8F5D' : '#C94B1E';
      drawMiniStampIcon(ctx, sx + slotW / 2, slotY + 74, d.stampType, stampColor, stampTilts[idx]);
    } else {
      ctx.fillStyle = 'rgba(114, 86, 56, 0.28)';
      ctx.font = `600 20px ${FONT_SANS}`;
      ctx.fillText(`${d.dayNum}`, sx + slotW / 2, slotY + 80);
    }
  });

  // Strictly real-summed weekly summary line (zero arithmetic mismatch!)
  ctx.textAlign = 'center';
  ctx.fillStyle = '#27201B';
  ctx.font = `700 22px ${FONT_SANS}`;
  const focusStr = summary.focusHours > 0 ? `${summary.focusHours} 小时` : '0 小时';
  ctx.fillText(
    `本周完成 ${summary.totalDoneItems} / ${summary.totalPlannedItems} 项 · 桌角专注 ${focusStr}`,
    cardX + cardW / 2,
    cardY + cardH - 32,
  );

  // 5) Cat Comment White Card (x:72, y:804, w:756, h:120, rx:24, #FFFFFF)
  ctx.fillStyle = '#FFFFFF';
  rrect(ctx, 72, 804, 756, 120, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawPawPrint(ctx, 118, 864, 1.05, '#E46835');

  ctx.textAlign = 'left';
  ctx.fillStyle = '#B84417';
  ctx.font = `700 20px ${FONT_SANS}`;
  const habitTag = summary.bestHabitCount > 0
    ? `最稳习惯 · ${summary.bestHabitTitle}（${summary.bestHabitCount} / 7）`
    : `本周核心目标 · ${summary.bestHabitTitle}`;
  ctx.fillText(habitTag, 154, 848);

  ctx.fillStyle = '#27201B';
  ctx.font = `600 24px ${FONT_SANS}`;
  ctx.fillText(summary.catQuote, 154, 892);

  // 6) Bottom Divider & Acquisition Row with Real Scannable 96x96 QR Code (y: 978-1128)
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 978);
  ctx.lineTo(w - 72, 978);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201B';
  ctx.font = `800 26px ${FONT_SANS}`;
  ctx.fillText('摸摸鱼 Momoyu · 小猫自律打卡本', 72, 1046);

  ctx.fillStyle = '#76695E';
  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillText('纯本地免登录 · 官网领同款桌面小猫：lingjidan.cn', 72, 1086);

  // Real scannable 96x96 QR Code at x:732, y:1008 with >=8px quiet zone
  drawRealQrCode(ctx, 732, 1008, 96, opts.qrUrl || 'https://lingjidan.cn', {
    radius: 12,
    darkColor: '#27201B',
    accentColor: '#C94B1E',
  });

  ctx.restore();
  return canvas;
}

export async function exportHabitReportPngBlob(summary, opts = {}) {
  const canvas = document.createElement('canvas');
  await renderHabitReportCanvas(canvas, summary, opts);
  return canvasToPngBlob(canvas);
}
