/**
 * 活猫喜剧核心纯状态机（0 DOM / 0 Canvas 依赖，便于 Node 独立单测）：
 * 1. 晃鼠标狩猎模式（Hunting Mode）：450ms 内快速折返 >=3 次或高速晃鼠触发真·波霸大眼/扭屁股/螺旋桨尾。
 * 2. 拖拽左右狂甩 4 阶情绪阶梯：Stage 1 不耐烦 → Stage 2 包子脸 → Stage 3 红温冒蒸汽炸毛 →
 *    松手落地 Stage 4 背身赌气（敷衍乱敲键盘，45s 自动缓和兜底）→ 摸头 3 下傲娇原谅。
 * 3. 多键手忙脚乱决策：默认 smart 模式 1–2 键前爪、3 键抬后爪、4+ 键尾巴抽键帽，兼容 custom/edge。
 * 4. 打字连击计数：combo >= 15 冒柔和星芒，30/50/100 击增强一颗闪星。
 */

export type ShakeRageStage = 0 | 1 | 2 | 3 | 4;
export type SulkForgiveCount = 0 | 1 | 2 | 3;
export type KeyboardRgbMode = 'off' | 'warm' | 'cyber' | 'starlight';
export type MultiKeyLimb = 'front' | 'hind_paw' | 'tail_whip' | 'tail_normal';

export type ComedyStateEvent =
  | 'hunt_enter'
  | 'stage1'
  | 'stage2'
  | 'stage3'
  | 'sulk_enter'
  | 'forgive_1'
  | 'forgive_2'
  | 'forgive_3'
  | 'sulk_timeout'
  | 'dizzy_vertical';

export interface HuntingPointerSample {
  t: number;
  dx: number;
  dy: number;
  dist: number;
}

export interface MultiKeyDecisionInput {
  tailKeyMode: 'smart' | 'edge' | 'custom' | 'off';
  isCustomOrEdgeTailKey: boolean;
  tailHidden: boolean;
  frontHeldCount: number;
  hindHeldCount: number;
  tailHeldCount: number;
  activelyMousing: boolean;
  rightFrontBusy: boolean;
  isEnterBurstTail: boolean;
}

export interface SloppyKeyOutcome {
  offsetX: number;
  offsetY: number;
  impulseScale: number;
  emitHmphBubble: boolean;
}

export interface TypingComboResult {
  count: number;
  emitStars: boolean;
  starCount: number;
  milestone: boolean;
}

export interface ComedyDebugSnapshot {
  huntingActive: boolean;
  huntingTarget: number;
  huntingReversals: number;
  shakeRageStage: ShakeRageStage;
  horizReversalCount: number;
  sulkForgiveCount: SulkForgiveCount;
  sulkPeekDeg: number;
  sulkRemainingMs: number;
  typingComboCount: number;
  comboStarsEnabled: boolean;
  keyboardRgbMode: KeyboardRgbMode;
}

export const COMEDY_CONSTANTS = {
  HUNT_WINDOW_MS: 450,
  HUNT_MIN_REVERSALS: 3,
  HUNT_SPEED_THRESHOLD: 2.15,
  HUNT_MIN_STEP: 0.012,
  HUNT_DURATION_MS: 2600,

  SHAKE_WINDOW_MS: 3200,
  SHAKE_HORIZ_SPEED_THRESHOLD: 1.05,
  SHAKE_VERT_SPEED_THRESHOLD: 1.15,
  SHAKE_STAGE1_REVERSALS: 2,
  SHAKE_STAGE2_REVERSALS: 4,
  SHAKE_STAGE3_REVERSALS: 6,
  SHAKE_SULK_TIMEOUT_MS: 45_000,
  SHAKE_NON_SULK_CALM_MS: 4500,

  FORGIVE_TAP_DEBOUNCE_MS: 350,
  FORGIVE_STROKE_DEBOUNCE_MS: 550,

  COMBO_GAP_RESET_MS: 1800,
  COMBO_STARS_THRESHOLD: 15,
  COMBO_MAX_PARTICLES: 14,
} as const;

