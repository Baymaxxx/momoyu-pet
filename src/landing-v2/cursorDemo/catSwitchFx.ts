// 浏览器「✨ 换猫特效」在线试玩舞台（100% 复用桌面端 KuroCatEngine + LiveCatAvatar + fx-packs/v1 真实高清 WebP 与 MP3 拟音）

import { KuroCatEngine } from '../../catEngine';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from '../../catSkins';
import { catAudio } from '../../audio';
import { FxAtlasPlayer } from '../../fxAtlas/fxAtlasPlayer';
import { HandoverComedyPlayer } from '../../fxAtlas/handoverComedyGags';
import type { HandoverGagId } from '../../fxAtlas/types';
import { LiveCatAvatarScope } from '../../social/liveCatAvatar';
import { drawAccessories2D } from '../../wardrobeAccessories';
import { createEmptyLoadout, type AccessoryLoadout } from '../../wardrobeTypes';
import { trackDemoAction } from '../../analytics/webAnalytics';
import {
  CONCRETE_SWITCH_EFFECTS,
  SWITCH_CATS,
  SWITCH_EFFECT_OPTIONS,
  createSwitchFxState,
  cycleSwitchKeyboardTheme,
  finishSwitchFx,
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
  getLandingFxCache,
  loadLandingFxCatalog,
  prewarmLandingFxPacks,
} from './fxRuntime';
import type { CursorSoundPlayer } from './audio';

export interface CatSwitchFxControllerOptions {
  initialCatId?: string;
  sound: CursorSoundPlayer;
  getVolume: () => number;
  onUnlockSound: () => void;
  onSyncCursorAnimal: (animalId: string) => void;
}

function getSkinById(id: string): CatSkinConfig {
  return DEFAULT_BUILTIN_CATS.find((c) => c.id === id) ?? DEFAULT_BUILTIN_CATS[0];
}

export class CatSwitchFxController {
  private readonly root: HTMLElement;
  private readonly opts: CatSwitchFxControllerOptions;
  private readonly state: SwitchFxState;

  private readonly stageWrap: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly statusTextEl: HTMLElement;
  private readonly effectHintEl: HTMLElement;
  private readonly catalogMetaEl: HTMLElement;
  private readonly syncBadgeEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly fxBadgeEl: HTMLElement;
  private readonly loadingBadgeEl: HTMLElement;
  private readonly bubbleEl: HTMLElement;
  private readonly namePillEl: HTMLElement;

  private readonly fxCache = getLandingFxCache();
  private readonly fxPlayer: FxAtlasPlayer;
  private readonly comedyPlayer: HandoverComedyPlayer;
  private readonly avatarScope = new LiveCatAvatarScope();

  private engine: KuroCatEngine | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private active = false;
  private mounted = false;
  private playSeq = 0;
  private accPopStartMs = -1;
  private sfxMuted = false;
  private catalogPackCount = 0;
  private lastPlaybackMode: 'idle' | 'comedy_webp' | 'atlas_49f' | 'engine_duel' = 'idle';
  private lastLoadedFxFiles: string[] = [];
  private keyReleases = new Map<number, number>();
  private shakeTimer = 0;
  private bubbleHideTimer = 0;
  private hasAutoPreviewed = false;
  private hasUserInteracted = false;

