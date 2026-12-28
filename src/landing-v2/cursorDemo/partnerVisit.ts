// 浏览器「🤝 搭子串门」真实桌面级双猫互动舞台
// 100% 复用桌面端 KuroCatEngine + GuestCatStage + FxAtlasPlayer + fx-packs/v1 真实 WebP/MP3 + LiveCatAvatar + BroadcastChannel 跨标签页彩蛋

import { KuroCatEngine } from '../../catEngine';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from '../../catSkins';
import { catAudio } from '../../audio';
import { FxAtlasPlayer } from '../../fxAtlas/fxAtlasPlayer';
import { GuestCatStage } from '../../social/guestCatStage';
import { LiveCatAvatarScope } from '../../social/liveCatAvatar';
import coffeePropUrl from '../../assets/atelier/props/coffee.webp';
import fishPropUrl from '../../assets/atelier/props/fish.webp';
import pawPropUrl from '../../assets/atelier/props/paw.webp';
import sticker01Url from '../../assets/stickers/ip-v2/01.webp';
import sticker02Url from '../../assets/stickers/ip-v2/02.webp';
import sticker03Url from '../../assets/stickers/ip-v2/03.webp';
import sticker04Url from '../../assets/stickers/ip-v2/04.webp';
import {
  VISIT_BREEDS,
  VISIT_QUICK_PHRASES,
  VISIT_SYNC_DURATION_MS,
  createPartnerVisitState,
  getVisitBreedMeta,
  hitSyncCombo,
  selectVisitPartner,
  sendVisitPhrase,
  setVisitHostBreed,
  slapMischiefCat,
  stepPartnerVisit,
  triggerVisitAction,
  type PartnerVisitAction,
  type PartnerVisitState,
} from './partnerVisitCore.js';
import {
  getLandingFxCache,
  loadLandingFxCatalog,
  prewarmLandingFxPacks,
} from './fxRuntime';
import { trackDemoAction } from '../../analytics/webAnalytics';
import type { CursorSoundPlayer } from './audio';

export interface PartnerVisitControllerOptions {
  initialHostBreed?: string;
  sound: CursorSoundPlayer;
  getVolume: () => number;
  onUnlockSound: () => void;
}

const PHRASE_STICKERS = [sticker01Url, sticker02Url, sticker03Url, sticker04Url];
const MISCHIEF_GIBBERISH = ['asdfgh!', 'qwerty!!', '喵喵喵?!', 'zxcvb!', 'jjjjj!'];
const SAMPLE_VKS = [65, 83, 68, 70, 74, 75, 76, 81, 87, 69, 82, 85, 73, 79, 32];
const CROSS_TAB_CHANNEL_NAME = 'momoyu-partner-visit-v1';

interface CrossTabMessage {
  tabId: string;
  type: 'hello' | 'welcome' | 'action' | 'phrase';
  breed?: string;
  action?: PartnerVisitAction;
  phraseId?: string;
}

function getSkinById(id: string): CatSkinConfig {
  return DEFAULT_BUILTIN_CATS.find((c) => c.id === id) ?? DEFAULT_BUILTIN_CATS[0];
}

export class PartnerVisitController {
  private readonly root: HTMLElement;
  private readonly opts: PartnerVisitControllerOptions;
  private readonly state: PartnerVisitState;

  private readonly stageEl: HTMLElement;
  private readonly hostPaneEl: HTMLElement;
  private readonly partnerPaneEl: HTMLElement;
  private readonly hostCanvas: HTMLCanvasElement;
  private readonly hostGuestCanvas: HTMLCanvasElement;
  private readonly partnerCanvas: HTMLCanvasElement;
  private readonly partnerGuestCanvas: HTMLCanvasElement;
  private readonly fxOverlayEl: HTMLElement;
  private readonly hostBubbleEl: HTMLElement;
  private readonly partnerBubbleEl: HTMLElement;
  private readonly pipBubbleEl: HTMLElement;
  private readonly pipAvatarSlot: HTMLElement;
  private readonly pipNameEl: HTMLElement;
  private readonly hostNameEl: HTMLElement;
  private readonly partnerNameEl: HTMLElement;
  private readonly statusTextEl: HTMLElement;
  private readonly statsEl: HTMLElement;
  private readonly peerBadgeEl: HTMLElement;
  private readonly mischiefBtn: HTMLButtonElement;
  private readonly syncBtn: HTMLButtonElement;
  private readonly mischiefAlertEl: HTMLElement;
  private readonly pkHudEl: HTMLElement;
  private readonly pkMyScoreEl: HTMLElement;
  private readonly pkPeerScoreEl: HTMLElement;
  private readonly pkTimerEl: HTMLElement;
  private readonly pkFillEl: HTMLElement;
  private readonly pkTapBtn: HTMLButtonElement;
  private readonly stageHintEl: HTMLElement;

  private readonly fxCache = getLandingFxCache();
  private readonly hostFxPlayer: FxAtlasPlayer;
  private readonly partnerFxPlayer: FxAtlasPlayer;
  private readonly avatarScope = new LiveCatAvatarScope();
  private readonly pipAvatarScope = new LiveCatAvatarScope();

  private hostEngine: KuroCatEngine | null = null;
  private partnerEngine: KuroCatEngine | null = null;
  private hostGuestStage: GuestCatStage | null = null;
  private partnerGuestStage: GuestCatStage | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private active = false;
  private mounted = false;
  private shakeTimer = 0;
  private mischiefTickAccum = 0;
  private lastPartnerSyncScore = 0;
  private wasSlapPeekBack = false;
  private wasSyncActive = false;
  private keyReleases = new Map<string, number>();
  private hasAutoPreviewed = false;
  private hasUserInteracted = false;
  private autoPreviewMuted = false;
  private crossTabTracked = false;

  private readonly tabId = `tab_${Math.random().toString(36).slice(2, 10)}`;
  private channel: BroadcastChannel | null = null;
  private peerTabCount = 0;
  private knownPeers = new Set<string>();

