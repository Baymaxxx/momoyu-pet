import { KuroCatEngine } from './catEngine';
import { catAudio } from './audio';
import { DEFAULT_BUILTIN_CATS } from './catSkins';
import { emotionDramaAudio, type EmotionDramaId } from './emotion2d';
import {
  createDeskMusicStageEngine,
  PIANO_SONGS,
  DJ_STYLES,
} from './plugins/deskMusicStageEngine';
import type {
  DjBeatStyle,
  MusicStageMode,
  MusicStageState,
  PianoSongId,
} from './plugins/deskMusicStageBridge';
import type { KeyboardRgbMode } from './deskPrefs';
import {
  HOLIDAY_HEADWEAR_CATALOG,
  type HolidayHeadwearId,
} from './holidayHeadwear2d';
import { GuestCatStage } from './social/guestCatStage';
import {
  drawBlindBoxVisitor,
  type BlindBoxCatVisitor,
} from './social/blindBoxVisit';
import {
  exportDualCatPolaroidPng,
  type DualPolaroidPose,
} from './social/dualPolaroid';
import {
  getPartnerGiftProgress,
  grantPartnerGiftBonusTickets,
  recordReceivedPartnerGift,
  spendTicketAndRollGift,
} from './social/partnerGiftBox';
import { drawAccessories2D } from './wardrobeAccessories';
import { createEmptyLoadout, type AccessoryLoadout } from './wardrobeTypes';

type ShowcaseTheme = 'warm' | 'seaside';
type ShowcaseTab = 'comedy' | 'music' | 'desk' | 'social' | 'windows';
type PeekEdge = 'none' | 'left' | 'right';

const CAT_NAMES: Record<string, string> = {
  black: '黑米',
  calico: '花卷',
  ragdoll: '奶盖',
};

const RGB_LABELS: Record<KeyboardRgbMode, string> = {
  off: '关',
  warm: '暖杏',
  cyber: '霓虹',
  starlight: '星光',
};

const PEEK_LABELS: Record<PeekEdge, string> = {
  none: '居中',
  left: '左侧偷看',
  right: '右侧偷看',
};

function mapEventToVk(e: KeyboardEvent): number {
  if (e.code === 'Space') return 0x20;
  if (e.code === 'Enter') return 0x0d;
  if (e.code === 'Backspace') return 0x08;
  const ch = e.key.toUpperCase();
  if (ch.length === 1 && ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9'))) {
    return ch.charCodeAt(0);
  }
  return e.keyCode || 0;
}

