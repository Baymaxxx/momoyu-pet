import type { StickerMotion } from './stickerMeta';

export type StickerMorphSource = 'incoming' | 'outgoing' | 'manual_replay';
export type StickerMorphRole = 'self' | 'guest';

export type StickerMorphSuppressReason =
  | 'privacy'
  | 'fullscreen_yielded'
  | 'display_sleeping'
  | 'dnd'
  | 'quiet_mode'
  | null;

export interface StickerMorphSuppressInput {
  dnd: boolean;
  quietMode: boolean;
  privacyActive: boolean;
  fullscreenYielded: boolean;
  displaySleeping: boolean;
  source?: StickerMorphSource;
}

export interface StickerMorphSuppressionResult {
  suppressed: boolean;
  reason: StickerMorphSuppressReason;
}

/**
 * Pure suppression policy for desktop live-cat sticker performances:
 * - Hard environmental guards (`privacyActive`, `fullscreenYielded`, `displaySleeping`)
 *   suppress ALL sources including manual replay.
 * - Quiet / DND guards (`dnd`, `quietMode`) strictly suppress automatic incoming & outgoing
 *   triggers (0 performance, silent chat write), while allowing explicit on-demand `manual_replay`
 *   ("再看表演") so the user can preview a sticker when they deliberately click it.
 */
export function evaluateStickerMorphSuppression(
  input: StickerMorphSuppressInput,
): StickerMorphSuppressionResult {
  if (input.privacyActive) {
    return { suppressed: true, reason: 'privacy' };
  }
  if (input.fullscreenYielded) {
    return { suppressed: true, reason: 'fullscreen_yielded' };
  }
  if (input.displaySleeping) {
    return { suppressed: true, reason: 'display_sleeping' };
  }
  const source: StickerMorphSource = input.source ?? 'incoming';
  if (source !== 'manual_replay') {
    if (input.dnd) {
      return { suppressed: true, reason: 'dnd' };
    }
    if (input.quietMode) {
      return { suppressed: true, reason: 'quiet_mode' };
    }
  }
  return { suppressed: false, reason: null };
}

export function shouldSuppressStickerMorph(input: StickerMorphSuppressInput): boolean {
  return evaluateStickerMorphSuppression(input).suppressed;
}

/**
 * Live-cat sticker performance timing (3600ms total):
 * - enter (0.22s = 220ms): smooth expression/prop/speech-bubble pop-in while live cat stays 100% visible
 * - perform (3.00s = 3000ms): full live-cat acting + prop + comic speech bubble
 * - restore (0.38s = 380ms): smooth ease-out back to idle pose
 */
export const MORPH_TIMING = {
  totalMs: 3600,
  enterMs: 220,
  poofInMs: 220,
  performMs: 3000,
  restoreMs: 380,
  hotSwapMinElapsedMs: 700,
  hotSwapPoofMs: 160,
  tapExtendMs: 400,
  maxTapExtensions: 1,
  maxPending: 2,
} as const;

export interface StickerMorphRequest {
  stickerId: string;
  label: string;
  motion: StickerMotion;
  role: StickerMorphRole;
  senderName?: string;
  source?: StickerMorphSource;
}

export type MorphPhase = 'idle' | 'poof-in' | 'hot-swap' | 'perform' | 'restore';

export interface MorphSchedulerCallbacks {
  onEnterStart: (req: StickerMorphRequest) => void;
  onHotSwap: (req: StickerMorphRequest) => void;
  onEnterPerform: (req: StickerMorphRequest) => void;
  onEnterRestore: (req: StickerMorphRequest) => void;
  onIdle: () => void;
}

export interface MorphClock {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
}

const DEFAULT_CLOCK: MorphClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => window.setTimeout(fn, ms),
  clearTimeout: (id) => window.clearTimeout(id),
};