  constructor(container: HTMLElement, opts: PartnerVisitControllerOptions) {
    this.root = container;
    this.opts = opts;
    this.state = createPartnerVisitState(opts.initialHostBreed ?? 'black', 'calico');

    this.hostFxPlayer = new FxAtlasPlayer({ cache: this.fxCache });
    this.partnerFxPlayer = new FxAtlasPlayer({ cache: this.fxCache });

    this.root.innerHTML = `
      <div class="cd-stage-frame cd-visit-frame">
        <div class="cd-stage-bar">
          <div class="cd-stage-bar-left">
            <span class="cd-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <div class="cd-status-pill" role="status">
              <span class="cd-status-dot" aria-hidden="true"></span>
              <span id="cd-visit-status"></span>
            </div>
          </div>
          <div class="cd-stage-bar-actions">
            <span class="cd-visit-peer-badge" id="cd-visit-peer-badge" title="再开一个本页标签页，可体验同浏览器双窗口真实跨屏串门">
              💡 支持双标签页真跨屏
            </span>
            <span class="cd-visit-stats" id="cd-visit-stats">拍飞 0 · 冰美式 0 · 最高连击 0</span>
          </div>
        </div>

        <div class="cd-visit-stage-wrap cd-visit-dual-stage" id="cd-visit-stage" aria-label="摸摸鱼真实双猫跨屏串门互动舞台">
          <div class="cd-visit-pane is-host" id="cd-visit-host-pane">
            <div class="cd-visit-desk-bg is-warm" aria-hidden="true"></div>
            <span class="cd-visit-screen-pill is-host" id="cd-visit-host-screen-pill">我的桌角 · macOS</span>
            <div class="cd-visit-canvas-box">
              <canvas id="cd-visit-host-canvas" class="cd-visit-engine-canvas"></canvas>
              <canvas id="cd-visit-guest-canvas" class="cd-visit-guest-canvas hidden"></canvas>
            </div>
            <div class="cd-visit-away-tag" id="cd-visit-host-away" hidden>🐾 已跨屏去搭子桌面串门 →</div>
            <div class="cd-visit-bubble is-host" id="cd-visit-host-bubble"></div>
            <div class="cd-visit-nameplate" id="cd-visit-host-name"></div>

            <!-- Mobile sleek Picture-in-Picture partner window -->
            <div class="cd-visit-pip" id="cd-visit-pip" aria-label="搭子实时状态小窗">
              <div class="cd-visit-pip-head">
                <span class="cd-visit-pip-avatar" id="cd-visit-pip-avatar" aria-hidden="true"></span>
                <div class="cd-visit-pip-meta">
                  <b id="cd-visit-pip-name">花卷</b>
                  <small>Windows 搭子</small>
                </div>
              </div>
              <div class="cd-visit-pip-bubble" id="cd-visit-pip-bubble"></div>
            </div>

            <button type="button" class="cd-visit-slap-callout" id="cd-visit-slap-callout" hidden>
              💥 捣蛋中！点猫一爪拍飞
            </button>
          </div>

          <div class="cd-visit-portal-seam" aria-hidden="true">
            <span class="cd-visit-portal-icon">⇄</span>
          </div>

          <div class="cd-visit-pane is-partner" id="cd-visit-partner-pane">
            <div class="cd-visit-desk-bg is-sky" aria-hidden="true"></div>
            <span class="cd-visit-screen-pill is-partner" id="cd-visit-partner-screen-pill">搭子屏幕 · Windows</span>
            <div class="cd-visit-canvas-box">
              <canvas id="cd-visit-partner-canvas" class="cd-visit-engine-canvas"></canvas>
              <canvas id="cd-visit-partner-guest-canvas" class="cd-visit-guest-canvas hidden"></canvas>
            </div>
            <div class="cd-visit-away-tag" id="cd-visit-partner-away" hidden>← 🐾 已跳去你桌角串门！</div>
            <div class="cd-visit-bubble is-partner" id="cd-visit-partner-bubble"></div>
            <div class="cd-visit-nameplate" id="cd-visit-partner-name"></div>
          </div>

          <!-- Parabolic prop / sticker / burst flying layer -->
          <div class="cd-visit-fx-overlay" id="cd-visit-fx-overlay" aria-hidden="true"></div>

          <!-- 15s Dual-Cat PK HUD -->
          <div class="cd-visit-pk-hud" id="cd-visit-pk-hud" hidden>
            <div class="cd-visit-pk-row">
              <strong class="is-me" id="cd-visit-pk-me">你 0</strong>
              <span class="cd-visit-pk-clock" id="cd-visit-pk-timer">15.0s</span>
              <strong class="is-peer" id="cd-visit-pk-peer">搭子 0</strong>
            </div>
            <div class="cd-visit-pk-bar" aria-hidden="true">
              <div class="cd-visit-pk-fill" id="cd-visit-pk-fill" style="width:50%"></div>
            </div>
            <button type="button" class="cd-visit-pk-tap-btn" id="cd-visit-pk-tap">
              ⚡ 狂敲键盘或点这里连拍！
            </button>
          </div>

          <div class="cd-stage-tip" id="cd-visit-tip">
            敲任意键拍真键盘 · 点下方请串门、递冰美式、捣蛋拍飞或 15s 双猫狂打 PK
          </div>
        </div>
      </div>

      <div class="cd-visit-controls">
        <div class="cd-visit-top-strip">
          <div class="cd-visit-partners" role="radiogroup" aria-label="选择真实搭子小猫">
            <span class="cd-visit-group-label">选搭子猫</span>
            <div class="cd-visit-partner-pills">
              ${VISIT_BREEDS.map(
                (b) => `
                <button
                  type="button"
                  class="cd-visit-cat-pill${b.id === this.state.partnerBreed ? ' is-active' : ''}"
                  role="radio"
                  aria-checked="${b.id === this.state.partnerBreed ? 'true' : 'false'}"
                  data-visit-partner="${b.id}"
                >
                  <span class="cd-live-avatar-slot is-sm" data-visit-avatar="${b.id}" aria-hidden="true"></span>
                  <span class="cd-visit-cat-copy">
                    <b>${b.name}</b>
                    <small>${b.subtitle}</small>
                  </span>
                </button>`,
              ).join('')}
            </div>
          </div>

          <div class="cd-visit-phrases" aria-label="一键发送摸鱼暗号">
            <span class="cd-visit-group-label">摸鱼暗号</span>
            <div class="cd-visit-phrase-pills">
              ${VISIT_QUICK_PHRASES.map(
                (p) => `
                <button type="button" class="cd-pill-btn cd-phrase-btn" data-visit-phrase="${p.id}">
                  ${p.label}
                </button>`,
              ).join('')}
            </div>
          </div>
        </div>

        <div class="cd-visit-actions" aria-label="搭子串门真实互动玩法">
          <button type="button" class="cd-action-btn" data-visit-action="invite">🚪 请搭子串门</button>
          <button type="button" class="cd-action-btn" data-visit-action="dispatch">✈️ 派猫去串门</button>
          <button type="button" class="cd-action-btn" data-visit-action="coffee">
            <img src="${coffeePropUrl}" alt="" class="cd-action-prop-icon" width="18" height="18" />
            <span>递冰美式</span>
          </button>
          <button type="button" class="cd-action-btn" data-visit-action="treat">
            <img src="${fishPropUrl}" alt="" class="cd-action-prop-icon" width="18" height="18" />
            <span>投喂猫条</span>
          </button>
          <button type="button" class="cd-action-btn is-mischief" id="cd-visit-mischief-btn" data-visit-action="mischief">😈 捣蛋抢键盘</button>
          <button type="button" class="cd-action-btn is-gold" id="cd-visit-sync-btn" data-visit-action="sync">⚡ 15s 双猫狂打</button>
        </div>
      </div>
    `;

    this.stageEl = this.root.querySelector<HTMLElement>('#cd-visit-stage')!;
    this.hostPaneEl = this.root.querySelector<HTMLElement>('#cd-visit-host-pane')!;
    this.partnerPaneEl = this.root.querySelector<HTMLElement>('#cd-visit-partner-pane')!;
    this.hostCanvas = this.root.querySelector<HTMLCanvasElement>('#cd-visit-host-canvas')!;
    this.hostGuestCanvas = this.root.querySelector<HTMLCanvasElement>('#cd-visit-guest-canvas')!;
    this.partnerCanvas = this.root.querySelector<HTMLCanvasElement>('#cd-visit-partner-canvas')!;
    this.partnerGuestCanvas = this.root.querySelector<HTMLCanvasElement>('#cd-visit-partner-guest-canvas')!;
    this.fxOverlayEl = this.root.querySelector<HTMLElement>('#cd-visit-fx-overlay')!;
    this.hostBubbleEl = this.root.querySelector<HTMLElement>('#cd-visit-host-bubble')!;
    this.partnerBubbleEl = this.root.querySelector<HTMLElement>('#cd-visit-partner-bubble')!;
    this.pipBubbleEl = this.root.querySelector<HTMLElement>('#cd-visit-pip-bubble')!;
    this.pipAvatarSlot = this.root.querySelector<HTMLElement>('#cd-visit-pip-avatar')!;
    this.pipNameEl = this.root.querySelector<HTMLElement>('#cd-visit-pip-name')!;
    this.hostNameEl = this.root.querySelector<HTMLElement>('#cd-visit-host-name')!;
    this.partnerNameEl = this.root.querySelector<HTMLElement>('#cd-visit-partner-name')!;
    this.statusTextEl = this.root.querySelector<HTMLElement>('#cd-visit-status')!;
    this.statsEl = this.root.querySelector<HTMLElement>('#cd-visit-stats')!;
    this.peerBadgeEl = this.root.querySelector<HTMLElement>('#cd-visit-peer-badge')!;
    this.mischiefBtn = this.root.querySelector<HTMLButtonElement>('#cd-visit-mischief-btn')!;
    this.syncBtn = this.root.querySelector<HTMLButtonElement>('#cd-visit-sync-btn')!;
    this.mischiefAlertEl = this.root.querySelector<HTMLElement>('#cd-visit-slap-callout')!;
    this.pkHudEl = this.root.querySelector<HTMLElement>('#cd-visit-pk-hud')!;
    this.pkMyScoreEl = this.root.querySelector<HTMLElement>('#cd-visit-pk-me')!;
    this.pkPeerScoreEl = this.root.querySelector<HTMLElement>('#cd-visit-pk-peer')!;
    this.pkTimerEl = this.root.querySelector<HTMLElement>('#cd-visit-pk-timer')!;
    this.pkFillEl = this.root.querySelector<HTMLElement>('#cd-visit-pk-fill')!;
    this.pkTapBtn = this.root.querySelector<HTMLButtonElement>('#cd-visit-pk-tap')!;
    this.stageHintEl = this.root.querySelector<HTMLElement>('#cd-visit-tip')!;

    this.initBroadcastChannel();
    this.bindEvents();
    this.syncUi();
  }

