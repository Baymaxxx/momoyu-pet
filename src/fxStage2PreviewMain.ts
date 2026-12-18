import './fxStage2Preview.css';
import { KuroCatEngine } from './catEngine';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from './catSkins';
import {
  COMEDY_GAG_LABELS,
  FxAssetCache,
  FxAtlasPlayer,
  HandoverComedyPlayer,
  getHandoverGagPreference,
  renderFxAtlasAccessories2D,
  resolveEffectiveHandoverGag,
  setHandoverGagPreference,
  type HandoverGagId,
  type HandoverGagPref,
} from './fxAtlas';
import type { EquippedAccessories } from './handover2d';
import { GuestCatStage, type GuestVisitKind } from './social/guestCatStage';
import { drawAccessories2D } from './wardrobeAccessories';
import { createEmptyLoadout } from './wardrobeTypes';

interface PreviewCatOption {
  id: string;
  label: string;
  skin: CatSkinConfig;
}

const PREVIEW_CATS: PreviewCatOption[] = [
  { id: 'black', label: '黑米' },
  { id: 'calico', label: '花卷' },
  { id: 'ragdoll', label: '奶盖' },
  { id: 'orange-tabby', label: '大橘' },
].map((item) => ({
  ...item,
  skin: DEFAULT_BUILTIN_CATS.find((c) => c.id === item.id) ?? DEFAULT_BUILTIN_CATS[0],
}));

const DEMO_ACCESSORIES: EquippedAccessories = {
  ...createEmptyLoadout(),
  headTop: 'xmas-antlers',
  face: 'friday-shades',
  neck: 'winter-scarf',
  headset: false,
};

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

function getCat(id: string): PreviewCatOption {
  return PREVIEW_CATS.find((c) => c.id === id) ?? PREVIEW_CATS[0];
}

function resolvePreviewFxBaseUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const custom = params.get('fxBaseUrl');
    if (custom && custom.trim()) return custom.trim();
  } catch {
    // ignore
  }
  return './fx-packs/v1/';
}

