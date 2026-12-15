export interface CatSpot {
  part: 'head' | 'body' | 'leftArm' | 'rightArm';
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation?: number;
  color: string;
  opacity?: number;
}

export type CatPattern = 'solid' | 'bicolor' | 'tuxedo' | 'tabby' | 'calico' | 'siamese' | 'shaded';
export type CatFaceShape = 'round' | 'square' | 'wide' | 'fox' | 'oval' | 'yuumi';
export type CatTailStyle = 'classic' | 'plume';
export type CatEyeCatchlightStyle = 'none' | 'single' | 'double' | 'star';
export type CatEarShape = 'cat' | 'round' | 'tall' | 'small' | 'wide' | 'folded' | 'floppy' | 'none';
export type CatPupilShape = 'oval' | 'round' | 'slit' | 'dot' | 'star';
export type CatNoseShape = 'cat' | 'round' | 'wide' | 'small' | 'none';
export type CatMouthShape = 'w' | 'smile' | 'flat' | 'blep' | 'none';
export type CatEyebrowStyle = 'none' | 'soft' | 'thick' | 'angry' | 'worried';

export interface CatContourResolved {
  faceShape: CatFaceShape;
  headWidth: number;
  jawSquareness: number;
  earShape: CatEarShape;
  earScale: number;
  earSpacing: number;
  earTilt: number;
  eyeSquint: number;
  eyeScale: number;
  eyeAspect: number;
  eyeSpacing: number;
  eyeOffsetY: number;
  eyeTilt: number;
  pupilShape: CatPupilShape;
  pupilScale: number;
  noseShape: CatNoseShape;
  noseScale: number;
  noseOffsetY: number;
  mouthShape: CatMouthShape;
  mouthScale: number;
  mouthOffsetY: number;
  whiskerLength: number;
  eyebrowStyle: CatEyebrowStyle;
  blushAlways: boolean;
  blushScale: number;
  bodyChubbiness: number;
}

export interface CatSkinConfig {
  id: string;
  name: string;
  emoji?: string;
  builtin?: boolean;

  furColor: string;
  furSecondaryColor?: string;
  outlineColor?: string;
  legLineColor?: string;

  pattern?: CatPattern;
  maskColor?: string;
  foreheadBridgeColor?: string;
  flankColor?: string;
  bellyBibColor?: string;
  stripeColor?: string;
  calicoPatchColor?: string;

  earOuterColor?: string;
  earTipColor?: string;
  earInnerColor?: string;
  earTuftColor?: string;

  tailColor?: string;
  tailTipColor?: string;
  tailFluffy?: boolean;
  tailStripes?: boolean;
  tailGradient?: boolean;
  tailHidden?: boolean;
  tailStyle?: CatTailStyle;

  eyeColorTop: string;
  eyeColorBottom?: string;
  pupilColor?: string;
  eyeCatchlight?: boolean;
  eyeCatchlightStyle?: CatEyeCatchlightStyle;
  eyeEyeliner?: boolean;
  eyeRimColor?: string;
  squintColor?: string;
  squintGlowColor?: string;
  noseColor?: string;
  mouthColor?: string;
  blushColor?: string;
  whiskerColor?: string;

  armColor?: string;
  pawColor?: string;
  pawOutlineColor?: string;
  armCreaseColor?: string;

  accentColor?: string;
  accentSideColor?: string;

  // Optional contour & full facial sculpting overrides (v5.1.3+)
  faceShape?: CatFaceShape;
  headWidth?: number;
  jawSquareness?: number;
  earShape?: CatEarShape;
  earScale?: number;
  earSpacing?: number;
  earTilt?: number;
  eyeSquint?: number;
  eyeScale?: number;
  eyeAspect?: number;
  eyeSpacing?: number;
  eyeOffsetY?: number;
  eyeTilt?: number;
  pupilShape?: CatPupilShape;
  pupilScale?: number;
  rightEyeColorTop?: string;
  rightEyeColorBottom?: string;
  noseShape?: CatNoseShape;
  noseScale?: number;
  noseOffsetY?: number;
  mouthShape?: CatMouthShape;
  mouthScale?: number;
  mouthOffsetY?: number;
  whiskerLength?: number;
  eyebrowStyle?: CatEyebrowStyle;
  eyebrowColor?: string;
  blushAlways?: boolean;
  blushScale?: number;
  bodyChubbiness?: number;

