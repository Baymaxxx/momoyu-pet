export interface Desktop2DViewportParams {
  canvasWidth: number;
  canvasHeight: number;
  stageCssWidth: number;
  logicalWidth: number;
  logicalHeight: number;
  renderScale: number;
}

export interface Desktop2DViewportTransform {
  offsetX: number;
  offsetY: number;
  uniformScale: number;
}

/**
 * Pure desktop 2D viewport transform helper (#177).
 *
 * Uses the stage container's CSS width (`#pet-stage` / `canvas.parentElement.clientWidth`)
 * rather than `window.innerWidth` so horizontal AI bubble aprons widening the native window
 * beyond `#pet-stage` never distort `dpr = cw / cssW` or shrink the pet and keyboard.
 */
export function computeDesktop2DViewportTransform(
  params: Desktop2DViewportParams,
): Desktop2DViewportTransform {
  const cw = params.canvasWidth;
  const ch = params.canvasHeight;
  const cssW = Math.max(1, params.stageCssWidth);
  const dpr = cw / cssW;
  const fitScale = Math.min(cw / params.logicalWidth, ch / params.logicalHeight);
  const uniformScale = Math.min(fitScale, params.renderScale * dpr);
  const drawW = params.logicalWidth * uniformScale;
  const drawH = params.logicalHeight * uniformScale;
  return {
    offsetX: cw - drawW,
    offsetY: ch - drawH,
    uniformScale,
  };
}

export interface BodySpotTransformParams {
  spotX: number;
  spotY: number;
  spotRy: number;
  catHeight: number;
  purrShift: number;
  bellySwell: number;
  sampleSpine: (t: number) => { x: number; y: number };
}

export interface BodySpotTransform {
  cx: number;
  cy: number;
  scaleX: number;
  shearX: number;
  scaleY: number;
}

/**
 * Maps a custom 2D body spot `(spot.x, spot.y)` onto the live torso spine (#144).
 *
 * Torso outline slices in `drawCustomCatBody` deform by horizontal shear along
 * `spinePoint(t, breath)` with dynamic width `bellySwell`, NOT rigid rotation around
 * `midTorso (t = 0.70)`. Evaluating the spine at the spot's own vertical parameter `spotT`
 * plus the local spine Jacobian keeps spots bit-for-bit identical at rest while eliminating
 * horizontal lag, vertical hunch/sleep creep, and off-center vertical skew during lean/sway.
 */
export function computeBodySpotTransform(params: BodySpotTransformParams): BodySpotTransform {
  const { spotX, spotY, spotRy, catHeight, purrShift, bellySwell, sampleSpine } = params;
  const safeHeight = Math.max(1, catHeight);
  const rawT = 0.7 + (spotY * 65) / safeHeight;
  const spotT = Math.max(0.38, Math.min(1.0, rawT));
  const overflowY = (rawT - spotT) * safeHeight;

  const sp = sampleSpine(spotT);
  const swellWeight = Math.max(0, Math.min(1, (spotT - 0.38) / (0.47 - 0.38)));
  const scaleX = 1 + (bellySwell - 1) * swellWeight;

  const spanDt = Math.max(0.04, Math.min(0.12, Math.max(2, spotRy) / safeHeight));
  const tUp = Math.max(0.32, spotT - spanDt);
  const tDn = Math.min(1.0, spotT + spanDt);
  const spUp = sampleSpine(tUp);
  const spDn = sampleSpine(tDn);
  const restSpanY = Math.max(1, (tDn - tUp) * safeHeight);
  const liveSpanY = Math.max(1, spDn.y - spUp.y);

  const shearX = (spDn.x - spUp.x) / restSpanY;
  const scaleY = Math.max(0.55, Math.min(1.35, liveSpanY / restSpanY));

  return {
    cx: sp.x + purrShift + spotX * 65 * scaleX + overflowY * shearX,
    cy: sp.y + overflowY * scaleY,
    scaleX,
    shearX,
    scaleY,
  };
}

export interface Sunglasses2DParams {
  breed: 'ragdoll' | 'black' | 'custom';
  slimFactor: number;
  eyeLiveliness: number;
  faceTurnX: number;
  eyeLookX: number;
  eyeLookY: number;
  eyeScale?: number;
  eyeAspect?: number;
  eyeSpacing?: number;
  eyeOffsetY?: number;
}

export interface SunglassesLens2D {
  side: -1 | 1;
  leftX: number;
  rightX: number;
  width: number;
  topY: number;
  bottomY: number;
  height: number;
  centerX: number;
  centerY: number;
}

export interface Sunglasses2DGeometry {
  anchorX: number;
  anchorY: number;
  eyeCenterY: number;
  eyeHalfSpacing: number;
  eyeRx: number;
  eyeRy: number;
  left: SunglassesLens2D;
  right: SunglassesLens2D;
  bridgeY: number;
  templeY: number;
}

/**
 * Computes head-local 2D sunglasses geometry aligned directly with `drawEyes` / `drawCustomEyes`
 * across built-in Ragdoll, built-in Black Cat, Calico, and custom-sculpted skins.
 */