async function bootstrapComedyV3Preview(): Promise<void> {
  const stageCard = byId<HTMLDivElement>('fxp-stage-card');
  const canvasWrap = byId<HTMLDivElement>('fxp-canvas-wrap');
  const catCanvas = byId<HTMLCanvasElement>('fxp-cat-canvas');
  const guestCanvas = byId<HTMLCanvasElement>('fxp-guest-canvas');
  const statusBadge = byId<HTMLSpanElement>('fxp-status-badge');
  const packMeta = byId<HTMLSpanElement>('fxp-pack-meta');
  const layerPill = byId<HTMLSpanElement>('fxp-layer-pill');

  const fromGrid = byId<HTMLDivElement>('fxp-from-cats');
  const toGrid = byId<HTMLDivElement>('fxp-to-cats');
  const btnHandover = byId<HTMLButtonElement>('fxp-btn-handover');
  const btnReset = byId<HTMLButtonElement>('fxp-btn-reset');
  const btnAcc = byId<HTMLButtonElement>('fxp-toggle-acc');
  const btnSfx = byId<HTMLButtonElement>('fxp-toggle-sfx');
  const guestBreedSel = byId<HTMLSelectElement>('fxp-guest-breed');
  const gagSegBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('#fxp-gag-seg [data-fx-gag]'));
  const gagHeroBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-gag-trigger]'));
  const bgBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.fxp-bg-btn'));
  const moveBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.fxp-move-btn'));

  let fromCatId = 'calico';
  let toCatId = 'black';
  let accessoriesOn = true;
  let sfxOn = true;
  let currentGagPref: HandoverGagPref = getHandoverGagPreference();
  let accPopStartMs = -1;
  const ACC_POP_DURATION_MS = 320;

  const fxCache = new FxAssetCache({
    baseUrl: resolvePreviewFxBaseUrl(),
    defaultTimeoutMs: 2500,
  });

  const fxPlayer = new FxAtlasPlayer({
    cache: fxCache,
    onAccessoryRender: (req) => {
      if (!accessoriesOn) return;
      renderFxAtlasAccessories2D(req, performance.now() / 1000);
    },
  });

  const comedyPlayer = new HandoverComedyPlayer({
    cache: fxCache,
  });

  const engine = new KuroCatEngine(catCanvas);
  engine.setRenderScale(1.0);
  engine.setKeyboardConfig('65', 'viewer', true);
  engine.setMouseVisible(true);
  engine.showKeyBubbles = false;
  engine.setEyeGazeMode('window');

  engine.onRenderFxBehindKeyboard = (ctx, logicalW, logicalH) => {
    const nowMs = performance.now();
    fxPlayer.step(nowMs);
    comedyPlayer.step(nowMs);
    fxPlayer.renderLayer(ctx, 'behind-kb', logicalW, logicalH);
  };
  engine.onRenderFxFrontKeyboard = (ctx, logicalW, logicalH) => {
    fxPlayer.renderLayer(ctx, 'front-kb', logicalW, logicalH);
    comedyPlayer.render(ctx, logicalW, logicalH);
  };

  engine.onAfterRender = () => {
    if (!accessoriesOn || engine.isHandoverDuelActive() || engine.isFxAtlasHostHidden()) return;
    const ctx = catCanvas.getContext('2d');
    if (!ctx) return;
    const nowMs = performance.now();
    // Hide flat 2D accessories during comedy handover; pop them back in elastically (320ms) on landing
    if (accPopStartMs > 0) {
      const t = Math.max(0, Math.min(1, (nowMs - accPopStartMs) / ACC_POP_DURATION_MS));
      if (t >= 1) {
        accPopStartMs = -1;
      } else {
        const c1 = 1.70158;
        const c3 = c1 + 1;
        const popScale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
        const cx = catCanvas.width * 0.47;
        const cy = catCanvas.height * 0.28;
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.4);
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);
        ctx.translate(-cx, -cy);
        drawAccessories2D(ctx, engine, DEMO_ACCESSORIES, nowMs / 1000, false, false);
        ctx.restore();
        return;
      }
    }
    drawAccessories2D(ctx, engine, DEMO_ACCESSORIES, nowMs / 1000, false, false);
  };

  const guestStage = new GuestCatStage(guestCanvas, {
    fxAtlasPlayer: fxPlayer,
    fxAssetCache: fxCache,
    getHostBreed: () => fromCatId,
    getSkinByBreed: (breedId) => getCat(breedId).skin,
    setHostOverride: (active) => {
      engine.setFxAtlasHostOverrideActive(active);
    },
    isMuted: () => !sfxOn,
    onKeySlap: (vk) => {
      engine.onKeyDown(vk, false, false, true);
      window.setTimeout(() => engine.onKeyUp(vk), 85);
    },
    onHostReaction: (reaction) => {
      if (reaction === 'happy') {
        engine.callCatByName();
      }
    },
  });

  engine.start();
  const applyStandingCat = (id: string) => {
    const cat = getCat(id);
    engine.setCatAppearance(cat.id, cat.skin);
  };
  applyStandingCat(fromCatId);

  const catalog = await fxCache.loadCatalog(3000);
  packMeta.textContent = catalog
    ? `Comedy v3 · 3套换猫大招 + ${catalog.packs.length}套2D串门 · ${catalog.audioCount ?? catalog.audio?.length ?? 0}条纯Foley`
    : '离线兜底模式（无 catalog）';

  const syncUi = () => {
    for (const btn of fromGrid.querySelectorAll<HTMLButtonElement>('.fxp-cat-pill')) {
      btn.classList.toggle('is-active', btn.dataset.catId === fromCatId);
    }
    for (const btn of toGrid.querySelectorAll<HTMLButtonElement>('.fxp-cat-pill')) {
      btn.classList.toggle('is-active', btn.dataset.catId === toCatId);
    }
    btnAcc.classList.toggle('is-on', accessoriesOn);
    btnAcc.setAttribute('aria-pressed', String(accessoriesOn));
    btnAcc.textContent = `配饰：${accessoriesOn ? '开' : '关'}`;
    btnSfx.classList.toggle('is-on', sfxOn);
    btnSfx.setAttribute('aria-pressed', String(sfxOn));
    btnSfx.textContent = `拟音：${sfxOn ? '开' : '关'}`;
    for (const btn of gagSegBtns) {
      const on = btn.dataset.fxGag === currentGagPref;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-checked', String(on));
    }
  };

  const buildCatPills = (container: HTMLElement, onPick: (id: string) => void) => {
    container.innerHTML = '';
    for (const c of PREVIEW_CATS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fxp-cat-pill';
      btn.dataset.catId = c.id;
      btn.textContent = c.label;
      btn.addEventListener('click', () => onPick(c.id));
      container.appendChild(btn);
    }
  };

  buildCatPills(fromGrid, (id) => {
    fromCatId = id;
    if (toCatId === id) {
      toCatId = PREVIEW_CATS.find((c) => c.id !== id)?.id ?? 'calico';
    }
    applyStandingCat(fromCatId);
    statusBadge.textContent = `${getCat(fromCatId).label}在岗 · 待命`;
    syncUi();
  });

  buildCatPills(toGrid, (id) => {
    toCatId = id;
    if (fromCatId === id) {
      fromCatId = PREVIEW_CATS.find((c) => c.id !== id)?.id ?? 'black';
    }
    syncUi();
  });

  const advanceHandoverPairAfterLanding = (prevFromId: string, landedToId: string) => {
    fromCatId = landedToId;
    if (toCatId === fromCatId) {
      toCatId =
        prevFromId !== fromCatId
          ? prevFromId
          : (PREVIEW_CATS.find((c) => c.id !== fromCatId)?.id ?? 'calico');
    }
  };

  const triggerComedyHandover = async (explicitPref?: HandoverGagPref): Promise<boolean> => {
    guestStage.clear();
    fxPlayer.stop();
    comedyPlayer.stop();
    if (fromCatId === toCatId) {
      toCatId = PREVIEW_CATS.find((c) => c.id !== fromCatId)?.id ?? 'black';
    }

    const chosenPref = explicitPref ?? currentGagPref;
    const gagId: HandoverGagId = resolveEffectiveHandoverGag(chosenPref);
    const fromMeta = getCat(fromCatId);
    const toMeta = getCat(toCatId);

    statusBadge.textContent = `加载中 · ${COMEDY_GAG_LABELS[gagId]} (${fromMeta.label} → ${toMeta.label})`;
    layerPill.textContent = `大招：${gagId}`;

    // Swap underlying standing cat immediately so landing is seamless
    applyStandingCat(toMeta.id);

    const started = await comedyPlayer.start({
      gagId,
      fromSkin: fromMeta.skin,
      toSkin: toMeta.skin,
      sfxMuted: !sfxOn,
      sfxVolume: 0.72,
      timeoutMs: 3000,
      onReady: () => {
        engine.cancelHandoverDuel();
        engine.setFxAtlasHandoverActive(true);
        statusBadge.textContent = `${COMEDY_GAG_LABELS[gagId]} · ${fromMeta.label} → ${toMeta.label}`;
      },
      onComplete: () => {
        engine.setFxAtlasHandoverActive(false);
        advanceHandoverPairAfterLanding(fromMeta.id, toMeta.id);
        accPopStartMs = performance.now();
        statusBadge.textContent = `${toMeta.label}已接班在岗`;
        layerPill.textContent = '分层：空闲';
        syncUi();
      },
    });

    if (!started) {
      // Never fall back to legacy procedural quadruped cat
      engine.setFxAtlasHandoverActive(false);
      advanceHandoverPairAfterLanding(fromMeta.id, toMeta.id);
      accPopStartMs = performance.now();
      statusBadge.textContent = `${toMeta.label}已静默接班（喜剧素材待同步）`;
      layerPill.textContent = '分层：空闲';
      syncUi();
      return false;
    }

    return true;
  };

  const triggerVisit = (kind: GuestVisitKind) => {
    comedyPlayer.stop();
    fxPlayer.stop('handover');
    engine.setFxAtlasHandoverActive(false);
    engine.cancelHandoverDuel();
    guestStage.clear();

    const guestBreed = guestBreedSel.value || 'calico';
    const guestLabel = getCat(guestBreed).label;
    guestStage.enqueueVisit({
      kind,
      sender: guestLabel,
      breed: guestBreed,
      direction: 'incoming',
    });
    statusBadge.textContent = `2D 串门 · ${guestLabel} · ${kind}`;
    layerPill.textContent = '分层：加载中…';
  };

  const resetStage = () => {
    comedyPlayer.stop();
    fxPlayer.stop();
    guestStage.clear();
    engine.cancelHandoverDuel();
    engine.setFxAtlasHandoverActive(false);
    engine.setFxAtlasHostOverrideActive(false);
    accPopStartMs = -1;
    applyStandingCat(fromCatId);
    statusBadge.textContent = `${getCat(fromCatId).label}在岗 · 待命`;
    layerPill.textContent = '分层：空闲';
  };

  const syncLayerPillLoop = () => {
    const comedySnap = comedyPlayer.getSnapshot();
    const activeSlots = fxPlayer.getActiveSlots();
    if (comedySnap.active) {
      layerPill.textContent = `喜剧：${comedySnap.gagId} · ${comedySnap.phase} (${comedySnap.elapsedSec.toFixed(2)}s)`;
    } else if (activeSlots.length > 0) {
      layerPill.textContent = `分层：${activeSlots.map((s) => `${s.zLayer} · ${s.packId}`).join(' + ')}`;
    } else if (guestStage.isActive()) {
      layerPill.textContent = `分层：visit · ${guestStage.getActiveKind() ?? 'visit'}`;
    } else if (!engine.isHandoverDuelActive()) {
      layerPill.textContent = '分层：空闲';
    }
    window.requestAnimationFrame(syncLayerPillLoop);
  };
  window.requestAnimationFrame(syncLayerPillLoop);

  // Mobile 3-layer anti-zoom guard
  document.addEventListener('gesturestart', (ev) => ev.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (ev) => ev.preventDefault(), { passive: false });
  let lastTouchEndAt = 0;
  document.addEventListener(
    'touchend',
    (ev) => {
      const target = ev.target instanceof Element ? ev.target : null;
      if (target?.closest('button, select')) {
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

  for (const btn of gagHeroBtns) {
    btn.addEventListener('click', () => {
      const trig = (btn.dataset.gagTrigger as HandoverGagPref) || 'random';
      void triggerComedyHandover(trig);
    });
  }

  btnHandover.addEventListener('click', () => {
    void triggerComedyHandover();
  });
  btnReset.addEventListener('click', resetStage);

  btnAcc.addEventListener('click', () => {
    accessoriesOn = !accessoriesOn;
    syncUi();
  });
  btnSfx.addEventListener('click', () => {
    sfxOn = !sfxOn;
    if (!sfxOn) {
      fxPlayer.stopAllAudio();
      comedyPlayer.stopAllAudio();
    }
    syncUi();
  });

  for (const btn of gagSegBtns) {
    btn.addEventListener('click', () => {
      currentGagPref = setHandoverGagPreference((btn.dataset.fxGag as HandoverGagPref) || 'random');
      syncUi();
    });
  }

  for (const btn of bgBtns) {
    btn.addEventListener('click', () => {
      const bg = btn.dataset.bg || 'warm';
      stageCard.classList.remove('is-bg-warm', 'is-bg-dark', 'is-bg-checker');
      stageCard.classList.add(`is-bg-${bg}`);
      for (const b of bgBtns) {
        const active = b.dataset.bg === bg;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      }
    });
  }

  for (const btn of moveBtns) {
    btn.addEventListener('click', () => {
      const kind = (btn.dataset.kind || 'mischief') as GuestVisitKind;
      triggerVisit(kind);
    });
  }

  canvasWrap.addEventListener('click', (ev) => {
    const hit = guestStage.tryHandleClientClick(ev.clientX, ev.clientY);
    if (hit.hit) {
      statusBadge.textContent = `直点反击命中！(${hit.kind} → 一爪拍飞 / 抓包)`;
      layerPill.textContent = '分层：front-kb · counter';
    }
  });

  const ro = new ResizeObserver(() => engine.resize());
  ro.observe(canvasWrap);

  syncUi();

  // Deterministic QA hook for Tabbit CLI verification
  (window as unknown as Record<string, unknown>).__momoyuFxStage2Preview = {
    getCatalog: () => fxCache.getCatalog(),
    setPair: (fromId: string, toId: string) => {
      fromCatId = fromId;
      toCatId = toId;
      applyStandingCat(fromCatId);
      statusBadge.textContent = `${getCat(fromCatId).label}在岗 · 待命`;
      syncUi();
    },
    setGuestBreed: (breed: string) => {
      guestBreedSel.value = breed;
    },
    setHandoverGag: (g: HandoverGagPref) => {
      currentGagPref = setHandoverGagPreference(g);
      syncUi();
    },
    setBg: (bg: 'warm' | 'dark' | 'checker') => {
      const btn = bgBtns.find((b) => b.dataset.bg === bg);
      btn?.click();
    },
    triggerHandover: (gag?: HandoverGagPref) => triggerComedyHandover(gag),
    triggerComedyGag: (gag: HandoverGagPref) => triggerComedyHandover(gag),
    seekComedyTime: (sec: number | null) => comedyPlayer.seekTo(sec),
    getComedySnapshot: () => comedyPlayer.getSnapshot(),
    triggerVisit: (kind: GuestVisitKind) => triggerVisit(kind),
    resetStage,
    getStatus: () => ({
      badge: statusBadge.textContent,
      packMeta: packMeta.textContent,
      layer: layerPill.textContent,
      gagPref: currentGagPref,
      fromCatId,
      toCatId,
      handoverActive: engine.isFxAtlasHandoverActive(),
      hostOverrideActive: engine.isFxAtlasHostOverrideActive(),
      hostHidden: engine.isFxAtlasHostHidden(),
      comedy: comedyPlayer.getSnapshot(),
      activeSlots: fxPlayer.getActiveSlots(),
      visitActive: guestStage.isActive(),
    }),
  };
}

void bootstrapComedyV3Preview();
