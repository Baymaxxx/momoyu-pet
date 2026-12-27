/**
 * 清空垃圾桶 —— 抄小扫帚大扫除动作控制器
 * 设计为独立于 UI 层的干净动作模块，未来可直接迁入 src/systemReactionController.ts。
 * 100% 复用 KuroCatEngine 原生 2D 弹簧活猫、三猫花色与穿戴配饰。
 */

import type { Fishing2DHook, Fishing2DPose, Fishing2DRenderContext, KuroCatEngine } from '../catEngine';
import { drawAccessories2D } from '../wardrobeAccessories';
import type { AccessoryLoadout } from '../wardrobeTypes';
import type { TrashSweepFoleyAudio } from './foleyAudio';
import { CAT_PROFILES, type PreviewCatId, type TrashSweepMode } from './types';

interface PaperBall {
  id: number;
  kind: 'paper' | 'fishbone';
  sweepIndex: number;
  /** 在舞台坐标中的当前位置 */
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  scale: number;
  launched: boolean;
  /** 纸团预生成的多边形顶点数与随机折痕种子 */
  seed: number;
  tint: string;
  alpha: number;
}

interface DustPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
  kind: 'dust' | 'clap' | 'breath' | 'star';
  rot: number;
}

interface SweepCue {
  t: number;
  fired: boolean;
  sweepIdx: number;
}

export interface TrashSweepCallbacks {
  getLoadout: () => AccessoryLoadout;
  getStageSize: () => { width: number; height: number };
  getCatStageRect: () => { left: number; top: number; width: number; height: number };
  getTrashStageCenter: () => { x: number; y: number };
  onBubble: (text: string | null) => void;
  onStatusChange: (label: string, active: boolean) => void;
  onStageMotion: (motion: {
    catLeanDeg: number;
    catScaleX: number;
    catScaleY: number;
    catShiftX: number;
    stageShakeX: number;
    stageShakeY: number;
  }) => void;
  onTrashEmptied: () => void;
  onComplete: () => void;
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

export class TrashSweepActionController {
  private readonly engine: KuroCatEngine;
  private readonly audio: TrashSweepFoleyAudio;
  private readonly cb: TrashSweepCallbacks;

  private active = false;
  private mode: TrashSweepMode = 'normal';
  private catId: PreviewCatId = 'black';
  private playbackRate = 1.0;

  private elapsed = 0;
  private duration = 1.8;
  private hitstopLeft = 0;

  private rustleFired = false;
  private clapFired = false;
  private sighFired = false;
  private bubbleFired = false;
  private emptiedFired = false;
  private sweepCues: SweepCue[] = [];

  private items: PaperBall[] = [];
  private puffs: DustPuff[] = [];

  // 记录实时动作视觉状态，供猫画布与舞台前景画布共用
  private broomVisible = 0;
  private broomAngle = -0.35;
  private broomBend = 0;
  private broomTipStage = { x: 0, y: 0 };
  private sweepArcAlpha = 0;
  private sweepArcProgress = 0;
  private windBend = 0; // 批量模式下被强扫风吹偏的程度 [0..1]
  private breathCloudProgress = 0;
  private starShineProgress = 0;
  private alertLinesAlpha = 0;
  private clapDustFired = [false, false];

  // 舞台丢入纸团的独立过渡小纸片（点「往纸篓塞文件」时飘入）
  private dropParticles: Array<{
    x: number;
    y: number;
    tx: number;
    ty: number;
    t: number;
    dur: number;
    rot: number;
  }> = [];

  constructor(engine: KuroCatEngine, audio: TrashSweepFoleyAudio, cb: TrashSweepCallbacks) {
    this.engine = engine;
    this.audio = audio;
    this.cb = cb;
  }

  public isActive(): boolean {
    return this.active;
  }

  public setCat(catId: PreviewCatId): void {
    this.catId = catId;
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.25, Math.min(2.0, rate));
  }

  public getPlaybackRate(): number {
    return this.playbackRate;
  }

  public getWindBend(): number {
    return this.active ? this.windBend : 0;
  }

  /** 往废纸篓塞文件时播放一颗轻巧落入纸团 */
  public spawnRefillPaper(targetX: number, targetY: number): void {
    this.dropParticles.push({
      x: targetX + (Math.random() - 0.5) * 34,
      y: targetY - 76 - Math.random() * 18,
      tx: targetX + (Math.random() - 0.5) * 14,
      ty: targetY - 12,
      t: 0,
      dur: 0.34,
      rot: (Math.random() - 0.5) * 2.2,
    });
  }

