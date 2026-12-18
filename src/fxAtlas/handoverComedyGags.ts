import type { CatSkinConfig } from '../catSkins';
import {
  FX_CATALOG_DEFAULT_TIMEOUT_MS,
  getSharedFxAssetCache,
  normalizeActorId,
  type FxAssetCache,
} from './fxAssetCache';
import { tintWhiteBaseAtlas } from './fxAtlasPlayer';
import type { FxDrawableImage, HandoverGagId } from './types';

export const COMEDY_REF_W = 420;
export const COMEDY_REF_H = 440;
export const COMEDY_GROUND_Y = 316;

export const COMEDY_GAG_DURATIONS_SEC: Record<HandoverGagId, number> = {
  box_shove: 3.6,
  pancake_drop: 3.2,
};

export const COMEDY_GAG_SFX_FILES: Record<HandoverGagId, string> = {
  box_shove: 'assets/sfx_gag_box_shove.mp3',
  pancake_drop: 'assets/sfx_gag_pancake_drop.mp3',
};

export const COMEDY_GAG_LABELS: Record<HandoverGagId, string> = {
  box_shove: '纸箱打包',
  pancake_drop: '泰山压顶',
};

export interface ComedyGagAssetPlan {
  gagId: HandoverGagId;
  fromActor: string;
  toActor: string;
  fromNeedsTint: boolean;
  toNeedsTint: boolean;
  sfxFile: string;
  requiredFiles: Record<string, string>;
  optionalFiles: Record<string, string>;
}

/**
 * Resolves exact contract asset paths for any (gagId, fromBreedId, toBreedId).
 * Hero trio (black/ragdoll/calico) use dedicated transparent WebP sprites;
 * all other/custom cats use white-base + real-time offscreen multiply tinting.
 */
export function buildComedyGagAssetPlan(
  gagId: HandoverGagId,
  fromBreedId: string,
  toBreedId: string,
): ComedyGagAssetPlan {
  const fromActor = normalizeActorId(fromBreedId);
  const toActor = normalizeActorId(toBreedId);
  const fromNeedsTint = fromActor === 'white-base';
  const toNeedsTint = toActor === 'white-base';
  const sfxFile = COMEDY_GAG_SFX_FILES[gagId];

  if (gagId === 'box_shove') {
    return {
      gagId,
      fromActor,
      toActor,
      fromNeedsTint,
      toNeedsTint,
      sfxFile,
      requiredFiles: {
        boxAtlas: 'assets/gag-box-kicking.atlas.webp',
        fromGlare: `assets/gag-arch-glare-${fromActor}.webp`,
        toGlare: `assets/gag-arch-glare-${toActor}.webp`,
        winnerKick: `assets/gag-winner-kick-${toActor}.webp`,
      },
      optionalFiles: {
        winnerDustoff: `assets/gag-winner-dustoff-${toActor}.webp`,
      },
    };
  }

  return {
    gagId: 'pancake_drop',
    fromActor,
    toActor,
    fromNeedsTint,
    toNeedsTint,
    sfxFile,
    requiredFiles: {
      shockLookup: `assets/gag-shock-lookup-${fromActor}.webp`,
      dropPose: `assets/gag-drop-pose-${toActor}.webp`,
      pancakeFlat: `assets/gag-pancake-flat-${fromActor}.webp`,
    },
    optionalFiles: {
      winnerDustoff: `assets/gag-winner-dustoff-${toActor}.webp`,
    },
  };
}

// ---- Pure Deterministic State Samplers (unit-testable & frame-seekable) ----

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const p = 1 - clamp01(t);
  return 1 - p * p * p;
}

function easeInCubic(t: number): number {
  const p = clamp01(t);
  return p * p * p;
}

function easeOutBack(t: number): number {
  const p = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
}

export interface DustballSampleState {
  phase: 'charge' | 'brawl' | 'hitstop' | 'launch' | 'settle' | 'done';
  isHitStop: boolean;
  shakeX: number;
  shakeY: number;
  cloudAlpha: number;
  cloudFrame: number;
  cloudX: number;
  cloudY: number;
  cloudScale: number;
  starburstAlpha: number;
  loserVisible: boolean;
  loserX: number;
  loserY: number;
  loserScale: number;
  loserRot: number;
  loserAlpha: number;
  twinkleStarAlpha: number;
  twinkleStarScale: number;
  twinkleStarX: number;
  twinkleStarY: number;
  winnerVisible: boolean;
  winnerX: number;
  winnerBottomY: number;
  winnerScaleX: number;
  winnerScaleY: number;
  winnerAlpha: number;
}

