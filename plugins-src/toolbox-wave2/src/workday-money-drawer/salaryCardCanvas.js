/**
 * #6 工位算账小抽屉 · 900×1200（3:4）双态暖纸晒图卡渲染引擎
 * 严格对齐 wave2-free-tools-design-spec.md 第 1.3 节：
 * - 脱敏炫耀默认开启：绝不把用户月薪基数印在晒图卡上！
 * - 严格仅用【小黑猫、布偶猫、三花猫】三款主推猫种，禁用大橘/奶牛/暹罗
 * - 沿用 M2 暖纸母版（#FAF6EF + 微暖棕点阵 + 36px 边距 + 44%–52% 净留白 + std >= 28）
 * - 112px / 900 / #E46835 超级数字主焦（270×360 缩略图 0.3 秒一眼读清）
 * - 右下 96×96px 离线真 QR（https://lingjidan.cn/tools/salary，>= 8px 白静区，Apple Vision 解码 PASS）
 */
import {
  FONT_SANS,
  FONT_MONO,
  canvasToPngBlob,
  drawDotGrid,
  drawPaperGrain,
  drawPawPrint,
  drawRectStamp,
  formatCnDate,
  loadImageBestEffort,
  rrect,
  wrapTextLines,
} from '../../../toolbox-wave1/src/shared/canvasKit.js';
import { drawRealQrCode } from '../../../toolbox-wave1/src/shared/qrMatrix.js';
import { getApprovedBreedMeta, lockToApprovedBreed } from '../shared/brandCats.js';
import {
  CAT_SALARY_QUOTES,
  COFFEE_UNIT_PRICE,
  CAN_UNIT_PRICE,
  computeDailyEarnings,
  computeSavings52Summary,
  formatMoney,
  normalizeSalaryState,
} from './salaryModel.js';

export const SALARY_CARD_W = 900;
export const SALARY_CARD_H = 1200;
export const SALARY_QR_URL = 'https://lingjidan.cn/tools/salary';