  constructor(container: HTMLElement, opts: CatSwitchFxControllerOptions) {
    this.root = container;
    this.opts = opts;
    this.state = createSwitchFxState(opts.initialCatId ?? 'black');

    this.fxPlayer = new FxAtlasPlayer({ cache: this.fxCache });
    this.comedyPlayer = new HandoverComedyPlayer({ cache: this.fxCache });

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
            <span class="cd-switch-sync-badge" id="cd-switch-sync-badge">已同步主角猫</span>
            <button type="button" class="cd-reset-btn" id="cd-switch-mute" aria-pressed="false" title="换猫特效拟音开关">🔊 音效开</button>
            <button type="button" class="cd-roam-btn is-active" id="cd-switch-replay">🎲 随机换猫大招</button>
          </div>
        </div>

        <div class="cd-switch-stage-wrap cd-authentic-stage" id="cd-switch-stage" aria-label="摸摸鱼桌面同款真实换猫特效舞台">
          <div class="cd-authentic-backdrop" aria-hidden="true">
            <div class="cd-authentic-sunbeam"></div>
            <div class="cd-authentic-desk"></div>
          </div>

          <div class="cd-authentic-canvas-box">
            <canvas id="cd-switch-canvas" class="cd-authentic-canvas"></canvas>
          </div>

          <div class="cd-fx-live-badge" id="cd-switch-fx-badge" hidden></div>
          <div class="cd-fx-loading-pill" id="cd-switch-loading" hidden>
            <span class="cd-fx-spinner" aria-hidden="true"></span>
            <span>换猫大招准备中…</span>
          </div>

          <div class="cd-authentic-bubble" id="cd-switch-bubble" role="status"></div>
          <div class="cd-authentic-nameplate" id="cd-switch-nameplate"></div>

          <div class="cd-stage-tip" id="cd-switch-hint">
            点下方真猫头像切换并触发桌面同款大招 · 也能敲键盘或摸猫头
          </div>
        </div>
      </div>

      <div class="cd-switch-controls">
        <div class="cd-switch-row">
          <div class="cd-switch-row-head">
            <span class="cd-visit-group-label">换一只真猫</span>
            <small class="cd-switch-row-sub">三猫与大橘同步联动全页 3D 贴纸小猫</small>
          </div>
          <div class="cd-switch-cats" role="radiogroup" aria-label="选择要切换的真实猫咪">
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
                ${c.isOfficialTrio ? '<span class="cd-cat-trio-tag">三猫</span>' : ''}
                <span class="cd-live-avatar-slot" data-switch-avatar="${c.id}" aria-hidden="true"></span>
                <span class="cd-switch-cat-copy">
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
              <strong>桌面真实换猫大招</strong>
              <small id="cd-switch-catalog-meta">桌面同款 4 套换猫剧场 · 搭配真实拟音</small>
            </div>
            <div class="cd-switch-fx-pills" role="radiogroup" aria-label="选择真实桌面换猫特效">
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
            <div class="cd-switch-fx-desc" id="cd-switch-fx-desc"></div>
          </div>

          <div class="cd-switch-style-card">
            <div class="cd-switch-card-head">
              <strong>真实配饰 & 桌角姿态</strong>
              <small>墨镜、耳机、围巾与机械键盘随心换</small>
            </div>
            <div class="cd-switch-style-pills">
              <button type="button" class="cd-pill-btn" data-switch-acc="sunglasses" aria-pressed="false">🕶️ 墨镜</button>
              <button type="button" class="cd-pill-btn" data-switch-acc="headphones" aria-pressed="false">🎧 耳机</button>
              <button type="button" class="cd-pill-btn" data-switch-acc="scarf" aria-pressed="false">🧣 围巾</button>
              <button type="button" class="cd-pill-btn" id="cd-switch-kb-theme">⌨️ 奶油白键盘</button>
              <button type="button" class="cd-pill-btn is-active" data-switch-pose="normal" aria-pressed="true">🐾 在岗</button>
              <button type="button" class="cd-pill-btn" data-switch-pose="nap" aria-pressed="false">💤 打盹</button>
              <button type="button" class="cd-pill-btn" data-switch-pose="peek" aria-pressed="false">👀 贴边探头</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.stageWrap = this.root.querySelector<HTMLElement>('#cd-switch-stage')!;
    this.canvas = this.root.querySelector<HTMLCanvasElement>('#cd-switch-canvas')!;
    this.statusTextEl = this.root.querySelector<HTMLElement>('#cd-switch-status')!;
    this.effectHintEl = this.root.querySelector<HTMLElement>('#cd-switch-fx-desc')!;
    this.catalogMetaEl = this.root.querySelector<HTMLElement>('#cd-switch-catalog-meta')!;
    this.syncBadgeEl = this.root.querySelector<HTMLElement>('#cd-switch-sync-badge')!;
    this.muteBtn = this.root.querySelector<HTMLButtonElement>('#cd-switch-mute')!;
    this.fxBadgeEl = this.root.querySelector<HTMLElement>('#cd-switch-fx-badge')!;
    this.loadingBadgeEl = this.root.querySelector<HTMLElement>('#cd-switch-loading')!;
    this.bubbleEl = this.root.querySelector<HTMLElement>('#cd-switch-bubble')!;
    this.namePillEl = this.root.querySelector<HTMLElement>('#cd-switch-nameplate')!;

    this.bindEvents();
    this.syncUi();
  }

