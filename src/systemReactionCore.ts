/**
 * Pure, DOM-free state machine & priority/burst coordinator for Momoyu system-op reactions.
 * Designed for direct Node unit testing (cooldowns, hot-swap transitions, priority gating,
 * Cmd/Ctrl+S and Cmd/Ctrl+Z burst detection, cat-switch bubble cleanup).
 */

export type SystemReactionOp =
  | 'trash_empty'
  | 'file_copy'
  | 'file_cut'
  | 'file_paste'
  | 'file_trash'
  | 'file_delete_perm'
  | 'screenshot'
  | 'save_burst'
  | 'undo_burst';

export interface SystemOpPayload {
  op: SystemReactionOp;
  count?: number;
  source?: string;
  ts?: number;
}

export type ReactionCatId = 'black' | 'calico' | 'ragdoll';

export interface BurstKeyModifiers {
  cmdOrCtrl: boolean;
  alt: boolean;
  shift: boolean;
}

export interface ActiveReactionState {
  op: SystemReactionOp;
  count: number;
  bulk: boolean;
  catId: ReactionCatId;
  startedAtMs: number;
  durationMs: number;
  hotSwappedFrom?: SystemReactionOp;
  bubbleText: string | null;
}

export interface CoordinatorDecision {
  accepted: boolean;
  reason?: string;
  reaction?: ActiveReactionState;
}

export const SYSTEM_REACTION_CONSTANTS = {
  BURST_WINDOW_MS: 3000,
  BURST_MIN_HITS: 3,
  BURST_COOLDOWN_MS: 15_000,
  BUBBLE_DURATION_MS: 1400,
  ROUTINE_BUBBLE_PROB: 0.32,
} as const;

export function resolveReactionCatId(breed: string | undefined | null): ReactionCatId {
  const name = String(breed || '').trim().toLowerCase();
  if (name === 'heimi' || name.includes('black')) return 'black';
  if (name === 'huajuan' || name.includes('calico') || name.includes('orange')) return 'calico';
  return 'ragdoll';
}

export function getReactionDurationMs(op: SystemReactionOp, count: number): number {
  switch (op) {
    case 'trash_empty':
      return count >= 10 ? 2100 : 1800;
    case 'file_copy':
    case 'file_cut':
      return 1150;
    case 'file_paste':
      return 950;
    case 'file_trash':
      return 1250;
    case 'file_delete_perm':
      return 1300;
    case 'screenshot':
      return 1200;
    case 'save_burst':
      return 1250;
    case 'undo_burst':
      return 1300;
  }
}

export function getReactionCooldownMs(op: SystemReactionOp): number {
  switch (op) {
    case 'trash_empty':
    case 'screenshot':
      return 3000;
    case 'save_burst':
    case 'undo_burst':
      return SYSTEM_REACTION_CONSTANTS.BURST_COOLDOWN_MS;
    case 'file_copy':
    case 'file_cut':
    case 'file_paste':
    case 'file_trash':
    case 'file_delete_perm':
      return 2500;
  }
}

const BUBBLE_COPY: Record<ReactionCatId, Record<SystemReactionOp, { normal: string; bulk?: string }>> = {
  black: {
    trash_empty: { normal: '干净了。', bulk: '全清了。' },
    file_copy: { normal: '拿好了。', bulk: '有点重。' },
    file_cut: { normal: '偷偷拿走。' },
    file_paste: { normal: '放这儿。' },
    file_trash: { normal: '埋好啦。' },
    file_delete_perm: { normal: '一巴掌没。' },
    screenshot: { normal: '拍好没。' },
    save_burst: { normal: '存好啦！' },
    undo_burst: { normal: '要不重来？' },
  },
  calico: {
    trash_empty: { normal: '统统退散！', bulk: '爽翻啦！' },
    file_copy: { normal: '我抱走啦！', bulk: '哇好多份！' },
    file_cut: { normal: '嘘，顺走啦' },
    file_paste: { normal: '啪嗒贴好！' },
    file_trash: { normal: '沙沙埋掉～' },
    file_delete_perm: { normal: '飞走咯！' },
    screenshot: { normal: '比个耶！' },
    save_burst: { normal: '存好啦！' },
    undo_burst: { normal: '要不重来？' },
  },
  ragdoll: {
    trash_empty: { normal: '呼～清爽啦', bulk: '哇全空啦～' },
    file_copy: { normal: '帮您拿着～', bulk: '抱满怀啦～' },
    file_cut: { normal: '轻手轻脚～' },
    file_paste: { normal: '贴平啦～' },
    file_trash: { normal: '盖好猫砂～' },
    file_delete_perm: { normal: '变星星啦✦' },
    screenshot: { normal: '看镜头啦～' },
    save_burst: { normal: '存好啦！' },
    undo_burst: { normal: '要不重来？' },
  },
};