export async function renderSalaryShareCanvas(canvas, rawState, opts = {}) {
  const s = normalizeSalaryState(rawState);
  const mode = opts.mode === 'savings52' ? 'savings52' : 'daily';
  const nowDate = opts.nowDate || new Date();
  const lockedBreed = lockToApprovedBreed(opts.breed || s.breed, 'calico');
  const breedMeta = getApprovedBreedMeta(lockedBreed, 'calico');

  const W = SALARY_CARD_W;
  const H = SALARY_CARD_H;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. M2 暖纸母版底纸 + 温润肌理 + 极淡点阵（保持 44%~52% 干净呼吸留白）
  ctx.fillStyle = '#FAF6EF';
  ctx.fillRect(0, 0, W, H);
  drawPaperGrain(ctx, W, H, { count: 440, seed: mode === 'daily' ? 20261213 : 20265252 });
  drawDotGrid(ctx, W, H, { spacing: 30, margin: 44, radius: 1.25, color: 'rgba(138, 108, 76, 0.085)' });

  // 36px 暖棕外框（精致书页感）
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2;
  rrect(ctx, 36, 36, W - 72, H - 72, 26);
  ctx.stroke();

  // 2. 顶眉 + 朱红斜章
  ctx.fillStyle = '#76695E';
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MOMOYU LEDGER · 离线隐私保护', 74, 88);

  ctx.fillStyle = '#8C7E71';
  ctx.font = `600 17px ${FONT_SANS}`;
  ctx.fillText(formatCnDate(nowDate), 74, 118);

  const stampText = mode === 'daily' ? '今日已回本' : '稳稳攒钱中';
  drawRectStamp(ctx, W - 154, 102, stampText, {
    deg: -7,
    color: '#C94B1E',
    fillBg: 'rgba(250, 246, 239, 0.9)',
    fontSize: 21,
    minWidth: 164,
    height: 50,
  });

  // 顶部分割细线
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(74, 152);
  ctx.lineTo(W - 74, 152);
  ctx.stroke();

  const daily = computeDailyEarnings(s, nowDate);
  const savings = computeSavings52Summary(s);

  // 3. 超级数字主焦（112px / 900 / #E46835，270×360 缩略图 0.3 秒读清）
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#6E6054';
  ctx.font = `700 26px ${FONT_SANS}`;
  ctx.fillText(
    mode === 'daily' ? '今日带薪已入账（脱敏战报）' : '52 周猫爪手账 · 攒钱进度',
    74,
    218,
  );

  const heroValue =
    mode === 'daily'
      ? `¥ ${formatMoney(daily.earnedToday, 2)}`
      : `${savings.stampedCount} / 52 周`;

  ctx.fillStyle = '#E46835';
  let heroFontSize = 112;
  ctx.font = `900 ${heroFontSize}px ${FONT_SANS}`;
  while (ctx.measureText(heroValue).width > W - 148 && heroFontSize > 78) {
    heroFontSize -= 4;
    ctx.font = `900 ${heroFontSize}px ${FONT_SANS}`;
  }
  ctx.fillText(heroValue, 70, 344);

  // 副聚焦一行人话标签（深焦糖高对比）
  ctx.fillStyle = '#27201B';
  ctx.font = `700 28px ${FONT_SANS}`;
  const heroSub =
    mode === 'daily'
      ? `折合 ${daily.coffeeCount} 杯冰美式 · 或 ${daily.canCount} 罐小猫主食罐`
      : `已稳稳攒下 ¥${formatMoney(savings.savedAmount, 0)} · 完成目标 ${savings.progressPct}%`;
  ctx.fillText(heroSub, 74, 398);

  // 4. 中部暖纸舞台卡（#F2EBE0，圆角 24px）
  const stageX = 72;
  const stageY = 442;
  const stageW = W - 144;
  const stageH = 340;

  ctx.fillStyle = '#F2EBE0';
  rrect(ctx, stageX, stageY, stageW, stageH, 24);
  ctx.fill();
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
  ctx.lineWidth = 1.5;
  rrect(ctx, stageX, stageY, stageW, stageH, 24);
  ctx.stroke();

  // 左侧精绘主推猫种圆头像（严格仅限小黑猫 / 布偶猫 / 三花猫）
  const catCx = stageX + 124;
  const catCy = stageY + 148;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(catCx, catCy, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 104, 53, 0.34)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const catImg = await loadImageBestEffort(opts.catImageSrc || '');
  if (catImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(catCx, catCy, 76, 0, Math.PI * 2);
    ctx.clip();
    const scale = Math.min(144 / catImg.width, 144 / catImg.height);
    const dw = catImg.width * scale;
    const dh = catImg.height * scale;
    ctx.drawImage(catImg, catCx - dw / 2, catCy - dh / 2, dw, dh);
    ctx.restore();
  } else {
    drawPawPrint(ctx, catCx, catCy, 2.2, '#E46835');
  }

  // 猫种标签小胶囊
  ctx.fillStyle = '#27201B';
  rrect(ctx, catCx - 66, stageY + 252, 132, 38, 19);
  ctx.fill();
  ctx.fillStyle = '#FAF6EF';
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`掌柜 · ${breedMeta.name}`, catCx, stageY + 272);

  // 右侧 3 行清晰自洽明细（或 52 周微缩猫爪盖章矩阵）
  const infoX = stageX + 244;
  const infoW = stageW - 278;
  ctx.textAlign = 'left';

  if (mode === 'daily') {
    const rows = [
      {
        label: '今日上班进度',
        val: `${daily.progressPct}%`,
        sub: daily.statusLabel,
        accent: true,
      },
      {
        label: `冰美式折算（¥${COFFEE_UNIT_PRICE}/杯）`,
        val: `${daily.coffeeCount} 杯`,
        sub: `约 ¥${formatMoney(daily.coffeeCount * COFFEE_UNIT_PRICE, 0)}`,
        accent: false,
      },
      {
        label: `主食罐折算（¥${CAN_UNIT_PRICE}/罐）`,
        val: `${daily.canCount} 罐`,
        sub: `约 ¥${formatMoney(daily.canCount * CAN_UNIT_PRICE, 0)}`,
        accent: false,
      },
    ];

    rows.forEach((row, idx) => {
      const ry = stageY + 36 + idx * 92;
      ctx.fillStyle = '#FFFFFF';
      rrect(ctx, infoX, ry, infoW, 76, 16);
      ctx.fill();

      ctx.fillStyle = '#76695E';
      ctx.font = `600 18px ${FONT_SANS}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(row.label, infoX + 20, ry + 26);

      ctx.fillStyle = '#8F8173';
      ctx.font = `500 15px ${FONT_SANS}`;
      ctx.fillText(row.sub, infoX + 20, ry + 53);

      ctx.fillStyle = row.accent ? '#E46835' : '#27201B';
      ctx.font = `900 30px ${FONT_SANS}`;
      ctx.textAlign = 'right';
      ctx.fillText(row.val, infoX + infoW - 20, ry + 39);
      ctx.textAlign = 'left';
    });
  } else {
    // 52 周明细 + 13×4 精致已盖章矩阵
    ctx.fillStyle = '#27201B';
    ctx.font = `800 22px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `已攒 ¥${formatMoney(savings.savedAmount, 0)} / 目标 ¥${formatMoney(savings.targetAmount, 0)}`,
      infoX,
      stageY + 50,
    );

    // 进度条
    const barY = stageY + 80;
    ctx.fillStyle = 'rgba(114, 86, 56, 0.16)';
    rrect(ctx, infoX, barY, infoW, 14, 7);
    ctx.fill();
    const fillW = Math.max(14, Math.round((infoW * savings.progressPct) / 100));
    ctx.fillStyle = '#E46835';
    rrect(ctx, infoX, barY, Math.min(infoW, fillW), 14, 7);
    ctx.fill();

    // 13 列 × 4 行 52 周盖章缩略格（每一格 100% 对应真实盖章周数）
    const cols = 13;
    const rows = 4;
    const gap = 7;
    const cellW = Math.floor((infoW - gap * (cols - 1)) / cols);
    const cellH = 38;
    const matY = stageY + 114;
    for (let i = 0; i < 52; i += 1) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = infoX + col * (cellW + gap);
      const cy = matY + row * (cellH + gap);
      const item = savings.weeks[i];
      ctx.fillStyle = item.stamped ? '#E46835' : '#FFFFFF';
      rrect(ctx, cx, cy, cellW, cellH, 8);
      ctx.fill();
      if (!item.stamped) {
        ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
        ctx.lineWidth = 1.2;
        rrect(ctx, cx, cy, cellW, cellH, 8);
        ctx.stroke();
      }
      ctx.fillStyle = item.stamped ? '#FFFFFF' : '#9B8D7F';
      ctx.font = `800 13px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(item.week), cx + cellW / 2, cy + cellH / 2 + 1);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#76695E';
    ctx.font = `600 16px ${FONT_SANS}`;
    ctx.fillText(
      `${s.savingsMode === 'step' ? `递增挑战（¥${s.stepBaseAmount}→¥${s.stepBaseAmount * 52}）` : `等额稳攒（¥${s.fixedWeeklyAmount}/周）`} · 还差 ¥${formatMoney(savings.remainingAmount, 0)}`,
      infoX,
      stageY + 308,
    );
  }

  // 5. 猫猫治愈批注白卡（1 句 ≤ 20 字）
  const quoteList = mode === 'daily' ? CAT_SALARY_QUOTES.daily : CAT_SALARY_QUOTES.savings52;
  const quoteIdx = mode === 'daily' ? s.dailyQuoteIdx : s.savingsQuoteIdx;
  const quoteText = (opts.quoteText || quoteList[quoteIdx % quoteList.length] || '').slice(0, 24);

  const qY = 816;
  ctx.fillStyle = '#FFFFFF';
  rrect(ctx, 72, qY, W - 144, 114, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 104, 53, 0.28)';
  ctx.lineWidth = 1.6;
  rrect(ctx, 72, qY, W - 144, 114, 20);
  ctx.stroke();

  // 左竖装饰条
  ctx.fillStyle = '#E46835';
  rrect(ctx, 94, qY + 26, 6, 62, 3);
  ctx.fill();

  ctx.fillStyle = '#8C7E71';
  ctx.font = `700 17px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${breedMeta.name}批注`, 118, qY + 38);

  ctx.fillStyle = '#27201B';
  ctx.font = `800 28px ${FONT_SANS}`;
  const qLines = wrapTextLines(ctx, `「${quoteText}」`, W - 260, 1);
  ctx.fillText(qLines[0] || `「${quoteText}」`, 114, qY + 78);

  // 6. 底部票根条 + 96×96px 离线真二维码（>= 8px 白静区）
  const stubY = 972;
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.24)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(72, stubY);
  ctx.lineTo(W - 72, stubY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#27201B';
  ctx.font = `800 26px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('摸摸鱼 Momoyu · 工位算账小抽屉', 74, stubY + 56);

  ctx.fillStyle = '#76695E';
  ctx.font = `600 19px ${FONT_SANS}`;
  ctx.fillText('薪资数据 0 上传 · 仅留本机 · 扫码免费用同款', 74, stubY + 96);

  // 脱敏声明小绿章
  ctx.fillStyle = 'rgba(44, 143, 93, 0.13)';
  rrect(ctx, 74, stubY + 122, 232, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#1F6F46';
  ctx.font = `700 16px ${FONT_SANS}`;
  ctx.fillText('● 已隐藏月薪基数 · 安全晒图', 90, stubY + 140);

  // 右下 96×96px 离线真 QR + 充裕白静区外框（确保 Apple Vision 100% 一次解码）
  const qrBoxSize = 128;
  const qrBoxX = W - 72 - qrBoxSize;
  const qrBoxY = stubY + 30;
  drawRealQrCode(ctx, qrBoxX, qrBoxY, qrBoxSize, SALARY_QR_URL, {
    radius: 14,
    darkColor: '#27201B',
    accentColor: '#C94B1E',
    borderColor: 'rgba(114, 86, 56, 0.22)',
  });
}

export async function exportSalarySharePngBlob(rawState, opts = {}) {
  const canvas = document.createElement('canvas');
  await renderSalaryShareCanvas(canvas, rawState, opts);
  return canvasToPngBlob(canvas);
}