  public prepareMount(): void {
    this.ensureMounted();
    prewarmLandingFxPacks();
    void this.ensureCatalogReady();
  }

  public setActive(next: boolean): void {
    this.active = next;
    if (next) {
      this.ensureMounted();
      this.engine?.resize();
      this.engine?.start();
      prewarmLandingFxPacks();
      void this.ensureCatalogReady();
    } else {
      this.fxPlayer.stopAllAudio();
      this.comedyPlayer.stopAllAudio();
      this.engine?.stop();
    }
  }

  public triggerAutoPreview(): boolean {
    if (this.hasAutoPreviewed || this.hasUserInteracted) return false;
    this.hasAutoPreviewed = true;
    this.ensureMounted();
    const targetCat = this.state.currentCatId === 'calico' ? 'black' : 'calico';
    const res = triggerCatSwitch(this.state, targetCat, 'box_shove');
    this.syncUi();
    void this.playRealSwitchFx(res.fromCatId, res.toCatId, 'box_shove', {
      forceMuted: true,
      trackKind: 'auto_preview',
    });
    return true;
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
    this.state.bubbleText = meta.greetLine;
    this.state.statusText = `${meta.name}在岗 · 点任意小猫触发真实换猫动画`;
    if (this.engine) {
      this.applyStandingCat(this.state.currentCatId);
    }
    this.syncUi();
  }

  public switchTo(
    targetCatId?: string,
    explicitEffect?: SwitchEffectPref,
    opts?: { trackKind?: 'switch_cat' | 'fx_play' | 'random_fx' | null; forceMuted?: boolean },
  ): ConcreteSwitchEffectId {
    this.hasUserInteracted = true;
    this.opts.onUnlockSound();
    this.ensureMounted();
    const res = triggerCatSwitch(this.state, targetCatId, explicitEffect);
    if (res.cursorAnimalId) {
      this.opts.onSyncCursorAnimal(res.cursorAnimalId);
    }
    this.syncUi();
    void this.playRealSwitchFx(res.fromCatId, res.toCatId, res.effectId, {
      forceMuted: opts?.forceMuted,
      trackKind: opts?.trackKind ?? 'switch_cat',
    });
    return res.effectId;
  }

  public setEffectPref(pref: SwitchEffectPref): void {
    setSwitchEffectPref(this.state, pref);
    this.syncUi();
  }

  public toggleAccessory(slot: SwitchAccessorySlot): boolean {
    this.hasUserInteracted = true;
    this.opts.onUnlockSound();
    this.ensureMounted();
    const next = toggleSwitchAccessory(this.state, slot);
    this.applyAccessoriesToEngine();
    if (!this.isEffectMuted()) {
      void this.opts.sound.play('meow', {
        volume: Math.max(0.2, this.opts.getVolume() / 100),
        pitch: 1.08,
      });
    }
    trackDemoAction('switch', 'acc_toggle', { slot, on: next });
    this.flashBubble(this.state.bubbleText, 2400);
    this.syncUi();
    return next;
  }