  public prepareMount(): void {
    this.ensureMounted();
    prewarmLandingFxPacks();
    void loadLandingFxCatalog(4500);
  }

  public setActive(next: boolean): void {
    this.active = next;
    if (next) {
      this.ensureMounted();
      this.resizeEngines();
      this.hostEngine?.start();
      if (this.isWideDualLayout()) {
        this.partnerEngine?.start();
      }
      prewarmLandingFxPacks();
      void loadLandingFxCatalog(4500);
    } else {
      this.hostFxPlayer.stopAllAudio();
      this.partnerFxPlayer.stopAllAudio();
      this.hostEngine?.stop();
      this.partnerEngine?.stop();
    }
  }

  public triggerAutoPreview(): boolean {
    if (this.hasAutoPreviewed || this.hasUserInteracted) return false;
    this.hasAutoPreviewed = true;
    this.autoPreviewMuted = true;
    this.triggerAction('mischief', false, { autoPreview: true });
    trackDemoAction(
      'visit',
      'auto_preview',
      { detail: 'mischief', cat: this.state.partnerBreed, auto: true },
      { countAsInteraction: false },
    );
    return true;
  }

  public syncHostBreed(breedId: string): void {
    setVisitHostBreed(this.state, breedId);
    this.applyBreedsToEngines();
    this.syncUi();
  }

