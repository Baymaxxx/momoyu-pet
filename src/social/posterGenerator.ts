import { formatPostcardInviteLines, posterInvite, INVITE_PAGE } from './inviteLink';
/**
 * Warm Editorial Atelier Postcard & Weekly Report PNG Generator (900x1200).
 * Uses real hand-painted watercolor cat & stamp assets + ISO/IEC 18004 scannable QR codes
 * (verified via Apple Vision), ready for WeChat / Xiaohongshu Cmd+V sharing.
 */
import { ATELIER_STAMP_ART } from './catIcons';
import { renderLiveCatPortraitDataUrl } from './liveCatAvatar';
import { encodeQrMatrix } from './qrMatrix';

export interface PostcardCatSpec {
  breedId: string;
  breedName: string;
  petName: string;
  moodText: string;
  collarColor?: string;
  sunglasses?: boolean;
  headphones?: boolean;
  crown?: boolean;
}

export interface InvitePostcardOptions {
  cat: PostcardCatSpec;
  inviteUrl: string;
  petId: string;
}

export interface WeeklyReportOptions {
  cat: PostcardCatSpec;
  weeklyKeys: number;
  weeklyPets?: number;
  weeklyInteractions: number;
  companionDays?: number;
  weekRangeLabel?: string;
  headline?: string;
  subline?: string;
  stampText?: string;
  totalScore: number;
  unlockedCount: number;
  topPeerName: string;
  siteUrl: string;
}

export interface SavingsReportOptions {
  cat: PostcardCatSpec;
  monthLabel: string; // e.g. '2026年12月'
  estimatedYuan: number;
  filesProcessed: number;
  imageOps: number;
  pdfOps: number;
  toolsUrl?: string;
}

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function loadImage(src: string, timeoutMs = 3000): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => done(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

/**
 * Draw a real, scannable ISO/IEC 18004 QR code with crisp 4-module quiet zone.
 * Keeps dark espresso modules (#27201B) on pure white (#FFFFFF) for instant WeChat / iOS scanning.
 */
export function drawRealQrCode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  text: string,
): void {
  const qr = encodeQrMatrix(text);
  const quiet = 4;
  const totalMods = qr.size + quiet * 2;
  const cell = size / totalMods;

  ctx.save();
  // Clean warm-bordered white card
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2;
  rrect(ctx, x, y, size, size, 16);
  ctx.fill();
  ctx.stroke();

  // Sharp pixel-snapped modules (no sub-pixel gaps)
  const drawSize = Math.ceil(cell * 1.02);
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (!qr.modules[r][c]) continue;
      // Subtle sunset-apricot highlight ONLY on the 3 inner 3x3 finder centers (still high contrast)
      const inCenter =
        (r >= 2 && r <= 4 && c >= 2 && c <= 4) ||
        (r >= 2 && r <= 4 && c >= qr.size - 5 && c <= qr.size - 3) ||
        (r >= qr.size - 5 && r <= qr.size - 3 && c >= 2 && c <= 4);
      ctx.fillStyle = inCenter ? '#c84f22' : '#231c17';
      const px = Math.floor(x + (c + quiet) * cell);
      const py = Math.floor(y + (r + quiet) * cell);
      ctx.fillRect(px, py, drawSize, drawSize);
    }
  }
  ctx.restore();
}

function drawPaperBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fcf7ef');
  bg.addColorStop(0.5, '#f9f2e6');
  bg.addColorStop(1, '#efe4d3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit watercolor wash blobs
  const g1 = ctx.createRadialGradient(180, 180, 20, 180, 180, 380);
  g1.addColorStop(0, 'rgba(228, 104, 53, 0.11)');
  g1.addColorStop(1, 'rgba(228, 104, 53, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  const g2 = ctx.createRadialGradient(w - 150, h - 220, 20, w - 150, h - 220, 340);
  g2.addColorStop(0, 'rgba(232, 180, 118, 0.12)');
  g2.addColorStop(1, 'rgba(232, 180, 118, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper fiber speckles
  ctx.fillStyle = 'rgba(128, 94, 62, 0.035)';
  let seed = 1337;
  for (let i = 0; i < 420; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const fx = seed % w;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const fy = seed % h;
    ctx.fillRect(fx, fy, 2, 2);
  }

  // Editorial card frame with subtle drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(72, 46, 22, 0.10)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#fffdf9';
  rrect(ctx, 54, 54, w - 108, h - 108, 38);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(114, 86, 56, 0.18)';
  ctx.lineWidth = 2;
  rrect(ctx, 54, 54, w - 108, h - 108, 38);
  ctx.stroke();

  // Inner fine stationery rule
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.08)';
  ctx.lineWidth = 1.5;
  rrect(ctx, 70, 70, w - 140, h - 140, 28);
  ctx.stroke();
}

function drawVermilionPostmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  topText: string,
  midText: string,
  botText: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(0.11);

  // Wavy cancellation lines to the left
  ctx.strokeStyle = 'rgba(214, 78, 42, 0.34)';
  ctx.lineWidth = 2.4;
  for (const dy of [-18, 0, 18]) {
    ctx.beginPath();
    ctx.moveTo(-128, dy);
    ctx.bezierCurveTo(-108, dy - 7, -92, dy + 7, -72, dy);
    ctx.stroke();
  }

  // Outer & inner ink rings
  ctx.strokeStyle = 'rgba(214, 78, 42, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(214, 78, 42, 0.85)';
  ctx.textAlign = 'center';
  ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(topText, 0, -21);
  ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(midText, 0, 7);
  ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(botText, 0, 31);
  ctx.restore();
}

