import { getStickerById, type StickerMotion } from './stickerCatalog';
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

function makeSvgCloud(size: number, fill = '#FFFDF1', stroke = '#242537'): string {
  return `<svg width="${size}" height="${Math.round(size * 0.72)}" viewBox="0 0 32 23" fill="none" aria-hidden="true"><path d="M9.5 19.5h13.5a5 5 0 0 0 .8-9.9A6.6 6.6 0 0 0 11 7.2a5.2 5.2 0 0 0-1.5 12.3Z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
}

function makeSvgFlame(size: number): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12.5 2.5c1.5 3.2 5.2 5.2 5.2 10.1a5.7 5.7 0 1 1-11.4 0c0-2.6 1.2-4.6 2.5-6.2.4 1.6 1.5 2.5 2.6 2.5-.5-2.1.1-4.5 1.1-6.4Z" fill="#FF8C42" stroke="#242537" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 12.2c1.1 1.4 2.2 2.4 2.2 4.1a2.2 2.2 0 1 1-4.4 0c0-1.4.8-2.6 2.2-4.1Z" fill="#FFDF6B"/></svg>`;
}

function makeSvgHeart(size: number, fill = '#FF9EB5'): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 20.5s-7.5-4.8-9.2-9.2C1.6 8.2 3.5 5 6.8 5c2 0 3.7 1.1 5.2 2.8C13.5 6.1 15.2 5 17.2 5c3.3 0 5.2 3.2 4 6.3-1.7 4.4-9.2 9.2-9.2 9.2Z" fill="${fill}" stroke="#242537" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}

function makeSvgBubble(size: number): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#E8F6FF" fill-opacity="0.86" stroke="#5B95C9" stroke-width="1.7"/><path d="M8.5 8.8a4.2 4.2 0 0 1 3.4-1.6" stroke="#FFFFFF" stroke-width="1.9" stroke-linecap="round"/></svg>`;
}

