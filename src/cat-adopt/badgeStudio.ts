/**
 * 自家猫海边工牌 / 透明桌面挂件纯浏览器本地 Canvas 合成模块（100% 不离本机、0 服务器上传）。
 * 懒加载接入 /cat/ 页面，不增加首屏初始 JS 体积。
 */

import { encodeQrMatrix } from '../social/qrMatrix';
import crownPngUrl from '../assets/shell-loot/seedream55_shell_crown.png';
import badgeCnPngUrl from '../assets/shell-loot/seedream55_cat_badge_cn.png';

export type BadgeTemplateId = 'polaroid' | 'shell' | 'starlight';

export interface CatBadgeInput {
  photo: HTMLImageElement;
  catName: string;
  motto: string;
  dateText: string;
  template: BadgeTemplateId;
  useCrown: boolean;
  useCnBadge: boolean;
  photoZoom: number; // 1.0 - 1.8
}

export const BADGE_QR_URL = 'https://momoyu.dianmm.site/cat/?src=cat_badge';
const qrMatrix = encodeQrMatrix(BADGE_QR_URL);

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadAsset(url: string): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(url);
  if (cached) return cached;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

export function getSeedreamBadgeStickerUrls(): { crown: string; cnBadge: string } {
  return { crown: crownPngUrl, cnBadge: badgeCnPngUrl };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCoverPhoto(
  ctx: CanvasRenderingContext2D,
  photo: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1,
): void {
  if (!photo || photo.naturalWidth === 0 || photo.naturalHeight === 0) return;
  const sw = photo.naturalWidth;
  const sh = photo.naturalHeight;
  const scale = Math.max(dw / sw, dh / sh) * Math.max(1, Math.min(2, zoom));
  const rw = sw * scale;
  const rh = sh * scale;
  const ox = dx + (dw - rw) / 2;
  const oy = dy + (dh - rh) / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, ox, oy, rw, rh);
}

function drawScallopRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  petals = 18,
  amplitude = 14,
): void {
  ctx.beginPath();
  const steps = petals * 12;
  for (let i = 0; i <= steps; i += 1) {
    const a = (i / steps) * Math.PI * 2;
    const r = radius + Math.abs(Math.sin((a * petals) / 2)) * amplitude;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawQrBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  boxSize: number,
  strokeColor: string,
): void {
  roundRect(ctx, x, y, boxSize, boxSize, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = strokeColor;
  ctx.stroke();

  const pad = 12;
  const cell = (boxSize - pad * 2) / qrMatrix.size;
  ctx.fillStyle = '#111111';
  for (let r = 0; r < qrMatrix.size; r += 1) {
    for (let col = 0; col < qrMatrix.size; col += 1) {
      if (qrMatrix.modules[r][col]) {
        ctx.fillRect(
          Math.floor(x + pad + col * cell),
          Math.floor(y + pad + r * cell),
          Math.ceil(cell),
          Math.ceil(cell),
        );
      }
    }
  }
}

/**
 * 渲染 900×1200 3:4 小红书直发晒图卡（支持 3 套模板 + Seedream 5.5 透明贴纸 + 真二维码）。
 */
export async function renderCatBadgePoster900x1200(input: CatBadgeInput): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const c = canvas.getContext('2d')!;

  const [crownImg, cnBadgeImg] = await Promise.all([
    input.useCrown ? loadAsset(crownPngUrl) : Promise.resolve(null),
    input.useCnBadge ? loadAsset(badgeCnPngUrl) : Promise.resolve(null),
  ]);

  const catName = input.catName.trim() || '咪宝';
  const motto = input.motto.trim() || '今日已呼噜，准点下班喵';
  const dateText = input.dateText.trim();

  const drawText = (
    str: string,
    x: number,
    y: number,
    size: number,
    weight: number,
    color: string,
    maxW = 780,
  ) => {
    c.fillStyle = color;
    c.font = `${weight} ${size}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
    c.fillText(str, x, y, maxW);
  };

  if (input.template === 'starlight') {
    // 模板 3：星光海湾纪念卡（温暖克制，适合怀念回喵星的毛孩子）
    const bg = c.createLinearGradient(0, 0, 0, 1200);
    bg.addColorStop(0, '#182436');
    bg.addColorStop(0.58, '#23344A');
    bg.addColorStop(1, '#1A2738');
    c.fillStyle = bg;
    c.fillRect(0, 0, 900, 1200);

    // 柔和星光点点
    const stars = [
      [110, 120, 3], [240, 88, 2], [760, 110, 3.5], [810, 210, 2],
      [140, 320, 2], [780, 380, 2.5], [96, 620, 2.5], [824, 660, 2],
      [210, 190, 2], [690, 175, 2.5], [460, 74, 2.2],
    ];
    c.fillStyle = 'rgba(255, 232, 176, 0.72)';
    for (const [sx, sy, sr] of stars) {
      c.beginPath();
      c.arc(sx, sy, sr, 0, Math.PI * 2);
      c.fill();
    }

    // 外框暖金细线
    roundRect(c, 34, 34, 832, 1132, 30);
    c.lineWidth = 2.5;
    c.strokeStyle = 'rgba(243, 212, 146, 0.42)';
    c.stroke();

    drawText('摸摸鱼 · 星光海湾纪念卡', 68, 94, 28, 800, '#F5DFA9');
    c.textAlign = 'right';
    drawText(dateText || '永远在桌角陪着你', 832, 92, 22, 600, 'rgba(245, 223, 169, 0.8)');
    c.textAlign = 'left';

    // 柔光圆框猫照
    const cx = 450;
    const cy = 420;
    const r = 216;
    const glow = c.createRadialGradient(cx, cy, r * 0.7, cx, cy, r + 52);
    glow.addColorStop(0, 'rgba(248, 221, 158, 0.38)');
    glow.addColorStop(1, 'rgba(248, 221, 158, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(cx, cy, r + 52, 0, Math.PI * 2);
    c.fill();

    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    drawCoverPhoto(c, input.photo, cx - r, cy - r, r * 2, r * 2, input.photoZoom);
    c.restore();

    c.lineWidth = 6;
    c.strokeStyle = '#F3D492';
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();

    if (crownImg) {
      const cw = 210;
      const ch = cw * (crownImg.naturalHeight / crownImg.naturalWidth);
      c.drawImage(crownImg, cx - cw / 2, cy - r - ch * 0.56, cw, ch);
    }
    if (cnBadgeImg) {
      const bw = 186;
      const bh = bw * (cnBadgeImg.naturalHeight / cnBadgeImg.naturalWidth);
      c.drawImage(cnBadgeImg, cx + r - bw * 0.68, cy + r - bh * 0.78, bw, bh);
    }

    c.textAlign = 'center';
    drawText(catName, 450, 728, 62, 900, '#FFF8E8', 760);
    drawText(`「${motto}」`, 450, 798, 30, 600, '#E8D7B4', 760);
    if (dateText) {
      drawText(`星光留念 · ${dateText}`, 450, 854, 24, 600, 'rgba(245, 223, 169, 0.78)', 720);
    }
    c.textAlign = 'left';

    // 底部柔和分割线与真二维码
    c.strokeStyle = 'rgba(243, 212, 146, 0.25)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(68, 932);
    c.lineTo(832, 932);
    c.stroke();

    drawText('把思念的毛孩子，轻轻请回电脑桌角', 68, 1006, 30, 800, '#FFF8E8', 550);
    drawText('扫码免费制作自家猫纪念卡与透明桌面挂件', 68, 1054, 22, 600, '#C7D3E3', 550);
    drawText('momoyu.dianmm.site/cat/', 68, 1102, 23, 700, '#F5DFA9', 500);
    drawQrBlock(c, 676, 964, 156, '#F3D492');
  } else if (input.template === 'shell') {
    // 模板 2：软糯奶油贝壳圆形挂件
    const bg = c.createLinearGradient(0, 0, 0, 1200);
    bg.addColorStop(0, '#E6F3FA');
    bg.addColorStop(0.42, '#FAF6EF');
    bg.addColorStop(1, '#F3E5D0');
    c.fillStyle = bg;
    c.fillRect(0, 0, 900, 1200);

    for (let i = 0; i < 18; i += 1) {
      c.fillStyle = i % 2 === 0 ? '#5A89A8' : '#FFFDF8';
      c.fillRect(i * 50, 0, 50, 16);
      c.fillStyle = i % 2 === 0 ? '#E46835' : '#FFFDF8';
      c.fillRect(i * 50, 1184, 50, 16);
    }

    drawText('摸摸鱼  Momoyu', 58, 76, 30, 900, '#27201B');
    c.textAlign = 'right';
    drawText('软糯奶油贝壳挂件', 842, 74, 24, 800, '#5A89A8');
    c.textAlign = 'left';

    const cx = 450;
    const cy = 446;
    // 贝壳花边外底
    c.save();
    c.shadowColor = 'rgba(81, 62, 50, 0.14)';
    c.shadowBlur = 22;
    c.shadowOffsetY = 12;
    drawScallopRing(c, cx, cy, 248, 20, 18);
    c.fillStyle = '#FFFDF8';
    c.fill();
    c.restore();
    drawScallopRing(c, cx, cy, 248, 20, 18);
    c.lineWidth = 6;
    c.strokeStyle = '#3B2D24';
    c.stroke();

    // 内圈猫照
    const r = 210;
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    drawCoverPhoto(c, input.photo, cx - r, cy - r, r * 2, r * 2, input.photoZoom);
    c.restore();
    c.lineWidth = 5;
    c.strokeStyle = '#E46835';
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();

    if (crownImg) {
      const cw = 220;
      const ch = cw * (crownImg.naturalHeight / crownImg.naturalWidth);
      c.drawImage(crownImg, cx - cw / 2, cy - r - ch * 0.58, cw, ch);
    }
    if (cnBadgeImg) {
      const bw = 200;
      const bh = bw * (cnBadgeImg.naturalHeight / cnBadgeImg.naturalWidth);
      c.drawImage(cnBadgeImg, cx + r - bw * 0.62, cy + r - bh * 0.72, bw, bh);
    }

    // 奶油铭牌
    roundRect(c, 130, 728, 640, 168, 28);
    c.fillStyle = '#FFFDF8';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#27201B';
    c.stroke();

    c.textAlign = 'center';
    drawText(catName, 450, 804, 54, 900, '#27201B', 580);
    drawText(`「${motto}」`, 450, 862, 28, 700, '#6B5C4F', 580);
    c.textAlign = 'left';

    drawText('把自家猫做成透明挂件，挂进电脑桌角', 60, 1006, 30, 900, '#27201B', 560);
    drawText('照片 100% 本机处理不上传 · 扫码免费做同款', 60, 1058, 23, 700, '#6B5C4F', 560);
    drawText('momoyu.dianmm.site/cat/', 60, 1108, 24, 800, '#E46835', 500);
    drawQrBlock(c, 682, 962, 160, '#27201B');
  } else {
    // 模板 1：海边松木拍立得工牌（默认高转化 3:4）
    const bg = c.createLinearGradient(0, 0, 0, 1200);
    bg.addColorStop(0, '#EBF5FA');
    bg.addColorStop(0.32, '#FAF6EF');
    bg.addColorStop(1, '#EFE2CD');
    c.fillStyle = bg;
    c.fillRect(0, 0, 900, 1200);

    for (let i = 0; i < 18; i += 1) {
      c.fillStyle = i % 2 === 0 ? '#E46835' : '#FFFDF8';
      c.fillRect(i * 50, 0, 50, 16);
      c.fillStyle = i % 2 === 0 ? '#E46835' : '#FFFDF8';
      c.fillRect(i * 50, 1184, 50, 16);
    }
    c.fillStyle = '#27201B';
    c.fillRect(0, 16, 900, 3);
    c.fillRect(0, 1181, 900, 3);

    drawText('摸摸鱼  Momoyu', 58, 76, 30, 900, '#27201B');
    c.textAlign = 'right';
    drawText('海边松木拍立得工牌', 842, 74, 24, 800, '#7E6B5C');
    c.textAlign = 'left';

    // 松木拍立得卡底
    const px = 98;
    const py = 122;
    const pw = 704;
    const ph = 790;
    roundRect(c, px + 10, py + 12, pw, ph, 26);
    c.fillStyle = 'rgba(39, 32, 27, 0.16)';
    c.fill();

    roundRect(c, px, py, pw, ph, 26);
    c.fillStyle = '#FFFDF8';
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = '#27201B';
    c.stroke();

    // 勾选皇冠时自动隐藏顶部挂绳孔并下移照片窗留出皇冠安全区，彻底杜绝穿模
    const hasCrown = Boolean(crownImg);
    if (!hasCrown) {
      roundRect(c, 396, py + 22, 108, 18, 9);
      c.fillStyle = '#E8DAC2';
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = '#27201B';
      c.stroke();
    }

    // 拍立得照片窗
    const fx = px + 44;
    const fy = hasCrown ? py + 86 : py + 62;
    const fw = pw - 88;
    const fh = hasCrown ? 484 : 508;
    c.save();
    roundRect(c, fx, fy, fw, fh, 18);
    c.clip();
    drawCoverPhoto(c, input.photo, fx, fy, fw, fh, input.photoZoom);
    c.restore();
    roundRect(c, fx, fy, fw, fh, 18);
    c.lineWidth = 4;
    c.strokeStyle = '#27201B';
    c.stroke();

    if (crownImg) {
      const cw = 200;
      const ch = cw * (crownImg.naturalHeight / crownImg.naturalWidth);
      c.drawImage(crownImg, 450 - cw / 2, py + 12, cw, ch);
    }
    if (cnBadgeImg) {
      const bw = 204;
      const bh = bw * (cnBadgeImg.naturalHeight / cnBadgeImg.naturalWidth);
      c.drawImage(cnBadgeImg, fx + fw - bw + 26, fy + fh - bh + 26, bw, bh);
    }

    // 拍立得底部手写信息区
    drawText(catName, fx + 8, fy + fh + 74, 54, 900, '#27201B', 420);
    if (dateText) {
      c.textAlign = 'right';
      drawText(dateText, fx + fw - 8, fy + fh + 66, 24, 700, '#7E6B5C', 220);
      c.textAlign = 'left';
    }
    drawText(`「${motto}」`, fx + 8, fy + fh + 132, 28, 700, '#5A4A3D', fw - 16);

    // 底部极轻引导 + 真二维码
    drawText('欢迎回家，把自家猫请进电脑桌角', 60, 1006, 31, 900, '#27201B', 560);
    drawText('扫码免费做同款海边工牌 & 512 透明桌面挂件', 60, 1058, 23, 700, '#6B5C4F', 560);
    drawText('momoyu.dianmm.site/cat/', 60, 1108, 24, 800, '#E46835', 500);
    drawQrBlock(c, 682, 962, 160, '#27201B');
  }

  return canvas;
}

/**
 * 渲染 512×512 真 RGBA 透明底桌面挂件 PNG（四周透明、无白边），可直接导入摸摸鱼桌面端 wardrobeAccessories.ts customSticker！
 */
export async function renderTransparentPendant512(input: CatBadgeInput): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.clearRect(0, 0, 512, 512);

  const [crownImg, cnBadgeImg] = await Promise.all([
    input.useCrown ? loadAsset(crownPngUrl) : Promise.resolve(null),
    input.useCnBadge ? loadAsset(badgeCnPngUrl) : Promise.resolve(null),
  ]);

  const cx = 256;
  const cy = 264;
  const catName = input.catName.trim() || '咪宝';

  if (input.template === 'shell') {
    // 软糯奶油贝壳花边透明挂件
    drawScallopRing(c, cx, cy, 174, 18, 14);
    c.fillStyle = '#FFFDF8';
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = '#3B2D24';
    c.stroke();

    const r = 148;
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    drawCoverPhoto(c, input.photo, cx - r, cy - r, r * 2, r * 2, input.photoZoom);
    c.restore();
    c.lineWidth = 5;
    c.strokeStyle = '#E46835';
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
  } else if (input.template === 'starlight') {
    // 星光海湾圆环透明挂件
    const r = 162;
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.clip();
    drawCoverPhoto(c, input.photo, cx - r, cy - r, r * 2, r * 2, input.photoZoom);
    c.restore();
    c.lineWidth = 8;
    c.strokeStyle = '#F3D492';
    c.beginPath();
    c.arc(cx, cy, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 3;
    c.strokeStyle = '#23344A';
    c.beginPath();
    c.arc(cx, cy, r + 6, 0, Math.PI * 2);
    c.stroke();
  } else {
    // 海边松木圆角拍立得透明挂件
    const px = 86;
    const py = 92;
    const pw = 340;
    const ph = 356;
    roundRect(c, px, py, pw, ph, 26);
    c.fillStyle = '#FFFDF8';
    c.fill();
    c.lineWidth = 6;
    c.strokeStyle = '#27201B';
    c.stroke();

    const fx = px + 24;
    const fy = py + 24;
    const fw = pw - 48;
    const fh = 250;
    c.save();
    roundRect(c, fx, fy, fw, fh, 16);
    c.clip();
    drawCoverPhoto(c, input.photo, fx, fy, fw, fh, input.photoZoom);
    c.restore();
    roundRect(c, fx, fy, fw, fh, 16);
    c.lineWidth = 4;
    c.strokeStyle = '#27201B';
    c.stroke();
  }

  // 叠加 Seedream 5.5 原生透明贴纸
  if (crownImg) {
    const cw = 158;
    const ch = cw * (crownImg.naturalHeight / crownImg.naturalWidth);
    c.drawImage(crownImg, cx - cw / 2, 22, cw, ch);
  }
  if (cnBadgeImg) {
    const bw = 136;
    const bh = bw * (cnBadgeImg.naturalHeight / cnBadgeImg.naturalWidth);
    c.drawImage(cnBadgeImg, 512 - bw - 16, 512 - bh - 34, bw, bh);
  }

  // 底部紧凑名字胶囊
  const pillW = 196;
  const pillH = 44;
  roundRect(c, cx - pillW / 2, 438, pillW, pillH, 22);
  c.fillStyle = input.template === 'starlight' ? '#23344A' : '#FFFDF8';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = input.template === 'starlight' ? '#F3D492' : '#27201B';
  c.stroke();
  c.textAlign = 'center';
  c.fillStyle = input.template === 'starlight' ? '#FFF8E8' : '#27201B';
  c.font = '900 22px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  c.fillText(catName, cx, 468, pillW - 24);
  c.textAlign = 'left';

  return canvas;
}