  spots?: CatSpot[];
}

export interface ResolvedSkin {
  id: string;
  name: string;
  isDarkBase: boolean;
  furColor: string;
  furSecondaryColor: string;
  outlineColor: string | null;
  legLineColor: string;
  pattern: CatPattern;
  maskColor: string | null;
  foreheadBridgeColor: string | null;
  flankColor: string | null;
  bellyBibColor: string | null;
  stripeColor: string | null;
  calicoPatchColor: string | null;
  earOuterColor: string;
  earTipColor: string | null;
  earInnerColor: string | null;
  earTuftColor: string | null;
  tailColor: string;
  tailTipColor: string;
  tailFluffy: boolean;
  tailStripes: boolean;
  tailGradient: boolean;
  tailCalicoBands: boolean;
  tailHidden: boolean;
  tailStyle: CatTailStyle;
  eyeColorTop: string;
  eyeColorBottom: string;
  rightEyeColorTop: string;
  rightEyeColorBottom: string;
  pupilColor: string;
  eyeCatchlight: boolean;
  eyeCatchlightStyle: CatEyeCatchlightStyle;
  eyeEyeliner: boolean;
  eyeRimColor: string | null;
  squintColor: string;
  squintGlowColor: string | null;
  noseColor: string | null;
  mouthColor: string | null;
  blushColor: string | null;
  whiskerColor: string;
  eyebrowColor: string;
  armColor: string;
  pawColor: string;
  pawOutlineColor: string | null;
  armCreaseColor: string | null;
  accentColor: string;
  accentSideColor: string;
  contour: CatContourResolved;
  spots: CatSpot[];
}

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function getDefaultHeadWidthForFaceShape(faceShape: CatFaceShape): number {
  switch (faceShape) {
    case 'yuumi':
      return 1.01;
    case 'fox':
      return 0.98;
    case 'oval':
      return 0.93;
    case 'square':
      return 1.04;
    case 'wide':
      return 1.16;
    case 'round':
    default:
      return 1.0;
  }
}

export function getDefaultJawSquarenessForFaceShape(faceShape: CatFaceShape): number {
  return faceShape === 'square' ? 0.72 : 0.0;
}

export function getChubbyHeadWidthFactor(bodyChubbiness = 1.0): number {
  if (bodyChubbiness <= 0.88) return 0.96;
  if (bodyChubbiness <= 1.04) return 1.0;
  if (bodyChubbiness <= 1.16) return 1.04;
  return 1.08;
}

export function computeStudioHeadWidth(
  faceShape: CatFaceShape,
  bodyChubbiness = 1.0,
): number {
  const base = getDefaultHeadWidthForFaceShape(faceShape);
  const factor = getChubbyHeadWidthFactor(bodyChubbiness);
  return Math.round(clampNum(base * factor, 0.78, 1.32) * 1000) / 1000;
}