async function drawWatercolorCatMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  cat: PostcardCatSpec,
): Promise<void> {
  // Soft cream medallion with warm apricot halo
  const halo = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.32);
  halo.addColorStop(0, 'rgba(228, 104, 53, 0.16)');
  halo.addColorStop(1, 'rgba(250, 246, 239, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.fillStyle = '#faf5ec';
  ctx.strokeStyle = 'rgba(138, 104, 70, 0.22)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner dashed stationery ring
  ctx.strokeStyle = 'rgba(228, 104, 53, 0.26)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Track 0 live 2D cat portrait
  const catUrl = renderLiveCatPortraitDataUrl(cat.breedId, { sizePx: 256, framing: 'head' });
  const catImg = await loadImage(catUrl);
  if (catImg) {
    const drawSz = radius * 1.62;
    ctx.save();
    ctx.shadowColor = 'rgba(72, 46, 22, 0.14)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.drawImage(catImg, cx - drawSz / 2, cy - drawSz / 2, drawSz, drawSz);
    ctx.restore();
  }

  // Collar color charm dot at bottom of medallion if worn
  const collarHex: Record<string, string> = {
    red: '#e46835',
    blue: '#3b8df5',
    pink: '#ec6294',
    green: '#2c8f5d',
  };
  const strap = cat.collarColor ? collarHex[cat.collarColor] : '';
  if (strap) {
    ctx.save();
    ctx.fillStyle = strap;
    ctx.strokeStyle = '#fffdf9';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy + radius - 6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Render equipped watercolor wearable charms neatly beside the medallion
  const charms: string[] = [];
  if (cat.headphones) charms.push(ATELIER_STAMP_ART.headphones);
  if (cat.sunglasses) charms.push(ATELIER_STAMP_ART.sunglasses);
  if (cat.crown) charms.push(ATELIER_STAMP_ART.crown);
  if (charms.length > 0) {
    const imgs = await Promise.all(charms.map(loadImage));
    imgs.forEach((im, idx) => {
      if (!im) return;
      const angle = -0.35 + idx * 0.42;
      const bx = cx + Math.cos(angle) * (radius + 26);
      const by = cy + Math.sin(angle) * (radius + 26);
      ctx.save();
      ctx.fillStyle = '#fffdf9';
      ctx.strokeStyle = 'rgba(228, 104, 53, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.drawImage(im, bx - 24, by - 24, 48, 48);
      ctx.restore();
    });
  }
}

export async function generateInvitePostcardBlob(opts: InvitePostcardOptions): Promise<Blob> {
  const w = 900;
  const h = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPaperBackdrop(ctx, w, h);

  // Top-left kicker pill
  ctx.fillStyle = 'rgba(228, 104, 53, 0.13)';
  rrect(ctx, 106, 108, 272, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#e46835';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('摸摸鱼 · 工位搭子邀请函', 242, 137);

  // Top-right vermilion postmark
  drawVermilionPostmark(ctx, w - 178, 168, 'MOMOYU POST', '工位串门', 'v0.6');

  // Center watercolor cat medallion
  await drawWatercolorCatMedallion(ctx, w / 2, 392, 152, opts.cat);

  // Main Headline
  ctx.fillStyle = '#27201b';
  ctx.textAlign = 'center';
  ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`「${opts.cat.petName || '摸摸鱼'}」喊你来做工位搭子`, w / 2, 622);

  ctx.fillStyle = '#76695e';
  ctx.font = '600 25px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`品种：${opts.cat.breedName} · ${opts.cat.moodText || '工位陪敲键盘中'}`, w / 2, 670);

  // Mutual gift banner with real watercolor headphones icon
  ctx.fillStyle = 'rgba(228, 104, 53, 0.11)';
  ctx.strokeStyle = 'rgba(228, 104, 53, 0.24)';
  ctx.lineWidth = 1.5;
  rrect(ctx, 118, 712, w - 236, 74, 37);
  ctx.fill();
  ctx.stroke();

  const hpImg = await loadImage(ATELIER_STAMP_ART.headphones);
  if (hpImg) {
    ctx.drawImage(hpImg, 146, 725, 48, 48);
  }
  ctx.fillStyle = '#c84f22';
  ctx.font = '700 23px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('互加搭子，双方立刻各解锁「工位降噪头戴耳机」', w / 2 + 20, 758);

  // Dashed postcard fold divider
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(106, 834);
  ctx.lineTo(w - 106, 834);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bottom Left Info + Right REAL Scannable QR Code
  const qrUrl = posterInvite(opts.inviteUrl || INVITE_PAGE);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201b';
  ctx.font = '800 27px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('扫码或打开链接 · 3 秒牵手串门', 108, 892, 466);

  ctx.fillStyle = '#76695e';
  ctx.font = '600 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`搭子 ID：${opts.petId}`, 108, 932, 466);
  ctx.fillText('Mac / Windows 跨桌面双猫实时互动', 108, 966, 466);

  // Dedicated readable invite link pill on the postcard itself
  ctx.fillStyle = '#faf3e8';
  ctx.strokeStyle = 'rgba(228, 104, 53, 0.30)';
  ctx.lineWidth = 1.5;
  rrect(ctx, 108, 990, 466, 98, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#8b7b6c';
  ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('专属邀请链接', 126, 1018);

  const linkLines = formatPostcardInviteLines(qrUrl, 34);
  ctx.fillStyle = '#c84f22';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  if (linkLines.length === 1) {
    ctx.fillText(linkLines[0], 126, 1056, 430);
  } else {
    ctx.fillText(linkLines[0], 126, 1046, 430);
    ctx.fillText(linkLines[1], 126, 1072, 430);
  }

  drawRealQrCode(ctx, w - 306, 864, 200, qrUrl);
  ctx.fillStyle = '#8b7b6c';
  ctx.textAlign = 'center';
  ctx.font = '600 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('长按识别 / 扫码接受邀请', w - 206, 1090);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('海报生成失败'))), 'image/png');
  });
}

