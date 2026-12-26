/**
 * 全页面级实时猫咪光标 + 2.5× 特写窗同步渲染控制器
 * 100% 复用仓内 v0.6.6 真实猫咪光标图集 src/plugins/catCursor/cats.png（1024×2304，8×18 网格）。
 * 特色：
 * - 全页面平滑跟随（包括顶栏按钮、废纸篓与下方操作按钮），左上角小红箭头热点精准对齐不遮挡；
 * - 专属「清空垃圾桶」三段 Q 弹动作（1.40s 常规 / 1.70s 批量彩蛋），含迷你竹节小扫帚、
 *   旋转皱纸团、小鱼骨头、扫风弧线/风圈、360° 翻滚与高对比度亮金色闪星；
 * - 全页面光标本体与舞台左上角「2.5× 实时特写窗」共享同一套状态机与粒子系统，并完整同步 0.5x 慢放。
 */

import cursorAtlasUrl from '../plugins/catCursor/cats.png';
import { CAT_PROFILES, type PreviewCatId, type TrashSweepMode } from './types';

interface MiniDebris {
  kind: 'paper' | 'fishbone';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  size: number;
  age: number;
  life: number;
  seed: number;
  tint: string;
}

interface MiniSparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  rot: number;
  vrot: number;
}

interface MiniDust {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
}

interface SweepTrigger {
  t: number;
  fired: boolean;
  idx: number;
}

