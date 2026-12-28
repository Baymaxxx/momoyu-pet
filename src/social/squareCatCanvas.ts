import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';
import type { SquareCatCard } from './catSquareData';
import { getOfficialTrioAvatarUrl, resolveOfficialTrioBreed } from './officialTrioAvatars';

export interface SquareCatStageHandle {
  triggerPurrSmile: () => void;
  refresh: () => void;
  isRunning: () => boolean;
  destroy: () => void;
}

export interface SquareCatStageOptions {
  /** 'animated' for /square/ web cards; 'compact' for avatar/companion cards (0 idle CPU, short bounce on hover/click) */
  mode?: 'animated' | 'compact';
  sizeCss?: number;
  /** Framing hint retained for caller compatibility */
  framing?: 'none' | 'head' | 'bust' | 'portrait';
  renderScale?: number;
  skinOverride?: CatSkinConfig;
  loadoutOverride?: AccessoryLoadout;
}

const IMAGE_CACHE = new Map<string, HTMLImageElement>();

function loadOfficialPortrait(url: string, onLoaded: () => void): HTMLImageElement | null {
  if (typeof Image === 'undefined' || !url) return null;
  const cached = IMAGE_CACHE.get(url);
  if (cached) {
    if (!cached.complete) {
      cached.addEventListener('load', onLoaded, { once: true });
    }
    return cached;
  }
  const img = new Image();
  img.decoding = 'async';
  img.addEventListener('load', onLoaded, { once: true });
  img.src = url;
  IMAGE_CACHE.set(url, img);
  return img;
}

/**
 * Shared 1:1 DPR-aware official trio portrait stage renderer for /square/ and canvas avatar slots.
 * Uses the official Option B Retina trio assets (black / calico / ragdoll) with zero procedural 2D engine dependency.
 */
export function mountSquareCatStage(
  canvas: HTMLCanvasElement,
  card: Pick<SquareCatCard, 'breed' | 'recipe' | 'displayName'>,
  opts: SquareCatStageOptions = {},
): SquareCatStageHandle {
  const cssSize = Math.max(18, Math.round(opts.sizeCss || canvas.clientWidth || 112));
  const breed = resolveOfficialTrioBreed(opts.skinOverride?.id || card.breed);
  const avatarUrl = getOfficialTrioAvatarUrl(breed);
  const renderScale = Math.max(0.75, Math.min(1.25, opts.renderScale ?? 1));

  canvas.style.width = `${cssSize}px`;
  canvas.style.height = `${cssSize}px`;
  canvas.dataset.avatarRenderer = 'official-trio';
  canvas.dataset.breed = breed;

  let destroyed = false;
  let running = false;
  let rafId: number | null = null;
  let bounceStart = 0;
  let img: HTMLImageElement | null = null;

  const drawFrame = (bounceProgress = 0): void => {
    if (destroyed) return;
    const dpr = Math.max(2, typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2);
    const phys = Math.round(cssSize * dpr);
    if (canvas.width !== phys || canvas.height !== phys) {
      canvas.width = phys;
      canvas.height = phys;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    if (img && img.complete && img.naturalWidth > 0) {
      const pulse = bounceProgress > 0 && bounceProgress < 1
        ? Math.sin(bounceProgress * Math.PI) * Math.exp(-bounceProgress * 2.2)
        : 0;
      const sx = renderScale * (1 + 0.06 * pulse);
      const sy = renderScale * (1 - 0.05 * pulse);
      const dy = -cssSize * 0.045 * pulse;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(cssSize * 0.5, cssSize * 0.5 + dy);
      ctx.scale(sx, sy);
      ctx.drawImage(img, -cssSize * 0.5, -cssSize * 0.5, cssSize, cssSize);
    }
    ctx.restore();
  };

  img = loadOfficialPortrait(avatarUrl, () => drawFrame(0));
  drawFrame(0);

  const stopAnim = (): void => {
    running = false;
    if (rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const triggerPurrSmile = (): void => {
    if (destroyed || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }
    stopAnim();
    running = true;
    bounceStart = performance.now();
    const step = (now: number) => {
      if (destroyed || !running) return;
      const t = Math.min(1, (now - bounceStart) / 420);
      drawFrame(t);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        running = false;
        rafId = null;
        drawFrame(0);
      }
    };
    rafId = window.requestAnimationFrame(step);
  };

  const onResize = () => drawFrame(0);
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('resize', onResize, { passive: true });
  }

  return {
    triggerPurrSmile,
    refresh: () => drawFrame(0),
    isRunning: () => running,
    destroy: () => {
      destroyed = true;
      stopAnim();
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', onResize);
      }
    },
  };
}