export async function generateWeeklyReportBlob(opts: WeeklyReportOptions): Promise<Blob> {
  const w = 900;
  const h = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1) Warm cream parchment backdrop + subtle paper grain
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fcf7ef');
  bg.addColorStop(0.55, '#f8f0e3');
  bg.addColorStop(1, '#f3e8d6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(128, 94, 62, 0.04)';
  let seed = 202612;
  for (let i = 0; i < 420; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const fx = seed % w;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const fy = seed % h;
    ctx.fillRect(fx, fy, 2, 2);
  }

  // Top 14px seaside red-white awning stripe
  const stripeW = 36;
  for (let sx = 0; sx < w; sx += stripeW) {
    ctx.fillStyle = (sx / stripeW) % 2 === 0 ? '#e46835' : '#fff9e9';
    ctx.fillRect(sx, 0, stripeW, 14);
  }
  ctx.fillStyle = '#27201b';
  ctx.fillRect(0, 14, w, 2.5);

  // Double-line stationery card frame (inset 28px, radius 26px)
  ctx.fillStyle = '#fffdf9';
  rrect(ctx, 28, 34, w - 56, h - 62, 26);
  ctx.fill();
  ctx.strokeStyle = '#27201b';
  ctx.lineWidth = 2.5;
  rrect(ctx, 28, 34, w - 56, h - 62, 26);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 1.5;
  rrect(ctx, 42, 48, w - 84, h - 90, 20);
  ctx.stroke();

  // 2) Top Header (y: 72-176)
  ctx.fillStyle = '#fff1e6';
  rrect(ctx, 76, 76, 304, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#e46835';
  ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('摸摸鱼 · 本周陪你上班周报', 228, 104);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#76695e';
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const rangeText = opts.weekRangeLabel || '本周暖纸存档';
  ctx.fillText(rangeText, 82, 152);

  // Tilted double-ring vermilion postmark (-10deg)
  ctx.save();
  ctx.translate(w - 154, 134);
  ctx.rotate((-10 * Math.PI) / 180);
  ctx.strokeStyle = 'rgba(214, 78, 42, 0.78)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(214, 78, 42, 0.88)';
  ctx.textAlign = 'center';
  ctx.font = '800 8.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('MOMOYU WEEKLY', 0, -18);
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText((opts.stampText || '全勤陪敲').slice(0, 6), 0, 6);
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('暖纸存档', 0, 27);
  ctx.restore();

  // 3) Center Cat Portrait Frame (y: 196-536, 240x240 warm white rounded frame)
  const frameX = (w - 240) / 2;
  const frameY = 196;
  ctx.save();
  ctx.fillStyle = '#faf5ec';
  ctx.strokeStyle = '#27201b';
  ctx.lineWidth = 2.5;
  rrect(ctx, frameX, frameY, 240, 240, 32);
  ctx.fill();
  ctx.stroke();

  // Soft sky-cream studio tint inside frame
  const stageGrad = ctx.createLinearGradient(frameX, frameY, frameX, frameY + 240);
  stageGrad.addColorStop(0, '#e6f6ff');
  stageGrad.addColorStop(1, '#fff6df');
  ctx.fillStyle = stageGrad;
  rrect(ctx, frameX + 8, frameY + 8, 224, 224, 24);
  ctx.fill();

  const allowedBreed =
    opts.cat.breedId === 'ragdoll' || opts.cat.breedId === 'calico' || opts.cat.breedId === 'black'
      ? opts.cat.breedId
      : 'ragdoll';
  const catUrl = renderLiveCatPortraitDataUrl(allowedBreed, { sizePx: 256, framing: 'head' });
  const catImg = await loadImage(catUrl);
  if (catImg) {
    const pad = 20;
    const target = 240 - pad * 2;
    const scale = Math.min(target / (catImg.naturalWidth || 1), target / (catImg.naturalHeight || 1));
    const dw = (catImg.naturalWidth || target) * scale;
    const dh = (catImg.naturalHeight || target) * scale;
    ctx.drawImage(catImg, frameX + (240 - dw) / 2, frameY + (240 - dh) / 2, dw, dh);
  }
  ctx.restore();

  // Headline & subline
  ctx.textAlign = 'center';
  ctx.fillStyle = '#27201b';
  ctx.font = '800 38px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText((opts.headline || '这周也在你的电脑桌角').slice(0, 14), w / 2, 488);

  const breedLabel =
    allowedBreed === 'calico' ? '三花猫' : allowedBreed === 'black' ? '小黑猫' : '布偶猫';
  const sub = (opts.subline || '这周键盘敲得噼啪响，周末好好歇着呀。').slice(0, 18);
  ctx.fillStyle = '#6b5d52';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`${breedLabel} · ${sub}`, w / 2, 530);

  // 4) 2x2 Warm Stat Cards (y: 576-824, 366x112 each)
  const weeklyKeys = Math.max(0, Math.round(opts.weeklyKeys || 0));
  const weeklyPets = Math.max(0, Math.round(opts.weeklyPets ?? 0));
  const weeklyInteractions = Math.max(0, Math.round(opts.weeklyInteractions || 0));
  const companionDays = Math.max(1, Math.min(7, Math.round(opts.companionDays ?? 5)));

  const gridCards = [
    { label: '本周敲键数', val: `${weeklyKeys.toLocaleString()} 次`, color: '#e46835', col: 0, row: 0 },
    { label: '摸头呼噜数', val: `${weeklyPets.toLocaleString()} 次`, color: '#27201b', col: 1, row: 0 },
    { label: '搭子串门数', val: `${weeklyInteractions.toLocaleString()} 次`, color: '#27201b', col: 0, row: 1 },
    { label: '本周陪伴天数', val: `${companionDays} 天`, color: '#196743', col: 1, row: 1 },
  ];

  const cardW = 366;
  const cardH = 112;
  const gapX = 24;
  const gapY = 20;
  const startX = (w - (cardW * 2 + gapX)) / 2;
  const startY = 576;

  for (const c of gridCards) {
    const cx = startX + c.col * (cardW + gapX);
    const cy = startY + c.row * (cardH + gapY);
    // Hard ink shadow 0 4px 0 #27201b
    ctx.fillStyle = '#27201b';
    rrect(ctx, cx, cy + 4, cardW, cardH, 18);
    ctx.fill();

    ctx.fillStyle = '#fffdf8';
    ctx.strokeStyle = '#27201b';
    ctx.lineWidth = 2;
    rrect(ctx, cx, cy, cardW, cardH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#6b5d52';
    ctx.font = '700 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(c.label, cx + 26, cy + 38);

    ctx.fillStyle = c.color;
    ctx.font = '800 40px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif';
    ctx.fillText(c.val, cx + 26, cy + 90);
  }

  // 5) Bottom Dashed Ticket Stub + Real QR Code (y: 866-1136)
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.30)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(74, 866);
  ctx.lineTo(w - 74, 866);
  ctx.stroke();
  ctx.setLineDash([]);

  const qrTarget = 'https://momoyu.dianmm.site/square/';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201b';
  ctx.font = '800 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('把小猫养在电脑桌角', 78, 944);

  ctx.fillStyle = '#6b5d52';
  ctx.font = '600 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('不吵不闹 · 敲键盘就陪你打气', 78, 992);
  ctx.fillText('逛逛猫猫广场，云吸同款工位小猫', 78, 1030);

  ctx.fillStyle = '#e46835';
  ctx.font = '700 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('momoyu.dianmm.site/square/', 78, 1084);

  drawRealQrCode(ctx, w - 274, 896, 196, qrTarget);
  ctx.fillStyle = '#76695e';
  ctx.textAlign = 'center';
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('扫码逛猫猫广场', w - 176, 1116);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('周报生成失败'))), 'image/png');
  });
}

