import { KuroCatEngine } from '../catEngine';
import type { CatSkinConfig } from '../catSkins';
import { drawAccessories2D } from '../wardrobeAccessories';
import { drawHeterochromiaEyeOverlay2D } from '../wardrobeParts2d';
import type { AccessoryLoadout } from '../wardrobeTypes';
import {
  buildLoadoutFromSquareCard,
  buildSkinConfigFromSquareCard,
  type SquareCatCard,
} from './catSquareData';

export interface SquareCatStageHandle {
  triggerPurrSmile: () => void;
  refresh: () => void;
  isRunning: () => boolean;
  destroy: () => void;
}

export interface SquareCatStageOptions {
  /** 'animated' for /square/ web cards (IntersectionObserver gated rAF); 'compact' for avatar/companion cards (first frame synchronous + 1.2s burst on hover/pet) */
  mode?: 'animated' | 'compact';
  sizeCss?: number;
  /** 'head' for head close-up avatars (hides desk/keyboard); 'bust' for upper-body portrait; 'none' for full mini-desk stage */
  framing?: 'none' | 'head' | 'bust' | 'portrait';
  renderScale?: number;
  skinOverride?: CatSkinConfig;
  loadoutOverride?: AccessoryLoadout;
}

/**
 * Shared 1:1 square 2D live cat mini-stage renderer for /square/, Companion Panel, and Landing Page.
 * Uses KuroCatEngine + drawAccessories2D + drawHeterochromiaEyeOverlay2D with strict 1:1 DPR-aware sizing (zero stretching).
 */
export function mountSquareCatStage(
  canvas: HTMLCanvasElement,
  card: Pick<SquareCatCard, 'breed' | 'recipe' | 'displayName'>,
  opts: SquareCatStageOptions = {},
): SquareCatStageHandle {
  const mode = opts.mode || 'animated';
  const framing = opts.framing || 'none';
  const skin = opts.skinOverride || buildSkinConfigFromSquareCard(card);
  const loadout = opts.loadoutOverride || buildLoadoutFromSquareCard(card);
  const hasAcc = Boolean(loadout.headTop || loadout.face || loadout.neck || loadout.deskProp || loadout.headset);

  const cssSize = opts.sizeCss || canvas.clientWidth || 112;
  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;

  const engine = new KuroCatEngine(canvas, {
    embedded: true,
    allowDeepSleepFreeze: false,
    observeResize: mode !== 'compact',
  });
  engine.setFpsCap(mode === 'compact' ? 24 : 30);
  engine.setAvatarFraming(framing);
  engine.setRenderScale(opts.renderScale ?? (framing === 'head' ? 1.04 : 0.95));
  engine.setMouseVisible(false);
  engine.setKeyboardConfig('65', 'cat', true);
  engine.setCatAppearance(skin.id || card.breed, skin);
  engine.setHeadphones(Boolean(loadout.headset));

  let animPhase = 0;
  let lastTs = performance.now();
  let running = false;
  let compactStopTimer: number | null = null;
  let destroyed = false;

  engine.onAfterRender = () => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawHeterochromiaEyeOverlay2D(ctx, engine, skin, { inCatSpace: false });
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    animPhase = (animPhase + dt) % 628;
    if (hasAcc) {
      drawAccessories2D(ctx, engine, loadout, animPhase, false, false);
    }
  };

  const startLoop = () => {
    if (destroyed || running) return;
    running = true;
    lastTs = performance.now();
    engine.start();
  };

  const stopLoop = () => {
    if (!running) return;
    running = false;
    engine.stop();
  };

  const renderSingleFrame = () => {
    if (destroyed) return;
    lastTs = performance.now();
    engine.renderOnce();
  };

  let observer: IntersectionObserver | null = null;

  if (mode === 'compact') {
    // Render crisp first frame synchronously with 0 active rAF loops to save CPU
    renderSingleFrame();
  } else if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) startLoop();
          else stopLoop();
        }
      },
      { rootMargin: '60px' },
    );
    observer.observe(canvas);
    startLoop();
  } else {
    startLoop();
  }

  const triggerPurrSmile = () => {
    if (destroyed) return;
    startLoop();
    engine.triggerHappyDemo(1150);
    if (mode === 'compact') {
      if (compactStopTimer !== null) window.clearTimeout(compactStopTimer);
      compactStopTimer = window.setTimeout(() => {
        compactStopTimer = null;
        if (destroyed) return;
        engine.triggerWakeDemo();
        renderSingleFrame();
        stopLoop();
      }, 1250);
    }
  };

  return {
    triggerPurrSmile,
    refresh: renderSingleFrame,
    isRunning: () => running,
    destroy: () => {
      destroyed = true;
      if (compactStopTimer !== null) {
        window.clearTimeout(compactStopTimer);
        compactStopTimer = null;
      }
      observer?.disconnect();
      observer = null;
      running = false;
      engine.destroy();
    },
  };
}
