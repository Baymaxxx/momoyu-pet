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
 * Pure suppression policy for desktop sticker morphs:
 * - Hard environmental guards (`privacyActive`, `fullscreenYielded`, `displaySleeping`)
 *   suppress ALL sources including manual replay.
 * - Quiet / DND guards (`dnd`, `quietMode`) strictly suppress automatic incoming & outgoing
 *   triggers (0 morph, silent chat write), while allowing explicit on-demand `manual_replay`
 *   ("再看变身") so the user can preview a sticker when they deliberately click it.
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

export const MORPH_TIMING = {
  totalMs: 3400,
  catHideAtMs: 130,
  poofInMs: 250,
  performMs: 2800,
  restoreMs: 350,
  restoreCatShowAtMs: 170,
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
  onStartSquash: (req: StickerMorphRequest) => void;
  onCatHideAndStickerPop: (req: StickerMorphRequest) => void;
  onHotSwapPoof: (req: StickerMorphRequest) => void;
  onEnterPerform: (req: StickerMorphRequest) => void;
  onEnterRestore: (req: StickerMorphRequest) => void;
  onRestoreShowCat: (req: StickerMorphRequest) => void;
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
 * Bounded queue (maxPending = 2) + flicker-free hot-swap (>= 700ms elapsed)
 * + deterministic timer tracking (0 leaked timers on cancel/destroy).
 */
export class StickerMorphQueueScheduler {
  private readonly callbacks: MorphSchedulerCallbacks;
  private readonly clock: MorphClock;
  private readonly maxPending: number;
  private phase: MorphPhase = 'idle';
  private active: StickerMorphRequest | null = null;
  private activeStartedAt = 0;
  private performEndsAt = 0;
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

    // If currently performing or poofing in, schedule flicker-free hot-swap once elapsed >= 700ms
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
    this.tapExtensions = 0;
    this.phase = 'poof-in';

    this.callbacks.onStartSquash(req);

    this.setTrackedTimer(() => {
      if (this.active !== req || this.phase !== 'poof-in') return;
      this.callbacks.onCatHideAndStickerPop(req);
    }, MORPH_TIMING.catHideAtMs);

    this.setTrackedTimer(() => {
      if (this.active !== req || this.phase !== 'poof-in') return;
      this.enterPerform(req);
    }, MORPH_TIMING.poofInMs);
  }

  private startHotSwap(req: StickerMorphRequest): void {
    this.clearAllTimers();
    this.active = req;
    this.activeStartedAt = this.clock.now();
    this.tapExtensions = 0;
    this.phase = 'hot-swap';

    // Host cat stays hidden (opacity: 0) with 0 flicker; 160ms Poof swaps sticker directly
    this.callbacks.onHotSwapPoof(req);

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
    // If another sticker arrived right before restore, hot-swap directly without blinking the host cat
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
      this.callbacks.onRestoreShowCat(req);
    }, MORPH_TIMING.restoreCatShowAtMs);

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