  public setPoseMode(mode: SwitchPoseMode): SwitchPoseMode {
    this.hasUserInteracted = true;
    this.opts.onUnlockSound();
    this.ensureMounted();
    const next = setSwitchPoseMode(this.state, mode);
    this.applyPoseToEngine(next);
    if (!this.isEffectMuted()) {
      void this.opts.sound.play(next === 'nap' ? 'purr' : 'meow', {
        volume: Math.max(0.22, this.opts.getVolume() / 100),
      });
    }
    trackDemoAction('switch', 'pose_change', { pose: next });
    this.flashBubble(this.state.bubbleText, 2600);
    this.syncUi();
    return next;
  }

  public seekComedyForPreview(sec: number | null): void {
    this.comedyPlayer.seekTo(sec);
  }

  public getStateSummary() {
    const comedySnap = this.comedyPlayer.getSnapshot();
    const atlasSlots = this.fxPlayer.getActiveSlots();
    return {
      currentCatId: this.state.currentCatId,
      fromCatId: this.state.fromCatId,
      toCatId: this.state.toCatId,
      effectPref: this.state.effectPref,
      activeEffectId: this.state.activeEffectId,
      animating: this.state.animating,
      loadingFx: this.state.loadingFx,
      progress: this.state.progress,
      switchCount: this.state.switchCount,
      accessories: { ...this.state.accessories },
      keyboardTheme: this.state.keyboardTheme,
      poseMode: this.state.poseMode,
      engineReady: Boolean(this.engine),
      active: this.active,
      autoPreviewed: this.hasAutoPreviewed,
      catalogPackCount: this.catalogPackCount,
      lastPlaybackMode: this.lastPlaybackMode,
      lastLoadedFxFiles: [...this.lastLoadedFxFiles],
      comedyActive: comedySnap.active,
      comedyPhase: comedySnap.phase,
      activeAtlasSlots: atlasSlots.map((s) => ({
        packId: s.packId,
        frameIndex: s.frameIndex,
        frameCount: s.frameCount,
      })),
    };
  }

  public stepAndRender(dt: number, _dpr: number): void {
    if (!this.active) return;
    if (!this.mounted) {
      this.ensureMounted();
      this.engine?.start();
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) {
        this.stageWrap.classList.remove('is-fx-shaking');
      }
    }

