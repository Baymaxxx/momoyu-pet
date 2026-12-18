/**
 * 双猫 3:4 拍立得合影（严格 900×1200，Safari 13–15 全兼容）：
 * - 支持 `'warm'` 奶油暖纸与 `'seaside'` 海边工位两种风格；
 * - 支持 `'side_by_side'` 并肩同频打字与 `'cat_stack'` 双猫叠叠乐两种构图；
 * - 复用 `renderLiveCatPortraitDataUrl` + `drawRealQrCode` + 可选实时桌面 Canvas 截帧叠加；
 * - 桌面端直连已有 `skill_save_png` / `skill_copy_png`，浏览器端自动优雅降级为下载或 DataURL 预览。
 */

import { invoke } from '@tauri-apps/api/core';
import type { CatSkinConfig } from '../catSkins';
import { seaside } from '../landing-astra/scene';
import type { AccessoryLoadout } from '../wardrobeTypes';
import { renderLiveCatPortraitDataUrl } from './liveCatAvatar';
import { drawRealQrCode } from './posterGenerator';

export const DUAL_POLAROID_WIDTH = 900;
export const DUAL_POLAROID_HEIGHT = 1200;

export type DualPolaroidTheme = 'warm' | 'seaside';
export type DualPolaroidPose = 'side_by_side' | 'cat_stack';
export type DualPolaroidExportAction = 'save' | 'copy' | 'preview';

export interface DualPolaroidCatSpec {
  breedId: string;
  breedLabel?: string;
  name: string;
  skin?: CatSkinConfig | null;
  loadout?: Partial<AccessoryLoadout> | null;
  portraitDataUrl?: string;
}

export interface DualCatPolaroidOptions {
  host: DualPolaroidCatSpec;
  guest: DualPolaroidCatSpec;
  theme?: DualPolaroidTheme;
  pose?: DualPolaroidPose;
  moodLabel?: string;
  quote?: string;
  dateLabel?: string;
  qrUrl?: string;
  /** 可选实时桌宠舞台 Canvas 截帧叠加进相纸窗 */
  liveStageCanvas?: HTMLCanvasElement | null;
  /** 可选自定义图片加载器（便于单测） */
  imageLoader?: (src: string) => Promise<HTMLImageElement | null>;
  /** 可选自定义活猫头像生成器（便于单测） */
  portraitRenderer?: (spec: DualPolaroidCatSpec) => string;
  /** 可选复用外部传入的目标 Canvas */
  targetCanvas?: HTMLCanvasElement | null;
}