export function sampleDustballState(tSec: number): DustballSampleState {
  const dur = 3.6;
  const t = Math.max(0, tSec);

  if (t >= dur) {
    return {
      phase: 'done',
      isHitStop: false,
      shakeX: 0,
      shakeY: 0,
      cloudAlpha: 0,
      cloudFrame: 0,
      cloudX: 210,
      cloudY: 222,
      cloudScale: 1,
      starburstAlpha: 0,
      loserVisible: false,
      loserX: 386,
      loserY: 42,
      loserScale: 0.06,
      loserRot: 10,
      loserAlpha: 0,
      twinkleStarAlpha: 0,
      twinkleStarScale: 0,
      twinkleStarX: 386,
      twinkleStarY: 42,
      winnerVisible: true,
      winnerX: 210,
      winnerBottomY: COMEDY_GROUND_Y,
      winnerScaleX: 1,
      winnerScaleY: 1,
      winnerAlpha: 1,
    };
  }

  // 0.00 ~ 0.55s: Charge & face-off
  if (t < 0.55) {
    const p = easeOutCubic(t / 0.45);
    const windup = t > 0.45 ? (t - 0.45) / 0.1 : 0;
    return {
      phase: 'charge',
      isHitStop: false,
      shakeX: windup > 0 ? Math.sin(t * 90) * 2.5 : 0,
      shakeY: 0,
      cloudAlpha: 0,
      cloudFrame: 0,
      cloudX: 210,
      cloudY: 222,
      cloudScale: 0.7,
      starburstAlpha: 0,
      loserVisible: true,
      loserX: 274 - windup * 12,
      loserY: COMEDY_GROUND_Y,
      loserScale: 1,
      loserRot: 0,
      loserAlpha: 1,
      twinkleStarAlpha: 0,
      twinkleStarScale: 0,
      twinkleStarX: 386,
      twinkleStarY: 42,
      winnerVisible: true,
      winnerX: 62 + p * 98 + windup * 14,
      winnerBottomY: COMEDY_GROUND_Y - Math.sin(p * Math.PI) * 18,
      winnerScaleX: 1 + windup * 0.12,
      winnerScaleY: 1 - windup * 0.1,
      winnerAlpha: 1,
    };
  }

  // 0.55 ~ 2.15s: Tom & Jerry comic dustball brawl (12fps)
  if (t < 2.15) {
    const localT = t - 0.55;
    const frame = Math.floor(localT * 12) % 8;
    const hop = Math.abs(Math.sin(localT * 11.5)) * 16;
    const sway = Math.sin(localT * 15.0) * 22;
    const pulse = 1 + Math.sin(localT * 24) * 0.075;
    return {
      phase: 'brawl',
      isHitStop: false,
      shakeX: Math.sin(localT * 58) * 3.8,
      shakeY: Math.cos(localT * 47) * 2.8,
      cloudAlpha: Math.min(1, localT / 0.1),
      cloudFrame: frame,
      cloudX: 210 + sway,
      cloudY: 224 - hop,
      cloudScale: pulse,
      starburstAlpha: 0,
      loserVisible: false,
      loserX: 210,
      loserY: 224,
      loserScale: 1,
      loserRot: 0,
      loserAlpha: 0,
      twinkleStarAlpha: 0,
      twinkleStarScale: 0,
      twinkleStarX: 386,
      twinkleStarY: 42,
      winnerVisible: false,
      winnerX: 210,
      winnerBottomY: COMEDY_GROUND_Y,
      winnerScaleX: 1,
      winnerScaleY: 1,
      winnerAlpha: 0,
    };
  }

  // 2.15 ~ 2.23s: 80ms crisp hit-stop + comic starburst
  if (t < 2.23) {
    return {
      phase: 'hitstop',
      isHitStop: true,
      shakeX: (t - 2.15) < 0.04 ? 7 : -6,
      shakeY: -4,
      cloudAlpha: 1,
      cloudFrame: 5,
      cloudX: 212,
      cloudY: 218,
      cloudScale: 1.14,
      starburstAlpha: 1,
      loserVisible: true,
      loserX: 236,
      loserY: 205,
      loserScale: 1.02,
      loserRot: 0.35,
      loserAlpha: 1,
      twinkleStarAlpha: 0,
      twinkleStarScale: 0,
      twinkleStarX: 386,
      twinkleStarY: 42,
      winnerVisible: false,
      winnerX: 210,
      winnerBottomY: COMEDY_GROUND_Y,
      winnerScaleX: 1,
      winnerScaleY: 1,
      winnerAlpha: 0,
    };
  }

  // 2.23 ~ 3.60s: Loser launched to top-right star + Winner dustoff settle
  const launchP = clamp01((t - 2.23) / 0.64); // 2.23 -> 2.87s
  const arcX = 236 + (386 - 236) * easeOutCubic(launchP);
  const arcY = 205 + (42 - 205) * launchP - Math.sin(launchP * Math.PI) * 58;
  const loserScale = Math.max(0.06, 0.98 * Math.pow(1 - launchP, 1.35) + 0.06);
  const loserRot = 0.35 + launchP * Math.PI * 4.5;
  const loserVisible = t < 2.88;

  // 2.85 ~ 3.28s: Classic cartoon twinkle star "✦"
  let twinkleAlpha = 0;
  let twinkleScale = 0;
  if (t >= 2.84 && t <= 3.30) {
    const sp = (t - 2.84) / 0.46;
    twinkleAlpha = sp < 0.2 ? sp / 0.2 : Math.max(0, 1 - (sp - 0.2) / 0.8);
    twinkleScale = sp < 0.3 ? easeOutBack(sp / 0.3) * 1.15 : 1.15 * (1 - (sp - 0.3) * 0.7);
  }

  // Cloud fades out rapidly 2.23 -> 2.52s
  const cloudAlpha = t < 2.52 ? Math.max(0, 1 - (t - 2.23) / 0.29) : 0;

  // Winner appears at 2.34s with small drop + squash & stretch
  const winnerVisible = t >= 2.32;
  const landP = clamp01((t - 2.32) / 0.28);
  const jumpArc = landP < 1 ? Math.sin(landP * Math.PI) * 28 : 0;
  const settleBounce = t >= 2.58 && t < 2.88 ? Math.sin(((t - 2.58) / 0.30) * Math.PI) : 0;
  const winnerScaleX = 1 + settleBounce * 0.14;
  const winnerScaleY = 1 - settleBounce * 0.12;
  const winnerAlpha = t < 2.40 ? clamp01((t - 2.32) / 0.08) : 1;

  const decayShake = t < 2.45 ? (1 - (t - 2.23) / 0.22) : 0;

  return {
    phase: t < 2.95 ? 'launch' : 'settle',
    isHitStop: false,
    shakeX: Math.sin(t * 70) * 4 * decayShake,
    shakeY: Math.cos(t * 60) * 3 * decayShake,
    cloudAlpha,
    cloudFrame: Math.floor((t - 0.55) * 12) % 8,
    cloudX: 210,
    cloudY: 222,
    cloudScale: 1.1 + (1 - cloudAlpha) * 0.25,
    starburstAlpha: t < 2.36 ? Math.max(0, 1 - (t - 2.23) / 0.13) : 0,
    loserVisible,
    loserX: arcX,
    loserY: arcY,
    loserScale,
    loserRot,
    loserAlpha: loserVisible ? (launchP > 0.85 ? (1 - launchP) / 0.15 : 1) : 0,
    twinkleStarAlpha: twinkleAlpha,
    twinkleStarScale: twinkleScale,
    twinkleStarX: 386,
    twinkleStarY: 42,
    winnerVisible,
    winnerX: 210,
    winnerBottomY: COMEDY_GROUND_Y - jumpArc,
    winnerScaleX,
    winnerScaleY,
    winnerAlpha,
  };
}

export interface BoxShoveSampleState {
  phase: 'approach' | 'standoff' | 'box_drop' | 'kick_hitstop' | 'slide_out' | 'settle' | 'done';
  isHitStop: boolean;
  shakeX: number;
  shakeY: number;
  fromVisible: boolean;
  fromX: number;
  fromBottomY: number;
  toPose: 'glare' | 'kick' | 'dustoff';
  toX: number;
  toBottomY: number;
  sparksAlpha: number;
  boxVisible: boolean;
  boxFrame: number;
  boxX: number;
  boxBottomY: number;
  boxScaleX: number;
  boxScaleY: number;
  boxRot: number;
  speedLinesAlpha: number;
  wallBangAlpha: number;
}

