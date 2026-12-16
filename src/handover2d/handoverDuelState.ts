import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';

export type EquippedAccessories = AccessoryLoadout;

export type HandoverDuelPhase = 'enter' | 'duel' | 'retreat' | 'settle' | 'done';

export interface HandoverDuelOptions {
  fromSkin: CatSkinConfig;
  toSkin: CatSkinConfig;
  fromAccessories: EquippedAccessories;
  toAccessories: EquippedAccessories;
  playSound: boolean;
  onPhaseChange?: (phase: HandoverDuelPhase) => void;
  onComplete?: () => void;
}

export const HANDOVER_DUEL_TIMING = {
  enterStartSec: 0.0,
  enterEndSec: 0.85,
  duelStartSec: 0.85,
  duelEndSec: 3.65,
  soundCueSec: 0.85,
  soundEndSec: 3.55,
  retreatStartSec: 3.65,
  retreatEndSec: 4.35,
  settleStartSec: 4.35,
  settleEndSec: 4.85,
  totalSec: 4.85,
  duelCameraScale: 0.8,
} as const;

export interface HandoverActorPose {
  /** Normalized horizontal offset in stage units (-1 = far left, 0 = center, +1 = far right). */
  x: number;
  /** Normalized vertical offset in stage units (negative = up). */
  y: number;
  /** Facing direction for side-profile or front-facing rendering. */
  facing: 'left' | 'right' | 'front';
  /** Back arch intensity [0..1] during confrontation (1.0 => Δy = -28px). */
  bodyArch: number;
  /** Fur puff scale multiplier (1.0 normal, up to 1.12 puffed). */
  puffScale: number;
  /** Airplane-ear flatten intensity [0..1] (1.0 => 40°~46° back flatten). */
  earFlat: number;
  /** Defeated ear droop intensity [0..1] (1.0 => -24° droop). */
  earDroop: number;
  /** Raised tense tail intensity [0..1]. */
  tailLift: number;
  /** Four-leg gait phase in radians (advances during walk/trot). */
  walkCycle: number;
  /** Head pitch/tilt in radians. */
  headTilt: number;
  /** Fierce slanted eye intensity [0..1] (1.0 => 24° angry slant). */
  fierceEye: number;
  /** Shocked wide eye intensity [0..1] (briefly during 3.45–3.65s decisive push). */
  shockEye: number;
  /** Visibility alpha [0..1]. */
  opacity: number;
}