  public trigger(mode: TrashSweepMode, catId: PreviewCatId, fileCount: number): void {
    this.cancel(false);
    this.active = true;
    this.mode = mode;
    this.catId = catId;
    this.elapsed = 0;
    this.duration = mode === 'bulk' ? 2.1 : 1.8;
    this.hitstopLeft = 0;

    this.rustleFired = false;
    this.clapFired = false;
    this.sighFired = false;
    this.bubbleFired = false;
    this.emptiedFired = false;
    this.clapDustFired = [false, false];
    this.broomVisible = 0;
    this.broomBend = 0;
    this.sweepArcAlpha = 0;
    this.windBend = 0;
    this.breathCloudProgress = 0;
    this.starShineProgress = 0;
    this.alertLinesAlpha = 0;
    this.puffs.length = 0;

    if (mode === 'bulk') {
      this.sweepCues = [
        { t: 0.31, fired: false, sweepIdx: 0 },
        { t: 0.58, fired: false, sweepIdx: 1 },
        { t: 0.85, fired: false, sweepIdx: 2 },
        { t: 1.12, fired: false, sweepIdx: 3 },
      ];
    } else {
      this.sweepCues = [
        { t: 0.34, fired: false, sweepIdx: 0 },
        { t: 0.64, fired: false, sweepIdx: 1 },
        { t: 0.94, fired: false, sweepIdx: 2 },
      ];
    }

    this.prepareStageItems(mode, fileCount);
    this.cb.onBubble(null);
    this.cb.onStatusChange(
      mode === 'bulk' ? '狂风大扫除中…（×12 彩蛋）' : '抄小扫帚大扫除中…',
      true,
    );

    const hook: Fishing2DHook = {
      catOffsetY: 0,
      step: (dt) => this.stepCatPose(dt),
      drawBackground: (rc) => this.drawCatBackground(rc),
      drawHeadOverlay: (rc) => this.drawCatHeadOverlay(rc),
      drawForeground: (rc) => this.drawCatForeground(rc),
    };
    this.engine.setFishing2DHook(hook);
  }

  public cancel(resetNotice = true): void {
    const wasActive = this.active;
    this.active = false;
    this.items.length = 0;
    this.puffs.length = 0;
    this.sweepArcAlpha = 0;
    this.windBend = 0;
    this.broomVisible = 0;
    this.breathCloudProgress = 0;
    this.starShineProgress = 0;
    this.alertLinesAlpha = 0;
    if (!wasActive) return;
    this.engine.setFishing2DHook(null);
    this.cb.onStageMotion({
      catLeanDeg: 0,
      catScaleX: 1,
      catScaleY: 1,
      catShiftX: 0,
      stageShakeX: 0,
      stageShakeY: 0,
    });
    if (resetNotice) {
      this.cb.onStatusChange('待命中', false);
    }
  }

  /** 在舞台坐标系预置待扫的皱纸团（批量模式另加 2 根手绘小鱼骨头） */
  private prepareStageItems(mode: TrashSweepMode, fileCount: number): void {
    this.items.length = 0;
    const catRect = this.cb.getCatStageRect();
    const trashPt = this.cb.getTrashStageCenter();
    const floorY = catRect.top + catRect.height * 0.78;
    const sweepZoneLeft = lerp(trashPt.x, catRect.left + catRect.width * 0.28, 0.56);
    const sweepZoneRight = catRect.left + catRect.width * 0.56;

    const tints = ['#fffaf0', '#f7efe0', '#efe4d0', '#fbf4e6', '#f4ead7'];
    const paperCount = mode === 'bulk' ? 9 : Math.max(3, Math.min(5, fileCount || 4));
    const totalSweeps = mode === 'bulk' ? 4 : 3;

    for (let i = 0; i < paperCount; i++) {
      const sweepIndex = Math.min(totalSweeps - 1, Math.floor((i * totalSweeps) / paperCount));
      const spread = (i + 0.5) / paperCount;
      const x = lerp(sweepZoneLeft, sweepZoneRight, 0.15 + ((i * 37) % 100) / 145);
      const y = floorY - 6 + (((i * 23) % 18) - 9);
      this.items.push({
        id: i + 1,
        kind: 'paper',
        sweepIndex,
        x,
        y,
        vx: 0,
        vy: 0,
        rot: (i * 1.1) % (Math.PI * 2),
        vrot: 0,
        scale: (mode === 'bulk' ? 0.88 : 0.96) + (i % 3) * 0.1,
        launched: false,
        seed: 101 + i * 73 + Math.round(spread * 19),
        tint: tints[i % tints.length],
        alpha: 0,
      });
    }

    if (mode === 'bulk') {
      // 第 2 趟和第 4 趟各扫出 1 根手绘漫画小鱼骨头！
      const boneSweeps = [1, 3];
      for (let b = 0; b < boneSweeps.length; b++) {
        this.items.push({
          id: 900 + b,
          kind: 'fishbone',
          sweepIndex: boneSweeps[b],
          x: lerp(sweepZoneLeft, sweepZoneRight, 0.35 + b * 0.25),
          y: floorY - 4 + (b === 0 ? -4 : 4),
          vx: 0,
          vy: 0,
          rot: b === 0 ? -0.32 : 0.26,
          vrot: 0,
          scale: 1.05,
          launched: false,
          seed: 707 + b * 41,
          tint: '#fff9ed',
          alpha: 0,
        });
      }
    }
  }

