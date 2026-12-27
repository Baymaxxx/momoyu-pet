// 浏览器「换猫与换猫特效」在线试玩舞台（桌面同款纸箱打包/泰山压顶 + 烟雾噗通/毛线球/星光闪现）

import {
  CONCRETE_SWITCH_EFFECTS,
  SWITCH_CATS,
  SWITCH_EFFECT_OPTIONS,
  createSwitchFxState,
  getSwitchCatMeta,
  getSwitchEffectMeta,
  pickNextSwitchCatId,
  setSwitchEffectPref,
  setSwitchPoseMode,
  stepSwitchFx,
  toggleSwitchAccessory,
  triggerCatSwitch,
  type ConcreteSwitchEffectId,
  type SwitchAccessorySlot,
  type SwitchEffectPref,
  type SwitchFxState,
  type SwitchPoseMode,
} from './catSwitchFxCore.js';
import {
  drawComicBubble,
  drawMiniKeyboard,
  drawParcelBox,
  drawPictureBookCat,
  drawStarburst,
  playSynthesizedFxSound,
  type CatEmotion,
} from './catIllustration';
import type { CursorSoundPlayer } from './audio';

export interface CatSwitchFxControllerOptions {
  initialCatId?: string;
  sound: CursorSoundPlayer;
  getVolume: () => number;
  onUnlockSound: () => void;
  onSyncCursorAnimal: (animalId: string) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeOutBack = (t: number) => {
  const p = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};

export class CatSwitchFxController {
  private readonly root: HTMLElement;
  private readonly opts: CatSwitchFxControllerOptions;
  private readonly state: SwitchFxState;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly statusTextEl: HTMLElement;
  private readonly effectHintEl: HTMLElement;
  private readonly syncBadgeEl: HTMLElement;

  private clock = 0;
  private tapPurrTimer = 0;
  private keyPulse = 0;
  private keyIdx = 0;

