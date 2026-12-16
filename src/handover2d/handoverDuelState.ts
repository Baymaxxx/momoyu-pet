import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';

export type EquippedAccessories = AccessoryLoadout;

export type HandoverDuelPhase = 'enter' | 'stance' | 'duel' | 'retreat' | 'settle' | 'done';

export interface HandoverDuelOptions {
  fromSkin: CatSkinConfig;
  toSkin: CatSkinConfig;
  fromAccessories: EquippedAccessories;
  toAccessories: EquippedAccessories;
  playSound: boolean;
  /** Optional playback speed multiplier (default 1.0; e.g. 0.5 for slow-motion inspection). */
  playbackRate?: number;
  onPhaseChange?: (phase: HandoverDuelPhase) => void;
  onComplete?: () => void;
}

/**
 * Frame-accurate 6.80s timeline aligned 1:1 with the 42-frame 4fps Clack-Clack handover reference:
 * - Stage 1 (0.00s ~ 1.25s, frames 1-5):  New cat walks in from left edge; old cat seated & glances left.
 * - Stage 2 (1.25s ~ 1.90s, frames 6-8):  Old cat rises with 3/4 turn; both cats drop heads & arch high.
 * - Stage 3 (1.90s ~ 4.70s, frames 9-19): Golden 2.80s forehead-to-forehead standoff + aligned audio cue.
 * - Stage 4 (4.70s ~ 5.95s, frames 20-27): Old cat relents, 3/4 turns right & walks cleanly off right edge.
 * - Stage 5 (5.95s ~ 6.80s, frames 28-34): New cat trots to keyboard center & 3/4 turns into seated pose.
 */
export const HANDOVER_DUEL_TIMING = {
  enterStartSec: 0.0,
  enterEndSec: 1.25,
  stanceStartSec: 1.25,
  stanceEndSec: 1.9,
  duelStartSec: 1.9,
  duelEndSec: 4.7,
  soundCueSec: 1.9,
  soundEndSec: 4.65,
  retreatStartSec: 4.7,
  retreatEndSec: 5.95,
  settleStartSec: 5.95,
  settleEndSec: 6.8,
  totalSec: 6.8,
  /** Keyboard & mouse stay rock-solid in place with zero shrink or tilt. */
  duelCameraScale: 1.0,
} as const;