    // Keep state progress synced with real players (or fallback timer if offline)
    if (this.state.animating) {
      const comedySnap = this.comedyPlayer.getSnapshot();
      const atlasSnap = this.fxPlayer.getSnapshot('handover');
      if (comedySnap.active) {
        this.state.progress = comedySnap.progress01;
        this.state.elapsedMs = comedySnap.elapsedSec * 1000;
        if (comedySnap.isHitStop) {
          this.triggerStageShake(0.24);
        }
      } else if (atlasSnap && !atlasSnap.finished) {
        this.state.progress = atlasSnap.progress01;
        if (atlasSnap.isHitStopped) {
          this.triggerStageShake(0.2);
        }
      } else if (!this.state.loadingFx && !this.engine?.isHandoverDuelActive()) {
        const wasAnimating = this.state.animating;
        stepSwitchFx(this.state, dt * 1000);
        if (wasAnimating && !this.state.animating) {
          this.syncUi();
        }
      }
    }
  }

  private ensureMounted(): void {
    if (this.mounted) return;
    this.mounted = true;

    const engine = new KuroCatEngine(this.canvas, {
      embedded: false,
      allowDeepSleepFreeze: false,
    });
    engine.setKeyboardConfig('65', 'viewer', true);
    engine.setMechanical65Theme(this.state.keyboardTheme);
    engine.setMouseVisible(true);
    engine.showKeyBubbles = false;
    engine.setEyeGazeMode('window');
    this.updateEngineScale(engine);

    engine.onRenderFxBehindKeyboard = (ctx, logicalW, logicalH) => {
      const nowMs = performance.now();
      this.fxPlayer.step(nowMs);
      this.comedyPlayer.step(nowMs);
      this.fxPlayer.renderLayer(ctx, 'behind-kb', logicalW, logicalH);
    };

    engine.onRenderFxFrontKeyboard = (ctx, logicalW, logicalH) => {
      this.fxPlayer.renderLayer(ctx, 'front-kb', logicalW, logicalH);
      this.comedyPlayer.render(ctx, logicalW, logicalH);
    };

    engine.onAfterRender = () => {
      if (!this.state.accessories.scarf) return;
      if (engine.isHandoverDuelActive() || engine.isFxAtlasHostHidden()) return;
      const ctx = this.canvas.getContext('2d');
      if (!ctx) return;
      const nowMs = performance.now();
      const loadout: AccessoryLoadout = {
        ...createEmptyLoadout(),
        neck: 'winter-scarf',
      };
      if (this.accPopStartMs > 0) {
        const t = Math.max(0, Math.min(1, (nowMs - this.accPopStartMs) / 320));
        if (t >= 1) {
          this.accPopStartMs = -1;
        } else {
          const c1 = 1.70158;
          const c3 = c1 + 1;
          const popScale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
          const cx = this.canvas.width * 0.5;
          const cy = this.canvas.height * 0.36;
          ctx.save();
          ctx.globalAlpha = Math.min(1, t * 1.4);
          ctx.translate(cx, cy);
          ctx.scale(popScale, popScale);
          ctx.translate(-cx, -cy);
          drawAccessories2D(ctx, engine, loadout, nowMs / 1000, false, false);
          ctx.restore();
          return;
        }
      }
      drawAccessories2D(ctx, engine, loadout, nowMs / 1000, false, false);
    };

    this.engine = engine;
    this.applyStandingCat(this.state.currentCatId);
    this.applyAccessoriesToEngine();
    this.applyPoseToEngine(this.state.poseMode);
    this.mountLiveAvatars();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.engine) return;
        this.updateEngineScale(this.engine);
        this.engine.resize();
      });
      this.resizeObserver.observe(this.stageWrap);
    }

    void this.ensureCatalogReady();
  }

  private updateEngineScale(engine: KuroCatEngine): void {
    const w = this.stageWrap.clientWidth || 640;
    engine.setRenderScale(w < 520 ? 1.04 : 1.12);
  }

  private mountLiveAvatars(): void {
    this.avatarScope.disposeAll();
    const slots = this.root.querySelectorAll<HTMLElement>('[data-switch-avatar]');
    const compact = window.innerWidth < 520;
    const sizeCss = compact ? 42 : 48;
    for (const slot of slots) {
      const breedId = slot.dataset.switchAvatar || 'black';
      const btn = slot.closest<HTMLElement>('button');
      this.avatarScope.mount(slot, {
        breedId,
        sizeCss,
        framing: 'head',
        interactive: true,
        interactionTarget: btn,
      });
    }
  }

  private async ensureCatalogReady(): Promise<void> {
    const catalog = await loadLandingFxCatalog(4500);
    if (catalog) {
      this.catalogPackCount = catalog.packs.length;
      this.catalogMetaEl.textContent = '桌面同款 4 套换猫剧场 · 搭配真实拟音';
    } else {
      this.catalogMetaEl.textContent = '离线模式 · 使用内置桌面换猫演练';
    }
  }

  private isEffectMuted(): boolean {
    return this.sfxMuted || this.opts.sound.isMuted;
  }

  private applyStandingCat(catId: string): void {
    if (!this.engine) return;
    const skin = getSkinById(catId);
    this.engine.setCatAppearance(catId, skin);
  }

  private applyAccessoriesToEngine(): void {
    if (!this.engine) return;
    this.engine.setSunglassesVisible(this.state.accessories.sunglasses);
    this.engine.setHeadphones(this.state.accessories.headphones);
  }

  private applyPoseToEngine(mode: SwitchPoseMode): void {
    if (!this.engine) return;
    if (mode === 'peek') {
      this.engine.triggerWakeDemo();
      this.engine.setPeekEdge('left');
    } else if (mode === 'nap') {
      this.engine.setPeekEdge('none');
      this.engine.triggerSleepDemo();
    } else {
      this.engine.setPeekEdge('none');
      this.engine.triggerWakeDemo();
    }
  }

  private triggerStageShake(sec: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, sec);
    this.stageWrap.classList.add('is-fx-shaking');
  }

  private flashBubble(text: string, durationMs = 2800): void {
    this.state.bubbleText = text;
    this.bubbleEl.textContent = text;
    this.bubbleEl.classList.remove('is-pop');
    void this.bubbleEl.offsetWidth;
    this.bubbleEl.classList.add('is-pop');
    window.clearTimeout(this.bubbleHideTimer);
    this.bubbleHideTimer = window.setTimeout(() => {
      this.bubbleEl.classList.remove('is-pop');
    }, durationMs);
  }

  private async playRealSwitchFx(
    fromCatId: string,
    toCatId: string,
    effectId: ConcreteSwitchEffectId,
    playOpts?: {
      forceMuted?: boolean;
      trackKind?: 'switch_cat' | 'fx_play' | 'random_fx' | 'auto_preview' | null;
    },
  ): Promise<void> {
    const seq = ++this.playSeq;
    const engine = this.engine;
    if (!engine) return;

    this.fxPlayer.stop('handover');
    this.comedyPlayer.stop();
    engine.cancelHandoverDuel();
    engine.setPeekEdge('none');
    engine.triggerWakeDemo();

    const effectMeta = getSwitchEffectMeta(effectId);
    const fromSkin = getSkinById(fromCatId);
    const toSkin = getSkinById(toCatId);
    const vol = Math.max(0.32, Math.min(1, this.opts.getVolume() / 100));
    const muted = Boolean(playOpts?.forceMuted) || this.isEffectMuted();
    const trackKind = playOpts?.trackKind ?? null;
    const reportPlayback = (mode: 'comedy_webp' | 'atlas_49f' | 'engine_duel') => {
      if (!trackKind) return;
      if (trackKind === 'auto_preview') {
        trackDemoAction(
          'switch',
          'auto_preview',
          { fx: effectId, mode, auto: true },
          { countAsInteraction: false },
        );
      } else {
        trackDemoAction('switch', trackKind, { cat: toCatId, fx: effectId, mode });
      }
    };

    this.state.loadingFx = true;
    this.fxBadgeEl.textContent = `${effectMeta.shortLabel} · ${effectMeta.badge}`;
    this.fxBadgeEl.hidden = false;
    this.loadingBadgeEl.hidden = false;
    this.syncUi();

    // Ensure real standing cat is ready underneath for zero-seam landing
    this.applyStandingCat(toCatId);
    this.applyAccessoriesToEngine();

    const onLandingComplete = () => {
      if (seq !== this.playSeq) return;
      engine.setFxAtlasHandoverActive(false);
      this.accPopStartMs = performance.now();
      engine.triggerHappyDemo(1500);
      finishSwitchFx(this.state);
      this.fxBadgeEl.hidden = true;
      this.loadingBadgeEl.hidden = true;
      this.flashBubble(effectMeta.enterBubble, 3200);
      if (!muted && !this.isEffectMuted()) {
        void this.opts.sound.play('meow', {
          volume: Math.max(0.22, this.opts.getVolume() / 100),
          pitch: 1.06,
        });
      }
      this.syncUi();
    };

    if (effectMeta.kind === 'comedy_gag') {
      const gagId: HandoverGagId = effectId === 'pancake_drop' ? 'pancake_drop' : 'box_shove';
      const started = await this.comedyPlayer.start({
        gagId,
        fromSkin,
        toSkin,
        sfxMuted: muted,
        sfxVolume: vol,
        timeoutMs: 6500,
        onReady: () => {
          if (seq !== this.playSeq) return;
          this.state.loadingFx = false;
          this.loadingBadgeEl.hidden = true;
          this.lastPlaybackMode = 'comedy_webp';
          this.lastLoadedFxFiles = [
            effectMeta.sfxFile,
            gagId === 'box_shove' ? 'assets/gag-box-kicking.atlas.webp' : `assets/gag-drop-pose-${toCatId}.webp`,
          ];
          reportPlayback('comedy_webp');
          engine.setFxAtlasHandoverActive(true);
          this.syncUi();
        },
        onComplete: onLandingComplete,
      });

      if (seq !== this.playSeq) return;
      if (started) return;
    } else if (effectMeta.kind === 'atlas_pack' && effectMeta.packId) {
      const catalog = await loadLandingFxCatalog(5000);
      if (seq !== this.playSeq) return;
      const pack = catalog?.packs.find((p) => p.packId === effectMeta.packId) ?? null;
      if (pack) {
        const bmpRes = await this.fxCache.loadPackBitmap(pack, {
          timeoutMs: 6500,
          slotKey: 'switch-handover',
        });
        if (seq !== this.playSeq) return;
        if (bmpRes.ok && bmpRes.bitmap) {
          this.state.loadingFx = false;
          this.loadingBadgeEl.hidden = true;
          this.lastPlaybackMode = 'atlas_49f';
          this.lastLoadedFxFiles = [pack.atlasFile, ...(pack.sfxFile ? [pack.sfxFile] : [])];
          reportPlayback('atlas_49f');
          engine.setFxAtlasHandoverActive(true);
          this.fxPlayer.play({
            slotId: 'handover',
            pack,
            bitmap: bmpRes.bitmap,
            sfxMuted: muted,
            sfxVolume: vol,
            fadeOutMs: 140,
            onComplete: onLandingComplete,
          });
          this.syncUi();
          return;
        }
      }
    }

    // Offline graceful fallback: use KuroCatEngine's native desktop handover duel (never stick figures!)
    if (seq !== this.playSeq) return;
    this.state.loadingFx = false;
    this.loadingBadgeEl.hidden = true;
    this.lastPlaybackMode = 'engine_duel';
    reportPlayback('engine_duel');
    engine.setFxAtlasHandoverActive(false);
    const emptyAcc = createEmptyLoadout();
    engine.startHandoverDuel({
      fromSkin,
      toSkin,
      fromAccessories: emptyAcc,
      toAccessories: emptyAcc,
      playSound: !muted,
      playbackRate: 1.5,
      onComplete: onLandingComplete,
    });
    this.syncUi();
  }

  private tapRealKey(vk: number): void {
    const engine = this.engine;
    if (!engine) return;
    engine.onKeyDown(vk, false, true);
    if (!this.isEffectMuted()) {
      catAudio.setMuted(false);
      catAudio.playKeyDown(vk);
    }
    const prev = this.keyReleases.get(vk);
    if (prev) window.clearTimeout(prev);
    this.keyReleases.set(
      vk,
      window.setTimeout(() => {
        engine.onKeyUp(vk);
        if (!this.isEffectMuted()) {
          catAudio.playKeyUp(vk);
        }
      }, 90),
    );
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.switchCat!;
        this.switchTo(target, undefined, { trackKind: 'switch_cat' });
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-fx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pref = btn.dataset.switchFx as SwitchEffectPref;
        this.setEffectPref(pref);
        if (pref !== 'random') {
          const meta = getSwitchEffectMeta(pref);
          if (meta.kind === 'atlas_pack' && meta.winnerCatId) {
            this.switchTo(undefined, pref, { trackKind: 'fx_play' });
          } else {
            this.switchTo(pickNextSwitchCatId(this.state.currentCatId), pref, { trackKind: 'fx_play' });
          }
        } else {
          this.switchTo(pickNextSwitchCatId(this.state.currentCatId), 'random', { trackKind: 'random_fx' });
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.toggleAccessory(btn.dataset.switchAcc as SwitchAccessorySlot);
      });
    });

    this.root.querySelector<HTMLButtonElement>('#cd-switch-kb-theme')?.addEventListener('click', () => {
      this.hasUserInteracted = true;
      this.opts.onUnlockSound();
      this.ensureMounted();
      const theme = cycleSwitchKeyboardTheme(this.state);
      this.engine?.setKeyboardConfig('65', 'viewer', theme !== 'dark');
      this.engine?.setMechanical65Theme(theme);
      trackDemoAction('switch', 'kb_theme', { theme });
      this.flashBubble(this.state.bubbleText, 2400);
      this.syncUi();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-switch-pose]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setPoseMode(btn.dataset.switchPose as SwitchPoseMode);
      });
    });

    this.muteBtn.addEventListener('click', () => {
      this.sfxMuted = !this.sfxMuted;
      if (this.sfxMuted) {
        this.fxPlayer.stopAllAudio();
        this.comedyPlayer.stopAllAudio();
      }
      this.syncUi();
    });

    this.root.querySelector<HTMLButtonElement>('#cd-switch-replay')?.addEventListener('click', () => {
      this.switchTo(pickNextSwitchCatId(this.state.currentCatId), undefined, { trackKind: 'random_fx' });
    });

    // Real KuroCatEngine eye gaze & interactive paw/pet response
    this.stageWrap.addEventListener('pointermove', (e) => {
      if (!this.engine || !this.active) return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      this.engine.onGlobalMouseMove(e.clientX / Math.max(1, window.innerWidth), e.clientY / Math.max(1, window.innerHeight));
      this.engine.onWindowCursor(
        (e.clientX - rect.left) / rect.width,
        (e.clientY - rect.top) / rect.height,
        this.engine.hitTestCatZoneAtClientPoint(e.clientX, e.clientY) !== null,
      );
    });

    this.stageWrap.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      this.opts.onUnlockSound();
      this.ensureMounted();
      if (!this.engine || this.state.animating) return;
      if (this.state.poseMode === 'nap') {
        this.setPoseMode('normal');
        return;
      }
      const keyHit = this.engine.hitTestKeyAtClientPoint(e.clientX, e.clientY);
      if (keyHit?.vkCodes?.[0]) {
        this.tapRealKey(keyHit.vkCodes[0]);
      } else {
        this.engine.onCatTapAtClientPoint(e.clientX, e.clientY);
        this.tapRealKey(Math.random() > 0.5 ? 70 : 74);
        if (!this.isEffectMuted()) {
          void this.opts.sound.play('meow', { volume: Math.max(0.2, this.opts.getVolume() / 100) });
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active || !this.engine || this.state.animating) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return;
      if (!/^(Key[A-Z]|Digit[0-9]|Space|Enter|Backspace)$/.test(e.code)) return;
      e.preventDefault();
      if (this.state.poseMode === 'nap') {
        this.setPoseMode('normal');
      }
      this.tapRealKey(e.keyCode || 32);
    });
  }

  private syncUi(): void {
    this.statusTextEl.textContent = this.state.statusText;
    const catMeta = getSwitchCatMeta(this.state.currentCatId);
    this.syncBadgeEl.textContent = catMeta.cursorAnimalId
      ? `已同步主角猫 · ${catMeta.name}`
      : `桌面端免费解锁 · ${catMeta.name}`;
    this.namePillEl.textContent = `${catMeta.name} · ${catMeta.subtitle}`;
    this.bubbleEl.textContent = this.state.bubbleText;
    this.bubbleEl.classList.toggle('is-hidden', this.state.animating && this.state.progress < 0.72);

    this.muteBtn.textContent = this.sfxMuted ? '🔇 静音' : '🔊 音效开';
    this.muteBtn.setAttribute('aria-pressed', String(this.sfxMuted));

    const optMeta = SWITCH_EFFECT_OPTIONS.find((o) => o.id === this.state.effectPref);
    this.effectHintEl.textContent = optMeta?.hint ?? '';

    const kbBtn = this.root.querySelector<HTMLButtonElement>('#cd-switch-kb-theme');
    if (kbBtn) {
      const kbLabel =
        this.state.keyboardTheme === 'matcha'
          ? '⌨️ 抹茶拿铁键盘'
          : this.state.keyboardTheme === 'dark'
            ? '⌨️ 胡桃黑键盘'
            : '⌨️ 奶油白键盘';
      kbBtn.textContent = kbLabel;
    }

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
}

export { CONCRETE_SWITCH_EFFECTS };