function bootShowcase(): void {
  const stageBox = document.getElementById('showcase-stage-box') as HTMLDivElement;
  const petCanvas = document.getElementById('showcase-pet-canvas') as HTMLCanvasElement;
  const guestCanvas = document.getElementById('showcase-guest-canvas') as HTMLCanvasElement;
  const statusPill = document.getElementById('stage-status-pill') as HTMLSpanElement;
  const bubbleEl = document.getElementById('showcase-bubble') as HTMLDivElement;
  const bubbleTextEl = document.getElementById('showcase-bubble-text') as HTMLSpanElement;
  const bubbleBtnEl = document.getElementById('showcase-bubble-btn') as HTMLButtonElement;
  const metricCombo = document.getElementById('metric-combo') as HTMLElement;
  const metricRage = document.getElementById('metric-rage') as HTMLElement;
  const metricRgb = document.getElementById('metric-rgb') as HTMLElement;
  const metricPeek = document.getElementById('metric-peek') as HTMLElement;
  const metricMusicNote = document.getElementById('metric-music-note') as HTMLElement;
  const visitorBox = document.getElementById('social-visitor-box') as HTMLDivElement;
  const giftStatusEl = document.getElementById('social-gift-status') as HTMLSpanElement;
  const polaroidModal = document.getElementById('polaroid-modal') as HTMLDivElement;
  const polaroidImg = document.getElementById('polaroid-preview-img') as HTMLImageElement;
  const polaroidDownload = document.getElementById('btn-download-polaroid') as HTMLAnchorElement;
  const soundBtn = document.getElementById('btn-sound-toggle') as HTMLButtonElement;

  let currentTheme: ShowcaseTheme = 'warm';
  let currentCatId = 'black';
  let currentTab: ShowcaseTab = 'comedy';
  let soundOn = false;
  let rgbMode: KeyboardRgbMode = 'off';
  let comboStarsEnabled = false;
  let holidayId: HolidayHeadwearId | null = null;
  let peekEdge: PeekEdge = 'none';
  let softHoverEnabled = false;
  let softHoverOverCat = false;
  let pointerPressed = false;
  let dragActive = false;
  let activeLoadout: AccessoryLoadout = createEmptyLoadout();
  let wardrobePhase = 0;
  let wardrobeLastTs = performance.now();
  let bubbleTimer: number | null = null;
  let activeVisitor: BlindBoxCatVisitor | null = null;
  let demoTotalKeys = 640;

  let musicState: MusicStageState = {
    active: false,
    mode: 'piano',
    songId: 'canon',
    djBeatStyle: 'cyber',
    volume: 0.62,
    updatedAt: Date.now(),
  };

  catAudio.setEnabled(false);
  catAudio.setMuted(true);
  catAudio.setMasterVolume(0.6);
  emotionDramaAudio.bindVolumeSource(catAudio);

  const engine = new KuroCatEngine(petCanvas);
  const initialSkin =
    DEFAULT_BUILTIN_CATS.find((c) => c.id === currentCatId) || DEFAULT_BUILTIN_CATS[0];
  engine.setCatAppearance(currentCatId, initialSkin);
  engine.setKeyboardConfig('65', 'cat', true);
  engine.setMechanical65Theme('white');
  engine.setHolidayHeadwearEnabled(true);
  engine.setEmotionDramaSettings({ enabled: true });
  engine.onEmotionSoundCue = (kind) => {
    if (soundOn) {
      emotionDramaAudio.play(kind, { forceAllowed: true });
    }
  };

  const musicEngine = createDeskMusicStageEngine({
    state: musicState,
    onBeat: (intensity, mode) => {
      engine.pulseMusicStageBeat(intensity, mode);
    },
  });

  const guestStage = new GuestCatStage(guestCanvas, {
    getHostBreed: () => currentCatId,
    getSkinByBreed: (id) =>
      DEFAULT_BUILTIN_CATS.find((c) => c.id.toLowerCase() === id.toLowerCase()) || null,
    getHostHeadCrownAnchor: () => engine.getHeadCrownCanvasAnchor(),
    onHostReaction: (reaction) => {
      if (reaction === 'happy') engine.triggerHappyDemo(2200);
      else if (reaction === 'curious') engine.triggerCuriousDemo(2200);
      else if (reaction === 'cross') engine.triggerCrossDemo();
    },
    onKeySlap: (vk) => {
      engine.onKeyDown(vk, false, false, true);
      window.setTimeout(() => engine.onKeyUp(vk), 90);
    },
    isMuted: () => !soundOn,
  });

  function showBubble(
    text: string,
    action?: { label: string; onClick: () => void } | null,
    durationMs = 5200,
  ): void {
    if (bubbleTimer !== null) {
      window.clearTimeout(bubbleTimer);
      bubbleTimer = null;
    }
    bubbleTextEl.textContent = text;
    bubbleEl.classList.remove('is-hidden');
    if (action) {
      bubbleBtnEl.textContent = action.label;
      bubbleBtnEl.classList.remove('is-hidden');
      bubbleBtnEl.onclick = (ev) => {
        ev.stopPropagation();
        action.onClick();
      };
    } else {
      bubbleBtnEl.classList.add('is-hidden');
      bubbleBtnEl.onclick = null;
    }
    if (durationMs > 0) {
      bubbleTimer = window.setTimeout(() => {
        hideBubble();
      }, durationMs);
    }
  }

  function hideBubble(): void {
    if (bubbleTimer !== null) {
      window.clearTimeout(bubbleTimer);
      bubbleTimer = null;
    }
    bubbleEl.classList.add('is-hidden');
  }

  function applySoftHoverOpacity(): void {
    const suppressed =
      !softHoverEnabled ||
      dragActive ||
      pointerPressed ||
      peekEdge !== 'none' ||
      engine.isBeingPetted();
    const shouldFade = softHoverOverCat && !suppressed;
    petCanvas.style.opacity = shouldFade ? '0.35' : '1';
  }

  function getRenderLoadout(): AccessoryLoadout {
    const suppressFace = Boolean(engine.getComedyDebugState().suppressFaceAccessories);
    if (!suppressFace) return activeLoadout;
    return { ...activeLoadout, face: null };
  }

  engine.onAfterRender = () => {
    if (engine.isEmotionDramaActive() || engine.isHandoverDuelActive()) return;
    const ctx = petCanvas.getContext('2d');
    if (!ctx) return;

    const lo = getRenderLoadout();
    const hasAcc = Boolean(lo.headTop || lo.face || lo.neck);
    if (hasAcc) {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0, (now - wardrobeLastTs) / 1000));
      wardrobeLastTs = now;
      wardrobePhase = (wardrobePhase + dt) % 628;
      drawAccessories2D(ctx, engine, lo, wardrobePhase, false, false);
    }

    if (musicState.active) {
      const cssW = petCanvas.clientWidth || petCanvas.width;
      const cssH = petCanvas.clientHeight || petCanvas.height;
      if (cssW > 4 && cssH > 4) {
        const sx = petCanvas.width / cssW;
        const sy = petCanvas.height / cssH;
        ctx.save();
        ctx.setTransform(sx, 0, 0, sy, 0, 0);
        musicEngine.drawOverlay(
          ctx,
          cssW,
          cssH,
          performance.now() / 1000,
          engine.getKeyboardCanvasAnchor(),
        );
        ctx.restore();
      }
    }
  };

  engine.start();
  engine.resize();

  function setStatus(label: string): void {
    statusPill.textContent = `${label} · ${CAT_NAMES[currentCatId] || '小猫'}`;
  }

  function syncGiftStatusText(): void {
    const prog = getPartnerGiftProgress(demoTotalKeys);
    giftStatusEl.textContent =
      prog.availableTickets > 0
        ? `可拆礼盒 ×${prog.availableTickets}（累计 ${prog.totalKeys} 击）`
        : `距下一份礼盒：${prog.inCycleKeys}/1000 击`;
  }

  function syncButtonsUI(): void {
    document.querySelectorAll<HTMLButtonElement>('[data-cat-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.catBtn === currentCatId);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-theme-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.themeBtn === currentTheme);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-tab-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tabBtn === currentTab);
    });
    document.querySelectorAll<HTMLElement>('[data-tab-pane]').forEach((pane) => {
      pane.classList.toggle('is-active', pane.dataset.tabPane === currentTab);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-rgb-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.rgbBtn === rgbMode);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-holiday-btn]').forEach((btn) => {
      const target = btn.dataset.holidayBtn || 'none';
      btn.classList.toggle('is-active', (holidayId || 'none') === target);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-peek-btn]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.peekBtn === peekEdge);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-music-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', musicState.active && btn.dataset.musicMode === musicState.mode);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-piano-song]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.pianoSong === musicState.songId);
    });
    document.querySelectorAll<HTMLButtonElement>('[data-dj-style]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.djStyle === musicState.djBeatStyle);
    });

    const musicToggleBtn = document.getElementById('act-music-toggle');
    if (musicToggleBtn) {
      musicToggleBtn.textContent = musicState.active ? '⏹ 关闭摸鱼演奏台' : '🎵 开启摸鱼演奏台';
      musicToggleBtn.classList.toggle('is-primary', musicState.active);
    }
    const comboToggleBtn = document.getElementById('act-combo-toggle');
    if (comboToggleBtn) {
      comboToggleBtn.textContent = comboStarsEnabled ? '⭐ 连击冒星星：开' : '⭐ 连击冒星星：关';
      comboToggleBtn.classList.toggle('is-active', comboStarsEnabled);
    }
    const hoverToggleBtn = document.getElementById('act-soft-hover-toggle');
    if (hoverToggleBtn) {
      hoverToggleBtn.textContent = softHoverEnabled ? '🫧 悬停自动柔化：开' : '🫧 悬停自动柔化：关';
      hoverToggleBtn.classList.toggle('is-active', softHoverEnabled);
    }
    soundBtn.textContent = soundOn ? '🔊 声音开' : '🔇 声音关';
    soundBtn.classList.toggle('is-on', soundOn);
    soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');

    metricRgb.textContent = RGB_LABELS[rgbMode];
    metricPeek.textContent = PEEK_LABELS[peekEdge];
    if (musicState.active) {
      const modeText =
        musicState.mode === 'piano'
          ? `钢琴 · ${PIANO_SONGS[musicState.songId].title}`
          : `DJ · ${DJ_STYLES[musicState.djBeatStyle].title}`;
      const progress = musicEngine.getProgress();
      metricMusicNote.textContent = `演奏台：${modeText}${progress.lastNoteLabel ? ` (${progress.lastNoteLabel})` : ''}`;
    } else {
      metricMusicNote.textContent = '演奏台：未开启';
    }
    syncGiftStatusText();
  }

  function applyMusicState(patch: Partial<MusicStageState>): void {
    musicState = { ...musicState, ...patch, updatedAt: Date.now() };
    musicEngine.updateState(musicState);
    const djActive = musicState.active && musicState.mode === 'dj';
    engine.setExternalHeadphonesOverride(djActive);
    engine.setExternalSunglassesOverride(djActive);
    if (musicState.active) {
      setStatus(musicState.mode === 'dj' ? 'Party Time DJ 打碟中' : `古典钢琴 · ${PIANO_SONGS[musicState.songId].title}`);
    }
    syncButtonsUI();
  }

  function setTheme(theme: ShowcaseTheme): void {
    currentTheme = theme;
    document.documentElement.dataset.showcaseTheme = theme;
    syncButtonsUI();
  }

  function setCat(catId: string): void {
    const skin = DEFAULT_BUILTIN_CATS.find((c) => c.id === catId) || DEFAULT_BUILTIN_CATS[0];
    currentCatId = skin.id;
    engine.setCatAppearance(skin.id, skin);
    setStatus('换猫完成');
    syncButtonsUI();
  }

  function setTab(tab: ShowcaseTab): void {
    currentTab = tab;
    syncButtonsUI();
  }

  function setPeek(edge: PeekEdge): void {
    peekEdge = edge;
    engine.setPeekPreview('none');
    engine.setPeekEdge(edge);
    applySoftHoverOpacity();
    setStatus(edge === 'none' ? '常态居中' : PEEK_LABELS[edge]);
    syncButtonsUI();
  }

  function resetAll(): void {
    engine.cancelEmotionDrama();
    engine.cancelHydrateReminderPose();
    engine.triggerShakeRageDemo(0);
    guestStage.clear();
    hideBubble();
    closePolaroidModal();
    activeLoadout = createEmptyLoadout();
    engine.setHasUserHeadTop(false);
    rgbMode = 'off';
    engine.setKeyboardRgbMode('off');
    comboStarsEnabled = false;
    engine.setComboStarsEnabled(false);
    holidayId = null;
    engine.setHolidayHeadwearOverride(null);
    peekEdge = 'none';
    engine.setPeekEdge('none');
    engine.setPeekPreview('none');
    softHoverEnabled = false;
    softHoverOverCat = false;
    applySoftHoverOpacity();
    applyMusicState({ active: false });
    setStatus('常态伴随');
    syncButtonsUI();
  }

  function closePolaroidModal(): void {
    polaroidModal.classList.add('is-hidden');
  }

  async function ensureVisitor(): Promise<BlindBoxCatVisitor> {
    if (activeVisitor) return activeVisitor;
    const res = await drawBlindBoxVisitor({ timeoutMs: 350 });
    activeVisitor = res.visitor;
    renderVisitorCard();
    return activeVisitor;
  }

  function renderVisitorCard(): void {
    if (!activeVisitor) {
      visitorBox.textContent = '还没摇盲盒，点击上方按钮马上请一只加班猫来工位串门～';
      return;
    }
    visitorBox.innerHTML =
      `<div><strong>${activeVisitor.displayName}</strong> · ${activeVisitor.breedLabel}</div>` +
      `<div style="color:var(--ink-2);">${activeVisitor.moodLabel}${activeVisitor.accessorySummary ? ` · ${activeVisitor.accessorySummary}` : ''}</div>`;
  }

  function waitMs(ms: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  function waitTwoFrames(): Promise<void> {
    return new Promise((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => resolve());
      });
    });
  }

  async function openDualPolaroid(pose: DualPolaroidPose): Promise<string> {
    const v = await ensureVisitor();
    const targetKind = pose === 'cat_stack' ? 'cat_stack' : 'sync_typing';
    let snap = guestStage.getActiveDualCatSnapshot();
    const matchesPose =
      snap.active &&
      (pose === 'cat_stack' ? snap.isStacked : !snap.isStacked && snap.kind === 'sync_typing');
    if (!matchesPose) {
      guestStage.playVisit({
        kind: targetKind,
        sender: v.displayName,
        breed: v.breed,
        direction: 'incoming',
        durationMs: pose === 'cat_stack' ? 60_000 : 6200,
      });
      snap = guestStage.getActiveDualCatSnapshot();
    }
    const settleMs = pose === 'cat_stack' ? 1120 : 1160;
    const elapsed =
      typeof snap.startedAt === 'number' && Number.isFinite(snap.startedAt)
        ? Math.max(0, performance.now() - snap.startedAt)
        : 0;
    if (elapsed < settleMs) {
      await waitMs(settleMs - elapsed);
    }
    await waitTwoFrames();

    const composite = document.createElement('canvas');
    composite.width = petCanvas.width || 920;
    composite.height = petCanvas.height || 880;
    const cctx = composite.getContext('2d');
    if (cctx) {
      cctx.drawImage(petCanvas, 0, 0, composite.width, composite.height);
      if (guestCanvas.width > 16 && guestCanvas.height > 16) {
        cctx.drawImage(guestCanvas, 0, 0, composite.width, composite.height);
      }
    }
    const hostSkin = DEFAULT_BUILTIN_CATS.find((c) => c.id === currentCatId) || DEFAULT_BUILTIN_CATS[0];
    const res = await exportDualCatPolaroidPng({
      host: {
        breedId: currentCatId,
        name: CAT_NAMES[currentCatId] || '我的小猫',
        skin: hostSkin,
        loadout: getRenderLoadout(),
      },
      guest: {
        breedId: v.breed,
        name: v.displayName,
        skin: v.skin,
        loadout: v.loadout,
      },
      theme: currentTheme === 'seaside' ? 'seaside' : 'warm',
      pose,
      moodLabel: v.moodLabel,
      liveStageCanvas: composite,
      action: 'preview',
    });
    polaroidImg.src = res.dataUrl;
    polaroidDownload.href = res.dataUrl;
    polaroidDownload.download = res.filename;
    polaroidModal.classList.remove('is-hidden');
    setStatus('双猫 3:4 拍立得已出片');
    return res.dataUrl;
  }

  // ---- Interactive canvas events (typing, shaking, head-petting, edge-peeking, soft hover) ----
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const vk = mapEventToVk(e);
    if (!vk) return;
    if (!e.repeat) {
      demoTotalKeys += 1;
      guestStage.notifyHostKeyTap();
      engine.notifyEmotionUserKey(e.key.length === 1 ? e.key.toUpperCase() : e.code);
      if (musicState.active) {
        musicEngine.triggerKey({ muted: !soundOn });
        syncButtonsUI();
      } else if (soundOn) {
        catAudio.playKeyDown(vk, 0);
      }
    }
    engine.onKeyDown(vk, e.repeat, false);
  });

  window.addEventListener('keyup', (e) => {
    const vk = mapEventToVk(e);
    if (!vk) return;
    if (!musicState.active && soundOn) {
      catAudio.playKeyUp(vk, 0);
    }
    engine.onKeyUp(vk);
  });

  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let pendingPeek: PeekEdge = 'none';
  let suppressClick = false;

  stageBox.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target instanceof HTMLElement && e.target.closest('#showcase-bubble')) return;
    pointerPressed = true;
    applySoftHoverOpacity();
    if (engine.handleEmotionPointerDown(e.clientX, e.clientY)) {
      suppressClick = true;
      return;
    }
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    dragActive = false;
    pendingPeek = 'none';
    try {
      stageBox.setPointerCapture(e.pointerId);
    } catch {}
  });

  stageBox.addEventListener('pointermove', (e) => {
    const rect = stageBox.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    engine.onGlobalMouseMove(nx, ny);
    engine.notifyEmotionUserPointerMove();
    guestStage.onPointerClientMove(e.clientX, e.clientY);

    if (pointerPressed) {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (!dragActive && dist >= 8) {
        dragActive = true;
        if (peekEdge !== 'none') setPeek('none');
        engine.setDragging(true);
        applySoftHoverOpacity();
      }
      if (dragActive) {
        const vx = (e.clientX - lastX) / 22;
        const vy = (e.clientY - lastY) / 22;
        lastX = e.clientX;
        lastY = e.clientY;
        engine.updateDragVelocity(vx, vy);
        const edgePad = Math.max(32, rect.width * 0.13);
        const nextPreview: PeekEdge =
          e.clientX <= rect.left + edgePad
            ? 'left'
            : e.clientX >= rect.right - edgePad
              ? 'right'
              : 'none';
        if (nextPreview !== pendingPeek) {
          pendingPeek = nextPreview;
          engine.setPeekPreview(nextPreview);
        }
      }
    }

    const zone = engine.hitTestCatZoneAtClientPoint(e.clientX, e.clientY);
    engine.onWindowCursor(nx, ny, zone !== null);
    softHoverOverCat = zone !== null;
    applySoftHoverOpacity();
  });

  const endDrag = () => {
    pointerPressed = false;
    if (dragActive) {
      suppressClick = true;
      dragActive = false;
      engine.setDragging(false);
      engine.setPeekPreview('none');
      if (pendingPeek !== 'none') {
        setPeek(pendingPeek);
      }
      pendingPeek = 'none';
    }
    applySoftHoverOpacity();
  };

  stageBox.addEventListener('pointerup', endDrag);
  stageBox.addEventListener('pointercancel', endDrag);
  stageBox.addEventListener('pointerleave', () => {
    softHoverOverCat = false;
    applySoftHoverOpacity();
  });

  stageBox.addEventListener('click', (e) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (e.target instanceof HTMLElement && e.target.closest('#showcase-bubble')) return;
    const guestHit = guestStage.tryHandleClientClick(e.clientX, e.clientY);
    if (guestHit.hit) {
      showBubble('差一点滑下去！头顶的搭子猫嗖地抱稳啦～', null, 3400);
      return;
    }
    const zone = engine.onCatTapAtClientPoint(e.clientX, e.clientY);
    if (zone === 'head' || zone === 'nose') {
      engine.notifyEmotionUserPetted();
    }
  });

  // ---- Topbar & Tab bindings ----
  document.querySelectorAll<HTMLButtonElement>('[data-cat-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.catBtn) setCat(btn.dataset.catBtn);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-theme-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(btn.dataset.themeBtn === 'seaside' ? 'seaside' : 'warm');
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-tab-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = btn.dataset.tabBtn as ShowcaseTab | undefined;
      if (t) setTab(t);
    });
  });

  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    catAudio.setEnabled(soundOn);
    catAudio.setMuted(!soundOn);
    syncButtonsUI();
  });

  document.getElementById('btn-reset-all')?.addEventListener('click', () => resetAll());

  // ---- Tab 1: Comedy ----
  document.getElementById('act-hunting')?.addEventListener('click', () => {
    engine.cancelEmotionDrama();
    engine.triggerHuntingDemo(4200);
    setStatus('狩猎波霸大眼锁定中');
  });

  document.getElementById('act-key-3')?.addEventListener('click', () => {
    engine.cancelEmotionDrama();
    engine.triggerMultiKeyDemo(3);
    setStatus('3 键抬后爪蹬键');
  });

  document.getElementById('act-key-4')?.addEventListener('click', () => {
    engine.cancelEmotionDrama();
    engine.triggerMultiKeyDemo(4);
    setStatus('4 键尾巴狂抽键帽');
  });

  document.querySelectorAll<HTMLButtonElement>('[data-rage]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.cancelEmotionDrama();
      const stage = Number(btn.dataset.rage || 0) as 0 | 1 | 2 | 3 | 4;
      engine.triggerShakeRageDemo(stage);
      const labels = ['恢复平静', '1 阶不耐烦', '2 阶鼓包子脸', '3 阶红温冒蒸汽炸毛', '4 阶背身赌气'];
      setStatus(labels[stage] || '常态');
    });
  });

  document.getElementById('act-forgive-pet')?.addEventListener('click', () => {
    engine.triggerForgiveHeadPet();
    const dbg = engine.getComedyDebugState();
    setStatus(dbg.shakeRageStage === 4 ? `摸头哄猫 (${dbg.sulkForgiveCount}/3)` : '傲娇原谅爱心满屏');
  });

  document.getElementById('act-hydrate-show')?.addEventListener('click', () => {
    engine.cancelEmotionDrama();
    engine.triggerHydrateReminderPose(30_000);
    showBubble(
      '拍拍玻璃～喝口温水，顺便伸个懒腰吧',
      {
        label: '喝过啦',
        onClick: () => {
          engine.cancelHydrateReminderPose();
          hideBubble();
          setStatus('喝完水继续陪你');
        },
      },
      30_000,
    );
    setStatus('拍玻璃喝水提醒（无声）');
  });

  document.getElementById('act-hydrate-ack')?.addEventListener('click', () => {
    engine.cancelHydrateReminderPose();
    hideBubble();
    setStatus('喝水提醒已收起');
  });

  document.querySelectorAll<HTMLButtonElement>('[data-drama]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.drama as EmotionDramaId | undefined;
      if (!id) return;
      hideBubble();
      guestStage.clear();
      applyMusicState({ active: false });
      engine.triggerEmotionDrama(id, { preview: true, startWithAwayTeaser: false });
      const labels: Record<EmotionDramaId, string> = {
        screen_boop: '剧场 · 贴屏求摸头',
        offwork_banner: '剧场 · 下班催走横幅',
        night_lamp: '剧场 · 深夜暖灯陪护',
        fish_sneak: '剧场 · 偷吃小鱼干抓包',
      };
      setStatus(labels[id] || '陪伴小剧场');
    });
  });

  document.getElementById('act-drama-cancel')?.addEventListener('click', () => {
    engine.cancelEmotionDrama();
    setStatus('已退出小剧场');
  });

  // ---- Tab 2: Music Stage ----
  document.getElementById('act-music-toggle')?.addEventListener('click', () => {
    engine.cancelEmotionDrama();
    applyMusicState({ active: !musicState.active });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-music-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      engine.cancelEmotionDrama();
      const mode: MusicStageMode = btn.dataset.musicMode === 'dj' ? 'dj' : 'piano';
      applyMusicState({ active: true, mode });
      musicEngine.triggerKey({ muted: !soundOn });
      syncButtonsUI();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-piano-song]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const songId = btn.dataset.pianoSong as PianoSongId | undefined;
      if (!songId) return;
      engine.cancelEmotionDrama();
      applyMusicState({ active: true, mode: 'piano', songId });
      musicEngine.triggerKey({ muted: !soundOn });
      syncButtonsUI();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-dj-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const djBeatStyle = btn.dataset.djStyle as DjBeatStyle | undefined;
      if (!djBeatStyle) return;
      engine.cancelEmotionDrama();
      applyMusicState({ active: true, mode: 'dj', djBeatStyle });
      musicEngine.triggerKey({ muted: !soundOn });
      syncButtonsUI();
    });
  });

  const volSlider = document.getElementById('rng-music-vol') as HTMLInputElement | null;
  volSlider?.addEventListener('input', () => {
    const vol = Math.max(0, Math.min(1, Number(volSlider.value) / 100));
    applyMusicState({ volume: vol });
  });

  const playMusicBurst = (beats = 8) => {
    engine.cancelEmotionDrama();
    if (!musicState.active) applyMusicState({ active: true });
    const vks = [0x41, 0x53, 0x44, 0x46, 0x4a, 0x4b, 0x4c, 0x20];
    for (let i = 0; i < beats; i += 1) {
      window.setTimeout(() => {
        if (!musicState.active) return;
        const vk = vks[i % vks.length];
        musicEngine.triggerKey({ muted: !soundOn });
        engine.onKeyDown(vk, false, false);
        window.setTimeout(() => engine.onKeyUp(vk), 90);
        syncButtonsUI();
      }, i * 155);
    }
  };

  document.getElementById('act-music-burst')?.addEventListener('click', () => playMusicBurst(8));
  document.getElementById('act-music-step')?.addEventListener('click', () => playMusicBurst(1));

  // ---- Tab 3: Desk & Atmosphere ----
  document.querySelectorAll<HTMLButtonElement>('[data-rgb-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rgbMode = (btn.dataset.rgbBtn as KeyboardRgbMode) || 'off';
      engine.setKeyboardRgbMode(rgbMode);
      setStatus(`键盘流光 · ${RGB_LABELS[rgbMode]}`);
      syncButtonsUI();
    });
  });

  document.getElementById('act-combo-toggle')?.addEventListener('click', () => {
    comboStarsEnabled = !comboStarsEnabled;
    engine.setComboStarsEnabled(comboStarsEnabled);
    syncButtonsUI();
  });

  const runComboBurst = (count = 24) => {
    engine.cancelEmotionDrama();
    comboStarsEnabled = true;
    engine.setComboStarsEnabled(true);
    const vks = [0x41, 0x53, 0x44, 0x46, 0x4a, 0x4b, 0x4c, 0x47, 0x48, 0x20];
    for (let i = 0; i < count; i += 1) {
      window.setTimeout(() => {
        const vk = vks[i % vks.length];
        engine.onKeyDown(vk, false, false);
        window.setTimeout(() => engine.onKeyUp(vk), 50);
      }, i * 48);
    }
    setStatus('24 连击冒星星');
    syncButtonsUI();
  };

  document.getElementById('act-combo-burst')?.addEventListener('click', () => runComboBurst(24));

  document.querySelectorAll<HTMLButtonElement>('[data-holiday-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = btn.dataset.holidayBtn || 'none';
      holidayId = raw === 'none' ? null : (raw as HolidayHeadwearId);
      engine.setHolidayHeadwearEnabled(true);
      engine.setHolidayHeadwearOverride(holidayId);
      setStatus(holidayId ? `节假日限定头饰 · ${btn.textContent || holidayId}` : '节假日头饰 · 自动');
      syncButtonsUI();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-peek-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const edge = (btn.dataset.peekBtn as PeekEdge) || 'none';
      setPeek(edge);
    });
  });

  document.getElementById('act-soft-hover-toggle')?.addEventListener('click', () => {
    softHoverEnabled = !softHoverEnabled;
    applySoftHoverOpacity();
    syncButtonsUI();
  });

  document.getElementById('act-meeting-return')?.addEventListener('click', () => {
    engine.triggerHappyDemo(2200);
    showBubble('老板走啦？我回来陪你啦', null, 3600);
    setStatus('开会共享结束回归');
  });

  // ---- Tab 4: Social ----
  document.getElementById('act-blindbox-draw')?.addEventListener('click', async () => {
    const res = await drawBlindBoxVisitor({ timeoutMs: 350 });
    activeVisitor = res.visitor;
    renderVisitorCard();
    guestStage.playVisit({
      kind: 'sync_typing',
      sender: activeVisitor.displayName,
      breed: activeVisitor.breed,
      direction: 'incoming',
      durationMs: 60_000,
    });
    showBubble(`盲盒抽中「${activeVisitor.displayName}」（${activeVisitor.breedLabel}）来串门啦！`, null, 4500);
    setStatus(`盲盒串门 · ${activeVisitor.displayName}`);
  });

  const triggerStackDemo = async () => {
    const v = await ensureVisitor();
    guestStage.playVisit({
      kind: 'cat_stack',
      sender: v.displayName,
      breed: v.breed,
      direction: 'incoming',
      durationMs: 60_000,
    });
    showBubble(`「${v.displayName}」跳到头顶双猫叠叠乐啦！点顶猫试试`, null, 5200);
    setStatus(`双猫叠叠乐 · ${v.displayName}`);
  };

  document.getElementById('act-social-stack')?.addEventListener('click', () => {
    void triggerStackDemo();
  });

  document.getElementById('act-social-sync')?.addEventListener('click', async () => {
    const v = await ensureVisitor();
    guestStage.playVisit({
      kind: 'sync_typing',
      sender: v.displayName,
      breed: v.breed,
      direction: 'incoming',
      durationMs: 60_000,
    });
    showBubble(`与「${v.displayName}」开启 60s 双猫同频狂打！`, null, 4500);
    setStatus(`双猫同频 · ${v.displayName}`);
  });

  document.getElementById('act-polaroid-stack')?.addEventListener('click', () => {
    void openDualPolaroid('cat_stack');
  });

  document.getElementById('act-polaroid-side')?.addEventListener('click', () => {
    void openDualPolaroid('side_by_side');
  });

  document.getElementById('act-gift-add-keys')?.addEventListener('click', () => {
    demoTotalKeys += 1000;
    grantPartnerGiftBonusTickets(1);
    syncButtonsUI();
    showBubble('已模拟累计 +1000 击，获得 1 张搭子拆礼盒券！', null, 3200);
  });

  document.getElementById('act-gift-send')?.addEventListener('click', async () => {
    const v = await ensureVisitor();
    let res = spendTicketAndRollGift(demoTotalKeys, v.displayName, { targetId: v.id });
    if (!res.ok) {
      grantPartnerGiftBonusTickets(1);
      res = spendTicketAndRollGift(demoTotalKeys, v.displayName, { targetId: v.id });
    }
    if (res.ok && res.gift) {
      showBubble(`已帮「${v.displayName}」拆出「${res.gift.itemName}」并派猫送去啦！`, null, 4600);
      setStatus(`帮搭子拆礼盒 · ${res.gift.itemName}`);
    }
    syncButtonsUI();
  });

  const triggerReceiveGiftDemo = async () => {
    const v = await ensureVisitor();
    const rec = recordReceivedPartnerGift({
      senderName: v.displayName,
      senderBreed: v.breed,
      itemId: 'beret',
      itemName: '法式奶油贝雷帽',
      rarity: 'rare',
      slot: 'headTop',
    });
    showBubble(
      `搭子 ${rec.senderName} 刚帮你拆出了「${rec.itemName}」！`,
      {
        label: '一键试戴',
        onClick: () => {
          activeLoadout = { ...activeLoadout, headTop: rec.itemId };
          engine.setHasUserHeadTop(true);
          engine.triggerHappyDemo(2200);
          hideBubble();
          setStatus(`已试戴 · ${rec.itemName}`);
        },
      },
      9000,
    );
    setStatus(`收到搭子礼盒 · ${rec.itemName}`);
  };

  document.getElementById('act-gift-receive')?.addEventListener('click', () => {
    void triggerReceiveGiftDemo();
  });

  document.getElementById('btn-close-polaroid')?.addEventListener('click', closePolaroidModal);
  document.getElementById('btn-close-polaroid-2')?.addEventListener('click', closePolaroidModal);
  polaroidModal.addEventListener('click', (e) => {
    if (e.target === polaroidModal) closePolaroidModal();
  });

  // Live metric refresh
  window.setInterval(() => {
    const dbg = engine.getComedyDebugState();
    metricCombo.textContent = String(dbg.typingComboCount);
    metricRage.textContent = `${dbg.shakeRageStage}/4`;
  }, 240);

  // ---- Deterministic automation API for verifier (`window.__momoyuShowcase`) ----
  const PRESET_NAMES = [
    'default',
    'seaside',
    'hunting',
    'rage-1',
    'rage-2',
    'rage-3',
    'rage-4',
    'forgive-2',
    'forgive-3',
    'multi-key-3',
    'multi-key-4',
    'hydrate',
    'emotion-boop',
    'emotion-offwork',
    'emotion-night',
    'emotion-sneak',
    'music-piano',
    'music-dj',
    'rgb-cyber-stars',
    'rgb-warm',
    'rgb-starlight',
    'holiday-new-year',
    'holiday-spring-festival',
    'holiday-valentine',
    'holiday-dragon-boat',
    'holiday-mid-autumn',
    'holiday-christmas',
    'peek-left',
    'peek-right',
    'soft-hover',
    'meeting-return',
    'social-stack',
    'social-polaroid',
    'social-gift',
  ] as const;

  async function setPreset(name: string): Promise<Record<string, unknown>> {
    resetAll();
    if (name === 'default') {
      setTheme('warm');
      setTab('comedy');
    } else if (name === 'seaside') {
      setTheme('seaside');
      setTab('comedy');
    } else if (name === 'hunting') {
      setTab('comedy');
      engine.triggerHuntingDemo(8000);
      setStatus('狩猎波霸大眼');
    } else if (name === 'rage-1' || name === 'rage-2' || name === 'rage-3' || name === 'rage-4') {
      setTab('comedy');
      const s = Number(name.slice(5)) as 1 | 2 | 3 | 4;
      engine.triggerShakeRageDemo(s);
      setStatus(`狂甩情绪 ${s} 阶`);
    } else if (name === 'forgive-2') {
      setTab('comedy');
      engine.triggerShakeRageDemo(4);
      engine.triggerForgiveHeadPet();
      engine.triggerForgiveHeadPet();
      setStatus('摸头原谅 2/3 傲娇回头');
    } else if (name === 'forgive-3') {
      setTab('comedy');
      engine.triggerShakeRageDemo(4);
      engine.triggerForgiveHeadPet();
      engine.triggerForgiveHeadPet();
      engine.triggerForgiveHeadPet();
      setStatus('摸头原谅 3/3 爱心转身');
    } else if (name === 'multi-key-3') {
      setTab('comedy');
      engine.triggerMultiKeyDemo(3);
      setStatus('3 键抬后爪');
    } else if (name === 'multi-key-4') {
      setTab('comedy');
      engine.triggerMultiKeyDemo(4);
      setStatus('4 键尾巴抽键帽');
    } else if (name === 'hydrate') {
      setTab('comedy');
      engine.triggerHydrateReminderPose(30_000);
      showBubble('拍拍玻璃～喝口温水，顺便伸个懒腰吧', { label: '喝过啦', onClick: hideBubble }, 30_000);
      setStatus('拍玻璃喝水提醒');
    } else if (name === 'emotion-boop') {
      setTab('comedy');
      engine.triggerEmotionDrama('screen_boop', { preview: true, startWithAwayTeaser: false });
      setStatus('剧场 · 贴屏求摸头');
    } else if (name === 'emotion-offwork') {
      setTab('comedy');
      engine.triggerEmotionDrama('offwork_banner', { preview: true, startWithAwayTeaser: false });
      setStatus('剧场 · 下班催走横幅');
    } else if (name === 'emotion-night') {
      setTab('comedy');
      engine.triggerEmotionDrama('night_lamp', { preview: true, startWithAwayTeaser: false });
      setStatus('剧场 · 深夜暖灯陪护');
    } else if (name === 'emotion-sneak') {
      setTab('comedy');
      engine.triggerEmotionDrama('fish_sneak', { preview: true, startWithAwayTeaser: false });
      setStatus('剧场 · 偷吃小鱼干抓包');
    } else if (name === 'music-piano') {
      setTab('music');
      applyMusicState({ active: true, mode: 'piano', songId: 'canon' });
      musicEngine.triggerKey({ muted: true });
      musicEngine.triggerKey({ muted: true });
      musicEngine.triggerKey({ muted: true });
    } else if (name === 'music-dj') {
      setTab('music');
      applyMusicState({ active: true, mode: 'dj', djBeatStyle: 'cyber' });
      musicEngine.triggerKey({ muted: true });
      musicEngine.triggerKey({ muted: true });
      musicEngine.triggerKey({ muted: true });
      musicEngine.triggerKey({ muted: true });
    } else if (name === 'rgb-cyber-stars') {
      setTab('desk');
      rgbMode = 'cyber';
      engine.setKeyboardRgbMode('cyber');
      comboStarsEnabled = true;
      engine.setComboStarsEnabled(true);
      const vks = [0x41, 0x53, 0x44, 0x46, 0x4a, 0x4b, 0x4c, 0x20];
      for (let i = 0; i < 18; i += 1) {
        engine.onKeyDown(vks[i % vks.length], false, false);
        engine.onKeyUp(vks[i % vks.length]);
      }
      setStatus('霓虹流光 + 连击星星');
    } else if (name === 'rgb-warm' || name === 'rgb-starlight') {
      setTab('desk');
      rgbMode = name === 'rgb-warm' ? 'warm' : 'starlight';
      engine.setKeyboardRgbMode(rgbMode);
      setStatus(`键盘流光 · ${RGB_LABELS[rgbMode]}`);
    } else if (name.indexOf('holiday-') === 0) {
      setTab('desk');
      holidayId = name.slice(8) as HolidayHeadwearId;
      engine.setHolidayHeadwearEnabled(true);
      engine.setHolidayHeadwearOverride(holidayId);
      const holidayMeta = HOLIDAY_HEADWEAR_CATALOG.find((h) => h.id === holidayId);
      setStatus(`节假日限定头饰 · ${holidayMeta ? holidayMeta.name : '限定头饰'}`);
    } else if (name === 'peek-left' || name === 'peek-right') {
      setTab('desk');
      setPeek(name === 'peek-left' ? 'left' : 'right');
    } else if (name === 'soft-hover') {
      setTab('desk');
      softHoverEnabled = true;
      softHoverOverCat = true;
      applySoftHoverOpacity();
      setStatus('鼠标经过自动柔化透明 (35%)');
    } else if (name === 'meeting-return') {
      setTab('desk');
      engine.triggerHappyDemo(2600);
      showBubble('老板走啦？我回来陪你啦', null, 6000);
      setStatus('开会共享结束回归');
    } else if (name === 'social-stack') {
      setTab('social');
      await triggerStackDemo();
    } else if (name === 'social-polaroid') {
      setTab('social');
      await triggerStackDemo();
      await openDualPolaroid('cat_stack');
    } else if (name === 'social-gift') {
      setTab('social');
      await triggerReceiveGiftDemo();
    }
    syncButtonsUI();
    return getState();
  }

  function getState(): Record<string, unknown> {
    return {
      theme: currentTheme,
      catId: currentCatId,
      tab: currentTab,
      rgbMode,
      comboStarsEnabled,
      holidayId,
      peekEdge,
      softHoverEnabled,
      canvasOpacity: petCanvas.style.opacity || '1',
      musicStage: { ...musicState },
      comedy: engine.getComedyDebugState(),
      emotionDramaActive: engine.isEmotionDramaActive(),
      dualCat: guestStage.getActiveDualCatSnapshot(),
      polaroidOpen: !polaroidModal.classList.contains('is-hidden'),
      bubbleText: bubbleEl.classList.contains('is-hidden') ? '' : bubbleTextEl.textContent || '',
    };
  }

  (window as unknown as Record<string, unknown>).__momoyuShowcase = {
    setPreset,
    setTheme,
    setCat,
    setTab,
    closeModal: closePolaroidModal,
    resetAll,
    getState,
    listPresets: () => PRESET_NAMES.slice(),
  };

  syncButtonsUI();
  try {
    const qp = new URLSearchParams(window.location.search);
    const qTheme = qp.get('theme');
    if (qTheme === 'seaside') setTheme('seaside');
    const qCat = qp.get('cat');
    if (qCat) setCat(qCat);
    const qPreset = qp.get('preset');
    if (qPreset) {
      void setPreset(qPreset);
    }
  } catch {}
}

bootShowcase();