export interface HandoverDuelFrame {
  elapsedSec: number;
  phase: HandoverDuelPhase;
  phaseProgress01: number;
  totalProgress01: number;
  cameraScale: number;
  cameraOffsetY: number;
  incoming: HandoverActorPose;
  resident: HandoverActorPose;
  sparkIntensity: number;
  sparkPhase: number;
  shouldTriggerDuelSound: boolean;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Damped spring curve for camera rebound (0.80 -> 1.015 -> 1.00). */
function springRebound(t: number): number {
  const x = clamp01(t);
  return 1 - Math.exp(-5.4 * x) * Math.cos(Math.PI * 1.45 * x);
}

export function resolveHandoverDuelPhase(elapsedSec: number): HandoverDuelPhase {
  if (!Number.isFinite(elapsedSec) || elapsedSec < 0) return 'enter';
  if (elapsedSec < HANDOVER_DUEL_TIMING.enterEndSec) return 'enter';
  if (elapsedSec < HANDOVER_DUEL_TIMING.duelEndSec) return 'duel';
  if (elapsedSec < HANDOVER_DUEL_TIMING.retreatEndSec) return 'retreat';
  if (elapsedSec < HANDOVER_DUEL_TIMING.settleEndSec) return 'settle';
  return 'done';
}

export function sampleHandoverDuelFrame(rawElapsedSec: number): HandoverDuelFrame {
  const elapsedSec = Number.isFinite(rawElapsedSec) ? Math.max(0, rawElapsedSec) : 0;
  const phase = resolveHandoverDuelPhase(elapsedSec);
  const totalProgress01 = clamp01(elapsedSec / HANDOVER_DUEL_TIMING.totalSec);

  const duelScale = HANDOVER_DUEL_TIMING.duelCameraScale;
  const shouldTriggerDuelSound =
    elapsedSec >= HANDOVER_DUEL_TIMING.soundCueSec &&
    elapsedSec < HANDOVER_DUEL_TIMING.soundEndSec;

  // Camera scale per Design Spec 1.1:
  // 0.00-0.45s: easeOutCubic 1.00 -> 0.80
  // 0.45-4.25s: stable 0.80 (with +-0.014 impact wave during duel)
  // 4.25-4.85s: damped spring 0.80 -> 1.015 -> 1.00
  let cameraScale = 1.0;
  if (elapsedSec < 0.45) {
    cameraScale = lerp(1.0, duelScale, easeOutCubic(elapsedSec / 0.45));
  } else if (elapsedSec < 4.25) {
    const impactPulse =
      phase === 'duel'
        ? Math.sin((elapsedSec - HANDOVER_DUEL_TIMING.duelStartSec) * Math.PI * 2.2) * 0.012
        : 0;
    cameraScale = duelScale + impactPulse;
  } else if (elapsedSec < HANDOVER_DUEL_TIMING.totalSec) {
    const sp = (elapsedSec - 4.25) / (HANDOVER_DUEL_TIMING.totalSec - 4.25);
    cameraScale = Math.min(1.015, lerp(duelScale, 1.0, springRebound(sp)));
  } else {
    cameraScale = 1.0;
  }

  if (phase === 'enter') {
    const p = clamp01(elapsedSec / HANDOVER_DUEL_TIMING.enterEndSec);
    // P0-1 #2: 0.00-0.58s incoming walks to x=-0.68 (outside keyboard left edge, >=22px clear of seated resident)
    // 0.58-0.85s incoming lunges from -0.68 -> -0.35 while resident rises & shifts 0.0 -> +0.38 to meet at 0.85s
    const walkT = clamp01(elapsedSec / 0.58);
    const lungeT = clamp01((elapsedSec - 0.58) / (0.85 - 0.58));
    const incomingX =
      elapsedSec <= 0.58
        ? lerp(-1.24, -0.68, easeOutCubic(walkT))
        : lerp(-0.68, -0.35, easeInOutCubic(lungeT));
    const residentSideT = clamp01((elapsedSec - 0.55) / (0.85 - 0.55));
    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: incomingX,
        y: Math.abs(Math.sin(elapsedSec * Math.PI * 4.8)) * -0.025,
        facing: 'right',
        bodyArch: lerp(0.1, 0.58, p),
        puffScale: lerp(1.0, 1.06, p),
        earFlat: lerp(0.05, 0.58, p),
        earDroop: 0,
        tailLift: lerp(0.55, 0.9, p),
        walkCycle: elapsedSec * Math.PI * 9.6,
        headTilt: 0.04,
        fierceEye: lerp(0.25, 0.8, p),
        shockEye: 0,
        opacity: clamp01(elapsedSec / 0.18),
      },
      resident: {
        x: lerp(0.0, 0.38, easeInOutCubic(residentSideT)),
        y: Math.sin(residentSideT * Math.PI) * -0.02,
        facing: elapsedSec < 0.58 ? 'front' : 'left',
        bodyArch: lerp(0.0, 0.54, residentSideT),
        puffScale: lerp(1.0, 1.05, residentSideT),
        earFlat: lerp(0.0, 0.56, residentSideT),
        earDroop: 0,
        tailLift: lerp(0.35, 0.88, residentSideT),
        walkCycle: residentSideT * Math.PI * 4,
        headTilt: elapsedSec >= 0.3 ? -0.1 : 0,
        fierceEye: lerp(0.0, 0.78, residentSideT),
        shockEye: 0,
        opacity: 1,
      },
      sparkIntensity: 0,
      sparkPhase: 0,
      shouldTriggerDuelSound,
    };
  }

  if (phase === 'duel') {
    const p = clamp01(
      (elapsedSec - HANDOVER_DUEL_TIMING.duelStartSec) /
        (HANDOVER_DUEL_TIMING.duelEndSec - HANDOVER_DUEL_TIMING.duelStartSec),
    );
    const duelSec = elapsedSec - HANDOVER_DUEL_TIMING.duelStartSec;
    // Act 3 decisive push embedded at 3.45-3.65s
    const pushT = clamp01((elapsedSec - 3.45) / 0.2);
    const lunge = Math.sin(duelSec * Math.PI * 2.2) * 0.016 + pushT * 0.035;
    const jitter = Math.sin(duelSec * 44) * 0.006;
    const sparkPulse = 0.62 + 0.38 * Math.abs(Math.sin(duelSec * Math.PI * 6.0));
    const lateFade = clamp01((elapsedSec - 2.8) / 0.85);

    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: -0.35 + lunge + jitter,
        y: Math.abs(Math.sin(duelSec * 14)) * -0.01,
        facing: 'right',
        bodyArch: 0.96 + Math.sin(duelSec * 10) * 0.04,
        puffScale: 1.08 + Math.sin(duelSec * 16) * 0.015,
        earFlat: 1.0,
        earDroop: 0,
        tailLift: 1.0,
        walkCycle: 0,
        headTilt: 0.14 + Math.sin(duelSec * 12) * 0.04,
        fierceEye: 1.0,
        shockEye: 0,
        opacity: 1,
      },
      resident: {
        x: 0.35 - lunge * 0.6 + pushT * 0.09 - jitter,
        y: Math.abs(Math.cos(duelSec * 14)) * -0.01,
        facing: 'left',
        bodyArch: (0.94 - lateFade * 0.18 - pushT * 0.35) + Math.cos(duelSec * 10) * 0.04,
        puffScale: 1.07 - lateFade * 0.03,
        earFlat: 1.0 - pushT * 0.4,
        earDroop: pushT * 0.45,
        tailLift: 1.0 - lateFade * 0.25 - pushT * 0.3,
        walkCycle: 0,
        headTilt: -0.14 - Math.cos(duelSec * 12) * 0.04,
        fierceEye: 1.0 - pushT,
        shockEye: pushT,
        opacity: 1,
      },
      sparkIntensity: Math.min(1, sparkPulse + pushT * 0.25),
      sparkPhase: duelSec * 6.0,
      shouldTriggerDuelSound,
    };
  }

  if (phase === 'retreat') {
    const p = clamp01(
      (elapsedSec - HANDOVER_DUEL_TIMING.retreatStartSec) /
        (HANDOVER_DUEL_TIMING.retreatEndSec - HANDOVER_DUEL_TIMING.retreatStartSec),
    );
    const e = easeInOutCubic(p);
    const fadeOut = clamp01((p - 0.74) / 0.26);
    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: lerp(-0.31, -0.24, e),
        y: Math.abs(Math.sin(p * Math.PI * 2.5)) * -0.012,
        facing: 'right',
        bodyArch: lerp(0.85, 0.08, e),
        puffScale: lerp(1.08, 1.0, e),
        earFlat: lerp(0.9, 0.0, e),
        earDroop: 0,
        tailLift: lerp(0.9, 0.45, e),
        walkCycle: p * Math.PI * 2,
        headTilt: lerp(0.1, -0.04, e),
        fierceEye: lerp(0.8, 0.0, e),
        shockEye: 0,
        opacity: 1,
      },
      resident: {
        x: lerp(0.42, 1.32, e),
        y: Math.abs(Math.sin(p * Math.PI * 6.5)) * -0.04,
        facing: 'right',
        bodyArch: 0,
        puffScale: 0.96,
        earFlat: 0,
        earDroop: 1.0,
        tailLift: 0.1,
        walkCycle: p * Math.PI * 13.0,
        headTilt: 0.16,
        fierceEye: 0,
        shockEye: 0,
        opacity: 1 - fadeOut,
      },
      sparkIntensity: 0,
      sparkPhase: 0,
      shouldTriggerDuelSound: false,
    };
  }

  if (phase === 'settle') {
    const p = clamp01(
      (elapsedSec - HANDOVER_DUEL_TIMING.settleStartSec) /
        (HANDOVER_DUEL_TIMING.settleEndSec - HANDOVER_DUEL_TIMING.settleStartSec),
    );
    const e = easeOutCubic(p);
    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: lerp(-0.24, 0.0, e),
        y: Math.sin(p * Math.PI) * -0.02,
        facing: p < 0.42 ? 'right' : 'front',
        bodyArch: lerp(0.08, 0, e),
        puffScale: 1.0,
        earFlat: 0,
        earDroop: 0,
        tailLift: lerp(0.45, 0.2, e),
        walkCycle: p < 0.42 ? p * Math.PI * 3.5 : 0,
        headTilt: 0,
        fierceEye: 0,
        shockEye: 0,
        opacity: 1,
      },
      resident: {
        x: 1.35,
        y: 0,
        facing: 'right',
        bodyArch: 0,
        puffScale: 1.0,
        earFlat: 0,
        earDroop: 1.0,
        tailLift: 0,
        walkCycle: 0,
        headTilt: 0,
        fierceEye: 0,
        shockEye: 0,
        opacity: 0,
      },
      sparkIntensity: 0,
      sparkPhase: 0,
      shouldTriggerDuelSound: false,
    };
  }

  // done
  return {
    elapsedSec,
    phase: 'done',
    phaseProgress01: 1,
    totalProgress01: 1,
    cameraScale: 1.0,
    cameraOffsetY: 0,
    incoming: {
      x: 0,
      y: 0,
      facing: 'front',
      bodyArch: 0,
      puffScale: 1.0,
      earFlat: 0,
      earDroop: 0,
      tailLift: 0.2,
      walkCycle: 0,
      headTilt: 0,
      fierceEye: 0,
      shockEye: 0,
      opacity: 1,
    },
    resident: {
      x: 1.35,
      y: 0,
      facing: 'right',
      bodyArch: 0,
      puffScale: 1.0,
      earFlat: 0,
      earDroop: 1.0,
      tailLift: 0,
      walkCycle: 0,
      headTilt: 0,
      fierceEye: 0,
      shockEye: 0,
      opacity: 0,
    },
    sparkIntensity: 0,
    sparkPhase: 0,
    shouldTriggerDuelSound: false,
  };
}