export function pickPersonalityBubble(
  catId: ReactionCatId,
  op: SystemReactionOp,
  count: number,
  random01: () => number = Math.random,
): string | null {
  const alwaysShow =
    op === 'trash_empty' ||
    op === 'file_delete_perm' ||
    op === 'save_burst' ||
    op === 'undo_burst';
  if (!alwaysShow && random01() > SYSTEM_REACTION_CONSTANTS.ROUTINE_BUBBLE_PROB) {
    return null;
  }
  const entry = BUBBLE_COPY[catId][op];
  const isBulk = op === 'trash_empty' ? count >= 10 : op === 'file_copy' ? count >= 3 : false;
  return (isBulk && entry.bulk) ? entry.bulk : entry.normal;
}

export function canHotSwap(activeOp: SystemReactionOp, nextOp: SystemReactionOp): boolean {
  if (
    (nextOp === 'file_paste' || nextOp === 'file_trash') &&
    (activeOp === 'file_copy' || activeOp === 'file_cut')
  ) {
    return true;
  }
  if (nextOp === 'trash_empty' && activeOp === 'file_trash') {
    return true;
  }
  if (
    (nextOp === 'save_burst' || nextOp === 'undo_burst') &&
    (activeOp === 'file_copy' || activeOp === 'file_cut' || activeOp === 'file_paste')
  ) {
    return true;
  }
  return false;
}

export interface CoordinatorHooks {
  isBlocked: () => boolean;
  onBubbleChange?: (text: string | null, fadeOut?: boolean) => void;
  random01?: () => number;
}

export class SystemReactionCoordinator {
  private enabled = true;
  private catId: ReactionCatId = 'ragdoll';
  private active: ActiveReactionState | null = null;
  private activeBubble: string | null = null;
  private lastReceivedMs = new Map<SystemReactionOp, number>();
  private saveHits: number[] = [];
  private undoHits: number[] = [];
  private readonly hooks: CoordinatorHooks;