export function decideMultiKeyLimb(input: MultiKeyDecisionInput): MultiKeyLimb {
  if (
    (input.tailKeyMode === 'custom' || input.tailKeyMode === 'edge') &&
    input.isCustomOrEdgeTailKey &&
    !input.tailHidden
  ) {
    return 'tail_normal';
  }

  const heldTotal = input.frontHeldCount + input.hindHeldCount + input.tailHeldCount;

  if (input.tailKeyMode === 'off') {
    if (
      (heldTotal >= 2 || (input.activelyMousing && input.rightFrontBusy && input.frontHeldCount >= 1)) &&
      input.hindHeldCount === 0
    ) {
      return 'hind_paw';
    }
    return 'front';
  }

  // 默认 smart（及非专属键落回 smart 多键喜剧策略）：
  // 1-2 键用前爪；第 3 键抬后爪踩键；第 4+ 键尾巴猛抽键帽！
  if (heldTotal >= 3 && !input.tailHidden) {
    return 'tail_whip';
  }
  if (
    heldTotal === 2 ||
    (input.activelyMousing && input.rightFrontBusy && input.frontHeldCount >= 1 && input.hindHeldCount === 0)
  ) {
    if (input.hindHeldCount === 0) {
      return 'hind_paw';
    }
    if (!input.tailHidden) {
      return 'tail_whip';
    }
  }

  if (input.isEnterBurstTail && !input.tailHidden) {
    return 'tail_normal';
  }
  return 'front';
}

export class CatComedyStateMachine {
  // Hunting state
  private huntSamples: HuntingPointerSample[] = [];
  private huntingUntil = 0;
  private huntingIntensity = 0;
  private lastHuntReversals = 0;

  // Shake rage 4-stage ladder + sulk forgive state
  private shakeRageStage: ShakeRageStage = 0;
  private lastHorizDir = 0;
  private lastVertDir = 0;
  private horizReversals: number[] = [];
  private vertReversals: number[] = [];
  private sulkEnteredAt = 0;
  private sulkForgiveCount: SulkForgiveCount = 0;
  private lastForgiveTapAt = -10000;
  private lastForgiveStrokeAt = -10000;
  private nonSulkCalmAt = 0;
  private lastSloppyBubbleAt = -10000;
  private sloppySeq = 0;

  // Typing combo state
  private typingComboCount = 0;
  private typingComboLastAt = -10000;
  private comboStarsEnabled = false;
  private keyboardRgbMode: KeyboardRgbMode = 'off';

  public recordPointerMove(
    dx: number,
    dy: number,
    now: number,
    opts?: { suppressed?: boolean },
  ): { triggered: boolean; intensity: number; reversals: number } {
    if (opts?.suppressed) {
      this.huntSamples.length = 0;
      return { triggered: false, intensity: 0, reversals: 0 };
    }
    const dist = Math.hypot(dx, dy);
    if (!Number.isFinite(dist) || dist <= 0.0001) {
      return { triggered: false, intensity: this.getHuntingTarget(now), reversals: this.lastHuntReversals };
    }
    this.huntSamples.push({ t: now, dx, dy, dist });
    const cutoff = now - COMEDY_CONSTANTS.HUNT_WINDOW_MS;
    while (this.huntSamples.length > 0 && this.huntSamples[0].t < cutoff) {
      this.huntSamples.shift();
    }
    if (this.huntSamples.length > 36) {
      this.huntSamples.splice(0, this.huntSamples.length - 36);
    }

    let totalDist = 0;
    let lastSignX = 0;
    let lastSignY = 0;
    let reversalsX = 0;
    let reversalsY = 0;
    for (let i = 0; i < this.huntSamples.length; i++) {
      const s = this.huntSamples[i];
      totalDist += s.dist;
      if (Math.abs(s.dx) >= COMEDY_CONSTANTS.HUNT_MIN_STEP) {
        const sx = s.dx > 0 ? 1 : -1;
        if (lastSignX !== 0 && sx !== lastSignX) reversalsX++;
        lastSignX = sx;
      }
      if (Math.abs(s.dy) >= COMEDY_CONSTANTS.HUNT_MIN_STEP) {
        const sy = s.dy > 0 ? 1 : -1;
        if (lastSignY !== 0 && sy !== lastSignY) reversalsY++;
        lastSignY = sy;
      }
    }

    const reversals = Math.max(reversalsX, reversalsY);
    this.lastHuntReversals = reversals;
    const spanSec =
      this.huntSamples.length >= 2
        ? Math.max(0.06, (now - this.huntSamples[0].t) / 1000)
        : 0.1;
    const speed = totalDist / spanSec;

    const shouldTrigger =
      this.huntSamples.length >= 4 &&
      (reversals >= COMEDY_CONSTANTS.HUNT_MIN_REVERSALS ||
        speed >= COMEDY_CONSTANTS.HUNT_SPEED_THRESHOLD);

    if (shouldTrigger) {
      const wasActive = now < this.huntingUntil;
      this.huntingUntil = Math.max(this.huntingUntil, now + COMEDY_CONSTANTS.HUNT_DURATION_MS);
      const revScore = Math.min(1, reversals / 5);
      const speedScore = Math.min(1, speed / 3.4);
      this.huntingIntensity = Math.max(0.75, Math.max(revScore, speedScore));
      return { triggered: !wasActive, intensity: this.huntingIntensity, reversals };
    }

    return { triggered: false, intensity: this.getHuntingTarget(now), reversals };
  }