  public getStateSummary() {
    return {
      hostBreed: this.state.hostBreed,
      partnerBreed: this.state.partnerBreed,
      mode: this.state.mode,
      direction: this.state.direction,
      mischiefActive: this.state.mischiefActive,
      slapPeekBack: this.state.slapPeekBack,
      slapCount: this.state.slapCount,
      coffeeCount: this.state.coffeeCount,
      treatCount: this.state.treatCount,
      visitCount: this.state.visitCount,
      phraseCount: this.state.phraseCount,
      syncActive: this.state.syncActive,
      syncCombo: this.state.syncCombo,
      syncBestCombo: this.state.syncBestCombo,
      partnerSyncScore: this.state.partnerSyncScore,
      syncWinner: this.state.syncWinner,
      engineReady: Boolean(this.hostEngine),
      active: this.active,
      autoPreviewed: this.hasAutoPreviewed,
      guestStageActive: Boolean(this.hostGuestStage?.isActive()),
      peerTabCount: this.peerTabCount,
      activeFxSlots: this.hostFxPlayer.getActiveSlots().map((s) => s.packId),
    };
  }

  public sendPhrase(phraseId: string, fromPeer = false): void {
    if (!fromPeer) {
      this.hasUserInteracted = true;
      this.autoPreviewMuted = false;
    }
    this.opts.onUnlockSound();
    this.ensureMounted();
    const phrase = sendVisitPhrase(this.state, phraseId);
    const stickerUrl = PHRASE_STICKERS[phrase.stickerSlot % PHRASE_STICKERS.length];
    this.launchFlyingProp(stickerUrl, 'left-to-right', 48);
    if (phrase.reaction === 'cross') {
      this.hostEngine?.triggerCrossDemo();
      this.partnerEngine?.triggerCrossDemo();
      this.tapEngineKey(this.partnerEngine, 'partner', 74, true);
    } else {
      this.hostEngine?.triggerHappyDemo(1800);
      this.partnerEngine?.triggerHappyDemo(1800);
    }
    if (!this.opts.sound.isMuted && !this.autoPreviewMuted) {
      void this.opts.sound.play(phrase.reaction === 'chin' ? 'purr' : 'meow', {
        volume: Math.max(0.22, this.opts.getVolume() / 100),
        pitch: 1.08,
      });
    }
    if (!fromPeer) {
      trackDemoAction('visit', 'phrase', { phrase: phrase.id });
      this.postPeerMessage({ type: 'phrase', phraseId: phrase.id, breed: this.state.hostBreed });
    }
    this.syncUi();
  }

  public triggerAction(
    action: PartnerVisitAction,
    fromPeer = false,
    opts?: { autoPreview?: boolean },
  ): void {
    const isAutoPreview = Boolean(opts?.autoPreview);
    if (!fromPeer && !isAutoPreview) {
      this.hasUserInteracted = true;
      this.autoPreviewMuted = false;
    }
    if (!isAutoPreview) {
      this.opts.onUnlockSound();
    }
    this.ensureMounted();

    if (action === 'mischief' && this.state.mischiefActive && !isAutoPreview) {
      this.slapMischief();
      return;
    }
    if (action === 'sync' && this.state.syncActive) {
      this.hitSync();
      return;
    }

    this.hostEngine?.stopTreatMode();
    this.partnerEngine?.stopTreatMode();
    this.hostGuestStage?.clear();
    this.partnerGuestStage?.clear();

    triggerVisitAction(this.state, action);
    this.lastPartnerSyncScore = 0;
    this.wasSlapPeekBack = false;
    this.wasSyncActive = this.state.syncActive;

    const hostMeta = getVisitBreedMeta(this.state.hostBreed);
    const partnerMeta = getVisitBreedMeta(this.state.partnerBreed);
    const vol = Math.max(0.24, this.opts.getVolume() / 100);
    const muted = this.opts.sound.isMuted || this.autoPreviewMuted;

    if (action === 'invite') {
      this.hostGuestStage?.playVisit({
        kind: 'peek',
        sender: partnerMeta.name,
        breed: this.state.partnerBreed,
        direction: 'incoming',
        durationMs: 5000,
      });
      this.launchFlyingProp(pawPropUrl, 'right-to-left', 36);
      this.hostEngine?.triggerHappyDemo(1800);
      if (!muted) {
        void this.opts.sound.play('meow', { volume: vol, pitch: 1.14 });
      }
    } else if (action === 'dispatch') {
      if (this.isWideDualLayout() && this.partnerGuestStage) {
        this.partnerGuestStage.playVisit({
          kind: 'cat_stack',
          sender: hostMeta.name,
          breed: this.state.hostBreed,
          direction: 'incoming',
          durationMs: 5200,
        });
      } else {
        this.hostGuestStage?.playOutgoingMirrorVisit({
          kind: 'wave',
          targetName: partnerMeta.name,
          targetBreed: this.state.partnerBreed,
          durationMs: 5000,
        });
      }
      this.launchFlyingProp(pawPropUrl, 'left-to-right', 36);
      this.partnerEngine?.triggerHappyDemo(1800);
      if (!muted) {
        void this.opts.sound.play('meow', { volume: vol, pitch: 1.04 });
      }
    } else if (action === 'coffee') {
      this.launchFlyingProp(coffeePropUrl, 'right-to-left', 44);
      this.hostGuestStage?.playVisit({
        kind: 'coffee',
        sender: partnerMeta.name,
        breed: this.state.partnerBreed,
        direction: 'incoming',
        durationMs: 4800,
      });
      this.hostEngine?.triggerHappyDemo(2200);
      this.partnerEngine?.triggerHappyDemo(2200);
    } else if (action === 'treat') {
      this.launchFlyingProp(fishPropUrl, 'left-to-right', 44);
      this.hostGuestStage?.playVisit({
        kind: 'offer',
        sender: partnerMeta.name,
        breed: this.state.partnerBreed,
        direction: 'incoming',
        durationMs: 4800,
      });
      this.hostEngine?.startTreatMode('tuna');
      this.hostEngine?.setTreatAutoDemo(true);
      this.partnerEngine?.triggerHappyDemo(2000);
    } else if (action === 'mischief') {
      this.hostGuestStage?.playVisit({
        kind: 'mischief',
        sender: partnerMeta.name,
        breed: this.state.partnerBreed,
        direction: 'incoming',
        durationMs: 9500,
      });
      this.hostEngine?.triggerCrossDemo();
      this.spawnGibberishChip();
      this.triggerStageShake(0.2);
    } else if (action === 'sync') {
      this.hostGuestStage?.playVisit({
        kind: 'sync_typing',
        sender: partnerMeta.name,
        breed: this.state.partnerBreed,
        direction: 'incoming',
        durationMs: VISIT_SYNC_DURATION_MS,
      });
      this.tapEngineKey(this.hostEngine, 'host', 70, false);
      this.tapEngineKey(this.partnerEngine, 'partner', 74, true);
    }

    if (!fromPeer && !isAutoPreview) {
      trackDemoAction(
        'visit',
        action === 'sync' ? 'pk_start' : action,
        { cat: this.state.partnerBreed },
      );
      if (action !== 'sync') {
        this.postPeerMessage({ type: 'action', action, breed: this.state.hostBreed });
      }
    }
    this.syncUi();
  }