export interface ExportDualPolaroidOptions extends DualCatPolaroidOptions {
  action?: DualPolaroidExportAction;
  filename?: string;
  autoDownload?: boolean;
  /** 可选测试注入 invoke */
  invokeCommand?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

export interface ExportDualPolaroidResult {
  ok: boolean;
  mode: 'tauri_save' | 'tauri_copy' | 'browser_download' | 'browser_copy' | 'preview';
  width: number;
  height: number;
  filename: string;
  dataUrl: string;
  path?: string;
  canvas: HTMLCanvasElement;
}

export interface DualPolaroidRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DualPolaroidLayoutMetrics {
  width: number;
  height: number;
  photoWindow: DualPolaroidRect;
  hostBox: DualPolaroidRect & { rotateRad: number };
  guestBox: DualPolaroidRect & { rotateRad: number };
  quoteBox: DualPolaroidRect;
  qrBox: DualPolaroidRect;
}

const BREED_FALLBACK_LABELS: Record<string, string> = {
  ragdoll: '布偶猫',
  calico: '三花猫',
  black: '小黑猫',
  'orange-tabby': '橘猫',
  tuxedo: '奶牛猫',
  siamese: '暹罗猫',
  'golden-chinchilla': '金渐层',
  'sakura-mochi': '樱花麻薯',
};

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function computeDualPolaroidLayout(pose: DualPolaroidPose): DualPolaroidLayoutMetrics {
  const photoWindow: DualPolaroidRect = { x: 78, y: 126, w: 744, h: 544 };
  const quoteBox: DualPolaroidRect = { x: 78, y: 784, w: 744, h: 128 };
  const qrBox: DualPolaroidRect = { x: 672, y: 954, w: 150, h: 150 };

  if (pose === 'cat_stack') {
    // 底部主猫稳坐木桌，客猫轻盈叠在主猫头顶且留足顶部边距不顶穿相纸窗
    return {
      width: DUAL_POLAROID_WIDTH,
      height: DUAL_POLAROID_HEIGHT,
      photoWindow,
      hostBox: {
        x: 288,
        y: 354,
        w: 324,
        h: 304,
        rotateRad: 0.015,
      },
      guestBox: {
        x: 334,
        y: 168,
        w: 232,
        h: 220,
        rotateRad: -0.055,
      },
      quoteBox,
      qrBox,
    };
  }

  // 并肩同频打字：主猫居左、客猫居右，中间衔接工位键盘
  return {
    width: DUAL_POLAROID_WIDTH,
    height: DUAL_POLAROID_HEIGHT,
    photoWindow,
    hostBox: {
      x: 118,
      y: 312,
      w: 326,
      h: 326,
      rotateRad: 0.04,
    },
    guestBox: {
      x: 456,
      y: 320,
      w: 316,
      h: 316,
      rotateRad: -0.045,
    },
    quoteBox,
    qrBox,
  };
}

function formatPolaroidDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

function resolveBreedLabel(spec: DualPolaroidCatSpec): string {
  if (spec.breedLabel && spec.breedLabel.trim()) return spec.breedLabel.trim();
  const key = (spec.breedId || 'ragdoll').trim().toLowerCase();
  return BREED_FALLBACK_LABELS[key] || '工位小猫';
}

function defaultImageLoader(src: string): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): { lines: string[]; truncated: boolean } {
  const chars = Array.from(text.trim());
  const lines: string[] = [];
  let current = '';
  let truncated = false;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    const next = current + ch;
    const width = typeof ctx.measureText === 'function' ? ctx.measureText(next).width : next.length * 24;
    if (width > maxWidth && current) {
      if (lines.length + 1 >= maxLines) {
        truncated = true;
        break;
      }
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (truncated && lines.length > 0) {
    const lastIdx = lines.length - 1;
    const endsWithQuote = text.trim().slice(-1) === '」';
    const suffix = endsWithQuote ? '…」' : '…';
    let trimmed = lines[lastIdx];
    while (trimmed.length > 1) {
      const candidate = trimmed + suffix;
      const w = typeof ctx.measureText === 'function' ? ctx.measureText(candidate).width : candidate.length * 24;
      if (w <= maxWidth) {
        lines[lastIdx] = candidate;
        break;
      }
      trimmed = trimmed.slice(0, -1);
    }
    if (lines[lastIdx].indexOf('…') < 0) {
      lines[lastIdx] = `${trimmed.slice(0, Math.max(1, trimmed.length - suffix.length))}${suffix}`;
    }
  }
  return { lines, truncated };
}

function drawWashiTape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  angleRad: number,
  baseColor: string,
  stripeColor: string,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.fillStyle = baseColor;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.5);
  ctx.lineTo(w * 0.5, -h * 0.5);
  ctx.lineTo(w * 0.47, 0);
  ctx.lineTo(w * 0.5, h * 0.5);
  ctx.lineTo(-w * 0.5, h * 0.5);
  ctx.lineTo(-w * 0.47, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = stripeColor;
  ctx.lineWidth = 3;
  for (let sx = -w * 0.36; sx <= w * 0.36; sx += 18) {
    ctx.beginPath();
    ctx.moveTo(sx, -h * 0.44);
    ctx.lineTo(sx + 8, h * 0.44);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWarmDeskBackdrop(ctx: CanvasRenderingContext2D, win: DualPolaroidRect): void {
  // 奶油书房窗景 + 柔和日落光束 + 温润浅木书桌
  const wallGrad = ctx.createLinearGradient(win.x, win.y, win.x, win.y + win.h);
  wallGrad.addColorStop(0, '#fff5e4');
  wallGrad.addColorStop(0.62, '#fcead2');
  wallGrad.addColorStop(1, '#f3d9b8');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(win.x, win.y, win.w, win.h);

  // 柔和窗光斜射光束
  ctx.save();
  ctx.fillStyle = 'rgba(255, 253, 245, 0.42)';
  ctx.beginPath();
  ctx.moveTo(win.x + 86, win.y);
  ctx.lineTo(win.x + 332, win.y);
  ctx.lineTo(win.x + 540, win.y + win.h);
  ctx.lineTo(win.x + 220, win.y + win.h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 背景圆弧小挂画/太阳晕
  const sunGlow = ctx.createRadialGradient(win.x + win.w * 0.5, win.y + 230, 24, win.x + win.w * 0.5, win.y + 230, 290);
  sunGlow.addColorStop(0, 'rgba(255, 252, 242, 0.85)');
  sunGlow.addColorStop(0.55, 'rgba(255, 224, 178, 0.35)');
  sunGlow.addColorStop(1, 'rgba(255, 224, 178, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(win.x, win.y, win.w, win.h);

  // 桌面实木板面
  const deskY = win.y + win.h - 116;
  const deskGrad = ctx.createLinearGradient(win.x, deskY, win.x, win.y + win.h);
  deskGrad.addColorStop(0, '#f4d3a1');
  deskGrad.addColorStop(0.55, '#e8bc82');
  deskGrad.addColorStop(1, '#d8a263');
  ctx.fillStyle = deskGrad;
  ctx.fillRect(win.x, deskY, win.w, win.y + win.h - deskY);

  ctx.fillStyle = '#9a6842';
  ctx.fillRect(win.x, deskY, win.w, 3);
  ctx.fillStyle = 'rgba(255, 249, 232, 0.72)';
  ctx.fillRect(win.x, deskY + 3, win.w, 3);

  // 左侧小盆栽剪影 + 右侧热拿铁小杯
  ctx.save();
  ctx.fillStyle = '#d4744a';
  ctx.strokeStyle = '#5c3724';
  ctx.lineWidth = 2.5;
  traceRoundedRect(ctx, win.x + 28, deskY - 38, 46, 44, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#56a36b';
  ctx.beginPath();
  ctx.ellipse(win.x + 42, deskY - 56, 12, 22, -0.35, 0, Math.PI * 2);
  ctx.ellipse(win.x + 60, deskY - 54, 11, 20, 0.32, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff9ee';
  ctx.strokeStyle = '#5c3724';
  traceRoundedRect(ctx, win.x + win.w - 86, deskY - 40, 44, 46, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#c87a42';
  ctx.fillRect(win.x + win.w - 84, deskY - 22, 40, 16);
  ctx.restore();
}

function drawDeskKeyboardProp(ctx: CanvasRenderingContext2D, cx: number, y: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(84, 54, 30, 0.18)';
  ctx.beginPath();
  ctx.ellipse(cx, y + 26, 152, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffaf0';
  ctx.strokeStyle = '#3b2d23';
  ctx.lineWidth = 2.6;
  traceRoundedRect(ctx, cx - 144, y - 16, 288, 44, 14);
  ctx.fill();
  ctx.stroke();

  // 暖奶油双排小键帽
  for (let row = 0; row < 2; row += 1) {
    const cols = row === 0 ? 10 : 8;
    const keyW = row === 0 ? 21 : 25;
    const totalW = cols * (keyW + 5) - 5;
    const startX = cx - totalW * 0.5;
    const ky = y - 9 + row * 17;
    for (let col = 0; col < cols; col += 1) {
      const kx = startX + col * (keyW + 5);
      ctx.fillStyle = (row + col) % 4 === 0 ? '#f6d2b4' : '#f0e7d8';
      traceRoundedRect(ctx, kx, ky, keyW, 12, 4);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSparkleAndHearts(
  ctx: CanvasRenderingContext2D,
  pose: DualPolaroidPose,
  win: DualPolaroidRect,
): void {
  const drawHeart = (x: number, y: number, s: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 0.7, -s * 1.3, 0, -s * 0.4);
    ctx.bezierCurveTo(s * 0.7, -s * 1.3, s * 1.4, -s * 0.2, 0, s);
    ctx.fill();
    ctx.restore();
  };

  const drawStar = (x: number, y: number, r: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      const rad = k % 2 === 0 ? r : r * 0.36;
      if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  if (pose === 'cat_stack') {
    drawStar(win.x + 216, win.y + 116, 14, '#ffcf45');
    drawStar(win.x + 544, win.y + 128, 12, '#e46835');
    drawHeart(win.x + 248, win.y + 188, 11, '#ff7d9e');
    drawHeart(win.x + 516, win.y + 210, 9.5, '#e46835');
  } else {
    drawHeart(win.x + win.w * 0.5, win.y + 178, 13, '#ff7d9e');
    drawStar(win.x + win.w * 0.5 - 48, win.y + 150, 11, '#ffcf45');
    drawStar(win.x + win.w * 0.5 + 48, win.y + 158, 10, '#e46835');
  }
}

function drawFallbackCatSilhouette(
  ctx: CanvasRenderingContext2D,
  box: DualPolaroidRect & { rotateRad: number },
  breedId: string,
): void {
  const dark = breedId === 'black' || breedId === 'tuxedo';
  const fur = dark ? '#222024' : breedId === 'calico' ? '#fcf8f0' : '#f7efe3';
  const outline = '#3a2d24';
  const cx = box.x + box.w * 0.5;
  const cy = box.y + box.h * 0.54;
  const r = Math.min(box.w, box.h) * 0.34;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(box.rotateRad);
  ctx.fillStyle = fur;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 4;
  // Ears
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.35, -r * 0.72);
    ctx.lineTo(s * r * 0.88, -r * 1.18);
    ctx.lineTo(s * r * 0.88, -r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Head & torso
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Happy arc eyes
  ctx.strokeStyle = dark ? '#e5ff6e' : '#2c221b';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(s * r * 0.36 - 10, -4);
    ctx.quadraticCurveTo(s * r * 0.36, -16, s * r * 0.36 + 10, -4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDualPostmark(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.18);
  ctx.strokeStyle = 'rgba(214, 78, 42, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(214, 78, 42, 0.86)';
  ctx.textAlign = 'center';
  ctx.font = '800 9.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('MOMOYU DUO', 0, -18);
  ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('双猫留念', 0, 7);
  ctx.font = '700 11.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('工位存档', 0, 27);
  ctx.restore();
}

/**
 * 在严格 900×1200 (3:4) 画布上绘制双猫桌角拍立得合影。
 */
export async function renderDualCatPolaroidCanvas(
  options: DualCatPolaroidOptions,
): Promise<HTMLCanvasElement> {
  const theme: DualPolaroidTheme = options.theme === 'seaside' ? 'seaside' : 'warm';
  const pose: DualPolaroidPose = options.pose === 'cat_stack' ? 'cat_stack' : 'side_by_side';
  const layout = computeDualPolaroidLayout(pose);

  const canvas = options.targetCanvas ?? document.createElement('canvas');
  canvas.width = DUAL_POLAROID_WIDTH;
  canvas.height = DUAL_POLAROID_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D context for dual polaroid canvas');
  }

  const ink = '#27201b';
  const inkSoft = '#6b5c4f';
  const accent = theme === 'seaside' ? '#1f7a9c' : '#e46835';
  const accentDeep = theme === 'seaside' ? '#175a75' : '#b84214';
  const dateLabel = (options.dateLabel || formatPolaroidDate()).trim();
  const hostName = (options.host.name || '我家小猫').trim().slice(0, 12);
  const guestName = (options.guest.name || '串门小猫').trim().slice(0, 12);
  const hostBreedLabel = resolveBreedLabel(options.host);
  const guestBreedLabel = resolveBreedLabel(options.guest);

  // 1. 外底背景
  const outerBg = ctx.createLinearGradient(0, 0, DUAL_POLAROID_WIDTH, DUAL_POLAROID_HEIGHT);
  if (theme === 'seaside') {
    outerBg.addColorStop(0, '#e5f5fc');
    outerBg.addColorStop(0.55, '#faf6ec');
    outerBg.addColorStop(1, '#f3e5cc');
  } else {
    outerBg.addColorStop(0, '#fcf6ec');
    outerBg.addColorStop(0.52, '#f8efe0');
    outerBg.addColorStop(1, '#efe1ca');
  }
  ctx.fillStyle = outerBg;
  ctx.fillRect(0, 0, DUAL_POLAROID_WIDTH, DUAL_POLAROID_HEIGHT);

  if (theme === 'seaside') {
    // 顶部复古海边遮阳棚红白条纹
    const stripeW = 36;
    for (let sx = 0; sx < DUAL_POLAROID_WIDTH; sx += stripeW) {
      ctx.fillStyle = (sx / stripeW) % 2 === 0 ? '#e46835' : '#fff9ea';
      ctx.fillRect(sx, 0, stripeW, 14);
    }
    ctx.fillStyle = ink;
    ctx.fillRect(0, 14, DUAL_POLAROID_WIDTH, 2.5);
  } else {
    // 奶油纸微粒纹理
    ctx.fillStyle = 'rgba(128, 94, 62, 0.04)';
    let seed = 20261219;
    for (let i = 0; i < 320; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const fx = seed % DUAL_POLAROID_WIDTH;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const fy = seed % DUAL_POLAROID_HEIGHT;
      ctx.fillRect(fx, fy, 2, 2);
    }
  }

  // 2. 拍立得相纸卡片主体
  ctx.save();
  ctx.shadowColor = 'rgba(64, 42, 22, 0.14)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = '#fffdf8';
  traceRoundedRect(ctx, 42, 46, 816, 1108, 28);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  traceRoundedRect(ctx, 42, 46, 816, 1108, 28);
  ctx.stroke();

  // 顶部双侧手帐和纸胶带
  drawWashiTape(
    ctx,
    182,
    46,
    134,
    28,
    -0.11,
    theme === 'seaside' ? 'rgba(104, 189, 214, 0.72)' : 'rgba(238, 165, 112, 0.72)',
    'rgba(255, 253, 245, 0.55)',
  );
  drawWashiTape(
    ctx,
    724,
    48,
    126,
    28,
    0.09,
    theme === 'seaside' ? 'rgba(240, 194, 112, 0.72)' : 'rgba(146, 196, 154, 0.70)',
    'rgba(255, 253, 245, 0.55)',
  );

  // 3. 拍立得顶部眉标与手写日期
  ctx.fillStyle = theme === 'seaside' ? '#e6f5fb' : '#fff0e4';
  traceRoundedRect(ctx, 78, 74, 284, 38, 19);
  ctx.fill();
  ctx.fillStyle = accentDeep;
  ctx.textAlign = 'center';
  ctx.font = '800 18.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('摸摸鱼 · 工位双猫拍立得', 220, 99);

  ctx.textAlign = 'right';
  ctx.fillStyle = inkSoft;
  ctx.font = '700 20px "Marker Felt", "Comic Sans MS", "PingFang SC", sans-serif';
  const poseTag = pose === 'cat_stack' ? '双猫叠叠乐' : '并肩同频敲键盘';
  ctx.fillText(`${dateLabel}  ·  ${poseTag}`, 820, 100);
  ctx.textAlign = 'left';

  // 4. 上半相纸窗（744 × 544）
  const win = layout.photoWindow;
  ctx.save();
  traceRoundedRect(ctx, win.x, win.y, win.w, win.h, 22);
  ctx.clip();

  if (theme === 'seaside' && typeof document !== 'undefined') {
    const shore = document.createElement('canvas');
    seaside(shore, 248, 182, 146, 104);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(shore, win.x, win.y, win.w, win.h);
    ctx.imageSmoothingEnabled = true;

    const glow = ctx.createRadialGradient(450, 388, 28, 450, 388, 300);
    glow.addColorStop(0, 'rgba(255, 253, 245, 0.68)');
    glow.addColorStop(0.58, 'rgba(255, 226, 173, 0.25)');
    glow.addColorStop(1, 'rgba(255, 226, 173, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(win.x, win.y, win.w, win.h);
  } else {
    drawWarmDeskBackdrop(ctx, win);
  }

  // 并肩构图时绘制工位桌角键盘道具
  if (pose === 'side_by_side') {
    drawDeskKeyboardProp(ctx, win.x + win.w * 0.5, win.y + win.h - 46);
  }

  // 若传入实时桌面 Canvas 截帧，则平滑叠合进相纸窗
  const liveCanvas = options.liveStageCanvas;
  const hasLiveCanvas = Boolean(liveCanvas && liveCanvas.width > 0 && liveCanvas.height > 0);
  if (hasLiveCanvas && liveCanvas) {
    const scale = Math.min((win.w - 40) / liveCanvas.width, (win.h - 32) / liveCanvas.height);
    const dw = liveCanvas.width * scale;
    const dh = liveCanvas.height * scale;
    const dx = win.x + (win.w - dw) * 0.5;
    const dy = win.y + win.h - dh - 10;
    ctx.save();
    ctx.shadowColor = 'rgba(39, 32, 27, 0.16)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.drawImage(liveCanvas, dx, dy, dw, dh);
    ctx.restore();
  } else {
    // 复用 renderLiveCatPortraitDataUrl 渲染活灵活现的双猫同框
    const resolveUrl = (spec: DualPolaroidCatSpec): string => {
      if (spec.portraitDataUrl) return spec.portraitDataUrl;
      if (options.portraitRenderer) return options.portraitRenderer(spec);
      return renderLiveCatPortraitDataUrl(spec.breedId, {
        sizePx: 320,
        framing: 'bust',
        skin: spec.skin,
        loadout: spec.loadout,
      });
    };

    const loader = options.imageLoader ?? defaultImageLoader;
    const [hostImg, guestImg] = await Promise.all([
      loader(resolveUrl(options.host)),
      loader(resolveUrl(options.guest)),
    ]);

    const drawCatInBox = (
      img: HTMLImageElement | null,
      box: DualPolaroidRect & { rotateRad: number },
      breedId: string,
      drawShadow: boolean,
    ) => {
      const cx = box.x + box.w * 0.5;
      const cy = box.y + box.h * 0.5;
      if (drawShadow) {
        ctx.save();
        ctx.translate(cx, box.y + box.h - 14);
        ctx.scale(1, 0.24);
        const padGrad = ctx.createRadialGradient(0, 0, 12, 0, 0, box.w * 0.44);
        padGrad.addColorStop(0, 'rgba(92, 58, 32, 0.30)');
        padGrad.addColorStop(0.65, 'rgba(92, 58, 32, 0.12)');
        padGrad.addColorStop(1, 'rgba(92, 58, 32, 0)');
        ctx.fillStyle = padGrad;
        ctx.beginPath();
        ctx.arc(0, 0, box.w * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (img && (img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0) {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const sc = Math.min(box.w / iw, box.h / ih);
        const dw = iw * sc;
        const dh = ih * sc;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(box.rotateRad);
        ctx.shadowColor = 'rgba(39, 32, 27, 0.16)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
        ctx.restore();
      } else {
        drawFallbackCatSilhouette(ctx, box, breedId);
      }
    };

    // 先画底层主猫，再画客猫（叠叠乐时客猫稳稳叠在主猫头顶）
    drawCatInBox(hostImg, layout.hostBox, options.host.breedId, true);
    drawCatInBox(guestImg, layout.guestBox, options.guest.breedId, pose === 'side_by_side');
  }

  drawSparkleAndHearts(ctx, pose, win);
  ctx.restore();

  // 相纸窗描边
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.5;
  traceRoundedRect(ctx, win.x, win.y, win.w, win.h, 22);
  ctx.stroke();

  // 相纸窗右上角轻斜手帐贴纸
  ctx.save();
  ctx.translate(722, 186);
  ctx.rotate(0.08);
  traceRoundedRect(ctx, -84, -28, 168, 56, 14);
  ctx.fillStyle = 'rgba(255, 253, 247, 0.95)';
  ctx.fill();
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = accentDeep;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accentDeep;
  ctx.font = '800 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(pose === 'cat_stack' ? '叠叠乐达成!' : '双猫同框中', 0, -1);
  ctx.fillStyle = inkSoft;
  ctx.font = '700 13.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(theme === 'seaside' ? '海边工位限定' : '暖纸纪念相片', 0, 19);
  ctx.restore();
  ctx.textAlign = 'left';

  // 5. 双猫昵称胶囊行（y: 696..760）
  const pillY = 702;
  const pillH = 54;
  const drawCatPill = (x: number, w: number, name: string, breedText: string, bg: string) => {
    ctx.fillStyle = bg;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    traceRoundedRect(ctx, x, pillY, w, pillH, 27);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = ink;
    ctx.font = '800 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(`${name} · ${breedText}`, x + w * 0.5, pillY + 35, w - 26);
    ctx.textAlign = 'left';
  };

  drawCatPill(78, 336, hostName, hostBreedLabel, '#fff4df');
  // 中间联结徽记
  ctx.save();
  ctx.fillStyle = '#e46835';
  ctx.beginPath();
  ctx.arc(450, pillY + pillH * 0.5, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffdf8';
  ctx.textAlign = 'center';
  ctx.font = '900 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('×', 450, pillY + pillH * 0.5 + 8);
  ctx.restore();
  ctx.textAlign = 'left';
  drawCatPill(486, 336, guestName, guestBreedLabel, theme === 'seaside' ? '#e7f5fb' : '#fdeee6');

  // 6. 今日工位心情签语暖纸框（y: 784..912）
  const qBox = layout.quoteBox;
  ctx.fillStyle = theme === 'seaside' ? '#f6fbfe' : '#fff8ea';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  traceRoundedRect(ctx, qBox.x, qBox.y, qBox.w, qBox.h, 20);
  ctx.fill();
  ctx.stroke();

  const moodTag = (options.moodLabel || (pose === 'cat_stack' ? '双猫叠叠乐陪敲中' : '安静陪敲键盘')).trim();
  const defaultQuote =
    pose === 'cat_stack'
      ? `和「${guestName}」叠在桌角一起敲键盘，${moodTag}，今天也要准点下班！`
      : `和「${guestName}」并肩在桌角同频打字，${moodTag}，有搭子干活真治愈！`;
  const quoteText = `「${(options.quote || defaultQuote).trim()}」`;

  const quoteMaxW = qBox.w - 60;
  let chosenFontSize = 23;
  let wrapped = { lines: [] as string[], truncated: false };
  const fontCandidates = [23, 21, 19];
  for (let f = 0; f < fontCandidates.length; f += 1) {
    chosenFontSize = fontCandidates[f];
    ctx.font = `800 ${chosenFontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
    wrapped = wrapTextLines(ctx, quoteText, quoteMaxW, 2);
    if (!wrapped.truncated) break;
  }
  const quoteLines = wrapped.lines;
  const lineH = chosenFontSize >= 23 ? 38 : chosenFontSize >= 21 ? 35 : 32;
  const firstY = qBox.y + (qBox.h - quoteLines.length * lineH) * 0.5 + chosenFontSize + 4;
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  for (let i = 0; i < quoteLines.length; i += 1) {
    ctx.fillText(quoteLines[i], qBox.x + 30, firstY + i * lineH, quoteMaxW);
  }

  // 7. 底部分割虚线 + 邮戳 + 真二维码
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.30)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(78, 936);
  ctx.lineTo(822, 936);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = 'left';
  ctx.fillStyle = ink;
  ctx.font = '800 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('摸摸鱼 · 工位双猫留念', 80, 998);

  ctx.fillStyle = inkSoft;
  ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`${hostName} & ${guestName} · ${dateLabel}`, 80, 1038, 420);
  ctx.fillText('把两只小猫养在电脑桌角一起摸鱼', 80, 1072, 420);

  ctx.fillStyle = accent;
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('momoyu.dianmm.site', 80, 1110);

  drawDualPostmark(ctx, 578, 1036);

  const qrUrl = (options.qrUrl || 'https://momoyu.dianmm.site/square/').trim();
  drawRealQrCode(ctx, layout.qrBox.x, layout.qrBox.y, layout.qrBox.w, qrUrl);
  ctx.fillStyle = inkSoft;
  ctx.textAlign = 'center';
  ctx.font = '600 14.5px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('扫码领同款工位小猫', layout.qrBox.x + layout.qrBox.w * 0.5, layout.qrBox.y + layout.qrBox.h + 22);
  ctx.textAlign = 'left';

  return canvas;
}

function isTauriRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.__TAURI_INTERNALS__ || w.__TAURI__);
}

function defaultPolaroidFilename(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `Momoyu-DualCat-${y}${m}${d}.png`;
}

/**
 * 导出双猫 3:4 拍立得 PNG：
 * - 桌面端优先调用 Rust `skill_save_png` / `skill_copy_png`；
 * - 浏览器端自动降级为下载或返回 DataURL 预览。
 */
export async function exportDualCatPolaroidPng(
  options: ExportDualPolaroidOptions,
): Promise<ExportDualPolaroidResult> {
  const action: DualPolaroidExportAction = options.action || 'save';
  const filename = (options.filename || defaultPolaroidFilename()).trim();
  const canvas = await renderDualCatPolaroidCanvas(options);
  const dataUrl = typeof canvas.toDataURL === 'function' ? canvas.toDataURL('image/png') : '';

  if (action === 'preview') {
    return {
      ok: true,
      mode: 'preview',
      width: canvas.width,
      height: canvas.height,
      filename,
      dataUrl,
      canvas,
    };
  }

  const runInvoke =
    options.invokeCommand ??
    (isTauriRuntime() ? ((cmd: string, args?: Record<string, unknown>) => invoke(cmd, args)) : null);

  if (runInvoke) {
    try {
      if (action === 'copy') {
        await runInvoke('skill_copy_png', { dataUrl });
        return {
          ok: true,
          mode: 'tauri_copy',
          width: canvas.width,
          height: canvas.height,
          filename,
          dataUrl,
          canvas,
        };
      }
      const savedPath = await runInvoke<string>('skill_save_png', { dataUrl, filename });
      return {
        ok: true,
        mode: 'tauri_save',
        width: canvas.width,
        height: canvas.height,
        filename,
        dataUrl,
        path: typeof savedPath === 'string' ? savedPath : undefined,
        canvas,
      };
    } catch {
      // Fallback smoothly to browser export path
    }
  }

  if (
    action === 'copy' &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined' &&
    typeof canvas.toBlob === 'function'
  ) {
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return {
          ok: true,
          mode: 'browser_copy',
          width: canvas.width,
          height: canvas.height,
          filename,
          dataUrl,
          canvas,
        };
      }
    } catch {
      // Fallback to preview/download
    }
  }

  if (
    action === 'save' &&
    options.autoDownload !== false &&
    typeof document !== 'undefined' &&
    typeof document.createElement === 'function' &&
    dataUrl
  ) {
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      link.rel = 'noopener';
      document.body?.appendChild?.(link);
      link.click?.();
      link.remove?.();
      return {
        ok: true,
        mode: 'browser_download',
        width: canvas.width,
        height: canvas.height,
        filename,
        dataUrl,
        canvas,
      };
    } catch {
      // Fallback to preview
    }
  }

  return {
    ok: true,
    mode: 'preview',
    width: canvas.width,
    height: canvas.height,
    filename,
    dataUrl,
    canvas,
  };
}