  constructor(container: HTMLElement, opts: CatSwitchFxControllerOptions) {
    this.root = container;
    this.opts = opts;
    this.state = createSwitchFxState(opts.initialCatId ?? 'black');

    this.root.innerHTML = `
      <div class="cd-stage-frame cd-switch-frame">
        <div class="cd-stage-bar">
          <div class="cd-stage-bar-left">
            <span class="cd-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <div class="cd-status-pill" role="status">
              <span class="cd-status-dot" aria-hidden="true"></span>
              <span id="cd-switch-status"></span>
            </div>
          </div>
          <div class="cd-stage-bar-actions">
            <span class="cd-switch-sync-badge" id="cd-switch-sync-badge">已同步全页小猫</span>
            <button type="button" class="cd-roam-btn is-active" id="cd-switch-replay">✨ 体验换猫特效</button>
          </div>
        </div>

        <div class="cd-switch-stage-wrap" id="cd-switch-stage" aria-label="换猫与换猫特效演示舞台">
          <canvas id="cd-switch-canvas"></canvas>
          <div class="cd-stage-tip" id="cd-switch-hint">
            点任意猫咪触发换猫特效，三猫与大橘同步全页小猫
          </div>
        </div>
      </div>

      <div class="cd-switch-controls">
        <div class="cd-switch-row">
          <span class="cd-visit-group-label">换一只猫</span>
          <div class="cd-switch-cats" role="radiogroup" aria-label="选择要切换的小猫">
            ${SWITCH_CATS.map(
              (c) => `
              <button
                type="button"
                class="cd-switch-cat-btn${c.id === this.state.currentCatId ? ' is-active' : ''}"
                role="radio"
                aria-checked="${c.id === this.state.currentCatId ? 'true' : 'false'}"
                data-switch-cat="${c.id}"
                title="${c.tagline}"
              >
                <span class="cd-sw-cat-dot" data-sw-dot="${c.id}" aria-hidden="true"></span>
                <span>
                  <b>${c.name}</b>
                  <small>${c.subtitle}</small>
                </span>
              </button>`,
            ).join('')}
          </div>
        </div>

        <div class="cd-switch-bottom-grid">
          <div class="cd-switch-fx-card">
            <div class="cd-switch-card-head">
              <strong>换猫出场特效</strong>
              <small id="cd-switch-fx-desc">每次换猫随机抽取一种出场大招</small>
            </div>
            <div class="cd-switch-fx-pills" role="radiogroup" aria-label="选择换猫特效风格">
              ${SWITCH_EFFECT_OPTIONS.map(
                (fx) => `
                <button
                  type="button"
                  class="cd-pill-btn${fx.id === this.state.effectPref ? ' is-active' : ''}"
                  role="radio"
                  aria-checked="${fx.id === this.state.effectPref ? 'true' : 'false'}"
                  data-switch-fx="${fx.id}"
                >
                  ${fx.label}
                </button>`,
              ).join('')}
            </div>
          </div>

          <div class="cd-switch-style-card">
            <div class="cd-switch-card-head">
              <strong>小装扮 & 桌角姿态</strong>
              <small>实时叠加在当前小猫身上</small>
            </div>
            <div class="cd-switch-style-pills">
              <button type="button" class="cd-pill-btn" data-switch-acc="sunglasses" aria-pressed="false">🕶️ 戴墨镜</button>
              <button type="button" class="cd-pill-btn" data-switch-acc="scarf" aria-pressed="false">🧣 暖冬围巾</button>
              <button type="button" class="cd-pill-btn is-active" data-switch-pose="normal" aria-pressed="true">🐾 在岗拍键</button>
              <button type="button" class="cd-pill-btn" data-switch-pose="nap" aria-pressed="false">💤 蜷缩打盹</button>
              <button type="button" class="cd-pill-btn" data-switch-pose="peek" aria-pressed="false">👀 贴边探头</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.canvas = this.root.querySelector<HTMLCanvasElement>('#cd-switch-canvas')!;
    this.ctx = this.canvas.getContext('2d');
    this.statusTextEl = this.root.querySelector<HTMLElement>('#cd-switch-status')!;
    this.effectHintEl = this.root.querySelector<HTMLElement>('#cd-switch-fx-desc')!;
    this.syncBadgeEl = this.root.querySelector<HTMLElement>('#cd-switch-sync-badge')!;

    this.bindEvents();
    this.syncUi();
  }

  public syncExternalCat(animalId: string): void {
    const mapped = animalId === 'orange' ? 'orange-tabby' : animalId;
    if (!SWITCH_CATS.some((c) => c.id === mapped)) return;
    if (this.state.currentCatId === mapped) return;
    this.state.currentCatId = mapped as SwitchFxState['currentCatId'];
    this.state.toCatId = this.state.currentCatId;
    this.state.fromCatId = this.state.currentCatId;
    this.state.animating = false;
    this.state.progress = 1;
    const meta = getSwitchCatMeta(this.state.currentCatId);
    this.state.statusText = `${meta.name}在岗 · 点击其他小猫触发换猫动画`;
    this.syncUi();
  }

  public switchTo(targetCatId?: string, explicitEffect?: SwitchEffectPref): ConcreteSwitchEffectId {
    this.opts.onUnlockSound();
    const resolvedTarget =
      targetCatId && targetCatId !== this.state.currentCatId
        ? targetCatId
        : targetCatId ?? pickNextSwitchCatId(this.state.currentCatId);
    const res = triggerCatSwitch(this.state, resolvedTarget, explicitEffect);
    if (res.cursorAnimalId) {
      this.opts.onSyncCursorAnimal(res.cursorAnimalId);
    }

    const vol = Math.max(0.26, this.opts.getVolume() / 100);
    const muted = this.opts.sound.isMuted;
    const fxSoundMap: Record<ConcreteSwitchEffectId, 'box' | 'pancake' | 'poof' | 'yarn' | 'star'> = {
      box_shove: 'box',
      pancake_drop: 'pancake',
      smoke_poof: 'poof',
      yarn_roll: 'yarn',
      star_flash: 'star',
    };
    playSynthesizedFxSound(fxSoundMap[res.effectId], muted, vol);
    window.setTimeout(() => {
      void this.opts.sound.play('meow', { volume: vol, pitch: 1.06 });
    }, 240);

    this.syncUi();
    return res.effectId;
  }

  public setEffectPref(pref: SwitchEffectPref): void {
    setSwitchEffectPref(this.state, pref);
    this.syncUi();
  }

  public toggleAccessory(slot: SwitchAccessorySlot): boolean {
    this.opts.onUnlockSound();
    const next = toggleSwitchAccessory(this.state, slot);
    playSynthesizedFxSound('star', this.opts.sound.isMuted, Math.max(0.2, this.opts.getVolume() / 100));
    this.syncUi();
    return next;
  }

  public setPoseMode(mode: SwitchPoseMode): SwitchPoseMode {
    this.opts.onUnlockSound();
    const next = setSwitchPoseMode(this.state, mode);
    if (next === 'nap') {
      void this.opts.sound.play('purr', { volume: Math.max(0.22, this.opts.getVolume() / 100) });
    } else {
      void this.opts.sound.play('meow', { volume: Math.max(0.22, this.opts.getVolume() / 100) });
    }
    this.syncUi();
    return next;
  }

  public getStateSummary() {
    return {
      currentCatId: this.state.currentCatId,
      fromCatId: this.state.fromCatId,
      toCatId: this.state.toCatId,
      effectPref: this.state.effectPref,
      activeEffectId: this.state.activeEffectId,
      animating: this.state.animating,
      progress: this.state.progress,
      switchCount: this.state.switchCount,
      accessories: { ...this.state.accessories },
      poseMode: this.state.poseMode,
    };
  }

  public stepAndRender(dt: number, dpr: number): void {
    this.clock += dt;
    const wasAnimating = this.state.animating;
    stepSwitchFx(this.state, dt * 1000);
    if (wasAnimating && !this.state.animating) {
      this.syncUi();
    }
    if (this.tapPurrTimer > 0) this.tapPurrTimer = Math.max(0, this.tapPurrTimer - dt);
    if (this.keyPulse > 0) this.keyPulse = Math.max(0, this.keyPulse - dt * 5);

    this.render(dpr);
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.switchCat!;
        this.switchTo(target);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-fx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pref = btn.dataset.switchFx as SwitchEffectPref;
        this.setEffectPref(pref);
        // Immediately preview the clicked concrete effect with next cat
        if (pref !== 'random') {
          this.switchTo(pickNextSwitchCatId(this.state.currentCatId), pref);
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.toggleAccessory(btn.dataset.switchAcc as SwitchAccessorySlot);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-pose]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setPoseMode(btn.dataset.switchPose as SwitchPoseMode);
      });
    });

    this.root.querySelector<HTMLButtonElement>('#cd-switch-replay')?.addEventListener('click', () => {
      this.switchTo(pickNextSwitchCatId(this.state.currentCatId));
    });

    this.canvas.parentElement!.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      this.opts.onUnlockSound();
      if (this.state.poseMode === 'nap') {
        this.setPoseMode('normal');
        return;
      }
      this.tapPurrTimer = 0.85;
      this.keyPulse = 1;
      this.keyIdx = (this.keyIdx + 3) % 16;
      const vol = Math.max(0.24, this.opts.getVolume() / 100);
      void this.opts.sound.play('meow', { volume: vol });
    });
  }

  private syncUi(): void {
    this.statusTextEl.textContent = this.state.statusText;
    const catMeta = getSwitchCatMeta(this.state.currentCatId);
    this.syncBadgeEl.textContent = catMeta.cursorAnimalId
      ? `已同步主角猫 · ${catMeta.name}`
      : `桌面端免费解锁 · ${catMeta.name}`;

    const optMeta = SWITCH_EFFECT_OPTIONS.find((o) => o.id === this.state.effectPref);
    this.effectHintEl.textContent = optMeta?.hint ?? '';

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-cat]').forEach((btn) => {
      const on = btn.dataset.switchCat === this.state.currentCatId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-fx]').forEach((btn) => {
      const on = btn.dataset.switchFx === this.state.effectPref;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', String(on));
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-acc]').forEach((btn) => {
      const slot = btn.dataset.switchAcc as SwitchAccessorySlot;
      const on = this.state.accessories[slot];
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-pose]').forEach((btn) => {
      const on = btn.dataset.switchPose === this.state.poseMode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }

  private render(dpr: number): void {
    if (!this.ctx) return;
    const wrap = this.canvas.parentElement;
    if (!wrap) return;
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    if (w < 60 || h < 60) return;

    const targetW = Math.ceil(w * dpr);
    const targetH = Math.ceil(h * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const compact = w < 560;
    const catScale = compact ? 0.96 : 1.18;
    const cx = w * 0.5;
    const deskY = compact ? h * 0.65 : h * 0.69;
    const baseCatY = deskY - 46 * catScale;
    const kbWidth = compact ? Math.min(200, w * 0.58) : 256;
    const kbY = deskY + 8;
    const labelY = kbY + 24;

    // Warm cream spotlight stage backdrop
    const grad = ctx.createRadialGradient(cx, h * 0.44, 16, cx, h * 0.48, Math.max(w, h) * 0.62);
    grad.addColorStop(0, '#fffef7');
    grad.addColorStop(1, '#f8edd2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Desk mat strip
    ctx.fillStyle = '#f2dfb8';
    ctx.fillRect(0, deskY, w, h - deskY);
    ctx.strokeStyle = 'rgba(36, 37, 55, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, deskY);
    ctx.lineTo(w, deskY);
    ctx.stroke();

    // Subtle decorative edge screen frame when in peek mode
    if (this.state.poseMode === 'peek' && !this.state.animating) {
      ctx.save();
      ctx.fillStyle = '#242537';
      ctx.fillRect(0, 0, 18, h);
      ctx.fillStyle = '#ffcf45';
      ctx.fillRect(15, 0, 3, h);
      ctx.restore();
    }

    // Center mechanical keyboard
    drawMiniKeyboard(ctx, cx, kbY, kbWidth, this.keyPulse > 0.1 ? this.keyIdx : -1, 'cream');

    if (this.state.animating) {
      this.renderTransitionEffect(ctx, w, h, cx, baseCatY, catScale);
    } else {
      this.renderStandingCat(ctx, w, h, cx, baseCatY, catScale, labelY);
    }
  }

  private renderStandingCat(
    ctx: CanvasRenderingContext2D,
    w: number,
    _h: number,
    cx: number,
    baseCatY: number,
    catScale: number,
    labelY: number,
  ): void {
    const meta = getSwitchCatMeta(this.state.currentCatId);
    const isNap = this.state.poseMode === 'nap';
    const isPeek = this.state.poseMode === 'peek';

    const drawX = isPeek ? 36 * catScale : cx;
    const drawY = isPeek ? baseCatY - 22 : isNap ? baseCatY + 14 : baseCatY;
    const rot = isPeek ? 0.28 : 0;
    const sx = isNap ? 1.12 : 1;
    const sy = isNap ? 0.84 : 1;
    const emotion: CatEmotion = this.tapPurrTimer > 0 ? 'happy' : isNap ? 'nap' : 'normal';

    drawPictureBookCat(ctx, {
      x: drawX,
      y: drawY,
      scale: catScale,
      breed: this.state.currentCatId,
      emotion,
      sunglasses: this.state.accessories.sunglasses,
      scarf: this.state.accessories.scarf,
      leftPawLift: this.keyPulse * (this.keyIdx % 2 === 0 ? 1 : 0),
      rightPawLift: this.keyPulse * (this.keyIdx % 2 === 1 ? 1 : 0),
      tailPhase: this.clock * (isNap ? 1.6 : 4.0),
      bob: Math.sin(this.clock * (isNap ? 1.8 : 3.2)) * (isNap ? 1.4 : 2.8),
      rotation: rot,
      scaleX: sx,
      scaleY: sy,
      label: isPeek ? undefined : `${meta.name} · ${meta.subtitle}`,
      labelY,
    });

    if (isNap) {
      // Animated floating Zzz
      ctx.save();
      ctx.fillStyle = '#242537';
      ctx.font = '900 18px ui-rounded, system-ui, sans-serif';
      for (let i = 0; i < 3; i++) {
        const phase = (this.clock * 0.7 + i * 0.33) % 1;
        ctx.globalAlpha = 1 - phase;
        ctx.fillText('Z', drawX + 38 + phase * 26 + i * 8, drawY - 46 - phase * 42);
      }
      ctx.restore();
    }

    drawComicBubble(
      ctx,
      clamp(isPeek ? drawX + 110 : drawX, 110, w - 110),
      drawY - 82 * catScale,
      this.state.bubbleText,
      Math.min(280, w - 44),
      '#fffdf6',
    );
  }

  private renderTransitionEffect(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    cx: number,
    baseCatY: number,
    catScale: number,
  ): void {
    const t = this.state.progress;
    const fx = this.state.activeEffectId;
    const fxMeta = getSwitchEffectMeta(fx);
    const fromId = this.state.fromCatId;
    const toId = this.state.toCatId;

    if (fx === 'box_shove') {
      // Phase 1 (0..0.35): box drops over old cat; Phase 2 (0.35..0.68): new cat struts in & kicks box off; Phase 3 (0.68..1): new cat settles
      if (t < 0.36) {
        const dropT = easeOutCubic(t / 0.28);
        drawPictureBookCat(ctx, {
          x: cx,
          y: baseCatY,
          scale: catScale,
          breed: fromId,
          emotion: 'shock',
        });
        drawParcelBox(ctx, cx, lerp(-70, baseCatY - 8, dropT), 108 * catScale, 96 * catScale, Math.sin(t * 48) * 0.05);
      } else {
        const kickT = clamp((t - 0.36) / 0.42, 0, 1);
        const boxX = lerp(cx, w + 120, easeOutCubic(kickT));
        const boxY = baseCatY - 8 - Math.sin(kickT * Math.PI) * 34;
        if (kickT < 0.95) {
          drawParcelBox(ctx, boxX, boxY, 106 * catScale, 94 * catScale, kickT * 0.7);
        }
        const enterT = easeOutBack(clamp((t - 0.34) / 0.34, 0, 1));
        const newX = lerp(cx - 170, cx, enterT);
        drawPictureBookCat(ctx, {
          x: newX,
          y: baseCatY - Math.sin(clamp((t - 0.34) / 0.34, 0, 1) * Math.PI) * 28,
          scale: catScale,
          breed: toId,
          emotion: 'proud',
          sunglasses: this.state.accessories.sunglasses,
          scarf: this.state.accessories.scarf,
          rightPawLift: t < 0.58 ? 1 : 0,
        });
        if (t > 0.38 && t < 0.62) {
          drawStarburst(ctx, cx + 44, baseCatY - 12, 34, '踢飞!', '#ff7645');
        }
      }
    } else if (fx === 'pancake_drop') {
      // Phase 1 (0..0.38): old cat looks up shocked, new cat falls from sky; Phase 2 (0.38..1): old cat flattened & scoots off, new cat bounces proud
      if (t < 0.38) {
        const fallT = clamp(t / 0.38, 0, 1);
        const fallEase = fallT * fallT;
        drawPictureBookCat(ctx, {
          x: cx,
          y: baseCatY,
          scale: catScale,
          breed: fromId,
          emotion: 'shock',
        });
        drawPictureBookCat(ctx, {
          x: cx,
          y: lerp(-90, baseCatY - 18, fallEase),
          scale: catScale,
          breed: toId,
          emotion: 'proud',
          sunglasses: this.state.accessories.sunglasses,
          scarf: this.state.accessories.scarf,
          scaleX: 0.9,
          scaleY: 1.15,
        });
      } else {
        const landT = clamp((t - 0.38) / 0.62, 0, 1);
        // Shockwave rings
        if (landT < 0.45) {
          const ringR = lerp(24, 150, landT / 0.45);
          ctx.save();
          ctx.strokeStyle = `rgba(255, 94, 52, ${1 - landT / 0.45})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.ellipse(cx, baseCatY + 38 * catScale, ringR, ringR * 0.28, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Old cat squashed into flat cat-pancake scooting right
        const scootX = lerp(cx + 12, w + 90, easeOutCubic(clamp((landT - 0.12) / 0.88, 0, 1)));
        if (scootX < w + 70) {
          drawPictureBookCat(ctx, {
            x: scootX,
            y: baseCatY + 26 * catScale,
            scale: catScale,
            breed: fromId,
            emotion: 'dizzy',
            scaleX: 1.48,
            scaleY: 0.28,
          });
        }
        // New cat elastic bounce recovery
        const bounce = easeOutBack(clamp(landT / 0.32, 0, 1));
        drawPictureBookCat(ctx, {
          x: cx,
          y: baseCatY,
          scale: catScale,
          breed: toId,
          emotion: 'proud',
          sunglasses: this.state.accessories.sunglasses,
          scarf: this.state.accessories.scarf,
          scaleX: lerp(1.32, 1, bounce),
          scaleY: lerp(0.72, 1, bounce),
        });
        if (landT < 0.32) {
          drawStarburst(ctx, cx - 58, baseCatY - 40, 34, '咚!!', '#ffcf45');
        }
      }
    } else if (fx === 'smoke_poof') {
      const swap = t >= 0.45;
      const bounce = swap ? easeOutBack(clamp((t - 0.45) / 0.38, 0, 1)) : 1 - t * 0.5;
      drawPictureBookCat(ctx, {
        x: cx,
        y: baseCatY,
        scale: catScale,
        breed: swap ? toId : fromId,
        emotion: swap ? 'happy' : 'shock',
        sunglasses: swap ? this.state.accessories.sunglasses : false,
        scarf: swap ? this.state.accessories.scarf : false,
        scaleX: clamp(bounce, 0.35, 1.25),
        scaleY: clamp(bounce, 0.35, 1.25),
      });
      // Fluffy multi-puff cartoon smoke clouds
      const cloudPhase = Math.sin(clamp(t / 0.85, 0, 1) * Math.PI);
      if (cloudPhase > 0.02) {
        const puffs = 7;
        for (let i = 0; i < puffs; i++) {
          const angle = (Math.PI * 2 * i) / puffs + t * 2.2;
          const dist = 16 + t * 68;
          const pr = (26 + (i % 3) * 8) * cloudPhase;
          ctx.save();
          ctx.globalAlpha = clamp(cloudPhase * 0.95, 0, 1);
          ctx.fillStyle = i % 2 === 0 ? '#fffdf7' : '#ffe9ae';
          ctx.strokeStyle = '#242537';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(angle) * dist, baseCatY - 12 + Math.sin(angle) * dist * 0.72, pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        if (t > 0.28 && t < 0.65) {
          drawStarburst(ctx, cx, baseCatY - 62, 32, '噗通!', '#ffcf45');
        }
      }
    } else if (fx === 'yarn_roll') {
      const rollX = lerp(-60, w + 80, easeOutCubic(t));
      const bumped = rollX > cx - 18;
      if (!bumped) {
        drawPictureBookCat(ctx, {
          x: cx,
          y: baseCatY,
          scale: catScale,
          breed: fromId,
          emotion: 'shock',
        });
      } else {
        const oldOut = clamp((t - 0.32) / 0.4, 0, 1);
        if (oldOut < 0.95) {
          drawPictureBookCat(ctx, {
            x: lerp(cx, w + 90, oldOut),
            y: baseCatY - Math.sin(oldOut * Math.PI) * 50,
            scale: catScale * 0.88,
            breed: fromId,
            emotion: 'dizzy',
            rotation: oldOut * 1.8,
            alpha: 1 - oldOut,
          });
        }
        const newIn = easeOutBack(clamp((t - 0.36) / 0.42, 0, 1));
        drawPictureBookCat(ctx, {
          x: lerp(-70, cx, newIn),
          y: baseCatY - Math.sin(clamp((t - 0.36) / 0.42, 0, 1) * Math.PI) * 44,
          scale: catScale,
          breed: toId,
          emotion: 'happy',
          sunglasses: this.state.accessories.sunglasses,
          scarf: this.state.accessories.scarf,
        });
      }
      // Rolling giant coral yarn ball + ribbon trail
      ctx.save();
      ctx.strokeStyle = '#ff6b42';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, baseCatY + 26);
      ctx.quadraticCurveTo(rollX * 0.5, baseCatY + 12 + Math.sin(t * 20) * 8, rollX, baseCatY + 16);
      ctx.stroke();
      ctx.translate(rollX, baseCatY + 8);
      ctx.rotate(t * 14);
      ctx.fillStyle = '#ff6b42';
      ctx.strokeStyle = '#242537';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffd580';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0.3, 2.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 13, 3.1, 5.6);
      ctx.stroke();
      ctx.restore();
    } else {
      // star_flash
      const swap = t >= 0.46;
      const enterScale = swap ? easeOutBack(clamp((t - 0.46) / 0.38, 0, 1)) : 1 - t * 0.35;
      drawPictureBookCat(ctx, {
        x: cx,
        y: baseCatY,
        scale: catScale,
        breed: swap ? toId : fromId,
        emotion: swap ? 'happy' : 'normal',
        sunglasses: swap ? this.state.accessories.sunglasses : false,
        scarf: swap ? this.state.accessories.scarf : false,
        scaleX: clamp(enterScale, 0.35, 1.25),
        scaleY: clamp(enterScale, 0.35, 1.25),
      });
      // Expanding golden ring + orbiting sparkles
      const ringAlpha = Math.sin(clamp(t, 0, 1) * Math.PI);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 195, 45, ${ringAlpha})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, baseCatY - 14, 24 + t * 118, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + t * 5.2;
        const r = 34 + Math.sin(t * Math.PI) * 86;
        ctx.globalAlpha = ringAlpha;
        ctx.fillText(i % 2 === 0 ? '✨' : '⭐', cx + Math.cos(a) * r, baseCatY - 16 + Math.sin(a) * r * 0.78);
      }
      ctx.restore();
    }

    if (t > 0.56) {
      drawComicBubble(
        ctx,
        clamp(cx, 110, w - 110),
        baseCatY - 84 * catScale,
        this.state.bubbleText,
        Math.min(280, w - 44),
        '#ffcf45',
      );
    }

    // Effect name badge placed cleanly at top-left so center drop VFX never collides
    ctx.save();
    const tagText = `${fxMeta.badge} · ${fxMeta.label}`;
    ctx.font = '900 12.5px "PingFang SC", system-ui, sans-serif';
    const tw = ctx.measureText(tagText).width + 22;
    ctx.fillStyle = '#ffcf45';
    ctx.strokeStyle = '#242537';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(14, 12, tw, 26, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#242537';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, 25, 25.5);
    ctx.restore();
  }
}

export { CONCRETE_SWITCH_EFFECTS };
