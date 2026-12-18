/**
 * 摸摸鱼 2.0 活猫陪伴小剧场 · 高还原 2D Canvas 渲染器
 * - 深度继承真实 CatSkinConfig + resolveCustomSkin（黑米/奶盖/花卷/暹罗/大橘/奶牛/自定义脸型花纹）
 * - 完整支持全套 wardrobeAccessories（渔夫帽、贝雷帽、巫师帽、皇冠、鹿角、蝴蝶结、酷墨镜上推额头、圆框镜、围巾、领结、项圈、耳机）
 * - 100% 继承 R3 9.35/10 顶级美术细节：连续粗描边毛绒猫臂 drawArmToPaw 零断手、大头杀 74% 胖圆肩托底、
 *   深夜椭圆贴边暖逆光、拍玻璃水波纹圆心对齐肉垫中心零压胡须
 */

import { resolveCustomSkin, type CatSkinConfig, type ResolvedSkin } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';
import {
  EMOTION_LOGICAL_H,
  EMOTION_LOGICAL_W,
  type EmotionDramaId,
  type EmotionDramaSnapshot,
  type EmotionParticle,
} from './emotionDramaState';

export type EmotionBackdropMode = 'transparent' | 'studio';

export interface EmotionRenderViewport {
  physW: number;
  physH: number;
  ox: number;
  oy: number;
  scale: number;
  cssW?: number;
  dpr?: number;
}

interface EmotionSkinPalette {
  id: string;
  fur: string;
  outline: string;
  highlightStroke: string | null;
  mask: string | null;
  orangePatch: string | null;
  darkPatch: string | null;
  stripeColor: string | null;
  bellyBib: string | null;
  earOuter: string;
  earLeft: string;
  earRight: string;
  earInner: string;
  tailColor: string;
  eyeTop: string;
  eyeBottom: string;
  pupil: string;
  eyeliner: string | null;
  nose: string;
  mouth: string;
  blush: string;
  whisker: string;
  pawPad: string;
  pawOutline: string;
  pattern: 'heimi' | 'ragdoll' | 'calico' | 'siamese' | 'tabby' | 'tuxedo' | 'custom';
  coolMouth: boolean;
  hasRedStar: boolean;
  fluffyCheeks: boolean;
  leftWristSpot: string | null;
  slyEyes: boolean;
  isDarkBase: boolean;
  headWidthScale: number;
}

