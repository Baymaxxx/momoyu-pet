import { ATELIER_PROP_ART, ATELIER_STAMP_ART } from '../social/catIcons';
import { renderLiveCatPortraitDataUrl } from '../social/liveCatAvatar';
import { encodeQrMatrix } from '../social/qrMatrix';

export type NeonBreedId = 'ragdoll' | 'calico' | 'black';
export type ShareCardStyle = 'license' | 'receipt';

export interface ShareCardPayload {
  ownerName: string;
  petName: string;
  breedId: NeonBreedId;
  quote: string;
  sprintHits: number;
  hasTested: boolean;
  style: ShareCardStyle;
  siteUrl: string;
}

export interface RankProfile {
  title: string;
  beatPct: number;
  stampText: string;
  coffeeCups: number;
}

export const NEON_BREED_META: Record<
  NeonBreedId,
  { name: string; vibe: string; accent: string; softBg: string }
> = {
  ragdoll: {
    name: '布偶猫',
    vibe: '冰蓝甜眸 · 温柔监工',
    accent: '#3b7dd8',
    softBg: '#eef4fb',
  },
  calico: {
    name: '三花猫',
    vibe: '戏精甜妹 · 抢键高手',
    accent: '#d44e28',
    softBg: '#fdf1e7',
  },
  black: {
    name: '小黑猫',
    vibe: '星星绿眼 · 摸鱼搭子',
    accent: '#2c7a52',
    softBg: '#edf5ef',
  },
};

export function evaluateSprintRank(hits: number, hasTested: boolean): RankProfile {
  if (!hasTested || hits <= 0) {
    return {
      title: '优雅吸猫常驻顾问',
      beatPct: 86,
      stampText: '核准摸鱼',
      coffeeCups: 2,
    };
  }
  if (hits >= 45) {
    return {
      title: '无影猫爪键盘侠王',
      beatPct: 99,
      stampText: '手速封神',
      coffeeCups: 4,
    };
  }
  if (hits >= 34) {
    return {
      title: '光速摸鱼大宗师',
      beatPct: 93,
      stampText: '宗师认证',
      coffeeCups: 3,
    };
  }
  if (hits >= 22) {
    return {
      title: '工位节拍领跑员',
      beatPct: 81,
      stampText: '带薪合格',
      coffeeCups: 2,
    };
  }
  return {
    title: '松弛感晒太阳专员',
    beatPct: 68,
    stampText: '佛系摸鱼',
    coffeeCups: 1,
  };
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadAssetImage(src: string): Promise<HTMLImageElement | null> {
  const existing = imageCache.get(src);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawScannableQr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  url: string,
): void {
  const qr = encodeQrMatrix(url || 'https://momoyu.dianmm.site/');
  const quiet = 4;
  const totalMods = qr.size + quiet * 2;
  const cell = size / totalMods;

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(94, 67, 42, 0.24)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, x, y, size, size, 16);
  ctx.fill();
  ctx.stroke();

  const drawSize = Math.ceil(cell * 1.03);
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (!qr.modules[r][c]) continue;
      const inCenter =
        (r >= 2 && r <= 4 && c >= 2 && c <= 4) ||
        (r >= 2 && r <= 4 && c >= qr.size - 5 && c <= qr.size - 3) ||
        (r >= qr.size - 5 && r <= qr.size - 3 && c >= 2 && c <= 4);
      ctx.fillStyle = inCenter ? '#c84621' : '#1e1612';
      const px = Math.floor(x + (c + quiet) * cell);
      const py = Math.floor(y + (r + quiet) * cell);
      ctx.fillRect(px, py, drawSize, drawSize);
    }
  }
  ctx.restore();
}

function drawVermilionSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  topLabel: string,
  centerLabel: string,
  bottomLabel: string,
  angle = -0.14,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.strokeStyle = 'rgba(212, 78, 40, 0.86)';
  ctx.fillStyle = 'rgba(212, 78, 40, 0.07)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(202, 66, 28, 0.92)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '700 13px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(topLabel, 0, -25);

  ctx.font = '900 22px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(centerLabel, 0, 2);

  ctx.font = '700 12px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(bottomLabel, 0, 27);

  ctx.restore();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const chars = Array.from(text.trim());
  const lines: string[] = [];
  let line = '';
  for (const ch of chars) {
    const candidate = line + ch;
    if (ctx.measureText(candidate).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

function drawPaperSpeckles(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = 'rgba(116, 86, 56, 0.045)';
  let seed = 4209;
  for (let i = 0; i < 520; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % w;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % h;
    ctx.fillRect(x, y, 2, 2);
  }
}

function formatTodayBadge(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

async function drawLicenseStyle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  payload: ShareCardPayload,
  rank: RankProfile,
): Promise<void> {
  const meta = NEON_BREED_META[payload.breedId];
  const [catImg, coffeeImg, headphonesImg] = await Promise.all([
    loadAssetImage(renderLiveCatPortraitDataUrl(payload.breedId, { sizePx: 256, framing: 'head' })),
    loadAssetImage(ATELIER_PROP_ART.coffee),
    loadAssetImage(ATELIER_STAMP_ART.headphones),
  ]);

  // Warm cotton paper backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fbf5ea');
  bg.addColorStop(0.55, '#f6ede0');
  bg.addColorStop(1, '#ece0ce');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow1 = ctx.createRadialGradient(170, 180, 20, 170, 180, 360);
  glow1.addColorStop(0, 'rgba(212, 78, 40, 0.10)');
  glow1.addColorStop(1, 'rgba(212, 78, 40, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, w, h);

  const glow2 = ctx.createRadialGradient(w - 150, h - 220, 20, w - 150, h - 220, 350);
  glow2.addColorStop(0, 'rgba(44, 122, 82, 0.09)');
  glow2.addColorStop(1, 'rgba(44, 122, 82, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, w, h);

  drawPaperSpeckles(ctx, w, h);

  // Main stationery card
  ctx.save();
  ctx.shadowColor = 'rgba(56, 36, 18, 0.12)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#fffdf8';
  roundRectPath(ctx, 48, 48, w - 96, h - 96, 36);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(94, 67, 42, 0.22)';
  ctx.lineWidth = 2.2;
  roundRectPath(ctx, 48, 48, w - 96, h - 96, 36);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(94, 67, 42, 0.09)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, 64, 64, w - 128, h - 128, 26);
  ctx.stroke();

  // Header band
  ctx.fillStyle = '#d44e28';
  ctx.font = '800 18px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('摸摸鱼工位事务所 · 2026 核发', 96, 118);

  ctx.fillStyle = '#8a7566';
  ctx.font = '700 17px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`NO. MMY-${formatTodayBadge().replace(/\./g, '')}`, w - 96, 118);

  // Title
  ctx.fillStyle = '#221914';
  ctx.font = '900 46px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('工位带薪吸猫许可证', 94, 178);

  // Horizontal rule
  ctx.strokeStyle = 'rgba(94, 67, 42, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(94, 204);
  ctx.lineTo(w - 94, 204);
  ctx.stroke();

  // Portrait Showcase Box
  const portraitX = 94;
  const portraitY = 232;
  const portraitSize = 274;
  ctx.fillStyle = meta.softBg;
  roundRectPath(ctx, portraitX, portraitY, portraitSize, portraitSize, 30);
  ctx.fill();
  ctx.strokeStyle = 'rgba(94, 67, 42, 0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (catImg) {
    const pad = 20;
    ctx.drawImage(catImg, portraitX + pad, portraitY + pad, portraitSize - pad * 2, portraitSize - pad * 2);
  }

  // Right Profile Info next to Portrait
  const infoX = 402;
  ctx.textAlign = 'left';

  ctx.fillStyle = '#8a7566';
  ctx.font = '700 17px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('持证工位打工人', infoX, 266);

  ctx.fillStyle = '#221914';
  ctx.font = '900 36px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(payload.ownerName.trim() || '工位摸鱼专员', infoX, 314);

  ctx.fillStyle = '#8a7566';
  ctx.font = '700 17px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('常驻拍键主子', infoX, 364);

  ctx.fillStyle = '#221914';
  ctx.font = '800 28px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(`${payload.petName.trim() || '奶盖'}（${meta.name}）`, infoX, 404);

  ctx.fillStyle = '#5d4a3d';
  ctx.font = '600 18px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(meta.vibe, infoX, 438);

  // Rank Badge pill
  ctx.fillStyle = 'rgba(212, 78, 40, 0.12)';
  roundRectPath(ctx, infoX, 456, 398, 48, 14);
  ctx.fill();
  ctx.fillStyle = '#b83d1b';
  ctx.font = '800 22px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(`段位：${rank.title}`, infoX + 18, 488);

  // Vermilion stamp overlapping top-right corner
  drawVermilionSeal(ctx, w - 156, 264, 62, '摸摸鱼核准', rank.stampText, formatTodayBadge(), 0.15);

  // Speed & Beat Stats Strip
  const statY = 538;
  ctx.fillStyle = '#fbf6ec';
  ctx.strokeStyle = 'rgba(94, 67, 42, 0.15)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, 94, statY, w - 188, 134, 24);
  ctx.fill();
  ctx.stroke();

  const cols = [
    {
      label: payload.hasTested ? '5 秒狂拍战绩' : '默认拍键手感',
      value: payload.hasTested ? `${payload.sprintHits} 键` : '丝滑在线',
      accent: '#d44e28',
    },
    {
      label: '工位搭子排行',
      value: `打败 ${rank.beatPct}%`,
      accent: '#2c7a52',
    },
    {
      label: '白嫖 8 款工具',
      value: '省 ¥385/年',
      accent: '#221914',
    },
  ];
  const colW = (w - 188) / 3;
  cols.forEach((col, i) => {
    const cx = 94 + colW * i + colW / 2;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(94, 67, 42, 0.14)';
      ctx.beginPath();
      ctx.moveTo(94 + colW * i, statY + 26);
      ctx.lineTo(94 + colW * i, statY + 108);
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8a7566';
    ctx.font = '700 17px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(col.label, cx, statY + 48);

    ctx.fillStyle = col.accent;
    ctx.font = '900 32px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(col.value, cx, statY + 96);
  });

  // Quote Block
  const quoteY = 702;
  ctx.fillStyle = '#fff9f1';
  ctx.strokeStyle = 'rgba(212, 78, 40, 0.24)';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, 94, quoteY, w - 188, 146, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8a7566';
  ctx.font = '700 16px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('— 今日工位摸鱼宣言 —', w / 2, quoteY + 38);

  ctx.fillStyle = '#221914';
  ctx.font = '800 30px -apple-system, "PingFang SC", sans-serif';
  const quoteText = `“${payload.quote.trim() || '表面改需求，实则跟猫贴贴'}”`;
  const lines = wrapLines(ctx, quoteText, w - 252);
  lines.forEach((line, idx) => {
    const yPos = lines.length === 1 ? quoteY + 95 : quoteY + 80 + idx * 40;
    ctx.fillText(line, w / 2, yPos);
  });

  // Perforated tear divider
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(94, 67, 42, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(86, 886);
  ctx.lineTo(w - 86, 886);
  ctx.stroke();
  ctx.restore();

  // Bottom viral CTA + real scannable QR
  if (coffeeImg) ctx.drawImage(coffeeImg, 96, 926, 62, 62);
  if (headphonesImg) ctx.drawImage(headphonesImg, 162, 926, 62, 62);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#221914';
  ctx.font = '900 28px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('扫码测手速，领你的工位猫', 96, 1028);

  ctx.fillStyle = '#5d4a3d';
  ctx.font = '600 19px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('零下载撸活猫 · 白嫖 8 款离线神器 · MIT 免费开源', 96, 1064);

  ctx.fillStyle = '#d44e28';
  ctx.font = '800 20px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('momoyu.dianmm.site  ·  Mac 8.3MB / Win 4.5MB', 96, 1100);

  drawScannableQr(ctx, w - 270, 916, 184, payload.siteUrl);
}

async function drawReceiptStyle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  payload: ShareCardPayload,
  rank: RankProfile,
): Promise<void> {
  const meta = NEON_BREED_META[payload.breedId];
  const [catImg] = await Promise.all([
    loadAssetImage(renderLiveCatPortraitDataUrl(payload.breedId, { sizePx: 256, framing: 'head' })),
  ]);

  // Warm kraft table background
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#eadbc7');
  bg.addColorStop(1, '#dfd0bc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  drawPaperSpeckles(ctx, w, h);

  // Sawtooth thermal receipt body
  const rx = 86;
  const rw = w - 172;
  const ry = 66;
  const rh = h - 132;
  const toothW = 22;
  const toothH = 12;

  ctx.save();
  ctx.shadowColor = 'rgba(56, 36, 18, 0.18)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#fffefb';
  ctx.beginPath();
  ctx.moveTo(rx, ry + toothH);
  for (let x = rx; x < rx + rw; x += toothW) {
    ctx.lineTo(x + toothW / 2, ry);
    ctx.lineTo(Math.min(rx + rw, x + toothW), ry + toothH);
  }
  ctx.lineTo(rx + rw, ry + rh - toothH);
  for (let x = rx + rw; x > rx; x -= toothW) {
    ctx.lineTo(x - toothW / 2, ry + rh);
    ctx.lineTo(Math.max(rx, x - toothW), ry + rh - toothH);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Top center cat & receipt heading
  if (catImg) {
    ctx.drawImage(catImg, w / 2 - 66, 102, 132, 132);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#221914';
  ctx.font = '900 36px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('摸摸鱼 · 今日带薪摸鱼小票', w / 2, 274);

  ctx.fillStyle = '#8a7566';
  ctx.font = '700 17px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(`出票日期 ${formatTodayBadge()}  ·  工位核验联`, w / 2, 308);

  const drawDashed = (y: number) => {
    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(94, 67, 42, 0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rx + 46, y);
    ctx.lineTo(rx + rw - 46, y);
    ctx.stroke();
    ctx.restore();
  };

  drawDashed(334);

  // Line items
  const rows: Array<[string, string, string?]> = [
    ['持票打工人', payload.ownerName.trim() || '工位摸鱼专员'],
    ['常驻桌面主子', `${payload.petName.trim() || '奶盖'}（${meta.name}）`],
    [
      payload.hasTested ? '5 秒狂拍手速' : '工位手速评级',
      payload.hasTested ? `${payload.sprintHits} 键 · 打败 ${rank.beatPct}%` : `丝滑在线 · 打败 ${rank.beatPct}%`,
      '#d44e28',
    ],
    ['获封段位称号', rank.title, '#221914'],
    ['续命冰美式配额', `× ${rank.coffeeCups} 杯 · 电量满格`],
    ['离线压图 + 发票4合1 等8款神器', '¥0.00（省 ¥385）', '#2c7a52'],
    ['老板来了防社死雷达', '已开启 · 秒躲屏幕边'],
  ];

  let curY = 382;
  for (const [k, v, color] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6d594b';
    ctx.font = '650 21px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(k, rx + 50, curY);

    ctx.textAlign = 'right';
    ctx.fillStyle = color || '#221914';
    ctx.font = '800 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(v, rx + rw - 50, curY);
    curY += 54;
  }

  drawDashed(curY - 12);

  // Quote highlight
  ctx.textAlign = 'center';
  ctx.fillStyle = '#221914';
  ctx.font = '800 26px -apple-system, "PingFang SC", sans-serif';
  const qLines = wrapLines(ctx, `“${payload.quote.trim() || '表面改需求，实则跟猫贴贴'}”`, rw - 110);
  qLines.forEach((line, idx) => {
    ctx.fillText(line, w / 2, curY + 38 + idx * 36);
  });

  // Stamp on right side of receipt
  drawVermilionSeal(ctx, rx + rw - 128, 396, 56, '今日账单', '已回本', 'MIT免费', -0.18);

  drawDashed(882);

  // Bottom QR & CTA
  ctx.textAlign = 'left';
  ctx.fillStyle = '#221914';
  ctx.font = '900 26px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('扫码打印你的摸鱼小票', rx + 50, 956);

  ctx.fillStyle = '#5d4a3d';
  ctx.font = '650 18px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('不用下载，打开网页就能撸真活猫', rx + 50, 994);
  ctx.fillText('顺手白嫖 8 款断网可用的办公神器', rx + 50, 1024);

  ctx.fillStyle = '#d44e28';
  ctx.font = '800 20px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('https://momoyu.dianmm.site/', rx + 50, 1068);

  drawScannableQr(ctx, rx + rw - 226, 904, 178, payload.siteUrl);
}

export async function renderNeonShareCardPng(payload: ShareCardPayload): Promise<string> {
  const width = 900;
  const height = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const rank = evaluateSprintRank(payload.sprintHits, payload.hasTested);
  if (payload.style === 'receipt') {
    await drawReceiptStyle(ctx, width, height, payload, rank);
  } else {
    await drawLicenseStyle(ctx, width, height, payload, rank);
  }

  return canvas.toDataURL('image/png');
}