  /** 由 KuroCatEngine 的帧循环驱动，保持动作与弹簧活猫同帧同步 */
  private stepCatPose(rawDt: number): Fishing2DPose {
    const dt = Math.min(0.05, Math.max(0.001, rawDt)) * this.playbackRate;

    // 轻快顿帧感（35~45ms）：命中纸团的瞬间冻结动作进度半瞬，强化打击节奏
    if (this.hitstopLeft > 0) {
      this.hitstopLeft = Math.max(0, this.hitstopLeft - dt);
    } else {
      this.elapsed += dt;
    }

    const t = this.elapsed;
    const bulk = this.mode === 'bulk';
    const sweepStart = bulk ? 0.26 : 0.28;
    const sweepEnd = bulk ? 1.34 : 1.18;
    const sweepCount = bulk ? 4 : 3;
    const sweepSpan = (sweepEnd - sweepStart) / sweepCount;

    // 1) 纸团从废纸篓抖落到扫除区域（0.05..0.24s 快速显形）
    const appearP = clamp01((t - 0.04) / 0.18);
    for (const item of this.items) {
      if (!item.launched) {
        item.alpha = appearP;
      }
    }

    // 2) 毫秒级卡点触发纯 Foley 干声与事件
    if (!this.rustleFired && t >= 0.1) {
      this.rustleFired = true;
      this.audio.playPaperRustle(this.playbackRate);
    }

    for (const cue of this.sweepCues) {
      if (!cue.fired && t >= cue.t) {
        cue.fired = true;
        this.audio.playBroomSwish(cue.sweepIdx, bulk, this.playbackRate);
        this.launchSweepBatch(cue.sweepIdx, bulk);
        if (!this.emptiedFired && cue.sweepIdx === 0) {
          this.emptiedFired = true;
          this.cb.onTrashEmptied();
        }
      }
    }

    const clapTime = bulk ? 1.44 : 1.28;
    if (!this.clapFired && t >= clapTime) {
      this.clapFired = true;
      this.audio.playPawClap(this.playbackRate);
    }

    const sighTime = bulk ? 1.66 : 1.45;
    if (!this.sighFired && t >= sighTime) {
      this.sighFired = true;
      this.audio.playSatisfiedSighPurr(this.playbackRate);
    }

    if (!this.bubbleFired && t >= sighTime - 0.02) {
      this.bubbleFired = true;
      const profile = CAT_PROFILES[this.catId];
      this.cb.onBubble(bulk ? profile.bulkBubble : profile.normalBubble);
    }

    // 3) 计算分阶段动作参数与猫身体动力学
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

    this.alertLinesAlpha = 0;
    this.sweepArcAlpha = 0;
    this.sweepArcProgress = 0;
    this.broomBend = 0;
    this.windBend = 0;
    this.breathCloudProgress = 0;
    this.starShineProgress = 0;

    if (t < sweepStart) {
      // ===== 阶段 1：警觉起势（0.00–0.28s / 0.26s）=====
      const p = clamp01(t / sweepStart);
      const pop = easeOutBack(clamp01((t - 0.03) / (sweepStart - 0.03)));
      this.broomVisible = clamp01(pop);
      this.broomAngle = lerp(-0.92, -0.58, p);
      this.alertLinesAlpha = Math.sin(p * Math.PI);

      curious = 1;
      eyeLookX = -0.82;
      eyeLookY = 0.28;
      faceTurnX = -6.5 * easeOutCubic(p);
      headTilt = -0.09 * easeOutCubic(p);

      // 微蹲蓄力挤压拉伸
      const crouch = Math.sin(p * Math.PI);
      catScaleX = 1 + crouch * 0.045;
      catScaleY = 1 - crouch * 0.055;
      catLeanDeg = -3.2 * easeOutCubic(p);
      hopY = crouch * 4.5;
      tailBoost = 4.2;
    } else if (t < sweepEnd) {
      // ===== 阶段 2：呼啦啦大扫除（常规 3 趟 / 批量 4 趟）=====
      this.broomVisible = 1;
      const localT = t - sweepStart;
      const sweepIdx = Math.min(sweepCount - 1, Math.floor(localT / sweepSpan));
      const u = clamp01((localT - sweepIdx * sweepSpan) / sweepSpan);

      // 0..0.28 后拉蓄力，0.28..0.76 疾扫向右，0.76..1.00 弹性回拉
      let swing = 0; // -1(最左) .. +1(最右)
      if (u < 0.24) {
        const k = easeInOutCubic(u / 0.24);
        swing = lerp(-0.45, -1.0, k);
        this.broomBend = -0.35 * k;
      } else if (u < 0.72) {
        const k = easeOutCubic((u - 0.24) / 0.48);
        swing = lerp(-1.0, 1.08, k);
        const speedPeak = Math.sin(k * Math.PI);
        this.broomBend = speedPeak * (bulk ? 1.25 : 0.85);
        this.sweepArcAlpha = speedPeak;
        this.sweepArcProgress = k;
      } else {
        const k = easeInOutCubic((u - 0.72) / 0.28);
        swing = lerp(1.08, -0.45, k);
        this.broomBend = lerp(0.35, -0.2, k);
      }

      this.broomAngle = swing * (bulk ? 0.96 : 0.82) + 0.14;
      eyeLookX = clamp01((swing + 1) * 0.5) * 1.4 - 0.7;
      eyeLookY = 0.22;
      faceTurnX = swing * (bulk ? 10.5 : 8.5);
      headTilt = swing * (bulk ? 0.145 : 0.11);
      hopY = -Math.abs(swing) * (bulk ? 6.5 : 4.2);
      tailBoost = bulk ? 11.5 : 7.8;

      // 挤压拉伸 + 身体挥扫倾角
      const impulse = Math.sin(clamp01((u - 0.24) / 0.52) * Math.PI);
      catLeanDeg = swing * (bulk ? 7.8 : 5.6);
      catScaleX = 1 + impulse * (bulk ? 0.075 : 0.05);
      catScaleY = 1 - impulse * (bulk ? 0.055 : 0.038);
      catShiftX = swing * (bulk ? 9 : 6);

      // 批量模式强扫风把耳朵、尾巴、头顶帽子向右吹偏 + 2~3px 克制舞台微震
      if (bulk) {
        this.windBend = 0.48 + 0.52 * Math.max(0, impulse);
        const shakeAmp = 2.6 * (0.45 + 0.55 * impulse);
        stageShakeX = Math.sin(t * 68) * shakeAmp;
        stageShakeY = Math.cos(t * 53) * (shakeAmp * 0.65);
      } else {
        this.windBend = 0.15 * Math.max(0, impulse);
      }
    } else {
      // ===== 阶段 3：拍爪舒气收尾 =====
      const endElapsed = t - sweepEnd;
      const endSpan = Math.max(0.45, this.duration - sweepEnd);
      const shrinkP = clamp01(endElapsed / 0.11);
      this.broomVisible = Math.max(0, 1 - easeOutCubic(shrinkP));
      this.broomAngle = lerp(0.45, -0.25, shrinkP);
      this.windBend = Math.max(0, (1 - clamp01(endElapsed / 0.18)) * (bulk ? 0.55 : 0.15));

      const clapLocal = endElapsed - 0.1;
      const sighLocal = endElapsed - (bulk ? 0.32 : 0.27);
      const profile = CAT_PROFILES[this.catId];

      if (clapLocal >= 0 && clapLocal < 0.24) {
        // 拍爪两下轻弹
        const beat = Math.abs(Math.sin((clapLocal / 0.24) * Math.PI * 2));
        catScaleX = 1 + beat * 0.035;
        catScaleY = 1 - beat * 0.03;
        hopY = -beat * 3.5;
        headTilt = (clapLocal < 0.12 ? -1 : 1) * 0.05;
        eyeLookX = 0;
        eyeLookY = 0.18;
        tailBoost = 3.5;
      }

      if (sighLocal >= 0) {
        const sp = clamp01(sighLocal / Math.max(0.28, endSpan - (bulk ? 0.32 : 0.27)));
        happy = true;
        this.breathCloudProgress = clamp01(sighLocal / 0.36);
        this.starShineProgress = clamp01(sighLocal / 0.42);

        // 三猫性格微差异收尾
        if (profile.finisherStyle === 'cool') {
          // 黑米：高冷微昂首眯眼
          headTilt = -0.045 * Math.sin(sp * Math.PI);
          eyeLookY = -0.18;
          catScaleY = 1 + Math.sin(sp * Math.PI) * 0.028;
          tailBoost = 1.6;
        } else if (profile.finisherStyle === 'playful') {
          // 花卷：得意歪头晃耳
          headTilt = Math.sin(sp * Math.PI * 2.2) * 0.16;
          faceTurnX = Math.sin(sp * Math.PI * 2) * 5.2;
          hopY = -Math.sin(sp * Math.PI) * 4.5;
          catLeanDeg = Math.sin(sp * Math.PI * 2) * 3.5;
          tailBoost = 6.2;
        } else {
          // 奶盖：软糯长呼气摇摆甩尾
          headTilt = Math.sin(sp * Math.PI * 1.4) * 0.095;
          catScaleX = 1 + Math.sin(sp * Math.PI) * 0.042;
          catScaleY = 1 - Math.sin(sp * Math.PI) * 0.034;
          tailBoost = 5.4;
        }
      }
    }

    this.cb.onStageMotion({
      catLeanDeg,
      catScaleX,
      catScaleY,
      catShiftX,
      stageShakeX,
      stageShakeY,
    });

    // 结束并丝滑交还常态呼吸
    if (this.elapsed >= this.duration) {
      this.active = false;
      this.engine.setFishing2DHook(null);
      this.windBend = 0;
      this.broomVisible = 0;
      this.cb.onStageMotion({
        catLeanDeg: 0,
        catScaleX: 1,
        catScaleY: 1,
        catShiftX: 0,
        stageShakeX: 0,
        stageShakeY: 0,
      });
      this.cb.onStatusChange('已清空 · 干净清爽', false);
      this.cb.onComplete();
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
    };
  }