/**
 * 卡片 A：「本月反会员税省钱战报卡」（严格 900 × 1200 px，3:4 竖版）
 * 严格遵循 growth-retention-design-spec.md 第 2 节 卡片 A 坐标与对比度红线：
 * - 118px 超级大数字 ¥XXX + 松林绿「0 字节上传」双线邮戳 + 暖纸实绩舞台卡 + 92x92 真二维码
 * - 0 联网上传，270x360 小红书双列缩略图 1 秒可读
 */
export async function generateSavingsReportBlob(opts: SavingsReportOptions): Promise<Blob> {
  const w = 900;
  const h = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 1) Warm cream parchment base + subtle dot grid (M2 editorial paper)
  ctx.fillStyle = '#FAF6EF';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = 'rgba(138, 108, 76, 0.08)';
  for (let y = 36; y < h - 36; y += 28) {
    for (let x = 36; x < w - 36; x += 28) {
      ctx.beginPath();
      ctx.arc(x, y, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Outer editorial card frame (36px safe margin)
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2.5;
  rrect(ctx, 36, 36, w - 72, h - 72, 36);
  ctx.stroke();

  // 2) Top Header (y: 78-132)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#B84417';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`MOMOYU REPORT · ${opts.monthLabel || '本月战报'}`, 72, 114);

  // Pine-green double-line tilted stamp (center 752, 112, -8deg, safely away from extreme top-right)
  ctx.save();
  ctx.translate(752, 112);
  ctx.rotate((-8 * Math.PI) / 180);
  ctx.strokeStyle = '#2C8F5D';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 4]);
  rrect(ctx, -74, -24, 148, 48, 12);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(44, 143, 93, 0.48)';
  ctx.lineWidth = 1.2;
  rrect(ctx, -68, -18, 136, 36, 8);
  ctx.stroke();
  ctx.fillStyle = '#1F6F46';
  ctx.textAlign = 'center';
  ctx.font = '800 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('0 字节上传', 0, 7);
  ctx.restore();

  // 3) Emotional Headline + 118px Mega Number (y: 176-286)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#76695E';
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('本月工位小猫帮你硬刚掉会员费', 72, 198);

  const yuanDisplay = Math.max(0, Math.round(opts.estimatedYuan));
  const heroNum = `¥${yuanDisplay}`;
  ctx.fillStyle = '#E46835';
  ctx.font = '900 118px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif';
  ctx.fillText(heroNum, 68, 304);
  const heroWidth = ctx.measureText(heroNum).width;

  ctx.fillStyle = '#27201B';
  ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('预计省下', 68 + heroWidth + 18, 298);

  // 4) Warm Paper Stage Card (x:72, y:332, w:756, h:462, rx:32)
  const cardX = 72;
  const cardY = 332;
  const cardW = 756;
  const cardH = 462;
  ctx.fillStyle = '#F2EBE0';
  rrect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Upper half: left live 2D cat (h:240) + right 2 big stat blocks
  const catUrl = renderLiveCatPortraitDataUrl(opts.cat.breedId, { sizePx: 280, framing: 'head' });
  const catImg = await loadImage(catUrl);
  // Subtle warm circular halo behind cat
  ctx.save();
  ctx.fillStyle = '#FAF6EF';
  ctx.beginPath();
  ctx.arc(cardX + 156, cardY + 138, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (catImg) {
    ctx.save();
    ctx.shadowColor = 'rgba(62, 40, 18, 0.12)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.drawImage(catImg, cardX + 36, cardY + 18, 240, 240);
    ctx.restore();
  }

  const safeImageOps = Math.max(0, Math.round(opts.imageOps || 0));
  const safePdfOps = Math.max(0, Math.round(opts.pdfOps || 0));
  const safeFiles = Math.max(Math.round(opts.filesProcessed || 0), safeImageOps + safePdfOps);

  const statX = cardX + 324;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201B';
  ctx.font = '800 54px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif';
  ctx.fillText(`${safeFiles} 个`, statX, cardY + 98);
  ctx.fillStyle = '#76695E';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('本地离线处理文件', statX, cardY + 132);

  ctx.fillStyle = '#2C8F5D';
  ctx.font = '800 54px -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif';
  ctx.fillText('0 KB', statX, cardY + 214);
  ctx.fillStyle = '#76695E';
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('文件上传云端记录', statX, cardY + 248);

  // Dashed receipt divider between upper & lower halves
  const splitY = cardY + 278;
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(cardX + 34, splitY);
  ctx.lineTo(cardX + cardW - 34, splitY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Lower half: 3 clean receipt detail rows
  const rows = [
    { label: '证件 / 报销压图', val: `${safeImageOps} 次` },
    { label: '发票 4合1 / PDF 合并', val: `${safePdfOps} 次` },
    { label: '反会员税对象', val: '压图 VIP / PDF 会员' },
  ];
  rows.forEach((row, idx) => {
    const ry = splitY + 50 + idx * 52;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#76695E';
    ctx.font = '600 23px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(row.label, cardX + 36, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#27201B';
    ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(row.val, cardX + cardW - 36, ry);
  });

  // 5) Cat One-line Quote Pill (x:72, y:836, w:756, h:92, rx:22)
  ctx.fillStyle = '#FFFFFF';
  rrect(ctx, 72, 836, 756, 92, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Warm paw print icon on left of quote
  ctx.save();
  ctx.translate(116, 882);
  ctx.fillStyle = '#E46835';
  ctx.beginPath();
  ctx.ellipse(0, 6, 11, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [px, py] of [
    [-11, -5],
    [-4, -10],
    [4, -10],
    [11, -5],
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201B';
  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('「不收一分会员费，多给本喵摸两下头就行。」', 148, 891);

  // 6) Bottom Divider & Acquisition Row (y:988-1128)
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(72, 988);
  ctx.lineTo(w - 72, 988);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201B';
  ctx.font = '800 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('摸摸鱼 Momoyu · 免费离线桌面小猫', 72, 1054);

  ctx.fillStyle = '#76695E';
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('官网免装试用或领桌面版：momoyu.dianmm.site/tools', 72, 1094);

  // Real scannable 92x92 QR Code (x:736, y:1018)
  drawRealQrCode(ctx, 736, 1018, 92, opts.toolsUrl || 'https://momoyu.dianmm.site/tools');

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('省钱战报卡生成失败'))), 'image/png');
  });
}

/** Best-effort copy PNG blob directly to OS clipboard without falling back to a download. */
export async function copyPosterImageOnly(blob: Blob, timeoutMs = 1500): Promise<boolean> {
  try {
    if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      const writePromise = navigator.clipboard
        .write([new ClipboardItem({ 'image/png': blob })])
        .then(() => true)
        .catch(() => false);
      const timeoutPromise = new Promise<boolean>((resolve) => {
        window.setTimeout(() => resolve(false), timeoutMs);
      });
      return await Promise.race([writePromise, timeoutPromise]);
    }
  } catch {
    // WKWebView / WebView2 may restrict clipboard image write
  }
  return false;
}

/** Triggers a clean PNG file download for the generated poster blob. */
export function downloadPosterBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Copy PNG blob directly to OS clipboard when supported; falls back to instant PNG download. */
export async function copyOrDownloadPoster(blob: Blob, filename: string): Promise<'copied' | 'downloaded'> {
  if (await copyPosterImageOnly(blob)) {
    return 'copied';
  }
  downloadPosterBlob(blob, filename);
  return 'downloaded';
}