function makeSvgSighCloud(size: number): string {
  return `<svg width="${size}" height="${Math.round(size * 0.78)}" viewBox="0 0 28 22" fill="none" aria-hidden="true"><path d="M8.5 17.5h11a4.5 4.5 0 0 0 .6-8.9A5.5 5.5 0 0 0 9.6 7.4a4.5 4.5 0 0 0-1.1 10.1Z" fill="#EDE7DF" stroke="#6E655E" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.5 19.5c-1.4.6-2.5.7-3.6.3" stroke="#6E655E" stroke-width="1.4" stroke-linecap="round"/></svg>`;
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
      { kind: 'star', angle: -142, dist: 76, size: 18, color: accentColor, delay: 0 },
      { kind: 'star', angle: -34, dist: 78, size: 16, color: '#FFCF45', delay: 12 },
      { kind: 'cloud', angle: -92, dist: 68, size: 22, color: '#FFFDF1', delay: 0 },
    ];
    for (const p of bursts) {
      const rad = (p.angle * Math.PI) / 180;
      const dx = Math.round(Math.cos(rad) * p.dist);
      const dy = Math.round(Math.sin(rad) * p.dist);
      const html = p.kind === 'cloud' ? makeSvgCloud(p.size, p.color) : makeSvgSparkle(p.size, p.color);
      spawnParticle(
        html,
        'sm-p-poof',
        {
          '--dx': `${dx}px`,
          '--dy': `${dy}px`,
          '--delay': `${p.delay}ms`,
        },
        420 + p.delay,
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

  const startSemanticParticles = (motion: StickerMotion): void => {
    clearParticleTimers();
    if (!particlesEl) return;

    if (motion === 'poke') {
      const emitRings = () => {
        spawnParticle('', 'sm-p-ripple', { '--rx': '66px', '--ry': '-2px', '--delay': '0ms' }, 620);
        spawnParticle('', 'sm-p-ripple sm-p-ripple-2', { '--rx': '66px', '--ry': '-2px', '--delay': '110ms' }, 720);
      };
      for (const t of [160, 1060, 1960]) {
        setParticleTimer(emitRings, t);
      }
      return;
    }

    if (motion === 'burn') {
      const slots = [
        { t: 0, kind: 'steam', x: -30 },
        { t: 180, kind: 'flame', x: 6 },
        { t: 360, kind: 'steam', x: 32 },
        { t: 740, kind: 'flame', x: -20 },
        { t: 1120, kind: 'steam', x: 18 },
        { t: 1520, kind: 'flame', x: -4 },
        { t: 1920, kind: 'steam', x: 28 },
        { t: 2320, kind: 'flame', x: -24 },
      ];
      for (const s of slots) {
        setParticleTimer(() => {
          const html = s.kind === 'flame' ? makeSvgFlame(20) : makeSvgCloud(22, '#FFFDF1');
          spawnParticle(
            html,
            'sm-p-rise-burn',
            { '--ox': `${s.x}px`, '--oy': '-46%' },
            960,
          );
        }, s.t);
      }
      return;
    }

    if (motion === 'cozy') {
      const hearts = [
        { t: 0, x: -72, y: -6, fill: '#FF9EB5', size: 18 },
        { t: 240, x: 70, y: -14, fill: '#FFB5C6', size: 17 },
        { t: 520, x: -64, y: -26, fill: '#FF8AA6', size: 16 },
        { t: 1260, x: 68, y: -8, fill: '#FF9EB5', size: 18 },
        { t: 1780, x: -70, y: -16, fill: '#FFB5C6', size: 17 },
        { t: 2240, x: 64, y: -24, fill: '#FF8AA6', size: 16 },
      ];
      for (const h of hearts) {
        setParticleTimer(() => {
          spawnParticle(
            makeSvgHeart(h.size, h.fill),
            'sm-p-float-heart',
            { '--ox': `${h.x}px`, '--oy': `${h.y}px` },
            1180,
          );
        }, h.t);
      }
      return;
    }

    if (motion === 'bounce') {
      const colors = ['#FFCF45', '#7CE3C4', '#FFB99E', '#FFCF45', '#FF9EB5'];
      const emitConfetti = () => {
        const angles = [-142, -110, -70, -38, -90];
        angles.forEach((deg, idx) => {
          const rad = (deg * Math.PI) / 180;
          const dist = 42 + (idx % 3) * 12;
          spawnParticle(
            makeSvgSparkle(12 + (idx % 2) * 2, colors[idx]),
            'sm-p-bounce-star',
            {
              '--dx': `${Math.round(Math.cos(rad) * dist)}px`,
              '--dy': `${Math.round(Math.sin(rad) * dist) - 10}px`,
            },
            560,
          );
        });
      };
      for (const t of [140, 1120, 2100]) {
        setParticleTimer(emitConfetti, t);
      }
      return;
    }

    if (motion === 'float') {
      const bubbles = [
        { t: 80, x: 36, y: -16, size: 17 },
        { t: 680, x: -34, y: -24, size: 13 },
        { t: 1460, x: 32, y: -18, size: 16 },
        { t: 2140, x: -30, y: -20, size: 12 },
      ];
      for (const b of bubbles) {
        setParticleTimer(() => {
          spawnParticle(
            makeSvgBubble(b.size),
            'sm-p-dream-bubble',
            { '--ox': `${b.x}px`, '--oy': `${b.y}px` },
            1350,
          );
        }, b.t);
      }
      return;
    }

    if (motion === 'shrug') {
      const sighs = [
        { t: 180, x: 42, y: -32, size: 22 },
        { t: 1480, x: 44, y: -28, size: 19 },
      ];
      for (const s of sighs) {
        setParticleTimer(() => {
          spawnParticle(
            makeSvgSighCloud(s.size),
            'sm-p-sigh-cloud',
            { '--ox': `${s.x}px`, '--oy': `${s.y}px` },
            1150,
          );
        }, s.t);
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
      startSemanticParticles(req.motion);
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