export class HandoverDuelRunner {
  private active = false;
  private options: HandoverDuelOptions | null = null;
  private startedAtMs = 0;
  private lastPhase: HandoverDuelPhase | null = null;
  private soundTriggered = false;
  private onSoundCue: (() => void) | null = null;

  constructor(opts?: { onSoundCue?: () => void }) {
    this.onSoundCue = opts?.onSoundCue ?? null;
  }

  public start(options: HandoverDuelOptions, nowMs: number): void {
    // Re-entrant start cleanly supersedes any previous duel without firing stale onComplete
    this.active = true;
    this.options = options;
    this.startedAtMs = nowMs;
    this.lastPhase = 'enter';
    this.soundTriggered = false;
    options.onPhaseChange?.('enter');
  }

  public cancel(): boolean {
    if (!this.active) return false;
    this.active = false;
    this.options = null;
    this.lastPhase = null;
    this.soundTriggered = false;
    return true;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getPhase(): HandoverDuelPhase | null {
    return this.active ? this.lastPhase : null;
  }

  public getOptions(): HandoverDuelOptions | null {
    return this.options;
  }

  public step(nowMs: number): HandoverDuelFrame | null {
    if (!this.active || !this.options) return null;
    const elapsedSec = Math.max(0, (nowMs - this.startedAtMs) / 1000);
    const frame = sampleHandoverDuelFrame(elapsedSec);
    const opts = this.options;

    if (frame.phase !== this.lastPhase) {
      this.lastPhase = frame.phase;
      opts.onPhaseChange?.(frame.phase);
    }

    if (frame.shouldTriggerDuelSound && !this.soundTriggered) {
      this.soundTriggered = true;
      if (opts.playSound) {
        this.onSoundCue?.();
      }
    }

    if (frame.phase === 'done') {
      this.active = false;
      this.options = null;
      this.soundTriggered = false;
      opts.onComplete?.();
    }

    return frame;
  }
}
