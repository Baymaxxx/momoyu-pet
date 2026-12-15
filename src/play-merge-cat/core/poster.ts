/**
 * 「今日摸鱼段位证」纯 Canvas 2D 海报绘制器（900×1200 3:4 竖版 PNG）
 * - 严格零 DOM 依赖，H5 与微信小游戏均可直接复用
 * - 100% 纯爱猫情绪价值
 * - 底部自然引导语：「想把它养在电脑桌角？去官网领同款活猫」+ momoyu.dianmm.site
 */
import { encodeQrMatrix } from '../../social/qrMatrix.ts';
import { drawTierToken } from './renderer.ts';
import { getTierSpec, SEASIDE_PALETTE } from './tiers.ts';
import type { Canvas2DContextLike, GameSnapshot, SpriteAtlas, SpriteImageLike } from './types.ts';

export const POSTER_WIDTH = 900;
export const POSTER_HEIGHT = 1200;
export const POSTER_QR_URL = 'https://momoyu.dianmm.site/play/';

function roundRect(
  ctx: Canvas2DContextLike,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function isReady(img: SpriteImageLike | null | undefined): img is SpriteImageLike {
  if (!img) return false;
  if (typeof img.complete === 'boolean' && !img.complete) return false;
  return img.width > 0 && img.height > 0;
}

export interface PosterRenderOptions {
  readonly dateLabel?: string;
}

export function renderRankPoster(
  ctx: Canvas2DContextLike,
  snapshot: GameSnapshot,
  sprites: SpriteAtlas,
  options?: PosterRenderOptions,
): void {
  const W = POSTER_WIDTH;
  const H = POSTER_HEIGHT;
  const rank = snapshot.rank;
  const maxSpec = getTierSpec(snapshot.maxTier);
  const dateText = options?.dateLabel || formatTodayLabel();

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 1. 海边晴空 + 暖纸外底
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, SEASIDE_PALETTE.skyTop);
  bg.addColorStop(0.32, SEASIDE_PALETTE.skyBottom);
  bg.addColorStop(0.5, SEASIDE_PALETTE.warmPaper);
  bg.addColorStop(1, '#F8E7C8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 顶部装饰云朵
  ctx.fillStyle = 'rgba(255, 253, 245, 0.85)';
  drawCloud(ctx, 130, 92, 1.8);
  drawCloud(ctx, 760, 126, 1.5);

  // 2. 暖羊皮纸主证书卡片（深靛粗墨线 + 松木底阴影）
  const cardX = 48;
  const cardY = 48;
  const cardW = W - 96;
  const cardH = H - 96;

  roundRect(ctx, cardX + 10, cardY + 12, cardW, cardH, 34);
  ctx.fillStyle = 'rgba(36, 37, 55, 0.16)';
  ctx.fill();

  roundRect(ctx, cardX, cardY, cardW, cardH, 34);
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  // 顶部海边晴空横幅带
  ctx.save();
  roundRect(ctx, cardX + 3, cardY + 3, cardW - 6, 224, 30);
  ctx.clip();
  const topGrad = ctx.createLinearGradient(0, cardY, 0, cardY + 224);
  topGrad.addColorStop(0, SEASIDE_PALETTE.skyTop);
  topGrad.addColorStop(1, '#DCF5FF');
  ctx.fillStyle = topGrad;
  ctx.fillRect(cardX, cardY, cardW, 224);

  // 海浪花边
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + 224);
  for (let x = cardX; x <= cardX + cardW; x += 48) {
    ctx.quadraticCurveTo(x + 24, cardY + 194, x + 48, cardY + 216);
  }
  ctx.lineTo(cardX + cardW, cardY + 230);
  ctx.lineTo(cardX, cardY + 230);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 3. 标题区
  roundRect(ctx, W * 0.5 - 156, cardY + 34, 312, 42, 21);
  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '800 22px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('摸摸鱼 · 合成大摸鱼', W * 0.5, cardY + 56);

  ctx.font = '900 54px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.fillText('今日摸鱼段位证', W * 0.5, cardY + 132);

  ctx.font = '600 21px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillStyle = SEASIDE_PALETTE.pineInk;
  ctx.fillText(`海边工位签发 · ${dateText}`, W * 0.5, cardY + 182);

  // 4. 三猫高清插画同框舞台（黑米 / 奶盖 / 花卷）
  const stageY = cardY + 232;
  const stageH = 264;
  roundRect(ctx, cardX + 38, stageY, cardW - 76, stageH, 28);
  const stageGrad = ctx.createLinearGradient(0, stageY, 0, stageY + stageH);
  stageGrad.addColorStop(0, '#EAF8FF');
  stageGrad.addColorStop(0.66, '#FFF7E4');
  stageGrad.addColorStop(1, SEASIDE_PALETTE.pineWood);
  ctx.fillStyle = stageGrad;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  // 三猫立绘排排坐：左黑米、中奶盖、右花卷
  drawPosterCat(ctx, sprites.black, W * 0.5 - 196, stageY + 138, 174, '黑米', '#DFF5EA');
  drawPosterCat(ctx, sprites.ragdoll, W * 0.5, stageY + 124, 198, '奶盖', '#E3F2FD');
  drawPosterCat(ctx, sprites.calico, W * 0.5 + 196, stageY + 138, 174, '花卷', '#FFEAD2');

  // 右上角最高合成阶徽章
  ctx.save();
  ctx.translate(cardX + cardW - 102, stageY + 58);
  drawTierToken(ctx, snapshot.maxTier, 42, sprites, { time: 0 });
  ctx.restore();

  // 5. 段位称号 + 击败百分比 + 海边印章
  const rankY = stageY + stageH + 46;
  ctx.fillStyle = rank.accentColor;
  ctx.font = '900 42px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(rank.title, W * 0.5, rankY);

  ctx.fillStyle = SEASIDE_PALETTE.pineInk;
  ctx.font = '600 22px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText(rank.subtitle, W * 0.5, rankY + 42);

  // 数据三联卡：本局得分 / 最高合成 / 击败摸鱼搭子
  const statY = rankY + 76;
  const statGap = 18;
  const statW = (cardW - 76 - statGap * 2) / 3;
  const statH = 128;
  drawStatCard(ctx, cardX + 38, statY, statW, statH, '本局得分', `${snapshot.score}`, SEASIDE_PALETTE.arcadeGold);
  drawStatCard(
    ctx,
    cardX + 38 + statW + statGap,
    statY,
    statW,
    statH,
    '最高合成',
    maxSpec.name,
    SEASIDE_PALETTE.mintGreen,
  );
  drawStatCard(
    ctx,
    cardX + 38 + (statW + statGap) * 2,
    statY,
    statW,
    statH,
    '击败摸鱼搭子',
    `${rank.beatPercent}%`,
    '#FFD8C9',
  );

  // 海边红泥印章（微倾）
  drawStamp(ctx, cardX + cardW - 118, rankY + 12, rank.stamp);

  // 6. 限定海边配饰兑换码区（或鼓励解锁提示）
  const codeBoxY = statY + statH + 22;
  const codeBoxH = 140;
  roundRect(ctx, cardX + 38, codeBoxY, cardW - 76, codeBoxH, 24);
  if (snapshot.redeemCode) {
    ctx.fillStyle = '#FFF3CC';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = SEASIDE_PALETTE.coralOrange;
    ctx.stroke();

    // 纯 Canvas 矢量小礼盒图标（0 系统 Emoji）
    drawGiftVectorIcon(ctx, cardX + 68, codeBoxY + 32, 24);

    ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
    ctx.font = '800 22px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `已掉落限定海边配饰 · ${snapshot.redeemCode.accessoryName}`,
      cardX + 100,
      codeBoxY + 44,
    );

    // 6 位兑换码大胶囊
    roundRect(ctx, cardX + 68, codeBoxY + 66, 268, 54, 16);
    ctx.fillStyle = SEASIDE_PALETTE.ink;
    ctx.fill();
    ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
    ctx.font = '900 34px "Menlo", "Monaco", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(snapshot.redeemCode.code, cardX + 68 + 134, codeBoxY + 95);

    ctx.fillStyle = SEASIDE_PALETTE.pineInk;
    ctx.font = '600 20px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('回桌面端伴侣面板即可佩戴', cardX + 356, codeBoxY + 84);
    ctx.fillText('给你的黑米 / 花卷 / 奶盖戴上', cardX + 356, codeBoxY + 112);
  } else {
    ctx.fillStyle = '#F6F1E5';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = '#B89B7A';
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = SEASIDE_PALETTE.pineInk;
    ctx.font = '800 24px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('再合成一步「奶盖」或「海边大猫皇」', W * 0.5, codeBoxY + 52);
    ctx.font = '600 20px "PingFang SC", "Hiragino Sans GB", sans-serif';
    ctx.fillStyle = '#82634F';
    ctx.fillText('即可掉落 6 位限定海边配饰兑换码（小墨镜 / 贝壳发卡 / 迷你泳圈）', W * 0.5, codeBoxY + 94);
  }

  // 7. 底部自然导流条 + 右侧可扫真二维码（https://momoyu.dianmm.site/play/）
  const footH = 128;
  const footY = cardY + cardH - footH - 28;
  const footX = cardX + 38;
  const footW = cardW - 76;
  roundRect(ctx, footX, footY, footW, footH, 22);
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.fill();

  const textLeft = footX + 32;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.font = '800 24px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText('想把它养在电脑桌角？去官网领同款活猫', textLeft, footY + 38);

  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.font = '800 23px "Menlo", "PingFang SC", sans-serif';
  ctx.fillText('momoyu.dianmm.site', textLeft, footY + 74);

  ctx.fillStyle = '#BDEAFA';
  ctx.font = '600 17px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.fillText('扫码直接来玩《合成大摸鱼》· 0 下载秒开', textLeft, footY + 104);

  // 右侧清晰可扫真二维码（含充足白底静区）
  const qrBoxSize = 108;
  const qrBoxX = footX + footW - qrBoxSize - 16;
  const qrBoxY = footY + Math.round((footH - qrBoxSize) * 0.5);
  drawPosterQrCode(ctx, POSTER_QR_URL, qrBoxX, qrBoxY, qrBoxSize);

  ctx.restore();
}

