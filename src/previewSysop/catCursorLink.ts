/**
 * 全页面级实时猫咪光标 + 2.5× 特写窗同步渲染控制器（支持全部 7 项系统操作联动）
 * 100% 复用仓内 v0.6.6 真实猫咪光标图集 src/plugins/catCursor/cats.png（1024×2304，8×18 网格）。
 * 特色：
 * - 全页面平滑跟随（包括顶栏按钮、废纸篓与下方全部 7 项操作按钮），左上角小红箭头热点精准对齐不遮挡；
 * - 全 7 项专属光标小猫动作与原生 macOS Purrsor SysopReaction 对齐：
 *   1) trash_empty（常规 1.40s / 批量 1.70s）：迷你竹节扫帚 + 皱纸团 + 鱼骨/风圈 + 翻滚/蹦跳闪星；
 *   2) file_copy / file_cut（1.05s）：叼纸角/抱一摞 + 剪切剪刀与鬼祟线 + 持续 4.5s 挂纸角；
 *   3) file_paste（0.85s）：收起挂纸角 + 啪嗒拍落抚平 + 闪星；
 *   4) file_trash（1.05s）：刨猫砂甩沙粒与纸团；
 *   5) file_delete_perm（1.00s）：蓄力一爪拍飞 + 冲击线 + 远方星闪；
 *   6) screenshot（0.95s）：端正摆 Pose + 复古取景框四角 + 暖白快门轻闪；
 *   7) save_burst（0.90s）& undo_burst（1.00s）：肉垫连盖 3 枚印章 / 抱头漫画旋涡 + 汗珠；
 * - 全页面光标本体与舞台左上角「2.5× 实时特写窗」共享同一套状态机与粒子系统，并完整同步 0.5x 慢放。
 */

import cursorAtlasUrl from '../plugins/catCursor/cats.png';
import type { SystemReactionOp } from '../systemReactionCore';
import { CAT_PROFILES, type PreviewCatId, type TrashSweepMode } from './types';

