import './handoverPreview.css';
import handoverYowlMp3Url from './assets/audio/handover_yowl.mp3?url';
import { catAudio } from './audio';
import { KuroCatEngine } from './catEngine';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from './catSkins';
import {
  HANDOVER_DUEL_TIMING,
  resolveHandoverDuelPhase,
  type EquippedAccessories,
  type HandoverDuelPhase,
} from './handover2d';
import { initStickerMorphStage } from './stickers/stickerMorphStage';
import { STICKER_PERFORMANCE_SCRIPTS } from './stickers/stickerPerformanceScripts';
import { drawAccessories2D } from './wardrobeAccessories';
import { createEmptyLoadout } from './wardrobeTypes';

interface ClassicCatMeta {
  id: string;
  label: string;
  swatch: string;
  skin: CatSkinConfig;
}

const CLASSIC_ORDER: Array<{ id: string; label: string; swatch: string }> = [
  { id: 'black', label: '黑米', swatch: '#1d1c21' },
  { id: 'ragdoll', label: '奶盖', swatch: '#f7f1e6' },
  { id: 'calico', label: '花卷', swatch: 'linear-gradient(135deg,#fcfaf5 0 40%,#ea9446 40% 72%,#3c3634 72%)' },
  { id: 'siamese', label: '暹罗', swatch: 'linear-gradient(135deg,#f3eadb 0 55%,#4a382c 55%)' },
  { id: 'orange-tabby', label: '大橘', swatch: 'linear-gradient(135deg,#f2a452 0 68%,#fdf6e8 68%)' },
  { id: 'tuxedo', label: '奶牛', swatch: 'linear-gradient(135deg,#1d1f24 0 54%,#faf9f5 54%)' },
];

const CLASSIC_CATS: ClassicCatMeta[] = CLASSIC_ORDER.map((item) => {
  const found = DEFAULT_BUILTIN_CATS.find((c) => c.id === item.id) ?? DEFAULT_BUILTIN_CATS[0];
  return { ...item, skin: found };
});

const FEATURED_STICKER_IDS = ['09', '04', '17', '12', '20', '23'] as const;

const PHASE_COPY: Record<HandoverDuelPhase, { badge: string; shortBadge: string; desc: string }> = {
  enter: {
    badge: '阶段 1/5 · 新猫左入',
    shortBadge: '1/5 新猫左入',
    desc: '新猫从左边缘迈步走入，旧猫端坐键盘后斜睨来客',
  },
  stance: {
    badge: '阶段 2/5 · 转身拱背',
    shortBadge: '2/5 转身拱背',
    desc: '旧猫 3/4 转体起身，双猫压低头颈、高拱脊背撑出顶牛架势',
  },
  duel: {
    badge: '阶段 3/5 · 顶额头对峙',
    shortBadge: '3/5 顶头对峙',
    desc: '两猫额头紧抵微震，老吴原声精准同步',
  },
  retreat: {
    badge: '阶段 4/5 · 旧猫认输右撤',
    shortBadge: '4/5 旧猫右撤',
    desc: '旧猫抬头降背 3/4 转身朝右离场，新猫稳站原地目送',
  },
  settle: {
    badge: '阶段 5/5 · 新猫落座接班',
    shortBadge: '5/5 新猫落座',
    desc: '新猫踱步至键盘正中，3/4 转体落座搭爪接管工位',
  },
  done: {
    badge: '换班完成 · 新猫在岗',
    shortBadge: '换班完成',
    desc: '新猫已无缝接管桌面，可再点一次重看或切品种对比',
  },
};

const DEMO_FROM_ACCESSORIES: EquippedAccessories = {
  ...createEmptyLoadout(),
  headTop: 'straw-hat',
  face: 'friday-shades',
  neck: 'winter-scarf',
  headset: false,
};

