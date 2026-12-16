import { getStickerById } from './stickerCatalog';
import {
  evaluateStickerMorphSuppression,
  MORPH_TIMING,
  StickerMorphQueueScheduler,
  type MorphPhase,
  type StickerMorphRequest,
  type StickerMorphRole,
  type StickerMorphSource,
} from './stickerMorphLogic';
import {
  resolveStickerPerformanceScript,
  type StickerPerformanceScript,
} from './stickerPerformanceScripts';
import { renderStickerPropSvg } from './stickerPropsSvg';
import { playWarmAtelierSound } from '../social/warmSound';

export interface StickerMorphTriggerPayload {
  stickerId: string;
  role: StickerMorphRole;
  senderName?: string;
  source?: StickerMorphSource;
}

export interface StickerPerformanceHost {
  setStickerPerformance?: (script: StickerPerformanceScript, progress01: number) => void;
  clearStickerPerformance?: () => void;
}

export interface StickerMorphStageOptions {
  stageEl?: HTMLElement | null;
  getTarget?: () => { target: StickerPerformanceHost | null; is3d: boolean };
  getAccessoryPresence?: () => {
    hasHeadTopAccessory: boolean;
    hasFaceAccessory: boolean;
  };
  getSuppressionState: () => {
    dnd: boolean;
    quietMode: boolean;
    privacyActive: boolean;
    fullscreenYielded: boolean;
    displaySleeping: boolean;
  };
  isMuted?: () => boolean;
  onOverlayLayoutChange?: () => void;
}

export interface StickerMorphStageController {
  trigger: (payload: StickerMorphTriggerPayload) => boolean;
  tryHandleClick: (clientX: number, clientY: number) => boolean;
  cancel: () => void;
  isActive: () => boolean;
  getPhase: () => MorphPhase;
  getActiveScript: () => StickerPerformanceScript | null;
  destroy: () => void;
}

function makeSvgSparkle(size: number, fill: string, stroke = '#242537'): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 2L14.7 9.3L22 12L14.7 14.7L12 22L9.3 14.7L2 12L9.3 9.3L12 2Z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

function makeSvgHeart(size: number, fill = '#FF9EB5'): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 20.5s-7.5-4.8-9.2-9.2C1.6 8.2 3.5 5 6.8 5c2 0 3.7 1.1 5.2 2.8C13.5 6.1 15.2 5 17.2 5c3.3 0 5.2 3.2 4 6.3-1.7 4.4-9.2 9.2-9.2 9.2Z" fill="${fill}" stroke="#242537" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}

function makeSvgBubble(size: number): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#E8F6FF" fill-opacity="0.86" stroke="#5B95C9" stroke-width="1.7"/><path d="M8.5 8.8a4.2 4.2 0 0 1 3.4-1.6" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round"/></svg>`;
}

/**
 * Live-cat sticker performance overlay stage.
 * HARD RULE: Never hides the host cat canvas (`opacity` stays 1, zero static `<img>` replacement).
 * Drives the live 2D/3D engine via `setStickerPerformance(script, progress01)` and renders
 * hand-drawn SVG props + comic speech bubble + semantic particles above the live cat.
 */