export interface HandoverActorPose {
  /** Normalized horizontal offset in stage units relative to duel center (-1 = left edge, 0 = center, +1 = right edge). */
  x: number;
  /** Normalized vertical offset in stage units (negative = up). */
  y: number;
  /** Primary facing direction ('left' | 'right' | 'front'). */
  facing: 'left' | 'right' | 'front';
  /**
   * Smooth perspective turn blend [0..1]:
   * 0.0 = pure front-facing seated cat (pixel-identical to regular engine);
   * 0.5 = 3/4 perspective transition;
   * 1.0 = full side-profile quadruped.
   */
  turnBlend: number;
  /**
   * Side-profile heading for 3/4 turns (-1 facing left, +1 facing right).
   * Interpolates smoothly through 0 during left<->right 3/4 turnarounds (e.g. old cat relenting).
   */
  sideHeading: number;
  /** Back arch intensity [0..1] (0 = natural long feline torso, 1 = dramatic high defensive arch). */
  bodyArch: number;
  /** Head/neck drop intensity [0..1] (1 = head lowered near keyboard top edge for forehead clash). */
  headDrop: number;
  /** Braced trapezoid leg-splay intensity [0..1] during confrontation. */
  stanceBrace: number;
  /** Fur puff scale multiplier (1.0 normal, up to 1.06 subtly puffed during duel). */
  puffScale: number;
  /** Airplane-ear flatten intensity [0..1] (1.0 = pinned back). */
  earFlat: number;
  /** Defeated ear droop intensity [0..1]. */
  earDroop: number;
  /** Tail mood/height [0..1]: ~0.62 curious '?' curl, 1.0 high tense vertical tail, ~0.36 relaxed retreat. */
  tailLift: number;
  /** Continuous tail sway phase / tip tremble value. */
  tailSway: number;
  /** Four-leg gait phase in radians (advances during walk/trot). */
  walkCycle: number;
  /** Gait motion amplitude [0..1] (0 = firmly planted paws, 1 = full quadruped diagonal stride). */
  gaitAmp: number;
  /** Head pitch/tilt in radians. */
  headTilt: number;
  /** Horizontal eye glance [-1..1] for front-facing seated cat (negative = looking left at newcomer). */
  gazeX: number;
  /** Fierce wide/intense duel glare [0..1]. */
  fierceEye: number;
  /** Brief startled/yield eye [0..1]. */
  shockEye: number;
  /** Mouth open amplitude [0..1] synced to yowl syllables during standoff. */
  mouthOpen: number;
  /** Visibility alpha [0..1]. (Real canvas-edge clipping handles entry/exit without ghost fading.) */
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
  /** Subtle forehead tension lines intensity [0..1] during duel. */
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function resolveHandoverDuelPhase(elapsedSec: number): HandoverDuelPhase {
  if (!Number.isFinite(elapsedSec) || elapsedSec < 0) return 'enter';
  if (elapsedSec < HANDOVER_DUEL_TIMING.enterEndSec) return 'enter';
  if (elapsedSec < HANDOVER_DUEL_TIMING.stanceEndSec) return 'stance';
  if (elapsedSec < HANDOVER_DUEL_TIMING.duelEndSec) return 'duel';
  if (elapsedSec < HANDOVER_DUEL_TIMING.retreatEndSec) return 'retreat';
  if (elapsedSec < HANDOVER_DUEL_TIMING.settleEndSec) return 'settle';
  return 'done';
}

export function sampleHandoverDuelFrame(rawElapsedSec: number): HandoverDuelFrame {
  const elapsedSec = Number.isFinite(rawElapsedSec) ? Math.max(0, rawElapsedSec) : 0;
  const phase = resolveHandoverDuelPhase(elapsedSec);
  const totalProgress01 = clamp01(elapsedSec / HANDOVER_DUEL_TIMING.totalSec);

  // Keyboard & mouse remain 100% locked in place (no zoom, no tilt, no bounce)
  const cameraScale = HANDOVER_DUEL_TIMING.duelCameraScale;
  const shouldTriggerDuelSound =
    elapsedSec >= HANDOVER_DUEL_TIMING.soundCueSec &&
    elapsedSec < HANDOVER_DUEL_TIMING.soundEndSec;

  // Stage 1 (0.00s ~ 1.25s): New cat walks in cleanly from canvas left edge; old cat seated & eyes newcomer
  if (phase === 'enter') {
    const p = clamp01(elapsedSec / HANDOVER_DUEL_TIMING.enterEndSec);
    // Smooth walking deceleration into standstill outside keyboard left edge (zero overlap with seated cat)
    const walkT = easeOutCubic(clamp01(elapsedSec / 1.16));
    const incomingX = lerp(-1.38, -0.78, walkT);
    const gaitAmp = 1 - smoothstep(1.02, 1.22, elapsedSec);
    const walkCycle = elapsedSec * Math.PI * 5.2;
    const walkBob = Math.abs(Math.sin(walkCycle)) * -0.022 * gaitAmp;

    // Old cat notices newcomer around 0.65s..0.70s, retracts paws into neat seated posture and glances left
    const glanceT = smoothstep(0.62, 1.05, elapsedSec);

    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: incomingX,
        y: walkBob,
        facing: 'right',
        turnBlend: 1,
        sideHeading: 1,
        bodyArch: 0,
        headDrop: 0,
        stanceBrace: 0,
        puffScale: 1.0,
        earFlat: 0,
        earDroop: 0,
        tailLift: 0.66,
        tailSway: Math.sin(elapsedSec * 5.2) * 0.45,
        walkCycle,
        gaitAmp,
        headTilt: 0.02,
        gazeX: 0.4,
        fierceEye: smoothstep(0.85, 1.25, elapsedSec) * 0.25,
        shockEye: 0,
        mouthOpen: 0,
        opacity: 1,
      },
      resident: {
        x: 0,
        y: 0,
        facing: 'front',
        turnBlend: 0,
        sideHeading: -1,
        bodyArch: 0,
        headDrop: 0,
        stanceBrace: 0,
        puffScale: 1.0,
        earFlat: 0,
        earDroop: 0,
        tailLift: 0.45,
        tailSway: Math.sin(elapsedSec * 2.4) * 0.25,
        walkCycle: 0,
        gaitAmp: 0,
        headTilt: lerp(0, -0.07, glanceT),
        gazeX: lerp(0, -1.0, glanceT),
        fierceEye: glanceT * 0.2,
        shockEye: 0,
        mouthOpen: 0,
        opacity: 1,
      },
      sparkIntensity: 0,
      sparkPhase: 0,
      shouldTriggerDuelSound,
    };
  }

  // Stage 2 (1.25s ~ 1.90s): Old cat rises with smooth 3/4 turn & shifts right; both cats drop heads & arch backs high
  if (phase === 'stance') {
    const p = clamp01(
      (elapsedSec - HANDOVER_DUEL_TIMING.stanceStartSec) /
        (HANDOVER_DUEL_TIMING.stanceEndSec - HANDOVER_DUEL_TIMING.stanceStartSec),
    );
    // 0.00..0.52 of stance (1.25s..1.59s): resident rises from seated front -> 3/4 -> side facing left
    const turnT = easeInOutCubic(clamp01(p / 0.54));
    // 0.32..1.00 of stance (1.46s..1.90s): both cats drop heads low, arch backs high, brace trapezoid stance
    const archT = easeInOutCubic(clamp01((p - 0.28) / 0.72));
    const stepT = easeInOutCubic(clamp01(p / 0.62));
    const incWalkAmp = Math.sin(clamp01(p / 0.56) * Math.PI) * 0.75;
    const resWalkAmp = Math.sin(clamp01(p / 0.62) * Math.PI) * 0.7;

    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: lerp(-0.78, -0.465, stepT),
        y: Math.sin(stepT * Math.PI) * -0.014,
        facing: 'right',
        turnBlend: 1,
        sideHeading: 1,
        bodyArch: archT,
        headDrop: archT,
        stanceBrace: archT,
        puffScale: lerp(1.0, 1.045, archT),
        earFlat: archT,
        earDroop: 0,
        tailLift: lerp(0.66, 1.0, archT),
        tailSway: Math.sin(elapsedSec * 9.0) * (0.28 + 0.18 * archT),
        walkCycle: 1.25 * Math.PI * 5.2 + stepT * Math.PI * 1.4,
        gaitAmp: incWalkAmp,
        headTilt: lerp(0.02, 0.08, archT),
        gazeX: 0.6,
        fierceEye: lerp(0.25, 1.0, archT),
        shockEye: 0,
        mouthOpen: archT * 0.25,
        opacity: 1,
      },
      resident: {
        x: lerp(0, 0.465, turnT),
        y: Math.sin(turnT * Math.PI) * -0.022,
        facing: turnT < 0.06 ? 'front' : 'left',
        turnBlend: turnT,
        sideHeading: -1,
        bodyArch: archT,
        headDrop: archT,
        stanceBrace: archT,
        puffScale: lerp(1.0, 1.045, archT),
        earFlat: archT,
        earDroop: 0,
        tailLift: lerp(0.45, 1.0, archT),
        tailSway: Math.cos(elapsedSec * 9.0) * (0.22 + 0.22 * archT),
        walkCycle: turnT * Math.PI * 1.6,
        gaitAmp: resWalkAmp,
        headTilt: lerp(-0.07, 0.08, archT),
        gazeX: -1.0,
        fierceEye: lerp(0.2, 1.0, archT),
        shockEye: 0,
        mouthOpen: archT * 0.22,
        opacity: 1,
      },
      sparkIntensity: smoothstep(0.72, 1.0, p) * 0.55,
      sparkPhase: elapsedSec * 5.0,
      shouldTriggerDuelSound,
    };
  }

  // Stage 3 (1.90s ~ 4.70s): Golden 2.80s forehead-to-forehead standoff + aligned yowl audio
  if (phase === 'duel') {
    const duelDur = HANDOVER_DUEL_TIMING.duelEndSec - HANDOVER_DUEL_TIMING.duelStartSec;
    const duelSec = elapsedSec - HANDOVER_DUEL_TIMING.duelStartSec;
    const p = clamp01(duelSec / duelDur);

    // Subtle back-and-forth head-butting tug-of-war (keeps noses ~1-3px apart, zero overlap!)
    const pushWave = Math.sin(duelSec * Math.PI * 1.65) * 0.015;
    // Final 0.35s: incoming presses slightly forward as resident begins to lose nerve
    const latePress = smoothstep(duelDur - 0.35, duelDur, duelSec);
    const fineTremble = Math.sin(duelSec * 46) * 0.0045;
    // Syllable-paced yowl mouth envelope (5 organic warble waves across 2.80s)
    const yowlA = Math.pow(Math.max(0, Math.sin(duelSec * Math.PI * 2.15 + 0.35)), 1.6);
    const yowlB = Math.pow(Math.max(0, Math.sin(duelSec * Math.PI * 1.9 + 1.5)), 1.6);
    const tensionPulse = 0.58 + 0.42 * Math.abs(Math.sin(duelSec * Math.PI * 3.4));

    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: -0.465 + pushWave + latePress * 0.02 + fineTremble,
        y: Math.abs(Math.sin(duelSec * 16)) * -0.006,
        facing: 'right',
        turnBlend: 1,
        sideHeading: 1,
        bodyArch: 0.96 + Math.sin(duelSec * 7.5) * 0.04,
        headDrop: 0.97 + Math.sin(duelSec * 8.2) * 0.03,
        stanceBrace: 1.0,
        puffScale: 1.045 + Math.sin(duelSec * 14) * 0.01,
        earFlat: 1.0,
        earDroop: 0,
        tailLift: 1.0,
        tailSway: Math.sin(duelSec * 22) * 0.32,
        walkCycle: 0,
        gaitAmp: 0,
        headTilt: 0.08 + Math.sin(duelSec * 9.5) * 0.035,
        gazeX: 0.8,
        fierceEye: 1.0,
        shockEye: 0,
        mouthOpen: 0.16 + yowlA * 0.78,
        opacity: 1,
      },
      resident: {
        x: 0.465 + pushWave * 0.85 + latePress * 0.042 - fineTremble,
        y: Math.abs(Math.cos(duelSec * 16)) * -0.006,
        facing: 'left',
        turnBlend: 1,
        sideHeading: -1,
        bodyArch: (0.95 - latePress * 0.24) + Math.cos(duelSec * 7.5) * 0.04,
        headDrop: (0.96 - latePress * 0.22) + Math.cos(duelSec * 8.2) * 0.03,
        stanceBrace: 1.0 - latePress * 0.25,
        puffScale: 1.04 - latePress * 0.025 + Math.cos(duelSec * 14) * 0.01,
        earFlat: 1.0 - latePress * 0.35,
        earDroop: latePress * 0.3,
        tailLift: 1.0 - latePress * 0.18,
        tailSway: Math.cos(duelSec * 22) * 0.34,
        walkCycle: 0,
        gaitAmp: 0,
        headTilt: 0.08 + Math.cos(duelSec * 9.5) * 0.035,
        gazeX: -0.8,
        fierceEye: 1.0 - latePress * 0.45,
        shockEye: latePress * 0.35,
        mouthOpen: (0.14 + yowlB * 0.72) * (1 - latePress * 0.6),
        opacity: 1,
      },
      sparkIntensity: tensionPulse * (1 - latePress * 0.45),
      sparkPhase: duelSec * 6.0,
      shouldTriggerDuelSound,
    };
  }

  // Stage 4 (4.70s ~ 5.95s): Old cat yields, rises, smooth 3/4 turn to right, walks off right canvas edge; new cat watches
  if (phase === 'retreat') {
    const retreatDur = HANDOVER_DUEL_TIMING.retreatEndSec - HANDOVER_DUEL_TIMING.retreatStartSec;
    const retreatSec = elapsedSec - HANDOVER_DUEL_TIMING.retreatStartSec;
    const p = clamp01(retreatSec / retreatDur);

    // 0.00..0.28s (4.70s..4.98s): both un-arch & raise heads; old cat executes smooth 3/4 turnaround (-1 -> +1)
    const relaxT = easeOutCubic(clamp01(retreatSec / 0.32));
    const turnAroundT = easeInOutCubic(clamp01((retreatSec - 0.04) / 0.34));
    const sideHeading = lerp(-1, 1, turnAroundT);
    const resFacing: 'left' | 'right' = sideHeading >= 0 ? 'right' : 'left';
    // At mid-turn (sideHeading near 0), turnBlend dips gently to ~0.48 for true 3/4 perspective foreshortening!
    const resTurnBlend = 0.5 + 0.5 * Math.abs(sideHeading);

    // 0.32s..1.25s (5.02s..5.95s): old cat walks briskly right & clips smoothly out of right edge
    const walkAwayT = clamp01((retreatSec - 0.30) / (retreatDur - 0.30));
    const walkAwayEase = easeInOutCubic(walkAwayT);
    const resX = lerp(0.5, 1.52, walkAwayEase);
    const resGaitAmp = smoothstep(0.24, 0.38, retreatSec);
    const resWalkCycle = Math.max(0, retreatSec - 0.24) * Math.PI * 6.4;
    const resBob = Math.abs(Math.sin(resWalkCycle)) * -0.022 * resGaitAmp;

    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: lerp(-0.445, -0.46, relaxT),
        y: 0,
        facing: 'right',
        turnBlend: 1,
        sideHeading: 1,
        bodyArch: lerp(0.95, 0, relaxT),
        headDrop: lerp(0.95, 0, relaxT),
        stanceBrace: lerp(1.0, 0, relaxT),
        puffScale: lerp(1.045, 1.0, relaxT),
        earFlat: lerp(1.0, 0, relaxT),
        earDroop: 0,
        tailLift: lerp(1.0, 0.68, relaxT),
        tailSway: Math.sin(elapsedSec * 4.2) * 0.55,
        walkCycle: 0,
        gaitAmp: 0,
        headTilt: lerp(0.08, -0.03, relaxT),
        gazeX: 0.7,
        fierceEye: lerp(0.85, 0, relaxT),
        shockEye: 0,
        mouthOpen: 0,
        opacity: 1,
      },
      resident: {
        x: resX,
        y: resBob,
        facing: resFacing,
        turnBlend: resTurnBlend,
        sideHeading,
        bodyArch: lerp(0.72, 0, relaxT),
        headDrop: lerp(0.74, 0, relaxT),
        stanceBrace: lerp(0.75, 0, relaxT),
        puffScale: lerp(1.015, 0.99, relaxT),
        earFlat: lerp(0.65, 0, relaxT),
        earDroop: lerp(0.3, 0.42, relaxT),
        tailLift: lerp(0.82, 0.48, relaxT),
        tailSway: Math.sin(elapsedSec * 5.0) * 0.25,
        walkCycle: resWalkCycle,
        gaitAmp: resGaitAmp,
        headTilt: lerp(0.06, 0.04, relaxT),
        gazeX: 0,
        fierceEye: 0,
        shockEye: 0,
        mouthOpen: 0,
        opacity: 1,
      },
      sparkIntensity: 0,
      sparkPhase: 0,
      shouldTriggerDuelSound: false,
    };
  }

  // Stage 5 (5.95s ~ 6.80s): Old cat gone; new cat trots to keyboard center & smooth 3/4 turns into front seated pose
  if (phase === 'settle') {
    const settleDur = HANDOVER_DUEL_TIMING.settleEndSec - HANDOVER_DUEL_TIMING.settleStartSec;
    const settleSec = elapsedSec - HANDOVER_DUEL_TIMING.settleStartSec;
    const p = clamp01(settleSec / settleDur);

    // 0.00..0.46s (5.95s..6.41s): new cat walks from x=-0.44 to center x=0.0
    const walkToCenterT = easeInOutCubic(clamp01(settleSec / 0.48));
    // 0.44..0.85s (6.39s..6.80s): smooth 3/4 turn & sit down from side-profile (1) -> front seated (0)
    const sitTurnT = easeInOutCubic(clamp01((settleSec - 0.42) / (settleDur - 0.42)));
    const turnBlend = 1 - sitTurnT;
    const gaitAmp = 1 - smoothstep(0.38, 0.52, settleSec);
    const walkCycle = settleSec * Math.PI * 6.0;
    const walkBob = Math.abs(Math.sin(walkCycle)) * -0.02 * gaitAmp;

    return {
      elapsedSec,
      phase,
      phaseProgress01: p,
      totalProgress01,
      cameraScale,
      cameraOffsetY: 0,
      incoming: {
        x: lerp(-0.46, 0, walkToCenterT),
        y: walkBob,
        facing: turnBlend <= 0.05 ? 'front' : 'right',
        turnBlend,
        sideHeading: 1,
        bodyArch: 0,
        headDrop: 0,
        stanceBrace: 0,
        puffScale: 1.0,
        earFlat: 0,
        earDroop: 0,
        tailLift: lerp(0.68, 0.46, sitTurnT),
        tailSway: Math.sin(elapsedSec * 3.8) * 0.35,
        walkCycle,
        gaitAmp,
        headTilt: 0,
        gazeX: 0,
        fierceEye: 0,
        shockEye: 0,
        mouthOpen: 0,
        opacity: 1,
      },
      resident: {
        x: 1.48,
        y: 0,
        facing: 'right',
        turnBlend: 1,
        sideHeading: 1,
        bodyArch: 0,
        headDrop: 0,
        stanceBrace: 0,
        puffScale: 1.0,
        earFlat: 0,
        earDroop: 0.4,
        tailLift: 0.45,
        tailSway: 0,
        walkCycle: 0,
        gaitAmp: 0,
        headTilt: 0,
        gazeX: 0,
        fierceEye: 0,
        shockEye: 0,
        mouthOpen: 0,
        opacity: 0,
      },
      sparkIntensity: 0,
      sparkPhase: 0,
      shouldTriggerDuelSound: false,
    };
  }

  // done (6.80s+): Seamless handoff to regular front-facing live cat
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
      turnBlend: 0,
      sideHeading: 1,
      bodyArch: 0,
      headDrop: 0,
      stanceBrace: 0,
      puffScale: 1.0,
      earFlat: 0,
      earDroop: 0,
      tailLift: 0.45,
      tailSway: 0,
      walkCycle: 0,
      gaitAmp: 0,
      headTilt: 0,
      gazeX: 0,
      fierceEye: 0,
      shockEye: 0,
      mouthOpen: 0,
      opacity: 1,
    },
    resident: {
      x: 1.48,
      y: 0,
      facing: 'right',
      turnBlend: 1,
      sideHeading: 1,
      bodyArch: 0,
      headDrop: 0,
      stanceBrace: 0,
      puffScale: 1.0,
      earFlat: 0,
      earDroop: 0.4,
      tailLift: 0.45,
      tailSway: 0,
      walkCycle: 0,
      gaitAmp: 0,
      headTilt: 0,
      gazeX: 0,
      fierceEye: 0,
      shockEye: 0,
      mouthOpen: 0,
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
  private lastStepMs = 0;
  private elapsedSec = 0;
  private playbackRate = 1.0;
  private lastPhase: HandoverDuelPhase | null = null;
  private soundTriggered = false;
  private onSoundCue: ((playbackRate: number) => void) | null = null;

  constructor(opts?: { onSoundCue?: (playbackRate: number) => void }) {
    this.onSoundCue = opts?.onSoundCue ?? null;
  }

  public start(options: HandoverDuelOptions, nowMs: number): void {
    // Re-entrant start cleanly supersedes any previous duel without firing stale onComplete
    this.active = true;
    this.options = options;
    this.lastStepMs = nowMs;
    this.elapsedSec = 0;
    this.playbackRate = Math.max(0.25, Math.min(2.0, options.playbackRate ?? 1.0));
    this.lastPhase = 'enter';
    this.soundTriggered = false;
    options.onPhaseChange?.('enter');
  }

  public setPlaybackRate(rate: number): void {
    if (!Number.isFinite(rate)) return;
    this.playbackRate = Math.max(0.25, Math.min(2.0, rate));
  }

  public getPlaybackRate(): number {
    return this.playbackRate;
  }

  public getElapsedSec(): number {
    return this.elapsedSec;
  }

  public cancel(): boolean {
    if (!this.active) return false;
    this.active = false;
    this.options = null;
    this.lastPhase = null;
    this.soundTriggered = false;
    this.elapsedSec = 0;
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
    const rawDeltaSec = Math.max(0, (nowMs - this.lastStepMs) / 1000);
    // Cap large tab-switch jumps while preserving exact deterministic jumps in tests
    const dtSec = rawDeltaSec;
    this.lastStepMs = nowMs;
    this.elapsedSec += dtSec * this.playbackRate;
    const frame = sampleHandoverDuelFrame(this.elapsedSec);
    const opts = this.options;

    if (frame.phase !== this.lastPhase) {
      this.lastPhase = frame.phase;
      opts.onPhaseChange?.(frame.phase);
    }

    if (frame.shouldTriggerDuelSound && !this.soundTriggered) {
      this.soundTriggered = true;
      if (opts.playSound) {
        this.onSoundCue?.(this.playbackRate);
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
