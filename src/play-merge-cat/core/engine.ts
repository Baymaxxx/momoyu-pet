/**
 * 《合成大摸鱼》核心状态机（严格零 DOM 依赖）
 * 管理瞄准、投放、合成升级、连击 Combo、气泡台词、粒子烟花、配饰兑换码与结算段位
 */
import { createNoopSoundAdapter } from './audio.ts';
import { createPhysicsBody, stepPhysicsWorld } from './physics.ts';
import { generateRedeemCode } from './redeemCode.ts';
import {
  DEFAULT_BOARD,
  evaluateRank,
  getTierSpec,
  MAX_TIER_LEVEL,
  pickSpawnTier,
  SEASIDE_PALETTE,
} from './tiers.ts';
import type {
  BoardDimensions,
  BubbleNotice,
  FloatingText,
  GamePhase,
  GameSnapshot,
  MergeEvent,
  Particle,
  PhysicsBody,
  RedeemCodeInfo,
  SoundAdapter,
} from './types.ts';

export interface EngineCallbacks {
  readonly onMerge?: (event: MergeEvent, snapshot: GameSnapshot) => void;
  readonly onRedeemUnlocked?: (redeem: RedeemCodeInfo, snapshot: GameSnapshot) => void;
  readonly onGameOver?: (snapshot: GameSnapshot) => void;
  readonly onSnapshotChange?: (snapshot: GameSnapshot) => void;
}

export interface EngineOptions {
  readonly board?: BoardDimensions;
  readonly sound?: SoundAdapter;
  readonly rng?: () => number;
  readonly initialBestScore?: number;
  readonly callbacks?: EngineCallbacks;
}

const DROP_COOLDOWN_SECONDS = 0.36;
const COMBO_WINDOW_SECONDS = 1.6;
const REDEEM_TRIGGER_TIER = 7; // 首次合成 7 阶「奶盖」或 8 阶「海边大猫皇」触发掉落

export class MergeCatEngine {
  readonly board: BoardDimensions;
  private sound: SoundAdapter;
  private readonly rng: () => number;
  private readonly callbacks: EngineCallbacks;

  bodies: PhysicsBody[] = [];
  particles: Particle[] = [];
  floatingTexts: FloatingText[] = [];
  bubbles: BubbleNotice[] = [];

  phase: GamePhase = 'playing';
  score = 0;
  bestScore = 0;
  maxTier = 1;
  currentTier = 1;
  nextTier = 2;
  aimX: number;
  dropCooldown = 0;
  combo = 0;
  maxCombo = 0;
  comboTimer = 0;
  mergeCount = 0;
  dropCount = 0;
  dangerRatio = 0;
  shakeTimer = 0;
  shakeMagnitude = 0;
  elapsedTime = 0;

  redeemCode: RedeemCodeInfo | null = null;
  private unlockedSet = new Set<number>([1]);
  private nextBodyId = 1;
  private nextBubbleId = 1;
  private bubbleCursor = 0;

  constructor(options: EngineOptions = {}) {
    this.board = options.board ?? DEFAULT_BOARD;
    this.sound = options.sound ?? createNoopSoundAdapter();
    this.rng = options.rng ?? Math.random;
    this.callbacks = options.callbacks ?? {};
    this.bestScore = Math.max(0, Math.floor(options.initialBestScore ?? 0));
    this.aimX = (this.board.wallLeft + this.board.wallRight) * 0.5;
    this.reset();
  }

  setSoundAdapter(adapter: SoundAdapter): void {
    this.sound = adapter;
  }

  reset(): void {
    this.bodies = [];
    this.particles = [];
    this.floatingTexts = [];
    this.bubbles = [];
    this.phase = 'playing';
    this.score = 0;
    this.maxTier = 1;
    this.currentTier = pickSpawnTier(this.rng);
    this.nextTier = pickSpawnTier(this.rng);
    this.aimX = (this.board.wallLeft + this.board.wallRight) * 0.5;
    this.dropCooldown = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.mergeCount = 0;
    this.dropCount = 0;
    this.dangerRatio = 0;
    this.shakeTimer = 0;
    this.shakeMagnitude = 0;
    this.redeemCode = null;
    this.unlockedSet = new Set<number>([this.currentTier]);
    this.maxTier = this.currentTier;
    this.emitSnapshot();
  }