function drawPosterCat(
  ctx: Canvas2DContextLike,
  sprite: SpriteImageLike | null | undefined,
  cx: number,
  cy: number,
  size: number,
  name: string,
  haloColor: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy - 6, size * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = haloColor;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  if (isReady(sprite)) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy - 6, size * 0.45, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(sprite, cx - size * 0.48, cy - size * 0.52, size * 0.96, size * 0.96);
    ctx.restore();
  }

  // 姓名小铭牌
  roundRect(ctx, cx - 44, cy + size * 0.34, 88, 30, 15);
  ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '800 18px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, cx, cy + size * 0.34 + 16);
  ctx.restore();
}

function drawStatCard(
  ctx: Canvas2DContextLike,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  badgeBg: string,
): void {
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  roundRect(ctx, x + 16, y + 14, w - 32, 32, 16);
  ctx.fillStyle = badgeBg;
  ctx.fill();

  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.font = '700 18px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w * 0.5, y + 31);

  const fontSize = value.length >= 5 ? 30 : 38;
  ctx.font = `900 ${fontSize}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
  ctx.fillStyle = SEASIDE_PALETTE.ink;
  ctx.fillText(value, x + w * 0.5, y + 88);
}

function drawStamp(ctx: Canvas2DContextLike, cx: number, cy: number, text: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.18);
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 94, 52, 0.12)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = SEASIDE_PALETTE.coralOrange;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
  ctx.font = '900 17px "PingFang SC", "Hiragino Sans GB", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

/** 纯 Canvas 2D 粗墨小礼盒矢量图标（替代系统彩色 Emoji） */
function drawGiftVectorIcon(ctx: Canvas2DContextLike, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = SEASIDE_PALETTE.ink;

  // 礼盒下半身
  roundRect(ctx, 2, size * 0.36, size - 4, size * 0.6, 4);
  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.fill();
  ctx.stroke();

  // 礼盒盖
  roundRect(ctx, 0, size * 0.2, size, size * 0.22, 3);
  ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
  ctx.fill();
  ctx.stroke();

  // 中间丝带
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.2);
  ctx.lineTo(size * 0.5, size * 0.96);
  ctx.stroke();

  // 蝴蝶结双耳
  ctx.beginPath();
  ctx.ellipse(size * 0.34, size * 0.12, size * 0.16, size * 0.1, -0.35, 0, Math.PI * 2);
  ctx.ellipse(size * 0.66, size * 0.12, size * 0.16, size * 0.1, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = SEASIDE_PALETTE.coralOrange;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** 在纯白静区卡片内绘制清晰可扫的 ISO/IEC 18004 真二维码 */
function drawPosterQrCode(
  ctx: Canvas2DContextLike,
  url: string,
  x: number,
  y: number,
  boxSize: number,
): void {
  const qr = encodeQrMatrix(url);
  roundRect(ctx, x, y, boxSize, boxSize, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const quietModules = 2;
  const totalModules = qr.size + quietModules * 2;
  const cell = Math.floor(boxSize / totalModules);
  const drawSize = cell * qr.size;
  const startX = Math.round(x + (boxSize - drawSize) * 0.5);
  const startY = Math.round(y + (boxSize - drawSize) * 0.5);

  ctx.fillStyle = '#111111';
  for (let r = 0; r < qr.size; r++) {
    const row = qr.modules[r];
    for (let c = 0; c < qr.size; c++) {
      if (row[c]) {
        ctx.fillRect(startX + c * cell, startY + r * cell, cell, cell);
      }
    }
  }
}

function drawCloud(ctx: Canvas2DContextLike, cx: number, cy: number, s: number): void {
  ctx.beginPath();
  ctx.arc(cx - 22 * s, cy + 5 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(cx, cy - 5 * s, 24 * s, 0, Math.PI * 2);
  ctx.arc(cx + 24 * s, cy + 5 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
}

function formatTodayLabel(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}
