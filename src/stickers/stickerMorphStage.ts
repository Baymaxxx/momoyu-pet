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
import { playWarmAtelierSound } from '../social/warmSound';

export interface StickerMorphTriggerPayload {
  stickerId: string;
  role: StickerMorphRole;
  senderName?: string;
  source?: StickerMorphSource;
}

export interface StickerMorphStageOptions {
  stageEl?: HTMLElement | null;
  getSuppressionState: () => {
    dnd: boolean;
    quietMode: boolean;
    privacyActive: boolean;
    fullscreenYielded: boolean;
    displaySleeping: boolean;
  };
  isMuted?: () => boolean;
}

export interface StickerMorphStageController {
  trigger: (payload: StickerMorphTriggerPayload) => boolean;
  tryHandleClick: (clientX: number, clientY: number) => boolean;
  cancel: () => void;
  isActive: () => boolean;
  getPhase: () => MorphPhase;
  destroy: () => void;
}

function getHostCatCanvases(): HTMLElement[] {
  const ids = ['pet-canvas', 'pet-canvas-3d', 'pet-canvas-chanke'];
  const out: HTMLElement[] = [];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) out.push(el);
  }
  return out;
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

export function initStickerMorphStage(opts: StickerMorphStageOptions): StickerMorphStageController {
  const stageEl = opts.stageEl ?? document.getElementById('sticker-morph-stage');
  let particleTimers = new Set<number>();
  let tapAnimTimer: number | null = null;
  let lastTapAt = 0;

  let slotEl: HTMLDivElement | null = null;
  let nameplateEl: HTMLDivElement | null = null;
  let hitBoxEl: HTMLDivElement | null = null;
  let tapWrapEl: HTMLDivElement | null = null;
  let motionWrapEl: HTMLDivElement | null = null;
  let imgEl: HTMLImageElement | null = null;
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

  const setHostCatPhase = (mode: 'normal' | 'squash' | 'hidden' | 'rebound'): void => {
    const canvases = getHostCatCanvases();
    for (const el of canvases) {
      el.classList.remove(
        'sticker-morph-host-squash',
        'sticker-morph-host-hidden',
        'sticker-morph-host-rebound',
      );
      if (mode === 'squash') {
        void el.offsetWidth;
        el.classList.add('sticker-morph-host-squash');
      } else if (mode === 'hidden') {
        el.classList.add('sticker-morph-host-hidden');
      } else if (mode === 'rebound') {
        void el.offsetWidth;
        el.classList.add('sticker-morph-host-rebound');
      }
    }
  };

  const ensureDom = (): boolean => {
    if (!stageEl) return false;
    if (slotEl) return true;

    stageEl.innerHTML = '';
    slotEl = document.createElement('div');
    slotEl.className = 'sm-slot';

    particlesEl = document.createElement('div');
    particlesEl.className = 'sm-particles';

    nameplateEl = document.createElement('div');
    nameplateEl.className = 'sm-nameplate hidden';

    hitBoxEl = document.createElement('div');
    hitBoxEl.className = 'sm-hit-box';
    hitBoxEl.setAttribute('role', 'button');
    hitBoxEl.setAttribute('aria-label', '点击和小猫互动');

    tapWrapEl = document.createElement('div');
    tapWrapEl.className = 'sm-tap-wrap';

    motionWrapEl = document.createElement('div');
    motionWrapEl.className = 'sm-motion-wrap';

    imgEl = document.createElement('img');
    imgEl.className = 'sm-sticker-img';
    imgEl.draggable = false;
    imgEl.alt = '';

    motionWrapEl.appendChild(imgEl);
    tapWrapEl.appendChild(motionWrapEl);
    hitBoxEl.appendChild(tapWrapEl);
    slotEl.append(hitBoxEl, particlesEl, nameplateEl);
    stageEl.appendChild(slotEl);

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

    // Spec: clamp(112px, 58% stageMinDim, 168px), top >= 48px, bottom >= 12px (zero text clipping!)
    const topPad = 48;
    const bottomPad = 14;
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

  const spawnPoofBurst = (): void => {
    // Spec: 6 particles (4 four-point stars + 2 soft outlined clouds), palette #FFCF45 / #FFB99E / #FFFDF1 + #242537 stroke
    const bursts = [
      { kind: 'star', angle: -142, dist: 84, size: 22, color: '#FFCF45', delay: 0 },
      { kind: 'star', angle: -34, dist: 86, size: 20, color: '#FFB99E', delay: 10 },
      { kind: 'star', angle: 28, dist: 82, size: 21, color: '#FFCF45', delay: 8 },
      { kind: 'star', angle: 150, dist: 80, size: 18, color: '#FFFDF1', delay: 14 },
      { kind: 'cloud', angle: -92, dist: 76, size: 28, color: '#FFFDF1', delay: 0 },
      { kind: 'cloud', angle: 176, dist: 78, size: 25, color: '#FFFDF1', delay: 12 },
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
        480 + p.delay,
      );
    }
  };

  const spawnTapSparkles = (): void => {
    // Spec: 3 small sparkles on click feedback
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

  const spawnConvergeStardust = (): void => {
    // Spec: 4 warm-gold stardust converging inward to center during restore
    const points = [
      { x: -48, y: -38, size: 13 },
      { x: 50, y: -34, size: 12 },
      { x: 44, y: 36, size: 13 },
      { x: -46, y: 34, size: 11 },
    ];
    for (const pt of points) {
      spawnParticle(
        makeSvgSparkle(pt.size, '#FFCF45'),
        'sm-p-converge',
        {
          '--sx': `${pt.x}px`,
          '--sy': `${pt.y}px`,
        },
        240,
      );
    }
  };

  const startSemanticParticles = (motion: StickerMotion): void => {
    clearParticleTimers();
    if (!particlesEl) return;

    if (motion === 'poke') {
      // 2 concentric warm-apricot outlined shockwave rings on the right at each poke apex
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
      // Alternating 3 cream steam puffs + warm-orange little flames rising 36px from top
      const slots = [
        { t: 0, kind: 'steam', x: -30 },
        { t: 160, kind: 'flame', x: 6 },
        { t: 320, kind: 'steam', x: 32 },
        { t: 680, kind: 'flame', x: -20 },
        { t: 1020, kind: 'steam', x: 18 },
        { t: 1380, kind: 'flame', x: -4 },
        { t: 1760, kind: 'steam', x: 28 },
        { t: 2120, kind: 'flame', x: -24 },
      ];
      for (const s of slots) {
        setParticleTimer(() => {
          const html = s.kind === 'flame' ? makeSvgFlame(22) : makeSvgCloud(24, '#FFFDF1');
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
      // 3 soft-pink glowing hearts rising 42px on both sides with gentle sine sway
      const hearts = [
        { t: 0, x: -72, y: -6, fill: '#FF9EB5', size: 20 },
        { t: 200, x: 70, y: -14, fill: '#FFB5C6', size: 19 },
        { t: 420, x: -64, y: -26, fill: '#FF8AA6', size: 17 },
        { t: 1120, x: 68, y: -8, fill: '#FF9EB5', size: 20 },
        { t: 1580, x: -70, y: -16, fill: '#FFB5C6', size: 19 },
        { t: 2020, x: 64, y: -24, fill: '#FF8AA6', size: 17 },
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
      // 5 warm-gold / mint / peach star sparkles on each jump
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
      for (const t of [140, 1060, 1980]) {
        setParticleTimer(emitConfetti, t);
      }
      return;
    }

    if (motion === 'float') {
      // 2 light-blue outlined dream bubbles drifting upward slowly
      const bubbles = [
        { t: 80, x: 36, y: -16, size: 17 },
        { t: 620, x: -34, y: -24, size: 13 },
        { t: 1360, x: 32, y: -18, size: 16 },
        { t: 1960, x: -30, y: -20, size: 12 },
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
      // 1-2 pale warm-gray sigh cloud bubbles drifting from top-right
      const sighs = [
        { t: 180, x: 42, y: -32, size: 22 },
        { t: 1380, x: 44, y: -28, size: 19 },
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

  const applyStickerVisual = (req: StickerMorphRequest, animClass: 'sm-pop-in' | 'sm-hot-swap'): void => {
    if (!ensureDom() || !stageEl || !imgEl || !motionWrapEl || !nameplateEl || !hitBoxEl) return;
    const entry = getStickerById(req.stickerId);
    if (!entry) return;

    layoutSlot();
    imgEl.src = entry.url;
    imgEl.alt = entry.label;
    hitBoxEl.title = entry.label;

    motionWrapEl.className = 'sm-motion-wrap';
    void motionWrapEl.offsetWidth;
    motionWrapEl.classList.add(animClass);

    if (req.role === 'guest' && req.senderName) {
      nameplateEl.textContent = `${req.senderName}发来`;
      nameplateEl.classList.remove('hidden', 'sm-nameplate-exit');
    } else {
      nameplateEl.textContent = '';
      nameplateEl.classList.add('hidden');
      nameplateEl.classList.remove('sm-nameplate-exit');
    }

    stageEl.dataset.morphPhase = animClass === 'sm-hot-swap' ? 'hot-swap' : 'poof-in';
    stageEl.dataset.morphMotion = req.motion;
    stageEl.dataset.morphSticker = req.stickerId;
    stageEl.dataset.morphRole = req.role;
    stageEl.classList.remove('hidden');
    stageEl.classList.add('active');
    stageEl.setAttribute('aria-hidden', 'false');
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
    onStartSquash: (req) => {
      ensureDom();
      clearParticles();
      if (stageEl) {
        stageEl.dataset.morphPhase = 'squash';
        stageEl.dataset.morphMotion = req.motion;
        stageEl.dataset.morphSticker = req.stickerId;
        stageEl.dataset.morphRole = req.role;
      }
      setHostCatPhase('squash');
    },
    onCatHideAndStickerPop: (req) => {
      // HARD RED LINE: At t = 130ms Poof instant, host cat goes opacity: 0 with ZERO transition tail!
      setHostCatPhase('hidden');
      applyStickerVisual(req, 'sm-pop-in');
      spawnPoofBurst();
      playWarmAtelierSound('boop', opts.isMuted?.());
    },
    onHotSwapPoof: (req) => {
      // Flicker-free hot swap: host cat stays hidden (opacity: 0)
      setHostCatPhase('hidden');
      clearParticles();
      applyStickerVisual(req, 'sm-hot-swap');
      spawnPoofBurst();
      playWarmAtelierSound('boop', opts.isMuted?.());
    },
    onEnterPerform: (req) => {
      if (!stageEl || !motionWrapEl) return;
      stageEl.dataset.morphPhase = 'perform';
      motionWrapEl.className = `sm-motion-wrap sm-motion-${req.motion}`;
      startSemanticParticles(req.motion);
    },
    onEnterRestore: () => {
      clearParticles();
      if (stageEl) {
        stageEl.dataset.morphPhase = 'restore';
        stageEl.classList.remove('active');
      }
      if (motionWrapEl) {
        motionWrapEl.className = 'sm-motion-wrap sm-restore-out';
      }
      if (nameplateEl && !nameplateEl.classList.contains('hidden')) {
        nameplateEl.classList.add('sm-nameplate-exit');
      }
      spawnConvergeStardust();
    },
    onRestoreShowCat: () => {
      setHostCatPhase('rebound');
    },
    onIdle: () => {
      clearParticles();
      if (tapAnimTimer !== null) {
        window.clearTimeout(tapAnimTimer);
        tapAnimTimer = null;
      }
      setHostCatPhase('normal');
      if (motionWrapEl) {
        motionWrapEl.className = 'sm-motion-wrap';
      }
      if (tapWrapEl) {
        tapWrapEl.classList.remove('sm-tap-bounce');
      }
      if (nameplateEl) {
        nameplateEl.classList.add('hidden');
        nameplateEl.classList.remove('sm-nameplate-exit');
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
    },
  });

  const trigger = (payload: StickerMorphTriggerPayload): boolean => {
    const entry = getStickerById(payload.stickerId);
    if (!entry) return false;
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
      stickerId: entry.id,
      label: entry.label,
      motion: entry.motion,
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

  // Keep reference to MORPH_TIMING for diagnostics
  void MORPH_TIMING;

  return {
    trigger,
    tryHandleClick,
    cancel: () => scheduler.cancel(),
    isActive: () => scheduler.getPhase() !== 'idle',
    getPhase: () => scheduler.getPhase(),
    destroy: () => {
      window.removeEventListener('resize', onResize);
      scheduler.destroy();
    },
  };
}