export function sampleBoxShoveState(tSec: number): BoxShoveSampleState {
  const dur = COMEDY_GAG_DURATIONS_SEC.box_shove;
  const t = Math.max(0, tSec);

  if (t >= dur) {
    return {
      phase: 'done',
      isHitStop: false,
      shakeX: 0,
      shakeY: 0,
      fromVisible: false,
      fromX: 274,
      fromBottomY: COMEDY_GROUND_Y,
      toPose: 'dustoff',
      toX: 210,
      toBottomY: COMEDY_GROUND_Y,
      sparksAlpha: 0,
      boxVisible: false,
      boxFrame: 0,
      boxX: 540,
      boxBottomY: COMEDY_GROUND_Y,
      boxScaleX: 1,
      boxScaleY: 1,
      boxRot: 0,
      speedLinesAlpha: 0,
      wallBangAlpha: 0,
    };
  }

  // 0.00 ~ 0.50s: High-arch glare approach & skid brake
  if (t < 0.50) {
    const p = easeOutCubic(t / 0.42);
    return {
      phase: 'approach',
      isHitStop: false,
      shakeX: t > 0.38 ? Math.sin(t * 75) * 2 : 0,
      shakeY: 0,
      fromVisible: true,
      fromX: 282 - p * 8,
      fromBottomY: COMEDY_GROUND_Y,
      toPose: 'glare',
      toX: 38 + p * 108,
      toBottomY: COMEDY_GROUND_Y - Math.sin(p * Math.PI) * 10,
      sparksAlpha: p > 0.7 ? (p - 0.7) / 0.3 : 0,
      boxVisible: false,
      boxFrame: 0,
      boxX: 274,
      boxBottomY: -90,
      boxScaleX: 1,
      boxScaleY: 1,
      boxRot: 0,
      speedLinesAlpha: 0,
      wallBangAlpha: 0,
    };
  }

  // 0.50 ~ 2.00s: High-frequency "Lao Wu" standoff jitter + anger veins & electric arcs
  if (t < 2.00) {
    const localT = t - 0.50;
    const jitterA = Math.sin(localT * 64 * Math.PI) * 3.4;
    const jitterB = Math.cos(localT * 58 * Math.PI) * 3.4;
    const lunge = Math.sin(localT * 7.5) * 8;
    return {
      phase: 'standoff',
      isHitStop: false,
      shakeX: Math.sin(localT * 42) * 1.4,
      shakeY: Math.cos(localT * 38) * 1.0,
      fromVisible: true,
      fromX: 274 - lunge + jitterB,
      fromBottomY: COMEDY_GROUND_Y - Math.abs(Math.sin(localT * 14)) * 3,
      toPose: 'glare',
      toX: 146 + lunge + jitterA,
      toBottomY: COMEDY_GROUND_Y - Math.abs(Math.cos(localT * 14)) * 3,
      sparksAlpha: 1,
      boxVisible: false,
      boxFrame: 0,
      boxX: 274,
      boxBottomY: -90,
      boxScaleX: 1,
      boxScaleY: 1,
      boxRot: 0,
      speedLinesAlpha: 0,
      wallBangAlpha: 0,
    };
  }

  // 2.00 ~ 2.55s: Cardboard box drops onto old cat & frantic kicking inside (10fps)
  if (t < 2.55) {
    const localT = t - 2.00;
    const dropP = clamp01(localT / 0.14);
    const boxBottomY = -80 + (COMEDY_GROUND_Y + 80) * easeInCubic(dropP);
    const landed = localT >= 0.14;
    const squashT = landed ? clamp01((localT - 0.14) / 0.16) : 0;
    const squashAmp = landed ? Math.sin(squashT * Math.PI) * (1 - squashT * 0.4) : 0;
    const boxScaleX = 1 + squashAmp * 0.22;
    const boxScaleY = 1 - squashAmp * 0.22;
    const kickFrame = landed ? Math.floor((localT - 0.14) * 10) % 8 : 0;
    const boxRot = landed ? Math.sin((localT - 0.14) * 32) * 0.085 : 0;
    const impactShake = landed && localT < 0.28 ? (1 - (localT - 0.14) / 0.14) * 6 : 0;

    return {
      phase: 'box_drop',
      isHitStop: false,
      shakeX: Math.sin(localT * 80) * impactShake,
      shakeY: Math.cos(localT * 65) * impactShake,
      fromVisible: !landed,
      fromX: 274,
      fromBottomY: COMEDY_GROUND_Y,
      toPose: 'glare',
      toX: 146 - (landed ? 6 : 0),
      toBottomY: COMEDY_GROUND_Y,
      sparksAlpha: 0,
      boxVisible: true,
      boxFrame: kickFrame,
      boxX: 274 + (landed ? Math.sin(localT * 38) * 3 : 0),
      boxBottomY,
      boxScaleX,
      boxScaleY,
      boxRot,
      speedLinesAlpha: 0,
      wallBangAlpha: 0,
    };
  }

  // 2.55 ~ 2.61s: 60ms kick hit-stop
  if (t < 2.61) {
    return {
      phase: 'kick_hitstop',
      isHitStop: true,
      shakeX: 6,
      shakeY: -3,
      fromVisible: false,
      fromX: 274,
      fromBottomY: COMEDY_GROUND_Y,
      toPose: 'kick',
      toX: 162,
      toBottomY: COMEDY_GROUND_Y,
      sparksAlpha: 0,
      boxVisible: true,
      boxFrame: 2,
      boxX: 278,
      boxBottomY: COMEDY_GROUND_Y,
      boxScaleX: 0.86,
      boxScaleY: 1.14,
      boxRot: 0.12,
      speedLinesAlpha: 1,
      wallBangAlpha: 0,
    };
  }

  // 2.61 ~ 3.16s: Box rockets off right edge with speed lines + wall bang at 3.04s
  const slideP = clamp01((t - 2.61) / 0.45);
  const boxX = 278 + (535 - 278) * easeInCubic(slideP);
  const boxVisible = t < 3.10;
  const wallBangAlpha =
    t >= 3.02 && t <= 3.28 ? Math.max(0, 1 - Math.abs(t - 3.08) / 0.2) : 0;
  const wallShake = wallBangAlpha * 5.5;

  // Winner settles smoothly to center 3.08 -> 3.60s
  const settleP = clamp01((t - 3.05) / 0.42);
  const toX = 162 + (210 - 162) * easeOutCubic(settleP);
  const toPose: 'kick' | 'dustoff' = t < 3.02 ? 'kick' : 'dustoff';

  return {
    phase: t < 3.10 ? 'slide_out' : 'settle',
    isHitStop: false,
    shakeX: Math.sin(t * 85) * wallShake,
    shakeY: Math.cos(t * 72) * wallShake,
    fromVisible: false,
    fromX: 274,
    fromBottomY: COMEDY_GROUND_Y,
    toPose,
    toX,
    toBottomY: COMEDY_GROUND_Y,
    sparksAlpha: 0,
    boxVisible,
    boxFrame: Math.floor((t - 2.14) * 10) % 8,
    boxX,
    boxBottomY: COMEDY_GROUND_Y - Math.sin(slideP * Math.PI) * 14,
    boxScaleX: 1.12,
    boxScaleY: 0.92,
    boxRot: 0.14 + slideP * 0.18,
    speedLinesAlpha: boxVisible ? Math.max(0, 1 - slideP * 0.4) : 0,
    wallBangAlpha,
  };
}

export interface PancakeDropSampleState {
  phase: 'shadow_warning' | 'impact_hitstop' | 'pancake_crawl' | 'settle' | 'done';
  isHitStop: boolean;
  shakeX: number;
  shakeY: number;
  shadowRadiusX: number;
  shadowRadiusY: number;
  shadowAlpha: number;
  shockVisible: boolean;
  shockX: number;
  shockBottomY: number;
  dropCatVisible: boolean;
  dropCatX: number;
  dropCatBottomY: number;
  dropCatScaleX: number;
  dropCatScaleY: number;
  dropPose: 'drop' | 'dustoff';
  impactRingProgress: number;
  pancakeVisible: boolean;
  pancakeX: number;
  pancakeBottomY: number;
  pancakeScaleX: number;
  pancakeScaleY: number;
  pancakeAlpha: number;
}