const DEMO_TO_ACCESSORIES: EquippedAccessories = {
  ...createEmptyLoadout(),
  headTop: 'beret',
  face: 'round-glasses',
  neck: 'red-bowtie',
  headset: false,
};

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function getCatMeta(id: string): ClassicCatMeta {
  return CLASSIC_CATS.find((c) => c.id === id) ?? CLASSIC_CATS[0];
}

function bootstrapPreview(): void {
  const canvas = byId<HTMLCanvasElement>('hp-cat-canvas');
  const stageCard = byId<HTMLDivElement>('hp-stage-card');
  const stageBadge = byId<HTMLSpanElement>('hp-stage-badge');
  const timelineStrip = byId<HTMLDivElement>('hp-timeline-strip');
  const timelineFill = byId<HTMLDivElement>('hp-timeline-bar-fill');
  const phaseDesc = byId<HTMLSpanElement>('hp-phase-desc');
  const timerReadout = byId<HTMLSpanElement>('hp-timer-readout');

  const tabHandoverBtn = byId<HTMLButtonElement>('tab-handover');
  const tabStickersBtn = byId<HTMLButtonElement>('tab-stickers');
  const panelHandover = byId<HTMLDivElement>('panel-handover');
  const panelStickers = byId<HTMLDivElement>('panel-stickers');

  const btnTriggerDuel = byId<HTMLButtonElement>('btn-trigger-duel');
  const btnSwapPair = byId<HTMLButtonElement>('btn-swap-pair');
  const toggleAccBtn = byId<HTMLButtonElement>('toggle-acc');
  const toggleAccVal = byId<HTMLElement>('toggle-acc-val');
  const toggleSoundBtn = byId<HTMLButtonElement>('toggle-sound');
  const toggleSoundVal = byId<HTMLElement>('toggle-sound-val');
  const toggleSpeedBtn = byId<HTMLButtonElement>('toggle-speed');
  const toggleSpeedVal = byId<HTMLElement>('toggle-speed-val');

  const labelFromCat = byId<HTMLElement>('label-from-cat');
  const labelToCat = byId<HTMLElement>('label-to-cat');
  const gridFromCats = byId<HTMLDivElement>('grid-from-cats');
  const gridToCats = byId<HTMLDivElement>('grid-to-cats');
  const gridStickerCats = byId<HTMLDivElement>('grid-sticker-cats');
  const toggleStickerAccBtn = byId<HTMLButtonElement>('toggle-sticker-acc');
  const toggleStickerAccVal = byId<HTMLElement>('toggle-sticker-acc-val');
  const stickerNowEl = byId<HTMLSpanElement>('hp-sticker-now');
  const gridStickersFeatured = byId<HTMLDivElement>('grid-stickers-featured');
  const gridStickersAll = byId<HTMLDivElement>('grid-stickers-all');

  const phasePills = Array.from(document.querySelectorAll<HTMLButtonElement>('.hp-phase-pill'));
  const bgBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.hp-bg-btn'));
  const presetBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.hp-preset-btn'));
  const refJumpBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.hp-ref-jump'));

  // State
  let activeTab: 'handover' | 'stickers' = 'handover';
  let fromCatId = 'siamese';
  let toCatId = 'orange-tabby';
  let stickerCatId = 'siamese';
  let accessoriesOn = false;
  let soundOn = true;
  let playbackRate = 1.0;
  let duelFixedSec: number | null = null;
  let activeStickerId: string | null = null;
  let accPhase = 0;
  let lastAccTs = performance.now();

  // Mobile-friendly HTMLAudio fallback synced with WebAudio catAudio channel
  const fallbackAudio = new Audio(handoverYowlMp3Url);
  fallbackAudio.preload = 'auto';
  fallbackAudio.volume = 0.48;
  let fallbackAudioUnlocked = false;
  let fallbackStopTimer: number | null = null;

  function stopFallbackAudio(): void {
    if (fallbackStopTimer !== null) {
      window.clearTimeout(fallbackStopTimer);
      fallbackStopTimer = null;
    }
    try {
      fallbackAudio.pause();
      fallbackAudio.currentTime = 0;
    } catch {
      // ignore
    }
  }

  function unlockAudioOnGesture(): void {
    catAudio.setMuted(false);
    catAudio.setMasterVolume(0.5);
    catAudio.prewarmHandoverDuelYowl(true);
    if (!fallbackAudioUnlocked) {
      fallbackAudioUnlocked = true;
      try {
        fallbackAudio.muted = true;
        const p = fallbackAudio.play();
        if (p && typeof p.then === 'function') {
          void p
            .then(() => {
              fallbackAudio.pause();
              fallbackAudio.currentTime = 0;
              fallbackAudio.muted = false;
            })
            .catch(() => {
              fallbackAudio.muted = false;
            });
        } else {
          fallbackAudio.pause();
          fallbackAudio.currentTime = 0;
          fallbackAudio.muted = false;
        }
      } catch {
        fallbackAudio.muted = false;
      }
    }
  }

  function playDuelYowlAligned(rate: number): void {
    if (!soundOn) return;
    stopFallbackAudio();
    const ok = catAudio.playHandoverDuelYowl({
      forceAllowed: true,
      volumeCap: 0.48,
      playbackRate: rate,
    });
    if (!ok) {
      try {
        fallbackAudio.muted = false;
        fallbackAudio.currentTime = 0.03;
        fallbackAudio.playbackRate = rate;
        void fallbackAudio.play().catch(() => {});
        const stopMs = Math.round((2750 / Math.max(0.25, rate)) + 60);
        fallbackStopTimer = window.setTimeout(() => {
          stopFallbackAudio();
        }, stopMs);
      } catch {
        // ignore
      }
    }
  }

  // Real KuroCatEngine instance!
  const engine = new KuroCatEngine(canvas);
  engine.setRenderScale(1.0);
  engine.setKeyboardConfig('65', 'viewer', true);
  engine.setMouseVisible(true);
  engine.showKeyBubbles = false;
  engine.setEyeGazeMode('window');
  engine.start();

  function getActiveStandingAccessories(): EquippedAccessories {
    if (!accessoriesOn) return createEmptyLoadout();
    return activeTab === 'stickers' ? { ...DEMO_FROM_ACCESSORIES } : { ...DEMO_FROM_ACCESSORIES };
  }

  function getDuelFromAccessories(): EquippedAccessories {
    return accessoriesOn ? { ...DEMO_FROM_ACCESSORIES } : createEmptyLoadout();
  }

  function getDuelToAccessories(): EquippedAccessories {
    return accessoriesOn ? { ...DEMO_TO_ACCESSORIES } : createEmptyLoadout();
  }

  engine.onHandoverDuelSoundCue = () => {
    playDuelYowlAligned(playbackRate);
  };

  engine.onRenderHandoverAccessories = (ctx, host, accessories) => {
    if (!accessories.headTop && !accessories.face && !accessories.neck && !accessories.headset) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastAccTs) / 1000));
    lastAccTs = now;
    accPhase = (accPhase + dt) % 628;
    drawAccessories2D(ctx, host, accessories, accPhase, false, true);
  };

  engine.onAfterRender = () => {
    if (!accessoriesOn) return;
    if (engine.isHandoverDuelActive()) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastAccTs) / 1000));
    lastAccTs = now;
    accPhase = (accPhase + dt) % 628;
    drawAccessories2D(ctx, engine, getActiveStandingAccessories(), accPhase, false, false);
  };

  // Real V2 24-Sticker Live-Cat Performance Stage!
  const stickerStage = initStickerMorphStage({
    stageEl: byId<HTMLDivElement>('sticker-morph-stage'),
    getTarget: () => ({ target: engine, is3d: false }),
    getAccessoryPresence: () => ({
      hasHeadTopAccessory: accessoriesOn,
      hasFaceAccessory: accessoriesOn,
    }),
    getSuppressionState: () => ({
      dnd: false,
      quietMode: false,
      privacyActive: false,
      fullscreenYielded: false,
      displaySleeping: false,
    }),
    isMuted: () => !soundOn,
  });

  function applyStandingCat(catId: string): void {
    const meta = getCatMeta(catId);
    engine.setCatAppearance(meta.id, meta.skin);
  }

  function syncPhaseUI(phase: HandoverDuelPhase | null, elapsedSec: number, isFrozen: boolean): void {
    const clamped = Math.max(0, Math.min(HANDOVER_DUEL_TIMING.totalSec, elapsedSec));
    const pct = (clamped / HANDOVER_DUEL_TIMING.totalSec) * 100;
    timelineFill.style.width = `${pct.toFixed(1)}%`;
    timerReadout.textContent = `${clamped.toFixed(2)}s / ${HANDOVER_DUEL_TIMING.totalSec.toFixed(2)}s`;

    for (const pill of phasePills) {
      const p = pill.dataset.phase as HandoverDuelPhase;
      pill.classList.toggle('is-active', phase === p);
    }

    if (activeTab === 'stickers') {
      const catMeta = getCatMeta(stickerCatId);
      stageBadge.textContent = activeStickerId
        ? `${catMeta.label}正在演绎 · #${activeStickerId}`
        : `${catMeta.label}在岗待命 · 24 枚真活猫表情`;
      return;
    }

    if (!phase) {
      const fromMeta = getCatMeta(fromCatId);
      const toMeta = getCatMeta(toCatId);
      stageBadge.textContent = `${fromMeta.label}在岗 · 准备迎接${toMeta.label}`;
      phaseDesc.textContent = '点击「触发换猫对峙」看完整 6.8s 实演，或点上方 5 阶段定格细看';
      return;
    }

    const copy = PHASE_COPY[phase];
    stageBadge.textContent = isFrozen ? `定格 · ${copy.shortBadge}` : copy.badge;
    phaseDesc.textContent = copy.desc;
  }

  function startDuelLive(): void {
    unlockAudioOnGesture();
    stickerStage.cancel();
    duelFixedSec = null;
    stopFallbackAudio();
    catAudio.stopHandoverDuelYowl();

    const fromMeta = getCatMeta(fromCatId);
    const toMeta = getCatMeta(toCatId);
    applyStandingCat(toMeta.id);

    engine.startHandoverDuel({
      fromSkin: fromMeta.skin,
      toSkin: toMeta.skin,
      fromAccessories: getDuelFromAccessories(),
      toAccessories: getDuelToAccessories(),
      playSound: soundOn,
      playbackRate,
      onPhaseChange: (phase) => {
        syncPhaseUI(phase, engine.getHandoverDuelElapsedSec(), false);
      },
      onComplete: () => {
        syncPhaseUI('done', HANDOVER_DUEL_TIMING.totalSec, false);
      },
    });
    syncPhaseUI('enter', 0, false);
  }

  function seekDuelAt(sec: number): void {
    stickerStage.cancel();
    stopFallbackAudio();
    catAudio.stopHandoverDuelYowl();
    const clamped = Math.max(0, Math.min(HANDOVER_DUEL_TIMING.totalSec, sec));
    duelFixedSec = clamped;

    const fromMeta = getCatMeta(fromCatId);
    const toMeta = getCatMeta(toCatId);
    applyStandingCat(toMeta.id);

    engine.startHandoverDuel({
      fromSkin: fromMeta.skin,
      toSkin: toMeta.skin,
      fromAccessories: getDuelFromAccessories(),
      toAccessories: getDuelToAccessories(),
      playSound: false,
      playbackRate,
    });
    engine.setHandoverDuelFixedElapsed(clamped);
    syncPhaseUI(resolveHandoverDuelPhase(clamped), clamped, true);
  }

  function syncSelectionUI(): void {
    const fromMeta = getCatMeta(fromCatId);
    const toMeta = getCatMeta(toCatId);
    labelFromCat.textContent = fromMeta.label;
    labelToCat.textContent = toMeta.label;

    for (const btn of gridFromCats.querySelectorAll<HTMLButtonElement>('.hp-cat-btn')) {
      const on = btn.dataset.catId === fromCatId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    for (const btn of gridToCats.querySelectorAll<HTMLButtonElement>('.hp-cat-btn')) {
      const on = btn.dataset.catId === toCatId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    for (const btn of gridStickerCats.querySelectorAll<HTMLButtonElement>('.hp-cat-btn')) {
      const on = btn.dataset.catId === stickerCatId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    for (const btn of presetBtns) {
      btn.classList.toggle('is-active', btn.dataset.from === fromCatId && btn.dataset.to === toCatId);
    }
  }

  function syncSwitchUI(): void {
    toggleAccBtn.classList.toggle('is-on', accessoriesOn);
    toggleAccBtn.setAttribute('aria-pressed', accessoriesOn ? 'true' : 'false');
    toggleAccVal.textContent = accessoriesOn ? '开' : '关';

    toggleStickerAccBtn.classList.toggle('is-on', accessoriesOn);
    toggleStickerAccBtn.setAttribute('aria-pressed', accessoriesOn ? 'true' : 'false');
    toggleStickerAccVal.textContent = accessoriesOn ? '开' : '关';

    toggleSoundBtn.classList.toggle('is-on', soundOn);
    toggleSoundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    toggleSoundVal.textContent = soundOn ? '开' : '关';

    const slow = playbackRate < 0.99;
    toggleSpeedBtn.classList.toggle('is-on', slow);
    toggleSpeedBtn.setAttribute('aria-pressed', slow ? 'true' : 'false');
    toggleSpeedVal.textContent = slow ? '0.5x 慢放' : '1.0x 原速';
  }

  function setActiveTab(next: 'handover' | 'stickers'): void {
    activeTab = next;
    const isHandover = next === 'handover';
    tabHandoverBtn.classList.toggle('is-active', isHandover);
    tabHandoverBtn.setAttribute('aria-selected', isHandover ? 'true' : 'false');
    tabStickersBtn.classList.toggle('is-active', !isHandover);
    tabStickersBtn.setAttribute('aria-selected', !isHandover ? 'true' : 'false');

    panelHandover.classList.toggle('hidden', !isHandover);
    panelStickers.classList.toggle('hidden', isHandover);
    timelineStrip.classList.toggle('hidden', !isHandover);

    if (isHandover) {
      stickerStage.cancel();
      activeStickerId = null;
      applyStandingCat(fromCatId);
      syncPhaseUI(null, 0, false);
    } else {
      duelFixedSec = null;
      stopFallbackAudio();
      engine.cancelHandoverDuel();
      applyStandingCat(stickerCatId);
      syncPhaseUI(null, 0, false);
    }
  }

  // Build cat pickers
  function populateCatGrid(container: HTMLElement, onPick: (catId: string) => void): void {
    container.innerHTML = '';
    for (const cat of CLASSIC_CATS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hp-cat-btn';
      btn.role = 'radio';
      btn.dataset.catId = cat.id;

      const swatch = document.createElement('span');
      swatch.className = 'hp-cat-swatch';
      swatch.style.background = cat.swatch;

      const name = document.createElement('span');
      name.textContent = cat.label;

      btn.append(swatch, name);
      btn.addEventListener('click', () => onPick(cat.id));
      container.appendChild(btn);
    }
  }

  populateCatGrid(gridFromCats, (catId) => {
    fromCatId = catId;
    if (toCatId === catId) {
      toCatId = CLASSIC_CATS.find((c) => c.id !== catId)?.id ?? 'orange-tabby';
    }
    syncSelectionUI();
    if (duelFixedSec !== null) {
      seekDuelAt(duelFixedSec);
    } else if (!engine.isHandoverDuelActive()) {
      applyStandingCat(fromCatId);
      syncPhaseUI(null, 0, false);
    }
  });

  populateCatGrid(gridToCats, (catId) => {
    toCatId = catId;
    if (fromCatId === catId) {
      fromCatId = CLASSIC_CATS.find((c) => c.id !== catId)?.id ?? 'siamese';
    }
    syncSelectionUI();
    if (duelFixedSec !== null) {
      seekDuelAt(duelFixedSec);
    } else if (!engine.isHandoverDuelActive()) {
      syncPhaseUI(null, 0, false);
    }
  });

  populateCatGrid(gridStickerCats, (catId) => {
    stickerCatId = catId;
    syncSelectionUI();
    applyStandingCat(stickerCatId);
    syncPhaseUI(null, 0, false);
  });

  // Mobile 3-layer anti-zoom guard (blocks pinch gesture & double-tap zoom without blocking vertical scroll!)
  document.addEventListener(
    'gesturestart',
    (ev) => {
      ev.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener(
    'gesturechange',
    (ev) => {
      ev.preventDefault();
    },
    { passive: false },
  );
  let lastTouchEndAt = 0;
  document.addEventListener(
    'touchend',
    (ev) => {
      const target = ev.target instanceof Element ? ev.target : null;
      if (target?.closest('button, summary')) {
        lastTouchEndAt = 0;
        return;
      }
      const now = Date.now();
      if (now - lastTouchEndAt <= 300 && ev.touches.length === 0) {
        ev.preventDefault();
      }
      lastTouchEndAt = now;
    },
    { passive: false },
  );

  // Build 24 V2 Live-Cat Sticker buttons (featured + all 24)
  function playStickerById(id: string): void {
    const script = STICKER_PERFORMANCE_SCRIPTS.find((item) => item.id === id);
    if (!script) return;
    activeStickerId = id;
    for (const b of document.querySelectorAll<HTMLButtonElement>('.hp-sticker-btn')) {
      b.classList.toggle('is-active', b.dataset.stickerId === id);
    }
    stickerNowEl.textContent = `当前演绎：#${id} ${script.speechText}`;
    stickerStage.trigger({
      stickerId: id,
      role: 'self',
      source: 'manual_replay',
    });
    syncPhaseUI(null, 0, false);
  }

  function resetStickerIdleUI(): void {
    activeStickerId = null;
    for (const b of document.querySelectorAll<HTMLButtonElement>('.hp-sticker-btn')) {
      b.classList.remove('is-active');
    }
    stickerNowEl.textContent = '点击任意一枚，看活猫演动作、出道具、冒气泡';
    syncPhaseUI(null, 0, false);
  }

  function createStickerButton(id: string, speechText: string): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hp-sticker-btn';
    btn.dataset.stickerId = id;

    const idSpan = document.createElement('span');
    idSpan.className = 'hp-sticker-id';
    idSpan.textContent = `#${id}`;

    const textSpan = document.createElement('span');
    textSpan.className = 'hp-sticker-text';
    textSpan.textContent = speechText;

    btn.append(idSpan, textSpan);
    btn.addEventListener('click', () => playStickerById(id));
    return btn;
  }

  for (const id of FEATURED_STICKER_IDS) {
    const s = STICKER_PERFORMANCE_SCRIPTS.find((item) => item.id === id);
    if (s) gridStickersFeatured.appendChild(createStickerButton(s.id, s.speechText));
  }
  for (const s of STICKER_PERFORMANCE_SCRIPTS) {
    gridStickersAll.appendChild(createStickerButton(s.id, s.speechText));
  }

  // Event bindings
  tabHandoverBtn.addEventListener('click', () => setActiveTab('handover'));
  tabStickersBtn.addEventListener('click', () => setActiveTab('stickers'));
  btnTriggerDuel.addEventListener('click', () => startDuelLive());

  btnSwapPair.addEventListener('click', () => {
    const tmp = fromCatId;
    fromCatId = toCatId;
    toCatId = tmp;
    syncSelectionUI();
    if (duelFixedSec !== null) {
      seekDuelAt(duelFixedSec);
    } else if (!engine.isHandoverDuelActive()) {
      applyStandingCat(fromCatId);
      syncPhaseUI(null, 0, false);
    }
  });

  const handleToggleAcc = () => {
    accessoriesOn = !accessoriesOn;
    syncSwitchUI();
    if (duelFixedSec !== null) {
      seekDuelAt(duelFixedSec);
    } else if (engine.isHandoverDuelActive()) {
      startDuelLive();
    }
  };
  toggleAccBtn.addEventListener('click', handleToggleAcc);
  toggleStickerAccBtn.addEventListener('click', handleToggleAcc);

  toggleSoundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    if (!soundOn) {
      stopFallbackAudio();
      catAudio.stopHandoverDuelYowl();
    } else {
      unlockAudioOnGesture();
    }
    syncSwitchUI();
  });

  toggleSpeedBtn.addEventListener('click', () => {
    playbackRate = playbackRate < 0.99 ? 1.0 : 0.5;
    engine.setHandoverDuelPlaybackRate(playbackRate);
    syncSwitchUI();
  });

  for (const btn of bgBtns) {
    btn.addEventListener('click', () => {
      const bg = btn.dataset.bg === 'warmpaper' ? 'warmpaper' : 'deepblue';
      stageCard.classList.toggle('is-bg-deepblue', bg === 'deepblue');
      stageCard.classList.toggle('is-bg-warmpaper', bg === 'warmpaper');
      for (const b of bgBtns) {
        const active = b.dataset.bg === bg;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    });
  }

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      const f = btn.dataset.from;
      const t = btn.dataset.to;
      if (!f || !t) return;
      fromCatId = f;
      toCatId = t;
      syncSelectionUI();
      startDuelLive();
    });
  }

  for (const pill of [...phasePills, ...refJumpBtns]) {
    pill.addEventListener('click', () => {
      const sec = Number(pill.dataset.seek);
      if (Number.isFinite(sec)) {
        seekDuelAt(sec);
      }
    });
  }

  // Live timeline progress tracker & automatic Tab 2 idle badge reset (60fps RAF)
  const tickProgress = () => {
    if (activeTab === 'handover' && engine.isHandoverDuelActive() && duelFixedSec === null) {
      const sec = engine.getHandoverDuelElapsedSec();
      syncPhaseUI(resolveHandoverDuelPhase(sec), sec, false);
    } else if (activeTab === 'stickers' && activeStickerId !== null && !stickerStage.isActive()) {
      resetStickerIdleUI();
    }
    window.requestAnimationFrame(tickProgress);
  };
  window.requestAnimationFrame(tickProgress);

  // Keep canvas crisp across mobile/desktop viewport resizes
  const ro = new ResizeObserver(() => engine.resize());
  ro.observe(byId<HTMLDivElement>('hp-canvas-frame'));

  // Initial setup: Siamese on duty ready to face Orange Tabby (matching the 42-frame reference!)
  applyStandingCat(fromCatId);
  syncSelectionUI();
  syncSwitchUI();
  syncPhaseUI(null, 0, false);

  // Expose lightweight deterministic QA hook for Playwright multi-frame verification
  (window as unknown as Record<string, unknown>).__momoyuHandoverPreview = {
    setPair: (fromId: string, toId: string) => {
      fromCatId = fromId;
      toCatId = toId;
      syncSelectionUI();
      applyStandingCat(fromCatId);
    },
    setAccessories: (on: boolean) => {
      accessoriesOn = Boolean(on);
      syncSwitchUI();
    },
    setBackground: (bg: 'deepblue' | 'warmpaper') => {
      stageCard.classList.toggle('is-bg-deepblue', bg === 'deepblue');
      stageCard.classList.toggle('is-bg-warmpaper', bg === 'warmpaper');
      for (const b of bgBtns) {
        const active = b.dataset.bg === bg;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    },
    seekDuelAt: (sec: number) => seekDuelAt(sec),
    startDuelLive: () => startDuelLive(),
    setTab: (tab: 'handover' | 'stickers') => setActiveTab(tab),
    triggerSticker: (id: string) => {
      playStickerById(id);
    },
  };
}

bootstrapPreview();
