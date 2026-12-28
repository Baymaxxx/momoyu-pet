import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from '../catSkins';
import { createEmptyLoadout, type AccessoryLoadout } from '../wardrobeTypes';
import { getCustomCatThumb, isCustomCatId } from './catIcons';
import type { SquareBreedId } from './catSquareData';
import { getOfficialTrioAvatarUrl, resolveOfficialTrioBreed } from './officialTrioAvatars';
import { mountSquareCatStage, type SquareCatStageHandle } from './squareCatCanvas';

export type LiveCatFraming = 'head' | 'bust' | 'none' | 'portrait';

export interface LiveCatAvatarOptions {
  breedId?: string;
  sizeCss?: number;
  framing?: LiveCatFraming;
  renderScale?: number;
  skin?: CatSkinConfig | null;
  customSkins?: readonly CatSkinConfig[] | null;
  loadout?: Partial<AccessoryLoadout> | null;
  interactive?: boolean;
  /** Optional element that receives pointerenter/click to trigger purr bounce (defaults to target container) */
  interactionTarget?: HTMLElement | null;
}

export interface LiveCatAvatarHandle extends SquareCatStageHandle {
  canvas: HTMLCanvasElement;
}

export function normalizeSquareBreed(breedId?: string): SquareBreedId {
  return resolveOfficialTrioBreed(breedId);
}

/**
 * Resolves the CatSkinConfig metadata for any breed or custom skin.
 */
export function resolveLiveCatSkin(
  breedId?: string,
  customSkins?: readonly CatSkinConfig[] | null,
  explicitSkin?: CatSkinConfig | null,
): CatSkinConfig {
  if (explicitSkin) {
    return { ...explicitSkin };
  }
  const key = (breedId || 'ragdoll').trim().toLowerCase();
  if (customSkins && customSkins.length > 0) {
    const matched = customSkins.find((s) => s && s.id.toLowerCase() === key);
    if (matched) return { ...matched };
  }
  const builtin = DEFAULT_BUILTIN_CATS.find((s) => s.id.toLowerCase() === key);
  if (builtin) return { ...builtin };
  return { ...DEFAULT_BUILTIN_CATS[0] };
}

export function normalizeLiveLoadout(loadout?: Partial<AccessoryLoadout> | null): AccessoryLoadout {
  const base = createEmptyLoadout();
  if (!loadout) return base;
  return {
    ...base,
    ...loadout,
    headset: Boolean(loadout.headset),
  };
}

function resolveAvatarSrc(breedId?: string, skin?: CatSkinConfig | null): string {
  const key = skin?.id || breedId || 'ragdoll';
  if (isCustomCatId(key)) {
    const customThumb = getCustomCatThumb();
    if (customThumb) return customThumb;
  }
  return getOfficialTrioAvatarUrl(key);
}

/**
 * Mounts a crisp Retina official trio avatar (Option B, backed by src/assets/trio-avatars/*)
 * into a container element or canvas, with zero procedural 2D canvas rendering.
 */
export function mountLiveCatAvatar(
  target: HTMLElement | HTMLCanvasElement,
  opts: LiveCatAvatarOptions = {},
): LiveCatAvatarHandle {
  const isCanvas = target instanceof HTMLCanvasElement;
  const container = isCanvas ? target.parentElement : target;
  const sizeCss = Math.max(
    18,
    Math.round(
      opts.sizeCss ||
        Number(target.dataset?.size) ||
        target.clientWidth ||
        container?.clientWidth ||
        44,
    ),
  );
  const framing: LiveCatFraming = opts.framing || 'head';
  const skin = resolveLiveCatSkin(opts.breedId, opts.customSkins, opts.skin);
  const loadout = normalizeLiveLoadout(opts.loadout);
  const trioBreed = resolveOfficialTrioBreed(opts.breedId || skin.id);

  // If caller explicitly passed a raw <canvas>, draw the official trio Retina portrait onto it via mountSquareCatStage.
  if (isCanvas) {
    const stage = mountSquareCatStage(
      target,
      {
        breed: trioBreed,
        displayName: skin.name || '小猫',
        recipe: {},
      },
      {
        mode: 'compact',
        sizeCss,
        framing,
        renderScale: opts.renderScale,
        skinOverride: skin,
        loadoutOverride: loadout,
      },
    );
    const interactive = opts.interactive !== false;
    const triggerEl = opts.interactionTarget || target;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const onInteract = () => {
      if (!reducedMotion) stage.triggerPurrSmile();
    };
    if (interactive && triggerEl) {
      triggerEl.addEventListener('pointerenter', onInteract, { passive: true });
      triggerEl.addEventListener('click', onInteract, { passive: true });
    }
    let disposed = false;
    return {
      canvas: target,
      triggerPurrSmile: stage.triggerPurrSmile,
      refresh: stage.refresh,
      isRunning: stage.isRunning,
      destroy: () => {
        if (disposed) return;
        disposed = true;
        if (interactive && triggerEl) {
          triggerEl.removeEventListener('pointerenter', onInteract);
          triggerEl.removeEventListener('click', onInteract);
        }
        stage.destroy();
      },
    };
  }

  // Container mode (menu.html, sidebar, chat header, bubbles, landing cards):
  // Render crisp Retina <img> using official trio assets and strip any legacy canvas element.
  target.querySelectorAll('canvas.cp-live-cat-canvas').forEach((node) => node.remove());
  let img = target.querySelector<HTMLImageElement>('img.cp-cat-portrait-img');
  let createdImg = false;
  if (!img) {
    img = document.createElement('img');
    img.className = 'cp-cat-portrait-img';
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    target.prepend(img);
    createdImg = true;
  }

  const avatarSrc = resolveAvatarSrc(opts.breedId, skin);
  img.src = avatarSrc;
  img.width = sizeCss;
  img.height = sizeCss;
  img.style.width = `${sizeCss}px`;
  img.style.height = `${sizeCss}px`;
  img.dataset.avatarRenderer = 'official-trio';
  img.dataset.breed = trioBreed;
  img.dataset.framing = framing;
  target.dataset.avatarRenderer = 'official-trio';

  const interactive = opts.interactive !== false;
  const triggerEl = opts.interactionTarget || container || img;
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let bounceTimer: number | null = null;
  let running = false;

  const triggerPurrSmile = () => {
    if (reducedMotion || !img) return;
    running = true;
    img.classList.remove('is-purr-bounce');
    void img.offsetWidth;
    img.classList.add('is-purr-bounce');
    if (bounceTimer !== null) window.clearTimeout(bounceTimer);
    bounceTimer = window.setTimeout(() => {
      bounceTimer = null;
      running = false;
      img?.classList.remove('is-purr-bounce');
    }, 360);
  };

  const onInteract = () => triggerPurrSmile();
  if (interactive && triggerEl) {
    triggerEl.addEventListener('pointerenter', onInteract, { passive: true });
    triggerEl.addEventListener('click', onInteract, { passive: true });
  }

  const stubCanvas =
    typeof document !== 'undefined'
      ? document.createElement('canvas')
      : ({} as HTMLCanvasElement);

  let disposed = false;
  return {
    canvas: stubCanvas,
    triggerPurrSmile,
    refresh: () => {
      if (img) img.src = resolveAvatarSrc(opts.breedId, skin);
    },
    isRunning: () => running,
    destroy: () => {
      if (disposed) return;
      disposed = true;
      if (bounceTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(bounceTimer);
        bounceTimer = null;
      }
      running = false;
      if (interactive && triggerEl) {
        triggerEl.removeEventListener('pointerenter', onInteract);
        triggerEl.removeEventListener('click', onInteract);
      }
      if (createdImg && img?.parentElement) {
        img.remove();
      }
    },
  };
}