  public triggerHuntingDemo(now: number, durationMs = 3600): void {
    const dur = Math.max(400, Math.min(20000, durationMs));
    this.huntingUntil = now + dur;
    this.huntingIntensity = 1.0;
  }

  public clearHunting(): void {
    this.huntingUntil = 0;
    this.huntingIntensity = 0;
    this.huntSamples.length = 0;
    this.lastHuntReversals = 0;
  }

  public getHuntingTarget(now: number): number {
    if (this.shakeRageStage > 0) return 0;
    if (now >= this.huntingUntil) return 0;
    return Math.max(0.65, Math.min(1, this.huntingIntensity));
  }

  public isHuntingActive(now: number): boolean {
    return this.getHuntingTarget(now) > 0.05;
  }

  /**
   * 拖拽开始时严禁清空怒气；若已在 Stage 4 背身赌气中又被拎起来，直接升级回 Stage 3 红温炸毛！
   */
  public onDragStart(now: number): ComedyStateEvent | null {
    this.nonSulkCalmAt = 0;
    this.lastHorizDir = 0;
    this.lastVertDir = 0;
    if (this.shakeRageStage === 4) {
      this.shakeRageStage = 3;
      this.sulkForgiveCount = 0;
      this.horizReversals = [now - 500, now - 400, now - 300, now - 200, now - 100, now];
      return 'stage3';
    }
    return null;
  }

  public recordDragVelocity(vx: number, vy: number, now: number): ComedyStateEvent | null {
    const cutoff = now - COMEDY_CONSTANTS.SHAKE_WINDOW_MS;
    while (this.horizReversals.length > 0 && this.horizReversals[0] < cutoff) {
      this.horizReversals.shift();
    }
    while (this.vertReversals.length > 0 && this.vertReversals[0] < cutoff) {
      this.vertReversals.shift();
    }

    let event: ComedyStateEvent | null = null;
    const absX = Math.abs(vx);
    const absY = Math.abs(vy);

    // 水平狂甩驱动 4 阶情绪阶梯（放宽斜向甩动：只要水平速度达阈值且不为纯竖直）
    if (absX >= COMEDY_CONSTANTS.SHAKE_HORIZ_SPEED_THRESHOLD && absX >= absY * 0.55) {
      const dirX = vx > 0 ? 1 : -1;
      if (this.lastHorizDir !== 0 && dirX !== this.lastHorizDir) {
        this.horizReversals.push(now);
      }
      this.lastHorizDir = dirX;

      const count = this.horizReversals.length;
      if (count >= COMEDY_CONSTANTS.SHAKE_STAGE3_REVERSALS && this.shakeRageStage < 3) {
        this.shakeRageStage = 3;
        event = 'stage3';
      } else if (count >= COMEDY_CONSTANTS.SHAKE_STAGE2_REVERSALS && this.shakeRageStage < 2) {
        this.shakeRageStage = 2;
        event = 'stage2';
      } else if (count >= COMEDY_CONSTANTS.SHAKE_STAGE1_REVERSALS && this.shakeRageStage < 1) {
        this.shakeRageStage = 1;
        event = 'stage1';
      }
      if (event) {
        this.clearHunting();
      }
      return event;
    }

    // 纯上下颠簸走原有 dizzy 通道，不与水平狂甩情绪阶梯冲突
    if (absY >= COMEDY_CONSTANTS.SHAKE_VERT_SPEED_THRESHOLD && absY > absX * 1.4) {
      const dirY = vy > 0 ? 1 : -1;
      if (this.lastVertDir !== 0 && dirY !== this.lastVertDir) {
        this.vertReversals.push(now);
      }
      this.lastVertDir = dirY;
      if (this.vertReversals.length >= 3 && this.horizReversals.length < 2) {
        this.vertReversals.length = 0;
        return 'dizzy_vertical';
      }
    }

    return null;
  }

