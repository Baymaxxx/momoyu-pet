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
  /** Exact Y offset from groundY to the regular front-facing cat's head center (e.g. -178). */
  frontHeadRelY: number;
  /** Uniform scale multiplier for responsive layouts (typically ~0.98). */
  scale: number;
  /** Elapsed engine time in seconds for subtle specular shimmer. */
  elapsed: number;
  /** Optional external alpha multiplier for smooth seated handoff crossfade. */
  alphaMult?: number;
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

  const fur = isRagdoll ? '#f9f5ed' : isBlack ? '#17161a' : resolved.furColor || '#17161a';
  const furSecondary = isRagdoll ? '#eee6da' : resolved.furSecondaryColor || shadeHexColor(fur, -0.07);
  const farShift = isDark ? 0.085 : -0.13;
  const furFar = shadeHexColor(fur, farShift);

  const arm = isRagdoll ? '#f9f5ed' : isBlack ? '#17161a' : resolved.armColor || fur;
  const armFar = shadeHexColor(arm, isDark ? 0.085 : -0.14);
  const paw = isRagdoll ? '#fffdf8' : isBlack ? '#17161a' : resolved.pawColor || arm;
  const pawFar = shadeHexColor(paw, isDark ? 0.07 : -0.11);

  const earOuter = isRagdoll ? '#8e7d71' : isBlack ? '#17161a' : resolved.earOuterColor || fur;
  const earOuterFar = shadeHexColor(earOuter, isDark ? 0.08 : -0.15);
  const earTip = isRagdoll ? '#77665b' : resolved.earTipColor || earOuter;
  const earInner = isRagdoll ? '#f3c1c8' : isBlack ? '#3d343a' : resolved.earInnerColor || '#f2b8b5';

  const outline = isDark ? '#0d0c11' : resolved.outlineColor || '#3c312b';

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
    tail: isRagdoll ? '#928174' : isBlack ? '#17161a' : resolved.tailColor || fur,
    tailTip: isRagdoll ? '#7a685c' : resolved.tailTipColor || (isBlack ? '#17161a' : resolved.tailColor || fur),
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
 * Draw one anatomically sculpted feline leg with:
 * - Natural feline thigh/hock curve & slender ankle (ZERO straight bench-post legs!)
 * - Smooth gradient color transition at the upper hip/shoulder into torso fur (ZERO Siamese top hard seam!)
 * - Crisp rounded paw socks / darker point markings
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
    torsoFurColor: string;
    legColor: string;
    pawColor: string;
    outline: string;
    isDark: boolean;
    isTabby: boolean;
    isSiamese: boolean;
    stripeColor: string | null;
    liftAmt: number;
    arch: number;
    profile: number;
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
    torsoFurColor,
    legColor,
    pawColor,
    outline,
    isDark,
    isTabby,
    isSiamese,
    stripeColor,
    liftAmt,
    arch,
    profile,
  } = opts;

  const isHind = kind === 'hind';
  const topHalfW = isHind ? 13.5 : 9.8;
  const midHalfW = isHind ? 7.4 : 6.0;
  const ankleHalfW = 5.0;
  const pawForward = lerp(4.8, 6.8, profile);
  const pawBack = lerp(4.8, 4.4, profile);

  const midY = lerp(topY, footY, isHind ? 0.5 : 0.48);
  const hockY = lerp(topY, footY, 0.77);

  const frontTopX = topX + topHalfW;
  const backTopX = topX - topHalfW;

  // Natural feline articulation: graceful S-curve on hind leg (forward thigh, slightly back hock),
  // subtle forward lean & wrist taper on front leg.
  const frontKneeX = isHind
    ? lerp(frontTopX, footX + ankleHalfW, 0.44) + (4.2 - arch * 1.2) * profile
    : lerp(frontTopX, footX + ankleHalfW, 0.48) + 1.4 * profile;
  const backHockX = isHind
    ? lerp(backTopX, footX - ankleHalfW, 0.66) - (5.4 + liftAmt * 0.16) * profile
    : lerp(backTopX, footX - ankleHalfW, 0.54) - 1.8 * profile;

  const frontAnkleX = footX + ankleHalfW - liftAmt * 0.1 * profile;
  const backAnkleX = footX - ankleHalfW - liftAmt * 0.12 * profile;
  const ankleY = footY - 7.5;

  const pawFrontX = footX + pawForward - liftAmt * 0.12 * profile;
  const pawBackX = footX - pawBack - liftAmt * 0.08 * profile;
  const pawBotY = footY;

  const buildLegPath = () => {
    ctx.beginPath();
    ctx.moveTo(backTopX, topY);
    ctx.quadraticCurveTo(topX, topY - 4.5, frontTopX, topY);
    ctx.bezierCurveTo(
      frontKneeX + (isHind ? 2.6 : 0.6) * profile,
      midY - 6,
      frontAnkleX + 1.5 * profile,
      hockY,
      frontAnkleX,
      ankleY,
    );
    ctx.quadraticCurveTo(pawFrontX + 2.4 * profile, pawBotY - 3.8, pawFrontX, pawBotY - 0.6);
    ctx.quadraticCurveTo(footX + 0.5 * profile, pawBotY + 1.3, pawBackX, pawBotY - 0.8);
    ctx.quadraticCurveTo(backAnkleX - 1.5 * profile, ankleY + 1.6, backAnkleX, ankleY - 1.6);
    ctx.bezierCurveTo(
      backHockX - (isHind ? 2.8 : 0.8) * profile,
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

  // Smooth fur-to-leg gradient eliminates any hard color seam where Siamese/bicolor legs meet torso!
  const needsUpperBlend =
    blendIntoTorso && legColor.toLowerCase() !== torsoFurColor.toLowerCase();
  if (needsUpperBlend) {
    const legGrad = ctx.createLinearGradient(topX, topY - 2, footX, footY);
    legGrad.addColorStop(0.0, torsoFurColor);
    legGrad.addColorStop(0.14, torsoFurColor);
    legGrad.addColorStop(0.46, legColor);
    legGrad.addColorStop(1.0, isSiamese ? pawColor : legColor);
    ctx.fillStyle = legGrad;
  } else {
    ctx.fillStyle = legColor;
  }
  ctx.fill();

  // Clip inside leg to draw clean socks / Siamese point fade / tabby stripes
  ctx.save();
  ctx.clip();
  if (!isSiamese && pawColor.toLowerCase() !== legColor.toLowerCase()) {
    const sockTopY = lerp(topY, footY, isHind ? 0.68 : 0.66);
    ctx.fillStyle = pawColor;
    ctx.beginPath();
    ctx.moveTo(backTopX - 18, sockTopY);
    ctx.quadraticCurveTo(footX, sockTopY - 4.0, frontTopX + 18, sockTopY);
    ctx.lineTo(frontTopX + 18, footY + 7);
    ctx.lineTo(backTopX - 18, footY + 7);
    ctx.closePath();
    ctx.fill();
  }
  if (isTabby && stripeColor) {
    ctx.strokeStyle = isFar ? shadeHexColor(stripeColor, -0.12) : stripeColor;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const frac of [0.34, 0.52]) {
      const sy = lerp(topY, footY, frac);
      const sx = lerp(topX, footX, frac);
      ctx.beginPath();
      ctx.moveTo(sx - midHalfW - 1.5, sy - 1.2);
      ctx.lineTo(sx + midHalfW + 1.5, sy + 1.4);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Stroke outer silhouette; near legs leave upper hip/shoulder open to fuse seamlessly with torso fur
  ctx.strokeStyle = isDark && isFar ? 'rgba(220, 224, 236, 0.24)' : outline;
  ctx.lineWidth = isFar ? 1.85 : 2.1;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (blendIntoTorso) {
    const startFrac = isHind ? 0.18 : 0.2;
    const fStartX = lerp(frontTopX, frontKneeX, startFrac);
    const fStartY = lerp(topY, midY, startFrac);
    const bStartX = lerp(backTopX, backHockX, startFrac);
    const bStartY = lerp(topY, midY, startFrac);
    ctx.beginPath();
    ctx.moveTo(fStartX, fStartY);
    ctx.bezierCurveTo(
      frontKneeX + (isHind ? 2.4 : 0.5) * profile,
      midY - 3,
      frontAnkleX + 1.5 * profile,
      hockY,
      frontAnkleX,
      ankleY,
    );
    ctx.quadraticCurveTo(pawFrontX + 2.4 * profile, pawBotY - 3.8, pawFrontX, pawBotY - 0.6);
    ctx.quadraticCurveTo(footX + 0.5 * profile, pawBotY + 1.3, pawBackX, pawBotY - 0.8);
    ctx.quadraticCurveTo(backAnkleX - 1.5 * profile, ankleY + 1.6, backAnkleX, ankleY - 1.6);
    ctx.bezierCurveTo(
      backHockX - (isHind ? 2.6 : 0.7) * profile,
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
  if (profile > 0.25) {
    ctx.strokeStyle = isDark ? 'rgba(218, 222, 234, 0.36)' : 'rgba(54, 44, 38, 0.45)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(pawFrontX - 3.0, pawBotY - 0.6);
    ctx.lineTo(pawFrontX - 2.5, pawBotY - 3.5);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw guaranteed-non-self-intersecting smooth feline tail.
 * Scales horizontal reach smoothly to 0 as profile -> 0 so Stage 4 turnaround is 100% left-right symmetric!
 */
function drawFelineTail(
  ctx: CanvasRenderingContext2D,
  pal: Palette,
  baseX: number,
  baseY: number,
  arch: number,
  tailLift: number,
  tailSway: number,
  profile: number,
  sitAmount: number,
): void {
  ctx.save();
  const baseW = (pal.tailFluffy ? 13.0 : 10.2) * (1 + 0.2 * arch);
  // Horizontal extension scales strictly with profile -> 0 at exact front-facing turnaround (0px flip jump!)
  const reachX = profile;
  const sway = tailSway * profile;

  const tenseK = clamp((tailLift - 0.5) / 0.5, 0, 1);
  // When seated (sitAmount -> 1), tail wraps gently outward to right matching standard seated tail
  const sitTailOut = sitAmount * 52 * (1 - profile);
  const c1x = baseX - lerp(16, 11, tenseK) * reachX + sitTailOut * 0.5;
  const c1y = baseY - lerp(14, 32, tenseK) + sitAmount * 14;
  const c2x = baseX - lerp(26, 12, tenseK) * reachX + sway * (2.6 + tenseK * 2.4) + sitTailOut * 0.85;
  const c2y = baseY - lerp(40, 72, tenseK) + sitAmount * 8;
  const tipX =
    baseX -
    lerp(15, 3, tenseK) * reachX +
    sway * (5.2 + (1 - tenseK) * 3.0) +
    sitTailOut;
  const tipY = baseY - lerp(54, 92, tenseK) - arch * 10 + sitAmount * 6;

  const traceTail = () => {
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, tipX, tipY);
  };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  traceTail();
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = baseW + 4.0;
  ctx.stroke();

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

  if (pal.tailStripes && pal.stripe) {
    ctx.strokeStyle = pal.stripe;
    ctx.lineWidth = 2.8;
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
      ctx.moveTo(px - baseW * 0.36, py - 1.2);
      ctx.lineTo(px + baseW * 0.36, py + 1.2);
      ctx.stroke();
    }
  }

  if (pal.isDark) {
    traceTail();
    ctx.strokeStyle = 'rgba(244, 240, 226, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw authentic category-specific wardrobe accessories anchored snugly to the head & neck:
 * - `red-bowtie`: compact neat red bow tucked right under chin/chest (zero floating sausage collar!)
 * - `winter-scarf`: soft cozy wrapped scarf with chest tail
 * - `beret`: authentic tilted French beret with stem & brimless rounded crown (does not crush cat ears!)
 * - `straw-hat`: warm straw crown + wide flat brim + orange ribbon perched between ears
 * - `round-glasses`: true circular thin-frame glasses with crystal-clear lens tint
 * - `friday-shades`: retro sunglasses with crisp champagne-gold rim so black cat's glowing eyes shine right through!
 */
function drawSideOr34Accessories(
  ctx: CanvasRenderingContext2D,
  accessories: EquippedAccessories,
  pal: Palette,
  headX: number,
  headY: number,
  headRx: number,
  headRy: number,
  headPitch: number,
  profile: number,
  headDrop: number,
  elapsed: number,
): void {
  const stroke = '#242537';

  // 1. Neck accessory anchored right under the chin-to-chest throat curve
  if (accessories.neck) {
    const throatX = headX - headRx * lerp(0.0, 0.26, profile);
    const throatY = headY + headRy * 0.86;
    ctx.save();
    ctx.translate(throatX, throatY);
    ctx.rotate(headPitch * 0.35);

    if (accessories.neck.includes('bowtie')) {
      // Neat slim hidden-back ribbon tucked tightly along throat + crisp compact double-wing bowtie
      const bowCol = '#DF453A';
      ctx.lineCap = 'round';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(-10 * profile, -3);
      ctx.quadraticCurveTo(2 * profile, 2.5, 11 * profile, 0);
      ctx.stroke();
      ctx.strokeStyle = bowCol;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      const bx = 9 * profile;
      const by = 2.2;
      ctx.fillStyle = bowCol;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.75;
      ctx.lineJoin = 'round';
      // Left & right sculpted bowtie wings
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - 8.5, by - 5.2);
      ctx.quadraticCurveTo(bx - 10.5, by, bx - 8.5, by + 5.2);
      ctx.closePath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 8.5, by - 5.2);
      ctx.quadraticCurveTo(bx + 10.5, by, bx + 8.5, by + 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Central knot
      ctx.fillStyle = '#FFCF45';
      ctx.beginPath();
      ctx.arc(bx, by, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (accessories.neck.includes('scarf')) {
      const scarfCol = '#E46835';
      const stripeCol = '#FFF2D6';
      ctx.lineCap = 'round';
      // Compact cozy neck wrap hugging throat
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(-13 * profile, -5);
      ctx.quadraticCurveTo(0, 4.5, 14 * profile, -1);
      ctx.stroke();
      ctx.strokeStyle = scarfCol;
      ctx.lineWidth = 5.4;
      ctx.stroke();
      // Hanging chest scarf tail (shortened cleanly during low-head duel so it never drags into keyboard)
      const tailLen = lerp(18, 12, headDrop);
      ctx.fillStyle = scarfCol;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(6 * profile, 2);
      ctx.quadraticCurveTo(13 * profile, tailLen * 0.55, 8 * profile, tailLen);
      ctx.lineTo(0, tailLen - 1.5);
      ctx.quadraticCurveTo(4 * profile, tailLen * 0.5, 1 * profile, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Accent cream stripe on scarf tail
      ctx.strokeStyle = stripeCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(2.5 * profile, tailLen - 5.2);
      ctx.lineTo(8.5 * profile, tailLen - 4.2);
      ctx.stroke();
    } else {
      // Classic thin collar + golden bell
      ctx.lineCap = 'round';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.moveTo(-11 * profile, -4);
      ctx.quadraticCurveTo(1 * profile, 3.5, 13 * profile, -0.5);
      ctx.stroke();
      ctx.strokeStyle = '#EF5A4F';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.fillStyle = '#FFCF45';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(11 * profile, 5.2, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = stroke;
      ctx.beginPath();
      ctx.arc(11.3 * profile, 6.2, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2. Face accessory: authentic Round Glasses vs Champagne-Rimmed Cool Shades
  if (accessories.face) {
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headPitch);
    const nearEyeX = lerp(-15, headRx * 0.36, profile);
    const farEyeX = lerp(15, headRx * 0.72, profile);
    const eyeY = -2.5;
    const isRound = accessories.face.includes('round');
    const isDarkLens =
      accessories.face.includes('sun') ||
      accessories.face.includes('shade') ||
      accessories.face.includes('cool');

    if (isRound) {
      // Authentic Round Wireframe Glasses (true circles, crystal-clear blue tint, thin bronze-gold rim!)
      const rimColor = '#6B4E37';
      const lensFill = 'rgba(218, 240, 255, 0.24)';
      const r = 10.2;

      // Thin temple arm extending back over ear
      if (profile > 0.2) {
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(nearEyeX - r, eyeY - 1);
        ctx.lineTo(nearEyeX - r - 18 * profile, eyeY - 5);
        ctx.stroke();
      }

      // Near circular lens
      ctx.fillStyle = lensFill;
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(nearEyeX, eyeY, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Far circular lens visible in 3/4 & front views + nose bridge
      if (profile < 0.88) {
        const farScaleX = lerp(1.0, 0.62, profile);
        ctx.save();
        ctx.translate(farEyeX, eyeY);
        ctx.scale(farScaleX, 1.0);
        ctx.fillStyle = lensFill;
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Nose bridge
        ctx.strokeStyle = rimColor;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(nearEyeX + r, eyeY - 1);
        ctx.quadraticCurveTo((nearEyeX + farEyeX) * 0.5, eyeY - 4, farEyeX - r * farScaleX, eyeY - 1);
        ctx.stroke();
      }

      // Delicate arc specular glint
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(nearEyeX, eyeY, r - 3.2, -Math.PI * 0.78, -Math.PI * 0.42);
      ctx.stroke();
    } else {
      // Cool Shades / Friday Shades — bright champagne-gold frame so dark/black cats NEVER lose silhouette or eyes!
      const frameStroke = pal.isDark ? '#F0CE75' : '#242537';
      const lensFill = isDarkLens
        ? pal.isDark
          ? 'rgba(28, 34, 54, 0.46)'
          : 'rgba(26, 29, 44, 0.62)'
        : 'rgba(255, 255, 255, 0.34)';

      // Temple arm
      if (profile > 0.2) {
        ctx.strokeStyle = frameStroke;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(nearEyeX - 10, eyeY - 2);
        ctx.lineTo(nearEyeX - 10 - 20 * profile, eyeY - 6);
        ctx.stroke();
      }

      // Near shade lens
      ctx.fillStyle = lensFill;
      ctx.strokeStyle = frameStroke;
      ctx.lineWidth = 2.3;
      drawRoundedRectPath(ctx, nearEyeX - 11.5, eyeY - 8.2, 23, 15.8, 5.2);
      ctx.fill();
      ctx.stroke();

      // Far shade lens in 3/4 & front views
      if (profile < 0.88) {
        const farW = lerp(23, 14, profile);
        drawRoundedRectPath(ctx, farEyeX - farW * 0.5, eyeY - 8.0, farW, 15.4, 4.8);
        ctx.fill();
        ctx.stroke();
        // Bridge
        ctx.beginPath();
        ctx.moveTo(nearEyeX + 11.5, eyeY - 2.5);
        ctx.lineTo(farEyeX - farW * 0.5, eyeY - 2.5);
        ctx.stroke();
      }

      // Crisp bright diagonal gloss lines
      ctx.strokeStyle = 'rgba(255, 252, 236, 0.85)';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(nearEyeX - 6.5, eyeY - 4.2);
      ctx.lineTo(nearEyeX + 1.5, eyeY + 3.8);
      ctx.moveTo(nearEyeX - 1.5, eyeY - 4.2);
      ctx.lineTo(nearEyeX + 3.5, eyeY + 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Headset (over-ear headphones)
  if (accessories.headset) {
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headPitch);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.arc(-2 * profile, -2, headRy + 2.5, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
    ctx.strokeStyle = '#E46835';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.fillStyle = '#E46835';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(-6 * profile, -1, 7.6, 10.2, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FAF5EC';
    ctx.beginPath();
    ctx.ellipse(-5.5 * profile, -1, 3.8, 5.6, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. HeadTop accessory: authentic Beret vs Straw Hat vs Crown vs Halo vs Bow (perched gracefully between ears!)
  const headTop = accessories.headTop;
  if (headTop) {
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(headPitch);
    ctx.translate(-2 * profile, -headRy + 2);

    if (headTop.includes('crown')) {
      const shimmer = 0.94 + 0.06 * Math.sin(elapsed * 4.5);
      ctx.fillStyle = '#FFCF45';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.0;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-13.5, 4);
      ctx.lineTo(-15.5, -11.5);
      ctx.lineTo(-6, -4);
      ctx.lineTo(0, -16 * shimmer);
      ctx.lineTo(6, -4);
      ctx.lineTo(15.5, -11.5);
      ctx.lineTo(13.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E46835';
      ctx.beginPath();
      ctx.arc(0, -1.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (headTop.includes('halo')) {
      ctx.strokeStyle = '#FFCF45';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, -11, 16, 4.4, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (headTop.includes('bow') || headTop.includes('ribbon')) {
      ctx.fillStyle = '#F25C54';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(-9, -3.5, 9, 5.6, -0.22, 0, Math.PI * 2);
      ctx.ellipse(9, -3.5, 9, 5.6, 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFCF45';
      ctx.beginPath();
      ctx.arc(0, -3.5, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (headTop.includes('beret')) {
      // Authentic brimless tilted French painter beret (terracotta wool + cute top stem, sits jaunty without crushing ears!)
      ctx.save();
      ctx.translate(-3 * profile, 0);
      ctx.rotate(-0.18 * profile);
      // Soft dark inner band hugging crown
      ctx.fillStyle = '#5c2618';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.ellipse(0, 3.2, 14.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Plump tilted wool dome (zero wide sunhat brim!)
      ctx.fillStyle = '#D95A30';
      ctx.beginPath();
      ctx.moveTo(-15.5, 2.2);
      ctx.bezierCurveTo(-21, -6.5, -10, -15.5, 2, -14.2);
      ctx.bezierCurveTo(14.5, -13.0, 20.5, -4.5, 14.5, 2.6);
      ctx.quadraticCurveTo(0, 5.2, -15.5, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Soft warm highlight arc
      ctx.strokeStyle = 'rgba(255, 232, 210, 0.45)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-1, -5, 9.5, -Math.PI * 0.78, -Math.PI * 0.28);
      ctx.stroke();
      // Cute top beret stem
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-0.5, -13.5);
      ctx.quadraticCurveTo(1.5, -18.5, 4.2, -18.2);
      ctx.stroke();
      ctx.restore();
    } else {
      // Straw hat / witch hat / chef hat / bucket hat — perched neatly between ears!
      const capFill = headTop.includes('straw')
        ? '#F4D284'
        : headTop.includes('witch')
          ? '#52437B'
          : headTop.includes('chef')
            ? '#FFFDF8'
            : '#E46835';
      ctx.save();
      ctx.translate(0, -1);
      // Brim (refined width so ears remain clearly visible!)
      ctx.fillStyle = capFill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(0, 2.5, 22.5, 5.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Rounded woven dome
      ctx.beginPath();
      ctx.arc(0, 1.5, 13.8, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (headTop.includes('straw')) {
        ctx.fillStyle = '#E46835';
        ctx.fillRect(-13.0, -2.5, 26.0, 3.6);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * Draw one high-fidelity 2D side-profile / 3/4 / seated-transition feline actor:
 * - 1:1 visual scale matched with front-facing KuroCatEngine cat (zero toy-cat shrinkage!)
 * - Smooth `sitAmount` morph aligns head center, head radii, ears, and pear torso directly with front cat (zero pop!)
 * - Exact left-right symmetry at `turnBlend === 0` so Stage 4 turnaround has 0.0px flip jump!
 * - Sculpted feline legs with smooth torso-to-leg fur gradient (zero Siamese top seam, zero straight bench legs!)
 * - Compact fierce yowl mouth + clean forehead gap during duel (zero kissing!)
 * - Full breed DNA + category-accurate wardrobe accessories!
 */
export function drawHighFidelitySideOr34Cat(
  ctx: CanvasRenderingContext2D,
  params: HighFidelityCatDrawParams,
): void {
  const { skin, accessories, pose, ax, groundY, frontHeadRelY, scale, elapsed, alphaMult = 1 } = params;
  const resolved = resolveCustomSkin(skin);
  const pal = buildPalette(skin, resolved);

  const dir = pose.facing === 'left' ? -1 : 1;
  // Continuous orientation profile: 0.0 = exact front-facing symmetric, 1.0 = full side profile
  const profile = clamp(pose.turnBlend, 0, 1);
  // Seated vs standing blend: 1.0 = full front seated posture, 0.0 = standing quadruped
  const sit = clamp(pose.sitAmount, 0, 1);

  const arch = clamp(pose.bodyArch, 0, 1.08) * (1 - sit);
  const headDrop = clamp(pose.headDrop, 0, 1.05) * (1 - sit);
  const brace = clamp(pose.stanceBrace, 0, 1) * (1 - sit);
  const gaitAmp = clamp(pose.gaitAmp, 0, 1) * (1 - sit);
  const puff = pose.puffScale * scale;

  const headScaleW = clamp(resolved.contour?.headWidth ?? 1.0, 0.92, 1.08);
  const chub = clamp(resolved.contour?.bodyChubbiness ?? 1.0, 0.92, 1.1);

  // Horizontal torso span:
  // Standing side = 1.0; Standing front turnaround (sit=0, profile=0) = 0.28; Seated front (sit=1, profile=0) = 0.0 (pear torso)
  const standSpanX = lerp(0.28, 1.0, profile);
  const bodySpanX = lerp(standSpanX, 0.0, sit);

  ctx.save();
  ctx.globalAlpha = clamp(pose.opacity * alphaMult, 0, 1);
  ctx.translate(ax, groundY + pose.y * 85);
  ctx.scale(dir * puff, puff);

  // 0. Soft grounded contact shadow beneath paws
  ctx.save();
  ctx.fillStyle = 'rgba(20, 24, 38, 0.16)';
  ctx.beginPath();
  ctx.ellipse(2 * bodySpanX, 1.5, lerp(52, 54 * standSpanX + brace * 10, 1 - sit), 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Compute quadruped leg kinematics (real feline diagonal gait + natural feline standing tilt)
  const phaseA = pose.walkCycle;
  const phaseB = pose.walkCycle + Math.PI;
  const strideA = Math.sin(phaseA) * 18 * gaitAmp;
  const liftA = Math.max(0, Math.cos(phaseA)) * 11 * gaitAmp;
  const strideB = Math.sin(phaseB) * 18 * gaitAmp;
  const liftB = Math.max(0, Math.cos(phaseB)) * 11 * gaitAmp;

  // Standing heights match full 1:1 cat stature (tall slender legs ~62-76px!)
  // As sit -> 1, hind/front legs smoothly tuck under the seated hips instead of turning ghostly translucent!
  const hipY = lerp(-74 - arch * 16, -28, sit);
  const shoulderY = lerp(-70 - arch * 4, -30, sit);

  // Symmetric convergence when profile -> 0 (0.0px jump on Stage 4 flip!)
  const hindTopX = lerp(-18, -38, profile) * (1 - sit * 0.45);
  const frontTopX = lerp(18, 30, profile) * (1 - sit * 0.45);

  // Natural non-vertical feline stance offsets (eliminates "straight bench legs"!)
  const natHindSpread = 7 * profile;
  const natFrontSpread = 6 * profile;

  const farHindFootX = lerp(-20, -45 - natHindSpread - brace * 14, profile) + strideA * 0.9 * profile;
  const farHindFootY = -2 - liftA;
  const nearHindFootX = lerp(-14, -31 - natHindSpread * 0.5 - brace * 10, profile) + strideB * 0.95 * profile;
  const nearHindFootY = 0 - liftB;

  const farFrontFootX = lerp(14, 24 + natFrontSpread * 0.4 + brace * 11, profile) + strideB * 0.95 * profile;
  const farFrontFootY = -2 - liftB;
  const nearFrontFootX = lerp(20, 36 + natFrontSpread + brace * 15, profile) + strideA * 0.95 * profile;
  const nearFrontFootY = 0 - liftA;

  // 1. Tail (strictly centered at x=0 when profile===0 & sit===0 for 0px turnaround symmetry!)
  const tailBaseX = lerp(0, -48, profile) + sit * 44 * (1 - profile);
  const tailBaseY = lerp(-86 - arch * 20, -24, sit);
  drawFelineTail(ctx, pal, tailBaseX, tailBaseY, arch, pose.tailLift, pose.tailSway, profile, sit);

  // 2. Far-side two legs (tuck smoothly behind seated body when sit -> 1)
  const standLegAlpha = clamp(1 - sit * 1.8, 0, 1);
  if (standLegAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha *= standLegAlpha;
    const farHindColor = profile < 0.15 ? (pal.isSiamese ? pal.arm : pal.fur) : (pal.isSiamese ? pal.armFar : pal.furFar);
    const farFrontColor = profile < 0.15 ? pal.arm : pal.armFar;
    drawFelineLeg(ctx, {
      kind: 'hind',
      topX: hindTopX - 3 * profile,
      topY: hipY,
      footX: farHindFootX,
      footY: farHindFootY,
      isFar: profile >= 0.15,
      blendIntoTorso: false,
      torsoFurColor: pal.fur,
      legColor: farHindColor,
      pawColor: profile < 0.15 ? pal.paw : pal.pawFar,
      outline: pal.outline,
      isDark: pal.isDark,
      isTabby: pal.isTabby,
      isSiamese: pal.isSiamese,
      stripeColor: pal.stripe,
      liftAmt: liftA,
      arch,
      profile,
    });
    drawFelineLeg(ctx, {
      kind: 'front',
      topX: frontTopX - 3 * profile,
      topY: shoulderY,
      footX: farFrontFootX,
      footY: farFrontFootY,
      isFar: profile >= 0.15,
      blendIntoTorso: false,
      torsoFurColor: pal.fur,
      legColor: farFrontColor,
      pawColor: profile < 0.15 ? pal.paw : pal.pawFar,
      outline: pal.outline,
      isDark: pal.isDark,
      isTabby: pal.isTabby,
      isSiamese: pal.isSiamese,
      stripeColor: pal.stripe,
      liftAmt: liftB,
      arch,
      profile,
    });
    ctx.restore();
  }

  // 3. Head target coordinates (computed before torso so neck-shoulder seamlessly integrates into torso — ZERO unstroked neck patch!)
  const sideHeadRx = 41 * headScaleW;
  const sideHeadRy = 35;
  const frontHeadRx = 55 * headScaleW;
  const frontHeadRy = 42;

  const headRx = lerp(lerp(42 * headScaleW, sideHeadRx, profile), frontHeadRx, sit);
  const headRy = lerp(lerp(36, sideHeadRy, profile), frontHeadRy, sit);

  const standHeadX = lerp(0, 46, profile) + headDrop * 4 * profile;
  const standHeadY = lerp(-136, -130, profile) + headDrop * 48;
  const headX = lerp(standHeadX, 0, sit);
  const headY = lerp(standHeadY, frontHeadRelY, sit);
  const headPitch = pose.headTilt * (1 - sit * 0.5);

  // 4. Unified Elastic Torso (Standing Quadruped <-> Broad High Arch <-> Upright Pear Seated Cat!)
  const rumpX = lerp(-24, -52, profile);
  const rumpY = -88 - arch * 18;
  const backPeakX = lerp(0, -6, profile);
  const backPeakY = (-114 - arch * 44) * chub;
  const shoulderTopX = lerp(24, 38, profile);
  const shoulderTopY = -106 + headDrop * 20 - arch * 2;
  const chestFrontX = lerp(26, 46, profile);
  const chestFrontY = -74 + headDrop * 14;
  const bellyMidX = lerp(0, -2, profile);
  const bellyMidY = -58 - arch * 28;
  const rearBellyX = lerp(-22, -42, profile);
  const rearBellyY = -62 - arch * 12;

  // Seated pear-shaped torso coordinates matching front-facing BODY_SLICES 1:1 (grounded flush at y = 0!)
  const sitNeckY = frontHeadRelY + 24;
  const sitHipHW = 72 * chub;
  const sitNeckHW = 53;

  const traceTorso = () => {
    if (sit > 0.01) {
      // Smooth continuous morph between standing quadruped torso and plump grounded pear-seated torso!
      const pRumpX = lerp(rumpX, -sitHipHW * 0.86, sit);
      const pRumpY = lerp(rumpY, -1, sit);
      const pLeftMidX = lerp(rumpX - 3 * profile, -sitHipHW * 1.04, sit);
      const pLeftMidY = lerp(backPeakY - 4, lerp(sitNeckY, -4, 0.62), sit);
      const pTopLeftX = lerp(backPeakX + 24 * profile, -sitNeckHW, sit);
      const pTopLeftY = lerp(backPeakY - 8, sitNeckY, sit);
      const pShoulderX = lerp(shoulderTopX, sitNeckHW, sit);
      const pShoulderY = lerp(shoulderTopY, sitNeckY, sit);
      const pRightMidX = lerp(chestFrontX + 6 * profile, sitHipHW * 1.04, sit);
      const pRightMidY = lerp(shoulderTopY + 14, lerp(sitNeckY, -4, 0.62), sit);
      const pChestX = lerp(chestFrontX, sitHipHW * 0.86, sit);
      const pChestY = lerp(chestFrontY, -1, sit);
      const pBellyX = lerp(bellyMidX, 0, sit);
      const pBellyY = lerp(bellyMidY, 2, sit);

      ctx.beginPath();
      ctx.moveTo(pRumpX, pRumpY);
      ctx.bezierCurveTo(pLeftMidX, pLeftMidY, pTopLeftX, pTopLeftY, pShoulderX, pShoulderY);
      ctx.quadraticCurveTo(pRightMidX, pRightMidY, pChestX, pChestY);
      ctx.quadraticCurveTo(pBellyX, pBellyY, pRumpX, pRumpY);
      ctx.closePath();
      return;
    }

    // Pure standing / walking / high-arch feline torso (broad rounded arch peak, integrated neck-shoulder!)
    ctx.beginPath();
    ctx.moveTo(rumpX, rumpY);
    // Broad rounded high-arched spine curve sweeping smoothly into neck base
    ctx.bezierCurveTo(
      rumpX - 4 * profile,
      backPeakY - 6,
      backPeakX + 32 * profile,
      backPeakY - 10,
      shoulderTopX,
      shoulderTopY,
    );
    // Integrated front shoulder & throat curve connecting cleanly beneath lowered head (NO separate unstroked neck oval!)
    ctx.quadraticCurveTo(
      chestFrontX + 8 * profile,
      shoulderTopY + 14,
      chestFrontX,
      chestFrontY,
    );
    // High tucked defensive belly arch
    ctx.bezierCurveTo(
      chestFrontX - 10 * profile,
      bellyMidY + 5,
      bellyMidX + 14 * profile,
      bellyMidY - 5,
      rearBellyX,
      rearBellyY,
    );
    ctx.quadraticCurveTo(rumpX - 5 * profile, rearBellyY - 5, rumpX, rumpY);
    ctx.closePath();
  };

  ctx.save();
  traceTorso();
  ctx.fillStyle = pal.fur;
  ctx.fill();

  // Breed coat markings clipped cleanly inside torso
  ctx.save();
  ctx.clip();

  if (pal.flank) {
    ctx.fillStyle = pal.flank;
    ctx.beginPath();
    ctx.ellipse(
      backPeakX,
      lerp(lerp(backPeakY + 26, backPeakY + 42, arch), -76, sit),
      lerp(48 * standSpanX, 58, sit),
      26 + arch * 5,
      -0.05 * profile,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  if (pal.isCalico) {
    if (pal.mask) {
      ctx.fillStyle = pal.mask;
      ctx.beginPath();
      ctx.ellipse(-20 * standSpanX, backPeakY + 30, 28 * standSpanX + 8, 24, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pal.calicoPatch) {
      ctx.fillStyle = pal.calicoPatch;
      ctx.beginPath();
      ctx.ellipse(14 * standSpanX, backPeakY + 34, 24 * standSpanX + 8, 22, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pal.calicoPatch) {
    ctx.fillStyle = pal.calicoPatch;
    ctx.beginPath();
    ctx.ellipse(-16 * standSpanX, backPeakY + 32, 26 * standSpanX + 6, 21, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  if (pal.bellyBib) {
    ctx.fillStyle = pal.bellyBib;
    ctx.beginPath();
    ctx.ellipse(
      lerp(chestFrontX - 7 * profile, 0, sit),
      lerp(chestFrontY + 8, -74, sit),
      lerp(21 * standSpanX + 4, 34, sit),
      lerp(24, 58, sit),
      0.22 * profile * (1 - sit),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    if ((pal.isTuxedo || pal.isTabby) && sit < 0.6) {
      ctx.beginPath();
      ctx.ellipse(bellyMidX + 8 * profile, bellyMidY + 6, 28 * standSpanX, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (pal.stripe) {
    ctx.strokeStyle = pal.stripe;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    for (const frac of [-0.62, -0.26, 0.12, 0.46]) {
      const sx = frac * 42 * standSpanX;
      const topStripY = lerp(backPeakY + 6, shoulderTopY + 6, clamp((frac + 0.62) / 1.2, 0, 1));
      ctx.beginPath();
      ctx.moveTo(sx, topStripY - 4);
      ctx.quadraticCurveTo(sx - 5 * profile, topStripY + 18, sx - 2 * profile, topStripY + 34);
      ctx.stroke();
    }
  }

  for (const spot of resolved.spots ?? []) {
    if (spot.part !== 'body') continue;
    ctx.save();
    ctx.fillStyle = spot.color;
    ctx.globalAlpha = (spot.opacity ?? 0.85) * pose.opacity;
    ctx.beginPath();
    ctx.ellipse(
      spot.x * 40 * standSpanX,
      -76 - arch * 14 + spot.y * 24,
      Math.max(4, spot.rx * 0.72 * standSpanX),
      Math.max(4, spot.ry * 0.72),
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
  ctx.lineWidth = 2.15;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Warm rim highlight along arched spine for dark cats
  if (pal.isDark && sit < 0.5) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 240, 226, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(rumpX + 5 * profile, rumpY - 2);
    ctx.bezierCurveTo(
      rumpX + 3 * profile,
      backPeakY - 1,
      backPeakX + 28 * profile,
      backPeakY - 5,
      shoulderTopX - 2 * profile,
      shoulderTopY + 2,
    );
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 5. Near-side legs (tuck cleanly away as seated body expands — zero ghostly semi-transparent leg lines!)
  const nearLegAlpha = clamp(1 - Math.max(0, sit - 0.12) * 2.4, 0, 1);
  if (nearLegAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha *= nearLegAlpha;
    drawFelineLeg(ctx, {
      kind: 'hind',
      topX: hindTopX + 4 * profile,
      topY: hipY + 2,
      footX: nearHindFootX,
      footY: nearHindFootY,
      isFar: false,
      blendIntoTorso: true,
      torsoFurColor: pal.fur,
      legColor: pal.isSiamese ? pal.arm : pal.fur,
      pawColor: pal.paw,
      outline: pal.outline,
      isDark: pal.isDark,
      isTabby: pal.isTabby,
      isSiamese: pal.isSiamese,
      stripeColor: pal.stripe,
      liftAmt: liftB,
      arch,
      profile,
    });
    drawFelineLeg(ctx, {
      kind: 'front',
      topX: frontTopX + 4 * profile,
      topY: shoulderY + 2,
      footX: nearFrontFootX,
      footY: nearFrontFootY,
      isFar: false,
      blendIntoTorso: true,
      torsoFurColor: pal.fur,
      legColor: pal.arm,
      pawColor: pal.paw,
      outline: pal.outline,
      isDark: pal.isDark,
      isTabby: pal.isTabby,
      isSiamese: pal.isSiamese,
      stripeColor: pal.stripe,
      liftAmt: liftA,
      arch,
      profile,
    });
    ctx.restore();
  }

  // Seated front paws emerge smoothly grounded flush on keyboard top edge as sit -> 1
  if (sit > 0.25) {
    const pawAlpha = clamp((sit - 0.25) / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha *= pawAlpha;
    ctx.fillStyle = pal.paw;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 2.0;
    for (const px of [-24, 24]) {
      ctx.beginPath();
      ctx.ellipse(px, -3, 13.5, 8.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6. Sculpted Feline Head (1:1 matched scale, BOTH ears flatten back together during duel!)
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(headPitch);

  const drawEar = (isFarEar: boolean) => {
    const symOffset = lerp(22, 33, sit);
    const earBaseX = isFarEar
      ? lerp(symOffset, 12, profile)
      : lerp(-symOffset, -13, profile);
    const earBaseY = -headRy * lerp(0.76, 0.72, profile);
    // BOTH ears flatten back symmetrically together during duel (no more sticking-up far ear!)
    const calmTilt = isFarEar ? lerp(0.24, 0.14, profile) : lerp(-0.24, -0.14, profile);
    const baseTilt = calmTilt * (1 - pose.earFlat * 0.92);
    const flatRot = pose.earFlat > 0.02 ? -0.84 * pose.earFlat * profile : 0;
    const droopRot = pose.earDroop > 0.02 ? -0.3 * pose.earDroop * profile : 0;
    const earRot = baseTilt + flatRot + droopRot;
    const earHScale = 1 - 0.34 * pose.earFlat - 0.1 * pose.earDroop;
    const earScale = lerp(1.16, 1.32, sit);

    ctx.save();
    ctx.translate(earBaseX, earBaseY);
    ctx.rotate(earRot);
    ctx.scale(earScale, Math.max(0.54, earHScale) * earScale);
    const grad = ctx.createLinearGradient(0, -21, 0, 7);
    grad.addColorStop(0, pal.earTip);
    grad.addColorStop(1, isFarEar && profile > 0.2 ? pal.earOuterFar : pal.earOuter);
    ctx.fillStyle = grad;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-10.5, 7);
    ctx.quadraticCurveTo(-5, -8, -0.5, -20.5);
    ctx.quadraticCurveTo(5.5, -8, 10.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.earInner;
    ctx.beginPath();
    ctx.moveTo(-5.2, 4.5);
    ctx.quadraticCurveTo(-2, -5.5, -0.2, -12.5);
    ctx.quadraticCurveTo(2.6, -5.5, 5.2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Far ear drawn before head contour
  drawEar(true);

  const muzzlePush = 4.2 * profile * (1 - sit);
  const traceHead = () => {
    ctx.beginPath();
    ctx.moveTo(0, -headRy);
    ctx.bezierCurveTo(
      headRx * 0.72,
      -headRy,
      headRx * 0.98,
      -headRy * 0.42,
      headRx + muzzlePush * 0.55,
      -1,
    );
    ctx.quadraticCurveTo(headRx + muzzlePush, 6.5, headRx * 0.86, headRy * 0.66);
    ctx.bezierCurveTo(headRx * 0.54, headRy * 1.02, -headRx * 0.54, headRy * 1.02, -headRx * 0.88, headRy * 0.58);
    ctx.bezierCurveTo(-headRx * 1.06, headRy * 0.08, -headRx * 0.94, -headRy * 0.95, 0, -headRy);
    ctx.closePath();
  };

  traceHead();
  ctx.fillStyle = pal.fur;
  ctx.fill();

  // Breed facial patterns clipped cleanly inside head
  ctx.save();
  ctx.clip();

  if (pal.isSiamese && pal.mask) {
    ctx.fillStyle = pal.mask;
    ctx.beginPath();
    ctx.ellipse(headRx * (0.4 * profile), 1, headRx * lerp(0.7, 0.64, profile), headRy * 0.66, -0.04 * profile, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.isRagdoll && pal.mask) {
    ctx.fillStyle = pal.mask;
    ctx.beginPath();
    ctx.ellipse(headRx * (0.24 * profile), -4, headRx * 0.74, headRy * 0.64, -0.06 * profile, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf9';
    ctx.beginPath();
    ctx.moveTo(headRx * lerp(0.45, 1.04, profile), 18);
    ctx.lineTo(headRx * lerp(0.0, 0.54, profile), 1);
    ctx.lineTo(headRx * lerp(-0.45, 0.22, profile), 26);
    ctx.closePath();
    ctx.fill();
  } else if (pal.isCalico) {
    if (pal.mask) {
      ctx.fillStyle = pal.mask;
      ctx.beginPath();
      ctx.ellipse(headRx * 0.28, -headRy * 0.56, headRx * 0.62, headRy * 0.52, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pal.calicoPatch) {
      ctx.fillStyle = pal.calicoPatch;
      ctx.beginPath();
      ctx.ellipse(-headRx * 0.42, -headRy * 0.45, headRx * 0.54, headRy * 0.52, -0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pal.isTuxedo && pal.bellyBib) {
    ctx.fillStyle = pal.bellyBib;
    ctx.beginPath();
    ctx.ellipse(headRx * (0.48 * profile), headRy * 0.55, headRx * 0.56, headRy * 0.46, -0.08 * profile, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.mask) {
    ctx.fillStyle = pal.mask;
    ctx.beginPath();
    ctx.ellipse(headRx * (0.3 * profile), -3, headRx * 0.64, headRy * 0.6, -0.06 * profile, 0, Math.PI * 2);
    ctx.fill();
  }

  if (pal.isTabby) {
    if (pal.bellyBib) {
      ctx.fillStyle = pal.bellyBib;
      ctx.beginPath();
      ctx.ellipse(headRx * (0.64 * profile), 11, 16, 12.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (pal.stripe) {
      ctx.strokeStyle = pal.stripe;
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      for (const offset of [-9, 0, 9]) {
        ctx.beginPath();
        ctx.moveTo(offset * 0.8 + 4 * profile, -headRy + 3);
        ctx.lineTo(offset * 0.45 + 8 * profile, -headRy + 16);
        ctx.stroke();
      }
      if (profile > 0.2) {
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-7, 6);
        ctx.lineTo(7, 8);
        ctx.moveTo(-6, 13);
        ctx.lineTo(6, 14.5);
        ctx.stroke();
      }
    }
  }

  for (const spot of resolved.spots ?? []) {
    if (spot.part !== 'head') continue;
    ctx.save();
    ctx.fillStyle = spot.color;
    ctx.globalAlpha = (spot.opacity ?? 0.85) * pose.opacity;
    ctx.beginPath();
    ctx.ellipse(
      spot.x * headRx * 0.7,
      spot.y * headRy * 0.7,
      Math.max(4, spot.rx * 0.6),
      Math.max(4, spot.ry * 0.6),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }
  ctx.restore(); // end head clip

  traceHead();
  ctx.strokeStyle = pal.outline;
  ctx.lineWidth = 2.15;
  ctx.lineJoin = 'round';
  ctx.stroke();

  if (pal.isRagdoll && profile > 0.25) {
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.74, 7);
    ctx.quadraticCurveTo(-headRx * 1.02, 13, -headRx * 0.86, 17);
    ctx.quadraticCurveTo(-headRx * 0.96, 21.5, -headRx * 0.56, 22);
    ctx.stroke();
  }

  if (pal.isDark) {
    ctx.strokeStyle = 'rgba(244, 240, 226, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, headRy - 1.5, -Math.PI * 0.85, -Math.PI * 0.14);
    ctx.stroke();
  }

  // Near ear drawn cleanly over crown edge
  drawEar(false);

  // Expressive feline eyes — 100% left-right symmetric when profile === 0!
  const drawFelineEye = (ex: number, ey: number, scaleX: number, scaleY: number) => {
    ctx.save();
    ctx.translate(ex, ey);
    ctx.scale(scaleX, scaleY);

    if (pose.shockEye > 0.25) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.pupil;
      ctx.beginPath();
      ctx.arc(1.8 * profile, 0, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const eyeRx = lerp(10.2, 8.8, profile);
    const eyeRy = lerp(9.8, 8.2, profile);
    const eyeGrad = ctx.createLinearGradient(0, -eyeRy, 0, eyeRy);
    eyeGrad.addColorStop(0, pal.eyeTop);
    eyeGrad.addColorStop(1, pal.eyeBottom);
    ctx.fillStyle = eyeGrad;
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const pupilW = lerp(4.6, 2.7, pose.fierceEye);
    const pupilH = lerp(6.2, 6.4, pose.fierceEye);
    ctx.fillStyle = pal.pupil;
    ctx.beginPath();
    ctx.ellipse(2.0 * profile, 0.3, pupilW, pupilH, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(2.6 * profile + 1.4, -3.0, 2.3, 0, Math.PI * 2);
    ctx.fill();

    if (pose.fierceEye > 0.08) {
      const browDrop = pose.fierceEye * 4.4;
      ctx.fillStyle = pal.isSiamese && pal.mask ? pal.mask : pal.fur;
      ctx.beginPath();
      ctx.moveTo(-eyeRx - 1.5, -eyeRy - 1.5);
      ctx.lineTo(eyeRx + 1.8, -eyeRy - 1.5);
      ctx.lineTo(eyeRx + 1.8, -3.0 + browDrop);
      ctx.lineTo(-eyeRx - 1.5, -7.2 + browDrop * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.outline;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-eyeRx - 1.2, -7.0 + browDrop * 0.35);
      ctx.lineTo(eyeRx + 1.5, -2.8 + browDrop);
      ctx.stroke();
    }
    ctx.restore();
  };

  const frontEyeSpread = lerp(15, 22, sit);
  const nearEyeX = lerp(-frontEyeSpread, headRx * 0.36, profile);
  const eyeY = -2.5;
  drawFelineEye(nearEyeX, eyeY, 1.0, 1.0);

  if (profile < 0.88) {
    const farVis = clamp((0.88 - profile) / 0.45, 0, 1);
    const farEyeX = lerp(frontEyeSpread, headRx * 0.72, profile);
    drawFelineEye(farEyeX, eyeY, lerp(0.55, 1.0, farVis), lerp(0.88, 1.0, farVis));
  }

  // Cute feline nose & COMPACT fierce yowl mouth (tucked cleanly under nose, NEVER protruding/kissing!)
  const noseX = lerp(0, headRx * 0.88, profile);
  const noseY = 6.2;
  ctx.fillStyle = pal.nose;
  ctx.beginPath();
  ctx.moveTo(noseX - 3.6, noseY - 1.3);
  ctx.lineTo(noseX + 3.6, noseY - 1.3);
  ctx.lineTo(noseX, noseY + 3.0);
  ctx.closePath();
  ctx.fill();

  const mouthOpen = clamp(pose.mouthOpen, 0, 1);
  if (mouthOpen > 0.14 && profile > 0.35) {
    // Compact feline hiss/yowl triangle tucked cleanly back under the muzzle (NO big kissing red O-lips!)
    ctx.save();
    ctx.translate(noseX - 6.5 * profile, noseY + 5.2);
    const mw = 3.8 + mouthOpen * 1.4;
    const mh = 1.8 + mouthOpen * 3.2;
    ctx.fillStyle = '#6E2D3B';
    ctx.strokeStyle = pal.outline;
    ctx.lineWidth = 1.45;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-mw, -0.5);
    ctx.lineTo(mw * 0.85, -0.5);
    ctx.quadraticCurveTo(mw * 0.25, mh * 1.45, -mw * 0.35, mh * 1.1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tiny cute fang glint on upper edge
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.moveTo(mw * 0.35, -0.3);
    ctx.lineTo(mw * 0.65, -0.3);
    ctx.lineTo(mw * 0.5, 1.6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else {
    ctx.strokeStyle = pal.isDark ? 'rgba(218, 222, 232, 0.52)' : pal.outline;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    if (profile < 0.2) {
      // Classic symmetric 'w' mouth for front-facing views
      ctx.beginPath();
      ctx.moveTo(noseX, noseY + 2.8);
      ctx.quadraticCurveTo(noseX - 4, noseY + 7.2, noseX - 8, noseY + 5.2);
      ctx.moveTo(noseX, noseY + 2.8);
      ctx.quadraticCurveTo(noseX + 4, noseY + 7.2, noseX + 8, noseY + 5.2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(noseX - 0.5, noseY + 2.8);
      ctx.quadraticCurveTo(noseX - 4.0, noseY + 7.2, noseX - 8.2, noseY + 5.5);
      ctx.stroke();
    }
  }

  // Delicate whiskers (symmetric left & right when profile < 0.2)
  ctx.strokeStyle = pal.whisker;
  ctx.lineWidth = 1.3;
  ctx.lineCap = 'round';
  for (const [wy, dy] of [
    [6.5, -1.0],
    [10.5, 0.6],
    [14.5, 2.0],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(headRx * 0.56, wy);
    ctx.lineTo(headRx * 0.96 + 3, wy + dy);
    ctx.stroke();
    if (profile < 0.35) {
      const symAlpha = clamp((0.35 - profile) / 0.35, 0, 1);
      ctx.save();
      ctx.globalAlpha *= symAlpha;
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.56, wy);
      ctx.lineTo(-headRx * 0.96 - 3, wy + dy);
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore(); // end head transform

  // 7. Category-authentic wardrobe accessories snugly following head & throat
  drawSideOr34Accessories(
    ctx,
    accessories,
    pal,
    headX,
    headY,
    headRx,
    headRy,
    headPitch,
    profile,
    headDrop,
    elapsed,
  );

  ctx.restore();
}

/**
 * Refined, restrained comic tension lines above the forehead clash zone (3 crisp short ticks,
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
    [-12, -6, -18, -16],
    [0, -10, 0, -21],
    [12, -6, 18, -16],
  ];

  for (const [x1, y1, x2, y2] of ticks) {
    const sx1 = x1 * pulse;
    const sy1 = y1 * pulse;
    const sx2 = x2 * pulse;
    const sy2 = y2 * pulse;

    ctx.strokeStyle = 'rgba(36, 37, 55, 0.72)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();

    ctx.strokeStyle = '#FFF7DE';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();
  }

  ctx.restore();
}
