/**
 * Live desktop cat system-op reaction controller for all 7 OS operations + 2 keyboard bursts.
 *
 * Renders crisp hand-drawn warm-ink vector props directly through KuroCatEngine's
 * SystemReaction2DHook (keeping the user's keyboard/desk, cat coat/custom skin, and
 * wardrobe accessories 100% intact) with safe fallback in 3D mode.
 */

import type {
  Fishing2DRenderContext,
  KuroCatEngine,
  SystemReaction2DHook,
  SystemReaction2DPose,
} from './catEngine';
import { SystemReactionFoleyAudio, type SystemReactionAudioGates } from './systemReactionAudio';
import {
  SYSTEM_REACTION_CONSTANTS,
  SystemReactionCoordinator,
  type ActiveReactionState,
  type BurstKeyModifiers,
  type ReactionCatId,
  type SystemOpPayload,
  type SystemReactionOp,
} from './systemReactionCore';

interface FlyItem {
  kind: 'paper' | 'fishbone' | 'sand' | 'dust' | 'sweat';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  scale: number;
  age: number;
  life: number;
  seed: number;
  tint: string;
}

interface TriggerOptions {
  bypassCooldown?: boolean;
  forceBubble?: boolean;
  forwardToCursor?: boolean;
}

function isMonitorOp(op: SystemReactionOp): boolean {
  return op !== 'save_burst' && op !== 'undo_burst';
}

interface CuePoint {
  t: number;
  fired: boolean;
  idx: number;
}

export interface SystemReactionControllerOptions {
  getEngine2D: () => KuroCatEngine | null;
  is3DMode?: () => boolean;
  isBlocked?: () => boolean;
  audioGates?: Partial<SystemReactionAudioGates>;
  onBubble?: (text: string | null, fadeOut?: boolean) => void;
  onCursorReaction?: (op: SystemReactionOp, count: number) => void;
  onComplete?: (op: SystemReactionOp) => void;
}