  /** 每一趟挥帚精准扫中本批皱纸团（批量版同时扫出小鱼骨头 + 顿帧 + 漫画小烟尘） */
  private launchSweepBatch(sweepIdx: number, bulk: boolean): void {
    const stage = this.cb.getStageSize();
    const speedScale = Math.max(0.72, Math.min(1.25, stage.width / 680));
    let hitAny = false;
    let hasBone = false;

    for (const item of this.items) {
      if (item.launched || item.sweepIndex !== sweepIdx) continue;
      item.launched = true;
      item.alpha = 1;
      hitAny = true;

      const isBone = item.kind === 'fishbone';
      if (isBone) hasBone = true;

      const r = seededRand(item.seed + sweepIdx * 17);
      const baseVx = (bulk ? 660 : 530) * speedScale;
      item.vx = baseVx * (0.86 + r() * 0.42);
      item.vy = -(isBone ? 410 : bulk ? 345 : 295) * (0.84 + r() * 0.36);
      item.vrot = (isBone ? 9.5 : 8.2) + r() * 6.5;

      // 在每个被扫中的纸团位置冒出 2~3 团灰白漫画小烟尘
      const dustCount = bulk ? 3 : 2;
      for (let d = 0; d < dustCount; d++) {
        this.puffs.push({
          x: item.x + (r() - 0.5) * 18,
          y: item.y + (r() - 0.5) * 12,
          vx: (65 + r() * 140) * speedScale,
          vy: -(35 + r() * 85),
          r: (bulk ? 12 : 10) + r() * 8,
          age: 0,
          life: 0.34 + r() * 0.2,
          kind: 'dust',
          rot: r() * Math.PI * 2,
        });
      }
    }

    if (hitAny) {
      // 38ms 轻快顿帧感
      this.hitstopLeft = bulk ? 0.036 : 0.04;
    }
    if (hasBone) {
      this.audio.playFishboneClack();
    }
  }