export interface CursorCloseupStatus {
  label: string;
  active: boolean;
}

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

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export class CatCursorLinkController {
  private readonly globalCanvas: HTMLCanvasElement;
  private readonly globalCtx: CanvasRenderingContext2D;
  private readonly closeupCanvas: HTMLCanvasElement;
  private readonly closeupCtx: CanvasRenderingContext2D;
  private readonly onCloseupStatus?: (status: CursorCloseupStatus) => void;

  private readonly sprite = new Image();
  private spriteReady = false;

  private enabled = true;
  private catId: PreviewCatId = 'black';
  private playbackRate = 1.0;

  // 全页面视口指针状态
  private pointerActive = false;
  private px = -200;
  private py = -200;
  private lastPx = -200;
  private lastPy = -200;
  private speed = 0;
  private facingLeft = false;
  private stepPhase = 0;
  private pressUntil = 0;

  // 专属「清空垃圾桶」动作状态（局部设计坐标系：热点在 (0, 0)，基准光标图尺寸 = 64）
  private reactionActive = false;
  private reactionMode: TrashSweepMode = 'normal';
  private reactionElapsed = 0;
  private reactionDuration = 1.4;
  private sweepTriggers: SweepTrigger[] = [];
  private finishBurstFired = false;

  private debris: MiniDebris[] = [];
  private sparkles: MiniSparkle[] = [];
  private dusts: MiniDust[] = [];

  private globalWidth = 1;
  private globalHeight = 1;
  private closeupWidth = 1;
  private closeupHeight = 1;
  private lastStatusLabel = '';
  private lastStatusActive = false;

  constructor(
    globalCanvas: HTMLCanvasElement,
    closeupCanvas: HTMLCanvasElement,
    onCloseupStatus?: (status: CursorCloseupStatus) => void,
  ) {
    this.globalCanvas = globalCanvas;
    const gCtx = globalCanvas.getContext('2d');
    if (!gCtx) throw new Error('Global cursor canvas 2D context unavailable');
    this.globalCtx = gCtx;

    this.closeupCanvas = closeupCanvas;
    const cCtx = closeupCanvas.getContext('2d');
    if (!cCtx) throw new Error('Closeup cursor canvas 2D context unavailable');
    this.closeupCtx = cCtx;

    this.onCloseupStatus = onCloseupStatus;

    this.sprite.onload = () => {
      this.spriteReady = true;
    };
    this.sprite.src = cursorAtlasUrl;
  }

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      this.reactionActive = false;
      this.debris.length = 0;
      this.sparkles.length = 0;
      this.dusts.length = 0;
      this.emitCloseupStatus('已关闭', false);
    } else {
      this.emitCloseupStatus('待机呼吸', false);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setCat(catId: PreviewCatId): void {
    this.catId = catId;
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.25, Math.min(2.0, rate));
  }

  public isReactionActive(): boolean {
    return this.reactionActive;
  }

  public getReactionProgress(): number {
    if (!this.reactionActive || this.reactionDuration <= 0) return 0;
    return clamp01(this.reactionElapsed / this.reactionDuration);
  }

  public resizeGlobal(width: number, height: number): void {
    this.globalWidth = Math.max(1, width);
    this.globalHeight = Math.max(1, height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(this.globalWidth * dpr);
    const bh = Math.round(this.globalHeight * dpr);
    if (this.globalCanvas.width !== bw || this.globalCanvas.height !== bh) {
      this.globalCanvas.width = bw;
      this.globalCanvas.height = bh;
    }
    this.globalCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public resizeCloseup(width: number, height: number): void {
    this.closeupWidth = Math.max(1, width);
    this.closeupHeight = Math.max(1, height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.round(this.closeupWidth * dpr);
    const bh = Math.round(this.closeupHeight * dpr);
    if (this.closeupCanvas.width !== bw || this.closeupCanvas.height !== bh) {
      this.closeupCanvas.width = bw;
      this.closeupCanvas.height = bh;
    }
    this.closeupCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public onPointerMove(clientX: number, clientY: number, isTouch: boolean): void {
    if (isTouch) return;
    if (!this.pointerActive) {
      this.lastPx = clientX;
      this.lastPy = clientY;
    }
    this.pointerActive = true;
    this.px = clientX;
    this.py = clientY;
  }

  public onPointerLeave(): void {
    this.pointerActive = false;
  }

  public onPointerDown(isTouch: boolean): void {
    if (isTouch) return;
    this.pressUntil = performance.now() + 150;
  }

  public triggerTrashReaction(mode: TrashSweepMode): void {
    if (!this.enabled) return;
    this.reactionActive = true;
    this.reactionMode = mode;
    this.reactionElapsed = 0;
    this.reactionDuration = mode === 'bulk' ? 1.7 : 1.4;
    this.finishBurstFired = false;
    this.debris.length = 0;
    this.sparkles.length = 0;
    this.dusts.length = 0;

    if (mode === 'bulk') {
      this.sweepTriggers = [
        { t: 0.24, fired: false, idx: 0 },
        { t: 0.45, fired: false, idx: 1 },
        { t: 0.67, fired: false, idx: 2 },
        { t: 0.89, fired: false, idx: 3 },
      ];
      this.emitCloseupStatus('狂风扫除 ×4', true);
    } else {
      this.sweepTriggers = [
        { t: 0.26, fired: false, idx: 0 },
        { t: 0.49, fired: false, idx: 1 },
        { t: 0.72, fired: false, idx: 2 },
      ];
      this.emitCloseupStatus('迷你疾扫 ×3', true);
    }
  }

  public stepAndRender(rawDt: number, nowMs: number): void {
    this.globalCtx.clearRect(0, 0, this.globalWidth, this.globalHeight);
    this.closeupCtx.clearRect(0, 0, this.closeupWidth, this.closeupHeight);
    if (!this.enabled || !this.spriteReady) return;

    const motionDt = Math.min(0.05, Math.max(0.001, rawDt));
    const animDt = motionDt * this.playbackRate;

    // 1) 更新全页面鼠标速度与步态
    if (this.pointerActive) {
      const dx = this.px - this.lastPx;
      const dy = this.py - this.lastPy;
      const dist = Math.hypot(dx, dy);
      const instSpeed = dist / Math.max(0.008, motionDt);
      this.speed += (Math.min(2200, instSpeed) - this.speed) * Math.min(1, motionDt * 16);
      if (Math.abs(dx) > 0.6) {
        this.facingLeft = dx < 0;
      }
      if (this.speed > 20) {
        this.stepPhase += motionDt * (this.speed > 460 ? 15 : 8.5);
      }
      this.lastPx = this.px;
      this.lastPy = this.py;
    } else {
      this.speed *= Math.max(0, 1 - motionDt * 10);
    }

    // 2) 推进专属清空垃圾桶动作状态机（同步 0.5x 慢放）
    if (this.reactionActive) {
      this.reactionElapsed += animDt;
      const bulk = this.reactionMode === 'bulk';
      const finishStart = bulk ? 1.08 : 0.92;

      for (const trig of this.sweepTriggers) {
        if (!trig.fired && this.reactionElapsed >= trig.t) {
          trig.fired = true;
          this.spawnSweepBurst(trig.idx, bulk);
        }
      }

      if (!this.finishBurstFired && this.reactionElapsed >= finishStart + 0.04) {
        this.finishBurstFired = true;
        this.spawnFinishSparkles(bulk);
        this.emitCloseupStatus(bulk ? '360° 翻滚闪星' : '蹦跳甩尾闪星', true);
      }

      if (this.reactionElapsed >= this.reactionDuration) {
        this.reactionActive = false;
        this.emitCloseupStatus('待机呼吸', false);
      }
    } else if (nowMs < this.pressUntil) {
      this.emitCloseupStatus('点击轻扑', false);
    } else if (this.speed > 40) {
      this.emitCloseupStatus('跟随奔跑', false);
    } else {
      this.emitCloseupStatus('待机呼吸', false);
    }

    // 3) 推进共享局部粒子（纸团、鱼骨、灰尘、亮金闪星）
    this.stepParticles(animDt);

    // 4) 计算当前这一帧的统一动作姿势
    const pose = this.computePose(nowMs);

    // 5) 渲染全页面级实时猫咪光标本体（scale = 1.0，热点精准贴齐鼠标坐标）
    if (this.pointerActive) {
      this.globalCtx.save();
      this.globalCtx.translate(this.px, this.py);
      this.renderCursorScene(this.globalCtx, pose, 1.0, false);
      this.globalCtx.restore();
    }

    // 6) 渲染舞台左上角「2.5× 实时特写窗」（电脑与手机同步清晰放大呈现）
    this.renderCloseupCardCanvas(pose);
  }

  private emitCloseupStatus(label: string, active: boolean): void {
    if (label === this.lastStatusLabel && active === this.lastStatusActive) return;
    this.lastStatusLabel = label;
    this.lastStatusActive = active;
    this.onCloseupStatus?.({ label, active });
  }

  private spawnSweepBurst(sweepIdx: number, bulk: boolean): void {
    const tints = ['#fffaf0', '#f7eedc', '#efe2c9', '#fff6e4'];
    const count = bulk ? 3 + (sweepIdx % 2) : 2 + (sweepIdx % 2 === 0 ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) * 0.5) * 0.28;
      this.debris.push({
        kind: 'paper',
        x: 42 + (Math.random() - 0.5) * 6,
        y: 44 + (Math.random() - 0.5) * 6,
        vx: (bulk ? 68 : 54) + i * 16 + Math.random() * 18,
        vy: -24 - Math.random() * 24 + spread * 34,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 6),
        size: (bulk ? 5.6 : 5.2) + Math.random() * 1.6,
        age: 0,
        life: bulk ? 0.62 : 0.56,
        seed: 31 + sweepIdx * 47 + i * 19,
        tint: tints[(sweepIdx + i) % tints.length],
      });
    }

    // 批量清空 ×12 第 2 趟和第 4 趟各甩出 1 根清晰手绘迷你小鱼骨头
    if (bulk && (sweepIdx === 1 || sweepIdx === 3)) {
      this.debris.push({
        kind: 'fishbone',
        x: 44,
        y: 42,
        vx: 78 + sweepIdx * 7,
        vy: -42 - (sweepIdx === 3 ? 10 : 0),
        rot: -0.35,
        vrot: sweepIdx === 1 ? 8.5 : -9.2,
        size: 1.08,
        age: 0,
        life: 0.72,
        seed: 801 + sweepIdx * 17,
        tint: '#fff9ed',
      });
    }

    // 迷你漫画小烟尘
    for (let d = 0; d < (bulk ? 3 : 2); d++) {
      this.dusts.push({
        x: 40 + d * 4,
        y: 48 + (Math.random() - 0.5) * 4,
        vx: 24 + Math.random() * 24,
        vy: -8 - Math.random() * 14,
        r: 3.2 + Math.random() * 2.2,
        age: 0,
        life: 0.34,
      });
    }
  }

  private spawnFinishSparkles(bulk: boolean): void {
    // 围绕小猫头顶与身周爆出清晰亮金色四角星（避开左上角 (0,0) 热点！）
    const specs: Array<[number, number, number, number, number]> = bulk
      ? [
          [26, 10, -14, -26, 7.6],
          [48, 8, 12, -30, 8.6],
          [60, 22, 26, -18, 7.0],
          [62, 42, 28, -4, 6.4],
          [16, 26, -12, -16, 6.2],
          [38, 4, 2, -34, 7.2],
        ]
      : [
          [28, 10, -10, -24, 7.4],
          [49, 10, 14, -28, 8.2],
          [60, 26, 24, -14, 6.8],
          [56, 44, 22, -4, 6.0],
        ];
    for (const [x, y, vx, vy, size] of specs) {
      this.sparkles.push({
        x,
        y,
        vx,
        vy,
        size,
        age: 0,
        life: bulk ? 0.62 : 0.48,
        rot: Math.random() * Math.PI * 0.4,
        vrot: (Math.random() > 0.5 ? 1 : -1) * 2.4,
      });
    }
  }

  private stepParticles(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const p = this.debris[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.debris.splice(i, 1);
        continue;
      }
      p.vy += 155 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }

    for (let i = this.dusts.length - 1; i >= 0; i--) {
      const d = this.dusts[i];
      d.age += dt;
      if (d.age >= d.life) {
        this.dusts.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }

    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.sparkles.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.max(0, 1 - dt * 2.1);
      s.vy *= Math.max(0, 1 - dt * 1.4);
      s.rot += s.vrot * dt;
    }
  }

  private computePose(nowMs: number): {
    frameInGroup: number;
    offsetX: number;
    offsetY: number;
    scaleX: number;
    scaleY: number;
    rot: number;
    broomScale: number;
    broomAngle: number;
    broomBend: number;
    broomBig: boolean;
    windArcAlpha: number;
    windArcPhase: number;
    whirlwindAlpha: number;
    whirlwindPhase: number;
    tailWagAlpha: number;
    tailWagPhase: number;
    spinTrailAlpha: number;
  } {
    // 默认待机微呼吸 + 偶尔眨眼 / 移动步态 / 按下轻扑
    const breath = Math.sin((nowMs / 1000) * 2.8);
    let frameInGroup = nowMs % 3600 < 120 ? 1 : 0;
    let offsetX = 0;
    let offsetY = breath * 0.9;
    let scaleX = 1 - breath * 0.012;
    let scaleY = 1 + breath * 0.015;
    let rot = 0;

    let broomScale = 0;
    let broomAngle = -0.5;
    let broomBend = 0;
    let broomBig = false;
    let windArcAlpha = 0;
    let windArcPhase = 0;
    let whirlwindAlpha = 0;
    let whirlwindPhase = 0;
    let tailWagAlpha = 0;
    let tailWagPhase = 0;
    let spinTrailAlpha = 0;

    if (!this.reactionActive) {
      if (nowMs < this.pressUntil) {
        frameInGroup = 10;
        scaleX = 1.09;
        scaleY = 0.9;
        offsetY = 2.2;
      } else if (this.speed > 28) {
        const base = 2 + (this.facingLeft ? 38 : 0) + (this.speed > 460 ? 4 : 0);
        frameInGroup = base + (Math.floor(this.stepPhase) % 4);
        offsetY = -Math.abs(Math.sin(this.stepPhase * Math.PI * 0.5)) * 2.2;
      }
      return {
        frameInGroup,
        offsetX,
        offsetY,
        scaleX,
        scaleY,
        rot,
        broomScale,
        broomAngle,
        broomBend,
        broomBig,
        windArcAlpha,
        windArcPhase,
        whirlwindAlpha,
        whirlwindPhase,
        tailWagAlpha,
        tailWagPhase,
        spinTrailAlpha,
      };
    }

    const t = this.reactionElapsed;
    const bulk = this.reactionMode === 'bulk';
    broomBig = bulk;

    const sweepStart = bulk ? 0.2 : 0.22;
    const sweepEnd = bulk ? 1.08 : 0.92;
    const sweepCount = bulk ? 4 : 3;

    if (t < sweepStart) {
      // ===== 阶段 1：Q 弹起势 + 抄起迷你竹节小扫帚 =====
      const p = clamp01(t / sweepStart);
      if (p < 0.45) {
        const q = p / 0.45;
        scaleX = lerp(1, 1.17, q);
        scaleY = lerp(1, 0.83, q);
        offsetY = lerp(0, 3.2, q);
        rot = lerp(0, -0.1, q);
      } else {
        const q = (p - 0.45) / 0.55;
        scaleX = lerp(1.17, 0.9, q);
        scaleY = lerp(0.83, 1.13, q);
        offsetY = lerp(3.2, -6.5, easeOutBack(q));
        rot = lerp(-0.1, 0.08, q);
      }
      broomScale = clamp01(easeOutBack(clamp01((p - 0.14) / 0.86)));
      broomAngle = lerp(-1.05, -0.62, p);
      frameInGroup = p < 0.5 ? 31 : 10;
    } else if (t < sweepEnd) {
      // ===== 阶段 2：迷你疾扫 ×3（常规） / 4 趟高速狂扫 + 风圈（批量） =====
      const sp = clamp01((t - sweepStart) / (sweepEnd - sweepStart));
      const cycleFloat = sp * sweepCount;
      const cycleIdx = Math.min(sweepCount - 1, Math.floor(cycleFloat));
      const lp = cycleFloat - cycleIdx;

      broomScale = 1.0;
      if (lp < 0.54) {
        // 向前右下猛力疾扫
        const f = easeInOutCubic(lp / 0.54);
        broomAngle = lerp(-0.78, 0.72, f);
        broomBend = Math.sin(f * Math.PI) * (bulk ? 1.0 : 0.82);
        offsetX = lerp(-4.5, 5.5, f);
        offsetY = -Math.sin(f * Math.PI) * (bulk ? 5.8 : 4.2);
        rot = lerp(-0.22, 0.26, f) * (bulk ? 1.15 : 1.0);
        const stretch = Math.sin(f * Math.PI);
        scaleX = 1 + stretch * (bulk ? 0.14 : 0.1);
        scaleY = 1 - stretch * (bulk ? 0.11 : 0.08);
        windArcAlpha = Math.sin(f * Math.PI) * 0.95;
        windArcPhase = f;
      } else {
        // 迅速回抽蓄力准备下一趟
        const b = easeInOutCubic((lp - 0.54) / 0.46);
        broomAngle = lerp(0.72, -0.78, b);
        broomBend = -Math.sin(b * Math.PI) * 0.35;
        offsetX = lerp(5.5, -4.5, b);
        offsetY = Math.sin(b * Math.PI) * 2.2;
        rot = lerp(0.26, -0.22, b);
        scaleX = 1 - Math.sin(b * Math.PI) * 0.07;
        scaleY = 1 + Math.sin(b * Math.PI) * 0.08;
        windArcAlpha = Math.max(0, 1 - b * 2.2) * 0.55;
        windArcPhase = 1;
      }

      if (bulk) {
        whirlwindAlpha = Math.sin(sp * Math.PI) * 0.88;
        whirlwindPhase = sp * 4.5;
      }

      // 动态奔跑/挥爪帧交替，让小猫表情动作极有活力
      const activeFrames = bulk ? [6, 10, 7, 45, 8, 10] : [10, 6, 7, 10, 44, 45];
      frameInGroup = activeFrames[Math.floor(cycleFloat * 3.2) % activeFrames.length];
    } else {
      // ===== 阶段 3：收尾（常规：连蹦两下 + 开心眯眼甩尾闪星 / 批量：360° 翻滚落地 + 闪星） =====
      const fp = clamp01((t - sweepEnd) / (this.reactionDuration - sweepEnd));
      broomScale = Math.max(0, 1 - fp / 0.18);
      broomAngle = lerp(0.45, -0.9, clamp01(fp / 0.18));

      if (bulk) {
        // 批量版：前 60% 凌空 360° 翻滚转圈，后 40% 稳稳落地开心眯眼小蹦 + 甩尾
        if (fp < 0.6) {
          const rp = fp / 0.6;
          const spinEase = easeInOutCubic(rp);
          rot = spinEase * Math.PI * 2;
          offsetY = -Math.sin(rp * Math.PI) * 14.5;
          scaleX = 1 + Math.sin(rp * Math.PI) * 0.08;
          scaleY = 1 - Math.sin(rp * Math.PI) * 0.06;
          spinTrailAlpha = Math.sin(rp * Math.PI) * 0.9;
          // 复用 cats.png 真实翻滚帧 14..19
          frameInGroup = 14 + Math.min(5, Math.floor(rp * 6));
        } else {
          const lp = (fp - 0.6) / 0.4;
          const landSquash = lp < 0.3 ? Math.sin((lp / 0.3) * Math.PI) : 0;
          const hop = lp >= 0.3 ? Math.sin(((lp - 0.3) / 0.7) * Math.PI) : 0;
          scaleX = 1 + landSquash * 0.18 - hop * 0.08;
          scaleY = 1 - landSquash * 0.16 + hop * 0.1;
          offsetY = landSquash * 3 - hop * 7.5;
          rot = Math.sin(lp * Math.PI * 4) * 0.16 * (1 - lp * 0.4);
          tailWagAlpha = Math.sin(lp * Math.PI) * 0.85;
          tailWagPhase = lp * 4.5;
          // 开心眯眼呼噜帧 20..23
          frameInGroup = 20 + (Math.floor(lp * 8) % 4);
        }
      } else {
        // 常规版：原地欢快连蹦两下 + 高频甩尾 + 开心眯眼帧
        const hopPhase = fp * 2;
        const hopFrac = hopPhase - Math.floor(hopPhase);
        const hopH = Math.sin(hopFrac * Math.PI);
        const env = 1 - fp * 0.25;
        offsetY = -hopH * 11.5 * env;
        scaleX = 1 + (hopFrac < 0.18 ? 0.14 : -hopH * 0.08);
        scaleY = 1 + (hopFrac < 0.18 ? -0.12 : hopH * 0.1);
        rot = Math.sin(fp * Math.PI * 6) * 0.19 * (1 - fp * 0.2);
        tailWagAlpha = Math.sin(fp * Math.PI) * 0.88;
        tailWagPhase = fp * 5.2;
        // 开心眯眼呼噜帧 20..23
        frameInGroup = 20 + (Math.floor(fp * 10) % 4);
      }
    }

    return {
      frameInGroup,
      offsetX,
      offsetY,
      scaleX,
      scaleY,
      rot,
      broomScale,
      broomAngle,
      broomBend,
      broomBig,
      windArcAlpha,
      windArcPhase,
      whirlwindAlpha,
      whirlwindPhase,
      tailWagAlpha,
      tailWagPhase,
      spinTrailAlpha,
    };
  }

  private renderCloseupCardCanvas(pose: ReturnType<CatCursorLinkController['computePose']>): void {
    const ctx = this.closeupCtx;
    const w = this.closeupWidth;
    const h = this.closeupHeight;

    // 淡暖底面小投影，突出 2.5× 放大后的小猫动作主体
    ctx.save();
    const compact = w < 185;
    // 基准光标绘制尺寸为 64px，2.5× 目标下在特写窗里精确放大，并随手机/桌面留出扫帚与飞纸团空间
    const sceneScale = compact ? 1.62 : 2.02;
    // 将局部热点 (0, 0) 定位在特写窗偏左上安全位，让小猫主体居左中、扫帚与纸团向右下方绽放
    const originX = compact ? 14 : 20;
    const originY = compact ? 16 : 16;

    // 柔和桌面接触影
    const shadowX = originX + 36 * sceneScale;
    const shadowY = originY + 57 * sceneScale;
    const grad = ctx.createRadialGradient(shadowX, shadowY, 4, shadowX, shadowY, 34 * sceneScale);
    grad.addColorStop(0, 'rgba(92, 64, 38, 0.18)');
    grad.addColorStop(1, 'rgba(92, 64, 38, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, 32 * sceneScale, 6.5 * sceneScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(originX, originY);
    this.renderCursorScene(ctx, pose, sceneScale, true);
    ctx.restore();
  }

  /**
   * 统一场景渲染（全页面光标本体与 2.5× 特写窗 100% 共享）：
   * 局部坐标系中 (0, 0) 为鼠标点击热点，左上角小红箭头始终清晰不遮挡。
   */
  private renderCursorScene(
    ctx: CanvasRenderingContext2D,
    pose: ReturnType<CatCursorLinkController['computePose']>,
    scale: number,
    isCloseup: boolean,
  ): void {
    const spriteSize = 64;
    const hotOffset = (8 / 128) * spriteSize; // = 4px
    const bodyCenterX = spriteSize * 0.54 - hotOffset; // ~30.6
    const bodyCenterY = spriteSize * 0.56 - hotOffset; // ~31.8

    ctx.save();
    ctx.scale(scale, scale);

    // 1) 批量彩蛋迷你风圈（背景层，绕小猫身周，避开左上角热点）
    if (pose.whirlwindAlpha > 0.02) {
      this.drawMiniWhirlwind(ctx, bodyCenterX + 5, bodyCenterY + 6, pose.whirlwindPhase, pose.whirlwindAlpha);
    }

    // 2) 360° 翻滚速度环（批量收尾）
    if (pose.spinTrailAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = pose.spinTrailAlpha;
      ctx.strokeStyle = '#f2b83d';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(bodyCenterX + 2, bodyCenterY + pose.offsetY, 24, pose.rot - 1.9, pose.rot - 0.15);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 251, 240, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bodyCenterX + 2, bodyCenterY + pose.offsetY, 20.5, pose.rot - 2.4, pose.rot - 0.8);
      ctx.stroke();
      ctx.restore();
    }

    // 3) 收尾高频甩尾动感短弧线（右侧尾尖，不挡热点）
    if (pose.tailWagAlpha > 0.02) {
      this.drawTailWagLines(
        ctx,
        bodyCenterX + 18,
        bodyCenterY + 12 + pose.offsetY,
        pose.tailWagPhase,
        pose.tailWagAlpha,
      );
    }

    // 4) 绘制 cats.png 真实三猫光标帧
    const rowGroup = CAT_PROFILES[this.catId].cursorRowGroup;
    const index = rowGroup * 48 + pose.frameInGroup;
    const sx = (index % 8) * 128;
    const sy = Math.floor(index / 8) * 128;

    ctx.save();
    // 轻微阴影让浅色系（奶盖/花卷）在任何页面底色上都立体清晰
    if (!isCloseup) {
      ctx.shadowColor = 'rgba(54, 36, 20, 0.18)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;
    }
    ctx.translate(bodyCenterX + pose.offsetX, bodyCenterY + pose.offsetY);
    ctx.rotate(pose.rot);
    ctx.scale(pose.scaleX, pose.scaleY);
    ctx.drawImage(
      this.sprite,
      sx,
      sy,
      128,
      128,
      -spriteSize * 0.54,
      -spriteSize * 0.56,
      spriteSize,
      spriteSize,
    );
    ctx.restore();

    // 5) 迷你竹节小扫帚（在猫身右爪侧挥动，既不碰左上角热点也不遮挡小猫大眼睛）
    if (pose.broomScale > 0.02) {
      const broomX = bodyCenterX + 19 + pose.offsetX * 0.8;
      const broomY = bodyCenterY + 10 + pose.offsetY * 0.65;
      this.drawMiniBambooBroom(
        ctx,
        broomX,
        broomY,
        pose.broomAngle,
        pose.broomScale * (pose.broomBig ? 1.1 : 0.98),
        pose.broomBend,
      );
    }

    // 6) 清晰白色+暖米扫风弧线（向右下方甩出）
    if (pose.windArcAlpha > 0.02) {
      this.drawMiniSweepArcs(
        ctx,
        bodyCenterX + 20,
        bodyCenterY + 14,
        pose.windArcPhase,
        pose.windArcAlpha,
        pose.broomBig,
      );
    }

    // 7) 迷你灰白漫画小烟尘
    for (const d of this.dusts) {
      const u = d.age / d.life;
      const alpha = (1 - u) * 0.72;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff9ef';
      ctx.strokeStyle = 'rgba(92, 70, 52, 0.38)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * (0.75 + u * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 8) 飞出的迷你旋转皱纸团 & 迷你手绘小鱼骨头
    for (const p of this.debris) {
      const u = p.age / p.life;
      const alpha = u < 0.72 ? 1 : Math.max(0, (1 - u) / 0.28);
      if (p.kind === 'fishbone') {
        this.drawMiniFishbone(ctx, p.x, p.y, p.rot, p.size, alpha);
      } else {
        this.drawMiniPaperBall(ctx, p.x, p.y, p.size, p.rot, p.seed, p.tint, alpha);
      }
    }

    // 9) 高对比度亮金色四角星 ✦（头顶与身周爆出）
    for (const sp of this.sparkles) {
      const u = sp.age / sp.life;
      const alpha = u < 0.2 ? u / 0.2 : Math.max(0, 1 - (u - 0.2) / 0.8);
      const pulse = 0.78 + Math.sin(u * Math.PI) * 0.45;
      this.drawBrightGoldStar(ctx, sp.x, sp.y, sp.size * pulse, sp.rot, alpha);
    }

    ctx.restore();
  }

  /** 与 v0.6.6 猫咪光标粗描边画风一致的迷你竹节小扫帚 */
  private drawMiniBambooBroom(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    scale: number,
    bend: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    // 竹节长柄（向上略伸出猫爪、向下连草帚，全在猫身右侧不碰热点）
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 柄底描边 + 暖竹填充（紧贴猫爪右侧，不挡猫脸与眼睛，且底部不裁切）
    ctx.strokeStyle = '#3b2b20';
    ctx.lineWidth = 5.0;
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(0, 10.5);
    ctx.stroke();

    ctx.strokeStyle = '#d6a45c';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 10);
    ctx.stroke();

    // 两道小竹节纹
    ctx.strokeStyle = '#6c4923';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.0, -4.5);
    ctx.lineTo(2.0, -4.5);
    ctx.moveTo(-2.0, 2.5);
    ctx.lineTo(2.0, 2.5);
    ctx.stroke();

    // 暖黄扇形草帚头（带挥动弯曲）
    const tipShift = bend * 6.0;
    ctx.fillStyle = '#efd281';
    ctx.strokeStyle = '#3b2b20';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-4.0, 9.2);
    ctx.quadraticCurveTo(-8.2 + tipShift * 0.4, 17.5, -10.8 + tipShift, 23.8);
    ctx.lineTo(-5.0 + tipShift * 0.9, 21.6);
    ctx.lineTo(-0.8 + tipShift, 24.8);
    ctx.lineTo(3.6 + tipShift * 0.95, 21.8);
    ctx.lineTo(9.8 + tipShift, 24.0);
    ctx.quadraticCurveTo(8.0 + tipShift * 0.4, 17.2, 4.0, 9.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 帚毛细线条
    ctx.strokeStyle = '#9c7130';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-2.0, 12.2);
    ctx.quadraticCurveTo(-3.8 + tipShift * 0.5, 17.5, -4.8 + tipShift * 0.9, 21.2);
    ctx.moveTo(0.2, 12.2);
    ctx.quadraticCurveTo(tipShift * 0.5, 18.2, tipShift, 23.2);
    ctx.moveTo(2.4, 12.2);
    ctx.quadraticCurveTo(4.0 + tipShift * 0.5, 17.5, 5.0 + tipShift * 0.9, 21.2);
    ctx.stroke();

    // 暖红扎带
    ctx.fillStyle = '#cf5a33';
    ctx.strokeStyle = '#3b2b20';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-4.9, 7.8, 9.8, 3.8, 1.8);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /** 清晰手绘扫风弧线（白色主弧 + 暖褐细边，浅背景/深背景都亮眼） */
  private drawMiniSweepArcs(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    phase: number,
    alpha: number,
    bulk: boolean,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';

    const arcCount = bulk ? 3 : 2;
    for (let i = 0; i < arcCount; i++) {
      const r = 16 + i * 7.5 + phase * 6;
      const start = -0.35 + i * 0.14 + phase * 0.25;
      const end = start + (bulk ? 1.35 : 1.15);

      ctx.strokeStyle = 'rgba(138, 102, 68, 0.34)';
      ctx.lineWidth = (bulk ? 4.4 : 3.6) - i * 0.6;
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, end);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 253, 246, 0.96)';
      ctx.lineWidth = (bulk ? 2.6 : 2.1) - i * 0.35;
      ctx.beginPath();
      ctx.arc(cx, cy, r, start, end);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 批量狂风彩蛋的迷你螺旋风圈 */
  private drawMiniWhirlwind(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    phase: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const a0 = phase * 3.1 + i * Math.PI;
      const rx = 25 + i * 5;
      const ry = 13 + i * 3;
      ctx.strokeStyle = i === 0 ? 'rgba(255, 252, 244, 0.92)' : 'rgba(234, 179, 86, 0.68)';
      ctx.lineWidth = i === 0 ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, -0.18, a0, a0 + Math.PI * 1.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 高频甩尾弧线 */
  private drawTailWagLines(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    phase: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#d98c35';
    ctx.lineWidth = 1.9;
    ctx.lineCap = 'round';
    const swing = Math.sin(phase * Math.PI * 2) * 0.25;
    ctx.beginPath();
    ctx.arc(x, y, 8, -0.9 + swing, 0.45 + swing);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 2, y, 12.5, -0.75 + swing, 0.35 + swing);
    ctx.stroke();
    ctx.restore();
  }

  /** 迷你旋转皱纸团（粗暖墨描边 + 折痕） */
  private drawMiniPaperBall(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    rot: number,
    seed: number,
    tint: string,
    alpha: number,
  ): void {
    const rand = seededRand(seed);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);

    ctx.fillStyle = tint;
    ctx.strokeStyle = '#3f2e22';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const pts = 7;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const r = radius * (0.74 + rand() * 0.42);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 纸团内部小折痕
    ctx.strokeStyle = '#927b67';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.38, -radius * 0.16);
    ctx.lineTo(radius * 0.12, radius * 0.24);
    ctx.lineTo(radius * 0.36, -radius * 0.18);
    ctx.stroke();

    ctx.restore();
  }

  /** 批量彩蛋专属迷你手绘小鱼骨头 */
  private drawMiniFishbone(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rot: number,
    scale: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    ctx.strokeStyle = '#3f2e22';
    ctx.fillStyle = '#fff9ee';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 主脊柱（先深边再白芯）
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.strokeStyle = '#fff9ee';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 三对鱼刺
    ctx.strokeStyle = '#3f2e22';
    ctx.lineWidth = 1.6;
    for (const bx of [-3.5, 0.5, 4.2]) {
      ctx.beginPath();
      ctx.moveTo(bx, -4.4);
      ctx.lineTo(bx + 1.2, 4.4);
      ctx.stroke();
    }

    // 鱼头三角
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-13.5, 0);
    ctx.lineTo(-7.5, -4.4);
    ctx.lineTo(-7.5, 4.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 鱼尾叉
    ctx.beginPath();
    ctx.moveTo(7.5, 0);
    ctx.lineTo(12.2, -4.2);
    ctx.lineTo(10.6, 0);
    ctx.lineTo(12.2, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /** 高对比度亮金色四角星 ✦（暖褐描边 + 金黄主体 + 奶白星心） */
  private drawBrightGoldStar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);

    // 柔和外光晕
    ctx.fillStyle = 'rgba(255, 214, 78, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // 四角星体
    ctx.fillStyle = '#ffd242';
    ctx.strokeStyle = '#7b4d12';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.36;
      const a = (i * Math.PI) / 4 - Math.PI / 2;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 中心高光点
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.2, r * 0.22), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