const INK = '#3c2d23';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class SystemReactionController {
  private readonly opts: SystemReactionControllerOptions;
  private readonly audio: SystemReactionFoleyAudio;
  private readonly coordinator: SystemReactionCoordinator;

  private active: ActiveReactionState | null = null;
  private breed: string | undefined;
  private playbackRate = 1.0;
  // One display beat per distinct monitor event. The seven operations fit
  // in a single bounded batch, including the longer first dig at 340 ms.
  private pending: { payload: SystemOpPayload; options?: TriggerOptions; receivedAtMs: number }[] = [];
  private displayed = 0;
  private frameDt = 0;
  private elapsed = 0;
  private duration = 1.0;
  private hitstopLeft = 0;
  private cues: CuePoint[] = [];
  private items: FlyItem[] = [];
  private bubbleTimer: number | null = null;
  private fallback3dTimer: number | null = null;

  // Dynamic visual state per frame
  private broomVisible = 0;
  private broomAngle = -0.35;
  private broomBend = 0;
  private sweepArcAlpha = 0;
  private sweepArcProgress = 0;
  private windBend = 0;
  private breathCloudP = 0;
  private starP = 0;
  private alertAlpha = 0;
  private stampMarks = 0;
  private sandPileProgress = 0;
  private permSlapFired = false;
  private permStarP = 0;

  constructor(opts: SystemReactionControllerOptions) {
    this.opts = opts;
    this.audio = new SystemReactionFoleyAudio(opts.audioGates);
    this.coordinator = new SystemReactionCoordinator({
      isBlocked: () => this.isBlocked(),
      onBubbleChange: (text, fadeOut) => this.handleBubbleChange(text, fadeOut),
    });
  }

  private isBlocked(): boolean {
    return Boolean(this.opts.isBlocked?.() ||
      (!this.opts.is3DMode?.() && this.opts.getEngine2D()?.isBusyForSystemReaction()));
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setEnabled(enabled: boolean): void {
    this.coordinator.setEnabled(enabled);
    if (!enabled) {
      this.cancel();
    }
  }

  public isEnabled(): boolean {
    return this.coordinator.isEnabled();
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.25, Math.min(2.0, rate));
  }

  public getPlaybackRate(): number {
    return this.playbackRate;
  }

  public isActive(): boolean {
    return this.active !== null;
  }

  public getActiveOp(): SystemReactionOp | null {
    return this.active?.op ?? null;
  }

  public onCatChanged(breed: string): void {
    if (this.breed === breed) return;
    if (this.breed !== undefined) this.cancel();
    this.breed = breed;
    this.coordinator.onCatChanged(breed);
  }

  private get presented(): boolean {
    return this.displayed + 1e-6 >= (this.active?.op === 'file_trash' ? 0.40 : 0.28);
  }

  public trigger(payload: SystemOpPayload, options?: TriggerOptions): boolean {
    const now = performance.now();
    const canSequence = this.active && isMonitorOp(this.active.op) && isMonitorOp(payload.op)
      && !this.opts.is3DMode?.() && this.opts.getEngine2D();
    if (canSequence) {
      this.dropExpired(now);
      if (this.active?.op === payload.op || this.pending.some(p => p.payload.op === payload.op)) return false;
      if (!this.presented || this.pending.length) {
        if (this.pending.length >= 6 || this.coordinator.rejection(payload.op, now, options?.bypassCooldown)) return false;
        this.pending.push({ payload, options, receivedAtMs: now });
        return true;
      }
    }
    return this.play(payload, options, now, Boolean(canSequence));
  }

  private dropExpired(now: number): void {
    while (this.pending.length && this.pending[0].receivedAtMs + 2200 <= now) this.pending.shift();
  }

  private play(payload: SystemOpPayload, options: TriggerOptions | undefined, now: number, replacePresented: boolean, receivedAtMs = now): boolean {
    const decision = this.coordinator.tryTrigger(payload, now, { ...options, replacePresented, receivedAtMs });
    if (!decision.accepted || !decision.reaction) {
      return false;
    }
    this.startReaction(decision.reaction);
    if (options?.forwardToCursor) {
      this.opts.onCursorReaction?.(decision.reaction.op, decision.reaction.count);
    }
    return true;
  }

  public onGlobalKeyDown(vk: number, mods: BurstKeyModifiers): boolean {
    const decision = this.coordinator.recordGlobalKeyDown(vk, mods, performance.now());
    if (!decision || !decision.accepted || !decision.reaction) {
      return false;
    }
    this.startReaction(decision.reaction);
    // Frontend-detected bursts forward directly to native global cat cursor too!
    this.opts.onCursorReaction?.(decision.reaction.op, decision.reaction.count);
    return true;
  }

  public onPageHidden(): void {
    const redraw = this.active && !this.opts.is3DMode?.();
    this.cancel();
    // Clearing the hook alone leaves the last canvas pixels in a suspended WK view.
    if (redraw) this.opts.getEngine2D()?.renderOnce();
  }

  public cancel(): void {
    this.pending.length = 0;
    if (this.fallback3dTimer !== null) {
      window.clearTimeout(this.fallback3dTimer);
      this.fallback3dTimer = null;
    }
    this.active = null;
    this.items.length = 0;
    this.cues.length = 0;
    this.audio.stopAll();
    this.coordinator.cancel();
    this.opts.getEngine2D()?.setSystemReactionHook(null);
    this.clearBubbleTimer();
  }

  private clearBubbleTimer(): void {
    if (this.bubbleTimer !== null) {
      window.clearTimeout(this.bubbleTimer);
      this.bubbleTimer = null;
    }
  }

  private handleBubbleChange(text: string | null, fadeOut = false): void {
    this.clearBubbleTimer();
    this.opts.onBubble?.(text, fadeOut);
    if (text) {
      this.bubbleTimer = window.setTimeout(() => {
        this.bubbleTimer = null;
        this.coordinator.clearBubble(true);
      }, SYSTEM_REACTION_CONSTANTS.BUBBLE_DURATION_MS);
    }
  }

  private startReaction(state: ActiveReactionState): void {
    // Drop even the previously scheduled tails, without touching other pet audio.
    this.audio.stopAll();
    if (this.fallback3dTimer !== null) {
      window.clearTimeout(this.fallback3dTimer);
      this.fallback3dTimer = null;
    }
    if (!isMonitorOp(state.op)) this.pending.length = 0;
    this.displayed = 0;
    this.frameDt = 0;
    this.active = state;
    this.elapsed = 0;
    this.duration = state.durationMs / 1000;
    this.hitstopLeft = 0;
    this.items.length = 0;
    this.cues.length = 0;

    this.broomVisible = 0;
    this.broomAngle = -0.35;
    this.broomBend = 0;
    this.sweepArcAlpha = 0;
    this.sweepArcProgress = 0;
    this.windBend = 0;
    this.breathCloudP = 0;
    this.starP = 0;
    this.alertAlpha = 0;
    this.stampMarks = 0;
    this.sandPileProgress = 0;
    this.permSlapFired = false;
    this.permStarP = 0;

    this.setupCues(state);

    // 3D mode safe fallback: play Foley SFX + personality bubble without touching 2D engine
    if (this.opts.is3DMode?.() || !this.opts.getEngine2D()) {
      this.pending.length = 0;
      this.playImmediate3DFallbackAudio(state);
      this.fallback3dTimer = window.setTimeout(() => {
        this.fallback3dTimer = null;
        const doneOp = this.active?.op;
        this.active = null;
        this.coordinator.finishActive();
        if (doneOp) this.opts.onComplete?.(doneOp);
      }, state.durationMs);
      return;
    }

    const hook: SystemReaction2DHook = {
      step: (dt) => this.stepPose(dt),
      drawBehindCat: (rc) => this.drawBehindCat(rc),
      drawHeadOverlay: (rc) => this.drawHeadOverlay(rc),
      drawForeground: (rc) => this.drawForeground(rc),
    };
    this.opts.getEngine2D()?.setSystemReactionHook(hook);
  }

  private playImmediate3DFallbackAudio(state: ActiveReactionState): void {
    switch (state.op) {
      case 'trash_empty':
        this.audio.playBroomSwish(0, state.bulk, this.playbackRate);
        break;
      case 'file_copy':
        this.audio.playPaperScoop(false, this.playbackRate);
        break;
      case 'file_cut':
        this.audio.playPaperScoop(true, this.playbackRate);
        break;
      case 'file_paste':
        this.audio.playPaperSlap(this.playbackRate);
        break;
      case 'file_trash':
        this.audio.playSandDig(0, this.playbackRate);
        break;
      case 'file_delete_perm':
        this.audio.playSlapFly(this.playbackRate);
        break;
      case 'screenshot':
        this.audio.playCameraShutter(this.playbackRate);
        break;
      case 'save_burst':
        this.audio.playPawStamp(0, this.playbackRate);
        break;
      case 'undo_burst':
        this.audio.playUndoRewind(this.playbackRate);
        break;
    }
  }

  private setupCues(state: ActiveReactionState): void {
    switch (state.op) {
      case 'trash_empty':
        this.cues = state.bulk
          ? [
              { t: 0.10, fired: false, idx: 100 }, // rustle
              { t: 0.31, fired: false, idx: 0 },
              { t: 0.58, fired: false, idx: 1 },
              { t: 0.85, fired: false, idx: 2 },
              { t: 1.12, fired: false, idx: 3 },
              { t: 1.44, fired: false, idx: 200 }, // clap
              { t: 1.66, fired: false, idx: 300 }, // sigh+purr
            ]
          : [
              { t: 0.10, fired: false, idx: 100 },
              { t: 0.34, fired: false, idx: 0 },
              { t: 0.64, fired: false, idx: 1 },
              { t: 0.94, fired: false, idx: 2 },
              { t: 1.28, fired: false, idx: 200 },
              { t: 1.45, fired: false, idx: 300 },
            ];
        break;
      case 'file_copy':
      case 'file_cut':
        this.cues = [{ t: 0.08, fired: false, idx: 0 }];
        break;
      case 'file_paste':
        this.cues = [{ t: 0.14, fired: false, idx: 0 }];
        break;
      case 'file_trash':
        this.cues = [
          { t: 0.34, fired: false, idx: 0 },
          { t: 0.56, fired: false, idx: 1 },
          { t: 0.78, fired: false, idx: 2 },
          { t: 1.00, fired: false, idx: 10 }, // paw shake
        ];
        break;
      case 'file_delete_perm':
        this.cues = [{ t: 0.21, fired: false, idx: 0 }];
        break;
      case 'screenshot':
        this.cues = [{ t: 0.22, fired: false, idx: 0 }];
        break;
      case 'save_burst':
        this.cues = [
          { t: 0.20, fired: false, idx: 0 },
          { t: 0.46, fired: false, idx: 1 },
          { t: 0.72, fired: false, idx: 2 },
        ];
        break;
      case 'undo_burst':
        this.cues = [{ t: 0.12, fired: false, idx: 0 }];
        break;
    }
  }

  private stepPose(rawDt: number): SystemReaction2DPose | null {
    // The user may have picked up the pet between the two beats.
    if (this.isBlocked()) {
      this.cancel();
      return null;
    }
    if (this.pending.length) {
      const now = performance.now();
      this.dropExpired(now);
      if (this.presented && this.pending.length) {
        const { payload, options, receivedAtMs } = this.pending.shift()!;
        if (!this.play(payload, options, now, true, receivedAtMs)) this.pending.length = 0;
      }
    }
    const state = this.active;
    if (!state) return null;

    // Compress only a backlog (at least two successors). Count the same
    // animation time for cues and painted beats. Singles and pairs keep
    // their original pacing, as do user gestures and keyboard bursts.
    const rate = this.pending.length > 1 && isMonitorOp(state.op) ? 1.45 : 1;
    this.frameDt = Math.min(0.05, Math.max(0, rawDt)) * rate;
    const dt = this.frameDt * this.playbackRate;
    if (this.hitstopLeft > 0) {
      this.hitstopLeft = Math.max(0, this.hitstopLeft - dt);
    } else {
      this.elapsed += dt;
    }

    // Advance flying particles
    this.stepParticles(dt);

    // Fire timed foley & particle cues
    for (const cue of this.cues) {
      if (!cue.fired && this.elapsed >= cue.t) {
        cue.fired = true;
        this.fireCue(state, cue.idx);
      }
    }

    let pose: SystemReaction2DPose;
    switch (state.op) {
      case 'trash_empty':
        pose = this.computeTrashEmptyPose(state, this.elapsed);
        break;
      case 'file_copy':
      case 'file_cut':
        pose = this.computeFileCopyCutPose(state, this.elapsed);
        break;
      case 'file_paste':
        pose = this.computeFilePastePose(this.elapsed);
        break;
      case 'file_trash':
        pose = this.computeFileTrashPose(this.elapsed);
        break;
      case 'file_delete_perm':
        pose = this.computeFileDeletePermPose(this.elapsed);
        break;
      case 'screenshot':
        pose = this.computeScreenshotPose(this.elapsed);
        break;
      case 'save_burst':
        pose = this.computeSaveBurstPose(this.elapsed);
        break;
      case 'undo_burst':
        pose = this.computeUndoBurstPose(this.elapsed);
        break;
    }

    if (this.elapsed >= this.duration) {
      this.pending.length = 0;
      const doneOp = state.op;
      this.active = null;
      this.windBend = 0;
      this.broomVisible = 0;
      this.coordinator.finishActive();
      this.opts.getEngine2D()?.setSystemReactionHook(null);
      this.opts.onComplete?.(doneOp);
    }

    return pose;
  }

  private fireCue(state: ActiveReactionState, idx: number): void {
    const rate = this.playbackRate;
    switch (state.op) {
      case 'trash_empty': {
        if (idx === 100) {
          this.audio.playPaperRustle(rate);
        } else if (idx === 200) {
          this.audio.playPawClap(rate);
          this.spawnDustBurst(210, 290, 4, 'dust');
        } else if (idx === 300) {
          this.audio.playSatisfiedSighPurr(rate);
        } else {
          this.audio.playBroomSwish(idx, state.bulk, rate);
          this.hitstopLeft = state.bulk ? 0.036 : 0.04;
          const count = state.bulk ? 3 : 2;
          const tints = ['#fffaf0', '#f7efe0', '#efe4d0'];
          for (let i = 0; i < count; i++) {
            this.items.push({
              kind: 'paper',
              x: 158 + (i - 1) * 18,
              y: 324 + (i % 2) * 8,
              vx: (state.bulk ? 390 : 320) + i * 48,
              vy: -(215 + i * 34),
              rot: i * 1.1,
              vrot: 8.5 + i * 2.2,
              scale: 0.92 + (i % 2) * 0.14,
              age: 0,
              life: 0.78,
              seed: 101 + idx * 31 + i * 17,
              tint: tints[(idx + i) % tints.length],
            });
          }
          if (state.bulk && (idx === 1 || idx === 3)) {
            this.audio.playFishboneClack();
            this.items.push({
              kind: 'fishbone',
              x: 175,
              y: 318,
              vx: 410,
              vy: -260,
              rot: -0.3,
              vrot: idx === 1 ? 9.2 : -9.8,
              scale: 1.0,
              age: 0,
              life: 0.85,
              seed: 707 + idx * 19,
              tint: '#fff9ed',
            });
          }
          this.spawnDustBurst(178, 326, state.bulk ? 4 : 3, 'dust');
        }
        break;
      }
      case 'file_copy':
        this.audio.playPaperScoop(false, rate);
        break;
      case 'file_cut':
        this.audio.playPaperScoop(true, rate);
        break;
      case 'file_paste':
        this.audio.playPaperSlap(rate);
        this.spawnDustBurst(210, 322, 3, 'dust');
        break;
      case 'file_trash':
        if (idx === 10) {
          this.audio.playPawShake(rate);
        } else {
          this.audio.playSandDig(idx, rate);
          this.sandPileProgress = clamp01((idx + 1) / 3);
          for (let s = 0; s < 5; s++) {
            this.items.push({
              kind: 'sand',
              x: 248 + (Math.random() - 0.5) * 18,
              y: 326,
              vx: 45 + Math.random() * 85,
              vy: -(85 + Math.random() * 90),
              rot: Math.random() * Math.PI,
              vrot: 4,
              scale: 0.8 + Math.random() * 0.5,
              age: 0,
              life: 0.42,
              seed: 51 + idx * 13 + s,
              tint: '#d9c29e',
            });
          }
        }
        break;
      case 'file_delete_perm':
        this.permSlapFired = true;
        this.hitstopLeft = 0.055; // Crisp 55ms impact hitstop!
        this.audio.playSlapFly(rate);
        this.items.push({
          kind: 'paper',
          x: 224,
          y: 298,
          vx: 540,
          vy: -290,
          rot: 0.2,
          vrot: 15,
          scale: 1.05,
          age: 0,
          life: 0.45,
          seed: 313,
          tint: '#fffaf0',
        });
        this.spawnDustBurst(220, 304, 4, 'dust');
        break;
      case 'screenshot':
        this.audio.playCameraShutter(rate);
        break;
      case 'save_burst':
        this.stampMarks = Math.min(3, idx + 1);
        this.audio.playPawStamp(idx, rate);
        for (let d = 0; d < 2; d++) {
          this.items.push({
            kind: 'sweat',
            x: 152 + (d === 0 ? -12 : 118),
            y: 162,
            vx: d === 0 ? -56 : 56,
            vy: -95 - Math.random() * 35,
            rot: 0,
            vrot: 0,
            scale: 1.0,
            age: 0,
            life: 0.46,
            seed: 90 + idx * 7 + d,
            tint: '#8fd2f6',
          });
        }
        break;
      case 'undo_burst':
        this.audio.playUndoRewind(rate);
        break;
    }
  }

  private spawnDustBurst(x: number, y: number, count: number, kind: 'dust'): void {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.85 + (i / Math.max(1, count - 1)) * Math.PI * 0.7;
      this.items.push({
        kind,
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 10,
        vx: Math.cos(ang) * (55 + Math.random() * 55),
        vy: Math.sin(ang) * (40 + Math.random() * 45) - 18,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 3,
        scale: 0.75 + Math.random() * 0.55,
        age: 0,
        life: 0.36 + Math.random() * 0.14,
        seed: 17 + i * 29,
        tint: '#f3ece2',
      });
    }
  }

  private stepParticles(dt: number): void {
    const gravity = 760;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age >= it.life) {
        this.items.splice(i, 1);
        continue;
      }
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      if (it.kind === 'dust') {
        it.vx *= Math.pow(0.24, dt);
        it.vy *= Math.pow(0.32, dt);
      } else {
        it.vy += gravity * dt;
      }
      it.rot += it.vrot * dt;
    }
  }

  // =========================================================================
  // 1. Trash Empty (approved prototype timing & choreography)
  // =========================================================================
  private computeTrashEmptyPose(state: ActiveReactionState, t: number): SystemReaction2DPose {
    const bulk = state.bulk;
    const sweepStart = bulk ? 0.26 : 0.28;
    const sweepEnd = bulk ? 1.34 : 1.18;
    const sweepCount = bulk ? 4 : 3;
    const sweepSpan = (sweepEnd - sweepStart) / sweepCount;

    let headTilt = 0;
    let eyeLookX = 0;
    let eyeLookY = 0;
    let faceTurnX = 0;
    let happy = false;
    let curious = 0;
    let hopY = 0;
    let tailBoost = 1.0;
    let catLeanDeg = 0;
    let catScaleX = 1;
    let catScaleY = 1;
    let catShiftX = 0;
    let stageShakeX = 0;
    let stageShakeY = 0;

    this.alertAlpha = 0;
    this.sweepArcAlpha = 0;
    this.sweepArcProgress = 0;
    this.broomBend = 0;
    this.windBend = 0;
    this.breathCloudP = 0;
    this.starP = 0;

    if (t < sweepStart) {
      const p = clamp01(t / sweepStart);
      this.broomVisible = clamp01(easeOutBack(clamp01((t - 0.03) / (sweepStart - 0.03))));
      this.broomAngle = lerp(-0.92, -0.58, p);
      this.alertAlpha = Math.sin(p * Math.PI);
      curious = 1;
      eyeLookX = -0.8;
      eyeLookY = 0.25;
      faceTurnX = -6 * easeOutCubic(p);
      headTilt = -0.09 * easeOutCubic(p);
      const crouch = Math.sin(p * Math.PI);
      catScaleX = 1 + crouch * 0.045;
      catScaleY = 1 - crouch * 0.055;
      catLeanDeg = -3.2 * easeOutCubic(p);
      hopY = crouch * 4.2;
      tailBoost = 4.2;
    } else if (t < sweepEnd) {
      this.broomVisible = 1;
      const localT = t - sweepStart;
      const sweepIdx = Math.min(sweepCount - 1, Math.floor(localT / sweepSpan));
      const u = clamp01((localT - sweepIdx * sweepSpan) / sweepSpan);
      let swing = 0;
      if (u < 0.24) {
        const k = easeInOutCubic(u / 0.24);
        swing = lerp(-0.45, -1.0, k);
        this.broomBend = -0.35 * k;
      } else if (u < 0.72) {
        const k = easeOutCubic((u - 0.24) / 0.48);
        swing = lerp(-1.0, 1.08, k);
        const peak = Math.sin(k * Math.PI);
        this.broomBend = peak * (bulk ? 1.25 : 0.85);
        this.sweepArcAlpha = peak;
        this.sweepArcProgress = k;
      } else {
        const k = easeInOutCubic((u - 0.72) / 0.28);
        swing = lerp(1.08, -0.45, k);
        this.broomBend = lerp(0.35, -0.2, k);
      }

      this.broomAngle = swing * (bulk ? 0.96 : 0.82) + 0.14;
      eyeLookX = clamp01((swing + 1) * 0.5) * 1.4 - 0.7;
      eyeLookY = 0.22;
      faceTurnX = swing * (bulk ? 10 : 8);
      headTilt = swing * (bulk ? 0.14 : 0.11);
      hopY = -Math.abs(swing) * (bulk ? 6.0 : 4.0);
      tailBoost = bulk ? 11.5 : 7.8;

      const impulse = Math.sin(clamp01((u - 0.24) / 0.52) * Math.PI);
      catLeanDeg = swing * (bulk ? 7.5 : 5.4);
      catScaleX = 1 + impulse * (bulk ? 0.072 : 0.048);
      catScaleY = 1 - impulse * (bulk ? 0.052 : 0.036);
      catShiftX = swing * (bulk ? 8 : 5.5);

      if (bulk) {
        this.windBend = 0.48 + 0.52 * Math.max(0, impulse);
        const shakeAmp = 2.5 * (0.45 + 0.55 * impulse);
        stageShakeX = Math.sin(t * 68) * shakeAmp;
        stageShakeY = Math.cos(t * 53) * (shakeAmp * 0.65);
      } else {
        this.windBend = 0.14 * Math.max(0, impulse);
      }
    } else {
      const endElapsed = t - sweepEnd;
      const shrinkP = clamp01(endElapsed / 0.11);
      this.broomVisible = Math.max(0, 1 - easeOutCubic(shrinkP));
      this.broomAngle = lerp(0.45, -0.25, shrinkP);
      this.windBend = Math.max(0, (1 - clamp01(endElapsed / 0.18)) * (bulk ? 0.52 : 0.14));

      const clapLocal = endElapsed - 0.1;
      const sighLocal = endElapsed - (bulk ? 0.32 : 0.27);
      if (clapLocal >= 0 && clapLocal < 0.24) {
        const beat = Math.abs(Math.sin((clapLocal / 0.24) * Math.PI * 2));
        catScaleX = 1 + beat * 0.035;
        catScaleY = 1 - beat * 0.03;
        hopY = -beat * 3.5;
        headTilt = (clapLocal < 0.12 ? -1 : 1) * 0.05;
        tailBoost = 3.5;
      }
      if (sighLocal >= 0) {
        const sp = clamp01(sighLocal / 0.38);
        happy = true;
        this.breathCloudP = clamp01(sighLocal / 0.36);
        this.starP = clamp01(sighLocal / 0.42);
        this.applyCatFinisher(state.catId, sp, (adj) => {
          headTilt = adj.headTilt ?? headTilt;
          faceTurnX = adj.faceTurnX ?? faceTurnX;
          hopY = adj.hopY ?? hopY;
          catLeanDeg = adj.catLeanDeg ?? catLeanDeg;
          catScaleX = adj.catScaleX ?? catScaleX;
          catScaleY = adj.catScaleY ?? catScaleY;
          tailBoost = adj.tailBoost ?? tailBoost;
        });
      }
    }

    return {
      headTilt,
      eyeLookX,
      eyeLookY,
      faceTurnX,
      happy,
      curious,
      hopY,
      tailBoost,
      catLeanDeg,
      catScaleX,
      catScaleY,
      catShiftX,
      stageShakeX,
      stageShakeY,
      windBend: this.windBend,
      overrideFrontPaws: true,
    };
  }

  private applyCatFinisher(
    catId: ReactionCatId,
    sp: number,
    apply: (adj: Partial<SystemReaction2DPose>) => void,
  ): void {
    if (catId === 'black') {
      apply({ headTilt: -0.045 * Math.sin(sp * Math.PI), catScaleY: 1 + Math.sin(sp * Math.PI) * 0.028, tailBoost: 1.8 });
    } else if (catId === 'calico') {
      apply({
        headTilt: Math.sin(sp * Math.PI * 2.2) * 0.15,
        faceTurnX: Math.sin(sp * Math.PI * 2) * 5,
        hopY: -Math.sin(sp * Math.PI) * 4.2,
        catLeanDeg: Math.sin(sp * Math.PI * 2) * 3.2,
        tailBoost: 6.0,
      });
    } else {
      apply({
        headTilt: Math.sin(sp * Math.PI * 1.4) * 0.09,
        catScaleX: 1 + Math.sin(sp * Math.PI) * 0.04,
        catScaleY: 1 - Math.sin(sp * Math.PI) * 0.032,
        tailBoost: 5.2,
      });
    }
  }

  // =========================================================================
  // 2. File Copy & File Cut (1.15s)
  // =========================================================================
  private computeFileCopyCutPose(state: ActiveReactionState, t: number): SystemReaction2DPose {
    const isCut = state.op === 'file_cut';
    const isStack = state.op === 'file_copy' && state.count >= 3;
    const u = clamp01(t / this.duration);

    if (isCut) {
      // Sneaky tiptoe glance with flattened attitude
      const sneak = Math.sin(u * Math.PI);
      return {
        headTilt: -0.11 * sneak + Math.sin(u * Math.PI * 3) * 0.04,
        eyeLookX: u < 0.55 ? 0.85 : -0.75,
        eyeLookY: 0.12,
        faceTurnX: (u < 0.55 ? 7 : -6) * sneak,
        cross: 0.35 * sneak,
        hopY: 5 * sneak,
        catLeanDeg: -4.2 * sneak,
        catScaleX: 1 + 0.05 * sneak,
        catScaleY: 1 - 0.065 * sneak,
        catShiftX: -7 * easeOutCubic(clamp01(u * 1.4)) * (1 - clamp01((u - 0.72) / 0.28)),
        tailBoost: 3.5,
        overrideFrontPaws: true,
      };
    }

    if (isStack) {
      // Balancing a heavy wobble stack of files!
      const wobble = Math.sin(t * 14) * (1 - clamp01((u - 0.8) / 0.2));
      return {
        headTilt: wobble * 0.12,
        eyeLookX: wobble * 0.4,
        eyeLookY: -0.25,
        faceTurnX: wobble * 5,
        curious: 0.7,
        hopY: -Math.abs(wobble) * 3,
        catLeanDeg: wobble * 5.2,
        catScaleX: 1 + Math.abs(wobble) * 0.035,
        catScaleY: 1 - Math.abs(wobble) * 0.03,
        tailBoost: 6.8,
        overrideFrontPaws: true,
      };
    }

    // Single scroll proud hug & bob
    const proud = Math.sin(u * Math.PI);
    return {
      headTilt: Math.sin(u * Math.PI * 2.4) * 0.12,
      eyeLookX: 0.15,
      eyeLookY: 0.1,
      faceTurnX: Math.sin(u * Math.PI * 2) * 4,
      happy: u > 0.22 && u < 0.88,
      hopY: -proud * 5.5,
      catLeanDeg: Math.sin(u * Math.PI * 2) * 3.0,
      catScaleX: 1 + proud * 0.03,
      catScaleY: 1 - proud * 0.025,
      tailBoost: 5.5,
      overrideFrontPaws: true,
    };
  }

  // =========================================================================
  // 3. File Paste (0.95s, hot-swaps seamlessly from copy/cut)
  // =========================================================================
  private computeFilePastePose(t: number): SystemReaction2DPose {
    const u = clamp01(t / this.duration);
    this.starP = u > 0.35 ? clamp01((u - 0.35) / 0.55) : 0;

    if (u < 0.25) {
      // Slap paper scroll down onto desk
      const k = easeOutCubic(u / 0.25);
      return {
        headTilt: lerp(-0.08, 0.06, k),
        eyeLookY: 0.45,
        hopY: lerp(-6, 4.5, k),
        catScaleX: 1 + k * 0.06,
        catScaleY: 1 - k * 0.06,
        tailBoost: 5.0,
        overrideFrontPaws: true,
      };
    }
    if (u < 0.62) {
      // Smooth flat with both paws
      const s = (u - 0.25) / 0.37;
      return {
        headTilt: Math.sin(s * Math.PI * 2) * 0.07,
        eyeLookY: 0.4,
        faceTurnX: Math.sin(s * Math.PI * 2) * 4.5,
        happy: true,
        hopY: 1.5,
        tailBoost: 4.2,
        overrideFrontPaws: true,
      };
    }
    // Cute head tilt + blink finish
    const f = (u - 0.62) / 0.38;
    return {
      headTilt: 0.14 * Math.sin(f * Math.PI),
      happy: true,
      hopY: -Math.sin(f * Math.PI) * 3.2,
      tailBoost: 3.0,
      overrideFrontPaws: true,
    };
  }

  // =========================================================================
  // 4. File Trash (1.25s: sniff -> disgust -> 3x bury in sand -> paw shake)
  // =========================================================================
  private computeFileTrashPose(t: number): SystemReaction2DPose {
    if (t < 0.28) {
      // Lean forward & sniff
      const p = clamp01(t / 0.28);
      return {
        headTilt: 0.1 * p,
        eyeLookX: 0.55,
        eyeLookY: 0.45,
        faceTurnX: 6 * p,
        curious: 0.9,
        catLeanDeg: 4.5 * p,
        hopY: 3.5 * p,
        tailBoost: 2.5,
        overrideFrontPaws: true,
      };
    }
    if (t < 0.92) {
      // Disgusted squint + 3x rapid sand-burying strokes
      const local = (t - 0.28) / 0.64;
      const stroke = Math.sin(local * Math.PI * 6);
      return {
        headTilt: -0.12 + stroke * 0.04,
        eyeLookX: 0.45,
        eyeLookY: 0.35,
        faceTurnX: 5 + stroke * 3,
        cross: 0.85,
        catLeanDeg: 3.2 + stroke * 2.5,
        catScaleX: 1 + Math.abs(stroke) * 0.035,
        catScaleY: 1 - Math.abs(stroke) * 0.03,
        tailBoost: 7.0,
        overrideFrontPaws: true,
      };
    }
    // Fastidious paw shake x2
    const shake = Math.sin(((t - 0.92) / 0.33) * Math.PI * 4);
    return {
      headTilt: -0.09 + shake * 0.05,
      eyeLookX: -0.4,
      eyeLookY: -0.1,
      cross: 0.55,
      catLeanDeg: -3.0 + shake * 2.2,
      tailBoost: 4.5,
      overrideFrontPaws: true,
    };
  }

  // =========================================================================
  // 5. File Delete Perm (1.30s: 0.20s windup -> decisive slap -> 55ms hitstop -> distant star)
  // =========================================================================
  private computeFileDeletePermPose(t: number): SystemReaction2DPose {
    this.permStarP = t >= 0.62 ? clamp01((t - 0.62) / 0.52) : 0;

    if (t < 0.20) {
      // Determined wind-up crouch
      const p = easeInOutCubic(t / 0.20);
      return {
        headTilt: -0.14 * p,
        eyeLookX: 0.65,
        eyeLookY: 0.2,
        faceTurnX: -7 * p,
        cross: 0.75 * p,
        catLeanDeg: -6.5 * p,
        catScaleX: 1 + 0.07 * p,
        catScaleY: 1 - 0.08 * p,
        hopY: 5.5 * p,
        tailBoost: 5.5,
        overrideFrontPaws: true,
      };
    }
    if (t < 0.56) {
      // Decisive slap follow-through!
      const k = easeOutCubic((t - 0.20) / 0.36);
      const impact = Math.sin(Math.min(1, k * 2) * Math.PI);
      return {
        headTilt: lerp(-0.14, 0.16, k),
        eyeLookX: 0.9,
        eyeLookY: -0.15,
        faceTurnX: lerp(-7, 11, k),
        cross: 0.5 * (1 - k),
        catLeanDeg: lerp(-6.5, 8.5, k),
        catScaleX: 1 + impact * 0.08,
        catScaleY: 1 - impact * 0.06,
        catShiftX: lerp(-4, 10, k),
        hopY: -impact * 6.5,
        stageShakeX: k < 0.35 ? Math.sin(t * 95) * 3.0 : 0,
        tailBoost: 10.0,
        overrideFrontPaws: true,
      };
    }
    // Cool satisfied watch as distant star twinkles
    const f = clamp01((t - 0.56) / 0.74);
    return {
      headTilt: lerp(0.16, 0.0, easeOutCubic(f)),
      eyeLookX: 0.75 * (1 - f * 0.6),
      eyeLookY: -0.35 * (1 - f * 0.5),
      happy: f > 0.2,
      catLeanDeg: lerp(8.5, 0, easeOutCubic(f)),
      catShiftX: lerp(10, 0, easeOutCubic(f)),
      tailBoost: 3.0,
      overrideFrontPaws: true,
    };
  }

  // =========================================================================
  // 6. Screenshot (1.20s: instant upright pose + tilt + paw gesture + retro viewfinder flash)
  // =========================================================================
  private computeScreenshotPose(t: number): SystemReaction2DPose {
    const u = clamp01(t / this.duration);
    const settle = easeOutBack(clamp01(t / 0.18));
    const exitFade = 1 - clamp01((u - 0.82) / 0.18);
    const poseAmt = Math.min(1, settle) * exitFade;

    return {
      headTilt: 0.14 * poseAmt,
      eyeLookX: 0,
      eyeLookY: -0.05,
      faceTurnX: 0,
      happy: t >= 0.18 && u < 0.88,
      hopY: -4.5 * poseAmt,
      catScaleX: 1 - 0.025 * poseAmt,
      catScaleY: 1 + 0.045 * poseAmt,
      tailBoost: 3.2,
      overrideFrontPaws: true,
    };
  }

  // =========================================================================
  // 7a. Save Burst (1.25s: 3x paw rubber stamp "DONG-DONG-DONG!" + sweat drops)
  // =========================================================================
  private computeSaveBurstPose(t: number): SystemReaction2DPose {
    const u = clamp01(t / this.duration);
    if (t < 0.92) {
      const cycle = (t / 0.92) * 3;
      const local = cycle - Math.floor(cycle);
      const slam = local < 0.38 ? easeOutCubic(local / 0.38) : 1 - easeInOutCubic((local - 0.38) / 0.62);
      return {
        headTilt: (slam - 0.5) * 0.14,
        eyeLookY: 0.35,
        hopY: lerp(-7, 5, slam),
        catLeanDeg: lerp(-3, 5.5, slam),
        catScaleX: 1 + slam * 0.065,
        catScaleY: 1 - slam * 0.065,
        stageShakeY: local > 0.3 && local < 0.48 ? 2.4 : 0,
        tailBoost: 9.0,
        overrideFrontPaws: true,
      };
    }
    const f = clamp01((u - 0.74) / 0.26);
    return {
      headTilt: 0.08 * (1 - f),
      happy: true,
      hopY: -Math.sin(f * Math.PI) * 3.5,
      tailBoost: 4.0,
      overrideFrontPaws: true,
    };
  }

  // =========================================================================
  // 7b. Undo Burst (1.30s: paws clutching head + trembling shock + comic swirl)
  // =========================================================================
  private computeUndoBurstPose(t: number): SystemReaction2DPose {
    const u = clamp01(t / this.duration);
    const env = Math.sin(clamp01(u * 1.1) * Math.PI);
    const shiver = Math.sin(t * 58) * env;
    return {
      headTilt: shiver * 0.065,
      eyeLookX: Math.sin(t * 32) * 0.35,
      eyeLookY: -0.15,
      curious: 1.0,
      hopY: -4 * env + Math.abs(shiver) * 2,
      catScaleX: 1 - 0.03 * env,
      catScaleY: 1 + 0.04 * env,
      stageShakeX: shiver * 2.2,
      tailBoost: 11.0,
      overrideFrontPaws: true,
    };
  }

  // =========================================================================
  // Vector Rendering Passes (behind cat / head overlay / foreground props + paws)
  // =========================================================================

  private drawBehindCat(rc: Fishing2DRenderContext): void {
    const state = this.active;
    if (!state) return;
    const { ctx, catCenterX, catBaseY } = rc;

    if (state.op === 'trash_empty' && this.windBend > 0.22) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.45, this.windBend * 0.45);
      ctx.strokeStyle = '#9a846e';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const y = catBaseY - 190 + i * 44;
        const offset = ((this.elapsed * 420 + i * 70) % 120) - 40;
        const x1 = catCenterX - 135 + offset;
        const len = 42 + (i % 2) * 26;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x1 + len, y - 3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawHeadOverlay(rc: Fishing2DRenderContext): void {
    const state = this.active;
    if (!state) return;
    const { ctx, headX, headY, crownX, crownY, headTilt } = rc;

    // Alert rays on trash_empty anticipation
    if (state.op === 'trash_empty' && this.alertAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = this.alertAlpha * 0.85;
      ctx.strokeStyle = '#d47438';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      for (const r of [
        { ox: -48, oy: -44, dx: -9, dy: -13 },
        { ox: -34, oy: -54, dx: -4, dy: -14 },
        { ox: 46, oy: -44, dx: 9, dy: -13 },
      ]) {
        ctx.beginPath();
        ctx.moveTo(crownX + r.ox, crownY + r.oy);
        ctx.lineTo(crownX + r.ox + r.dx, crownY + r.oy + r.dy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Breath cloud on trash_empty finisher
    if (state.op === 'trash_empty' && this.breathCloudP > 0.02 && this.breathCloudP < 1) {
      const p = this.breathCloudP;
      const alpha = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75;
      const bx = headX + 34 + p * 36;
      const by = headY + 20 - p * 12;
      const sc = (state.bulk ? 1.15 : 0.9) * (0.72 + p * 0.45);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha) * 0.86;
      ctx.translate(bx, by);
      ctx.scale(sc, sc);
      ctx.fillStyle = '#fffdf8';
      ctx.strokeStyle = '#7c6a5b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-8, 2, 7.5, 0, Math.PI * 2);
      ctx.arc(2, -2, 9.5, 0, Math.PI * 2);
      ctx.arc(12, 3, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Sparkle stars on trash_empty / file_paste
    if (this.starP > 0.02 && this.starP < 1) {
      const p = this.starP;
      const alpha = p < 0.2 ? p / 0.2 : 1 - Math.max(0, (p - 0.55) / 0.45);
      const stars =
        state.op === 'trash_empty' && state.bulk
          ? [
              { ox: -54, oy: -52, s: 1.05, delay: 0 },
              { ox: 58, oy: -58, s: 1.2, delay: 0.08 },
              { ox: 12, oy: -76, s: 0.85, delay: 0.16 },
            ]
          : [{ ox: 52, oy: -56, s: 1.05, delay: 0 }];
      for (const st of stars) {
        const lp = clamp01((p - st.delay) / (1 - st.delay));
        if (lp <= 0) continue;
        const pop = Math.sin(Math.min(1, lp * 1.45) * Math.PI * 0.5);
        this.drawFourPointStar(
          ctx,
          crownX + st.ox + Math.sin(headTilt) * 8,
          crownY + st.oy - lp * 14,
          10.5 * st.s * pop,
          Math.max(0, alpha) * 0.95,
        );
      }
    }

    // Sneaky comic dashes on file_cut
    if (state.op === 'file_cut') {
      const fade = Math.sin(clamp01(this.elapsed / this.duration) * Math.PI);
      ctx.save();
      ctx.globalAlpha = fade * 0.78;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 2; i++) {
        const x = crownX - 52 - i * 10;
        const y = crownY - 20 - i * 10;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 10, y - 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Retro hand-drawn viewfinder frame + soft warm-white flash on screenshot
    if (state.op === 'screenshot') {
      const u = clamp01(this.elapsed / this.duration);
      const fade = Math.min(1, u * 6) * Math.min(1, (1 - u) * 3.5);
      const left = headX - 88;
      const top = crownY - 46;
      const w = 176;
      const h = 152;
      const arm = 22;

      if (this.elapsed >= 0.20 && this.elapsed <= 0.44) {
        const flashP = (this.elapsed - 0.20) / 0.24;
        ctx.save();
        ctx.globalAlpha = (1 - flashP) * 0.46;
        ctx.fillStyle = '#fffdf7';
        ctx.beginPath();
        ctx.roundRect(left, top, w, h, 14);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = fade * 0.92;
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 5.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawCorners = () => {
        ctx.beginPath();
        ctx.moveTo(left + arm, top); ctx.lineTo(left, top); ctx.lineTo(left, top + arm);
        ctx.moveTo(left + w - arm, top); ctx.lineTo(left + w, top); ctx.lineTo(left + w, top + arm);
        ctx.moveTo(left + arm, top + h); ctx.lineTo(left, top + h); ctx.lineTo(left, top + h - arm);
        ctx.moveTo(left + w - arm, top + h); ctx.lineTo(left + w, top + h); ctx.lineTo(left + w, top + h - arm);
        ctx.stroke();
      };
      drawCorners();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      drawCorners();

      // Tiny viewfinder REC / shutter dot
      ctx.fillStyle = '#d85b3a';
      ctx.beginPath();
      ctx.arc(left + w - 16, top + 16, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Distant star twinkle on file_delete_perm
    if (state.op === 'file_delete_perm' && this.permStarP > 0 && this.permStarP < 1) {
      const sp = this.permStarP;
      const alpha = Math.sin(sp * Math.PI);
      this.drawFourPointStar(
        ctx,
        Math.min(rc.logicalW - 26, headX + 126),
        Math.max(26, crownY - 28),
        14 * (0.4 + 0.8 * alpha),
        alpha,
      );
    }

    // Comic swirl overhead on undo_burst
    if (state.op === 'undo_burst') {
      const u = clamp01(this.elapsed / this.duration);
      const alpha = Math.min(1, u * 6) * Math.min(1, (1 - u) * 3.5);
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.translate(crownX, crownY - 46);
      ctx.rotate(-this.elapsed * 7.2);
      ctx.lineCap = 'round';
      const drawSpiral = () => {
        ctx.beginPath();
        const steps = 32;
        for (let i = 0; i <= steps; i++) {
          const p = i / steps;
          const ang = p * 4.6 * Math.PI;
          const r = 3 + p * 22;
          const x = Math.cos(ang) * r;
          const y = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 5.4;
      drawSpiral();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      drawSpiral();
      ctx.restore();
    }
  }

  private drawForeground(rc: Fishing2DRenderContext): void {
    const state = this.active;
    if (!state) return;

    switch (state.op) {
      case 'trash_empty':
        this.drawTrashEmptyForeground(rc, state);
        break;
      case 'file_copy':
      case 'file_cut':
        this.drawFileCopyCutForeground(rc, state);
        break;
      case 'file_paste':
        this.drawFilePasteForeground(rc);
        break;
      case 'file_trash':
        this.drawFileTrashForeground(rc);
        break;
      case 'file_delete_perm':
        this.drawFileDeletePermForeground(rc);
        break;
      case 'screenshot':
        this.drawScreenshotForeground(rc);
        break;
      case 'save_burst':
        this.drawSaveBurstForeground(rc);
        break;
      case 'undo_burst':
        this.drawUndoBurstForeground(rc);
        break;
    }

    // Render all shared active flying particles on top
    this.renderParticles(rc.ctx);
    // No credit for unpainted step() calls or duplicate draws of the same frame.
    this.displayed += this.frameDt;
    this.frameDt = 0;
  }

  private drawTrashEmptyForeground(rc: Fishing2DRenderContext, state: ActiveReactionState): void {
    const { ctx, leftShoulder, rightShoulder, catCenterX, catBaseY } = rc;
    const t = this.elapsed;
    const bulk = state.bulk;
    const sweepStart = bulk ? 0.26 : 0.28;
    const sweepEnd = bulk ? 1.34 : 1.18;

    let lx = leftShoulder.x - 16;
    let ly = catBaseY - 12;
    let rx = rightShoulder.x + 14;
    let ry = catBaseY - 14;
    let ls = 0;
    let rs = 0;

    if (t < sweepStart) {
      const p = easeOutBack(clamp01(t / sweepStart));
      lx = lerp(leftShoulder.x - 10, leftShoulder.x - 24, p);
      ly = lerp(catBaseY - 6, catBaseY - 26, p);
      rx = lerp(rightShoulder.x + 10, catCenterX + 42, p);
      ry = lerp(catBaseY - 6, catBaseY - 42, p);
    } else if (t < sweepEnd) {
      const swing = Math.sin(this.broomAngle);
      rx = catCenterX + 18 + swing * (bulk ? 52 : 42);
      ry = catBaseY - 36 + Math.abs(swing) * 14;
      rs = 0.16;
      lx = leftShoulder.x - 24 - swing * 12;
      ly = catBaseY - 30 - swing * 8;
    } else {
      const endElapsed = t - sweepEnd;
      const clapLocal = endElapsed - 0.1;
      if (clapLocal >= 0 && clapLocal < 0.26) {
        const u = ((clapLocal / 0.26) * 2) % 1;
        const close = Math.sin(u * Math.PI);
        lx = lerp(catCenterX - 38, catCenterX - 11, close);
        rx = lerp(catCenterX + 38, catCenterX + 11, close);
        ly = catBaseY - 46 - close * 6;
        ry = catBaseY - 46 - close * 6;
        ls = close * 0.28;
        rs = close * 0.28;
      } else if (clapLocal >= 0.26) {
        const s = easeOutCubic(clamp01((clapLocal - 0.26) / 0.26));
        lx = lerp(catCenterX - 34, catCenterX - 24, s);
        rx = lerp(catCenterX + 34, catCenterX + 24, s);
        ly = lerp(catBaseY - 42, catBaseY - 6, s);
        ry = lerp(catBaseY - 42, catBaseY - 6, s);
      } else {
        const p = easeOutCubic(clamp01(endElapsed / 0.1));
        lx = lerp(leftShoulder.x - 24, catCenterX - 38, p);
        ly = lerp(catBaseY - 30, catBaseY - 46, p);
        rx = lerp(catCenterX + 36, catCenterX + 38, p);
        ry = lerp(catBaseY - 36, catBaseY - 46, p);
      }
    }

    rc.drawArm('left', leftShoulder.x, leftShoulder.y, lx, ly, ls);
    if (this.sweepArcAlpha > 0.04) {
      this.drawSweepWindArcs(ctx, catCenterX, catBaseY - 8, this.sweepArcProgress, this.sweepArcAlpha, bulk);
    }
    if (this.broomVisible > 0.02) {
      this.drawHandDrawnBroom(
        ctx,
        rx,
        ry,
        this.broomAngle,
        this.broomVisible * (bulk ? 1.18 : 1.08),
        this.broomBend,
      );
    }
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, rx, ry, rs);
  }

  private drawFileCopyCutForeground(rc: Fishing2DRenderContext, state: ActiveReactionState): void {
    const { ctx, leftShoulder, rightShoulder, catCenterX, catBaseY } = rc;
    const u = clamp01(this.elapsed / this.duration);
    const lift = Math.sin(Math.min(1, u * 1.15) * Math.PI);
    const isStack = state.op === 'file_copy' && state.count >= 3;
    const wobble = isStack ? Math.sin(this.elapsed * 14) * 7 : Math.sin(u * Math.PI * 2) * 3;

    const px = catCenterX + wobble;
    const py = catBaseY - 48 - lift * 14;

    if (isStack) {
      // Mini stack of 4 kraft files wobbling between paws
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(wobble * 0.02);
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate((i % 2 === 0 ? -1 : 1) * (i * 2.4), -i * 11);
        ctx.rotate((i - 1.5) * 0.045);
        this.drawKraftSheet(ctx, 42, 16, i === 3);
        ctx.restore();
      }
      ctx.restore();
    } else {
      // Single cozy tied kraft paper scroll
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((state.op === 'file_cut' ? -0.14 : 0.08) + wobble * 0.015);
      this.drawKraftScroll(ctx, 1.05);
      ctx.restore();
    }

    rc.drawArm('left', leftShoulder.x, leftShoulder.y, px - 26, py + 4, 0.14);
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, px + 26, py + 4, 0.14);
  }

  private drawFilePasteForeground(rc: Fishing2DRenderContext): void {
    const { ctx, leftShoulder, rightShoulder, catCenterX, catBaseY } = rc;
    const u = clamp01(this.elapsed / this.duration);
    const drop = easeOutCubic(clamp01(u / 0.24));
    const py = lerp(catBaseY - 62, catBaseY - 12, drop);
    const flatX = 1 + drop * 0.18;
    const flatY = 1 - drop * 0.22;

    // Paper sheet slapping flat on desk
    ctx.save();
    ctx.globalAlpha = 1 - clamp01((u - 0.78) / 0.22);
    ctx.translate(catCenterX, py + 4);
    ctx.scale(flatX, flatY);
    this.drawKraftSheet(ctx, 56, 30, true);
    ctx.restore();

    const pat = u > 0.24 && u < 0.65 ? Math.sin(((u - 0.24) / 0.41) * Math.PI * 2) * 14 : 0;
    rc.drawArm('left', leftShoulder.x, leftShoulder.y, catCenterX - 22 - Math.abs(pat) * 0.5, py - 4, 0.22);
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, catCenterX + 22 + Math.abs(pat) * 0.5, py - 4, 0.22);
  }

  private drawFileTrashForeground(rc: Fishing2DRenderContext): void {
    const { ctx, leftShoulder, rightShoulder, catCenterX, catBaseY } = rc;
    const t = this.elapsed;
    const moundX = catCenterX + 54;
    const moundY = catBaseY - 4;

    // Crumpled paper being buried into the corner sand mound
    const buryP = clamp01((t - 0.30) / 0.52);
    if (buryP < 0.95) {
      this.drawCrumpledPaper(ctx, moundX, moundY - 8 + buryP * 10, 0.88 * (1 - buryP * 0.45), 0.3, 1 - buryP * 0.85, 42, '#fffaf0');
    }

    // Mini warm sand mound growing over the 3 digging strokes
    const pileR = 14 + this.sandPileProgress * 18;
    if (pileR > 14 || t > 0.28) {
      ctx.save();
      ctx.globalAlpha = 1 - clamp01((t - 1.05) / 0.2);
      ctx.fillStyle = '#e2cca8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(moundX - pileR, moundY + 6);
      ctx.quadraticCurveTo(moundX, moundY - pileR * 0.75, moundX + pileR, moundY + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    let rx = rightShoulder.x + 18;
    let ry = catBaseY - 14;
    if (t >= 0.28 && t < 0.92) {
      const stroke = Math.sin(((t - 0.28) / 0.64) * Math.PI * 6);
      rx = moundX - 10 + stroke * 18;
      ry = moundY - 12 - Math.abs(stroke) * 8;
    } else if (t >= 0.92) {
      const flick = Math.sin(((t - 0.92) / 0.33) * Math.PI * 4);
      rx = rightShoulder.x + 24 + flick * 12;
      ry = catBaseY - 44 + flick * 6;
    }
    rc.drawArm('left', leftShoulder.x, leftShoulder.y, leftShoulder.x - 14, catBaseY - 8, 0.05);
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, rx, ry, 0.16);
  }

  private drawFileDeletePermForeground(rc: Fishing2DRenderContext): void {
    const { ctx, leftShoulder, rightShoulder, catCenterX, catBaseY } = rc;
    const t = this.elapsed;

    // Crumpled paper waiting before slap
    if (!this.permSlapFired) {
      this.drawCrumpledPaper(ctx, catCenterX + 38, catBaseY - 18, 1.0, 0.25, 1, 313, '#fffaf0');
    }

    // Comic speed lines right at slap moment
    if (t >= 0.20 && t <= 0.50) {
      const p = (t - 0.20) / 0.30;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const y = catBaseY - 46 + i * 16;
        ctx.beginPath();
        ctx.moveTo(catCenterX + 16 + p * 25, y);
        ctx.lineTo(catCenterX + 110 + p * 65, y - 28);
        ctx.stroke();
      }
      ctx.strokeStyle = '#d47438';
      ctx.lineWidth = 2.0;
      for (let i = 0; i < 3; i++) {
        const y = catBaseY - 46 + i * 16;
        ctx.beginPath();
        ctx.moveTo(catCenterX + 20 + p * 25, y);
        ctx.lineTo(catCenterX + 102 + p * 65, y - 26);
        ctx.stroke();
      }
      ctx.restore();
    }

    let rx = rightShoulder.x + 14;
    let ry = catBaseY - 14;
    if (t < 0.20) {
      const p = easeInOutCubic(t / 0.20);
      rx = lerp(rightShoulder.x + 12, catCenterX - 28, p);
      ry = lerp(catBaseY - 12, catBaseY - 52, p);
    } else if (t < 0.56) {
      const k = easeOutCubic((t - 0.20) / 0.36);
      rx = lerp(catCenterX - 28, catCenterX + 82, k);
      ry = lerp(catBaseY - 52, catBaseY - 42, k);
    } else {
      const f = easeOutCubic(clamp01((t - 0.56) / 0.45));
      rx = lerp(catCenterX + 82, rightShoulder.x + 14, f);
      ry = lerp(catBaseY - 42, catBaseY - 10, f);
    }

    rc.drawArm('left', leftShoulder.x, leftShoulder.y, leftShoulder.x - 16, catBaseY - 14, 0.08);
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, rx, ry, t >= 0.20 && t < 0.35 ? 0.32 : 0.12);
  }

  private drawScreenshotForeground(rc: Fishing2DRenderContext): void {
    const { leftShoulder, rightShoulder, catBaseY, headX, headY } = rc;
    const u = clamp01(this.elapsed / this.duration);
    const pose = easeOutBack(clamp01(this.elapsed / 0.20)) * (1 - clamp01((u - 0.82) / 0.18));

    // Polite resting left paw + raised cute right paw near cheek posing for camera!
    rc.drawArm('left', leftShoulder.x, leftShoulder.y, leftShoulder.x + 4, catBaseY - 10, 0.08);
    rc.drawArm(
      'right',
      rightShoulder.x,
      rightShoulder.y,
      lerp(rightShoulder.x + 10, headX + 46, clamp01(pose)),
      lerp(catBaseY - 10, headY + 14, clamp01(pose)),
      0.18,
    );
  }

  private drawSaveBurstForeground(rc: Fishing2DRenderContext): void {
    const { ctx, leftShoulder, rightShoulder, catCenterX, catBaseY } = rc;
    const t = this.elapsed;

    // Up to 3 red-terracotta paw ink stamps left on the desk!
    const markOffsets = [-44, 0, 44];
    for (let i = 0; i < this.stampMarks; i++) {
      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - clamp01((t - 1.0) / 0.25));
      ctx.translate(catCenterX + markOffsets[i], catBaseY - 4);
      ctx.rotate((i - 1) * 0.14);
      ctx.fillStyle = '#cf4d36';
      ctx.beginPath();
      ctx.ellipse(0, 2, 10, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      for (const [tx, ty] of [[-9, -7], [0, -10], [9, -7]]) {
        ctx.beginPath();
        ctx.arc(tx, ty, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Wooden rubber stamp held by right paw slamming down 3x
    const stampCycle = t < 0.92 ? (t / 0.92) * 3 : 2.99;
    const idx = Math.min(2, Math.floor(stampCycle));
    const local = stampCycle - idx;
    const down = local < 0.38 ? easeOutCubic(local / 0.38) : 1 - easeInOutCubic((local - 0.38) / 0.62);
    const sx = catCenterX + markOffsets[idx];
    const sy = lerp(catBaseY - 76, catBaseY - 16, down);

    if (t < 1.05) {
      ctx.save();
      ctx.globalAlpha = 1 - clamp01((t - 0.9) / 0.15);
      ctx.translate(sx, sy);
      // Wooden knob handle
      ctx.fillStyle = '#d7ad6d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -18, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Stamp base block
      ctx.fillStyle = '#b98348';
      ctx.beginPath();
      ctx.roundRect(-16, -6, 32, 14, 4);
      ctx.fill();
      ctx.stroke();
      // Red rubber bottom pad
      ctx.fillStyle = '#cf4d36';
      ctx.beginPath();
      ctx.roundRect(-14, 6, 28, 5, 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    rc.drawArm('left', leftShoulder.x, leftShoulder.y, leftShoulder.x - 16, catBaseY - 16, 0.08);
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, sx + 4, sy - 16, down * 0.25);
  }

  private drawUndoBurstForeground(rc: Fishing2DRenderContext): void {
    const { leftShoulder, rightShoulder, headX, headY } = rc;
    const u = clamp01(this.elapsed / this.duration);
    const env = clamp01(Math.sin(Math.min(1, u * 1.15) * Math.PI) * 1.35);
    const shake = Math.sin(this.elapsed * 52) * 3.5 * env;

    // Both paws clutch sides of head in comedic shock!
    rc.drawArm('left', leftShoulder.x, leftShoulder.y, headX - 54 + shake, headY - 4, 0.24);
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, headX + 54 - shake, headY - 4, 0.24);
  }

  // =========================================================================
  // Shared Hand-Drawn Cartoon Props
  // =========================================================================

  private drawKraftScroll(ctx: CanvasRenderingContext2D, scale: number): void {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = '#f2dfc1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.roundRect(-24, -13, 48, 26, 8);
    ctx.fill();
    ctx.stroke();
    // Rolled scroll ends
    ctx.fillStyle = '#e0c296';
    ctx.beginPath();
    ctx.ellipse(-22, 0, 5.5, 12.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Terracotta ribbon tie
    ctx.fillStyle = '#cc5d3b';
    ctx.beginPath();
    ctx.roundRect(-4.5, -14, 9, 28, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawKraftSheet(ctx: CanvasRenderingContext2D, w: number, h: number, withLines: boolean): void {
    ctx.fillStyle = '#f8ecd5';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, 4);
    ctx.fill();
    ctx.stroke();
    if (withLines) {
      ctx.strokeStyle = '#9c8369';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-w * 0.3, -h * 0.16);
      ctx.lineTo(w * 0.28, -h * 0.16);
      ctx.moveTo(-w * 0.3, h * 0.16);
      ctx.lineTo(w * 0.16, h * 0.16);
      ctx.stroke();
    }
  }

  private drawHandDrawnBroom(
    ctx: CanvasRenderingContext2D,
    gripX: number,
    gripY: number,
    angleRad: number,
    scale: number,
    bristleBend: number,
  ): void {
    ctx.save();
    ctx.translate(gripX, gripY);
    ctx.rotate(angleRad);
    ctx.scale(scale, scale);

    ctx.fillStyle = '#d7ad6d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.2, -50);
    ctx.lineTo(4.2, -50);
    ctx.lineTo(4.8, 32);
    ctx.lineTo(-4.8, 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#7c552a';
    ctx.lineWidth = 2.0;
    for (const ny of [-32, -12, 12]) {
      ctx.beginPath();
      ctx.moveTo(-5.0, ny);
      ctx.quadraticCurveTo(0, ny + 1.8, 5.0, ny);
      ctx.stroke();
    }

    ctx.fillStyle = '#c45b38';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(0, -51, 5.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const bendX = bristleBend * 20;
    ctx.fillStyle = '#ebd08a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-11, 30);
    ctx.quadraticCurveTo(-23 + bendX * 0.35, 55, -30 + bendX, 78);
    ctx.lineTo(-17 + bendX * 0.96, 73);
    ctx.lineTo(-10 + bendX * 1.02, 81);
    ctx.lineTo(0 + bendX * 0.98, 75);
    ctx.lineTo(10 + bendX * 1.04, 82);
    ctx.lineTo(19 + bendX * 0.97, 74);
    ctx.lineTo(29 + bendX, 79);
    ctx.quadraticCurveTo(22 + bendX * 0.35, 55, 11, 30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#cc5d3b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.roundRect(-13, 27, 26, 10, 4.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawSweepWindArcs(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    progress: number,
    alpha: number,
    bulk: boolean,
  ): void {
    ctx.save();
    ctx.lineCap = 'round';
    const layers = bulk ? 3 : 2;
    for (let i = 0; i < layers; i++) {
      const r = 74 + i * 22;
      const a0 = lerp(Math.PI * 0.88, Math.PI * 0.14, progress) - i * 0.08;
      const span = bulk ? 0.96 : 0.72;
      ctx.globalAlpha = alpha * (0.82 - i * 0.16);
      ctx.strokeStyle = i === 0 ? '#fffdf8' : '#cca370';
      ctx.lineWidth = (bulk ? 8.2 : 6.2) - i * 1.5;
      ctx.beginPath();
      ctx.arc(cx + 6, cy - 10, r, a0, a0 + span);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFourPointStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    alpha: number,
  ): void {
    if (size < 0.8 || alpha < 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.fillStyle = '#f6c74e';
    ctx.strokeStyle = '#6c4923';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const inner = size * 0.34;
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? size : inner;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D): void {
    for (const it of this.items) {
      const u = clamp01(it.age / it.life);
      const alpha = 1 - u * u;
      if (alpha <= 0.02) continue;
      if (it.kind === 'paper') {
        this.drawCrumpledPaper(ctx, it.x, it.y, it.scale, it.rot, alpha, it.seed, it.tint);
      } else if (it.kind === 'fishbone') {
        this.drawComicFishbone(ctx, it.x, it.y, it.scale, it.rot, alpha);
      } else if (it.kind === 'dust') {
        const radius = 10 * it.scale * (0.65 + u * 0.75);
        ctx.save();
        ctx.globalAlpha = alpha * 0.75;
        ctx.translate(it.x, it.y);
        ctx.fillStyle = it.tint;
        ctx.strokeStyle = 'rgba(105, 88, 72, 0.52)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(-radius * 0.3, 0, radius * 0.55, 0, Math.PI * 2);
        ctx.arc(radius * 0.25, -radius * 0.15, radius * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (it.kind === 'sand') {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = it.tint;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(it.x, it.y, 4.2 * it.scale, 3.0 * it.scale, it.rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (it.kind === 'sweat') {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(it.x, it.y);
        ctx.fillStyle = '#9bd6f8';
        ctx.strokeStyle = '#3a6886';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.quadraticCurveTo(6, 2, 0, 7);
        ctx.quadraticCurveTo(-6, 2, 0, -8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawCrumpledPaper(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    rot: number,
    alpha: number,
    seed: number,
    tint: string,
  ): void {
    const r = seededRand(seed);
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rad = 11.5 + (r() - 0.5) * 5.8;
      pts.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad });
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.fillStyle = tint;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#8b7766';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-5, -3);
    ctx.lineTo(1, 2);
    ctx.lineTo(5.5, -2);
    ctx.stroke();
    ctx.restore();
  }

  private drawComicFishbone(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    rot: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#fff9ee';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.quadraticCurveTo(12, -8.5, 6, -5.5);
    ctx.lineTo(6, 5.5);
    ctx.quadraticCurveTo(12, 8.5, 20, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-16, 0);
    for (const [rx, h] of [[1, 7.5], [-5, 6.8], [-11, 5.0]]) {
      ctx.moveTo(rx, -h);
      ctx.lineTo(rx, h);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-15.5, 0);
    ctx.lineTo(-22, -6.5);
    ctx.lineTo(-19.5, 0);
    ctx.lineTo(-22, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