  public onDragEnd(now: number): ComedyStateEvent | null {
    this.lastHorizDir = 0;
    this.lastVertDir = 0;
    if (this.shakeRageStage >= 3) {
      this.shakeRageStage = 4;
      this.sulkEnteredAt = now;
      this.sulkForgiveCount = 0;
      this.nonSulkCalmAt = 0;
      return 'sulk_enter';
    }
    if (this.shakeRageStage === 2 && this.horizReversals.length >= 5) {
      this.shakeRageStage = 4;
      this.sulkEnteredAt = now;
      this.sulkForgiveCount = 0;
      this.nonSulkCalmAt = 0;
      return 'sulk_enter';
    }
    if (this.shakeRageStage === 1 || this.shakeRageStage === 2) {
      this.nonSulkCalmAt = now + COMEDY_CONSTANTS.SHAKE_NON_SULK_CALM_MS;
    }
    return null;
  }

  public applyHeadPet(
    now: number,
    source: 'tap' | 'stroke',
  ): { handled: boolean; forgiveCount: SulkForgiveCount; event: ComedyStateEvent | null } {
    if (this.shakeRageStage !== 4) {
      return { handled: false, forgiveCount: this.sulkForgiveCount, event: null };
    }
    if (source === 'tap') {
      if (now - this.lastForgiveTapAt < COMEDY_CONSTANTS.FORGIVE_TAP_DEBOUNCE_MS) {
        return { handled: true, forgiveCount: this.sulkForgiveCount, event: null };
      }
      this.lastForgiveTapAt = now;
    } else {
      if (now - this.lastForgiveStrokeAt < COMEDY_CONSTANTS.FORGIVE_STROKE_DEBOUNCE_MS) {
        return { handled: true, forgiveCount: this.sulkForgiveCount, event: null };
      }
      this.lastForgiveStrokeAt = now;
    }

    // 每次有效摸头续命 45s，避免正准备摸第 3 下突然超时重置
    this.sulkEnteredAt = now;
    const next = Math.min(3, this.sulkForgiveCount + 1) as SulkForgiveCount;
    if (next >= 3) {
      this.shakeRageStage = 0;
      this.sulkForgiveCount = 0;
      this.horizReversals.length = 0;
      this.vertReversals.length = 0;
      this.nonSulkCalmAt = 0;
      return { handled: true, forgiveCount: 3, event: 'forgive_3' };
    }
    this.sulkForgiveCount = next;
    return {
      handled: true,
      forgiveCount: next,
      event: next === 1 ? 'forgive_1' : 'forgive_2',
    };
  }

  public triggerStageDemo(stage: ShakeRageStage, now: number): ComedyStateEvent | null {
    this.horizReversals.length = 0;
    this.vertReversals.length = 0;
    this.sulkForgiveCount = 0;
    if (stage === 0) {
      this.shakeRageStage = 0;
      this.nonSulkCalmAt = 0;
      return null;
    }
    this.clearHunting();
    this.shakeRageStage = stage;
    if (stage === 4) {
      this.sulkEnteredAt = now;
      this.nonSulkCalmAt = 0;
      return 'sulk_enter';
    }
    // Demo 停留 12 秒方便录屏和观察，不立刻消退
    this.nonSulkCalmAt = now + 12_000;
    if (stage === 1) return 'stage1';
    if (stage === 2) return 'stage2';
    return 'stage3';
  }

  public step(now: number, dragging: boolean): ComedyStateEvent | null {
    if (this.shakeRageStage === 4 && !dragging) {
      if (now - this.sulkEnteredAt >= COMEDY_CONSTANTS.SHAKE_SULK_TIMEOUT_MS) {
        this.shakeRageStage = 0;
        this.sulkForgiveCount = 0;
        this.horizReversals.length = 0;
        return 'sulk_timeout';
      }
    } else if (
      (this.shakeRageStage === 1 || this.shakeRageStage === 2 || this.shakeRageStage === 3) &&
      !dragging &&
      this.nonSulkCalmAt > 0 &&
      now >= this.nonSulkCalmAt
    ) {
      this.shakeRageStage = 0;
      this.nonSulkCalmAt = 0;
      this.horizReversals.length = 0;
    }
    return null;
  }