/**
 * Bounded queue (maxPending = 2) + seamless hot-swap (>= 700ms elapsed)
 * + tap extension (+400ms, max 1) + deterministic timer tracking (0 leaked timers).
 * Live cat host remains 100% visible throughout all phases (never hidden).
 */
export class StickerMorphQueueScheduler {
  private readonly callbacks: MorphSchedulerCallbacks;
  private readonly clock: MorphClock;
  private readonly maxPending: number;
  private phase: MorphPhase = 'idle';
  private active: StickerMorphRequest | null = null;
  private activeStartedAt = 0;
  private performEndsAt = 0;
  private totalExpectedMs: number = MORPH_TIMING.totalMs;
  private tapExtensions = 0;
  private pending: StickerMorphRequest[] = [];
  private activeTimers = new Set<number>();
  private hotSwapTimerId: number | null = null;
  private restoreTimerId: number | null = null;

  constructor(
    callbacks: MorphSchedulerCallbacks,
    opts?: { clock?: MorphClock; maxPending?: number },
  ) {
    this.callbacks = callbacks;
    this.clock = opts?.clock ?? DEFAULT_CLOCK;
    this.maxPending = opts?.maxPending ?? MORPH_TIMING.maxPending;
  }

  getPhase(): MorphPhase {
    return this.phase;
  }

  getActive(): StickerMorphRequest | null {
    return this.active;
  }

  getPending(): readonly StickerMorphRequest[] {
    return this.pending;
  }

  getActiveTimerCount(): number {
    return this.activeTimers.size;
  }

  /** Normalized [0..1] progress of the active live-cat performance. */
  getProgress01(): number {
    if (this.phase === 'idle' || !this.active) return 0;
    const elapsed = Math.max(0, this.clock.now() - this.activeStartedAt);
    const total = Math.max(1, this.totalExpectedMs);
    return Math.max(0, Math.min(1, elapsed / total));
  }

  enqueue(req: StickerMorphRequest): void {
    if (this.phase === 'idle') {
      this.startFresh(req);
      return;
    }

    // Bounded queue: keep at most `maxPending` (default 2) latest requests
    this.pending.push(req);
    while (this.pending.length > this.maxPending) {
      this.pending.shift();
    }

    // If currently entering or performing, schedule seamless hot-swap once elapsed >= 700ms
    if (this.phase === 'poof-in' || this.phase === 'perform' || this.phase === 'hot-swap') {
      this.scheduleHotSwapIfNeeded();
    }
  }

  handleTap(): { accepted: boolean; extended: boolean } {
    if (!this.active || (this.phase !== 'perform' && this.phase !== 'poof-in' && this.phase !== 'hot-swap')) {
      return { accepted: false, extended: false };
    }
    let extended = false;
    if (this.phase === 'perform' && this.tapExtensions < MORPH_TIMING.maxTapExtensions) {
      this.tapExtensions += 1;
      extended = true;
      this.totalExpectedMs += MORPH_TIMING.tapExtendMs;
      if (this.restoreTimerId !== null) {
        this.clearTrackedTimer(this.restoreTimerId);
        this.restoreTimerId = null;
      }
      const now = this.clock.now();
      const remaining = Math.max(0, this.performEndsAt - now) + MORPH_TIMING.tapExtendMs;
      this.performEndsAt = now + remaining;
      this.restoreTimerId = this.setTrackedTimer(() => {
        this.restoreTimerId = null;
        this.beginRestore();
      }, remaining);
    }
    return { accepted: true, extended };
  }

  cancel(): void {
    this.clearAllTimers();
    this.pending = [];
    this.active = null;
    this.tapExtensions = 0;
    const wasActive = this.phase !== 'idle';
    this.phase = 'idle';
    if (wasActive) {
      this.callbacks.onIdle();
    }
  }

  destroy(): void {
    this.cancel();
  }

  private setTrackedTimer(fn: () => void, ms: number): number {
    const id = this.clock.setTimeout(() => {
      this.activeTimers.delete(id);
      fn();
    }, Math.max(0, ms));
    this.activeTimers.add(id);
    return id;
  }