export function samplePancakeDropState(tSec: number): PancakeDropSampleState {
  const dur = COMEDY_GAG_DURATIONS_SEC.pancake_drop;
  const t = Math.max(0, tSec);

  if (t >= dur) {
    return {
      phase: 'done',
      isHitStop: false,
      shakeX: 0,
      shakeY: 0,
      shadowRadiusX: 0,
      shadowRadiusY: 0,
      shadowAlpha: 0,
      shockVisible: false,
      shockX: 210,
      shockBottomY: COMEDY_GROUND_Y,
      dropCatVisible: true,
      dropCatX: 210,
      dropCatBottomY: COMEDY_GROUND_Y,
      dropCatScaleX: 1,
      dropCatScaleY: 1,
      dropPose: 'dustoff',
      impactRingProgress: 1,
      pancakeVisible: false,
      pancakeX: 520,
      pancakeBottomY: COMEDY_GROUND_Y + 4,
      pancakeScaleX: 1,
      pancakeScaleY: 1,
      pancakeAlpha: 0,
    };
  }

  // 0.00 ~ 0.65s: Growing shadow + trembling shock lookup + high-speed drop from sky
  if (t < 0.65) {
    const p = clamp01(t / 0.65);
    const trembleAmp = 1.5 + p * 5.2;
    const dropP = t >= 0.36 ? clamp01((t - 0.36) / 0.29) : 0;
    const dropBottomY = -120 + (COMEDY_GROUND_Y + 120) * easeInCubic(dropP);
    return {
      phase: 'shadow_warning',
      isHitStop: false,
      shakeX: 0,
      shakeY: 0,
      shadowRadiusX: 20 + p * 102,
      shadowRadiusY: 5 + p * 10,
      shadowAlpha: 0.08 + p * 0.28,
      shockVisible: true,
      shockX: 210 + Math.sin(t * 78) * trembleAmp,
      shockBottomY: COMEDY_GROUND_Y,
      dropCatVisible: t >= 0.36,
      dropCatX: 210,
      dropCatBottomY: dropBottomY,
      dropCatScaleX: 0.92,
      dropCatScaleY: 1.12,
      dropPose: 'drop',
      impactRingProgress: 0,
      pancakeVisible: false,
      pancakeX: 210,
      pancakeBottomY: COMEDY_GROUND_Y + 4,
      pancakeScaleX: 1,
      pancakeScaleY: 1,
      pancakeAlpha: 0,
    };
  }

  // 0.65 ~ 0.74s: 90ms heavy impact hit-stop + massive screen shake
  if (t < 0.74) {
    const localT = t - 0.65;
    return {
      phase: 'impact_hitstop',
      isHitStop: true,
      shakeX: localT < 0.045 ? 9.5 : -8.5,
      shakeY: localT < 0.045 ? 7 : -5,
      shadowRadiusX: 118,
      shadowRadiusY: 14,
      shadowAlpha: 0.32,
      shockVisible: false,
      shockX: 210,
      shockBottomY: COMEDY_GROUND_Y,
      dropCatVisible: true,
      dropCatX: 210,
      dropCatBottomY: COMEDY_GROUND_Y,
      dropCatScaleX: 1.24,
      dropCatScaleY: 0.78,
      dropPose: 'drop',
      impactRingProgress: clamp01(localT / 0.09) * 0.35,
      pancakeVisible: true,
      pancakeX: 214,
      pancakeBottomY: COMEDY_GROUND_Y + 6,
      pancakeScaleX: 1.32,
      pancakeScaleY: 0.56,
      pancakeAlpha: 1,
    };
  }

  // 0.74 ~ 2.75s: Flattened pancake cat squirms out with sine-wave inchworm crawl
  const crawlT = t - 0.74;
  const crawlDur = 2.01;
  const crawlP = clamp01(crawlT / crawlDur);
  const ringP = clamp01(0.35 + (crawlT / 0.36) * 0.65);

  const settleShake = crawlT < 0.24 ? (1 - crawlT / 0.24) * 6 : 0;
  const bounceT = clamp01(crawlT / 0.28);
  const dropScaleX = 1 + Math.sin((1 - bounceT) * Math.PI) * 0.18;
  const dropScaleY = 1 - Math.sin((1 - bounceT) * Math.PI) * 0.14;

  // Inchworm wave crawl: sinusoidal squash/stretch + rhythmic forward stepping
  const wavePhase = crawlT * 10.5;
  const waveSin = Math.sin(wavePhase);
  const stepPulse = Math.max(0, waveSin);
  const pancakeX = 216 + crawlP * 278 + stepPulse * 7;
  const pancakeScaleX = 1.08 + waveSin * 0.16;
  const pancakeScaleY = 0.84 - waveSin * 0.14;
  const pancakeVisible = t < 2.78;
  const pancakeAlpha = crawlP > 0.85 ? Math.max(0, (1 - crawlP) / 0.15) : 1;

  return {
    phase: t < 2.75 ? 'pancake_crawl' : 'settle',
    isHitStop: false,
    shakeX: Math.sin(crawlT * 75) * settleShake,
    shakeY: Math.cos(crawlT * 62) * settleShake,
    shadowRadiusX: 92,
    shadowRadiusY: 11,
    shadowAlpha: 0.14,
    shockVisible: false,
    shockX: 210,
    shockBottomY: COMEDY_GROUND_Y,
    dropCatVisible: true,
    dropCatX: 210,
    dropCatBottomY: COMEDY_GROUND_Y,
    dropCatScaleX: dropScaleX,
    dropCatScaleY: dropScaleY,
    dropPose: t < 1.35 ? 'drop' : 'dustoff',
    impactRingProgress: ringP,
    pancakeVisible,
    pancakeX,
    pancakeBottomY: COMEDY_GROUND_Y + 6,
    pancakeScaleX,
    pancakeScaleY,
    pancakeAlpha,
  };
}

// ---- Drawing Helpers (Warm Editorial Comic Style, Zero Neon Green) ----

function detectAtlasGrid(img: FxDrawableImage, frameCount = 8): { cols: number; rows: number; fw: number; fh: number } {
  const w = (img as { width?: number }).width ?? 0;
  const h = (img as { height?: number }).height ?? 0;
  if (w <= 0 || h <= 0) {
    return { cols: 4, rows: 2, fw: 384, fh: 384 };
  }
  const cols = w >= h ? 4 : 2;
  const rows = Math.max(1, Math.ceil(frameCount / cols));
  return {
    cols,
    rows,
    fw: Math.floor(w / cols),
    fh: Math.floor(h / rows),
  };
}