export function initStickerMorphStage(opts: StickerMorphStageOptions): StickerMorphStageController {
  const stageEl = opts.stageEl ?? document.getElementById('sticker-morph-stage');
  let particleTimers = new Set<number>();
  let tapAnimTimer: number | null = null;
  let lastTapAt = 0;
  let rafId: number | null = null;
  let activeScript: StickerPerformanceScript | null = null;
  let boundHost: StickerPerformanceHost | null = null;

  let slotEl: HTMLDivElement | null = null;
  let speechBubbleEl: HTMLDivElement | null = null;
  let speechDotEl: HTMLSpanElement | null = null;
  let speechSenderEl: HTMLSpanElement | null = null;
  let speechTextEl: HTMLSpanElement | null = null;
  let hitBoxEl: HTMLDivElement | null = null;
  let tapWrapEl: HTMLDivElement | null = null;
  let propLayerEl: HTMLDivElement | null = null;
  let particlesEl: HTMLDivElement | null = null;

  const setParticleTimer = (fn: () => void, ms: number): number => {
    const id = window.setTimeout(() => {
      particleTimers.delete(id);
      fn();
    }, ms);
    particleTimers.add(id);
    return id;
  };

  const clearParticleTimers = (): void => {
    for (const id of particleTimers) {
      window.clearTimeout(id);
    }
    particleTimers.clear();
  };

  const clearParticles = (): void => {
    clearParticleTimers();
    if (particlesEl) {
      particlesEl.innerHTML = '';
    }
  };

  const stopEngineLoop = (): void => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const clearHostPerformance = (): void => {
    stopEngineLoop();
    const currentTarget = opts.getTarget?.().target ?? null;
    if (boundHost && boundHost !== currentTarget) {
      boundHost.clearStickerPerformance?.();
    }
    currentTarget?.clearStickerPerformance?.();
    boundHost = null;
    activeScript = null;
  };

  const pushHostPerformanceFrame = (): void => {
    if (!activeScript) return;
    const target = opts.getTarget?.().target ?? null;
    if (boundHost && boundHost !== target) {
      boundHost.clearStickerPerformance?.();
    }
    boundHost = target;
    target?.setStickerPerformance?.(activeScript, scheduler.getProgress01());
  };

  const startEngineLoop = (script: StickerPerformanceScript): void => {
    activeScript = script;
    pushHostPerformanceFrame();
    stopEngineLoop();
    const tick = () => {
      if (!activeScript || scheduler.getPhase() === 'idle') {
        rafId = null;
        return;
      }
      pushHostPerformanceFrame();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  };

  const ensureDom = (): boolean => {
    if (!stageEl) return false;
    if (slotEl) return true;

    stageEl.innerHTML = '';
    slotEl = document.createElement('div');
    slotEl.className = 'sm-slot sm-live-slot';

    particlesEl = document.createElement('div');
    particlesEl.className = 'sm-particles';

    speechBubbleEl = document.createElement('div');
    speechBubbleEl.id = 'momoyu-sticker-speech';
    speechBubbleEl.className = 'sm-speech-bubble hidden';
    speechBubbleEl.setAttribute('role', 'status');

    speechDotEl = document.createElement('span');
    speechDotEl.className = 'sm-speech-dot';
    speechDotEl.setAttribute('aria-hidden', 'true');

    speechSenderEl = document.createElement('span');
    speechSenderEl.className = 'sm-speech-sender hidden';

    speechTextEl = document.createElement('span');
    speechTextEl.className = 'sm-speech-text';

    const tailEl = document.createElement('span');
    tailEl.className = 'sm-speech-tail';
    tailEl.setAttribute('aria-hidden', 'true');

    speechBubbleEl.append(speechDotEl, speechSenderEl, speechTextEl, tailEl);

    hitBoxEl = document.createElement('div');
    hitBoxEl.className = 'sm-hit-box';
    hitBoxEl.setAttribute('role', 'button');
    hitBoxEl.setAttribute('aria-label', '点击和小猫互动');

    tapWrapEl = document.createElement('div');
    tapWrapEl.className = 'sm-tap-wrap';

    propLayerEl = document.createElement('div');
    propLayerEl.className = 'sm-prop-layer';

    tapWrapEl.appendChild(propLayerEl);
    hitBoxEl.appendChild(tapWrapEl);
    slotEl.append(hitBoxEl, particlesEl);
    stageEl.append(speechBubbleEl, slotEl);

    hitBoxEl.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation();
    });
    hitBoxEl.addEventListener('mousedown', (ev) => {
      ev.stopPropagation();
    });
    hitBoxEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      handleInteractiveTap();
    });

    return true;
  };

  const layoutSlot = (): number => {
    if (!stageEl || !slotEl) return 140;
    const parent = stageEl.parentElement;
    const rect = (parent ?? stageEl).getBoundingClientRect();
    const stageW = rect.width || window.innerWidth || 320;
    const stageH = rect.height || window.innerHeight || 280;
    const stageMin = Math.min(stageW, stageH);

    // Reserve safe top headroom so the comic speech bubble above the cat is never clipped
    const topPad = 48;
    const bottomPad = 12;
    const availH = Math.max(96, stageH - topPad - bottomPad);
    const availW = Math.max(96, stageW - 24);
    const rawSize = Math.round(stageMin * 0.58);
    const size = Math.min(availH, availW, Math.max(112, Math.min(168, rawSize)));

    const idealTop = Math.round(stageH * 0.56 - size * 0.5);
    const clampedTop = Math.max(topPad, Math.min(stageH - bottomPad - size, idealTop));

    slotEl.style.width = `${size}px`;
    slotEl.style.height = `${size}px`;
    slotEl.style.top = `${clampedTop}px`;
    slotEl.style.left = '50%';
    return size;
  };

  const spawnParticle = (
    html: string,
    className: string,
    vars: Record<string, string>,
    lifetimeMs: number,
  ): void => {
    if (!particlesEl) return;
    const node = document.createElement('span');
    node.className = `sm-particle ${className}`;
    node.innerHTML = html;
    for (const [k, v] of Object.entries(vars)) {
      node.style.setProperty(k, v);
    }
    particlesEl.appendChild(node);
    setParticleTimer(() => {
      node.remove();
    }, lifetimeMs);
  };

  const spawnEntryBurst = (accentColor: string): void => {
    const bursts = [
      { angle: -142, dist: 76, size: 16, color: accentColor, delay: 0 },
      { angle: -34, dist: 78, size: 15, color: '#FFCF45', delay: 12 },
    ];
    for (const p of bursts) {
      const rad = (p.angle * Math.PI) / 180;
      const dx = Math.round(Math.cos(rad) * p.dist);
      const dy = Math.round(Math.sin(rad) * p.dist);
      spawnParticle(
        makeSvgSparkle(p.size, p.color),
        'sm-p-poof',
        {
          '--dx': `${dx}px`,
          '--dy': `${dy}px`,
          '--delay': `${p.delay}ms`,
        },
        380 + p.delay,
      );
    }
  };

  const spawnTapSparkles = (): void => {
    const bursts = [
      { angle: -120, dist: 46, size: 14, color: '#FFCF45' },
      { angle: -28, dist: 48, size: 13, color: '#FFB99E' },
      { angle: 26, dist: 42, size: 12, color: '#FFFDF1' },
    ];
    for (const p of bursts) {
      const rad = (p.angle * Math.PI) / 180;
      spawnParticle(
        makeSvgSparkle(p.size, p.color),
        'sm-p-poof',
        {
          '--dx': `${Math.round(Math.cos(rad) * p.dist)}px`,
          '--dy': `${Math.round(Math.sin(rad) * p.dist)}px`,
          '--delay': '0ms',
        },
        360,
      );
    }
  };

  const startScriptParticles = (script: StickerPerformanceScript): void => {
    clearParticleTimers();
    if (!particlesEl) return;
    const kind = script.particles;

    // 20 暗中观察: strictly minimal, zero distracting particles
    if (kind === 'peek_glint') return;

    if (kind === 'lightning_zaps' || kind === 'impact_stars' || kind === 'purple_sparks' || kind === 'cool_glint') {
      const col = kind === 'purple_sparks' ? '#9B6BFF' : kind === 'cool_glint' ? '#FFFDF1' : '#FFCF45';
      const emitZap = () => {
        for (const [dx, dy, sz] of [
          [-56, -44, 15],
          [58, -38, 14],
          [-48, 16, 12],
        ] as Array<[number, number, number]>) {
          spawnParticle(makeSvgSparkle(sz, col), 'sm-p-bounce-star', { '--dx': `${dx}px`, '--dy': `${dy}px` }, 520);
        }
      };
      for (const t of [120, 1080, 2040]) setParticleTimer(emitZap, t);
      return;
    }

    if (kind === 'steam_puffs') {
      // Strictly above head only (never under chin!)
      for (const s of [
        { t: 100, x: -24 },
        { t: 700, x: 24 },
        { t: 1400, x: -16 },
        { t: 2100, x: 20 },
      ]) {
        setParticleTimer(() => {
          spawnParticle(makeSvgSparkle(13, '#FFCF45'), 'sm-p-rise-burn', { '--ox': `${s.x}px`, '--oy': '-92%' }, 840);
        }, s.t);
      }
      return;
    }

    if (kind === 'coffee_steam' || kind === 'food_hearts' || kind === 'gentle_petals') {
      const hearts = [
        { t: 80, x: -64, y: -12, fill: '#FF9EB5', size: 17 },
        { t: 620, x: 64, y: -18, fill: '#FFCF45', size: 15 },
        { t: 1440, x: -58, y: -22, fill: '#FF9EB5', size: 16 },
      ];
      for (const h of hearts) {
        setParticleTimer(() => {
          spawnParticle(makeSvgHeart(h.size, h.fill), 'sm-p-float-heart', { '--ox': `${h.x}px`, '--oy': `${h.y}px` }, 1120);
        }, h.t);
      }
      return;
    }

    if (kind === 'confetti_stars' || kind === 'gold_sparkles' || kind === 'coin_sparkles' || kind === 'melon_crunch') {
      const colors = kind === 'melon_crunch' ? ['#F25C54', '#FFCF45', '#58B970'] : ['#FFCF45', '#7CE3C4', '#FFB99E'];
      const emit = () => {
        colors.forEach((c, idx) => {
          const rad = ((-135 + idx * 45) * Math.PI) / 180;
          spawnParticle(
            makeSvgSparkle(13, c),
            'sm-p-bounce-star',
            { '--dx': `${Math.round(Math.cos(rad) * 52)}px`, '--dy': `${Math.round(Math.sin(rad) * 52)}px` },
            540,
          );
        });
      };
      for (const t of [140, 1120, 2100]) setParticleTimer(emit, t);
      return;
    }

    if (kind === 'soul_wisp' || kind === 'water_droplets' || kind === 'rain_drops') {
      for (const b of [
        { t: 120, x: 38, y: -26, size: 15 },
        { t: 920, x: -36, y: -30, size: 13 },
        { t: 1780, x: 34, y: -22, size: 14 },
      ]) {
        setParticleTimer(() => {
          spawnParticle(makeSvgBubble(b.size), 'sm-p-dream-bubble', { '--ox': `${b.x}px`, '--oy': `${b.y}px` }, 1200);
        }, b.t);
      }
    }
  };

  const applyPerformanceVisual = (
    req: StickerMorphRequest,
    animClass: 'sm-pop-in' | 'sm-hot-swap',
  ): StickerPerformanceScript | null => {
    const script = resolveStickerPerformanceScript(req.stickerId);
    if (!script) return null;
    if (
      !ensureDom() ||
      !stageEl ||
      !propLayerEl ||
      !speechBubbleEl ||
      !speechDotEl ||
      !speechSenderEl ||
      !speechTextEl ||
      !hitBoxEl
    ) {
      return script;
    }

    layoutSlot();
    const accPresence = opts.getAccessoryPresence?.();
    const propSpec = renderStickerPropSvg(script, accPresence);
    propLayerEl.className = `sm-prop-layer sm-prop-anchor-${propSpec.anchor}`;
    propLayerEl.dataset.propId = propSpec.propId;
    propLayerEl.dataset.anchor = propSpec.anchor;
    propLayerEl.style.setProperty('--sm-accent', script.accentColor);
    propLayerEl.style.setProperty('--sm-head-lift', `${-propSpec.headLiftPx}px`);
    propLayerEl.innerHTML = propSpec.svgHtml;
    void propLayerEl.offsetWidth;
    propLayerEl.classList.add(animClass);

    hitBoxEl.title = script.speechText;
    speechDotEl.style.background = script.accentColor;
    speechTextEl.textContent = script.speechText;
    speechBubbleEl.style.setProperty('--sm-accent', script.accentColor);
    speechBubbleEl.dataset.role = req.role;
    speechBubbleEl.classList.remove('hidden', 'sm-bubble-exit');

    if (req.role === 'guest' && req.senderName) {
      speechSenderEl.textContent = `${req.senderName}：`;
      speechSenderEl.classList.remove('hidden');
    } else {
      speechSenderEl.textContent = '';
      speechSenderEl.classList.add('hidden');
    }

    stageEl.dataset.morphPhase = animClass === 'sm-hot-swap' ? 'hot-swap' : 'poof-in';
    stageEl.dataset.morphMotion = req.motion;
    stageEl.dataset.morphSticker = script.id;
    stageEl.dataset.morphRole = req.role;
    stageEl.classList.remove('hidden');
    stageEl.classList.add('active');
    stageEl.setAttribute('aria-hidden', 'false');
    opts.onOverlayLayoutChange?.();
    return script;
  };

  const handleInteractiveTap = (): boolean => {
    const now = performance.now();
    if (now - lastTapAt < 180) return true;
    const res = scheduler.handleTap();
    if (!res.accepted) return false;
    lastTapAt = now;

    if (tapWrapEl) {
      tapWrapEl.classList.remove('sm-tap-bounce');
      void tapWrapEl.offsetWidth;
      tapWrapEl.classList.add('sm-tap-bounce');
      if (tapAnimTimer !== null) window.clearTimeout(tapAnimTimer);
      tapAnimTimer = window.setTimeout(() => {
        tapAnimTimer = null;
        tapWrapEl?.classList.remove('sm-tap-bounce');
      }, 240);
    }
    spawnTapSparkles();
    playWarmAtelierSound('boop', opts.isMuted?.());
    return true;
  };

  const scheduler = new StickerMorphQueueScheduler({
    onEnterStart: (req) => {
      clearParticles();
      const script = applyPerformanceVisual(req, 'sm-pop-in');
      if (script) {
        startEngineLoop(script);
        spawnEntryBurst(script.accentColor);
      }
      playWarmAtelierSound('boop', opts.isMuted?.());
    },
    onHotSwap: (req) => {
      clearParticles();
      const script = applyPerformanceVisual(req, 'sm-hot-swap');
      if (script) {
        startEngineLoop(script);
        spawnEntryBurst(script.accentColor);
      }
      playWarmAtelierSound('boop', opts.isMuted?.());
    },
    onEnterPerform: (req) => {
      if (stageEl) {
        stageEl.dataset.morphPhase = 'perform';
      }
      if (propLayerEl) {
        propLayerEl.classList.remove('sm-pop-in', 'sm-hot-swap');
        propLayerEl.classList.add(`sm-motion-${req.motion}`);
      }
      if (activeScript) {
        startScriptParticles(activeScript);
      }
    },
    onEnterRestore: () => {
      clearParticles();
      if (stageEl) {
        stageEl.dataset.morphPhase = 'restore';
        stageEl.classList.remove('active');
      }
      if (propLayerEl) {
        propLayerEl.classList.add('sm-restore-out');
      }
      if (speechBubbleEl && !speechBubbleEl.classList.contains('hidden')) {
        speechBubbleEl.classList.add('sm-bubble-exit');
      }
    },
    onIdle: () => {
      clearParticles();
      clearHostPerformance();
      if (tapAnimTimer !== null) {
        window.clearTimeout(tapAnimTimer);
        tapAnimTimer = null;
      }
      if (propLayerEl) {
        propLayerEl.className = 'sm-prop-layer';
        propLayerEl.innerHTML = '';
        delete propLayerEl.dataset.propId;
        delete propLayerEl.dataset.anchor;
      }
      if (tapWrapEl) {
        tapWrapEl.classList.remove('sm-tap-bounce');
      }
      if (speechBubbleEl) {
        speechBubbleEl.classList.add('hidden');
        speechBubbleEl.classList.remove('sm-bubble-exit');
      }
      if (speechSenderEl) {
        speechSenderEl.textContent = '';
        speechSenderEl.classList.add('hidden');
      }
      if (stageEl) {
        stageEl.classList.remove('active');
        stageEl.classList.add('hidden');
        stageEl.setAttribute('aria-hidden', 'true');
        delete stageEl.dataset.morphPhase;
        delete stageEl.dataset.morphMotion;
        delete stageEl.dataset.morphSticker;
        delete stageEl.dataset.morphRole;
      }
      opts.onOverlayLayoutChange?.();
    },
  });

  const trigger = (payload: StickerMorphTriggerPayload): boolean => {
    const script = resolveStickerPerformanceScript(payload.stickerId);
    if (!script) return false;
    const entry = getStickerById(script.id);
    const source: StickerMorphSource =
      payload.source ?? (payload.role === 'guest' ? 'incoming' : 'outgoing');
    const sup = evaluateStickerMorphSuppression({
      ...opts.getSuppressionState(),
      source,
    });
    if (sup.suppressed) {
      return false;
    }
    scheduler.enqueue({
      stickerId: script.id,
      label: script.speechText,
      motion: entry?.motion ?? 'bounce',
      role: payload.role,
      senderName: payload.senderName?.trim() || undefined,
      source,
    });
    return true;
  };

  const tryHandleClick = (clientX: number, clientY: number): boolean => {
    if (!stageEl || !hitBoxEl || !stageEl.classList.contains('active')) return false;
    const rect = hitBoxEl.getBoundingClientRect();
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return handleInteractiveTap();
    }
    return false;
  };

  const onResize = () => {
    if (stageEl && !stageEl.classList.contains('hidden')) {
      layoutSlot();
    }
  };
  window.addEventListener('resize', onResize);

  void MORPH_TIMING;

  return {
    trigger,
    tryHandleClick,
    cancel: () => scheduler.cancel(),
    isActive: () => scheduler.getPhase() !== 'idle',
    getPhase: () => scheduler.getPhase(),
    getActiveScript: () => activeScript,
    destroy: () => {
      window.removeEventListener('resize', onResize);
      scheduler.destroy();
      clearHostPerformance();
    },
  };
}