export function resolveCatContour(raw?: Partial<CatSkinConfig> | null): CatContourResolved {
  const fsRaw = (raw?.faceShape || 'round').toLowerCase();
  const faceShape: CatFaceShape =
    fsRaw === 'square' || fsRaw === 'wide' || fsRaw === 'fox' || fsRaw === 'oval' || fsRaw === 'yuumi'
      ? fsRaw
      : 'round';

  const esRaw = (raw?.earShape || 'cat').toLowerCase();
  const earShape: CatEarShape =
    esRaw === 'round' ||
    esRaw === 'tall' ||
    esRaw === 'small' ||
    esRaw === 'wide' ||
    esRaw === 'folded' ||
    esRaw === 'floppy' ||
    esRaw === 'none'
      ? esRaw
      : 'cat';

  const psRaw = (raw?.pupilShape || 'oval').toLowerCase();
  const pupilShape: CatPupilShape =
    psRaw === 'round' || psRaw === 'slit' || psRaw === 'dot' || psRaw === 'star'
      ? psRaw
      : 'oval';

  const nsRaw = (raw?.noseShape || 'cat').toLowerCase();
  const noseShape: CatNoseShape =
    nsRaw === 'round' || nsRaw === 'wide' || nsRaw === 'small' || nsRaw === 'none'
      ? nsRaw
      : 'cat';

  const msRaw = (raw?.mouthShape || 'w').toLowerCase();
  const mouthShape: CatMouthShape =
    msRaw === 'smile' || msRaw === 'flat' || msRaw === 'blep' || msRaw === 'none'
      ? msRaw
      : 'w';

  const ebRaw = (raw?.eyebrowStyle || 'none').toLowerCase();
  const eyebrowStyle: CatEyebrowStyle =
    ebRaw === 'soft' || ebRaw === 'thick' || ebRaw === 'angry' || ebRaw === 'worried'
      ? ebRaw
      : 'none';

  const numOr = (val: number | undefined, lo: number, hi: number, fallback: number): number =>
    typeof val === 'number' && Number.isFinite(val) ? clampNum(val, lo, hi) : fallback;

  const defaultHeadWidth = getDefaultHeadWidthForFaceShape(faceShape);

  const defaultJawSquareness = getDefaultJawSquarenessForFaceShape(faceShape);

  return {
    faceShape,
    headWidth: numOr(raw?.headWidth, 0.78, 1.32, defaultHeadWidth),
    jawSquareness: numOr(raw?.jawSquareness, 0.0, 1.0, defaultJawSquareness),
    earShape,
    earScale: numOr(raw?.earScale, 0.55, 1.55, 1.0),
    earSpacing: numOr(raw?.earSpacing, 0.70, 1.35, 1.0),
    earTilt: numOr(raw?.earTilt, -0.45, 0.65, 0.0),
    eyeSquint: numOr(raw?.eyeSquint, 0.0, 0.75, 0.0),
    eyeScale: numOr(raw?.eyeScale, 0.55, 1.45, 1.0),
    eyeAspect: numOr(raw?.eyeAspect, 0.60, 1.40, 1.0),
    eyeSpacing: numOr(raw?.eyeSpacing, 0.72, 1.35, 1.0),
    eyeOffsetY: numOr(raw?.eyeOffsetY, -1.0, 1.0, 0.0),
    eyeTilt: numOr(raw?.eyeTilt, -0.50, 0.50, 0.0),
    pupilShape,
    pupilScale: numOr(raw?.pupilScale, 0.40, 1.45, 1.0),
    noseShape,
    noseScale: numOr(raw?.noseScale, 0.50, 1.80, 1.0),
    noseOffsetY: numOr(raw?.noseOffsetY, -1.0, 1.0, 0.0),
    mouthShape,
    mouthScale: numOr(raw?.mouthScale, 0.55, 1.70, 1.0),
    mouthOffsetY: numOr(raw?.mouthOffsetY, -1.0, 1.0, 0.0),
    whiskerLength: numOr(raw?.whiskerLength, 0.0, 1.60, 1.0),
    eyebrowStyle,
    blushAlways: Boolean(raw?.blushAlways),
    blushScale: numOr(raw?.blushScale, 0.50, 1.60, 1.0),
    bodyChubbiness: numOr(raw?.bodyChubbiness, 0.80, 1.25, 1.0),
  };
}