  /** 将输入逻辑 X 坐标约束在当前待投放球可容纳的合法墙内区间 */
  setAimX(rawX: number): number {
    const spec = getTierSpec(this.currentTier);
    const minX = this.board.wallLeft + spec.radius + 2;
    const maxX = this.board.wallRight - spec.radius - 2;
    this.aimX = Math.max(minX, Math.min(maxX, rawX));
    return this.aimX;
  }

  moveAimBy(deltaX: number): number {
    return this.setAimX(this.aimX + deltaX);
  }

  canDrop(): boolean {
    return this.phase === 'playing' && this.dropCooldown <= 0;
  }

  /** 投放当前待掉落的球 */
  dropCurrent(x?: number): PhysicsBody | null {
    if (!this.canDrop()) return null;
    if (typeof x === 'number' && Number.isFinite(x)) {
      this.setAimX(x);
    }

    const tier = this.currentTier;
    const body = createPhysicsBody(this.nextBodyId++, tier, this.aimX, this.board.dropY, {
      vx: (this.rng() - 0.5) * 8,
      vy: 42,
    });
    this.bodies.push(body);
    this.dropCount += 1;
    this.dropCooldown = DROP_COOLDOWN_SECONDS;
    this.unlockedSet.add(tier);
    if (tier > this.maxTier) this.maxTier = tier;

    this.currentTier = this.nextTier;
    this.nextTier = pickSpawnTier(this.rng);
    this.setAimX(this.aimX);

    this.sound.play('drop', 0.8);
    this.emitSnapshot();
    return body;
  }

  /**
   * 仅用于测试/演示注入指定阶数球体（仍完整参与真实物理与合并规则）
   */
  spawnTierAt(tier: number, x: number, y: number, options?: { vx?: number; vy?: number; spawnGrace?: number }): PhysicsBody {
    const clampedTier = Math.max(1, Math.min(MAX_TIER_LEVEL, Math.round(tier)));
    const spec = getTierSpec(clampedTier);
    const safeX = Math.max(this.board.wallLeft + spec.radius + 1, Math.min(this.board.wallRight - spec.radius - 1, x));
    const safeY = Math.max(this.board.dropY, Math.min(this.board.floorY - spec.radius, y));
    const body = createPhysicsBody(this.nextBodyId++, clampedTier, safeX, safeY, {
      vx: options?.vx ?? 0,
      vy: options?.vy ?? 0,
      spawnGrace: options?.spawnGrace ?? 0.9,
    });
    this.bodies.push(body);
    this.unlockedSet.add(clampedTier);
    if (clampedTier > this.maxTier) this.maxTier = clampedTier;
    this.emitSnapshot();
    return body;
  }