  public slapMischief(): boolean {
    this.hasUserInteracted = true;
    this.autoPreviewMuted = false;
    this.opts.onUnlockSound();
    this.ensureMounted();
    const res = slapMischiefCat(this.state);
    if (!res.hit) return false;

    this.triggerStageShake(0.32);
    const partnerMeta = getVisitBreedMeta(this.state.partnerBreed);

    // Trigger real desktop counter_slap (visit-slap-* + fx-prop-impact-pow + sfx_04_visit_paw_slap.mp3 + meteor parabola)
    this.hostGuestStage?.playVisit({
      kind: 'counter_slap',
      sender: partnerMeta.name,
      breed: this.state.partnerBreed,
      direction: 'incoming',
      durationMs: 1600,
    });
    this.hostEngine?.triggerHappyDemo(1800);
    this.partnerEngine?.triggerCrossDemo();
    this.spawnBurstBadge('POW!! 一爪拍飞!');
    if (!this.opts.sound.isMuted) {
      void this.opts.sound.play('meow', {
        volume: Math.max(0.26, this.opts.getVolume() / 100),
        pitch: 1.32,
      });
    }
    trackDemoAction('visit', 'slap', { cat: this.state.partnerBreed, count: res.slapCount });
    this.syncUi();
    return true;
  }

  public hitSync(vk?: number): number {
    this.opts.onUnlockSound();
    this.ensureMounted();
    const res = hitSyncCombo(this.state);
    this.wasSyncActive = true;
    const keyVk = vk ?? SAMPLE_VKS[res.combo % SAMPLE_VKS.length];
    this.tapEngineKey(this.hostEngine, 'host', keyVk, false);
    this.hostGuestStage?.notifyHostKeyTap();

    if (res.milestone) {
      this.triggerStageShake(0.14);
      this.spawnBurstBadge(`⚡ ${res.combo} 连击！`);
      this.launchFlyingProp(pawPropUrl, 'left-to-right', 32);
      if (!this.opts.sound.isMuted) {
        void this.opts.sound.play('meow', {
          volume: Math.max(0.22, this.opts.getVolume() / 100),
          pitch: 1.1,
        });
      }
    }
    this.syncUi();
    return res.combo;
  }

  public stepAndRender(dt: number, _dpr: number): void {
    if (!this.active) return;
    if (!this.mounted) {
      this.ensureMounted();
      this.hostEngine?.start();
      if (this.isWideDualLayout()) this.partnerEngine?.start();
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer <= 0) {
        this.stageEl.classList.remove('is-fx-shaking');
      }
    }

    const prevMode = this.state.mode;
    stepPartnerVisit(this.state, dt * 1000);

    // Partner AI cat physically slaps its real mechanical keyboard during 15s PK
    if (this.state.syncActive && this.state.partnerSyncScore > this.lastPartnerSyncScore) {
      this.lastPartnerSyncScore = this.state.partnerSyncScore;
      const vk = SAMPLE_VKS[(this.lastPartnerSyncScore * 3) % SAMPLE_VKS.length];
      this.tapEngineKey(this.partnerEngine, 'partner', vk, true);
    }

    // PK finish celebration: real fx-prop-fireworks + happy dance!
    if (this.wasSyncActive && !this.state.syncActive) {
      this.wasSyncActive = false;
      this.hostGuestStage?.playVisit({
        kind: 'fireworks',
        sender: getVisitBreedMeta(this.state.partnerBreed).name,
        breed: this.state.partnerBreed,
        direction: 'incoming',
        durationMs: 3800,
      });
      this.hostEngine?.triggerHappyDemo(2400);
      this.partnerEngine?.triggerHappyDemo(2400);
      this.spawnBurstBadge(
        this.state.syncWinner === 'host'
          ? `🏆 ${this.state.syncCombo}:${this.state.partnerSyncScore} 获胜！`
          : this.state.syncWinner === 'tie'
            ? `🤝 ${this.state.syncCombo}:${this.state.partnerSyncScore} 默契打平！`
            : `🔥 ${this.state.syncCombo}:${this.state.partnerSyncScore} 再战一局！`,
      );
      trackDemoAction('visit', 'pk_done', {
        score: this.state.syncCombo,
        peer: this.state.partnerSyncScore,
        winner: this.state.syncWinner || 'tie',
      });
      this.syncUi();
    }

    // Mischief chaotic gibberish bubbles & real keyboard slams
    if (this.state.mischiefActive) {
      this.mischiefTickAccum += dt;
      if (this.mischiefTickAccum >= 0.42) {
        this.mischiefTickAccum = 0;
        const vk = SAMPLE_VKS[Math.floor(Math.random() * SAMPLE_VKS.length)];
        this.tapEngineKey(this.hostEngine, 'host', vk, true);
        this.spawnGibberishChip();
      }
    } else {
      this.mischiefTickAccum = 0;
    }

    // Slapped sheepish peek-back cue
    if (this.state.slapPeekBack && !this.wasSlapPeekBack) {
      this.wasSlapPeekBack = true;
      this.hostGuestStage?.playVisit({
        kind: 'peek',
        sender: getVisitBreedMeta(this.state.partnerBreed).name,
        breed: this.state.partnerBreed,
        direction: 'incoming',
        durationMs: 2200,
      });
      this.syncUi();
    }