interface PawPose {
  x: number;
  y: number;
  showPad: boolean;
  rot: number;
  scale?: number;
  connectArm?: boolean;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutBack(t: number): number {
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.36;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function buildEmotionSkinPalette(skin: CatSkinConfig): EmotionSkinPalette {
  const resolved: ResolvedSkin = resolveCustomSkin(skin);
  const id = skin.id;

  if (id === 'black') {
    return {
      id: 'black',
      fur: '#141314',
      outline: '#08080A',
      highlightStroke: 'rgba(215, 218, 224, 0.28)',
      mask: null,
      orangePatch: null,
      darkPatch: null,
      stripeColor: null,
      bellyBib: null,
      earOuter: '#141314',
      earLeft: '#141314',
      earRight: '#141314',
      earInner: '#2E2528',
      tailColor: '#141314',
      eyeTop: '#D4F044',
      eyeBottom: '#BEE030',
      pupil: '#0D0D0F',
      eyeliner: null,
      nose: '#E08896',
      mouth: 'rgba(232, 224, 218, 0.86)',
      blush: '#F28A9E',
      whisker: 'rgba(208, 212, 220, 0.72)',
      pawPad: '#F29DAA',
      pawOutline: '#08080A',
      pattern: 'heimi',
      coolMouth: true,
      hasRedStar: true,
      fluffyCheeks: false,
      leftWristSpot: null,
      slyEyes: false,
      isDarkBase: true,
      headWidthScale: 1,
    };
  }

  if (id === 'ragdoll') {
    return {
      id: 'ragdoll',
      fur: '#F6F0E6',
      outline: '#5D5148',
      highlightStroke: null,
      mask: '#9A897D',
      orangePatch: null,
      darkPatch: null,
      stripeColor: null,
      bellyBib: '#FFFDF9',
      earOuter: '#968579',
      earLeft: '#968579',
      earRight: '#968579',
      earInner: '#F4C0C7',
      tailColor: '#948276',
      eyeTop: '#244B8F',
      eyeBottom: '#92D6FF',
      pupil: '#101624',
      eyeliner: '#1E2433',
      nose: '#EE8E9E',
      mouth: 'rgba(72, 77, 92, 0.85)',
      blush: '#F492A6',
      whisker: 'rgba(104, 92, 82, 0.52)',
      pawPad: '#F4A6B4',
      pawOutline: '#5D5148',
      pattern: 'ragdoll',
      coolMouth: false,
      hasRedStar: false,
      fluffyCheeks: true,
      leftWristSpot: '#9A897D',
      slyEyes: false,
      isDarkBase: false,
      headWidthScale: 1,
    };
  }

  if (id === 'calico') {
    return {
      id: 'calico',
      fur: '#FCFAF5',
      outline: '#4F4640',
      highlightStroke: null,
      mask: null,
      orangePatch: '#EA9446',
      darkPatch: '#3C3634',
      stripeColor: null,
      bellyBib: null,
      earOuter: '#EA9446',
      earLeft: '#EA9446',
      earRight: '#3C3634',
      earInner: '#F2BFC4',
      tailColor: '#EA9446',
      eyeTop: '#5A8F3D',
      eyeBottom: '#C9E87C',
      pupil: '#101412',
      eyeliner: '#3A3430',
      nose: '#EF95A2',
      mouth: 'rgba(76, 68, 66, 0.85)',
      blush: '#F498A8',
      whisker: 'rgba(86, 76, 70, 0.56)',
      pawPad: '#F4A2B0',
      pawOutline: '#4F4640',
      pattern: 'calico',
      coolMouth: false,
      hasRedStar: false,
      fluffyCheeks: false,
      leftWristSpot: null,
      slyEyes: true,
      isDarkBase: false,
      headWidthScale: 1,
    };
  }

  const isSiamese = id === 'siamese' || resolved.pattern === 'siamese';
  const isTabby = id === 'orange-tabby' || resolved.pattern === 'tabby';
  const isTuxedo = id === 'tuxedo' || resolved.pattern === 'tuxedo';
  const isCalicoCustom = resolved.pattern === 'calico';
  const isDark = Boolean(resolved.isDarkBase);

  return {
    id,
    fur: resolved.furColor || '#F6F0E6',
    outline: resolved.outlineColor || (isDark ? '#0D0C11' : '#4E4239'),
    highlightStroke: isDark ? 'rgba(215, 218, 224, 0.25)' : null,
    mask: isSiamese ? resolved.maskColor || '#4B392E' : resolved.maskColor || null,
    orangePatch: isCalicoCustom ? resolved.calicoPatchColor || '#EA9446' : null,
    darkPatch: isCalicoCustom ? resolved.maskColor || '#3C3634' : null,
    stripeColor: isTabby ? resolved.stripeColor || '#C96D24' : null,
    bellyBib: resolved.bellyBibColor || (isTuxedo ? '#FAF9F5' : null),
    earOuter: resolved.earOuterColor || (isSiamese ? '#4B392E' : resolved.furColor || '#F6F0E6'),
    earLeft: isCalicoCustom
      ? resolved.calicoPatchColor || '#EA9446'
      : resolved.earOuterColor || resolved.furColor || '#F6F0E6',
    earRight: isCalicoCustom
      ? resolved.maskColor || '#3C3634'
      : resolved.earOuterColor || resolved.furColor || '#F6F0E6',
    earInner: resolved.earInnerColor || (isDark ? '#3D343A' : '#F3C0C6'),
    tailColor: resolved.tailColor || resolved.earOuterColor || resolved.furColor || '#F6F0E6',
    eyeTop: resolved.eyeColorTop || '#5A8F3D',
    eyeBottom: resolved.eyeColorBottom || resolved.eyeColorTop || '#C9E87C',
    pupil: resolved.pupilColor || '#101412',
    eyeliner: resolved.eyeEyeliner ? resolved.outlineColor || '#2B2420' : null,
    nose: resolved.noseColor || '#EE8E9E',
    mouth: resolved.mouthColor || (isDark ? 'rgba(232, 224, 218, 0.85)' : 'rgba(72, 66, 62, 0.85)'),
    blush: resolved.blushColor || '#F494A6',
    whisker: resolved.whiskerColor || (isDark ? 'rgba(214, 220, 232, 0.7)' : 'rgba(86, 76, 70, 0.54)'),
    pawPad: '#F4A2B0',
    pawOutline: resolved.pawOutlineColor || resolved.outlineColor || '#4E4239',
    pattern: isSiamese
      ? 'siamese'
      : isTabby
        ? 'tabby'
        : isTuxedo
          ? 'tuxedo'
          : isCalicoCustom
            ? 'calico'
            : 'custom',
    coolMouth: isDark,
    hasRedStar: false,
    fluffyCheeks: skin.faceShape === 'wide' || skin.faceShape === 'yuumi',
    leftWristSpot: null,
    slyEyes: false,
    isDarkBase: isDark,
    headWidthScale: clamp(skin.headWidth ?? 1, 0.88, 1.14),
  };
}

function drawStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  vp: EmotionRenderViewport,
  isNight: boolean,
  lampOn: boolean,
  t: number,
): void {
  const { physW, physH, ox, oy, scale } = vp;
  const grad = ctx.createLinearGradient(0, 0, 0, physH);
  if (isNight) {
    grad.addColorStop(0, '#201B26');
    grad.addColorStop(0.62, '#2F2630');
    grad.addColorStop(1, '#241C1B');
  } else {
    grad.addColorStop(0, '#FBF5E8');
    grad.addColorStop(0.64, '#F5EBDA');
    grad.addColorStop(1, '#ECDEC7');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, physW, physH);

  const deskPhysY = oy + EMOTION_LOGICAL_H * 0.67 * scale;
  ctx.fillStyle = isNight ? '#44352C' : '#E8D5B8';
  ctx.fillRect(0, deskPhysY, physW, physH - deskPhysY);
  ctx.fillStyle = isNight ? '#574539' : '#F2E3C9';
  ctx.fillRect(0, deskPhysY, physW, Math.max(4, 10 * scale));
  ctx.strokeStyle = isNight ? '#2B211C' : '#C9B18F';
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.beginPath();
  ctx.moveTo(0, deskPhysY);
  ctx.lineTo(physW, deskPhysY);
  ctx.stroke();

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  const winX = EMOTION_LOGICAL_W * 0.69;
  const winY = EMOTION_LOGICAL_H * 0.06;
  const winW = EMOTION_LOGICAL_W * 0.25;
  const winH = EMOTION_LOGICAL_H * 0.25;
  drawRoundRect(ctx, winX, winY, winW, winH, 14);
  ctx.fillStyle = isNight ? '#17192A' : '#E3EFF5';
  ctx.fill();
  ctx.strokeStyle = isNight ? '#574A44' : '#DFCFAF';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  if (isNight) {
    ctx.fillStyle = '#FCE6A4';
    ctx.beginPath();
    ctx.arc(winX + winW * 0.72, winY + winH * 0.34, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17192A';
    ctx.beginPath();
    ctx.arc(winX + winW * 0.77, winY + winH * 0.3, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 244, 204, 0.85)';
    const stars: Array<[number, number, number]> = [
      [0.24, 0.26, 2.2],
      [0.44, 0.2, 1.8],
      [0.36, 0.45, 2.0],
      [0.58, 0.56, 1.6],
    ];
    for (const [sx, sy, sr] of stars) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 2.5 + sx * 12);
      ctx.beginPath();
      ctx.arc(winX + winW * sx, winY + winH * sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = '#C7E2EE';
    ctx.fillRect(winX, winY + winH * 0.68, winW, winH * 0.34);
    ctx.fillStyle = '#FFFDF8';
    const cloudShift = Math.sin(t * 0.35) * 6;
    ctx.beginPath();
    ctx.arc(winX + winW * 0.32 + cloudShift, winY + winH * 0.36, 12, 0, Math.PI * 2);
    ctx.arc(winX + winW * 0.44 + cloudShift, winY + winH * 0.33, 15, 0, Math.PI * 2);
    ctx.arc(winX + winW * 0.56 + cloudShift, winY + winH * 0.38, 11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = isNight ? '#574A44' : '#DFCFAF';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(winX + winW / 2, winY);
  ctx.lineTo(winX + winW / 2, winY + winH);
  ctx.moveTo(winX, winY + winH * 0.56);
  ctx.lineTo(winX + winW, winY + winH * 0.56);
  ctx.stroke();

  if (isNight && lampOn) {
    const lampX = 128;
    const lampY = 330;
    const glow = ctx.createRadialGradient(lampX, lampY, 18, lampX + 120, lampY + 40, 560);
    glow.addColorStop(0, 'rgba(255, 214, 126, 0.46)');
    glow.addColorStop(0.42, 'rgba(255, 186, 94, 0.20)');
    glow.addColorStop(1, 'rgba(255, 175, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-200, -100, EMOTION_LOGICAL_W + 400, EMOTION_LOGICAL_H + 200);
  }

  ctx.restore();
}

function drawKeyboard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  tilt: number,
  pressedKey: number,
  isNight: boolean,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt || 0);
  ctx.scale(scale, scale);

  const kw = 266;
  const kh = 66;
  drawRoundRect(ctx, -kw / 2 + 4, -kh / 2 + 8, kw, kh, 12);
  ctx.fillStyle = isNight ? 'rgba(10, 7, 5, 0.45)' : 'rgba(92, 68, 42, 0.17)';
  ctx.fill();

  drawRoundRect(ctx, -kw / 2, -kh / 2, kw, kh, 12);
  ctx.fillStyle = isNight ? '#544943' : '#EFE7D9';
  ctx.fill();
  ctx.strokeStyle = isNight ? '#2A221E' : '#857463';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  const rows = [
    { y: -23, cols: 11, w: 19.5 },
    { y: -5, cols: 10, w: 21 },
    { y: 13, cols: 8, w: 21.5 },
  ];
  let idx = 0;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    let x = -kw / 2 + 12;
    for (let c = 0; c < row.cols; c++) {
      let keyW = row.w;
      if (r === 2 && c === 3) keyW = 74;
      const isEnter = r === 1 && c === row.cols - 1;
      const isEsc = r === 0 && c === 0;
      const down = pressedKey === idx ? 2.2 : 0;

      drawRoundRect(ctx, x, row.y + down, keyW - 3, 13.5, 3.5);
      if (isEnter) ctx.fillStyle = '#E46835';
      else if (isEsc) ctx.fillStyle = '#E59B38';
      else ctx.fillStyle = isNight ? '#6E6159' : '#FFFDF9';
      ctx.fill();
      ctx.strokeStyle = isNight ? '#342B26' : '#AE9E8B';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      x += keyW;
      idx++;
    }
  }
  ctx.restore();
}

function drawWarmLamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  on: boolean,
  t: number,
): void {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = '#755B4B';
  ctx.strokeStyle = '#332620';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 68, 28, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#91735E';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 62);
  ctx.quadraticCurveTo(-16, 20, 8, -20);
  ctx.stroke();

  ctx.save();
  ctx.translate(11, -24);
  ctx.rotate(0.28);
  ctx.beginPath();
  ctx.moveTo(-19, -15);
  ctx.lineTo(19, -15);
  ctx.lineTo(30, 17);
  ctx.lineTo(-30, 17);
  ctx.closePath();
  ctx.fillStyle = on ? '#FFE39C' : '#7D726C';
  ctx.fill();
  ctx.strokeStyle = '#3B2D24';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  if (on) {
    const pulse = 0.9 + 0.1 * Math.sin(t * 2.8);
    const cone = ctx.createLinearGradient(0, 16, 0, 145);
    cone.addColorStop(0, `rgba(255, 224, 138, ${0.46 * pulse})`);
    cone.addColorStop(1, 'rgba(255, 210, 110, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(-28, 17);
    ctx.lineTo(28, 17);
    ctx.lineTo(96, 140);
    ctx.lineTo(-82, 140);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

function drawBlanket(ctx: CanvasRenderingContext2D, x: number, y: number, progress: number): void {
  if (progress <= 0.02) return;
  ctx.save();
  const slideX = lerp(x - 110, x, progress);
  ctx.translate(slideX, y);
  ctx.scale(lerp(0.65, 1, progress), lerp(0.85, 1, progress));

  ctx.beginPath();
  ctx.moveTo(-64, -14);
  ctx.quadraticCurveTo(0, -24, 66, -8);
  ctx.quadraticCurveTo(72, 18, 54, 36);
  ctx.quadraticCurveTo(0, 44, -58, 34);
  ctx.quadraticCurveTo(-72, 12, -64, -14);
  ctx.closePath();
  ctx.fillStyle = '#FCE6AE';
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(222, 163, 76, 0.48)';
  ctx.lineWidth = 4;
  for (let gx = -70; gx <= 70; gx += 18) {
    ctx.beginPath();
    ctx.moveTo(gx, -32);
    ctx.lineTo(gx + 6, 50);
    ctx.stroke();
  }
  for (let gy = -22; gy <= 42; gy += 16) {
    ctx.beginPath();
    ctx.moveTo(-76, gy);
    ctx.lineTo(76, gy + 4);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = '#8C6838';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
}

function drawOffworkBanner(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  openRatio: number,
  t: number,
  slapRatio = 0,
): { leftStickX: number; rightStickX: number; stickY: number } {
  if (openRatio <= 0.02) return { leftStickX: cx, rightStickX: cx, stickY: cy };
  const bw = 286 * openRatio;
  const bh = 48;
  const wave = Math.sin(t * 7) * 2.5;
  const y = cy + wave;
  const leftPivotX = cx - bw / 2 - 4;
  const leftPivotY = y + bh / 2 + 38;
  // 右爪离杆拍飞按键时，横幅绕左手木棍支点轻微倾斜，右木棍缩短收进横幅下沿不再悬空直立
  const tilt = slapRatio > 0 ? -0.15 * slapRatio : 0;
  const rightStickBottom = slapRatio > 0 ? bh / 2 + 12 : bh / 2 + 54;

  ctx.save();
  ctx.translate(leftPivotX, leftPivotY);
  ctx.rotate(tilt);
  ctx.translate(cx - leftPivotX, y - leftPivotY);

  ctx.strokeStyle = '#7A4E2A';
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-bw / 2 - 4, -bh / 2 - 6);
  ctx.lineTo(-bw / 2 - 4, bh / 2 + 54);
  ctx.moveTo(bw / 2 + 4, -bh / 2 - 6);
  ctx.lineTo(bw / 2 + 4, rightStickBottom);
  ctx.stroke();

  drawRoundRect(ctx, -bw / 2, -bh / 2, bw, bh, 8);
  ctx.fillStyle = '#D93B2B';
  ctx.fill();
  ctx.strokeStyle = '#FFE159';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (openRatio > 0.65) {
    ctx.save();
    ctx.setLineDash([5, 4]);
    drawRoundRect(ctx, -bw / 2 + 5, -bh / 2 + 5, bw - 10, bh - 10, 5);
    ctx.strokeStyle = 'rgba(255, 225, 89, 0.72)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#FFF176';
    ctx.font = '800 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('不准卷了！下班！！', 0, 1);
  }
  ctx.restore();
  return {
    leftStickX: leftPivotX,
    rightStickX: cx + bw / 2 + 4,
    stickY: leftPivotY,
  };
}

function drawDriedFish(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  rot: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.scale(s || 1, s || 1);
  ctx.fillStyle = '#D98632';
  ctx.strokeStyle = '#5A3615';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(18, -6);
  ctx.lineTo(18, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2B1B0C';
  ctx.beginPath();
  ctx.arc(-6, -1, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFishBag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  tilt: number,
): void {
  if (scale <= 0.02) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt || 0);
  ctx.scale(scale, scale);

  drawRoundRect(ctx, -34, -38, 68, 76, 9);
  ctx.fillStyle = '#F7C95C';
  ctx.fill();
  ctx.strokeStyle = '#5D3C1C';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.fillStyle = '#E0622D';
  ctx.fillRect(-33, -37, 66, 13);

  ctx.fillStyle = '#4A2E14';
  ctx.font = '800 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('特级', 0, -5);
  ctx.fillText('小鱼干', 0, 12);

  drawDriedFish(ctx, -11, -44, 0.92, -0.42);
  drawDriedFish(ctx, 11, -46, 0.88, 0.32);
  ctx.restore();
}

function traceHeadPath(ctx: CanvasRenderingContext2D, skin: EmotionSkinPalette, headR: number): void {
  const rx = headR * 1.07 * skin.headWidthScale;
  const ry = headR * 0.93;
  ctx.beginPath();
  if (skin.fluffyCheeks) {
    ctx.moveTo(0, -ry);
    ctx.bezierCurveTo(rx * 0.65, -ry, rx * 0.98, -ry * 0.55, rx * 0.96, -8);
    ctx.lineTo(rx * 1.14, -2);
    ctx.lineTo(rx * 0.99, 8);
    ctx.lineTo(rx * 1.12, 18);
    ctx.lineTo(rx * 0.93, 25);
    ctx.lineTo(rx * 1.01, 35);
    ctx.quadraticCurveTo(rx * 0.68, ry * 1.02, 0, ry);
    ctx.quadraticCurveTo(-rx * 0.68, ry * 1.02, -rx * 1.01, 35);
    ctx.lineTo(-rx * 0.93, 25);
    ctx.lineTo(-rx * 1.12, 18);
    ctx.lineTo(-rx * 0.99, 8);
    ctx.lineTo(-rx * 1.14, -2);
    ctx.lineTo(-rx * 0.96, -8);
    ctx.bezierCurveTo(-rx * 0.98, -ry * 0.55, -rx * 0.65, -ry, 0, -ry);
  } else {
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.closePath();
}

// === 全套 wardrobeAccessories 配饰精准渲染 ===

function drawBucketHatWhole(
  ctx: CanvasRenderingContext2D,
  headR: number,
  bodyColor = '#FBE8C5',
  accentColor = '#E46835',
): void {
  ctx.save();
  ctx.translate(0, -headR * 0.62);
  ctx.beginPath();
  ctx.moveTo(-headR * 0.56, 4);
  ctx.quadraticCurveTo(-headR * 0.48, -headR * 0.44, 0, -headR * 0.46);
  ctx.quadraticCurveTo(headR * 0.48, -headR * 0.44, headR * 0.56, 4);
  ctx.closePath();
  ctx.fillStyle = bodyColor;
  ctx.fill();
  ctx.strokeStyle = '#6E5132';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-headR * 0.84, 12);
  ctx.quadraticCurveTo(0, 26, headR * 0.84, 12);
  ctx.quadraticCurveTo(headR * 0.58, 0, 0, 3);
  ctx.quadraticCurveTo(-headR * 0.58, 0, -headR * 0.84, 12);
  ctx.closePath();
  ctx.fillStyle = '#F5DCA8';
  ctx.fill();
  ctx.strokeStyle = '#6E5132';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-headR * 0.55, 2);
  ctx.quadraticCurveTo(0, 11, headR * 0.55, 2);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawBeretHat(
  ctx: CanvasRenderingContext2D,
  headR: number,
  color = '#C95A49',
): void {
  ctx.save();
  ctx.translate(-headR * 0.08, -headR * 0.78);
  ctx.rotate(-0.14);
  ctx.beginPath();
  ctx.ellipse(0, 0, headR * 0.64, headR * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#58251E';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -headR * 0.28);
  ctx.quadraticCurveTo(4, -headR * 0.44, 8, -headR * 0.42);
  ctx.strokeStyle = '#58251E';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawCrownAccessory(ctx: CanvasRenderingContext2D, headR: number): void {
  ctx.save();
  ctx.translate(0, -headR * 0.88);
  ctx.beginPath();
  ctx.moveTo(-22, 8);
  ctx.lineTo(-26, -12);
  ctx.lineTo(-10, -2);
  ctx.lineTo(0, -18);
  ctx.lineTo(10, -2);
  ctx.lineTo(26, -12);
  ctx.lineTo(22, 8);
  ctx.closePath();
  ctx.fillStyle = '#F7C948';
  ctx.fill();
  ctx.strokeStyle = '#7A5212';
  ctx.lineWidth = 2.3;
  ctx.stroke();
  ctx.fillStyle = '#E4574F';
  ctx.beginPath();
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWitchHatAccessory(
  ctx: CanvasRenderingContext2D,
  headR: number,
  color = '#2D214A',
  accent = '#F5C842',
): void {
  ctx.save();
  ctx.translate(0, -headR * 0.68);
  ctx.beginPath();
  ctx.ellipse(0, 8, headR * 0.82, 11, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#181129';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-headR * 0.45, 5);
  ctx.quadraticCurveTo(-8, -32, 12, -46);
  ctx.quadraticCurveTo(18, -16, headR * 0.45, 5);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = accent;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-headR * 0.42, 3);
  ctx.quadraticCurveTo(0, 9, headR * 0.42, 3);
  ctx.stroke();
  ctx.restore();
}

function drawAntlersAccessory(ctx: CanvasRenderingContext2D, headR: number): void {
  ctx.save();
  ctx.translate(0, -headR * 0.72);
  ctx.strokeStyle = '#8C5634';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 16, 4);
    ctx.quadraticCurveTo(dir * 24, -14, dir * 32, -26);
    ctx.moveTo(dir * 22, -10);
    ctx.lineTo(dir * 14, -22);
    ctx.moveTo(dir * 27, -18);
    ctx.lineTo(dir * 38, -16);
    ctx.stroke();
  }
  ctx.fillStyle = '#4F9D5A';
  ctx.beginPath();
  ctx.ellipse(-7, 2, 7, 3.5, -0.35, 0, Math.PI * 2);
  ctx.ellipse(7, 2, 7, 3.5, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E04638';
  ctx.beginPath();
  ctx.arc(0, 3, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBow(ctx: CanvasRenderingContext2D, headR: number, color = '#E46835'): void {
  ctx.save();
  ctx.translate(-headR * 0.52, -headR * 0.72);
  ctx.rotate(-0.34);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#6D2C12';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-21, -15, -23, 0);
  ctx.quadraticCurveTo(-21, 15, 0, 0);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(21, -15, 23, 0);
  ctx.quadraticCurveTo(21, 15, 0, 0);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 5.8, 0, Math.PI * 2);
  ctx.fillStyle = '#FF9C66';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSunglasses(
  ctx: CanvasRenderingContext2D,
  headR: number,
  eyeSpan: number,
  eyeY: number,
  eyeR: number,
  pushedUp: boolean,
): void {
  ctx.save();
  if (pushedUp) {
    ctx.translate(0, -headR * 0.46);
    ctx.scale(0.92, 0.64);
  }
  const lensW = Math.max(headR * 0.58, eyeR * 2.65);
  const lensH = Math.max(headR * 0.4, eyeR * 2.15);

  ctx.strokeStyle = '#181513';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(-eyeSpan + lensW * 0.36, eyeY - 1);
  ctx.quadraticCurveTo(0, eyeY - 7, eyeSpan - lensW * 0.36, eyeY - 1);
  ctx.stroke();

  for (const dir of [-1, 1]) {
    const lx = dir * eyeSpan;
    drawRoundRect(ctx, lx - lensW / 2, eyeY - lensH / 2, lensW, lensH, 8.5);
    ctx.fillStyle = 'rgba(20, 18, 18, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#D9AA5B';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.46)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(lx - lensW * 0.25, eyeY - lensH * 0.28);
    ctx.lineTo(lx - lensW * 0.04, eyeY + lensH * 0.26);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRoundGlasses(
  ctx: CanvasRenderingContext2D,
  headR: number,
  eyeSpan: number,
  eyeY: number,
  eyeR: number,
  pushedUp: boolean,
): void {
  ctx.save();
  if (pushedUp) {
    ctx.translate(0, -headR * 0.44);
    ctx.scale(0.9, 0.68);
  }
  const r = Math.max(15, eyeR * 1.24);
  ctx.strokeStyle = '#D6A44F';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-eyeSpan + r * 0.88, eyeY);
  ctx.quadraticCurveTo(0, eyeY - 5, eyeSpan - r * 0.88, eyeY);
  ctx.stroke();
  for (const dir of [-1, 1]) {
    const lx = dir * eyeSpan;
    ctx.fillStyle = 'rgba(255, 252, 244, 0.16)';
    ctx.beginPath();
    ctx.arc(lx, eyeY, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawNeckAccessory(
  ctx: CanvasRenderingContext2D,
  neckId: string,
  neckColor?: string,
  neckAccent?: string,
): void {
  ctx.save();
  ctx.translate(0, 44);
  if (neckId.includes('scarf')) {
    const mainC = neckColor || '#D94F38';
    const accC = neckAccent || '#FAF0DC';
    drawRoundRect(ctx, -38, -9, 76, 18, 9);
    ctx.fillStyle = mainC;
    ctx.fill();
    ctx.strokeStyle = '#5E2418';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // 垂落流苏尾
    drawRoundRect(ctx, -30, 6, 16, 24, 5);
    ctx.fillStyle = mainC;
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = accC;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-22, -8);
    ctx.lineTo(-22, 8);
    ctx.moveTo(0, -8);
    ctx.lineTo(0, 8);
    ctx.moveTo(22, -8);
    ctx.lineTo(22, 8);
    ctx.stroke();
  } else if (neckId.includes('bowtie') || neckId.includes('bow')) {
    ctx.fillStyle = neckColor || '#E4574F';
    ctx.strokeStyle = '#5E211C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-16, -9);
    ctx.lineTo(-16, 9);
    ctx.closePath();
    ctx.moveTo(0, 0);
    ctx.lineTo(16, -9);
    ctx.lineTo(16, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FF9C66';
    ctx.fill();
    ctx.stroke();
  } else if (neckId.includes('collar')) {
    // 项圈 + 金铃铛
    ctx.strokeStyle = neckColor || '#D94F38';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-30, -2);
    ctx.quadraticCurveTo(0, 9, 30, -2);
    ctx.stroke();
    ctx.fillStyle = '#F7C948';
    ctx.strokeStyle = '#7A5212';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 9, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSproutAccessory(
  ctx: CanvasRenderingContext2D,
  headR: number,
  color = '#58B957',
  accent = '#9BE36E',
): void {
  ctx.save();
  ctx.translate(0, -headR * 0.9);
  ctx.strokeStyle = '#2F6E31';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.quadraticCurveTo(-2, -10, 0, -22);
  ctx.stroke();

  // 左嫩叶
  ctx.save();
  ctx.translate(-1, -18);
  ctx.rotate(-0.55);
  ctx.beginPath();
  ctx.ellipse(-10, 0, 11.5, 6.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#2F6E31';
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.restore();

  // 右嫩叶
  ctx.save();
  ctx.translate(1, -20);
  ctx.rotate(0.48);
  ctx.beginPath();
  ctx.ellipse(10.5, 0, 12, 6.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.strokeStyle = '#2F6E31';
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawHaloAccessory(ctx: CanvasRenderingContext2D, headR: number): void {
  ctx.save();
  ctx.translate(0, -headR * 1.16);
  ctx.strokeStyle = 'rgba(255, 224, 118, 0.45)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(0, 0, 27, 8, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#F7C948';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 27, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawChefHatAccessory(ctx: CanvasRenderingContext2D, headR: number): void {
  ctx.save();
  ctx.translate(0, -headR * 0.72);
  // 蓬松三朵云状高厨师帽冠
  ctx.fillStyle = '#FFFDF9';
  ctx.strokeStyle = '#6E655E';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(-18, -16, 15, Math.PI * 0.7, Math.PI * 1.9);
  ctx.arc(0, -24, 17.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.arc(18, -16, 15, Math.PI * 1.1, Math.PI * 0.3);
  ctx.lineTo(24, 6);
  ctx.lineTo(-24, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 竖褶微纹
  ctx.strokeStyle = 'rgba(130, 120, 110, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(-7, 2);
  ctx.moveTo(8, -14);
  ctx.lineTo(7, 2);
  ctx.stroke();

  // 底部帽箍
  drawRoundRect(ctx, -26, 2, 52, 12, 4);
  ctx.fillStyle = '#F5EFE6';
  ctx.fill();
  ctx.strokeStyle = '#6E655E';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function drawFishClipAccessory(
  ctx: CanvasRenderingContext2D,
  headR: number,
  color = '#4E98D8',
  accent = '#F5C451',
): void {
  ctx.save();
  ctx.translate(-headR * 0.56, -headR * 0.68);
  ctx.rotate(-0.36);
  // 金属小发夹底托
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16, 5);
  ctx.lineTo(15, 5);
  ctx.stroke();

  // 招财蓝金小鱼本体
  ctx.fillStyle = color;
  ctx.strokeStyle = '#244A6E';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 12, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 鱼尾鳍
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(18, -6.5);
  ctx.lineTo(18, 6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 鱼眼与鳞片高光
  ctx.fillStyle = '#FFFDF9';
  ctx.beginPath();
  ctx.arc(-7.5, -1.5, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#182430';
  ctx.beginPath();
  ctx.arc(-7.8, -1.5, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPixelShades(
  ctx: CanvasRenderingContext2D,
  headR: number,
  eyeSpan: number,
  eyeY: number,
  eyeR: number,
  pushedUp: boolean,
): void {
  ctx.save();
  if (pushedUp) {
    ctx.translate(0, -headR * 0.46);
    ctx.scale(0.92, 0.66);
  }
  const lensW = Math.max(headR * 0.54, eyeR * 2.45);
  const lensH = Math.max(headR * 0.34, eyeR * 1.72);
  // 顶部横梁
  ctx.fillStyle = '#141418';
  ctx.fillRect(-eyeSpan - lensW * 0.54, eyeY - lensH * 0.54, (eyeSpan + lensW * 0.54) * 2, 5.5);

  for (const dir of [-1, 1]) {
    const lx = dir * eyeSpan;
    // 阶梯像素镜片
    ctx.fillStyle = '#141418';
    ctx.fillRect(lx - lensW / 2, eyeY - lensH * 0.42, lensW, lensH * 0.62);
    ctx.fillRect(lx - lensW * 0.38, eyeY + lensH * 0.14, lensW * 0.76, lensH * 0.28);
    ctx.fillRect(lx - lensW * 0.24, eyeY + lensH * 0.34, lensW * 0.48, lensH * 0.16);
    // 经典 8-bit 白色像素斜高光方块
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(lx - lensW * 0.32, eyeY - lensH * 0.28, 4.5, 4.5);
    ctx.fillRect(lx - lensW * 0.18, eyeY - lensH * 0.08, 4.5, 4.5);
    ctx.fillRect(lx - lensW * 0.04, eyeY + lensH * 0.12, 4.5, 4.5);
  }
  ctx.restore();
}

function drawHeartBlushAccessory(ctx: CanvasRenderingContext2D): void {
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(dir * 34, 15);
    // 柔粉底层小红晕
    ctx.fillStyle = 'rgba(255, 134, 166, 0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 1, 11.5, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    // 娇嫩桃心贴
    const s = 6.2;
    ctx.fillStyle = '#F26B92';
    ctx.strokeStyle = '#9E2C4D';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.45);
    ctx.bezierCurveTo(-s, -s * 0.25, -s * 0.55, -s * 1.1, 0, -s * 0.35);
    ctx.bezierCurveTo(s * 0.55, -s * 1.1, s, -s * 0.25, 0, s * 0.45);
    ctx.fill();
    ctx.stroke();
    // 旁侧暖金星光小贴
    drawFourPointStar(ctx, dir * 10, -4, 3.6, '#FFD25A');
    ctx.restore();
  }
}

function drawHeadsetAccessory(ctx: CanvasRenderingContext2D, headR: number): void {
  ctx.save();
  // 高拱头梁绕过双耳外侧与上方，绝不穿透双耳
  ctx.strokeStyle = '#2B2B30';
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, -headR * 0.34, headR * 1.24, headR * 0.94, 0, Math.PI * 1.06, Math.PI * 1.94);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235, 238, 244, 0.32)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, -headR * 0.34, headR * 1.21, headR * 0.91, 0, Math.PI * 1.22, Math.PI * 1.78);
  ctx.stroke();

  // 耳罩外移且略高，避开猫须区域（胡须在 y=3..17）
  for (const dir of [-1, 1]) {
    drawRoundRect(ctx, dir * headR * 1.18 - 8.5, -24, 17, 25, 8.5);
    ctx.fillStyle = '#383A42';
    ctx.fill();
    ctx.strokeStyle = '#E46835';
    ctx.lineWidth = 2.1;
    ctx.stroke();
  }
  ctx.restore();
}

function renderWardrobeAccessoriesOnHead(
  ctx: CanvasRenderingContext2D,
  accessories: AccessoryLoadout | null | undefined,
  headR: number,
  eyeSpan: number,
  eyeY: number,
  eyeR: number,
  pushGlassesUp: boolean,
): void {
  if (!accessories) return;

  if (accessories.headset) {
    drawHeadsetAccessory(ctx, headR);
  }

  const headTop = accessories.headTop;
  if (headTop) {
    if (headTop === 'bucket' || headTop === 'bucket-hat' || headTop === 'straw-hat') {
      drawBucketHatWhole(
        ctx,
        headR,
        accessories.headTopColor || (headTop === 'straw-hat' ? '#F3D48E' : '#FBE8C5'),
        accessories.headTopAccent || (headTop === 'straw-hat' ? '#D9543B' : '#E46835'),
      );
    } else if (headTop === 'beret') {
      drawBeretHat(ctx, headR, accessories.headTopColor || '#C95A49');
    } else if (headTop === 'witch-hat') {
      drawWitchHatAccessory(
        ctx,
        headR,
        accessories.headTopColor || '#2D214A',
        accessories.headTopAccent || '#F5C842',
      );
    } else if (headTop === 'xmas-antlers') {
      drawAntlersAccessory(ctx, headR);
    } else if (headTop === 'sprout') {
      drawSproutAccessory(
        ctx,
        headR,
        accessories.headTopColor || '#58B957',
        accessories.headTopAccent || '#9BE36E',
      );
    } else if (headTop === 'halo') {
      drawHaloAccessory(ctx, headR);
    } else if (headTop === 'chef-hat') {
      drawChefHatAccessory(ctx, headR);
    } else if (headTop === 'fish-clip') {
      drawFishClipAccessory(
        ctx,
        headR,
        accessories.headTopColor || '#4E98D8',
        accessories.headTopAccent || '#F5C451',
      );
    } else if (headTop.includes('crown')) {
      drawCrownAccessory(ctx, headR);
    } else if (headTop === 'bow' || headTop === 'ribbon-bow') {
      drawBow(ctx, headR, accessories.headTopColor || '#E46835');
    }
    // 未知 headTop ID 静默跳过，绝不胡乱兜底画渔夫帽
  }

  const face = accessories.face;
  if (face) {
    if (face === 'heart-blush') {
      drawHeartBlushAccessory(ctx);
    } else if (face === 'pixel-shades') {
      drawPixelShades(ctx, headR, eyeSpan, eyeY, eyeR, pushGlassesUp);
    } else if (face === 'round-glasses') {
      drawRoundGlasses(ctx, headR, eyeSpan, eyeY, eyeR, pushGlassesUp);
    } else if (face === 'friday-shades' || face === 'sunglasses' || face === 'cool-sunglasses') {
      drawSunglasses(ctx, headR, eyeSpan, eyeY, eyeR, pushGlassesUp);
    }
    // 未知 face ID 静默跳过，绝不胡乱兜底画黑墨镜
  }
}

// === 连续粗描边毛绒猫臂 + 猫爪 ===

function drawArmToPaw(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  sx: number,
  sy: number,
  px: number,
  py: number,
  isLeft: boolean,
): void {
  const dx = px - sx;
  const dy = py - sy;
  if (dx * dx + dy * dy < 16 * 16) return;
  const midX = (sx + px) * 0.5 + (isLeft ? -8 : 8);
  const midY = (sy + py) * 0.5 + 10;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = skin.outline;
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(midX, midY, px, py);
  ctx.stroke();

  ctx.strokeStyle = skin.fur;
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(midX, midY, px, py);
  ctx.stroke();

  if (isLeft && skin.leftWristSpot) {
    ctx.fillStyle = skin.leftWristSpot;
    ctx.beginPath();
    ctx.ellipse(lerp(sx, px, 0.68), lerp(sy, py, 0.68), 8, 6, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPaw(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  x: number,
  y: number,
  showPad: boolean,
  rot: number,
  scale: number,
  isLeft: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot || 0);
  ctx.scale(scale || 1, scale || 1);

  ctx.fillStyle = skin.fur;
  ctx.strokeStyle = skin.pawOutline;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17.5, 15.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isLeft && skin.leftWristSpot) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = skin.leftWristSpot;
    ctx.beginPath();
    ctx.ellipse(-7, 6, 8.5, 6.5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.stroke();

  if (showPad) {
    ctx.fillStyle = skin.pawPad;
    ctx.beginPath();
    ctx.ellipse(0, 3, 7.2, 5.6, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [tx, ty] of [
      [-6.5, -5.2],
      [0, -7.2],
      [6.5, -5.2],
    ]) {
      ctx.beginPath();
      ctx.ellipse(tx, ty, 3.1, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

interface CatPoseCommon {
  x: number;
  y: number;
  scale: number;
  headTilt: number;
  breath: number;
  tailPhase: number;
  tailSpeed: number;
  earFlat: number;
  earTwitch: number;
  eyeMode: 'normal' | 'big' | 'sparkle' | 'happy' | 'sleepy' | 'shock';
  lookX: number;
  lookY: number;
  blush: number;
  mouthMode: 'cool' | 'w' | 'yawn' | 'o' | 'munch';
  noseSquish?: number;
  leftPaw: PawPose | null;
  rightPaw: PawPose | null;
  accessories: AccessoryLoadout | null | undefined;
  closeupShoulder?: boolean;
  coverFace?: boolean;
  sweatDrop?: boolean;
  rimLight?: boolean;
  pushGlassesUp?: boolean;
}

function drawCatBodyBehindDesk(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  opts: CatPoseCommon,
): void {
  const { x, y, scale, breath, tailPhase, tailSpeed, rimLight, closeupShoulder } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  if (!closeupShoulder) {
    ctx.save();
    const sway = Math.sin(tailPhase * (tailSpeed || 1)) * (tailSpeed > 3 ? 28 : 13);
    ctx.strokeStyle = skin.tailColor || skin.fur;
    ctx.lineWidth = skin.pattern === 'ragdoll' ? 19 : 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 52);
    ctx.quadraticCurveTo(88 + sway * 0.4, 30, 84 + sway, -14);
    ctx.stroke();
    ctx.strokeStyle = skin.outline;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  if (closeupShoulder) {
    ctx.moveTo(-48, 22);
    ctx.bezierCurveTo(-84, 34, -108, 76, -118, 160);
    ctx.lineTo(118, 160);
    ctx.bezierCurveTo(108, 76, 84, 34, 48, 22);
    ctx.closePath();
  } else {
    ctx.ellipse(0, 56 + breath * 1.4, 54, 46 - breath * 0.8, 0, 0, Math.PI * 2);
  }
  ctx.fillStyle = skin.fur;
  ctx.fill();

  if (skin.pattern === 'calico' && skin.orangePatch && skin.darkPatch) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = skin.orangePatch;
    ctx.beginPath();
    ctx.ellipse(-34, 48, 24, 20, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin.darkPatch;
    ctx.beginPath();
    ctx.ellipse(34, 56, 22, 18, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (skin.bellyBib && !closeupShoulder) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = skin.bellyBib;
    ctx.beginPath();
    ctx.ellipse(0, 58, 24, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.strokeStyle = skin.outline;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  if (rimLight && !closeupShoulder) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 213, 138, 0.82)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 56 + breath * 1.4, 54, 46 - breath * 0.8, 0, Math.PI * 0.76, Math.PI * 1.28);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  if (opts.accessories?.neck && !closeupShoulder) {
    drawNeckAccessory(
      ctx,
      opts.accessories.neck,
      opts.accessories.neckColor,
      opts.accessories.neckAccent,
    );
  }

  ctx.restore();
}

function drawCatHeadAndPaws(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  opts: CatPoseCommon,
): void {
  const {
    x,
    y,
    scale,
    headTilt,
    breath,
    earFlat,
    earTwitch,
    eyeMode,
    lookX,
    lookY,
    blush,
    mouthMode,
    noseSquish,
    leftPaw,
    rightPaw,
    accessories,
    coverFace,
    sweatDrop,
    rimLight,
    pushGlassesUp,
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const headR = 56;

  ctx.save();
  ctx.translate(0, -14 + breath * 2.0);
  ctx.rotate(headTilt || 0);

  // 1. 双耳
  for (const dir of [-1, 1]) {
    ctx.save();
    const twitch = earTwitch ? Math.sin(earTwitch * 36) * 0.14 * dir : 0;
    const baseAngle = dir * (0.24 + (earFlat || 0) * 0.72) + twitch;
    ctx.translate(dir * 34, -36 + (earFlat || 0) * 12);
    ctx.rotate(baseAngle);
    ctx.beginPath();
    ctx.moveTo(-16, 12);
    ctx.quadraticCurveTo(-4, -26, 0, -28);
    ctx.quadraticCurveTo(8, -24, 17, 12);
    ctx.closePath();
    ctx.fillStyle = dir < 0 ? skin.earLeft : skin.earRight;
    ctx.fill();
    ctx.strokeStyle = skin.outline;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-8, 7);
    ctx.quadraticCurveTo(-1, -13, 0, -14);
    ctx.quadraticCurveTo(3, -12, 8, 7);
    ctx.closePath();
    ctx.fillStyle = skin.earInner;
    ctx.fill();

    if (skin.hasRedStar && dir < 0) {
      drawFourPointStar(ctx, -10, -8, 6.2, '#EE6352');
    }
    ctx.restore();
  }

  // 2. 头部轮廓
  traceHeadPath(ctx, skin, headR);
  ctx.fillStyle = skin.fur;
  ctx.fill();

  // 3. 花纹裁剪层
  ctx.save();
  ctx.clip();
  if (skin.pattern === 'ragdoll' && skin.mask) {
    ctx.fillStyle = skin.mask;
    ctx.beginPath();
    ctx.ellipse(-35, -18, 35, 31, -0.35, 0, Math.PI * 2);
    ctx.ellipse(35, -18, 35, 31, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin.fur;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(-22, 24);
    ctx.lineTo(22, 24);
    ctx.closePath();
    ctx.fill();
  } else if (skin.pattern === 'calico' && skin.orangePatch && skin.darkPatch) {
    ctx.fillStyle = skin.orangePatch;
    ctx.beginPath();
    ctx.ellipse(-34, -26, 36, 28, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skin.darkPatch;
    ctx.beginPath();
    ctx.ellipse(36, -24, 34, 27, 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.pattern === 'siamese' && skin.mask) {
    ctx.fillStyle = skin.mask;
    ctx.beginPath();
    ctx.ellipse(0, 4, 34, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.pattern === 'tabby' && skin.stripeColor) {
    ctx.strokeStyle = skin.stripeColor;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -44);
    ctx.lineTo(-8, -28);
    ctx.moveTo(0, -48);
    ctx.lineTo(0, -28);
    ctx.moveTo(14, -44);
    ctx.lineTo(8, -28);
    ctx.stroke();
  } else if (skin.pattern === 'tuxedo') {
    ctx.fillStyle = skin.bellyBib || '#FAF9F5';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(-34, 54);
    ctx.lineTo(34, 54);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  traceHeadPath(ctx, skin, headR);
  ctx.strokeStyle = skin.outline;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  if (rimLight) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 213, 138, 0.88)';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      headR * 1.07 * skin.headWidthScale,
      headR * 0.93,
      0,
      Math.PI * 0.68,
      Math.PI * 1.32,
    );
    ctx.stroke();
    ctx.restore();
  } else if (skin.highlightStroke) {
    ctx.strokeStyle = skin.highlightStroke;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, headR * 0.98, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
  }

  // 4. 腮红
  const blushAlpha = clamp(blush || 0, 0, 1);
  if (blushAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = blushAlpha * 0.62;
    ctx.fillStyle = skin.blush;
    ctx.beginPath();
    ctx.ellipse(-34, 14, 10.5, 6, 0, 0, Math.PI * 2);
    ctx.ellipse(34, 14, 10.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 5. 眼睛
  const eyeY = -4;
  const eyeSpan = 24;
  const er = eyeMode === 'big' ? 14.5 : eyeMode === 'shock' ? 13.5 : 12.2;

  for (const dir of [-1, 1]) {
    const ex = dir * eyeSpan;
    ctx.save();
    ctx.translate(ex, eyeY);

    if (eyeMode === 'happy') {
      ctx.strokeStyle = skin.isDarkBase ? skin.eyeTop : skin.outline;
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 4, 10, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else if (eyeMode === 'sleepy') {
      ctx.fillStyle = skin.eyeBottom;
      ctx.beginPath();
      ctx.ellipse(0, 2, 10.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.outline;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = skin.pattern === 'ragdoll' && skin.mask ? skin.mask : skin.fur;
      ctx.fillRect(-12, -8, 24, 9);
      ctx.beginPath();
      ctx.moveTo(-11, 1);
      ctx.quadraticCurveTo(0, -2, 11, 1);
      ctx.stroke();
    } else {
      const eGrad = ctx.createLinearGradient(0, -er, 0, er);
      eGrad.addColorStop(0, skin.eyeTop);
      eGrad.addColorStop(1, skin.eyeBottom);
      ctx.fillStyle = eGrad;
      ctx.beginPath();
      ctx.arc(0, 0, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = skin.eyeliner || skin.outline;
      ctx.lineWidth = skin.eyeliner ? 2.8 : 2.2;
      ctx.stroke();

      const lx = clamp((lookX || 0) + (skin.slyEyes && eyeMode === 'normal' ? 2.2 : 0), -4.5, 4.5);
      const ly = clamp(lookY || 0, -4, 4);
      ctx.fillStyle = skin.pupil;
      if (eyeMode === 'shock') {
        ctx.beginPath();
        ctx.arc(lx, ly, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (eyeMode === 'big') {
        ctx.beginPath();
        ctx.arc(lx, ly, er * 0.66, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(lx, ly, er * 0.4, er * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#FFFFFF';
      if (eyeMode === 'sparkle') {
        ctx.beginPath();
        ctx.arc(lx - 4, ly - 4, 3.8, 0, Math.PI * 2);
        ctx.arc(lx + 4, ly + 3, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (eyeMode === 'big') {
        ctx.beginPath();
        ctx.arc(lx - 4.5, ly - 4.5, 4.6, 0, Math.PI * 2);
        ctx.arc(lx + 4.5, ly + 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (eyeMode !== 'shock') {
        ctx.beginPath();
        ctx.arc(lx - 3.2, ly - 3.2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      if (eyeMode === 'normal') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, er + 1.5, 0, Math.PI * 2);
        ctx.clip();
        const lidY = skin.id === 'black' ? -er * 0.16 : -er * 0.28;
        ctx.fillStyle = skin.pattern === 'ragdoll' && skin.mask ? skin.mask : skin.fur;
        ctx.fillRect(-er - 3, -er - 3, (er + 3) * 2, er + 3 + lidY);
        ctx.strokeStyle = skin.eyeliner || skin.outline;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-er - 1, lidY);
        ctx.lineTo(er + 1, lidY + (skin.slyEyes ? dir * -2.2 : 0));
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 6. 小鼻子
  const squish = clamp(noseSquish || 0, 0, 1);
  if (squish > 0.25) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${(squish - 0.25) * 0.34})`;
    ctx.beginPath();
    ctx.ellipse(0, 14, 18 * squish, 11 * squish, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(0, 9);
  ctx.scale(1 + squish * 0.48, 1 - squish * 0.38);
  ctx.fillStyle = skin.nose;
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (squish > 0.2) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.ellipse(-1.4, -1.1, 2.4, 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 7. 嘴巴
  ctx.save();
  ctx.translate(0, 16);
  ctx.strokeStyle = skin.mouth;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  if (mouthMode === 'yawn') {
    ctx.fillStyle = '#D96D7B';
    ctx.beginPath();
    ctx.ellipse(0, 5, 8.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mouthMode === 'o') {
    ctx.fillStyle = '#E07A88';
    ctx.beginPath();
    ctx.ellipse(0, 3, 5.5, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (mouthMode === 'munch') {
    ctx.fillStyle = '#E07A88';
    ctx.beginPath();
    ctx.ellipse(0, 3, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (skin.coolMouth && mouthMode === 'cool') {
    ctx.beginPath();
    ctx.moveTo(-7, 2);
    ctx.quadraticCurveTo(0, 0.5, 7, 2.5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-8.5, 1);
    ctx.quadraticCurveTo(-4.2, 6.5, 0, 1.8);
    ctx.quadraticCurveTo(4.2, 6.5, 8.5, 1);
    ctx.stroke();
  }
  ctx.restore();

  // 8. 6 根猫须
  ctx.strokeStyle = skin.whisker;
  ctx.lineWidth = skin.id === 'black' ? 1.5 : 1.7;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * 38, 3);
    ctx.lineTo(dir * 60, -2);
    ctx.moveTo(dir * 40, 10);
    ctx.lineTo(dir * 62, 10);
    ctx.moveTo(dir * 38, 17);
    ctx.lineTo(dir * 58, 21);
    ctx.stroke();
  }

  // 9. 冷汗滴
  if (sweatDrop) {
    ctx.save();
    ctx.translate(44, -26);
    ctx.fillStyle = '#7ED0FF';
    ctx.strokeStyle = '#2A628F';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(7, 2, 0, 9);
    ctx.quadraticCurveTo(-7, 2, 0, -10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 10. 全套配饰层
  renderWardrobeAccessoriesOnHead(
    ctx,
    accessories,
    headR,
    eyeSpan,
    eyeY,
    er,
    Boolean(pushGlassesUp || coverFace),
  );

  // 11. 方案 3 戳穿害羞捂脸：双毛绒猫臂从下方斜向上合拢挡住半张脸（深色猫叠加柔和银灰轮廓立体分明）
  if (coverFace) {
    const coverStroke = skin.isDarkBase ? 'rgba(218, 222, 232, 0.48)' : skin.outline;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * 22, 18);
      ctx.rotate(dir * -0.34);
      ctx.fillStyle = skin.fur;
      ctx.strokeStyle = coverStroke;
      ctx.lineWidth = skin.isDarkBase ? 2.6 : 3;
      drawRoundRect(ctx, -18, -32, 36, 56, 18);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = coverStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, -31);
      ctx.lineTo(-5, -22);
      ctx.moveTo(5, -31);
      ctx.lineTo(5, -22);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore(); // end head

  // 12. 前景双臂 + 双爪
  if (leftPaw && !coverFace) {
    if (leftPaw.connectArm) {
      drawArmToPaw(ctx, skin, -34, 42, leftPaw.x, leftPaw.y, true);
    }
    drawPaw(ctx, skin, leftPaw.x, leftPaw.y, leftPaw.showPad, leftPaw.rot, leftPaw.scale || 1, true);
  }
  if (rightPaw && !coverFace) {
    if (rightPaw.connectArm) {
      drawArmToPaw(ctx, skin, 34, 42, rightPaw.x, rightPaw.y, false);
    }
    drawPaw(ctx, skin, rightPaw.x, rightPaw.y, rightPaw.showPad, rightPaw.rot, rightPaw.scale || 1, false);
  }

  ctx.restore();
}

function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  isNight: boolean,
  vp: EmotionRenderViewport,
  backdropMode: EmotionBackdropMode,
): void {
  if (!text) return;
  ctx.save();

  // 计算当前可视窗口在逻辑坐标系下的真实边界
  const visLeft = backdropMode === 'transparent' ? -vp.ox / vp.scale : 0;
  const visRight = backdropMode === 'transparent' ? (vp.physW - vp.ox) / vp.scale : EMOTION_LOGICAL_W;
  const visTop = backdropMode === 'transparent' ? -vp.oy / vp.scale : 0;
  const visBottom = backdropMode === 'transparent' ? (vp.physH - vp.oy) / vp.scale : EMOTION_LOGICAL_H;
  const visW = Math.max(220, visRight - visLeft);

  // 透明桌面模式按目标 CSS 像素反算自适应字号（保证 100% ≥ 13px、60% ≥ 11px 清晰可读）
  let fontPx = 16;
  if (backdropMode === 'transparent') {
    const dpr = vp.dpr && vp.dpr > 0 ? vp.dpr : 2;
    const cssW = vp.cssW && vp.cssW > 0 ? vp.cssW : vp.physW / dpr;
    const targetCssPx = clamp(cssW * 0.044, 11.4, 14.5);
    fontPx = clamp((targetCssPx * dpr) / vp.scale, 16, 28);
  }

  ctx.font = `700 ${fontPx.toFixed(1)}px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif`;
  const padX = Math.round(fontPx * 0.95);
  const maxBubbleW = Math.min(440, visW - 18);
  const maxTextW = Math.max(80, maxBubbleW - padX * 2);

  // 超过单行最大宽度时自动按字符折为最多 2 行
  const lines: string[] = [];
  if (ctx.measureText(text).width <= maxTextW) {
    lines.push(text);
  } else {
    let cur = '';
    for (const ch of Array.from(text)) {
      if (ctx.measureText(cur + ch).width > maxTextW && cur.length > 0) {
        lines.push(cur);
        cur = ch;
        if (lines.length === 1) continue;
      } else {
        cur += ch;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length > 2) {
      lines[1] = lines.slice(1).join('');
      lines.length = 2;
    }
  }

  const lineH = fontPx * 1.32;
  const maxLineW = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
  const bw = Math.min(maxBubbleW, maxLineW + padX * 2);
  const bh = Math.max(fontPx * 2.15, lines.length * lineH + fontPx * 0.85);
  const bx = clamp(x - bw / 2, visLeft + 8, visRight - bw - 8);
  const by = clamp(y - bh / 2, visTop + 8, visBottom - bh - 14);

  drawRoundRect(ctx, bx + 2, by + 4, bw, bh, 16);
  ctx.fillStyle = isNight ? 'rgba(0, 0, 0, 0.34)' : 'rgba(72, 48, 28, 0.14)';
  ctx.fill();

  drawRoundRect(ctx, bx, by, bw, bh, 16);
  ctx.fillStyle = isNight ? '#FFF8E8' : '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#3B2D24';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  const tipX = clamp(x, bx + 22, bx + bw - 22);
  ctx.beginPath();
  ctx.moveTo(tipX - 8, by + bh - 1);
  ctx.lineTo(tipX, by + bh + 9);
  ctx.lineTo(tipX + 8, by + bh - 1);
  ctx.fillStyle = isNight ? '#FFF8E8' : '#FFFFFF';
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(tipX - 7, by + bh - 3, 14, 4);

  ctx.fillStyle = '#27201B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const startY = by + bh / 2 - ((lines.length - 1) * lineH) / 2 + 0.5;
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, bx + bw / 2, startY + idx * lineH);
  });
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: EmotionParticle[]): void {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = clamp(p.alpha, 0, 1);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot || 0);

    if (p.kind === 'ripple') {
      ctx.strokeStyle = `rgba(244, 152, 168, ${clamp(p.alpha, 0, 1)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'heart') {
      const s = p.size || 10;
      ctx.fillStyle = p.color || '#F26B8A';
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(-s, -s * 0.35, -s * 0.55, -s * 1.15, 0, -s * 0.4);
      ctx.bezierCurveTo(s * 0.55, -s * 1.15, s, -s * 0.35, 0, s * 0.35);
      ctx.fill();
    } else if (p.kind === 'keybubble') {
      drawRoundRect(ctx, -23, -15, 46, 30, 8);
      ctx.fillStyle = '#FFFDF9';
      ctx.fill();
      ctx.strokeStyle = '#6B5849';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#27201B';
      ctx.font = '700 13px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text || '⌘', 0, 0);
    } else if (p.kind === 'crumb') {
      ctx.fillStyle = p.color || '#DE8A30';
      ctx.beginPath();
      ctx.arc(0, 0, p.size || 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'fish') {
      drawDriedFish(ctx, 0, 0, 0.72, 0);
    } else if (p.kind === 'star') {
      ctx.fillStyle = p.color || '#F5B83D';
      const r = p.size || 7;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'zzz') {
      ctx.fillStyle = '#FCE6A4';
      ctx.font = `700 ${p.size || 16}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('Z', 0, 0);
    }
    ctx.restore();
  }
}

function renderScene1(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  accessories: AccessoryLoadout | null | undefined,
  state: EmotionDramaSnapshot,
  t: number,
  breath: number,
  backdropMode: EmotionBackdropMode,
): void {
  const cx = EMOTION_LOGICAL_W * 0.5;
  const deskCy = EMOTION_LOGICAL_H * 0.72;
  const z = clamp(state.s1Zoom, 0, 1);

  const stepBob = state.phase === 'approach' ? Math.abs(Math.sin(t * 11)) * 12 : 0;
  const catX = cx;
  // 起步阶段（z < 0.35）平滑抬稳不提前下沉，避免圆身屁股从键盘下沿钻出
  const dropProgress = clamp((z - 0.25) / 0.75, 0, 1);
  const catY = lerp(deskCy - 86, EMOTION_LOGICAL_H * 0.72, dropProgress) - stepBob;
  const catScale = lerp(1.16, 2.55, easeOutBack(z));

  let eyeMode: CatPoseCommon['eyeMode'] = 'normal';
  let headTilt = 0;
  let blush = 0;
  let noseSquish = 0;
  let mouthMode: CatPoseCommon['mouthMode'] = skin.coolMouth ? 'cool' : 'w';
  let leftPaw: PawPose | null = { x: -38, y: 74, showPad: false, rot: 0 };
  let rightPaw: PawPose | null = { x: 38, y: 74, showPad: false, rot: 0 };

  if (state.phase === 'alert' || state.phase === 'approach') {
    headTilt = state.phase === 'alert' ? 0.18 : Math.sin(t * 10) * 0.08;
    eyeMode = 'sparkle';
    mouthMode = 'w';
    leftPaw = { x: -36, y: 66, showPad: false, rot: 0 };
    rightPaw = { x: 36, y: 66, showPad: false, rot: 0 };
  } else if (state.phase === 'closeup') {
    eyeMode = 'big';
    blush = 0.28;
    noseSquish = z;
    mouthMode = 'w';
    headTilt = Math.sin(t * 2.2) * 0.05;
    const pat = Math.sin(t * 6.5);
    const patScale = pat > 0.35 ? 1.14 : 0.98;
    // R3 微优对齐：肉垫中心稳定对应 EMOTION_PAW_RIPPLE_X/Y (526, 434) 下方略低处，波纹绝不轻压右侧胡须
    rightPaw = {
      x: 58,
      y: 36 - Math.max(0, pat) * 8,
      showPad: true,
      rot: -0.22,
      scale: patScale,
      connectArm: true,
    };
    leftPaw = null;
  } else if (state.phase === 'purr') {
    eyeMode = 'happy';
    blush = 0.88;
    mouthMode = 'w';
    headTilt = Math.sin(t * 9) * 0.09;
    leftPaw = { x: -36, y: 74, showPad: false, rot: 0 };
    rightPaw = { x: 36, y: 74, showPad: false, rot: 0 };
  } else if (state.phase === 'sulk') {
    eyeMode = 'sleepy';
    blush = 0;
    mouthMode = 'cool';
    headTilt = -0.14;
    leftPaw = { x: -36, y: 74, showPad: false, rot: 0 };
    rightPaw = { x: 36, y: 74, showPad: false, rot: 0 };
  }

  const common: CatPoseCommon = {
    x: catX,
    y: catY,
    scale: catScale,
    headTilt,
    breath,
    tailPhase: t * 2.4,
    tailSpeed: state.phase === 'purr' ? 2.4 : 1,
    earFlat: state.phase === 'purr' ? 0.16 : state.phase === 'sulk' ? 0.45 : 0,
    earTwitch: state.earTwitchTimer,
    eyeMode,
    lookX: state.phase === 'closeup' ? 0 : Math.sin(t) * 1.4,
    lookY: state.phase === 'closeup' ? -1 : 1,
    blush,
    mouthMode,
    noseSquish,
    leftPaw,
    rightPaw,
    accessories,
    closeupShoulder: z > 0.35,
    pushGlassesUp: z > 0.45,
  };

  const kbY = lerp(deskCy + 14, EMOTION_LOGICAL_H + 110, z);
  const kbScale = lerp(1.04, 1.32, z);

  // 普通坐姿阶段裁剪在键盘底边以上，彻底杜绝 S1-1 alert 键盘下沿漏屁股
  if (z <= 0.35) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(-200, -200, EMOTION_LOGICAL_W + 400, kbY + 28 * kbScale + 200);
    ctx.clip();
    drawCatBodyBehindDesk(ctx, skin, common);
    ctx.restore();
  } else {
    drawCatBodyBehindDesk(ctx, skin, common);
  }

  if (z < 0.88) {
    drawKeyboard(ctx, cx, kbY, kbScale, 0, state.pressedKey, false);
  }

  drawCatHeadAndPaws(ctx, skin, common);

  // 跨屏斜白条玻璃反光仅在 studio 房间模式下绘制，transparent 桌面模式严禁在壁纸上切出硬边白条
  if (backdropMode === 'studio' && z > 0.35) {
    ctx.save();
    ctx.globalAlpha = (z - 0.35) * 0.24;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(EMOTION_LOGICAL_W * 0.12, 0);
    ctx.lineTo(EMOTION_LOGICAL_W * 0.23, 0);
    ctx.lineTo(EMOTION_LOGICAL_W * 0.06, EMOTION_LOGICAL_H);
    ctx.lineTo(0, EMOTION_LOGICAL_H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function renderScene2Offwork(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  accessories: AccessoryLoadout | null | undefined,
  state: EmotionDramaSnapshot,
  t: number,
  breath: number,
): void {
  const cx = EMOTION_LOGICAL_W * 0.5;
  const deskCy = EMOTION_LOGICAL_H * 0.72;
  const bounce = Math.abs(Math.sin(t * 8.2)) * 8;
  const catY = deskCy - 84 - bounce;
  const catScale = 1.18;

  const bannerY = deskCy - 234 - bounce * 0.5;
  const slapRatio = clamp(state.s2SlapTimer / 0.44, 0, 1);
  const sticks = drawOffworkBanner(ctx, cx, bannerY, state.s2BannerProgress, t, slapRatio);

  const slap = state.s2SlapTimer > 0 ? Math.sin(state.s2SlapTimer * 28) * 26 : 0;
  const leftPaw: PawPose = {
    x: (sticks.leftStickX - cx) / catScale,
    y: (sticks.stickY - catY) / catScale,
    showPad: true,
    rot: -0.3,
    connectArm: true,
  };
  const rightPaw: PawPose =
    state.s2SlapTimer > 0
      ? { x: 64 + slap, y: 18 - Math.abs(slap) * 0.6, showPad: true, rot: 0.45, connectArm: true }
      : {
          x: (sticks.rightStickX - cx) / catScale,
          y: (sticks.stickY - catY) / catScale,
          showPad: true,
          rot: 0.3,
          connectArm: true,
        };

  const common: CatPoseCommon = {
    x: cx,
    y: catY,
    scale: catScale,
    headTilt: Math.sin(t * 6) * 0.06,
    breath,
    tailPhase: t * 4.5,
    tailSpeed: 2.2,
    earFlat: 0,
    earTwitch: state.earTwitchTimer,
    eyeMode: 'sparkle',
    lookX: 0,
    lookY: -1,
    blush: 0,
    mouthMode: 'w',
    leftPaw,
    rightPaw,
    accessories,
  };

  drawCatBodyBehindDesk(ctx, skin, common);
  drawKeyboard(ctx, cx + 16, deskCy + 20, 1.04, -0.11, state.pressedKey, false);
  drawCatHeadAndPaws(ctx, skin, common);
}

function renderScene2Night(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  accessories: AccessoryLoadout | null | undefined,
  state: EmotionDramaSnapshot,
  t: number,
  backdropMode: EmotionBackdropMode,
): void {
  const cx = EMOTION_LOGICAL_W * 0.5;
  const deskCy = EMOTION_LOGICAL_H * 0.72;

  // 透明桌面模式下，为深夜暖灯补一层局部柔暖径向光晕
  if (backdropMode === 'transparent' && state.lampOn) {
    const glow = ctx.createRadialGradient(132, deskCy - 60, 14, 240, deskCy - 30, 340);
    glow.addColorStop(0, 'rgba(255, 214, 126, 0.34)');
    glow.addColorStop(0.55, 'rgba(255, 186, 94, 0.14)');
    glow.addColorStop(1, 'rgba(255, 175, 80, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(220, deskCy - 30, 340, 0, Math.PI * 2);
    ctx.fill();
  }

  drawWarmLamp(ctx, 122, deskCy - 70, state.lampOn, t);

  const yawning = state.s2YawnTimer > 0;
  const nod = Math.sin(t * 1.9) * 0.09;
  const pressingLamp = state.s2NightIntro > 0.55 && state.s2NightIntro < 0.95;

  const common: CatPoseCommon = {
    x: cx + 22,
    y: deskCy - 84,
    scale: 1.18,
    headTilt: yawning ? -0.05 : nod,
    breath: Math.sin(t * 1.6),
    tailPhase: t * 1.3,
    tailSpeed: 0.8,
    earFlat: yawning ? 0.14 : 0.06,
    earTwitch: state.earTwitchTimer,
    eyeMode: yawning ? 'happy' : 'sleepy',
    lookX: -1,
    lookY: 1,
    blush: 0,
    mouthMode: yawning ? 'yawn' : skin.coolMouth ? 'cool' : 'w',
    leftPaw: pressingLamp
      ? { x: -94, y: 24, showPad: true, rot: -0.58, connectArm: true }
      : { x: -38, y: 74, showPad: false, rot: 0 },
    rightPaw: { x: 38, y: 66 + Math.sin(t * 3.2) * 4, showPad: true, rot: 0.2 },
    accessories,
    rimLight: state.lampOn && skin.isDarkBase,
  };

  drawCatBodyBehindDesk(ctx, skin, common);
  drawKeyboard(ctx, cx + 24, deskCy + 18, 1.02, 0, state.pressedKey, true);
  drawBlanket(ctx, cx - 102, deskCy + 18, state.blanketProgress);
  drawCatHeadAndPaws(ctx, skin, common);
}

function renderScene3(
  ctx: CanvasRenderingContext2D,
  skin: EmotionSkinPalette,
  accessories: AccessoryLoadout | null | undefined,
  state: EmotionDramaSnapshot,
  t: number,
  breath: number,
): void {
  const cx = EMOTION_LOGICAL_W * 0.5;
  const deskCy = EMOTION_LOGICAL_H * 0.72;
  const phase = state.phase;

  let eyeMode: CatPoseCommon['eyeMode'] = 'normal';
  let lookX = 0;
  const lookY = 0;
  let headTilt = 0;
  let earFlat = 0;
  let blush = 0;
  let mouthMode: CatPoseCommon['mouthMode'] = skin.coolMouth ? 'cool' : 'w';
  let tailSpeed = 1;
  let coverFace = false;
  let sweatDrop = false;
  let leftPaw: PawPose = { x: -38, y: 74, showPad: false, rot: 0 };
  let rightPaw: PawPose = { x: 38, y: 74, showPad: false, rot: 0 };
  let catY = deskCy - 86;

  if (phase === 'away') {
    lookX = Math.sin(t * 5.2) * 4.2;
    headTilt = Math.sin(t * 5.2) * 0.1;
    leftPaw = { x: -38, y: 72, showPad: false, rot: 0 };
    rightPaw = { x: 38, y: 72, showPad: false, rot: 0 };
  } else if (phase === 'sneak') {
    eyeMode = 'sparkle';
    lookX = Math.sin(t * 3.4) * 3.5;
    headTilt = Math.sin(t * 9) * 0.07;
    mouthMode = Math.sin(t * 16) > 0 ? 'munch' : 'w';
    tailSpeed = 5.6;
    leftPaw = { x: -24, y: 42 + Math.sin(t * 14) * 4, showPad: true, rot: 0.3, connectArm: true };
    rightPaw = { x: 26, y: 38 + Math.cos(t * 14) * 5, showPad: true, rot: -0.3, connectArm: true };
  } else if (phase === 'caught') {
    eyeMode = 'shock';
    earFlat = 1.0;
    mouthMode = 'o';
    sweatDrop = true;
    catY = deskCy - 104;
    leftPaw = { x: -48, y: 26, showPad: true, rot: -0.5, connectArm: true };
    rightPaw = { x: 48, y: 26, showPad: true, rot: 0.5, connectArm: true };
  } else if (phase === 'sweep') {
    eyeMode = 'shock';
    earFlat = 0.65;
    mouthMode = 'o';
    sweatDrop = true;
    const sw = Math.sin(t * 42) * 28;
    leftPaw = { x: -36 + sw, y: 66, showPad: true, rot: -0.4, connectArm: true };
    rightPaw = { x: 36 + sw, y: 66, showPad: true, rot: 0.4, connectArm: true };
  } else if (phase === 'pretend') {
    eyeMode = 'normal';
    lookX = Math.sin(t * 2.8) > 0 ? 3.8 : -3.8;
    sweatDrop = true;
    const frantic = Math.sin(t * 28);
    leftPaw = { x: -38, y: 68 + (frantic > 0 ? 9 : -4), showPad: false, rot: 0 };
    rightPaw = { x: 38, y: 68 + (frantic < 0 ? 9 : -4), showPad: false, rot: 0 };
  } else if (phase === 'exposed') {
    eyeMode = 'happy';
    blush = 0.92;
    earFlat = 0.42;
    headTilt = Math.sin(t * 13) * 0.16;
    coverFace = true;
  } else if (phase === 'escaped') {
    eyeMode = 'happy';
    mouthMode = 'w';
    leftPaw = { x: -38, y: 74, showPad: false, rot: 0 };
    rightPaw = { x: 38, y: 74, showPad: false, rot: 0 };
  }

  const common: CatPoseCommon = {
    x: cx + (phase === 'exposed' ? Math.sin(t * 13) * 8 : 0),
    y: catY,
    scale: 1.18,
    headTilt,
    breath,
    tailPhase: t * 3.2,
    tailSpeed,
    earFlat,
    earTwitch: state.earTwitchTimer,
    eyeMode,
    lookX,
    lookY,
    blush,
    mouthMode,
    leftPaw,
    rightPaw,
    accessories,
    coverFace,
    sweatDrop,
  };

  drawCatBodyBehindDesk(ctx, skin, common);
  drawKeyboard(ctx, cx, deskCy + 18, 1.04, 0, state.pressedKey, false);
  drawCatHeadAndPaws(ctx, skin, common);

  if (phase === 'sneak') {
    drawDriedFish(ctx, cx + 18, catY + 12 + Math.sin(t * 16) * 2.5, 0.95, 0.25);
  }

  if (state.fishBagScale > 0.02) {
    const bagX = lerp(cx + 215, cx + 178, state.fishBagScale);
    const bagY = lerp(deskCy + 18, deskCy + 6, state.fishBagScale);
    drawFishBag(
      ctx,
      bagX,
      bagY,
      state.fishBagScale,
      phase === 'sneak' ? Math.sin(t * 6.5) * 0.07 : 0.26,
    );
  }
}

/**
 * 计算逻辑舞台 (760×620) 到目标物理画布 (physW×physH) 的严格等比视口（aspectDistortionPct = 0.00%）
 * - studio 模式：呈现完整 760×620 暖纸窗景房间
 * - transparent 桌面模式：采用紧致贴底桌面取景，放大焦段并锚定窗口底边，与正常桌宠本尊体量对齐、绝不缩水悬空
 */
export function computeEmotionViewport(
  physW: number,
  physH: number,
  opts?: {
    portraitBoost?: number;
    verticalBias?: number;
    backdropMode?: EmotionBackdropMode;
    dramaId?: EmotionDramaId | null;
    cssW?: number;
    dpr?: number;
  },
): EmotionRenderViewport {
  const mode = opts?.backdropMode ?? 'studio';
  if (mode === 'transparent') {
    const dramaId = opts?.dramaId ?? null;
    if (dramaId === 'screen_boop') {
      // 大头杀紧致居中 + 肩胸底部严密贴齐窗口底边（y=620 -> physH）
      const scale = Math.min(physW / 500, physH / 590);
      const ox = physW * 0.5 - 380 * scale;
      const oy = physH - EMOTION_LOGICAL_H * scale;
      return { physW, physH, ox, oy, scale, cssW: opts?.cssW, dpr: opts?.dpr };
    }
    if (dramaId === 'night_lamp') {
      // 深夜暖灯囊括左侧台灯(x=88)至右侧键盘(x=548)，居中于 326 并贴底锚定键盘底边(y=496)
      const scale = Math.min(physW / 490, physH / 475);
      const ox = physW * 0.5 - 326 * scale;
      const oy = physH * 0.945 - 496 * scale;
      return { physW, physH, ox, oy, scale, cssW: opts?.cssW, dpr: opts?.dpr };
    }
    if (dramaId === 'fish_sneak') {
      // 偷吃抓包囊括键盘与右前方特级小鱼干袋(x=240..595)，居中于 404 并贴底锚定键盘底边(y=496)
      const scale = Math.min(physW / 455, physH / 465);
      const ox = physW * 0.5 - 404 * scale;
      const oy = physH * 0.945 - 496 * scale;
      return { physW, physH, ox, oy, scale, cssW: opts?.cssW, dpr: opts?.dpr };
    }
    // offwork_banner 或通用桌面紧致取景：猫+横幅+键盘居中于 380，贴底锚定键盘底边(y=502)
    const scale = Math.min(physW / 455, physH / 475);
    const ox = physW * 0.5 - 380 * scale;
    const oy = physH * 0.945 - 502 * scale;
    return { physW, physH, ox, oy, scale, cssW: opts?.cssW, dpr: opts?.dpr };
  }

  const baseScale = Math.min(physW / EMOTION_LOGICAL_W, physH / EMOTION_LOGICAL_H);
  const isPortrait = physW < physH;
  const boost = isPortrait ? (opts?.portraitBoost ?? 1.0) : 1.0;
  const scale = baseScale * boost;
  const ox = (physW - EMOTION_LOGICAL_W * scale) * 0.5;
  const oy = (physH - EMOTION_LOGICAL_H * scale) * (isPortrait ? (opts?.verticalBias ?? 0.5) : 0.5);
  return { physW, physH, ox, oy, scale, cssW: opts?.cssW, dpr: opts?.dpr };
}

/**
 * 渲染陪伴小剧场完整一帧到任意 Canvas（支持透明桌面画布与独立预览舞台）
 */
export function renderEmotionDramaFrame(
  ctx: CanvasRenderingContext2D,
  vp: EmotionRenderViewport,
  skinConfig: CatSkinConfig,
  accessories: AccessoryLoadout | null | undefined,
  state: EmotionDramaSnapshot,
  backdropMode: EmotionBackdropMode = 'transparent',
): void {
  if (!state.active || !state.dramaId) return;
  const skin = buildEmotionSkinPalette(skinConfig);
  const t = state.elapsedSec;
  const breath = Math.sin(t * 2.6);
  const isNight = state.dramaId === 'night_lamp';

  if (backdropMode === 'studio') {
    drawStudioBackdrop(ctx, vp, isNight, state.lampOn, t);
  }

  ctx.save();
  ctx.translate(vp.ox, vp.oy);
  ctx.scale(vp.scale, vp.scale);

  if (state.dramaId === 'screen_boop') {
    renderScene1(ctx, skin, accessories, state, t, breath, backdropMode);
  } else if (state.dramaId === 'offwork_banner') {
    renderScene2Offwork(ctx, skin, accessories, state, t, breath);
  } else if (state.dramaId === 'night_lamp') {
    renderScene2Night(ctx, skin, accessories, state, t, backdropMode);
  } else if (state.dramaId === 'fish_sneak') {
    renderScene3(ctx, skin, accessories, state, t, breath);
  }

  drawParticles(ctx, state.particles);

  if (state.bubbleText) {
    drawSpeechBubble(
      ctx,
      state.bubbleX || EMOTION_LOGICAL_W * 0.5,
      state.bubbleY || 82,
      state.bubbleText,
      isNight,
      vp,
      backdropMode,
    );
  }

  ctx.restore();
}