  constructor(hooks: CoordinatorHooks) {
    this.hooks = hooks;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.cancel();
    }
  }

  public getCatId(): ReactionCatId {
    return this.catId;
  }

  public getActiveBubble(): string | null {
    return this.activeBubble;
  }

  public getActiveReaction(nowMs: number): ActiveReactionState | null {
    if (this.active && nowMs >= this.active.startedAtMs + this.active.durationMs) {
      this.active = null;
    }
    return this.active;
  }

  /** Switching cats MUST immediately clear any leftover personality bubble. */
  public onCatChanged(breed: string): void {
    const next = resolveReactionCatId(breed);
    if (next !== this.catId) {
      this.catId = next;
    }
    this.clearBubble();
  }

  public clearBubble(fadeOut = false): void {
    // Even an already fading DOM bubble must leave when another prop arrives.
    this.activeBubble = null;
    this.hooks.onBubbleChange?.(null, fadeOut);
  }

  public finishActive(): void {
    this.active = null;
  }

  public cancel(): void {
    this.finishActive();
    this.clearBubble();
    this.saveHits.length = this.undoHits.length = 0;
  }

  /** Check priority and cooldown without claiming the pose or emitting a bubble. */
  public rejection(op: SystemReactionOp, nowMs: number, bypassCooldown = false): string | null {
    if (!this.enabled) return 'disabled';
    if (this.hooks.isBlocked()) return 'blocked_by_higher_priority';
    const last = this.lastReceivedMs.get(op);
    if (!bypassCooldown && last !== undefined && nowMs - last < getReactionCooldownMs(op)) {
      return 'cooldown';
    }
    return null;
  }

  /**
   * Evaluates a system op event against enable switch, priority blocks, active reaction
   * hot-swap rules, and per-op cooldowns.
   */
  public tryTrigger(
    payload: SystemOpPayload,
    nowMs: number,
    options?: { bypassCooldown?: boolean; forceBubble?: boolean; replacePresented?: boolean; receivedAtMs?: number },
  ): CoordinatorDecision {
    const op = payload.op;
    // Cooldown belongs to input time. A queued reaction still gets its
    // full playback duration and a fresh priority check when actually drawn.
    const receivedAtMs = options?.receivedAtMs ?? nowMs;
    const reason = this.rejection(op, receivedAtMs, options?.bypassCooldown);
    if (reason) return { accepted: false, reason };
    const count = Math.max(1, Math.min(99_999, Math.round(payload.count ?? 1)));

    const current = this.getActiveReaction(nowMs);
    let hotSwappedFrom: SystemReactionOp | undefined;
    if (current) {
      if (canHotSwap(current.op, op) || options?.replacePresented) {
        hotSwappedFrom = current.op;
      } else {
        return { accepted: false, reason: 'busy' };
      }
    }

    const durationMs = getReactionDurationMs(op, count);
    const bulk =
      op === 'trash_empty' ? count >= 10 : op === 'file_copy' ? count >= 3 : false;
    const bubbleText = options?.forceBubble
      ? pickPersonalityBubble(this.catId, op, count, () => 0)
      : pickPersonalityBubble(this.catId, op, count, this.hooks.random01);

    const reaction: ActiveReactionState = {
      op,
      count,
      bulk,
      catId: this.catId,
      startedAtMs: nowMs,
      durationMs,
      hotSwappedFrom,
      bubbleText,
    };

    this.active = reaction;
    this.lastReceivedMs.set(op, receivedAtMs);
    if (!bubbleText) this.clearBubble();
    if (bubbleText) {
      this.activeBubble = bubbleText;
      this.hooks.onBubbleChange?.(bubbleText);
    }
    return { accepted: true, reaction };
  }

  /**
   * Pure frontend keyboard burst detector for Cmd/Ctrl+S (>=3 in 3s) and Cmd/Ctrl+Z (>=3 in 3s).
   * Returns a triggered reaction if the burst threshold was met and accepted.
   */
  public recordGlobalKeyDown(
    vk: number,
    mods: BurstKeyModifiers,
    nowMs: number,
  ): CoordinatorDecision | null {
    if (!this.enabled || !mods.cmdOrCtrl || mods.alt || mods.shift) {
      return null;
    }

    const cutoff = nowMs - SYSTEM_REACTION_CONSTANTS.BURST_WINDOW_MS;
    if (vk === 0x53) {
      // Cmd/Ctrl + S
      this.saveHits = this.saveHits.filter((t) => t >= cutoff);
      this.saveHits.push(nowMs);
      if (this.saveHits.length >= SYSTEM_REACTION_CONSTANTS.BURST_MIN_HITS) {
        this.saveHits.length = 0;
        return this.tryTrigger({ op: 'save_burst', count: 3, source: 'keyboard_burst', ts: nowMs }, nowMs);
      }
    } else if (vk === 0x5a) {
      // Cmd/Ctrl + Z
      this.undoHits = this.undoHits.filter((t) => t >= cutoff);
      this.undoHits.push(nowMs);
      if (this.undoHits.length >= SYSTEM_REACTION_CONSTANTS.BURST_MIN_HITS) {
        this.undoHits.length = 0;
        return this.tryTrigger({ op: 'undo_burst', count: 3, source: 'keyboard_burst', ts: nowMs }, nowMs);
      }
    }
    return null;
  }
}