    if (prevMode !== this.state.mode) {
      if (this.state.mode === 'idle') {
        this.hostEngine?.stopTreatMode();
      }
      this.syncUi();
    } else if (this.state.syncActive) {
      this.syncLivePkHud();
    }
  }

  private isWideDualLayout(): boolean {
    return (this.stageEl.clientWidth || window.innerWidth) >= 720;
  }

  private ensureMounted(): void {
    if (this.mounted) return;
    this.mounted = true;

    const hostEngine = new KuroCatEngine(this.hostCanvas, {
      embedded: false,
      allowDeepSleepFreeze: false,
    });
    hostEngine.setKeyboardConfig('65', 'viewer', true);
    hostEngine.setMechanical65Theme('white');
    hostEngine.setMouseVisible(true);
    hostEngine.showKeyBubbles = false;
    hostEngine.setEyeGazeMode('window');

    hostEngine.onRenderFxBehindKeyboard = (ctx, logicalW, logicalH) => {
      this.hostFxPlayer.step(performance.now());
      this.hostFxPlayer.renderLayer(ctx, 'behind-kb', logicalW, logicalH);
    };
    hostEngine.onRenderFxFrontKeyboard = (ctx, logicalW, logicalH) => {
      this.hostFxPlayer.renderLayer(ctx, 'front-kb', logicalW, logicalH);
    };

    const hostGuestStage = new GuestCatStage(this.hostGuestCanvas, {
      fxAtlasPlayer: this.hostFxPlayer,
      fxAssetCache: this.fxCache,
      getHostBreed: () => this.state.hostBreed,
      getSkinByBreed: (id) => getSkinById(id),
      getHostHeadCrownAnchor: () => hostEngine.getHeadCrownCanvasAnchor(),
      setHostOverride: (override) => hostEngine.setFxAtlasHostOverrideActive(override),
      isMuted: () => this.opts.sound.isMuted || this.autoPreviewMuted,
      onKeySlap: (vk) => this.tapEngineKey(hostEngine, 'host', vk, true),
      onHostReaction: (reaction) => {
        if (reaction === 'cross') hostEngine.triggerCrossDemo();
        else hostEngine.triggerHappyDemo(1600);
      },
    });

    const partnerEngine = new KuroCatEngine(this.partnerCanvas, {
      embedded: false,
      allowDeepSleepFreeze: false,
    });
    partnerEngine.setKeyboardConfig('65', 'viewer', true);
    partnerEngine.setMechanical65Theme('matcha');
    partnerEngine.setMouseVisible(true);
    partnerEngine.showKeyBubbles = false;
    partnerEngine.setEyeGazeMode('window');

    partnerEngine.onRenderFxBehindKeyboard = (ctx, logicalW, logicalH) => {
      this.partnerFxPlayer.step(performance.now());
      this.partnerFxPlayer.renderLayer(ctx, 'behind-kb', logicalW, logicalH);
    };
    partnerEngine.onRenderFxFrontKeyboard = (ctx, logicalW, logicalH) => {
      this.partnerFxPlayer.renderLayer(ctx, 'front-kb', logicalW, logicalH);
    };

    const partnerGuestStage = new GuestCatStage(this.partnerGuestCanvas, {
      fxAtlasPlayer: this.partnerFxPlayer,
      fxAssetCache: this.fxCache,
      getHostBreed: () => this.state.partnerBreed,
      getSkinByBreed: (id) => getSkinById(id),
      getHostHeadCrownAnchor: () => partnerEngine.getHeadCrownCanvasAnchor(),
      setHostOverride: (override) => partnerEngine.setFxAtlasHostOverrideActive(override),
      isMuted: () => this.opts.sound.isMuted || this.autoPreviewMuted,
      onKeySlap: (vk) => this.tapEngineKey(partnerEngine, 'partner', vk, true),
      onHostReaction: (reaction) => {
        if (reaction === 'cross') partnerEngine.triggerCrossDemo();
        else partnerEngine.triggerHappyDemo(1600);
      },
    });

    this.hostEngine = hostEngine;
    this.partnerEngine = partnerEngine;
    this.hostGuestStage = hostGuestStage;
    this.partnerGuestStage = partnerGuestStage;

    this.applyBreedsToEngines();
    this.mountPartnerAvatars();
    this.resizeEngines();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resizeEngines());
      this.resizeObserver.observe(this.stageEl);
    }
  }

  private resizeEngines(): void {
    const wide = this.isWideDualLayout();
    const scale = wide ? 1.06 : 1.08;
    if (this.hostEngine) {
      this.hostEngine.setRenderScale(scale);
      this.hostEngine.resize();
    }
    if (this.partnerEngine) {
      if (wide) {
        this.partnerEngine.setRenderScale(scale);
        this.partnerEngine.resize();
        if (this.active) this.partnerEngine.start();
      } else {
        this.partnerEngine.stop();
      }
    }
  }

  private applyBreedsToEngines(): void {
    if (this.hostEngine) {
      this.hostEngine.setCatAppearance(this.state.hostBreed, getSkinById(this.state.hostBreed));
    }
    if (this.partnerEngine) {
      this.partnerEngine.setCatAppearance(this.state.partnerBreed, getSkinById(this.state.partnerBreed));
    }
    this.mountPipAvatar();
  }

  private mountPartnerAvatars(): void {
    this.avatarScope.disposeAll();
    const slots = this.root.querySelectorAll<HTMLElement>('[data-visit-avatar]');
    for (const slot of slots) {
      const breedId = slot.dataset.visitAvatar || 'calico';
      const btn = slot.closest<HTMLElement>('button');
      this.avatarScope.mount(slot, {
        breedId,
        sizeCss: 36,
        framing: 'head',
        interactive: true,
        interactionTarget: btn,
      });
    }
    this.mountPipAvatar();
  }

  private mountPipAvatar(): void {
    this.pipAvatarScope.disposeAll();
    if (!this.pipAvatarSlot) return;
    this.pipAvatarScope.mount(this.pipAvatarSlot, {
      breedId: this.state.partnerBreed,
      sizeCss: 34,
      framing: 'head',
      interactive: false,
    });
  }

  private tapEngineKey(
    engine: KuroCatEngine | null,
    side: 'host' | 'partner',
    vk: number,
    silentAudio: boolean,
  ): void {
    if (!engine) return;
    engine.onKeyDown(vk, false, !silentAudio, silentAudio);
    if (!silentAudio && !this.opts.sound.isMuted) {
      catAudio.setMuted(false);
      catAudio.playKeyDown(vk);
    }
    const key = `${side}:${vk}`;
    const prev = this.keyReleases.get(key);
    if (prev) window.clearTimeout(prev);
    this.keyReleases.set(
      key,
      window.setTimeout(() => {
        engine.onKeyUp(vk);
        if (!silentAudio && !this.opts.sound.isMuted) {
          catAudio.playKeyUp(vk);
        }
      }, 88),
    );
  }

  private triggerStageShake(sec: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, sec);
    this.stageEl.classList.add('is-fx-shaking');
  }

  private launchFlyingProp(imgUrl: string, dir: 'left-to-right' | 'right-to-left', sizePx = 42): void {
    const chip = document.createElement('img');
    chip.src = imgUrl;
    chip.alt = '';
    chip.className = `cd-visit-flying-prop ${dir === 'left-to-right' ? 'is-ltr' : 'is-rtl'}`;
    chip.style.width = `${sizePx}px`;
    chip.style.height = `${sizePx}px`;
    this.fxOverlayEl.append(chip);
    window.setTimeout(() => chip.remove(), 920);
  }

  private spawnGibberishChip(): void {
    const chip = document.createElement('span');
    chip.className = 'cd-visit-gibberish';
    chip.textContent = MISCHIEF_GIBBERISH[Math.floor(Math.random() * MISCHIEF_GIBBERISH.length)];
    chip.style.left = `${22 + Math.random() * 24}%`;
    chip.style.top = `${56 + Math.random() * 14}%`;
    this.fxOverlayEl.append(chip);
    window.setTimeout(() => chip.remove(), 950);
  }

  private spawnBurstBadge(text: string): void {
    const badge = document.createElement('span');
    badge.className = 'cd-visit-burst-badge';
    badge.textContent = text;
    this.fxOverlayEl.append(badge);
    window.setTimeout(() => badge.remove(), 1250);
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      const ch = new BroadcastChannel(CROSS_TAB_CHANNEL_NAME);
      this.channel = ch;
      ch.addEventListener('message', (ev: MessageEvent<CrossTabMessage>) => {
        const msg = ev.data;
        if (!msg || msg.tabId === this.tabId) return;
        if (msg.type === 'hello') {
          this.knownPeers.add(msg.tabId);
          this.peerTabCount = this.knownPeers.size;
          this.postPeerMessage({ type: 'welcome', breed: this.state.hostBreed });
          this.trackCrossTabOnce();
          this.syncPeerBadge();
        } else if (msg.type === 'welcome') {
          this.knownPeers.add(msg.tabId);
          this.peerTabCount = this.knownPeers.size;
          this.trackCrossTabOnce();
          this.syncPeerBadge();
        } else if (msg.type === 'action' && msg.action) {
          if (msg.breed && msg.breed !== this.state.hostBreed) {
            selectVisitPartner(this.state, msg.breed);
            this.applyBreedsToEngines();
          }
          const incomingAction: PartnerVisitAction =
            msg.action === 'dispatch' ? 'invite' : msg.action;
          this.triggerAction(incomingAction, true);
        } else if (msg.type === 'phrase' && msg.phraseId) {
          this.sendPhrase(msg.phraseId, true);
        }
      });
      this.postPeerMessage({ type: 'hello', breed: this.state.hostBreed });
    } catch {
      this.channel = null;
    }
  }

  private postPeerMessage(payload: Omit<CrossTabMessage, 'tabId'>): void {
    if (!this.channel) return;
    try {
      this.channel.postMessage({ ...payload, tabId: this.tabId });
    } catch {
      // ignore closed channel
    }
  }

  private trackCrossTabOnce(): void {
    if (this.crossTabTracked || this.peerTabCount <= 0) return;
    this.crossTabTracked = true;
    trackDemoAction('visit', 'cross_tab_connect', { peers: this.peerTabCount });
  }

  private syncPeerBadge(): void {
    if (this.peerTabCount > 0) {
      this.peerBadgeEl.textContent = `🟢 已连线 ${this.peerTabCount} 个隔壁标签页 · 真跨屏`;
      this.peerBadgeEl.classList.add('is-connected');
    } else {
      this.peerBadgeEl.textContent = '💡 支持双标签页真跨屏';
      this.peerBadgeEl.classList.remove('is-connected');
    }
  }

  private bindEvents(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-visit-partner]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hasUserInteracted = true;
        this.autoPreviewMuted = false;
        this.opts.onUnlockSound();
        this.ensureMounted();
        selectVisitPartner(this.state, btn.dataset.visitPartner!);
        this.applyBreedsToEngines();
        this.hostGuestStage?.playVisit({
          kind: 'peek',
          sender: getVisitBreedMeta(this.state.partnerBreed).name,
          breed: this.state.partnerBreed,
          direction: 'incoming',
          durationMs: 4200,
        });
        if (!this.opts.sound.isMuted) {
          void this.opts.sound.play('meow', {
            volume: Math.max(0.24, this.opts.getVolume() / 100),
            pitch: 1.12,
          });
        }
        trackDemoAction('visit', 'partner_select', { cat: this.state.partnerBreed });
        this.syncUi();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-visit-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.visitAction as PartnerVisitAction;
        this.triggerAction(action);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-visit-phrase]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sendPhrase(btn.dataset.visitPhrase!);
      });
    });

    this.mischiefAlertEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.slapMischief();
    });

    this.pkTapBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.hitSync();
    });

    // Pointer tracking on real desktop cats
    this.hostPaneEl.addEventListener('pointermove', (e) => {
      if (!this.hostEngine || !this.active) return;
      const rect = this.hostCanvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      this.hostEngine.onGlobalMouseMove(
        e.clientX / Math.max(1, window.innerWidth),
        e.clientY / Math.max(1, window.innerHeight),
      );
      this.hostEngine.onWindowCursor(
        (e.clientX - rect.left) / rect.width,
        (e.clientY - rect.top) / rect.height,
        this.hostEngine.hitTestCatZoneAtClientPoint(e.clientX, e.clientY) !== null,
      );
      this.hostGuestStage?.onPointerClientMove(e.clientX, e.clientY);
    });

    this.hostPaneEl.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement | null)?.closest('button, .cd-visit-pip')) return;
      this.opts.onUnlockSound();
      this.ensureMounted();

      if (this.state.mischiefActive) {
        this.slapMischief();
        return;
      }

      const guestHit = this.hostGuestStage?.tryHandleClientClick(e.clientX, e.clientY);
      if (guestHit?.hit) {
        this.spawnBurstBadge('🐾 击掌回礼！');
        this.hostEngine?.triggerHappyDemo(1400);
        return;
      }

      if (this.state.syncActive) {
        const keyHit = this.hostEngine?.hitTestKeyAtClientPoint(e.clientX, e.clientY);
        this.hitSync(keyHit?.vkCodes?.[0]);
        return;
      }

      const keyHit = this.hostEngine?.hitTestKeyAtClientPoint(e.clientX, e.clientY);
      if (keyHit?.vkCodes?.[0]) {
        this.tapEngineKey(this.hostEngine, 'host', keyHit.vkCodes[0], false);
      } else {
        this.hostEngine?.onCatTapAtClientPoint(e.clientX, e.clientY);
        this.tapEngineKey(this.hostEngine, 'host', SAMPLE_VKS[Math.floor(Math.random() * SAMPLE_VKS.length)], false);
        if (!this.opts.sound.isMuted) {
          void this.opts.sound.play('meow', { volume: Math.max(0.2, this.opts.getVolume() / 100) });
        }
      }
    });

    this.partnerPaneEl.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      this.opts.onUnlockSound();
      this.ensureMounted();
      if (this.state.syncActive) {
        this.hitSync();
        return;
      }
      this.partnerEngine?.onCatTapAtClientPoint(e.clientX, e.clientY);
      this.partnerEngine?.triggerHappyDemo(1400);
      this.tapEngineKey(this.partnerEngine, 'partner', 74, false);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active || !this.hostEngine) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return;
      if (!/^(Key[A-Z]|Digit[0-9]|Space|Enter|Backspace)$/.test(e.code)) return;
      e.preventDefault();
      if (this.state.syncActive) {
        this.hitSync(e.keyCode || 32);
      } else {
        this.tapEngineKey(this.hostEngine, 'host', e.keyCode || 32, false);
      }
    });
  }

  private syncLivePkHud(): void {
    const partnerMeta = getVisitBreedMeta(this.state.partnerBreed);
    const sec = (this.state.syncRemainingMs / 1000).toFixed(1);
    this.syncBtn.textContent = `⚡ 连拍 ×${this.state.syncCombo}（${sec}s）`;
    this.pkMyScoreEl.textContent = `你 ${this.state.syncCombo}`;
    this.pkPeerScoreEl.textContent = `${partnerMeta.name} ${this.state.partnerSyncScore}`;
    this.pkTimerEl.textContent = `${sec}s`;
    const total = Math.max(1, this.state.syncCombo + this.state.partnerSyncScore);
    const pct = Math.max(14, Math.min(86, Math.round((this.state.syncCombo / total) * 100)));
    this.pkFillEl.style.width = `${pct}%`;
    this.statusTextEl.textContent = this.state.statusText;
  }

  private syncUi(): void {
    const hostMeta = getVisitBreedMeta(this.state.hostBreed);
    const partnerMeta = getVisitBreedMeta(this.state.partnerBreed);

    this.statusTextEl.textContent = this.state.statusText;
    this.statsEl.textContent = `拍飞 ${this.state.slapCount} · 冰美式 ${this.state.coffeeCount} · 最高连击 ${this.state.syncBestCombo}`;
    this.hostNameEl.textContent = `${hostMeta.name}（我）`;
    this.partnerNameEl.textContent = `${partnerMeta.name}（搭子）`;
    this.pipNameEl.textContent = partnerMeta.name;
    this.hostBubbleEl.textContent = this.state.hostBubble;
    this.partnerBubbleEl.textContent = this.state.partnerBubble;
    this.pipBubbleEl.textContent = this.state.partnerBubble;

    this.stageEl.classList.toggle('is-mischief-mode', this.state.mischiefActive);
    this.stageEl.classList.toggle('is-sync-mode', this.state.syncActive);
    const partnerAway =
      this.state.direction === 'incoming' &&
      (this.state.mode === 'mischief' || this.state.mode === 'visiting' || this.state.mode === 'coffee' || this.state.mode === 'treat');
    const hostAway = this.state.direction === 'outgoing' && this.state.mode === 'visiting';
    this.partnerPaneEl.classList.toggle('is-away', partnerAway);
    this.hostPaneEl.classList.toggle('is-away', hostAway);
    const partnerAwayEl = this.root.querySelector<HTMLElement>('#cd-visit-partner-away');
    const hostAwayEl = this.root.querySelector<HTMLElement>('#cd-visit-host-away');
    if (partnerAwayEl) partnerAwayEl.hidden = !partnerAway;
    if (hostAwayEl) hostAwayEl.hidden = !hostAway;
    this.mischiefAlertEl.hidden = !this.state.mischiefActive;
    this.pkHudEl.hidden = !this.state.syncActive;

    this.root.querySelectorAll<HTMLButtonElement>('[data-visit-partner]').forEach((btn) => {
      const selected = btn.dataset.visitPartner === this.state.partnerBreed;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-checked', String(selected));
    });

    if (this.state.mischiefActive) {
      this.mischiefBtn.textContent = '💥 点我一爪拍飞！';
      this.mischiefBtn.classList.add('is-alert');
      this.stageHintEl.textContent = '捣蛋猫正在抢键盘！直接点捣蛋猫或红按钮把它拍飞！';
    } else {
      this.mischiefBtn.textContent = '😈 捣蛋抢键盘';
      this.mischiefBtn.classList.remove('is-alert');
      this.stageHintEl.textContent = this.state.syncActive
        ? '狂敲键盘或猛点舞台拍爪！15 秒决出双猫手速王！'
        : '敲任意键拍真键盘 · 点下方请串门、递冰美式、捣蛋拍飞或 15s 双猫狂打 PK';
    }

    this.syncBtn.classList.toggle('is-active', this.state.syncActive);
    if (this.state.syncActive) {
      this.syncLivePkHud();
    } else {
      this.syncBtn.textContent = '⚡ 15s 双猫狂打';
    }
    this.syncPeerBadge();
  }
}