  private clearTrackedTimer(id: number | null): void {
    if (id === null) return;
    if (this.activeTimers.has(id)) {
      this.clock.clearTimeout(id);
      this.activeTimers.delete(id);
    }
  }

  private clearAllTimers(): void {
    for (const id of this.activeTimers) {
      this.clock.clearTimeout(id);
    }
    this.activeTimers.clear();
    this.hotSwapTimerId = null;
    this.restoreTimerId = null;
  }

  private startFresh(req: StickerMorphRequest): void {
    this.clearAllTimers();
    this.active = req;
    this.activeStartedAt = this.clock.now();
    this.totalExpectedMs = MORPH_TIMING.enterMs + MORPH_TIMING.performMs + MORPH_TIMING.restoreMs;
    this.tapExtensions = 0;
    this.phase = 'poof-in';

    this.callbacks.onEnterStart(req);

    this.setTrackedTimer(() => {
      if (this.active !== req || this.phase !== 'poof-in') return;
      this.enterPerform(req);
    }, MORPH_TIMING.enterMs);
  }

  private startHotSwap(req: StickerMorphRequest): void {
    this.clearAllTimers();
    this.active = req;
    this.activeStartedAt = this.clock.now();
    this.totalExpectedMs = MORPH_TIMING.hotSwapPoofMs + MORPH_TIMING.performMs + MORPH_TIMING.restoreMs;
    this.tapExtensions = 0;
    this.phase = 'hot-swap';

    // Seamless prop + script hot-swap while live cat remains 100% visible
    this.callbacks.onHotSwap(req);

    this.setTrackedTimer(() => {
      if (this.active !== req || this.phase !== 'hot-swap') return;
      this.enterPerform(req);
    }, MORPH_TIMING.hotSwapPoofMs);
  }

  private enterPerform(req: StickerMorphRequest): void {
    this.phase = 'perform';
    this.performEndsAt = this.clock.now() + MORPH_TIMING.performMs;
    this.callbacks.onEnterPerform(req);

    this.restoreTimerId = this.setTrackedTimer(() => {
      this.restoreTimerId = null;
      this.beginRestore();
    }, MORPH_TIMING.performMs);

    if (this.pending.length > 0) {
      this.scheduleHotSwapIfNeeded();
    }
  }

  private scheduleHotSwapIfNeeded(): void {
    if (this.pending.length === 0 || this.hotSwapTimerId !== null) return;
    const elapsed = this.clock.now() - this.activeStartedAt;
    const delay = Math.max(0, MORPH_TIMING.hotSwapMinElapsedMs - elapsed);
    if (delay === 0) {
      const next = this.pending.shift();
      if (next) this.startHotSwap(next);
      return;
    }
    this.hotSwapTimerId = this.setTrackedTimer(() => {
      this.hotSwapTimerId = null;
      if (this.pending.length === 0) return;
      if (this.phase === 'poof-in' || this.phase === 'perform' || this.phase === 'hot-swap') {
        const next = this.pending.shift();
        if (next) this.startHotSwap(next);
      }
    }, delay);
  }

  private beginRestore(): void {
    if (!this.active) return;
    // If another sticker arrived right before restore, hot-swap directly without interruption
    if (this.pending.length > 0) {
      const next = this.pending.shift()!;
      this.startHotSwap(next);
      return;
    }
    const req = this.active;
    this.clearAllTimers();
    this.phase = 'restore';
    this.callbacks.onEnterRestore(req);

    this.setTrackedTimer(() => {
      if (this.active !== req || this.phase !== 'restore') return;
      this.active = null;
      this.tapExtensions = 0;
      if (this.pending.length > 0) {
        const next = this.pending.shift()!;
        this.startFresh(next);
      } else {
        this.phase = 'idle';
        this.callbacks.onIdle();
      }
    }, MORPH_TIMING.restoreMs);
  }
}