  public getShakeRageStage(): ShakeRageStage {
    return this.shakeRageStage;
  }

  public getSulkForgiveCount(): SulkForgiveCount {
    return this.sulkForgiveCount;
  }

  /** 背身赌气时的侧头回眸角度：0°（完全背身） / 18°（摸第1下） / 42°（摸第2下傲娇斜睨） */
  public getSulkPeekDeg(): number {
    if (this.shakeRageStage !== 4) return 0;
    if (this.sulkForgiveCount === 1) return 18;
    if (this.sulkForgiveCount >= 2) return 42;
    return 0;
  }

  public isSulking(): boolean {
    return this.shakeRageStage === 4;
  }

  public isDraggingOrSulking(dragging: boolean): boolean {
    return dragging || this.shakeRageStage > 0;
  }

  /** Stage 4 背身赌气时的敷衍乱敲偏移与低冲量参数 */
  public computeSloppyKeyOutcome(vk: number, now: number): SloppyKeyOutcome {
    this.sloppySeq = (this.sloppySeq + 1) % 10000;
    const hash = Math.sin((vk * 12.9898 + this.sloppySeq * 78.233) * 1.13) * 43758.5453;
    const fracX = (hash - Math.floor(hash)) * 2 - 1;
    const hashY = Math.sin((vk * 39.346 + this.sloppySeq * 11.135) * 1.71) * 24634.6345;
    const fracY = (hashY - Math.floor(hashY)) * 2 - 1;
    const emitHmphBubble = now - this.lastSloppyBubbleAt > 3600 && this.sloppySeq % 4 === 1;
    if (emitHmphBubble) {
      this.lastSloppyBubbleAt = now;
    }
    return {
      offsetX: fracX * 18,
      offsetY: fracY * 7,
      impulseScale: 0.45,
      emitHmphBubble,
    };
  }

  public setComboStarsEnabled(enabled: boolean): void {
    this.comboStarsEnabled = Boolean(enabled);
  }

  public isComboStarsEnabled(): boolean {
    return this.comboStarsEnabled;
  }

  public setKeyboardRgbMode(mode: KeyboardRgbMode): void {
    if (mode === 'off' || mode === 'warm' || mode === 'cyber' || mode === 'starlight') {
      this.keyboardRgbMode = mode;
    }
  }

  public getKeyboardRgbMode(): KeyboardRgbMode {
    return this.keyboardRgbMode;
  }

  public recordTypingCombo(now: number): TypingComboResult {
    if (now - this.typingComboLastAt <= COMEDY_CONSTANTS.COMBO_GAP_RESET_MS) {
      this.typingComboCount++;
    } else {
      this.typingComboCount = 1;
    }
    this.typingComboLastAt = now;

    if (!this.comboStarsEnabled || this.typingComboCount < COMEDY_CONSTANTS.COMBO_STARS_THRESHOLD) {
      return { count: this.typingComboCount, emitStars: false, starCount: 0, milestone: false };
    }
    const milestone =
      this.typingComboCount === 30 ||
      this.typingComboCount === 50 ||
      this.typingComboCount === 100 ||
      (this.typingComboCount > 100 && this.typingComboCount % 50 === 0);
    return {
      count: this.typingComboCount,
      emitStars: true,
      starCount: milestone ? 2 : 1,
      milestone,
    };
  }

  public resetTypingCombo(): void {
    this.typingComboCount = 0;
    this.typingComboLastAt = -10000;
  }

  public getDebugSnapshot(now: number): ComedyDebugSnapshot {
    const sulkRemainingMs =
      this.shakeRageStage === 4
        ? Math.max(0, COMEDY_CONSTANTS.SHAKE_SULK_TIMEOUT_MS - (now - this.sulkEnteredAt))
        : 0;
    return {
      huntingActive: this.isHuntingActive(now),
      huntingTarget: this.getHuntingTarget(now),
      huntingReversals: this.lastHuntReversals,
      shakeRageStage: this.shakeRageStage,
      horizReversalCount: this.horizReversals.length,
      sulkForgiveCount: this.sulkForgiveCount,
      sulkPeekDeg: this.getSulkPeekDeg(),
      sulkRemainingMs,
      typingComboCount: this.typingComboCount,
      comboStarsEnabled: this.comboStarsEnabled,
      keyboardRgbMode: this.keyboardRgbMode,
    };
  }
}