function parseHexLuminance(hex: string): number {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return 0.5;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function isLightColor(hex: string): boolean {
  return parseHexLuminance(hex) > 0.48;
}

export function resolveEyeCatchlightStyle(
  raw?: Partial<CatSkinConfig> | null,
  darkBase?: boolean,
): CatEyeCatchlightStyle {
  const style = raw?.eyeCatchlightStyle;
  if (style === 'none' || style === 'single' || style === 'double' || style === 'star') {
    return style;
  }
  if (typeof raw?.pupilShape === 'string' && (raw.pupilShape as string).toLowerCase() === 'star') {
    return 'star';
  }
  if (raw?.eyeCatchlight === false) return 'none';
  if (raw?.eyeCatchlight === true) return 'double';
  const isDark = darkBase ?? (raw?.furColor ? !isLightColor(raw.furColor) : false);
  return isDark ? 'none' : 'double';
}

export function resolveCustomSkin(raw: CatSkinConfig): ResolvedSkin {
  const fur = raw.furColor || '#f2a452';
  const darkBase = !isLightColor(fur);
  const pattern: CatPattern = raw.pattern || 'solid';
  const defaultOutline = darkBase ? null : '#524840';
  const outlineColor = raw.outlineColor !== undefined ? (raw.outlineColor || null) : defaultOutline;
  const pawColor = raw.pawColor || (pattern === 'tuxedo' ? '#faf9f5' : fur);
  const armColor = raw.armColor || fur;
  const pawIsLight = isLightColor(pawColor);
  const eyeCatchlightStyle = resolveEyeCatchlightStyle(raw, darkBase);
  const eyeCatchlight = eyeCatchlightStyle !== 'none';
  const calicoOrange = raw.maskColor || '#ea9446';
  const calicoDark = raw.calicoPatchColor || '#3a3533';
  const rawTail = raw.tailColor?.trim().toLowerCase() || '';
  const rawTailTip = raw.tailTipColor?.trim().toLowerCase() || '';
  const tailStripes = raw.tailStripes !== undefined ? Boolean(raw.tailStripes) : pattern === 'tabby';
  const tailGradient =
    raw.tailGradient !== undefined
      ? Boolean(raw.tailGradient)
      : pattern === 'bicolor' || pattern === 'siamese';
  const tailCalicoBands =
    pattern === 'calico' &&
    !tailStripes &&
    !tailGradient &&
    ((!rawTail && !rawTailTip) ||
      (rawTail === calicoDark.toLowerCase() && (!rawTailTip || rawTailTip === calicoOrange.toLowerCase())) ||
      (rawTail === '#3c3634' && rawTailTip === '#ea9446'));

  const resolvedStripeColor = raw.stripeColor || (pattern === 'tabby' ? '#9e5318' : null);
  const resolvedTailColor =
    raw.tailColor || (pattern === 'calico' ? calicoDark : raw.earOuterColor || raw.maskColor || fur);
  const resolvedTailTipColor =
    raw.tailTipColor ||
    (tailStripes
      ? resolvedStripeColor || (isLightColor(resolvedTailColor) ? '#8f5220' : '#4a4e5c')
      : pattern === 'calico'
        ? calicoDark
        : raw.earTipColor || resolvedTailColor);

  return {
    id: raw.id,
    name: raw.name || raw.id,
    isDarkBase: darkBase,
    furColor: fur,
    furSecondaryColor: pattern === 'bicolor' ? fur : raw.furSecondaryColor || fur,
    outlineColor,
    legLineColor:
      raw.legLineColor || (darkBase ? 'rgba(214, 218, 224, 0.62)' : 'rgba(82, 72, 64, 0.62)'),
    pattern,
    maskColor: raw.maskColor || (pattern === 'siamese' ? '#4a382c' : pattern === 'bicolor' ? '#9a897d' : null),
    foreheadBridgeColor: pattern === 'bicolor' ? null : raw.foreheadBridgeColor || null,
    flankColor: pattern === 'bicolor' ? null : raw.flankColor || null,
    bellyBibColor:
      pattern === 'bicolor' ? null : raw.bellyBibColor || (pattern === 'tuxedo' ? '#faf9f5' : null),
    stripeColor: resolvedStripeColor,
    calicoPatchColor:
      raw.calicoPatchColor || (pattern === 'calico' ? '#3a3533' : null),
    earOuterColor: raw.earOuterColor || raw.maskColor || fur,
    earTipColor: raw.earTipColor || null,
    earInnerColor: raw.earInnerColor || (darkBase ? null : '#efc4c8'),
    earTuftColor: raw.earTuftColor || null,
    tailColor: resolvedTailColor,
    tailTipColor: resolvedTailTipColor,
    tailFluffy: Boolean(raw.tailFluffy),
    tailStripes,
    tailGradient,
    tailCalicoBands,
    tailHidden: Boolean(raw.tailHidden),
    tailStyle: raw.tailStyle === 'plume' ? 'plume' : 'classic',
    eyeColorTop: raw.eyeColorTop || '#5a94d6',
    eyeColorBottom: raw.eyeColorBottom || raw.eyeColorTop || '#a3d2f2',
    rightEyeColorTop: raw.rightEyeColorTop || raw.eyeColorTop || '#5a94d6',
    rightEyeColorBottom:
      raw.rightEyeColorBottom ||
      raw.rightEyeColorTop ||
      raw.eyeColorBottom ||
      raw.eyeColorTop ||
      '#a3d2f2',
    pupilColor: raw.pupilColor || '#10141e',
    eyeCatchlight,
    eyeCatchlightStyle,
    eyeEyeliner: Boolean(raw.eyeEyeliner),
    eyeRimColor: raw.eyeRimColor || (darkBase ? null : 'rgba(42, 46, 58, 0.78)'),
    squintColor: raw.squintColor || (darkBase ? raw.eyeColorTop || '#d4f044' : '#2c2928'),
    squintGlowColor: raw.squintGlowColor || null,
    noseColor: raw.noseColor !== undefined ? (raw.noseColor || null) : (darkBase ? null : '#ee8e9e'),
    mouthColor: raw.mouthColor || (darkBase ? null : 'rgba(72, 68, 76, 0.78)'),
    blushColor: raw.blushColor || (darkBase ? null : '#f492a6'),
    whiskerColor:
      raw.whiskerColor || (darkBase ? 'rgba(210, 214, 220, 0.56)' : 'rgba(84, 76, 70, 0.56)'),
    eyebrowColor: raw.eyebrowColor || (darkBase ? '#e8e2d4' : outlineColor || '#4a3d35'),
    armColor,
    pawColor,
    pawOutlineColor:
      raw.pawOutlineColor !== undefined
        ? (raw.pawOutlineColor || null)
        : (pawIsLight ? outlineColor || '#524840' : null),
    armCreaseColor:
      raw.armCreaseColor !== undefined
        ? (raw.armCreaseColor || null)
        : (!pawIsLight ? 'rgba(216, 218, 222, 0.62)' : null),
    accentColor: raw.accentColor || '#d2f244',
    accentSideColor: raw.accentSideColor || '#8cb014',
    contour: resolveCatContour(raw),
    spots: Array.isArray(raw.spots) ? raw.spots : [],
  };
}

export function isNonCatBreedId(id: string | null | undefined): boolean {
  return id === 'dafeiyu' || id === 'naiwa';
}

export type PlazaAccessorySlotId = 'headTop' | 'face' | 'neck' | 'headset';

/**
 * Returns whether a given breed supports wearing a Plaza accessory slot.
 * - Standard cats support all 4 slots (headTop, face, neck, headset).
 * - Naiwa ("奶蛙", 3D frog) supports 3D hats/headwear (`headTop`) and glasses (`face`).
 * - DaFeiYu ("大肥鱼", 2D sprite whale) does not support cat/plaza accessories.
 */
export function isPlazaAccessorySlotSupportedForBreed(
  breedId: string | null | undefined,
  slot: PlazaAccessorySlotId,
): boolean {
  if (breedId === 'dafeiyu') return false;
  if (breedId === 'naiwa') return slot === 'headTop' || slot === 'face';
  return true;
}

export function supportsAnyPlazaAccessories(breedId: string | null | undefined): boolean {
  return breedId !== 'dafeiyu';
}

export const DEFAULT_BUILTIN_CATS: CatSkinConfig[] = [
  {
    id: 'black',
    name: '小黑猫',
    emoji: '🐈‍⬛',
    builtin: true,
    furColor: '#141314',
    eyeColorTop: '#d4f044',
    accentColor: '#d2f244',
    accentSideColor: '#8cb014',
  },
  {
    id: 'ragdoll',
    name: '布偶猫',
    emoji: '🐱',
    builtin: true,
    furColor: '#fbf9f3',
    faceShape: 'yuumi',
    headWidth: 1.01,
    tailFluffy: true,
    tailGradient: true,
    tailStyle: 'plume',
    eyeColorTop: '#244b8f',
    eyeColorBottom: '#92d6ff',
    pupilShape: 'round',
    eyeCatchlight: true,
    eyeCatchlightStyle: 'single',
    eyeEyeliner: true,
    accentColor: '#7ac7ff',
    accentSideColor: '#4690d8',
  },
  {
    id: 'orange-tabby',
    name: '大橘猫',
    emoji: '🍊',
    builtin: true,
    furColor: '#f2a452',
    furSecondaryColor: '#e38c38',
    outlineColor: '#6b4322',
    legLineColor: 'rgba(107, 67, 34, 0.60)',
    pattern: 'tabby',
    bellyBibColor: '#fdf6e8',
    stripeColor: '#b85d19',
    earOuterColor: '#e38c38',
    earInnerColor: '#f3b9b5',
    tailColor: '#eb9640',
    tailTipColor: '#b85d19',
    tailFluffy: false,
    tailStripes: true,
    eyeColorTop: '#b86b14',
    eyeColorBottom: '#ffd369',
    pupilColor: '#141210',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(82, 52, 24, 0.78)',
    squintColor: '#523318',
    noseColor: '#ee8d98',
    mouthColor: 'rgba(92, 62, 36, 0.80)',
    blushColor: '#f596a2',
    whiskerColor: 'rgba(107, 67, 34, 0.56)',
    armColor: '#f2a452',
    pawColor: '#fdf6e8',
    pawOutlineColor: '#6b4322',
    accentColor: '#ffb347',
    accentSideColor: '#cc7a16',
  },
  {
    id: 'calico',
    name: '三花猫',
    emoji: '🌸',
    builtin: true,
    furColor: '#fcfaf5',
    furSecondaryColor: '#f1ece2',
    outlineColor: '#4f4640',
    legLineColor: 'rgba(79, 70, 64, 0.60)',
    pattern: 'calico',
    maskColor: '#ea9446',
    calicoPatchColor: '#3c3634',
    earOuterColor: '#3c3634',
    earInnerColor: '#f2bfc4',
    tailColor: '#3c3634',
    tailTipColor: '#ea9446',
    tailFluffy: false,
    tailStripes: false,
    eyeColorTop: '#5a8f3d',
    eyeColorBottom: '#c9e87c',
    pupilColor: '#101412',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(46, 44, 42, 0.80)',
    squintColor: '#383230',
    noseColor: '#ef95a2',
    mouthColor: 'rgba(76, 68, 66, 0.80)',
    blushColor: '#f498a8',
    whiskerColor: 'rgba(86, 76, 70, 0.56)',
    armColor: '#fcfaf5',
    pawColor: '#fcfaf5',
    pawOutlineColor: '#4f4640',
    accentColor: '#ffa6c1',
    accentSideColor: '#cc6c8b',
  },
  {
    id: 'tuxedo',
    name: '奶牛猫',
    emoji: '🐄',
    builtin: true,
    furColor: '#1d1f24',
    furSecondaryColor: '#15171b',
    outlineColor: '#141519',
    legLineColor: 'rgba(120, 126, 138, 0.58)',
    pattern: 'tuxedo',
    bellyBibColor: '#faf9f5',
    earOuterColor: '#1d1f24',
    earInnerColor: '#dfb6bc',
    tailColor: '#1d1f24',
    tailTipColor: '#faf9f5',
    tailFluffy: false,
    tailStripes: false,
    eyeColorTop: '#6db840',
    eyeColorBottom: '#d8f568',
    pupilColor: '#0e1012',
    eyeCatchlight: true,
    squintColor: '#c8f052',
    noseColor: '#ee9aa6',
    mouthColor: 'rgba(56, 60, 68, 0.78)',
    blushColor: '#f492a6',
    whiskerColor: 'rgba(214, 218, 224, 0.62)',
    armColor: '#1d1f24',
    pawColor: '#faf9f5',
    pawOutlineColor: '#2c2f38',
    armCreaseColor: 'rgba(216, 218, 222, 0.56)',
    accentColor: '#7ee8a6',
    accentSideColor: '#3aa666',
  },
  {
    id: 'siamese',
    name: '暹罗猫',
    emoji: '🤎',
    builtin: true,
    furColor: '#f3eadb',
    furSecondaryColor: '#e2d4be',
    outlineColor: '#4c3b30',
    legLineColor: 'rgba(76, 59, 48, 0.58)',
    pattern: 'siamese',
    maskColor: '#4a382c',
    flankColor: '#cbb9a0',
    earOuterColor: '#3e2e24',
    earTipColor: '#2c2018',
    earInnerColor: '#bfa494',
    tailColor: '#4a382c',
    tailTipColor: '#2c2018',
    tailFluffy: false,
    tailStripes: false,
    eyeColorTop: '#245ab8',
    eyeColorBottom: '#8ad4ff',
    pupilColor: '#0e1320',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(28, 22, 18, 0.80)',
    squintColor: '#8ad4ff',
    noseColor: '#3c2b22',
    mouthColor: 'rgba(56, 42, 34, 0.78)',
    blushColor: '#e89aa6',
    whiskerColor: 'rgba(98, 82, 70, 0.58)',
    armColor: '#5a4638',
    pawColor: '#3c2c22',
    pawOutlineColor: '#2c2018',
    armCreaseColor: 'rgba(220, 208, 194, 0.45)',
    accentColor: '#72c4ff',
    accentSideColor: '#3a84c8',
  },
  {
    id: 'golden-chinchilla',
    name: '招财金渐层',
    emoji: '✨',
    builtin: true,
    furColor: '#f5cf84',
    furSecondaryColor: '#fff6e0',
    outlineColor: '#694a24',
    legLineColor: 'rgba(105, 74, 36, 0.56)',
    pattern: 'solid',
    flankColor: '#e5b158',
    earOuterColor: '#dca44a',
    earTipColor: '#b57b28',
    earInnerColor: '#f7c5be',
    tailColor: '#e5b158',
    tailTipColor: '#b57b28',
    tailFluffy: true,
    tailStripes: false,
    eyeColorTop: '#3e8c38',
    eyeColorBottom: '#a8ea6a',
    pupilColor: '#131610',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(54, 38, 18, 0.82)',
    squintColor: '#74c85a',
    noseColor: '#ec8d8c',
    mouthColor: 'rgba(84, 56, 26, 0.78)',
    blushColor: '#f49994',
    whiskerColor: 'rgba(128, 92, 46, 0.55)',
    armColor: '#f5cf84',
    pawColor: '#fff8e8',
    pawOutlineColor: '#694a24',
    armCreaseColor: 'rgba(168, 122, 62, 0.44)',
    accentColor: '#e46835',
    accentSideColor: '#b34a20',
  },
  {
    id: 'sakura-mochi',
    name: '樱花奶糕猫',
    emoji: '🌸',
    builtin: true,
    furColor: '#fdf0f3',
    furSecondaryColor: '#fae0e6',
    outlineColor: '#6d4d54',
    legLineColor: 'rgba(109, 77, 84, 0.52)',
    pattern: 'solid',
    flankColor: '#f6cad5',
    earOuterColor: '#e7a4b5',
    earTipColor: '#cf7d94',
    earInnerColor: '#ffdce5',
    tailColor: '#e7a4b5',
    tailTipColor: '#cf7d94',
    tailFluffy: true,
    tailStripes: false,
    eyeColorTop: '#3a7ce0',
    eyeColorBottom: '#9cd7ff',
    pupilColor: '#121826',
    eyeCatchlight: true,
    eyeRimColor: 'rgba(82, 52, 62, 0.80)',
    squintColor: '#7cc4ff',
    noseColor: '#f08ea4',
    mouthColor: 'rgba(109, 77, 84, 0.76)',
    blushColor: '#f79ab2',
    whiskerColor: 'rgba(138, 98, 108, 0.50)',
    armColor: '#fdf0f3',
    pawColor: '#fff9fb',
    pawOutlineColor: '#6d4d54',
    armCreaseColor: 'rgba(196, 140, 154, 0.45)',
    accentColor: '#ec7a8c',
    accentSideColor: '#c25468',
  },
  {
    id: 'dafeiyu',
    name: '大肥鱼',
    emoji: '🐳',
    builtin: true,
    furColor: '#2957a4',
    eyeColorTop: '#2563eb',
    accentColor: '#5cc8ff',
    accentSideColor: '#2563eb',
  },
  {
    id: 'naiwa',
    name: '奶蛙',
    emoji: '',
    builtin: true,
    furColor: '#f8df49',
    eyeColorTop: '#ffffff',
    accentColor: '#ffe14d',
    accentSideColor: '#d99f18',
  },
];