export function computeWarmSunglasses2DGeometry(
  params: Sunglasses2DParams,
): Sunglasses2DGeometry {
  const slimFactor = Number.isFinite(params.slimFactor) ? params.slimFactor : 0.84;
  const eyeLiveliness = Number.isFinite(params.eyeLiveliness) ? params.eyeLiveliness : 1.25;
  const faceTurnX = Number.isFinite(params.faceTurnX) ? params.faceTurnX : 0;
  const eyeLookX = Number.isFinite(params.eyeLookX) ? params.eyeLookX : 0;
  const eyeLookY = Number.isFinite(params.eyeLookY) ? params.eyeLookY : 0;
  const eScale = params.breed === 'custom' && Number.isFinite(params.eyeScale) ? params.eyeScale! : 1.0;
  const eAspect = params.breed === 'custom' && Number.isFinite(params.eyeAspect) ? params.eyeAspect! : 1.0;
  const eSpacing = params.breed === 'custom' && Number.isFinite(params.eyeSpacing) ? params.eyeSpacing! : 1.0;
  const eOffsetY = params.breed === 'custom' && Number.isFinite(params.eyeOffsetY) ? params.eyeOffsetY! : 0.0;

  const wShift = faceTurnX * 0.72;
  const liveEyeK = Math.max(0, eyeLiveliness - 1.0);
  const faceTurnNorm = Math.max(-1, Math.min(1, faceTurnX / 15));
  const eyeSpaceMul =
    (0.90 + 0.10 * slimFactor) *
    (1 - Math.abs(faceTurnNorm) * 0.045 * Math.min(1.4, liveEyeK * 2.5));
  const socketLeadX = eyeLookX * 2.5 * Math.min(1.5, liveEyeK * 3.0);
  const socketLeadY = eyeLookY * 1.5 * Math.min(1.5, liveEyeK * 3.0);

  const eyeCenterY = -1 + eOffsetY * 11.0;
  const eyeHalfSpacing =
    params.breed === 'ragdoll'
      ? 24.5 * eyeSpaceMul
      : params.breed === 'black'
        ? 22.0 * eyeSpaceMul
        : 23.0 * eSpacing * eyeSpaceMul;
  const eyeRx =
    params.breed === 'ragdoll' ? 17.0 : params.breed === 'black' ? 15.2 : 14.8 * eScale;
  const eyeRy =
    params.breed === 'ragdoll' ? 17.4 : params.breed === 'black' ? 13.6 : 13.4 * eScale * eAspect;

  const anchorX = wShift + socketLeadX * 0.55;
  const anchorY = eyeCenterY + socketLeadY * 0.45;
  const baseLensW = Math.max(30, eyeRx * 2.28);
  const minInnerDist = Math.max(4.6, Math.min(6.2, eyeHalfSpacing * 0.22));

  // Ragdoll's upper eyeliner clips the top of the ellipse (~0.79*ry) while the lower iris reaches +1.0*ry
  const topY =
    params.breed === 'ragdoll'
      ? anchorY - eyeRy * 0.88
      : anchorY - eyeRy * 1.12;
  const bottomY =
    params.breed === 'ragdoll'
      ? anchorY + eyeRy * 1.04
      : anchorY + eyeRy * 1.10;
  const height = bottomY - topY;
  const centerY = (topY + bottomY) * 0.5;

  const buildLens = (side: -1 | 1): SunglassesLens2D => {
    const foreshorten =
      liveEyeK > 0.01 ? 1 + side * (-faceTurnNorm) * 0.055 * Math.min(1.3, liveEyeK * 3.0) : 1;
    const width = baseLensW * foreshorten;
    const innerDist = Math.max(minInnerDist, eyeHalfSpacing - width * 0.485);
    const outerDist = innerDist + width;
    const leftX = side === -1 ? anchorX - outerDist : anchorX + innerDist;
    const rightX = side === -1 ? anchorX - innerDist : anchorX + outerDist;
    return {
      side,
      leftX,
      rightX,
      width,
      topY,
      bottomY,
      height,
      centerX: (leftX + rightX) * 0.5,
      centerY,
    };
  };

  return {
    anchorX,
    anchorY,
    eyeCenterY,
    eyeHalfSpacing,
    eyeRx,
    eyeRy,
    left: buildLens(-1),
    right: buildLens(1),
    bridgeY: topY + height * 0.30,
    templeY: topY + height * 0.22,
  };
}

export interface CanvasBackingSizeParams {
  rectWidth: number;
  rectHeight: number;
  parentWidth: number;
  parentHeight: number;
  windowWidth: number;
  windowHeight: number;
  dpr: number;
  embedded: boolean;
  hasScopedParent: boolean;
}

export interface CanvasBackingSize {
  width: number;
  height: number;
  stageCssWidth: number;
  stageCssHeight: number;
}

/**
 * Resolves exact 1:1 square-pixel canvas backing dimensions from the live rendered box.
 * Returns null when a scoped container (e.g. `#actor`) is temporarily hidden (`display: none`)
 * so we never fall back to portrait `window.innerWidth × window.innerHeight` and stretch the pet.
 */
export function computeSyncedCanvasBackingSize(
  params: CanvasBackingSizeParams,
): CanvasBackingSize | null {
  const safeDpr = Math.max(1, Number.isFinite(params.dpr) ? params.dpr : 1);
  const measuredW = params.embedded
    ? (params.rectWidth >= 2 ? params.rectWidth : 420)
    : (params.rectWidth >= 2 ? params.rectWidth : params.parentWidth);
  const measuredH = params.embedded
    ? (params.rectHeight >= 2 ? params.rectHeight : 440)
    : (params.rectHeight >= 2 ? params.rectHeight : params.parentHeight);

  if (!params.embedded && params.hasScopedParent && (measuredW < 2 || measuredH < 2)) {
    return null;
  }

  const cssW = Math.max(1, measuredW >= 2 ? measuredW : params.windowWidth || 420);
  const cssH = Math.max(1, measuredH >= 2 ? measuredH : params.windowHeight || 440);
  return {
    width: Math.max(1, Math.round(cssW * safeDpr)),
    height: Math.max(1, Math.round(cssH * safeDpr)),
    stageCssWidth: cssW,
    stageCssHeight: cssH,
  };
}