interface MiniDebris {
  kind: 'paper' | 'fishbone' | 'sand';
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

interface CursorPose {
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
  activeOp: SystemReactionOp | null;
  opProgress: number;
  opCount: number;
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

function getCursorOpDuration(op: SystemReactionOp, count: number): number {
  switch (op) {
    case 'trash_empty':
      return count >= 10 ? 1.7 : 1.4;
    case 'file_copy':
    case 'file_cut':
      return 1.05;
    case 'file_paste':
      return 0.85;
    case 'file_trash':
      return 1.05;
    case 'file_delete_perm':
      return 1.0;
    case 'screenshot':
      return 0.95;
    case 'save_burst':
      return 0.92;
    case 'undo_burst':
      return 1.0;
  }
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

  // 全 7 项通用系统操作联动状态（局部设计坐标系：热点在 (0, 0)，基准光标图尺寸 = 64）
  private reactionActive = false;
  private reactionOp: SystemReactionOp = 'trash_empty';
  private reactionCount = 1;
  private reactionElapsed = 0;
  private reactionDuration = 1.4;
  private sweepTriggers: SweepTrigger[] = [];
  private finishBurstFired = false;

  // 复制/剪切后短时挂在光标猫身旁的迷你牛皮纸折角（最多 4.5s，触发粘贴时立即拍落清空）
  private carryTimeLeft = 0;
  private carryIsCut = false;
  private carryStack = false;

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
      this.carryTimeLeft = 0;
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

  public getReactionOp(): SystemReactionOp | null {
    return this.reactionActive ? this.reactionOp : null;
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
    this.triggerSystemReaction('trash_empty', mode === 'bulk' ? 12 : 4);
  }

  public triggerSystemReaction(op: SystemReactionOp, count = 1): void {
    if (!this.enabled) return;
    const safeCount = Math.max(1, Math.min(999, Math.round(count)));
    this.reactionActive = true;
    this.reactionOp = op;
    this.reactionCount = safeCount;
    this.reactionElapsed = 0;
    this.reactionDuration = getCursorOpDuration(op, safeCount);
    this.finishBurstFired = false;
    this.sweepTriggers = [];
    this.debris.length = 0;
    this.sparkles.length = 0;
    this.dusts.length = 0;

    if (op === 'file_copy') {
      this.carryTimeLeft = 4.5;
      this.carryIsCut = false;
      this.carryStack = safeCount >= 3;
      this.emitCloseupStatus(safeCount >= 3 ? `抱起一摞 ×${safeCount}` : '叼起文件', true);
      this.spawnSingleSparkle(54, 14, 7.2, 0.56);
    } else if (op === 'file_cut') {
      this.carryTimeLeft = 4.5;
      this.carryIsCut = true;
      this.carryStack = safeCount >= 3;
      this.emitCloseupStatus('偷偷顺走', true);
    } else if (op === 'file_paste') {
      this.carryTimeLeft = 0;
      this.carryIsCut = false;
      this.carryStack = false;
      this.sweepTriggers = [{ t: 0.34, fired: false, idx: 0 }];
      this.emitCloseupStatus('啪嗒贴好', true);
    } else if (op === 'file_trash') {
      this.sweepTriggers = [
        { t: 0.2, fired: false, idx: 0 },
        { t: 0.48, fired: false, idx: 1 },
      ];
      this.emitCloseupStatus('沙沙刨猫砂', true);
    } else if (op === 'file_delete_perm') {
      this.sweepTriggers = [{ t: 0.24, fired: false, idx: 0 }];
      this.emitCloseupStatus('一爪拍飞', true);
    } else if (op === 'screenshot') {
      this.sweepTriggers = [{ t: 0.16, fired: false, idx: 0 }];
      this.emitCloseupStatus('咔嚓摆 Pose', true);
    } else if (op === 'save_burst') {
      this.emitCloseupStatus('肉垫连盖 ×3', true);
    } else if (op === 'undo_burst') {
      this.emitCloseupStatus('抱头旋涡', true);
    } else {
      const bulk = safeCount >= 10;
      if (bulk) {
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
  }

  public stepAndRender(rawDt: number, nowMs: number): void {
    this.globalCtx.clearRect(0, 0, this.globalWidth, this.globalHeight);
    this.closeupCtx.clearRect(0, 0, this.closeupWidth, this.closeupHeight);
    if (!this.enabled || !this.spriteReady) return;

    const motionDt = Math.min(0.05, Math.max(0.001, rawDt));
    const animDt = motionDt * this.playbackRate;

    if (this.carryTimeLeft > 0) {
      this.carryTimeLeft = Math.max(0, this.carryTimeLeft - animDt);
    }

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

    // 2) 推进系统操作动作状态机（同步 0.5x 慢放）
    if (this.reactionActive) {
      this.reactionElapsed += animDt;

      if (this.reactionOp === 'trash_empty') {
        const bulk = this.reactionCount >= 10;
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
      } else {
        for (const trig of this.sweepTriggers) {
          if (!trig.fired && this.reactionElapsed >= trig.t) {
            trig.fired = true;
            this.fireNonTrashCue(this.reactionOp, trig.idx);
          }
        }
      }

      if (this.reactionElapsed >= this.reactionDuration) {
        this.reactionActive = false;
        this.emitCloseupStatus(this.carryTimeLeft > 0.1 ? '叼纸待粘贴' : '待机呼吸', false);
      }
    } else if (nowMs < this.pressUntil) {
      this.emitCloseupStatus('点击轻扑', false);
    } else if (this.carryTimeLeft > 0.1) {
      this.emitCloseupStatus('叼纸待粘贴', false);
    } else if (this.speed > 40) {
      this.emitCloseupStatus('跟随奔跑', false);
    } else {
      this.emitCloseupStatus('待机呼吸', false);
    }

    // 3) 推进共享局部粒子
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

    // 6) 渲染舞台左上角「2.5× 实时特写窗」
    this.renderCloseupCardCanvas(pose);
  }

  private fireNonTrashCue(op: SystemReactionOp, idx: number): void {
    if (op === 'file_paste') {
      this.spawnSingleSparkle(56, 36, 7.6, 0.46);
      this.spawnSingleSparkle(24, 24, 5.8, 0.42);
      this.dusts.push(
        { x: 42, y: 50, vx: -16, vy: -8, r: 3.2, age: 0, life: 0.28 },
        { x: 52, y: 50, vx: 22, vy: -10, r: 3.4, age: 0, life: 0.28 },
      );
    } else if (op === 'file_trash') {
      for (let i = 0; i < 3; i++) {
        this.debris.push({
          kind: i === 0 && idx === 1 ? 'paper' : 'sand',
          x: 42 + i * 3,
          y: 47,
          vx: 38 + i * 16 + idx * 8,
          vy: -28 - i * 10,
          rot: Math.random() * Math.PI * 2,
          vrot: (i % 2 === 0 ? 1 : -1) * 9,
          size: i === 0 && idx === 1 ? 5.2 : 3.2 + (i % 2) * 0.9,
          age: 0,
          life: 0.48,
          seed: 101 + idx * 33 + i * 17,
          tint: i === 0 && idx === 1 ? '#fff8eb' : '#d6b992',
        });
      }
      this.dusts.push({ x: 43, y: 50, vx: 20, vy: -9, r: 3.8, age: 0, life: 0.34 });
    } else if (op === 'file_delete_perm') {
      this.debris.push({
        kind: 'paper',
        x: 42,
        y: 36,
        vx: 112,
        vy: -58,
        rot: 0.2,
        vrot: 17,
        size: 6.2,
        age: 0,
        life: 0.44,
        seed: 551,
        tint: '#fffaf0',
      });
      this.spawnSingleSparkle(74, 15, 9.2, 0.58);
      this.spawnSingleSparkle(62, 26, 5.8, 0.44);
    } else if (op === 'screenshot') {
      this.spawnSingleSparkle(58, 12, 7.6, 0.56);
    }
  }

  private spawnSingleSparkle(x: number, y: number, size: number, life: number): void {
    this.sparkles.push({
      x,
      y,
      vx: 8,
      vy: -14,
      size,
      age: 0,
      life,
      rot: 0.15,
      vrot: 2.2,
    });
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
      p.vy += (p.kind === 'sand' ? 195 : 155) * dt;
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

  private computePose(nowMs: number): CursorPose {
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
        activeOp: null,
        opProgress: 0,
        opCount: 1,
      };
    }

    const t = this.reactionElapsed;
    const u = clamp01(t / Math.max(0.01, this.reactionDuration));

    // ===== 非清空垃圾桶的 6 项系统操作专属动作 =====
    if (this.reactionOp !== 'trash_empty') {
      switch (this.reactionOp) {
        case 'file_copy': {
          const hop = Math.sin(clamp01(u / 0.55) * Math.PI);
          offsetY = -hop * 7.5;
          scaleX = 1 - hop * 0.07 + (u > 0.55 ? Math.sin(((u - 0.55) / 0.45) * Math.PI) * 0.06 : 0);
          scaleY = 1 + hop * 0.09 - (u > 0.55 ? Math.sin(((u - 0.55) / 0.45) * Math.PI) * 0.05 : 0);
          rot = Math.sin(u * Math.PI * 2) * 0.1;
          frameInGroup = u < 0.35 ? 10 : 20 + (Math.floor(u * 8) % 4);
          break;
        }
        case 'file_cut': {
          const crouch = Math.sin(u * Math.PI);
          offsetX = Math.sin(u * Math.PI * 2) * 3.5;
          offsetY = crouch * 3.0;
          scaleX = 1 + crouch * 0.12;
          scaleY = 1 - crouch * 0.11;
          rot = -0.14 + Math.sin(u * Math.PI * 3) * 0.08;
          frameInGroup = u < 0.4 ? 31 : 10;
          break;
        }
        case 'file_paste': {
          if (u < 0.4) {
            const p = u / 0.4;
            offsetY = lerp(-8, 3.8, easeInOutCubic(p));
            scaleX = lerp(0.92, 1.18, p);
            scaleY = lerp(1.1, 0.84, p);
            rot = lerp(-0.1, 0.08, p);
            frameInGroup = 10;
          } else {
            const p = (u - 0.4) / 0.6;
            const bounce = Math.sin(p * Math.PI);
            offsetY = lerp(3.8, 0, p) - bounce * 4.5;
            scaleX = lerp(1.18, 1, p);
            scaleY = lerp(0.84, 1, p);
            rot = Math.sin(p * Math.PI * 2) * 0.08;
            frameInGroup = 20 + (Math.floor(p * 6) % 4);
          }
          break;
        }
        case 'file_trash': {
          const dig = Math.sin(u * Math.PI * 4);
          offsetX = dig * 3.6;
          offsetY = Math.abs(dig) * -2.6;
          rot = -0.1 + dig * 0.16;
          scaleX = 1 + Math.abs(dig) * 0.08;
          scaleY = 1 - Math.abs(dig) * 0.07;
          frameInGroup = u < 0.72 ? (dig > 0 ? 10 : 7) : 31;
          break;
        }
        case 'file_delete_perm': {
          if (u < 0.22) {
            const p = u / 0.22;
            offsetX = lerp(0, -6.5, p);
            offsetY = lerp(0, 2.4, p);
            scaleX = lerp(1, 1.12, p);
            scaleY = lerp(1, 0.88, p);
            rot = lerp(0, -0.22, p);
            frameInGroup = 31;
          } else if (u < 0.56) {
            const p = (u - 0.22) / 0.34;
            const snap = easeOutBack(clamp01(p * 1.4));
            offsetX = lerp(-6.5, 8.5, snap);
            offsetY = -Math.sin(p * Math.PI) * 5.2;
            scaleX = 1.14 - p * 0.1;
            scaleY = 0.88 + p * 0.08;
            rot = lerp(-0.22, 0.3, snap);
            frameInGroup = 10;
          } else {
            const p = (u - 0.56) / 0.44;
            offsetX = lerp(8.5, 0, easeInOutCubic(p));
            offsetY = -Math.sin(p * Math.PI) * 3.2;
            rot = lerp(0.3, 0, p);
            frameInGroup = 20 + (Math.floor(p * 6) % 4);
          }
          break;
        }
        case 'screenshot': {
          const pop = Math.sin(clamp01(u / 0.35) * Math.PI);
          offsetY = -pop * 5.5;
          scaleX = 1 - pop * 0.05;
          scaleY = 1 + pop * 0.08;
          rot = u > 0.22 ? 0.12 * Math.sin(clamp01((u - 0.22) / 0.78) * Math.PI) : 0;
          frameInGroup = u < 0.22 ? 0 : 21;
          break;
        }
        case 'save_burst': {
          const hit = (u * 3) % 1;
          const stamp = Math.sin(hit * Math.PI);
          offsetY = stamp < 0.4 ? -stamp * 9.5 : (stamp - 0.4) * 5.5;
          scaleX = 1 + (hit > 0.45 && hit < 0.75 ? 0.15 : -0.05);
          scaleY = 1 + (hit > 0.45 && hit < 0.75 ? -0.14 : 0.07);
          rot = Math.sin(u * Math.PI * 6) * 0.12;
          frameInGroup = hit > 0.45 ? 10 : 20;
          break;
        }
        case 'undo_burst': {
          const shake = Math.sin(u * Math.PI * 10) * (1 - u * 0.35);
          offsetX = shake * 4.4;
          offsetY = Math.cos(u * Math.PI * 6) * 2.2;
          rot = shake * 0.22;
          scaleX = 1 + Math.abs(shake) * 0.08;
          scaleY = 1 - Math.abs(shake) * 0.07;
          frameInGroup = 14 + (Math.floor(u * 12) % 6);
          break;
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
        activeOp: this.reactionOp,
        opProgress: u,
        opCount: this.reactionCount,
      };
    }

    // ===== 清空垃圾桶三段动作（完整保留已验收表现） =====
    const bulk = this.reactionCount >= 10;
    broomBig = bulk;

    const sweepStart = bulk ? 0.2 : 0.22;
    const sweepEnd = bulk ? 1.08 : 0.92;
    const sweepCount = bulk ? 4 : 3;

    if (t < sweepStart) {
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
      const sp = clamp01((t - sweepStart) / (sweepEnd - sweepStart));
      const cycleFloat = sp * sweepCount;
      const cycleIdx = Math.min(sweepCount - 1, Math.floor(cycleFloat));
      const lp = cycleFloat - cycleIdx;

      broomScale = 1.0;
      if (lp < 0.54) {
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

      const activeFrames = bulk ? [6, 10, 7, 45, 8, 10] : [10, 6, 7, 10, 44, 45];
      frameInGroup = activeFrames[Math.floor(cycleFloat * 3.2) % activeFrames.length];
    } else {
      const fp = clamp01((t - sweepEnd) / (this.reactionDuration - sweepEnd));
      broomScale = Math.max(0, 1 - fp / 0.18);
      broomAngle = lerp(0.45, -0.9, clamp01(fp / 0.18));

      if (bulk) {
        if (fp < 0.6) {
          const rp = fp / 0.6;
          const spinEase = easeInOutCubic(rp);
          rot = spinEase * Math.PI * 2;
          offsetY = -Math.sin(rp * Math.PI) * 14.5;
          scaleX = 1 + Math.sin(rp * Math.PI) * 0.08;
          scaleY = 1 - Math.sin(rp * Math.PI) * 0.06;
          spinTrailAlpha = Math.sin(rp * Math.PI) * 0.9;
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
          frameInGroup = 20 + (Math.floor(lp * 8) % 4);
        }
      } else {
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
      activeOp: 'trash_empty',
      opProgress: u,
      opCount: this.reactionCount,
    };
  }

  private renderCloseupCardCanvas(pose: CursorPose): void {
    const ctx = this.closeupCtx;
    const w = this.closeupWidth;

    ctx.save();
    const compact = w < 185;
    const sceneScale = compact ? 1.62 : 2.02;
    const originX = compact ? 14 : 20;
    const originY = compact ? 16 : 16;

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

  private renderCursorScene(
    ctx: CanvasRenderingContext2D,
    pose: CursorPose,
    scale: number,
    isCloseup: boolean,
  ): void {
    const spriteSize = 64;
    const hotOffset = (8 / 128) * spriteSize;
    const bodyCenterX = spriteSize * 0.54 - hotOffset;
    const bodyCenterY = spriteSize * 0.56 - hotOffset;

    ctx.save();
    ctx.scale(scale, scale);

    if (pose.whirlwindAlpha > 0.02) {
      this.drawMiniWhirlwind(ctx, bodyCenterX + 5, bodyCenterY + 6, pose.whirlwindPhase, pose.whirlwindAlpha);
    }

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

    if (pose.tailWagAlpha > 0.02) {
      this.drawTailWagLines(
        ctx,
        bodyCenterX + 18,
        bodyCenterY + 12 + pose.offsetY,
        pose.tailWagPhase,
        pose.tailWagAlpha,
      );
    }

    // 绘制 cats.png 真实三猫光标帧
    const rowGroup = CAT_PROFILES[this.catId].cursorRowGroup;
    const index = rowGroup * 48 + pose.frameInGroup;
    const sx = (index % 8) * 128;
    const sy = Math.floor(index / 8) * 128;

    ctx.save();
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

    // 持续挂件：复制/剪切后的迷你牛皮纸角（非粘贴期间显示）
    if (this.carryTimeLeft > 0.02 && pose.activeOp !== 'file_paste') {
      const fade = clamp01(this.carryTimeLeft / 0.35);
      const bob = Math.sin(performance.now() * 0.008) * 1.4;
      this.drawMiniPaperDoc(
        ctx,
        bodyCenterX + 24 + pose.offsetX * 0.5,
        bodyCenterY + 2 + pose.offsetY * 0.5 + bob,
        this.carryIsCut ? -0.14 : 0.12,
        1.0,
        fade,
        this.carryIsCut,
        this.carryStack,
      );
    }

    // 清空垃圾桶迷你竹节小扫帚 + 扫风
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

    // 其他 6 项专属道具叠加（全部避开左上角 (0, 0) 指针热点！）
    if (pose.activeOp && pose.activeOp !== 'trash_empty') {
      this.drawNonTrashPropOverlay(ctx, pose, bodyCenterX, bodyCenterY);
    }

    // 灰白漫画小烟尘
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

    // 飞出的迷你旋转皱纸团 / 鱼骨 / 猫砂粒
    for (const p of this.debris) {
      const u = p.age / p.life;
      const alpha = u < 0.72 ? 1 : Math.max(0, (1 - u) / 0.28);
      if (p.kind === 'fishbone') {
        this.drawMiniFishbone(ctx, p.x, p.y, p.rot, p.size, alpha);
      } else if (p.kind === 'sand') {
        this.drawMiniSandGrain(ctx, p.x, p.y, p.size, p.rot, p.tint, alpha);
      } else {
        this.drawMiniPaperBall(ctx, p.x, p.y, p.size, p.rot, p.seed, p.tint, alpha);
      }
    }

    // 高对比度亮金色四角星 ✦
    for (const sp of this.sparkles) {
      const u = sp.age / sp.life;
      const alpha = u < 0.2 ? u / 0.2 : Math.max(0, 1 - (u - 0.2) / 0.8);
      const pulse = 0.78 + Math.sin(u * Math.PI) * 0.45;
      this.drawBrightGoldStar(ctx, sp.x, sp.y, sp.size * pulse, sp.rot, alpha);
    }

    ctx.restore();
  }

  private drawNonTrashPropOverlay(
    ctx: CanvasRenderingContext2D,
    pose: CursorPose,
    cx: number,
    cy: number,
  ): void {
    const u = pose.opProgress;
    const fade = clamp01(u * 5.5) * clamp01((1 - u) * 2.4);

    if (pose.activeOp === 'file_cut') {
      // 鬼祟偷瞄短线 + 迷你小剪刀咔嚓闪一下
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#3b2b20';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + 12, cy - 19);
      ctx.lineTo(cx + 16, cy - 24);
      ctx.moveTo(cx + 19, cy - 16);
      ctx.lineTo(cx + 25, cy - 19);
      ctx.stroke();

      // 迷你剪刀（右下方开合一次）
      const snip = Math.abs(Math.sin(u * Math.PI * 3)) * 0.34;
      ctx.translate(cx + 31, cy + 16);
      ctx.rotate(-0.3);
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.rotate(sign * (0.14 + snip));
        ctx.strokeStyle = '#3b2b20';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-4, 0);
        ctx.lineTo(9, 0);
        ctx.stroke();
        ctx.fillStyle = '#e7875c';
        ctx.beginPath();
        ctx.arc(-6, sign * 2.5, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (pose.activeOp === 'file_paste') {
      const drop = clamp01(u / 0.38);
      const alpha = clamp01((1 - u) / 0.38);
      const px = cx + 24;
      const py = lerp(cy - 6, cy + 18, easeInOutCubic(drop));
      this.drawMiniPaperDoc(ctx, px, py, lerp(-0.18, 0.04, drop), 1.08, alpha, false, false);
    } else if (pose.activeOp === 'file_delete_perm') {
      // 一巴掌横拍漫画冲击弧线
      if (u > 0.2 && u < 0.65) {
        const p = (u - 0.2) / 0.45;
        ctx.save();
        ctx.globalAlpha = Math.sin(p * Math.PI) * 0.95;
        ctx.strokeStyle = '#d35a30';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx + 22, cy + 4, 15 + p * 8, -0.75, 0.55);
        ctx.stroke();
        ctx.strokeStyle = '#fffdf6';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx + 22, cy + 4, 15 + p * 8, -0.65, 0.45);
        ctx.stroke();
        ctx.restore();
      }
    } else if (pose.activeOp === 'screenshot') {
      // 柔和暖白快门轻闪 + 四个粗暖墨取景框直角（避开 (0, 0) 左上热点）
      const fx = cx + 7;
      const fy = cy + 2;
      const hw = 25;
      const hh = 21;
      const arm = 8.5;

      if (u < 0.24) {
        ctx.save();
        ctx.globalAlpha = (1 - u / 0.24) * 0.42;
        ctx.fillStyle = '#fffdf7';
        ctx.beginPath();
        ctx.roundRect(fx - hw, fy - hh, hw * 2, hh * 2, 5);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = fade;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const corners: Array<[number, number, number, number]> = [
        [-1, -1, 1, 1],
        [1, -1, -1, 1],
        [-1, 1, 1, -1],
        [1, 1, -1, -1],
      ];
      for (const [sx, sy, dx, dy] of corners) {
        const x = fx + sx * hw;
        const y = fy + sy * hh;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(x + dx * arm, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + dy * arm);
        ctx.stroke();

        ctx.strokeStyle = '#3b2b20';
        ctx.lineWidth = 2.1;
        ctx.stroke();
      }
      ctx.restore();
    } else if (pose.activeOp === 'save_burst') {
      // 连续盖出 1→2→3 枚朱红肉垫小印章
      const stamps = Math.min(3, Math.floor(u * 3.4) + 1);
      const positions: Array<[number, number, number]> = [
        [cx + 26, cy - 8, -0.15],
        [cx + 38, cy + 7, 0.14],
        [cx + 27, cy + 21, -0.06],
      ];
      for (let i = 0; i < stamps; i++) {
        const appear = clamp01((u - i * 0.26) / 0.14);
        const [sx, sy, rot] = positions[i];
        this.drawMiniPawStamp(ctx, sx, sy, rot, easeOutBack(appear) * 0.95, fade);
      }
    } else if (pose.activeOp === 'undo_burst') {
      // 头顶高速旋转粗暖墨漫画螺旋晕圈 + 右侧小汗珠
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(cx + 12, cy - 17);
      ctx.rotate(-u * Math.PI * 5.2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const steps = 26;
      for (let i = 0; i <= steps; i++) {
        const p = i / steps;
        const a = p * 4.4 * Math.PI;
        const r = 1.4 + p * 9.8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4.0;
      ctx.stroke();
      ctx.strokeStyle = '#3b2b20';
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.restore();

      // 漫画小汗珠
      ctx.save();
      ctx.globalAlpha = fade;
      const dy = u * 7;
      ctx.fillStyle = '#9fd9f6';
      ctx.strokeStyle = '#3b2b20';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + 26, cy - 12 + dy);
      ctx.quadraticCurveTo(cx + 30.5, cy - 4 + dy, cx + 26, cy - 2 + dy);
      ctx.quadraticCurveTo(cx + 21.5, cy - 4 + dy, cx + 26, cy - 12 + dy);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawMiniPaperDoc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rot: number,
    scale: number,
    alpha: number,
    dashed: boolean,
    stacked: boolean,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    const drawSheet = (ox: number, oy: number, fill: string) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.beginPath();
      ctx.moveTo(-7, -9);
      ctx.lineTo(2.5, -9);
      ctx.lineTo(7.5, -4);
      ctx.lineTo(7.5, 9);
      ctx.lineTo(-7, 9);
      ctx.closePath();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.8;
      ctx.lineJoin = 'round';
      ctx.stroke();

      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = '#3b2b20';
      ctx.lineWidth = 1.7;
      if (dashed) ctx.setLineDash([2.8, 2.2]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 折角 + 两条小文字线
      ctx.beginPath();
      ctx.moveTo(2.5, -9);
      ctx.lineTo(2.5, -4);
      ctx.lineTo(7.5, -4);
      ctx.stroke();

      ctx.strokeStyle = '#927962';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-4, 0.5);
      ctx.lineTo(4, 0.5);
      ctx.moveTo(-4, 4.2);
      ctx.lineTo(2.5, 4.2);
      ctx.stroke();
      ctx.restore();
    };

    if (stacked) {
      drawSheet(-3.8, 3.2, '#ebd8bc');
      drawSheet(-1.8, 1.6, '#f4e6ce');
    }
    drawSheet(0, 0, '#fff7e8');
    ctx.restore();
  }

  private drawMiniPawStamp(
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

    const pad = (px: number, py: number, rx: number, ry: number) => {
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#fffdf8';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = '#cf5730';
      ctx.fill();
    };

    pad(0, 2.2, 5.2, 4.0);
    pad(-5.0, -3.5, 2.1, 2.4);
    pad(0, -5.2, 2.2, 2.5);
    pad(5.0, -3.5, 2.1, 2.4);
    ctx.restore();
  }

  private drawMiniSandGrain(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    rot: number,
    tint: string,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = tint;
    ctx.strokeStyle = '#4f3a29';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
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

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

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

    ctx.strokeStyle = '#6c4923';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-2.0, -4.5);
    ctx.lineTo(2.0, -4.5);
    ctx.moveTo(-2.0, 2.5);
    ctx.lineTo(2.0, 2.5);
    ctx.stroke();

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

    ctx.fillStyle = '#cf5a33';
    ctx.strokeStyle = '#3b2b20';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-4.9, 7.8, 9.8, 3.8, 1.8);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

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

    ctx.strokeStyle = '#927b67';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.38, -radius * 0.16);
    ctx.lineTo(radius * 0.12, radius * 0.24);
    ctx.lineTo(radius * 0.36, -radius * 0.18);
    ctx.stroke();

    ctx.restore();
  }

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

    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.strokeStyle = '#fff9ee';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = '#3f2e22';
    ctx.lineWidth = 1.6;
    for (const bx of [-3.5, 0.5, 4.2]) {
      ctx.beginPath();
      ctx.moveTo(bx, -4.4);
      ctx.lineTo(bx + 1.2, 4.4);
      ctx.stroke();
    }

    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-13.5, 0);
    ctx.lineTo(-7.5, -4.4);
    ctx.lineTo(-7.5, 4.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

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

    ctx.fillStyle = 'rgba(255, 214, 78, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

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

    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.2, r * 0.22), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