  /** Layer 1：猫身下方柔影 + 批量版背后疾风线条 */
  private drawCatBackground(rc: Fishing2DRenderContext): void {
    const { ctx, catCenterX, catBaseY } = rc;

    // 清爽桌面柔影
    ctx.save();
    const shadowGrad = ctx.createRadialGradient(
      catCenterX,
      catBaseY + 14,
      10,
      catCenterX,
      catBaseY + 14,
      115,
    );
    shadowGrad.addColorStop(0, 'rgba(72, 48, 28, 0.16)');
    shadowGrad.addColorStop(0.65, 'rgba(72, 48, 28, 0.06)');
    shadowGrad.addColorStop(1, 'rgba(72, 48, 28, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(catCenterX, catBaseY + 14, 112, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 狂风扫除时在猫后方加几道克制的水平风速线
    if (this.windBend > 0.22) {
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

  /** Layer 3.5：绘制真实穿戴配饰（随狂风微微吹偏）+ 警觉耳尖线 + 收尾小星与呼气云 */
  private drawCatHeadOverlay(rc: Fishing2DRenderContext): void {
    const { ctx, headX, headY, crownX, crownY, headTilt } = rc;
    const loadout = this.cb.getLoadout();
    const nowSec = performance.now() / 1000;

    // 绘制真实摸摸鱼 2D 配饰；批量扫风强时让头顶配饰（渔夫帽等）微微向右吹偏
    ctx.save();
    if (this.windBend > 0.04) {
      const pivotX = headX;
      const pivotY = headY - 26;
      ctx.translate(pivotX + this.windBend * 8.5, pivotY - this.windBend * 2);
      ctx.rotate(this.windBend * 0.16);
      ctx.translate(-pivotX, -pivotY);
    }
    drawAccessories2D(ctx, this.engine, loadout, nowSec, false, true);
    ctx.restore();

    // 起势警觉小竖线（双耳上方极简漫画光效）
    if (this.alertLinesAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = this.alertLinesAlpha * 0.85;
      ctx.strokeStyle = '#d47438';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      const rays = [
        { ox: -48, oy: -44, dx: -9, dy: -13 },
        { ox: -34, oy: -54, dx: -4, dy: -14 },
        { ox: 46, oy: -44, dx: 9, dy: -13 },
      ];
      for (const r of rays) {
        ctx.beginPath();
        ctx.moveTo(crownX + r.ox, crownY + r.oy);
        ctx.lineTo(crownX + r.ox + r.dx, crownY + r.oy + r.dy);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 收尾极轻漫画呼气云（从猫嘴右下方缓缓飘出）
    if (this.breathCloudProgress > 0.02 && this.breathCloudProgress < 1) {
      const p = this.breathCloudProgress;
      const alpha = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75;
      const bx = headX + 34 + p * 36;
      const by = headY + 20 - p * 12;
      const sc = (this.mode === 'bulk' ? 1.18 : 0.92) * (0.72 + p * 0.45);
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
      // 小气流尾线
      ctx.strokeStyle = 'rgba(124, 106, 91, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-22, 4);
      ctx.quadraticCurveTo(-16, 1, -13, 3);
      ctx.stroke();
      ctx.restore();
    }

    // 收尾头顶暖金闪耀小星 ✦（常规 1 颗，批量 3 颗）
    if (this.starShineProgress > 0.02 && this.starShineProgress < 1) {
      const p = this.starShineProgress;
      const alpha = p < 0.2 ? p / 0.2 : 1 - Math.max(0, (p - 0.55) / 0.45);
      const stars =
        this.mode === 'bulk'
          ? [
              { ox: -54, oy: -52, s: 1.05, delay: 0 },
              { ox: 58, oy: -58, s: 1.2, delay: 0.08 },
              { ox: 12, oy: -76, s: 0.85, delay: 0.16 },
            ]
          : [{ ox: 52, oy: -56, s: 1.1, delay: 0 }];

      for (const st of stars) {
        const lp = clamp01((p - st.delay) / (1 - st.delay));
        if (lp <= 0) continue;
        const pop = Math.sin(Math.min(1, lp * 1.45) * Math.PI * 0.5);
        const sx = crownX + st.ox + Math.sin(headTilt) * 8;
        const sy = crownY + st.oy - lp * 14;
        this.drawFourPointStar(ctx, sx, sy, 11 * st.s * pop, Math.max(0, alpha) * 0.95);
      }
    }
  }

  /** Layer 4：用 KuroCatEngine 原生肉爪抄起手绘竹节小扫帚 + 扫风弧线 + 收尾双爪互拍 */
  private drawCatForeground(rc: Fishing2DRenderContext): void {
    const { ctx, leftShoulder, rightShoulder, catCenterX, catBaseY } = rc;
    const t = this.elapsed;
    const bulk = this.mode === 'bulk';
    const sweepStart = bulk ? 0.26 : 0.28;
    const sweepEnd = bulk ? 1.34 : 1.18;

    let leftPawX = leftShoulder.x - 16;
    let leftPawY = catBaseY - 12;
    let rightPawX = rightShoulder.x + 14;
    let rightPawY = catBaseY - 14;
    let rightSquash = 0;
    let leftSquash = 0;

    if (t < sweepStart) {
      // 起势：右爪伸出抄扫帚，左爪微抬撑平衡
      const p = easeOutBack(clamp01(t / sweepStart));
      leftPawX = lerp(leftShoulder.x - 10, leftShoulder.x - 24, p);
      leftPawY = lerp(catBaseY - 6, catBaseY - 26, p);
      rightPawX = lerp(rightShoulder.x + 10, catCenterX + 42, p);
      rightPawY = lerp(catBaseY - 6, catBaseY - 42, p);
    } else if (t < sweepEnd) {
      // 疾扫阶段：右爪带动竹节扫帚左右大幅挥扫，左爪配合重心反摆
      const swing = Math.sin(this.broomAngle);
      rightPawX = catCenterX + 18 + swing * (bulk ? 56 : 46);
      rightPawY = catBaseY - 38 + Math.abs(swing) * 14;
      rightSquash = 0.16;

      leftPawX = leftShoulder.x - 26 - swing * 14;
      leftPawY = catBaseY - 32 - swing * 8;
    } else {
      // 收尾阶段：拍爪两下 → 自然垂落满足歇气
      const endElapsed = t - sweepEnd;
      const clapLocal = endElapsed - 0.1;
      if (clapLocal >= 0 && clapLocal < 0.26) {
        const cycle = (clapLocal / 0.26) * 2; // 2 次拍掌
        const beatIndex = Math.min(1, Math.floor(cycle));
        const u = cycle - beatIndex;
        const closeAmt = Math.sin(u * Math.PI);
        leftPawX = lerp(catCenterX - 38, catCenterX - 11, closeAmt);
        rightPawX = lerp(catCenterX + 38, catCenterX + 11, closeAmt);
        leftPawY = catBaseY - 46 - closeAmt * 6;
        rightPawY = catBaseY - 46 - closeAmt * 6;
        leftSquash = closeAmt * 0.28;
        rightSquash = closeAmt * 0.28;

        if (closeAmt > 0.85 && !this.clapDustFired[beatIndex]) {
          this.clapDustFired[beatIndex] = true;
          this.spawnClapMicroDust();
        }
      } else if (clapLocal >= 0.26) {
        const settle = easeOutCubic(clamp01((clapLocal - 0.26) / 0.26));
        leftPawX = lerp(catCenterX - 34, catCenterX - 24, settle);
        rightPawX = lerp(catCenterX + 34, catCenterX + 24, settle);
        leftPawY = lerp(catBaseY - 42, catBaseY - 6, settle);
        rightPawY = lerp(catBaseY - 42, catBaseY - 6, settle);
      } else {
        // 扫帚收起瞬间，双爪向胸前聚拢准备拍爪
        const prep = easeOutCubic(clamp01(endElapsed / 0.1));
        leftPawX = lerp(leftShoulder.x - 24, catCenterX - 38, prep);
        leftPawY = lerp(catBaseY - 30, catBaseY - 46, prep);
        rightPawX = lerp(catCenterX + 36, catCenterX + 38, prep);
        rightPawY = lerp(catBaseY - 36, catBaseY - 46, prep);
      }
    }

    // 先画左臂
    rc.drawArm('left', leftShoulder.x, leftShoulder.y, leftPawX, leftPawY, leftSquash);

    // 扫风弯月弧线（在扫帚与猫爪前下方）
    if (this.sweepArcAlpha > 0.04) {
      this.drawSweepWindArcs(ctx, catCenterX, catBaseY - 8, this.sweepArcProgress, this.sweepArcAlpha, bulk);
    }

    // 手绘竹节小扫帚（被右爪稳稳握住，放大 15% 增强大扫除辨识度）
    if (this.broomVisible > 0.02) {
      this.drawHandDrawnBroom(
        ctx,
        rightPawX,
        rightPawY,
        this.broomAngle,
        this.broomVisible * (bulk ? 1.26 : 1.14),
        this.broomBend,
      );
    }

    // 再画右臂，使圆润猫爪自然压在扫帚握把上
    rc.drawArm('right', rightShoulder.x, rightShoulder.y, rightPawX, rightPawY, rightSquash);

    // 记录扫帚刷头大致位置（映射到舞台坐标以便需要时对齐）
    const catRect = this.cb.getCatStageRect();
    const sx = catRect.left + (rightPawX / rc.logicalW) * catRect.width;
    const sy = catRect.top + ((rightPawY + 62) / rc.logicalH) * catRect.height;
    this.broomTipStage.x = sx;
    this.broomTipStage.y = sy;
  }

  /** 拍爪时在猫胸前飘出 2~3 粒极轻粉尘 */
  private spawnClapMicroDust(): void {
    const catRect = this.cb.getCatStageRect();
    const cx = catRect.left + catRect.width * 0.48;
    const cy = catRect.top + catRect.height * 0.62;
    for (let i = 0; i < 3; i++) {
      const ang = -Math.PI * 0.75 + i * 0.75 + (Math.random() - 0.5) * 0.3;
      this.puffs.push({
        x: cx + (Math.random() - 0.5) * 14,
        y: cy + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * (42 + Math.random() * 28),
        vy: Math.sin(ang) * (36 + Math.random() * 26) - 12,
        r: 4.5 + Math.random() * 3.5,
        age: 0,
        life: 0.36 + Math.random() * 0.14,
        kind: 'clap',
        rot: Math.random() * Math.PI,
      });
    }
  }

  /** 手绘竹节小扫帚（暖墨粗描边，与摸摸鱼 2D 画风一致） */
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

    const ink = '#3c2d23';

    // 1) 竹节长柄（向上延伸出握把，向下连接扫头）
    ctx.fillStyle = '#d7ad6d';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.beginPath();
    ctx.moveTo(-4.2, -52);
    ctx.lineTo(4.2, -52);
    ctx.lineTo(4.8, 34);
    ctx.lineTo(-4.8, 34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 竹柄暖高光
    ctx.strokeStyle = 'rgba(255, 246, 224, 0.52)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-1.8, -46);
    ctx.lineTo(-1.5, 28);
    ctx.stroke();

    // 三个手绘竹节环
    ctx.strokeStyle = '#7c552a';
    ctx.lineWidth = 2.1;
    for (const ny of [-34, -14, 14]) {
      ctx.beginPath();
      ctx.moveTo(-5.2, ny);
      ctx.quadraticCurveTo(0, ny + 1.8, 5.2, ny);
      ctx.stroke();
    }

    // 柄顶小圆帽与挂绳环
    ctx.fillStyle = '#c45b38';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(0, -53, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2) 蓬松稻草扫头（带挥扫弹性弯曲 bristleBend）
    const bendX = bristleBend * 22;
    ctx.fillStyle = '#ebd08a';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.9;
    ctx.beginPath();
    ctx.moveTo(-11, 32);
    ctx.quadraticCurveTo(-24 + bendX * 0.35, 58, -32 + bendX, 82);
    // 锯齿状自然稻草末端
    ctx.lineTo(-19 + bendX * 0.96, 77);
    ctx.lineTo(-12 + bendX * 1.02, 85);
    ctx.lineTo(-2 + bendX * 0.98, 79);
    ctx.lineTo(9 + bendX * 1.04, 86);
    ctx.lineTo(18 + bendX * 0.97, 78);
    ctx.lineTo(31 + bendX, 83);
    ctx.quadraticCurveTo(23 + bendX * 0.35, 58, 11, 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 扫头阴影侧 + 手绘草丝笔触
    ctx.strokeStyle = '#a87d39';
    ctx.lineWidth = 1.9;
    const strands = [-16, -7, 2, 11, 19];
    for (const sx of strands) {
      ctx.beginPath();
      ctx.moveTo(sx * 0.42, 36);
      ctx.quadraticCurveTo(sx * 0.8 + bendX * 0.45, 58, sx + bendX * 0.92, 77);
      ctx.stroke();
    }

    // 3) 扫头顶部赤陶色麻绳绑扎带（2 圈）
    ctx.fillStyle = '#cc5d3b';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-13.5, 29, 27, 10.5, 4.5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#f5d49a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-9, 34.2);
    ctx.lineTo(9, 34.2);
    ctx.stroke();

    ctx.restore();
  }

  /** 手绘扫风弯月弧线（呼啦啦大扫除速度感） */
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
      const r = 78 + i * 24;
      const a0 = lerp(Math.PI * 0.88, Math.PI * 0.14, progress) - i * 0.08;
      const span = bulk ? 0.96 : 0.72;
      ctx.globalAlpha = alpha * (0.82 - i * 0.16);
      ctx.strokeStyle = i === 0 ? '#fffdf8' : '#cca370';
      ctx.lineWidth = (bulk ? 8.8 : 6.6) - i * 1.6;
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

  /**
   * 步进并绘制全舞台前景特效层（跨越整个桌面舞台：皱纸团抛物线飞出、小鱼骨头、灰白漫画烟尘、投纸动画）
   */
  public stepAndRenderStageFx(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    rawDt: number,
  ): void {
    ctx.clearRect(0, 0, width, height);
    const dt = Math.min(0.05, Math.max(0.001, rawDt)) * (this.active ? this.playbackRate : 1);
    const gravity = 820;

    // 1) 渲染「往纸篓塞文件」的抛落小纸团
    for (let i = this.dropParticles.length - 1; i >= 0; i--) {
      const p = this.dropParticles[i];
      p.t += rawDt;
      const u = clamp01(p.t / p.dur);
      const x = lerp(p.x, p.tx, u);
      const y = lerp(p.y, p.ty, u * u) - Math.sin(u * Math.PI) * 18;
      this.drawCrumpledPaper(ctx, x, y, 0.82 * (1 - u * 0.2), p.rot + u * 3.2, 1 - u * 0.35, 31 + i, '#fffaf0');
      if (u >= 1) this.dropParticles.splice(i, 1);
    }

    // 2) 步进并绘制被扫中的皱纸团与小鱼骨头
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.launched) {
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.vy += gravity * dt;
        it.rot += it.vrot * dt;
        if (it.x > width + 80 || it.y > height + 80) {
          this.items.splice(i, 1);
          continue;
        }
      }
      if (it.alpha <= 0.02) continue;

      // 落地前的微弱地面接触影
      if (!it.launched) {
        ctx.save();
        ctx.globalAlpha = it.alpha * 0.16;
        ctx.fillStyle = '#4a3728';
        ctx.beginPath();
        ctx.ellipse(it.x, it.y + 11 * it.scale, 12 * it.scale, 3.6 * it.scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (it.kind === 'fishbone') {
        this.drawComicFishbone(ctx, it.x, it.y, it.scale, it.rot, it.alpha);
      } else {
        this.drawCrumpledPaper(ctx, it.x, it.y, it.scale, it.rot, it.alpha, it.seed, it.tint);
      }
    }

    // 3) 步进并绘制漫画小烟尘与拍爪微尘
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const pf = this.puffs[i];
      pf.age += dt;
      if (pf.age >= pf.life) {
        this.puffs.splice(i, 1);
        continue;
      }
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.vx *= Math.pow(0.24, dt);
      pf.vy *= Math.pow(0.35, dt);

      const u = pf.age / pf.life;
      const alpha = (1 - u) * (pf.kind === 'clap' ? 0.72 : 0.78);
      const radius = pf.r * (0.65 + u * 0.85);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pf.x, pf.y);
      ctx.rotate(pf.rot);
      if (pf.kind === 'dust') {
        // 蓬松灰白漫画云团小烟尘
        ctx.fillStyle = '#f3ece2';
        ctx.strokeStyle = 'rgba(105, 88, 72, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-radius * 0.35, 0, radius * 0.58, 0, Math.PI * 2);
        ctx.arc(radius * 0.25, -radius * 0.2, radius * 0.68, 0, Math.PI * 2);
        ctx.arc(radius * 0.45, radius * 0.22, radius * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // 拍爪轻尘小圆粒
        ctx.fillStyle = '#e5d8c8';
        ctx.strokeStyle = 'rgba(110, 92, 76, 0.5)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /** 手绘皱巴巴漫画纸团（每个种子呈现独一无二的多边形折痕） */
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
    const verts = 8;
    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < verts; i++) {
      const ang = (i / verts) * Math.PI * 2;
      const rad = 12.5 + (r() - 0.5) * 6.5;
      pts.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad });
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    ctx.fillStyle = tint;
    ctx.strokeStyle = '#443429';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fill();

    // 纸团左下角淡暖灰折面阴影
    ctx.fillStyle = 'rgba(155, 134, 112, 0.22)';
    ctx.beginPath();
    ctx.moveTo(pts[3].x, pts[3].y);
    ctx.lineTo(pts[4].x, pts[4].y);
    ctx.lineTo(pts[5].x, pts[5].y);
    ctx.lineTo(pts[6].x, pts[6].y);
    ctx.lineTo(-1, 1);
    ctx.closePath();
    ctx.fill();

    ctx.stroke();

    // 手绘折痕线条
    ctx.strokeStyle = '#8b7766';
    ctx.lineWidth = 1.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(1, 2);
    ctx.lineTo(6.5, -2.5);
    ctx.moveTo(-2, 7.5);
    ctx.lineTo(2.5, 1.5);
    ctx.stroke();

    ctx.restore();
  }

  /** 批量彩蛋专属：手绘漫画小鱼骨头（暖白骨色 + 深暖墨粗线，一眼辨识） */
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

    const ink = '#3c2e24';
    ctx.strokeStyle = ink;
    ctx.fillStyle = '#fff9ee';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 鱼头三角形轮廓
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.quadraticCurveTo(13, -9.5, 6.5, -6.2);
    ctx.lineTo(6.5, 6.2);
    ctx.quadraticCurveTo(13, 9.5, 22, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 可爱小叉眼
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(12.2, -2.2);
    ctx.lineTo(15.2, 0.8);
    ctx.moveTo(15.2, -2.2);
    ctx.lineTo(12.2, 0.8);
    ctx.stroke();

    // 主脊骨
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-17, 0);
    ctx.stroke();

    // 3 对微微弧曲的小鱼刺
    ctx.lineWidth = 2.1;
    const ribs = [
      { x: 1, h: 8.5 },
      { x: -5.5, h: 7.5 },
      { x: -11.5, h: 5.5 },
    ];
    for (const rib of ribs) {
      ctx.beginPath();
      ctx.moveTo(rib.x, -rib.h);
      ctx.quadraticCurveTo(rib.x + 2, 0, rib.x, rib.h);
      ctx.stroke();
    }

    // 尾鳍 V 字骨
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-16.5, 0);
    ctx.lineTo(-24, -7.5);
    ctx.lineTo(-21, 0);
    ctx.lineTo(-24, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