export interface HydrateAvatarContext {
  breedId: string;
  sizeCss: number;
  collarColor: string;
  syncMine: boolean;
  framing: LiveCatFraming;
  element: HTMLElement;
}

/**
 * Manages a group of official trio avatars inside a panel or section so re-renders cleanly dispose
 * all listeners and timers with zero memory leaks.
 */
export class LiveCatAvatarScope {
  private handles: LiveCatAvatarHandle[] = [];

  public get count(): number {
    return this.handles.length;
  }

  public get activeRunningCount(): number {
    let n = 0;
    for (const h of this.handles) {
      if (h.isRunning()) n++;
    }
    return n;
  }

  public mount(target: HTMLElement | HTMLCanvasElement, opts: LiveCatAvatarOptions = {}): LiveCatAvatarHandle {
    const handle = mountLiveCatAvatar(target, opts);
    this.handles.push(handle);
    return handle;
  }

  /**
   * Hydrates all official trio (`[data-trio-avatar="1"]`) and legacy-slot (`[data-live-cat-avatar="1"]`)
   * placeholders inside `root`.
   */
  public hydrate(
    root: ParentNode,
    resolveOptions?: (ctx: HydrateAvatarContext) => Partial<LiveCatAvatarOptions> | null | undefined,
  ): LiveCatAvatarHandle[] {
    const nodes = Array.from(
      root.querySelectorAll<HTMLElement>('[data-trio-avatar="1"], [data-live-cat-avatar="1"]'),
    );
    const mounted: LiveCatAvatarHandle[] = [];
    for (const el of nodes) {
      if (el.dataset.liveCatMounted === '1') continue;
      el.dataset.liveCatMounted = '1';
      const breedId = el.dataset.breed || 'ragdoll';
      const sizeCss = Math.max(18, Number(el.dataset.size) || el.clientWidth || 44);
      const collarColor = el.dataset.collar || 'none';
      const syncMine = el.dataset.syncMine === '1';
      const rawFraming = el.dataset.framing;
      const framing: LiveCatFraming =
        rawFraming === 'bust' || rawFraming === 'none' || rawFraming === 'head' ? rawFraming : 'head';
      const extra = resolveOptions?.({
        breedId,
        sizeCss,
        collarColor,
        syncMine,
        framing,
        element: el,
      });
      const interactTarget = el.closest<HTMLElement>('button, .cp-friend-card, .cp-profile, .cp-header-brand') || el;
      const handle = this.mount(el, {
        breedId,
        sizeCss,
        framing,
        interactionTarget: interactTarget,
        ...extra,
      });
      mounted.push(handle);
    }
    return mounted;
  }

  public disposeAll(): void {
    for (const h of this.handles) {
      try {
        h.destroy();
      } catch {}
    }
    this.handles = [];
  }
}

/**
 * Returns the official Option B Retina trio portrait asset URL (black / calico / ragdoll)
 * for canvas export pipelines (group collages, badges, posters, postcards, static img fallbacks)
 * with zero procedural 2D canvas rendering.
 */
export function renderLiveCatPortraitDataUrl(
  breedId?: string,
  opts: {
    sizePx?: number;
    framing?: LiveCatFraming;
    skin?: CatSkinConfig | null;
    customSkins?: readonly CatSkinConfig[] | null;
    loadout?: Partial<AccessoryLoadout> | null;
  } = {},
): string {
  const skin = resolveLiveCatSkin(breedId, opts.customSkins, opts.skin);
  return resolveAvatarSrc(breedId, skin);
}