function drawSpriteCenteredBottom(
  ctx: CanvasRenderingContext2D,
  img: FxDrawableImage | null | undefined,
  cx: number,
  bottomY: number,
  drawW: number,
  drawH: number,
  opts: { flipX?: boolean; rot?: number; scaleX?: number; scaleY?: number; alpha?: number } = {},
): void {
  if (!img) return;
  const iw = (img as { width?: number }).width ?? 0;
  if (iw <= 0) return;

  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= clamp01(opts.alpha);
  ctx.translate(cx, bottomY);
  if (opts.rot) ctx.rotate(opts.rot);
  const sx = (opts.scaleX ?? 1) * (opts.flipX ? -1 : 1);
  const sy = opts.scaleY ?? 1;
  ctx.scale(sx, sy);
  ctx.drawImage(img as CanvasImageSource, -drawW * 0.5, -drawH, drawW, drawH);
  ctx.restore();
}

function drawSpriteCentered(
  ctx: CanvasRenderingContext2D,
  img: FxDrawableImage | null | undefined,
  cx: number,
  cy: number,
  drawW: number,
  drawH: number,
  opts: { flipX?: boolean; rot?: number; scaleX?: number; scaleY?: number; alpha?: number } = {},
): void {
  if (!img) return;
  const iw = (img as { width?: number }).width ?? 0;
  if (iw <= 0) return;

  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= clamp01(opts.alpha);
  ctx.translate(cx, cy);
  if (opts.rot) ctx.rotate(opts.rot);
  const sx = (opts.scaleX ?? 1) * (opts.flipX ? -1 : 1);
  const sy = opts.scaleY ?? 1;
  ctx.scale(sx, sy);
  ctx.drawImage(img as CanvasImageSource, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();
}

function drawAtlasFrame(
  ctx: CanvasRenderingContext2D,
  img: FxDrawableImage | null | undefined,
  frameIndex: number,
  cx: number,
  bottomY: number,
  drawW: number,
  drawH: number,
  opts: { anchorCenter?: boolean; scaleX?: number; scaleY?: number; rot?: number; alpha?: number } = {},
): void {
  if (!img) return;
  const grid = detectAtlasGrid(img, 8);
  const f = ((frameIndex % 8) + 8) % 8;
  const col = f % grid.cols;
  const row = Math.floor(f / grid.cols);
  const sx = col * grid.fw;
  const sy = row * grid.fh;

  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= clamp01(opts.alpha);
  ctx.translate(cx, bottomY);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.scale(opts.scaleX ?? 1, opts.scaleY ?? 1);
  const dy = opts.anchorCenter ? -drawH * 0.5 : -drawH;
  ctx.drawImage(
    img as CanvasImageSource,
    sx,
    sy,
    grid.fw,
    grid.fh,
    -drawW * 0.5,
    dy,
    drawW,
    drawH,
  );
  ctx.restore();
}

function drawComicStarburst(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(cx, cy);

  const spikes = 12;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.48;
    const a = (i * Math.PI) / spikes - Math.PI * 0.5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#f7b731';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#27201b';
  ctx.stroke();

  // Inner warm apricot burst
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? radius * 0.62 : radius * 0.28;
    const a = (i * Math.PI) / spikes;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#faf6ef';
  ctx.fill();
  ctx.restore();
}

function drawTwinkleStar(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number): void {
  if (alpha <= 0.01 || scale <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Outer warm glow
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(247, 183, 49, 0.28)';
  ctx.fill();

  // Sharp 4-point cartoon twinkle "✦"
  ctx.beginPath();
  const outer = 22;
  const inner = 5.5;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#fff9e6';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#e46835';
  ctx.stroke();
  ctx.restore();
}

function drawAngerVein(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#e64a2e';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (const [sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(sx * 9, sy * 2.5);
    ctx.quadraticCurveTo(sx * 3.5, sy * 3.5, sx * 2.5, sy * 9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawElectricArc(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, seed: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const segs = 5;
  for (let i = 1; i < segs; i++) {
    const p = i / segs;
    const mx = x1 + (x2 - x1) * p;
    const my = y1 + (y2 - y1) * p + Math.sin(seed * 19 + i * 3.1) * 10;
    ctx.lineTo(mx, my);
  }
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = '#f7b731';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#fff9e6';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawFurParticles(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tSec: number,
  fromColor: string,
  toColor: string,
): void {
  ctx.save();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + tSec * 3.2;
    const cycle = (tSec * 2.4 + i * 0.27) % 1;
    const dist = 56 + cycle * 95;
    const px = cx + Math.cos(angle) * dist;
    const py = cy + Math.sin(angle) * dist * 0.78 - cycle * 18;
    const alpha = Math.sin(cycle * Math.PI);
    ctx.save();
    ctx.globalAlpha = alpha * 0.92;
    ctx.translate(px, py);
    ctx.rotate(angle + cycle * 4);
    if (i % 3 === 0) {
      // Tiny comic yellow star
      ctx.fillStyle = '#f7b731';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#27201b';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      // Fur tuft using real cat furColor
      ctx.fillStyle = i % 2 === 0 ? fromColor : toColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#27201b';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawImpactSmokeRing(ctx: CanvasRenderingContext2D, cx: number, groundY: number, progress: number): void {
  if (progress <= 0 || progress >= 1) return;
  const alpha = Math.max(0, 1 - progress);
  ctx.save();
  ctx.globalAlpha = alpha * 0.9;
  const spread = 42 + progress * 140;
  for (const dir of [-1, 1]) {
    const px = cx + dir * spread;
    const r = 18 + progress * 22;
    ctx.beginPath();
    ctx.arc(px, groundY - 12 - progress * 16, r, 0, Math.PI * 2);
    ctx.fillStyle = '#faf6ef';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#27201b';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(px - dir * 16, groundY - 6 - progress * 8, r * 0.68, 0, Math.PI * 2);
    ctx.fillStyle = '#f2ebe0';
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawSweatDrops(ctx: CanvasRenderingContext2D, cx: number, cy: number, tSec: number): void {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const phase = (tSec * 3.8 + i * 0.33) % 1;
    const side = i === 1 ? -1 : 1;
    const dx = side * (48 + i * 12 + phase * 18);
    const dy = -48 + phase * 36;
    ctx.globalAlpha = Math.sin(phase * Math.PI);
    ctx.fillStyle = '#66c2ff';
    ctx.strokeStyle = '#27201b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + dy - 9);
    ctx.quadraticCurveTo(cx + dx + 6, cy + dy + 2, cx + dx, cy + dy + 6);
    ctx.quadraticCurveTo(cx + dx - 6, cy + dy + 2, cx + dx, cy + dy - 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ---- Active Comedy Player ----

export interface HandoverComedyStartOptions {
  gagId: HandoverGagId;
  fromSkin: CatSkinConfig;
  toSkin: CatSkinConfig;
  sfxMuted?: boolean;
  sfxVolume?: number;
  timeoutMs?: number;
  onReady?: () => void;
  onComplete?: () => void;
}

export interface HandoverComedySnapshot {
  active: boolean;
  gagId: HandoverGagId | null;
  fromActor: string;
  toActor: string;
  elapsedSec: number;
  durationSec: number;
  progress01: number;
  phase: string;
  isHitStop: boolean;
}

interface ActiveComedySession {
  gagId: HandoverGagId;
  fromSkin: CatSkinConfig;
  toSkin: CatSkinConfig;
  fromActor: string;
  toActor: string;
  durationSec: number;
  sprites: Record<string, FxDrawableImage | null>;
  ownedBitmaps: FxDrawableImage[];
  startedAtMs: number;
  elapsedSec: number;
  fixedElapsedSec: number | null;
  finished: boolean;
  onComplete?: () => void;
}

export interface HandoverComedyPlayerOptions {
  cache?: FxAssetCache;
  nowImpl?: () => number;
  onPlayAudio?: (sfxFile: string, volume: number) => void;
  canvasFactory?: (w: number, h: number) => HTMLCanvasElement;
}

function closeOwnedDrawable(img: FxDrawableImage | null | undefined): void {
  if (!img) return;
  const maybeClose = (img as { close?: () => void }).close;
  if (typeof maybeClose === 'function') {
    try {
      maybeClose.call(img);
    } catch {
      // ignore
    }
  }
}

export class HandoverComedyPlayer {
  private readonly cache: FxAssetCache;
  private readonly nowImpl: () => number;
  private readonly canvasFactory?: (w: number, h: number) => HTMLCanvasElement;
  public onPlayAudio?: (sfxFile: string, volume: number) => void;

  private session: ActiveComedySession | null = null;
  private requestSeq = 0;
  private activeAudios = new Set<HTMLAudioElement>();

  constructor(opts: HandoverComedyPlayerOptions = {}) {
    this.cache = opts.cache ?? getSharedFxAssetCache();
    this.nowImpl = opts.nowImpl ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.onPlayAudio = opts.onPlayAudio;
    this.canvasFactory = opts.canvasFactory;
  }

  public isActive(): boolean {
    return Boolean(this.session && !this.session.finished);
  }

  public getSnapshot(): HandoverComedySnapshot {
    const s = this.session;
    if (!s || s.finished) {
      return {
        active: false,
        gagId: null,
        fromActor: '',
        toActor: '',
        elapsedSec: 0,
        durationSec: 0,
        progress01: 0,
        phase: 'idle',
        isHitStop: false,
      };
    }
    const t = s.fixedElapsedSec !== null ? s.fixedElapsedSec : s.elapsedSec;
    let phase = 'playing';
    let isHitStop = false;
    if (s.gagId === 'box_shove') {
      const st = sampleBoxShoveState(t);
      phase = st.phase;
      isHitStop = st.isHitStop;
    } else {
      const st = samplePancakeDropState(t);
      phase = st.phase;
      isHitStop = st.isHitStop;
    }
    return {
      active: true,
      gagId: s.gagId,
      fromActor: s.fromActor,
      toActor: s.toActor,
      elapsedSec: t,
      durationSec: s.durationSec,
      progress01: clamp01(t / Math.max(0.01, s.durationSec)),
      phase,
      isHitStop,
    };
  }

  /**
   * Deterministic time seek for automated QA keyframe capture.
   * Pass null to resume normal playback.
   */
  public seekTo(sec: number | null): void {
    if (!this.session) return;
    this.session.fixedElapsedSec = sec;
    if (sec !== null) {
      this.session.elapsedSec = Math.max(0, sec);
    }
  }

  public stop(): void {
    this.requestSeq += 1;
    this.releaseSession();
    this.stopAllAudio();
  }

  public stopAllAudio(): void {
    for (const audio of this.activeAudios) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    this.activeAudios.clear();
  }

  private releaseSession(): void {
    if (!this.session) return;
    for (const bmp of this.session.ownedBitmaps) {
      closeOwnedDrawable(bmp);
    }
    this.session = null;
  }

  /**
   * Loads all required transparent comedy sprites in parallel through v3 Cache Storage
   * (with real-time multiply tinting for non-hero white-base cats), then starts playback.
   * Optional sprites never block main playback if slow or timed out.
   */
  public async start(opts: HandoverComedyStartOptions): Promise<boolean> {
    const seq = ++this.requestSeq;
    const plan = buildComedyGagAssetPlan(opts.gagId, opts.fromSkin.id, opts.toSkin.id);
    const timeoutMs = opts.timeoutMs ?? 8000;

    // Ensure catalog is loaded so all asset URLs receive ?v=<sha256_12>
    if (!this.cache.getCatalog()) {
      await this.cache.loadCatalog(Math.min(timeoutMs, FX_CATALOG_DEFAULT_TIMEOUT_MS));
      if (seq !== this.requestSeq) return false;
    }

    const requiredEntries = Object.entries(plan.requiredFiles);
    const optionalEntries = Object.entries(plan.optionalFiles);

    const resolveSprite = (key: string, bmp: FxDrawableImage): FxDrawableImage => {
      const isFromSprite =
        key === 'loserFlying' ||
        key === 'fromGlare' ||
        key === 'shockLookup' ||
        key === 'pancakeFlat';
      const isToSprite =
        key === 'winnerDustoff' ||
        key === 'toGlare' ||
        key === 'winnerKick' ||
        key === 'dropPose';

      if (isFromSprite && plan.fromNeedsTint) {
        return tintWhiteBaseAtlas(bmp, opts.fromSkin, this.canvasFactory) ?? bmp;
      }
      if (isToSprite && plan.toNeedsTint) {
        return tintWhiteBaseAtlas(bmp, opts.toSkin, this.canvasFactory) ?? bmp;
      }
      return bmp;
    };

    // Kick off optional sprites concurrently with a short grace timeout so they never block required playback
    const optionalPromises = optionalEntries.map(([key, file]) =>
      this.cache
        .loadImageAsset(file, { timeoutMs: Math.min(timeoutMs, 2500) })
        .then((res) => ({ key, file, res }))
        .catch(() => ({
          key,
          file,
          res: { ok: false, bitmap: null, fromCache: false, reason: 'network' as const },
        })),
    );

    const requiredLoaded = await Promise.all(
      requiredEntries.map(async ([key, file]) => {
        const res = await this.cache.loadImageAsset(file, { timeoutMs });
        return { key, file, res };
      }),
    );

    if (seq !== this.requestSeq) {
      for (const item of requiredLoaded) {
        if (item.res.bitmap) closeOwnedDrawable(item.res.bitmap);
      }
      for (const p of optionalPromises) {
        void p.then((item) => {
          if (item.res.bitmap) closeOwnedDrawable(item.res.bitmap);
        });
      }
      return false;
    }

    const missingRequired = requiredLoaded.some((item) => !item.res.ok || !item.res.bitmap);
    if (missingRequired) {
      for (const item of requiredLoaded) {
        if (item.res.bitmap) closeOwnedDrawable(item.res.bitmap);
      }
      for (const p of optionalPromises) {
        void p.then((item) => {
          if (item.res.bitmap) closeOwnedDrawable(item.res.bitmap);
        });
      }
      return false;
    }

    // Wait at most 180ms extra for already-in-flight optional sprites; if slower, start immediately and hot-fill later
    const optionalSettled = await Promise.all(
      optionalPromises.map((p) =>
        Promise.race([
          p.then((item) => ({ ready: true as const, item })),
          new Promise<{ ready: false; promise: typeof p }>((resolve) =>
            setTimeout(() => resolve({ ready: false, promise: p }), Math.min(180, timeoutMs)),
          ),
        ]),
      ),
    );

    if (seq !== this.requestSeq) {
      for (const item of requiredLoaded) {
        if (item.res.bitmap) closeOwnedDrawable(item.res.bitmap);
      }
      for (const opt of optionalSettled) {
        if (opt.ready) {
          if (opt.item.res.bitmap) closeOwnedDrawable(opt.item.res.bitmap);
        } else {
          void opt.promise.then((item) => {
            if (item.res.bitmap) closeOwnedDrawable(item.res.bitmap);
          });
        }
      }
      return false;
    }

    const sprites: Record<string, FxDrawableImage | null> = {};
    const ownedBitmaps: FxDrawableImage[] = [];

    for (const item of requiredLoaded) {
      const bmp = item.res.bitmap!;
      ownedBitmaps.push(bmp);
      sprites[item.key] = resolveSprite(item.key, bmp);
    }

    const lateOptionals: Array<Promise<{ key: string; file: string; res: { ok: boolean; bitmap: FxDrawableImage | null } }>> = [];
    for (const opt of optionalSettled) {
      if (opt.ready) {
        const bmp = opt.item.res.bitmap;
        if (bmp) {
          ownedBitmaps.push(bmp);
          sprites[opt.item.key] = resolveSprite(opt.item.key, bmp);
        } else {
          sprites[opt.item.key] = null;
        }
      } else {
        lateOptionals.push(opt.promise);
      }
    }

    this.releaseSession();
    this.stopAllAudio();

    const now = this.nowImpl();
    const activeSession: ActiveComedySession = {
      gagId: opts.gagId,
      fromSkin: opts.fromSkin,
      toSkin: opts.toSkin,
      fromActor: plan.fromActor,
      toActor: plan.toActor,
      durationSec: COMEDY_GAG_DURATIONS_SEC[opts.gagId],
      sprites,
      ownedBitmaps,
      startedAtMs: now,
      elapsedSec: 0,
      fixedElapsedSec: null,
      finished: false,
      onComplete: opts.onComplete,
    };
    this.session = activeSession;

    // Hot-fill any slow optional sprite if it arrives while this session is still playing; otherwise close cleanly
    for (const p of lateOptionals) {
      void p.then((item) => {
        const bmp = item.res.bitmap;
        if (!bmp) return;
        if (seq !== this.requestSeq || this.session !== activeSession || activeSession.finished) {
          closeOwnedDrawable(bmp);
          return;
        }
        activeSession.ownedBitmaps.push(bmp);
        activeSession.sprites[item.key] = resolveSprite(item.key, bmp);
      });
    }

    opts.onReady?.();

    if (!opts.sfxMuted) {
      this.playSfx(plan.sfxFile, opts.sfxVolume ?? 0.68);
    }

    return true;
  }

  private playSfx(sfxFile: string, volume: number): void {
    if (this.onPlayAudio) {
      this.onPlayAudio(sfxFile, volume);
      return;
    }
    void (async () => {
      try {
        const res = await this.cache.loadAudio(sfxFile, { timeoutMs: 4000 });
        if (!res.ok || !res.blobUrl || typeof Audio === 'undefined') return;
        const audio = new Audio(res.blobUrl);
        audio.volume = clamp01(volume);
        this.activeAudios.add(audio);
        const cleanup = () => this.activeAudios.delete(audio);
        audio.addEventListener('ended', cleanup, { once: true });
        audio.addEventListener('error', cleanup, { once: true });
        await audio.play();
      } catch {
        // ignore autoplay restrictions
      }
    })();
  }

  public step(nowMs = this.nowImpl()): void {
    const s = this.session;
    if (!s || s.finished) return;
    if (s.fixedElapsedSec !== null) {
      s.elapsedSec = s.fixedElapsedSec;
      return;
    }
    s.elapsedSec = Math.max(0, (nowMs - s.startedAtMs) / 1000);
    if (s.elapsedSec >= s.durationSec) {
      s.finished = true;
      const doneCb = s.onComplete;
      this.releaseSession();
      doneCb?.();
    }
  }

  public render(ctx: CanvasRenderingContext2D, logicalW: number, logicalH: number): boolean {
    const s = this.session;
    if (!s || s.finished) return false;
    const t = s.fixedElapsedSec !== null ? s.fixedElapsedSec : s.elapsedSec;

    const scaleX = logicalW / COMEDY_REF_W;
    const scaleY = logicalH / COMEDY_REF_H;
    const uniform = Math.min(scaleX, scaleY);
    const offsetX = (logicalW - COMEDY_REF_W * uniform) * 0.5;
    const offsetY = (logicalH - COMEDY_REF_H * uniform) * 0.5;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(uniform, uniform);

    if (s.gagId === 'box_shove') {
      this.renderBoxShove(ctx, s, t);
    } else {
      this.renderPancakeDrop(ctx, s, t);
    }

    ctx.restore();
    return true;
  }

  private renderDustball(ctx: CanvasRenderingContext2D, s: ActiveComedySession, t: number): void {
    const st = sampleDustballState(t);
    ctx.save();
    ctx.translate(st.shakeX, st.shakeY);

    if (st.phase === 'charge') {
      const fromImg = s.sprites.fromGlare ?? s.sprites.loserFlying;
      const toImg = s.sprites.toGlare ?? s.sprites.winnerDustoff;
      drawSpriteCenteredBottom(ctx, fromImg, st.loserX, st.loserY, 176, 176, { flipX: true });
      drawSpriteCenteredBottom(ctx, toImg, st.winnerX, st.winnerBottomY, 176, 176, {
        scaleX: st.winnerScaleX,
        scaleY: st.winnerScaleY,
      });
      if (t > 0.36) {
        drawElectricArc(ctx, st.winnerX + 48, 228, st.loserX - 48, 224, t);
      }
    }

    // Dustball cloud + flying fur particles
    if (st.cloudAlpha > 0.01) {
      drawAtlasFrame(
        ctx,
        s.sprites.dustballAtlas,
        st.cloudFrame,
        st.cloudX,
        st.cloudY,
        268,
        268,
        {
          anchorCenter: true,
          scaleX: st.cloudScale,
          scaleY: st.cloudScale,
          alpha: st.cloudAlpha,
        },
      );
      if (st.phase === 'brawl') {
        drawFurParticles(
          ctx,
          st.cloudX,
          st.cloudY,
          t,
          s.fromSkin.furColor || '#27201b',
          s.toSkin.furColor || '#e46835',
        );
      }
    }

    // Impact starburst during 80ms hit-stop
    if (st.starburstAlpha > 0.01) {
      drawComicStarburst(ctx, 222, 212, 92, st.starburstAlpha);
    }

    // Loser cat flying to top-right
    if (st.loserVisible && st.phase !== 'charge') {
      if (st.phase === 'launch') {
        // Motion trail line
        ctx.save();
        ctx.strokeStyle = 'rgba(228, 104, 53, 0.55)';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(222, 212);
        ctx.lineTo(st.loserX, st.loserY);
        ctx.stroke();
        ctx.restore();
      }
      drawSpriteCentered(
        ctx,
        s.sprites.loserFlying,
        st.loserX,
        st.loserY,
        186 * st.loserScale,
        186 * st.loserScale,
        {
          rot: st.loserRot,
          alpha: st.loserAlpha,
        },
      );
    }

    // Distant cartoon twinkle star "✦"
    if (st.twinkleStarAlpha > 0.01) {
      drawTwinkleStar(ctx, st.twinkleStarX, st.twinkleStarY, st.twinkleStarScale, st.twinkleStarAlpha);
    }

    // Winner landing & dusting off paws
    if (st.winnerVisible && st.phase !== 'charge') {
      drawSpriteCenteredBottom(
        ctx,
        s.sprites.winnerDustoff,
        st.winnerX,
        st.winnerBottomY,
        196,
        196,
        {
          scaleX: st.winnerScaleX,
          scaleY: st.winnerScaleY,
          alpha: st.winnerAlpha,
        },
      );
    }

    ctx.restore();
  }

  private renderBoxShove(ctx: CanvasRenderingContext2D, s: ActiveComedySession, t: number): void {
    const st = sampleBoxShoveState(t);
    ctx.save();
    ctx.translate(st.shakeX, st.shakeY);

    // Old cat (right side, mirrored to face left)
    if (st.fromVisible) {
      drawSpriteCenteredBottom(ctx, s.sprites.fromGlare, st.fromX, st.fromBottomY, 182, 182, {
        flipX: true,
      });
    }

    // New cat (left side -> kick -> center settle)
    const toImg =
      st.toPose === 'kick'
        ? s.sprites.winnerKick
        : st.toPose === 'dustoff'
          ? (s.sprites.winnerDustoff ?? s.sprites.winnerKick)
          : s.sprites.toGlare;
    drawSpriteCenteredBottom(ctx, toImg, st.toX, st.toBottomY, 188, 188);

    // Standoff anger veins + electric arcs
    if (st.sparksAlpha > 0.01) {
      const pulse = 0.9 + Math.sin(t * 28) * 0.16;
      ctx.save();
      ctx.globalAlpha = st.sparksAlpha;
      drawAngerVein(ctx, st.toX + 18, 146, pulse);
      drawAngerVein(ctx, st.fromX - 18, 146, pulse);
      drawElectricArc(ctx, st.toX + 54, 198, st.fromX - 54, 198, t);
      drawElectricArc(ctx, st.toX + 58, 224, st.fromX - 58, 218, t + 1.3);
      ctx.restore();
    }

    // Speed lines when box is kicked (stay cleanly between kick foot & box, never over cat face)
    if (st.speedLinesAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = st.speedLinesAlpha * 0.85;
      ctx.strokeStyle = '#e46835';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const y = 216 + i * 26;
        ctx.beginPath();
        ctx.moveTo(st.boxX - 92 - i * 8, y);
        ctx.lineTo(st.boxX - 54, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Cardboard kicking box
    if (st.boxVisible) {
      drawAtlasFrame(
        ctx,
        s.sprites.boxAtlas,
        st.boxFrame,
        st.boxX,
        st.boxBottomY,
        196,
        196,
        {
          scaleX: st.boxScaleX,
          scaleY: st.boxScaleY,
          rot: st.boxRot,
        },
      );
    }

    // Kick hit-stop starburst
    if (st.isHitStop) {
      drawComicStarburst(ctx, 222, 242, 46, 1);
    }

    // Right-edge wall bang shockwave
    if (st.wallBangAlpha > 0.01) {
      drawComicStarburst(ctx, 404, 240, 56, st.wallBangAlpha);
    }

    ctx.restore();
  }

  private renderPancakeDrop(ctx: CanvasRenderingContext2D, s: ActiveComedySession, t: number): void {
    const st = samplePancakeDropState(t);
    ctx.save();
    ctx.translate(st.shakeX, st.shakeY);

    // Growing ominous elliptical shadow above keyboard top edge (never covers number row)
    if (st.shadowAlpha > 0.01 && st.shadowRadiusX > 1) {
      ctx.save();
      ctx.globalAlpha = st.shadowAlpha;
      ctx.fillStyle = '#27201b';
      ctx.beginPath();
      ctx.ellipse(210, COMEDY_GROUND_Y - 12, st.shadowRadiusX, st.shadowRadiusY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Impact starburst behind landing cat on 90ms hit-stop so landing cat's smug face stays 100% clear
    if (st.isHitStop) {
      drawComicStarburst(ctx, 210, COMEDY_GROUND_Y - 38, 62, 0.92);
    }

    // Shocked old cat looking up + sweat drops
    if (st.shockVisible) {
      drawSpriteCenteredBottom(ctx, s.sprites.shockLookup, st.shockX, st.shockBottomY, 188, 188);
      drawSweatDrops(ctx, st.shockX, 206, t);
    }

    // Flattened pancake cat squirming out from under new cat (384x384 already flat at bottom)
    if (st.pancakeVisible) {
      drawSpriteCenteredBottom(
        ctx,
        s.sprites.pancakeFlat,
        st.pancakeX,
        st.pancakeBottomY,
        210,
        210,
        {
          scaleX: st.pancakeScaleX,
          scaleY: st.pancakeScaleY,
          alpha: st.pancakeAlpha,
        },
      );
    }

    // New cat dropping from sky / sitting smugly
    if (st.dropCatVisible) {
      if (st.phase === 'shadow_warning') {
        // Vertical drop speed lines
        ctx.save();
        ctx.strokeStyle = 'rgba(39, 32, 27, 0.35)';
        ctx.lineWidth = 3;
        for (const dx of [-54, -22, 24, 56]) {
          ctx.beginPath();
          ctx.moveTo(210 + dx, Math.max(0, st.dropCatBottomY - 240));
          ctx.lineTo(210 + dx, Math.max(0, st.dropCatBottomY - 120));
          ctx.stroke();
        }
        ctx.restore();
      }
      const img =
        st.dropPose === 'dustoff'
          ? (s.sprites.winnerDustoff ?? s.sprites.dropPose)
          : s.sprites.dropPose;
      drawSpriteCenteredBottom(
        ctx,
        img,
        st.dropCatX,
        st.dropCatBottomY,
        196,
        196,
        {
          scaleX: st.dropCatScaleX,
          scaleY: st.dropCatScaleY,
        },
      );
    }

    // Impact ring dust
    if (st.impactRingProgress > 0 && st.impactRingProgress < 1) {
      drawImpactSmokeRing(ctx, 210, COMEDY_GROUND_Y - 4, st.impactRingProgress);
    }

    ctx.restore();
  }
}
