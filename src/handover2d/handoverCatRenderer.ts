import { resolveCustomSkin, type CatSkinConfig, type ResolvedSkin } from '../catSkins';
import type { EquippedAccessories, HandoverActorPose } from './handoverDuelState';

export interface HighFidelityCatDrawParams {
  skin: CatSkinConfig;
  accessories: EquippedAccessories;
  pose: HandoverActorPose;
  /** World X center of the actor on the logical canvas. */
  ax: number;
  /** World Y ground line where all four paws plant firmly (just behind keyboard top edge). */
  groundY: number;
  /** Uniform scale multiplier for responsive layouts (typically ~0.96). */
  scale: number;
  /** Elapsed engine time in seconds for subtle specular shimmer. */
  elapsed: number;
}

interface Palette {
  isDark: boolean;
  isRagdoll: boolean;
  isBlack: boolean;
  isSiamese: boolean;
  isCalico: boolean;
  isTuxedo: boolean;
  isTabby: boolean;
  fur: string;
  furFar: string;
  furSecondary: string;
  outline: string;
  eyeTop: string;
  eyeBottom: string;
  pupil: string;
  mask: string | null;
  flank: string | null;
  bellyBib: string | null;
  calicoPatch: string | null;
  stripe: string | null;
  earOuter: string;
  earOuterFar: string;
  earTip: string;
  earInner: string;
  tail: string;
  tailTip: string;
  tailStripes: boolean;
  tailFluffy: boolean;
  paw: string;
  pawFar: string;
  arm: string;
  armFar: string;
  nose: string;
  whisker: string;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Darken (negative amount) or lighten (positive amount) a hex color cleanly for far-limb depth. */
export function shadeHexColor(hex: string, amount: number): string {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return hex;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const mix = (c: number) => {
    if (amount >= 0) return Math.round(clamp(c + (255 - c) * amount, 0, 255));
    return Math.round(clamp(c * (1 + amount), 0, 255));
  };
  const nr = mix(r).toString(16).padStart(2, '0');
  const ng = mix(g).toString(16).padStart(2, '0');
  const nb = mix(b).toString(16).padStart(2, '0');
  return `#${nr}${ng}${nb}`;
}

function buildPalette(skin: CatSkinConfig, resolved: ResolvedSkin): Palette {
  const isRagdoll = skin.id === 'ragdoll';
  const isBlack = skin.id === 'black';
  const isSiamese = skin.id === 'siamese' || resolved.pattern === 'siamese';
  const isCalico = skin.id === 'calico' || resolved.pattern === 'calico';
  const isTuxedo = skin.id === 'tuxedo' || resolved.pattern === 'tuxedo';
  const isTabby = skin.id === 'orange-tabby' || resolved.pattern === 'tabby';
  const isDark = isBlack ? true : isRagdoll ? false : Boolean(resolved.isDarkBase);

  const fur = isRagdoll ? '#f9f5ed' : isBlack ? '#19181c' : resolved.furColor || '#19181c';
  const furSecondary = isRagdoll ? '#eee6da' : resolved.furSecondaryColor || shadeHexColor(fur, -0.07);
  // For pure black cat, lift far limbs slightly to charcoal so all 4 legs remain crisply separated!
  const farShift = isDark ? 0.085 : -0.13;
  const furFar = shadeHexColor(fur, farShift);

  const arm = isRagdoll ? '#f9f5ed' : isBlack ? '#19181c' : resolved.armColor || fur;
  const armFar = shadeHexColor(arm, isDark ? 0.085 : -0.14);
  const paw = isRagdoll ? '#fffdf8' : isBlack ? '#19181c' : resolved.pawColor || arm;
  const pawFar = shadeHexColor(paw, isDark ? 0.07 : -0.11);

  const earOuter = isRagdoll ? '#8e7d71' : isBlack ? '#19181c' : resolved.earOuterColor || fur;
  const earOuterFar = shadeHexColor(earOuter, isDark ? 0.08 : -0.15);
  const earTip = isRagdoll ? '#77665b' : resolved.earTipColor || earOuter;
  const earInner = isRagdoll ? '#f3c1c8' : isBlack ? '#3d343a' : resolved.earInnerColor || '#f2b8b5';

  const outline = isDark ? '#0e0d12' : resolved.outlineColor || '#3c312b';

  return {
    isDark,
    isRagdoll,
    isBlack,
    isSiamese,
    isCalico,
    isTuxedo,
    isTabby,
    fur,
    furFar,
    furSecondary,
    outline,
    eyeTop: isBlack ? '#d4f044' : isRagdoll ? '#2f65b5' : resolved.eyeColorTop || '#d4f044',
    eyeBottom: isBlack ? '#e5fa70' : isRagdoll ? '#96d8ff' : resolved.eyeColorBottom || resolved.eyeColorTop || '#e5fa70',
    pupil: resolved.pupilColor || '#121318',
    mask: isRagdoll ? '#9a887a' : resolved.maskColor || null,
    flank: isRagdoll ? '#e6ddd2' : resolved.flankColor || null,
    bellyBib: isRagdoll ? '#fffdf9' : resolved.bellyBibColor || null,
    calicoPatch: resolved.calicoPatchColor || null,
    stripe: resolved.stripeColor || null,
    earOuter,
    earOuterFar,
    earTip,
    earInner,
    tail: isRagdoll ? '#928174' : isBlack ? '#19181c' : resolved.tailColor || fur,
    tailTip: isRagdoll ? '#7a685c' : resolved.tailTipColor || (isBlack ? '#19181c' : resolved.tailColor || fur),
    tailStripes: Boolean(resolved.tailStripes),
    tailFluffy: Boolean(resolved.tailFluffy || isRagdoll),
    paw,
    pawFar,
    arm,
    armFar,
    nose: isBlack ? '#584e54' : resolved.noseColor || '#ee8e9a',
    whisker: isDark ? 'rgba(232, 236, 245, 0.72)' : 'rgba(60, 49, 43, 0.56)',
  };
}

function drawRoundedRectPath(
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

/**
 * Draw one anatomically sculpted feline leg (thigh/shoulder -> knee/elbow -> slender lower leg -> rounded paw)
 * with optional sock/point marking and clean far/near depth shading.
 * Zero oval sausage legs!
 */
function drawFelineLeg(
  ctx: CanvasRenderingContext2D,
  opts: {
    kind: 'hind' | 'front';
    topX: number;
    topY: number;
    footX: number;
    footY: number;
    isFar: boolean;
    blendIntoTorso: boolean;
    legColor: string;
    pawColor: string;
    outline: string;
    isDark: boolean;
    isTabby: boolean;
    stripeColor: string | null;
    liftAmt: number;
    arch: number;
  },
): void {
  const {
    kind,
    topX,
    topY,
    footX,
    footY,
    isFar,
    blendIntoTorso,
    legColor,
    pawColor,
    outline,
    isDark,
    isTabby,
    stripeColor,
    liftAmt,
    arch,
  } = opts;

  const isHind = kind === 'hind';
  const topHalfW = isHind ? 11.2 : 8.4;
  const midHalfW = isHind ? 6.4 : 5.4;
  const ankleHalfW = 4.5;
  const pawForward = 5.8;
  const pawBack = 4.2;

  // Natural feline joint articulation:
  // Hind leg curves subtly forward at thigh then slightly back at the hock before stepping forward to paw.
  // Front leg tapers gracefully down from shoulder with subtle elbow tuck.
  const midY = lerp(topY, footY, isHind ? 0.52 : 0.48);
  const hockY = lerp(topY, footY, 0.78);

  const frontTopX = topX + topHalfW;
  const backTopX = topX - topHalfW;

  const frontKneeX = isHind
    ? lerp(frontTopX, footX + ankleHalfW, 0.48) + 3.2 - arch * 1.4
    : lerp(frontTopX, footX + ankleHalfW, 0.48) + 0.6;
  const backHockX = isHind
    ? lerp(backTopX, footX - ankleHalfW, 0.68) - 4.2 - liftAmt * 0.16
    : lerp(backTopX, footX - ankleHalfW, 0.52) - 1.2;

  const frontAnkleX = footX + ankleHalfW - liftAmt * 0.1;
  const backAnkleX = footX - ankleHalfW - liftAmt * 0.12;
  const ankleY = footY - 6.5;

  const pawFrontX = footX + pawForward - liftAmt * 0.14;
  const pawBackX = footX - pawBack - liftAmt * 0.1;
  const pawBotY = footY;

  const buildLegPath = () => {
    ctx.beginPath();
    ctx.moveTo(backTopX, topY);
    // Top cap curves upward slightly inside torso so there's never a gap
    ctx.quadraticCurveTo(topX, topY - 4, frontTopX, topY);
    // Front edge: shoulder/thigh -> knee -> ankle -> rounded front toe
    ctx.bezierCurveTo(
      frontKneeX + (isHind ? 2.5 : 0.5),
      midY - 6,
      frontAnkleX + 1.4,
      hockY,
      frontAnkleX,
      ankleY,
    );
    ctx.quadraticCurveTo(pawFrontX + 2.2, pawBotY - 3.6, pawFrontX, pawBotY - 0.6);
    // Flat-soft paw sole
    ctx.quadraticCurveTo(footX + 0.5, pawBotY + 1.2, pawBackX, pawBotY - 0.8);
    // Back edge: heel -> hock -> back of thigh/shoulder
    ctx.quadraticCurveTo(backAnkleX - 1.4, ankleY + 1.5, backAnkleX, ankleY - 1.5);
    ctx.bezierCurveTo(
      backHockX - (isHind ? 2.4 : 0.6),
      hockY + 1,
      backHockX,
      midY,
      backTopX,
      topY,
    );
    ctx.closePath();
  };

  ctx.save();
  buildLegPath();
  ctx.fillStyle = legColor;
  ctx.fill();

  // Clip inside leg to draw clean paw socks / Siamese points / subtle tabby rings
  ctx.save();
  ctx.clip();
  if (pawColor.toLowerCase() !== legColor.toLowerCase()) {
    const sockTopY = lerp(topY, footY, isHind ? 0.68 : 0.66);
    ctx.fillStyle = pawColor;
    ctx.beginPath();
    ctx.moveTo(backTopX - 16, sockTopY);
    ctx.quadraticCurveTo(footX, sockTopY - 3.5, frontTopX + 16, sockTopY);
    ctx.lineTo(frontTopX + 16, footY + 6);
    ctx.lineTo(backTopX - 16, footY + 6);
    ctx.closePath();
    ctx.fill();
  }
  if (isTabby && stripeColor) {
    ctx.strokeStyle = isFar ? shadeHexColor(stripeColor, -0.12) : stripeColor;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    for (const frac of [0.34, 0.52]) {
      const sy = lerp(topY, footY, frac);
      const sx = lerp(topX, footX, frac);
      ctx.beginPath();
      ctx.moveTo(sx - midHalfW - 1, sy - 1);
      ctx.lineTo(sx + midHalfW + 1, sy + 1.2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Stroke outer silhouette — for near legs integrated into torso, skip the top seam line so fur flows naturally!
  ctx.strokeStyle = isDark && isFar ? 'rgba(220, 224, 236, 0.24)' : outline;
  ctx.lineWidth = isFar ? 1.8 : 2.0;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (blendIntoTorso) {
    // Draw only front contour + paw + back contour, leaving upper hip/shoulder open to fuse seamlessly with torso
    const startFrac = isHind ? 0.16 : 0.18;
    const fStartX = lerp(frontTopX, frontKneeX, startFrac);
    const fStartY = lerp(topY, midY, startFrac);
    const bStartX = lerp(backTopX, backHockX, startFrac);
    const bStartY = lerp(topY, midY, startFrac);
    ctx.beginPath();
    ctx.moveTo(fStartX, fStartY);
    ctx.bezierCurveTo(
      frontKneeX + (isHind ? 2.2 : 0.4),
      midY - 3,
      frontAnkleX + 1.4,
      hockY,
      frontAnkleX,
      ankleY,
    );
    ctx.quadraticCurveTo(pawFrontX + 2.2, pawBotY - 3.6, pawFrontX, pawBotY - 0.6);
    ctx.quadraticCurveTo(footX + 0.5, pawBotY + 1.2, pawBackX, pawBotY - 0.8);
    ctx.quadraticCurveTo(backAnkleX - 1.4, ankleY + 1.5, backAnkleX, ankleY - 1.5);
    ctx.bezierCurveTo(
      backHockX - (isHind ? 2.2 : 0.6),
      hockY + 1,
      backHockX,
      midY,
      bStartX,
      bStartY,
    );
    ctx.stroke();
  } else {
    buildLegPath();
    ctx.stroke();
  }

  // Subtle toe-crease tick at the front of the paw
  ctx.strokeStyle = isDark ? 'rgba(218, 222, 234, 0.36)' : 'rgba(54, 44, 38, 0.45)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(pawFrontX - 2.6, pawBotY - 0.6);
  ctx.lineTo(pawFrontX - 2.2, pawBotY - 3.2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draw guaranteed-non-self-intersecting smooth feline tail matching reference stages:
 * - Natural walk/watch: graceful raised '?' curve.
 * - High-arch standoff: tall vertical puffed tail with crisp top tremble.
 * - Defeated retreat: smooth gently relaxed upward-trailing curve (zero knots/loops!).
 */
function drawFelineTail(
  ctx: CanvasRenderingContext2D,
  pal: Palette,
  baseX: number,
  baseY: number,
  arch: number,
  tailLift: number,
  tailSway: number,
  profileFactor: number,
): void {
  ctx.save();
  const baseW = (pal.tailFluffy ? 11.4 : 8.8) * (1 + 0.24 * arch);
  const reachX = lerp(0.55, 1.0, profileFactor);

  // Monotonically rising control polygon (guaranteed zero self-intersection for every parameter combo!)
  const tenseK = clamp((tailLift - 0.52) / 0.48, 0, 1);
  const c1x = baseX - lerp(14, 10, tenseK) * reachX;
  const c1y = baseY - lerp(12, 26, tenseK);
  const c2x = baseX - lerp(22, 11, tenseK) * reachX + tailSway * (2.2 + tenseK * 2.4);
  const c2y = baseY - lerp(34, 58, tenseK);
  const tipX =
    baseX -
    lerp(13, 3, tenseK) * reachX +
    tailSway * (4.8 + (1 - tenseK) * 3.0);
  const tipY = baseY - lerp(46, 74, tenseK) - arch * 8;

  const traceTail = () => {
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY);
  };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer ink outline
  traceTail();
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = baseW + 3.8;
  ctx.stroke();

  // Main tail fur (gradient if tip differs)
  traceTail();
  if (pal.tailTip.toLowerCase() !== pal.tail.toLowerCase()) {
    const grad = ctx.createLinearGradient(baseX, baseY, tipX, tipY);
    grad.addColorStop(0, pal.tail);
    grad.addColorStop(0.58, pal.tail);
    grad.addColorStop(1, pal.tailTip);
    ctx.strokeStyle = grad;
  } else {
    ctx.strokeStyle = pal.tail;
  }
  ctx.lineWidth = baseW;
  ctx.stroke();

  // Tabby tail rings (cleanly spaced along curve)
  if (pal.tailStripes && pal.stripe) {
    ctx.strokeStyle = pal.stripe;
    ctx.lineWidth = 2.6;
    for (const u of [0.32, 0.56, 0.78]) {
      const inv = 1 - u;
      const px =
        inv * inv * inv * baseX +
        3 * inv * inv * u * c1x +
        3 * inv * u * u * c2x +
        u * u * u * tipX;
      const py =
        inv * inv * inv * baseY +
        3 * inv * inv * u * c1y +
        3 * inv * u * u * c2y +
        u * u * u * tipY;
      ctx.beginPath();
      ctx.moveTo(px - baseW * 0.38, py - 1.2);
      ctx.lineTo(px + baseW * 0.38, py + 1.2);
      ctx.stroke();
    }
  }

  // Subtle rim highlight on dark cats so the tail never disappears against dark desktop backdrops
  if (pal.isDark) {
    traceTail();
    ctx.strokeStyle = 'rgba(244, 240, 226, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw full wardrobe accessories anchored accurately to the side-profile / 3/4 cat head & neck.
 * Tracks head pitch, drop, and turn smoothly without floating or clipping.
 */
function drawSideOr34Accessories(
  ctx: CanvasRenderingContext2D,
  accessories: EquippedAccessories,
  headX: number,
  headY: number,
  headRx: number,
  headRy: number,
  headPitch: number,
  neckX: number,
  neckY: number,
  profileFactor: number,
  elapsed: number,
): void {
  const stroke = '#242537';

  // 1. Neck accessory (collar + golden bell / red scarf / bowtie) anchored to actual neck curve
  if (accessories.neck) {
    ctx.save();
    ctx.translate(neckX, neckY);
    ctx.rotate(headPitch * 0.45);
    const bandCol = accessories.neck.includes('scarf')
      ? '#E46835'
      : accessories.neck.includes('bowtie')
        ? '#DF4A3E'
        : '#EF5A4F';
    ctx.lineCap = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 8.4;
    ctx.beginPath();
    ctx.moveTo(-13, -7);
    ctx.quadraticCurveTo(1, 5.5, 15, 0.5);
    ctx.stroke();
    ctx.strokeStyle = bandCol;
    ctx.lineWidth = 4.8;
    ctx.stroke();

    if (accessories.neck.includes('scarf')) {
      // Soft trailing scarf tail resting against chest
      ctx.fillStyle = bandCol;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(7, 2);
      ctx.quadraticCurveTo(14, 12, 9, 20);
      ctx.lineTo(1, 18);
      ctx.quadraticCurveTo(5, 11, 2, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (accessories.neck.includes('bowtie')) {
      ctx.fillStyle = bandCol;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(12, 2.5, 6.0, 3.8, -0.15, 0, Math.PI * 2);
      ctx.ellipse(20, 2.5, 5.4, 3.6, 0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFCF45';
      ctx.beginPath();
      ctx.arc(16, 2.5, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Hanging golden bell
      ctx.fillStyle = '#FFCF45';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(12.5, 6.2, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(12.8, 7.2, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Face accessory (sunglasses / glasses) anchored to eye bridge
  if (accessories.face) {
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headPitch);
    const eyeX = lerp(headRx * 0.2, headRx * 0.34, profileFactor);
    const eyeY = -2.5;
    const isDarkLens =
      accessories.face.includes('sun') ||
      accessories.face.includes('shade') ||
      accessories.face.includes('cool');
    const lensFill = isDarkLens ? 'rgba(26, 29, 44, 0.72)' : 'rgba(255, 255, 255, 0.36)';

    // Temple arm hugging back toward ear
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(eyeX - 8, eyeY - 1.5);
    ctx.lineTo(eyeX - 24, eyeY - 5.2);
    ctx.stroke();

    // Near lens
    ctx.fillStyle = lensFill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.0;
    drawRoundedRectPath(ctx, eyeX - 9.5, eyeY - 6.8, 19, 13.2, 4.5);
    ctx.fill();
    ctx.stroke();

    // Far lens peeks naturally in 3/4 view
    if (profileFactor < 0.85) {
      const farAlpha = clamp((0.85 - profileFactor) / 0.45, 0, 1);
      ctx.save();
      ctx.globalAlpha = farAlpha;
      const farX = eyeX + lerp(16, 12, profileFactor);
      drawRoundedRectPath(ctx, farX - 6, eyeY - 6.4, 12.5, 12.6, 4.0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Crisp diagonal gloss reflection
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(eyeX - 5, eyeY - 3.2);
    ctx.lineTo(eyeX + 1.5, eyeY + 3.2);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Headset (optional over-ear headphones)
  if (accessories.headset) {
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headPitch);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.arc(-2, -2, headRy + 2, -Math.PI * 0.78, -Math.PI * 0.25);
    ctx.stroke();
    ctx.strokeStyle = '#E46835';
    ctx.lineWidth = 3.0;
    ctx.stroke();
    // Ear cup
    ctx.fillStyle = '#E46835';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(-6, -1, 7.2, 9.6, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FAF5EC';
    ctx.beginPath();
    ctx.ellipse(-5.5, -1, 3.6, 5.2, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. HeadTop accessory (crown / halo / bow / straw hat / beret / chef / witch) snugly on crown
  const headTop = accessories.headTop;
  if (headTop) {
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headPitch);
    ctx.translate(-2, -headRy + 3.5);
    if (headTop.includes('crown')) {
      const shimmer = 0.92 + 0.08 * Math.sin(elapsed * 4.5);
      ctx.fillStyle = '#FFCF45';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-12.5, 4);
      ctx.lineTo(-14.5, -10.5);
      ctx.lineTo(-5.5, -3.5);
      ctx.lineTo(0, -14.5 * shimmer);
      ctx.lineTo(5.5, -3.5);
      ctx.lineTo(14.5, -10.5);
      ctx.lineTo(12.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E46835';
      ctx.beginPath();
      ctx.arc(0, -1.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (headTop.includes('halo')) {
      ctx.strokeStyle = '#FFCF45';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(0, -10, 15, 4.2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (headTop.includes('bow') || headTop.includes('ribbon')) {
      ctx.fillStyle = '#F25C54';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(-8.5, -3.5, 8.5, 5.4, -0.22, 0, Math.PI * 2);
      ctx.ellipse(8.5, -3.5, 8.5, 5.4, 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFCF45';
      ctx.beginPath();
      ctx.arc(0, -3.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      // Straw hat / beret / witch hat / chef hat / bucket hat
      const capFill = headTop.includes('straw')
        ? '#F2CE7E'
        : headTop.includes('witch')
          ? '#52437B'
          : headTop.includes('chef')
            ? '#FFFDF8'
            : '#E46835';
      ctx.fillStyle = capFill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 2, 21.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 1.2, 13.2, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (headTop.includes('straw')) {
        ctx.fillStyle = '#E46835';
        ctx.fillRect(-12.2, -2.5, 24.4, 3.4);
      }
    }
    ctx.restore();
  }
}

/**
 * Draw one high-fidelity 2D side-profile or 3/4-perspective feline actor matching the 42-frame Clack-Clack reference:
 * - Sculpted 4-leg quadruped anatomy with far/near depth shading, diagonal walking gait, and braced standoff trapezoid.
 * - Dramatic high-arch bridge torso with low-dropped head during confrontation.
 * - Smooth 3/4 perspective transition (torso width foreshortening, dual-eye reveal, ear spacing) — zero hard snaps.
 * - Full Momoyu breed coat DNA (black / ragdoll / orange-tabby / calico / tuxedo / siamese / custom spots) + accessories.
 */
export function drawHighFidelitySideOr34Cat(
  ctx: CanvasRenderingContext2D,
  params: HighFidelityCatDrawParams,
): void {
  const { skin, accessories, pose, ax, groundY, scale, elapsed } = params;
  const resolved = resolveCustomSkin(skin);
  const pal = buildPalette(skin, resolved);

  // Facing direction (+1 right, -1 left) and continuous 3/4 foreshortening factor [0..1]
  const dir = pose.facing === 'left' ? -1 : 1;
  const profileFactor = clamp((pose.turnBlend - 0.04) / 0.92, 0, 1);
  // Subtle sit/squat progression when transitioning from/to seated front pose (turnBlend < 0.75)
  const sitBlend = 1 - clamp(profileFactor / 0.75, 0, 1);

  const arch = clamp(pose.bodyArch, 0, 1.08);
  const headDrop = clamp(pose.headDrop, 0, 1.05);
  const brace = clamp(pose.stanceBrace, 0, 1);
  const gaitAmp = clamp(pose.gaitAmp, 0, 1);
  const puff = pose.puffScale * scale;

  const headScaleW = clamp(resolved.contour?.headWidth ?? 1.0, 0.9, 1.1);
  const chub = clamp(resolved.contour?.bodyChubbiness ?? 1.0, 0.9, 1.12);

  // Foreshortened horizontal body span during 3/4 turns (0.56x at 3/4 -> 1.0x at full side profile)
  const bodySpanX = lerp(0.56, 1.0, profileFactor);

  ctx.save();
  ctx.globalAlpha = clamp(pose.opacity, 0, 1);
  ctx.translate(ax, groundY + pose.y * 90);
  ctx.scale(dir * puff, puff);

  // 0. Soft grounded contact shadow beneath paws
  ctx.save();
  ctx.fillStyle = 'rgba(20, 24, 38, 0.16)';
  ctx.beginPath();
  ctx.ellipse(2 * bodySpanX, 1.5, 44 * bodySpanX + brace * 8, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Compute quadruped leg kinematics (real feline diagonal gait: nearFront+farHind vs farFront+nearHind)
  const phaseA = pose.walkCycle;
  const phaseB = pose.walkCycle + Math.PI;
  const strideA = Math.sin(phaseA) * 15 * gaitAmp;
  const liftA = Math.max(0, Math.cos(phaseA)) * 9.5 * gaitAmp;
  const strideB = Math.sin(phaseB) * 15 * gaitAmp;
  const liftB = Math.max(0, Math.cos(phaseB)) * 9.5 * gaitAmp;

  // Standing belly / hip heights rise naturally as the back arches
  const hipY = -56 - arch * 12 + sitBlend * 14;
  const shoulderY = -54 - arch * 4 + sitBlend * 6;

  // Horizontal hip/shoulder anchors & planted foot coordinates
  const hindTopX = -32 * bodySpanX;
  const frontTopX = 25 * bodySpanX;

  const farHindFootX = (-37 - brace * 13) * bodySpanX + strideA * 0.9;
  const farHindFootY = -2 - liftA;
  const nearHindFootX = (-26 - brace * 10) * bodySpanX + strideB * 0.95;
  const nearHindFootY = 0 - liftB;

  const farFrontFootX = (21 + brace * 11) * bodySpanX + strideB * 0.95;
  const farFrontFootY = -2 - liftB;
  const nearFrontFootX = (30 + brace * 14) * bodySpanX + strideA * 0.95;
  const nearFrontFootY = 0 - liftA;

  // 1. Tail (behind torso & legs, strictly non-self-intersecting)
  const tailBaseX = -40 * bodySpanX;
  const tailBaseY = -72 - arch * 16 + sitBlend * 12;
  drawFelineTail(ctx, pal, tailBaseX, tailBaseY, arch, pose.tailLift, pose.tailSway, profileFactor);

  // 2. Far-side two legs (drawn BEHIND torso with darker depth tint for true 3D feline leg separation!)
  drawFelineLeg(ctx, {
    kind: 'hind',
    topX: hindTopX - 3 * bodySpanX,
    topY: hipY,
    footX: farHindFootX,
    footY: farHindFootY,
    isFar: true,
    blendIntoTorso: false,
    legColor: pal.isSiamese ? pal.armFar : pal.furFar,
    pawColor: pal.pawFar,
    outline: pal.outline,
    isDark: pal.isDark,
    isTabby: pal.isTabby,
    stripeColor: pal.stripe,
    liftAmt: liftA,
    arch,
  });
  drawFelineLeg(ctx, {
    kind: 'front',
    topX: frontTopX - 3 * bodySpanX,
    topY: shoulderY,
    footX: farFrontFootX,
    footY: farFrontFootY,
    isFar: true,
    blendIntoTorso: false,
    legColor: pal.armFar,
    pawColor: pal.pawFar,
    outline: pal.outline,
    isDark: pal.isDark,
    isTabby: pal.isTabby,
    stripeColor: pal.stripe,
    liftAmt: liftB,
    arch,
  });

  // 3. Elastic feline torso (long graceful horizontal body when walking -> dramatic high bridge arch during standoff!)
  const rumpX = -43 * bodySpanX;
  const rumpY = -66 - arch * 16 + sitBlend * 14;
  const backPeakX = -5 * bodySpanX;
  const backPeakY = (-88 - arch * 38) * chub + sitBlend * 8;
  const shoulderTopX = 30 * bodySpanX;
  const shoulderTopY = -82 + headDrop * 12 - arch * 2 + sitBlend * 4;
  const chestFrontX = 39 * bodySpanX;
  const chestFrontY = -58 + headDrop * 8 + sitBlend * 6;
  const bellyMidX = -3 * bodySpanX;
  const bellyMidY = -44 - arch * 22 + sitBlend * 16;
  const rearBellyX = -35 * bodySpanX;
  const rearBellyY = -47 - arch * 9 + sitBlend * 16;

  const traceTorso = () => {
    ctx.beginPath();
    ctx.moveTo(rumpX, rumpY);
    // Rump up to broad, rounded high-arched spine peak (matches Clack-Clack reference silhouette!)
    ctx.bezierCurveTo(
      rumpX - 2 * bodySpanX,
      backPeakY - 2,
      backPeakX + 26 * bodySpanX,
      backPeakY - 6,
      shoulderTopX,
      shoulderTopY,
    );
    // Shoulder rounding into chest
    ctx.quadraticCurveTo(chestFrontX + 6 * bodySpanX, shoulderTopY + 12, chestFrontX, chestFrontY);
    // Chest tucking under into raised defensive belly bridge
    ctx.bezierCurveTo(
      chestFrontX - 10 * bodySpanX,
      bellyMidY + 4,
      bellyMidX + 12 * bodySpanX,
      bellyMidY - 4,
      rearBellyX,
      rearBellyY,
    );
    // Rear belly curving up around hind thigh back to rump
    ctx.quadraticCurveTo(rumpX - 4 * bodySpanX, rearBellyY - 4, rumpX, rumpY);
    ctx.closePath();
  };

  ctx.save();
  traceTorso();
  ctx.fillStyle = pal.fur;
  ctx.fill();

  // Breed coat markings clipped cleanly inside the elastic torso
  ctx.save();
  ctx.clip();

  // Soft back/flank shading (Siamese warm toast / Ragdoll saddle / Chinchilla golden back)
  if (pal.flank) {
    ctx.fillStyle = pal.flank;
    ctx.beginPath();
    ctx.ellipse(
      backPeakX,
      lerp(backPeakY + 20, backPeakY + 34, arch),
      40 * bodySpanX,
      20 + arch * 4,
      -0.06,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // Calico bold orange + charcoal dorsal patches
  if (pal.isCalico) {
    if (pal.mask) {
      ctx.fillStyle = pal.mask;
      ctx.beginPath();
      ctx.ellipse(-18 * bodySpanX, backPeakY + 24, 24 * bodySpanX, 20, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pal.calicoPatch) {
      ctx.fillStyle = pal.calicoPatch;
      ctx.beginPath();
      ctx.ellipse(12 * bodySpanX, backPeakY + 28, 20 * bodySpanX, 18, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pal.calicoPatch) {
    ctx.fillStyle = pal.calicoPatch;
    ctx.beginPath();
    ctx.ellipse(-14 * bodySpanX, backPeakY + 26, 22 * bodySpanX, 17, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Belly / chest white bib (Orange tabby / Tuxedo / Ragdoll)
  if (pal.bellyBib) {
    ctx.fillStyle = pal.bellyBib;
    ctx.beginPath();
    ctx.ellipse(chestFrontX - 6 * bodySpanX, chestFrontY + 6, 17 * bodySpanX, 19, 0.25, 0, Math.PI * 2);
    ctx.fill();
    if (pal.isTuxedo || pal.isTabby) {
      ctx.beginPath();
      ctx.ellipse(bellyMidX + 6 * bodySpanX, bellyMidY + 5, 24 * bodySpanX, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Tabby curved dorsal mackerel stripes following the live spine arch!
  if (pal.stripe) {
    ctx.strokeStyle = pal.stripe;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (const frac of [-0.62, -0.26, 0.12, 0.46]) {
      const sx = frac * 34 * bodySpanX;
      const topStripY = lerp(backPeakY + 4, shoulderTopY + 4, clamp((frac + 0.62) / 1.2, 0, 1));
      ctx.beginPath();
      ctx.moveTo(sx, topStripY - 4);
      ctx.quadraticCurveTo(sx - 4 * bodySpanX, topStripY + 14, sx - 2 * bodySpanX, topStripY + 26);
      ctx.stroke();
    }
  }

  // Custom user-painted body spots
  for (const spot of resolved.spots ?? []) {
    if (spot.part !== 'body') continue;
    ctx.save();
    ctx.fillStyle = spot.color;
    ctx.globalAlpha = (spot.opacity ?? 0.85) * pose.opacity;
    ctx.beginPath();
    ctx.ellipse(
      spot.x * 34 * bodySpanX,
      -62 - arch * 12 + spot.y * 20,
      Math.max(4, spot.rx * 0.65 * bodySpanX),
      Math.max(4, spot.ry * 0.65),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }
  ctx.restore(); // end torso clip

  // Crisp torso outline
  traceTorso();
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = 2.05;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Warm rim highlight along arched spine for black / dark cats
  if (pal.isDark) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 240, 226, 0.24)';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rumpX + 4 * bodySpanX, rumpY - 2);
    ctx.bezierCurveTo(
      rumpX + 7 * bodySpanX,
      backPeakY + 5,
      backPeakX + 18 * bodySpanX,
      backPeakY + 2,
      shoulderTopX - 2 * bodySpanX,
      shoulderTopY + 2,
    );
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 4. Near-side two legs (drawn OVER torso with blended upper seams so fur flows naturally into hip/shoulder!)
  drawFelineLeg(ctx, {
    kind: 'hind',
    topX: hindTopX + 4 * bodySpanX,
    topY: hipY + 1,
    footX: nearHindFootX,
    footY: nearHindFootY,
    isFar: false,
    blendIntoTorso: true,
    legColor: pal.isSiamese ? pal.arm : pal.fur,
    pawColor: pal.paw,
    outline: pal.outline,
    isDark: pal.isDark,
    isTabby: pal.isTabby,
    stripeColor: pal.stripe,
    liftAmt: liftB,
    arch,
  });
  drawFelineLeg(ctx, {
    kind: 'front',
    topX: frontTopX + 4 * bodySpanX,
    topY: shoulderY + 1,
    footX: nearFrontFootX,
    footY: nearFrontFootY,
    isFar: false,
    blendIntoTorso: true,
    legColor: pal.arm,
    pawColor: pal.paw,
    outline: pal.outline,
    isDark: pal.isDark,
    isTabby: pal.isTabby,
    stripeColor: pal.stripe,
    liftAmt: liftA,
    arch,
  });

  // 5. Sculpted Feline Head (lowers dramatically near keyboard top edge during standoff; smooth 3/4 turn!)
  const headRx = lerp(34, 30.5, profileFactor) * headScaleW;
  const headRy = lerp(31, 27.5, profileFactor);
  // Natural walk: head held alert & proud at y = -96; High-arch duel: head drops sharply down to y = -62!
  const headX = lerp(6, 46, profileFactor) + headDrop * 4.5;
  const headY = lerp(-102, -94, profileFactor) + headDrop * 33 + sitBlend * 6;
  const headPitch = pose.headTilt;

  // Neck bridge connecting shoulder into lowered head so there is never an empty gap between head & torso
  const neckX = lerp(shoulderTopX, headX - headRx * 0.45, 0.5);
  const neckY = lerp(shoulderTopY + 12, headY + headRy * 0.45, 0.5);
  ctx.save();
  ctx.fillStyle = pal.fur;
  ctx.beginPath();
  ctx.ellipse(neckX, neckY, 17 * bodySpanX + 4, 15, 0.25 * headDrop, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(headPitch);

  // Ears: far ear behind head, near ear in front — pin sharply backward into airplane ears during duel!
  const drawEar = (isFarEar: boolean) => {
    const earBaseX = isFarEar
      ? lerp(16, 10, profileFactor)
      : lerp(-16, -9, profileFactor);
    const earBaseY = -headRy * 0.72;
    const baseTilt = isFarEar ? lerp(0.24, 0.16, profileFactor) : lerp(-0.24, -0.14, profileFactor);
    const flatRot = pose.earFlat > 0.02 ? -0.78 * pose.earFlat : 0;
    const droopRot = pose.earDroop > 0.02 ? -0.34 * pose.earDroop : 0;
    const earRot = baseTilt + flatRot + droopRot;
    const earHScale = 1 - 0.36 * pose.earFlat - 0.12 * pose.earDroop;

    ctx.save();
    ctx.translate(earBaseX, earBaseY);
    ctx.rotate(earRot);
    ctx.scale(1, Math.max(0.5, earHScale));
    const grad = ctx.createLinearGradient(0, -21, 0, 7);
    grad.addColorStop(0, pal.earTip);
    grad.addColorStop(1, isFarEar ? pal.earOuterFar : pal.earOuter);
    ctx.fillStyle = grad;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-10.5, 7);
    ctx.quadraticCurveTo(-5, -8, -0.5, -20.5);
    ctx.quadraticCurveTo(5.5, -8, 10.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner pink ear hollow
    ctx.fillStyle = pal.earInner;
    ctx.beginPath();
    ctx.moveTo(-5.2, 4.5);
    ctx.quadraticCurveTo(-2, -5.5, -0.2, -12.5);
    ctx.quadraticCurveTo(2.6, -5.5, 5.2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Far ear drawn before head silhouette
  drawEar(true);

  // Sculpted cat head contour (round crown, soft cheeks, subtle feline muzzle projection on the right!)
  const muzzlePush = 4.5 * profileFactor;
  const traceHead = () => {
    ctx.beginPath();
    ctx.moveTo(0, -headRy);
    // Forehead curving down to nose bridge and subtle cat muzzle
    ctx.bezierCurveTo(
      headRx * 0.72,
      -headRy,
      headRx * 0.98,
      -headRy * 0.42,
      headRx + muzzlePush * 0.55,
      -1,
    );
    // Muzzle nose tip & soft chin
    ctx.quadraticCurveTo(headRx + muzzlePush, 6.5, headRx * 0.84, headRy * 0.66);
    ctx.bezierCurveTo(headRx * 0.52, headRy * 1.02, -headRx * 0.55, headRy * 1.04, -headRx * 0.88, headRy * 0.58);
    // Back of cheek & skull back to crown
    ctx.bezierCurveTo(-headRx * 1.08, headRy * 0.08, -headRx * 0.95, -headRy * 0.95, 0, -headRy);
    ctx.closePath();
  };

  traceHead();
  ctx.fillStyle = pal.fur;
  ctx.fill();

  // Breed facial patterns clipped cleanly inside sculpted head
  ctx.save();
  ctx.clip();

  if (pal.isSiamese && pal.mask) {
    // Classic Siamese dark chocolate point mask concentrated around muzzle & eyes
    ctx.fillStyle = pal.mask;
    ctx.beginPath();
    ctx.ellipse(headRx * (0.28 + 0.16 * profileFactor), 1, headRx * 0.64, headRy * 0.64, -0.05, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.isRagdoll && pal.mask) {
    // Ragdoll soft taupe mask + snow-white inverted-V nose blaze
    ctx.fillStyle = pal.mask;
    ctx.beginPath();
    ctx.ellipse(headRx * 0.24, -4, headRx * 0.72, headRy * 0.62, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf9';
    ctx.beginPath();
    ctx.moveTo(headRx * 1.04, 15);
    ctx.lineTo(headRx * 0.54, 1);
    ctx.lineTo(headRx * 0.22, 22);
    ctx.closePath();
    ctx.fill();
  } else if (pal.isCalico) {
    // Calico orange forehead cap + charcoal side ear patch
    if (pal.mask) {
      ctx.fillStyle = pal.mask;
      ctx.beginPath();
      ctx.ellipse(headRx * 0.25, -headRy * 0.56, headRx * 0.62, headRy * 0.52, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pal.calicoPatch) {
      ctx.fillStyle = pal.calicoPatch;
      ctx.beginPath();
      ctx.ellipse(-headRx * 0.42, -headRy * 0.45, headRx * 0.54, headRy * 0.52, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pal.isTuxedo && pal.bellyBib) {
    // Tuxedo classic white lower muzzle / chin blaze
    ctx.fillStyle = pal.bellyBib;
    ctx.beginPath();
    ctx.ellipse(headRx * 0.48, headRy * 0.55, headRx * 0.55, headRy * 0.45, -0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.mask) {
    ctx.fillStyle = pal.mask;
    ctx.beginPath();
    ctx.ellipse(headRx * 0.3, -3, headRx * 0.64, headRy * 0.6, -0.08, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tabby forehead stripes + light muzzle
  if (pal.isTabby) {
    if (pal.bellyBib) {
      ctx.fillStyle = pal.bellyBib;
      ctx.beginPath();
      ctx.ellipse(headRx * 0.66, 10, 14, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pal.stripe) {
      ctx.strokeStyle = pal.stripe;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (const offset of [-8, 0, 8]) {
        ctx.beginPath();
        ctx.moveTo(offset * 0.7 + 4, -headRy + 3);
        ctx.lineTo(offset * 0.4 + 8, -headRy + 14);
        ctx.stroke();
      }
      // Cheek stripes
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.lineTo(6, 7);
      ctx.moveTo(-5, 11);
      ctx.lineTo(5, 12.5);
      ctx.stroke();
    }
  }

  // Custom head spots
  for (const spot of resolved.spots ?? []) {
    if (spot.part !== 'head') continue;
    ctx.save();
    ctx.fillStyle = spot.color;
    ctx.globalAlpha = (spot.opacity ?? 0.85) * pose.opacity;
    ctx.beginPath();
    ctx.ellipse(
      spot.x * headRx * 0.7,
      spot.y * headRy * 0.7,
      Math.max(3.5, spot.rx * 0.55),
      Math.max(3.5, spot.ry * 0.55),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }
  ctx.restore(); // end head clip

  // Crisp head outline
  traceHead();
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = 2.05;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Ragdoll soft fluffy cheek ruff (organic curved tuft, never a sharp triangle)
  if (pal.isRagdoll) {
    ctx.fillStyle = pal.fur;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.72, 6);
    ctx.quadraticCurveTo(-headRx * 1.02, 11.5, -headRx * 0.86, 15.5);
    ctx.quadraticCurveTo(-headRx * 0.96, 19.5, -headRx * 0.56, 20);
    ctx.stroke();
  }

  if (pal.isDark) {
    ctx.strokeStyle = 'rgba(244, 240, 226, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, headRy - 1.5, -Math.PI * 0.85, -Math.PI * 0.14);
    ctx.stroke();
  }

  // Near ear drawn cleanly over crown edge
  drawEar(false);

  // Expressive feline eyes (renders BOTH eyes with smooth foreshortening during 3/4 turns!)
  const drawFelineEye = (ex: number, ey: number, scaleX: number, scaleY: number) => {
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(scaleX, scaleY);

    if (pose.shockEye > 0.25) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.pupil;
      ctx.beginPath();
      ctx.arc(1.8, 0, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const eyeGrad = ctx.createLinearGradient(0, -7, 0, 7);
    eyeGrad.addColorStop(0, pal.eyeTop);
    eyeGrad.addColorStop(1, pal.eyeBottom);
    ctx.fillStyle = eyeGrad;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.6, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pupil: intense narrow alert slit during duel, rounded expressive pupil when calm
    const pupilW = lerp(3.8, 2.3, pose.fierceEye);
    const pupilH = lerp(5.0, 5.5, pose.fierceEye);
    ctx.fillStyle = pal.pupil;
    ctx.beginPath();
    ctx.ellipse(1.9, 0.3, pupilW, pupilH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp studio eye catchlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(3.3, -2.5, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Fierce lowered brow slant during standoff (matches reference intense glare!)
    if (pose.fierceEye > 0.08) {
      const browDrop = pose.fierceEye * 3.8;
      ctx.fillStyle = pal.isSiamese && pal.mask ? pal.mask : pal.fur;
      ctx.beginPath();
      ctx.moveTo(-8.5, -8.2);
      ctx.lineTo(9.0, -8.2);
      ctx.lineTo(9.0, -2.6 + browDrop);
      ctx.lineTo(-8.5, -6.2 + browDrop * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-8.2, -6.0 + browDrop * 0.35);
      ctx.lineTo(8.8, -2.4 + browDrop);
      ctx.stroke();
    }
    ctx.restore();
  };

  // Near eye always visible; far eye smoothly appears whenever cat is in 3/4 view!
  const nearEyeX = lerp(-4, headRx * 0.36, profileFactor);
  const eyeY = -2.5;
  drawFelineEye(nearEyeX, eyeY, 1.0, 1.0);

  if (profileFactor < 0.88) {
    const farVis = clamp((0.88 - profileFactor) / 0.45, 0, 1);
    const farEyeX = lerp(15, headRx * 0.72, profileFactor);
    drawFelineEye(farEyeX, eyeY, lerp(0.55, 0.94, farVis), lerp(0.86, 0.98, farVis));
  }

  // Cute feline nose & dynamic yowling mouth (opens rhythmically with audio syllables during duel!)
  const noseX = lerp(6, headRx * 0.94, profileFactor);
  const noseY = 5.0;
  ctx.fillStyle = pal.nose;
  ctx.beginPath();
  ctx.moveTo(noseX - 3.2, noseY - 1.2);
  ctx.lineTo(noseX + 2.8, noseY - 1.2);
  ctx.lineTo(noseX + 0.2, noseY + 2.8);
  ctx.closePath();
  ctx.fill();

  const mouthOpen = clamp(pose.mouthOpen, 0, 1);
  if (mouthOpen > 0.12) {
    // Open yowling mouth (dark rose interior + tiny pink tongue)
    ctx.save();
    ctx.translate(noseX - 2.2, noseY + 4.8);
    ctx.fillStyle = '#5c2632';
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 1.5, 4.2 + mouthOpen * 1.8, 2.2 + mouthOpen * 3.8, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ee8a98';
    ctx.beginPath();
    ctx.ellipse(0.5, 2.6 + mouthOpen * 1.4, 2.6, 1.5 + mouthOpen * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Gentle cat mouth line
    ctx.strokeStyle = pal.isDark ? 'rgba(218, 222, 232, 0.52)' : pal.outline;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(noseX - 0.2, noseY + 2.5);
    ctx.quadraticCurveTo(noseX - 3.0, noseY + 6.5, noseX - 6.5, noseY + 5.0);
    ctx.stroke();
  }

  // Crisp delicate whiskers
  ctx.strokeStyle = pal.whisker;
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';
  for (const [wy, dy] of [
    [5.5, -1.0],
    [9.2, 0.6],
    [12.8, 2.0],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(headRx * 0.56, wy);
    ctx.lineTo(headRx * 0.98 + 4, wy + dy);
    ctx.stroke();
  }

  ctx.restore(); // end head transform

  // 6. Wardrobe accessories accurately following head & neck curves
  drawSideOr34Accessories(
    ctx,
    accessories,
    headX,
    headY,
    headRx,
    headRy,
    headPitch,
    neckX,
    neckY,
    profileFactor,
    elapsed,
  );

  ctx.restore();
}

/**
 * Refined, restrained comic tension lines above the forehead clash zone (2-3 crisp short ticks,
 * ZERO giant lightning bolts or face-blocking stickers!).
 */
export function drawSubtleHandoverTensionLines(
  ctx: CanvasRenderingContext2D,
  clashX: number,
  clashY: number,
  intensity: number,
  phase: number,
): void {
  const alpha = clamp(intensity, 0, 1);
  if (alpha < 0.04) return;

  ctx.save();
  ctx.translate(clashX, clashY);
  ctx.globalAlpha = alpha * 0.88;
  ctx.lineCap = 'round';

  const pulse = 0.9 + 0.14 * Math.sin(phase * 1.4);
  const ticks: Array<[number, number, number, number]> = [
    [-11, -6, -16, -15],
    [0, -9, 0, -19],
    [11, -6, 16, -15],
  ];

  for (const [x1, y1, x2, y2] of ticks) {
    const sx1 = x1 * pulse;
    const sy1 = y1 * pulse;
    const sx2 = x2 * pulse;
    const sy2 = y2 * pulse;

    ctx.strokeStyle = 'rgba(36, 37, 55, 0.72)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();

    ctx.strokeStyle = '#FFF7DE';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();
  }

  ctx.restore();
}