  /** 单帧推进物理、合并升级、粒子与气泡动画 */
  step(rawDt: number): MergeEvent[] {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsedTime += dt;

    if (this.dropCooldown > 0) {
      this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeMagnitude = 0;
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.updateBubbles(dt);

    if (this.phase !== 'playing') {
      return [];
    }

    const result = stepPhysicsWorld(this.bodies, dt, this.board);
    this.dangerRatio = result.maxDangerRatio;

    const mergeEvents: MergeEvent[] = [];
    if (result.merges.length > 0) {
      // 过滤已合并旧球体
      this.bodies = this.bodies.filter((b) => !b.mergedFlag);

      for (const pair of result.merges) {
        const nextSpec = getTierSpec(pair.nextTier);
        const safeX = Math.max(
          this.board.wallLeft + nextSpec.radius + 1,
          Math.min(this.board.wallRight - nextSpec.radius - 1, pair.midX),
        );
        const safeY = Math.min(this.board.floorY - nextSpec.radius, pair.midY);

        const mergedBody = createPhysicsBody(this.nextBodyId++, nextSpec.level, safeX, safeY, {
          vx: (pair.a.vx + pair.b.vx) * 0.25,
          vy: Math.min(-95, (pair.a.vy + pair.b.vy) * 0.25 - 65),
          spawnGrace: 0.55,
          popSquash: true,
        });
        this.bodies.push(mergedBody);

        this.combo += 1;
        this.comboTimer = COMBO_WINDOW_SECONDS;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.mergeCount += 1;

        const comboMultiplier = 1 + Math.min(1.5, (this.combo - 1) * 0.25);
        const scoreGain = Math.round(nextSpec.score * comboMultiplier);
        this.score += scoreGain;
        if (this.score > this.bestScore) this.bestScore = this.score;

        this.unlockedSet.add(nextSpec.level);
        if (nextSpec.level > this.maxTier) {
          this.maxTier = nextSpec.level;
        }

        // 首次合成 7 阶「奶盖」或 8 阶「海边大猫皇」触发掉落限定海边配饰兑换码
        let firstUnlockRedeem = false;
        if (nextSpec.level >= REDEEM_TRIGGER_TIER && !this.redeemCode) {
          this.redeemCode = generateRedeemCode({
            triggerTier: nextSpec.level,
            triggerTierName: nextSpec.name,
            rng: this.rng,
          });
          firstUnlockRedeem = true;
        }

        // 音效与演出反馈
        this.sound.play(nextSpec.soundEffect, Math.min(1.3, 0.75 + nextSpec.level * 0.08));
        this.spawnMergeEffects(nextSpec.level, safeX, safeY, scoreGain);

        if (nextSpec.level >= 5) {
          this.pushBubble(nextSpec.name, nextSpec.bubbles, nextSpec.ringColor, safeX, safeY - nextSpec.radius - 10);
          this.triggerShake(nextSpec.level === 8 ? 8 : nextSpec.level >= 7 ? 5 : 3, nextSpec.level === 8 ? 0.35 : 0.18);
        } else if (this.combo >= 3) {
          this.triggerShake(2.5, 0.12);
        }

        const evt: MergeEvent = {
          newBodyId: mergedBody.id,
          tier: nextSpec.level,
          x: safeX,
          y: safeY,
          scoreGain,
          combo: this.combo,
          firstUnlockRedeem,
        };
        mergeEvents.push(evt);
        const snap = this.getSnapshot();
        this.callbacks.onMerge?.(evt, snap);
        if (firstUnlockRedeem && this.redeemCode) {
          this.callbacks.onRedeemUnlocked?.(this.redeemCode, snap);
        }
      }
      this.emitSnapshot();
    }

    if (result.overflowed) {
      this.finishGame();
    }

    return mergeEvents;
  }

  /** 主动结算或物理溢出结算 */
  finishGame(): GameSnapshot {
    if (this.phase === 'gameover') return this.getSnapshot();
    this.phase = 'gameover';
    this.dangerRatio = 1;
    this.sound.play('gameover', 1);
    const snap = this.getSnapshot();
    this.callbacks.onSnapshotChange?.(snap);
    this.callbacks.onGameOver?.(snap);
    return snap;
  }

  getSnapshot(): GameSnapshot {
    const rank = evaluateRank(this.score, this.maxTier);
    const maxSpec = getTierSpec(this.maxTier);
    const activeBubble = this.bubbles.length > 0 ? this.bubbles[this.bubbles.length - 1] : null;
    return {
      phase: this.phase,
      score: this.score,
      bestScore: this.bestScore,
      maxTier: this.maxTier,
      maxTierName: maxSpec.name,
      currentTier: this.currentTier,
      nextTier: this.nextTier,
      combo: this.combo,
      maxCombo: this.maxCombo,
      mergeCount: this.mergeCount,
      dropCount: this.dropCount,
      dangerRatio: this.dangerRatio,
      redeemCode: this.redeemCode,
      rank,
      unlockedTiers: Array.from(this.unlockedSet).sort((a, b) => a - b),
      activeBubble,
    };
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshotChange?.(this.getSnapshot());
  }

  private triggerShake(magnitude: number, duration: number): void {
    if (magnitude >= this.shakeMagnitude) {
      this.shakeMagnitude = magnitude;
      this.shakeTimer = Math.max(this.shakeTimer, duration);
    }
  }

  private pushBubble(speaker: string, lines: readonly string[], accentColor: string, x: number, y: number): void {
    if (!lines.length) return;
    const text = lines[this.bubbleCursor % lines.length];
    this.bubbleCursor += 1;
    this.bubbles.push({
      id: this.nextBubbleId++,
      speaker,
      text,
      accentColor,
      x: Math.max(this.board.wallLeft + 74, Math.min(this.board.wallRight - 74, x)),
      y: Math.max(this.board.dangerLineY + 12, Math.min(this.board.floorY - 96, y)),
      life: 0,
      maxLife: 2.35,
    });
    if (this.bubbles.length > 2) {
      this.bubbles.shift();
    }
  }

  private spawnMergeEffects(tier: number, x: number, y: number, scoreGain: number): void {
    const spec = getTierSpec(tier);

    // 1. 扩散光环
    this.particles.push({
      kind: 'ring',
      x,
      y,
      vx: 0,
      vy: 0,
      size: spec.radius * 0.72,
      color: spec.ringColor,
      alpha: 0.9,
      life: 0,
      maxLife: 0.42,
      rotation: 0,
      vRot: 0,
    });

    // 2. 漂浮加分与连击文字
    const comboLabel = this.combo >= 2 ? ` ×${this.combo}` : '';
    this.floatingTexts.push({
      text: `+${scoreGain}${comboLabel}`,
      x,
      y: y - spec.radius * 0.45,
      vy: -56,
      color: tier >= 7 ? SEASIDE_PALETTE.arcadeGold : SEASIDE_PALETTE.warmPaperBright,
      strokeColor: SEASIDE_PALETTE.ink,
      fontSize: tier >= 7 ? 24 : tier >= 5 ? 20 : 16,
      life: 0,
      maxLife: 0.95,
    });

    // 3. 阶数专属粒子：7 阶奶盖治愈爱心、8 阶大猫皇烟花、其余星点泡泡
    const count = tier === 8 ? 34 : tier === 7 ? 20 : tier >= 5 ? 14 : 9;
    const palette =
      tier === 8
        ? ['#FFCF45', '#FF5E34', '#A4EFC8', '#92D7FA', '#FFB5C8']
        : tier === 7
          ? ['#F69987', '#FFB5C8', '#92D7FA', '#FFF9EC']
          : tier === 6
            ? ['#EFB480', '#FFCF45', '#FF5E34', '#FFF9EC']
            : tier === 5
              ? ['#A4EFC8', '#9FC7A5', '#FFCF45', '#FFF9EC']
              : [spec.ringColor, SEASIDE_PALETTE.arcadeGold, SEASIDE_PALETTE.warmPaperBright];

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (this.rng() - 0.5) * 0.4;
      const speed = (tier === 8 ? 175 : 95) + this.rng() * (tier >= 7 ? 145 : 85);
      const kind =
        tier === 7
          ? i % 2 === 0
            ? 'heart'
            : 'star'
          : tier === 8
            ? i % 3 === 0
              ? 'star'
              : i % 3 === 1
                ? 'heart'
                : 'spark'
            : i % 2 === 0
              ? 'spark'
              : 'bubble';

      this.particles.push({
        kind,
        x: x + Math.cos(angle) * spec.radius * 0.25,
        y: y + Math.sin(angle) * spec.radius * 0.25,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (tier >= 7 ? 65 : 28),
        size: kind === 'heart' ? 8 + this.rng() * 6 : 4 + this.rng() * 5,
        color: palette[i % palette.length],
        strokeColor: SEASIDE_PALETTE.ink,
        alpha: 1,
        life: 0,
        maxLife: (tier === 8 ? 0.95 : 0.65) + this.rng() * 0.35,
        rotation: this.rng() * Math.PI * 2,
        vRot: (this.rng() - 0.5) * 6,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const progress = p.life / p.maxLife;
      if (p.kind === 'ring') {
        p.size += dt * 155;
        p.alpha = 1 - progress;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.kind === 'heart' ? 90 : 280) * dt;
        p.vx *= 0.97;
        p.rotation += p.vRot * dt;
        p.alpha = 1 - progress * progress;
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private updateBubbles(dt: number): void {
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.bubbles.splice(i, 1);
      }
    }
  }
}
