import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from '../catSkins';
import { createEmptyLoadout, type AccessoryLoadout } from '../wardrobeTypes';
import { mountSquareCatStage, type SquareCatStageHandle } from './squareCatCanvas';
import type { SquareBreedId } from './catSquareData';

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
  /** Optional element that receives pointerenter/click to trigger purr smile (defaults to target container) */
  interactionTarget?: HTMLElement | null;
}

export interface LiveCatAvatarHandle extends SquareCatStageHandle {
  canvas: HTMLCanvasElement;
}

const OFFICIAL_SQUARE_BREEDS = new Set<string>(['ragdoll', 'calico', 'black']);

export function normalizeSquareBreed(breedId?: string): SquareBreedId {
  const k = (breedId || 'ragdoll').trim().toLowerCase();
  return OFFICIAL_SQUARE_BREEDS.has(k) ? (k as SquareBreedId) : 'ragdoll';
}

/**
 * Resolves the full CatSkinConfig for any builtin breed (ragdoll, calico, black, orange-tabby,
 * tuxedo, siamese, golden-chinchilla, sakura-mochi) or user-customized skin (custom fur/face/heterochromia).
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

/**
 * Mounts a 1:1 DPR-aware live 2D cat avatar (Track 0) into a container or canvas.
 * - Zero idle CPU/rAF: renders a crisp synchronous first frame and stays idle until hovered/clicked.
 * - Real-time sync: reflects wardrobeAccessories (sunglasses, headset, straw-hat, etc.), custom fur/face/heterochromia.
 * - Leak-free: destroy() tears down ResizeObserver, window resize listeners, DOM listeners, and timers.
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

  let canvas: HTMLCanvasElement;
  let createdCanvas = false;
  if (isCanvas) {
    canvas = target;
  } else {
    const existing = target.querySelector<HTMLCanvasElement>('canvas.cp-live-cat-canvas');
    if (existing) {
      canvas = existing;
    } else {
      canvas = document.createElement('canvas');
      canvas.className = 'cp-live-cat-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.display = 'block';
      canvas.style.borderRadius = 'inherit';
      canvas.style.pointerEvents = 'none';
      canvas.style.userSelect = 'none';
      // Remove any legacy fallback img inside the avatar slot while keeping bell dots or badges
      target.querySelectorAll('img.cp-cat-portrait-img').forEach((img) => img.remove());
      target.prepend(canvas);
      createdCanvas = true;
    }
  }

  canvas.style.width = `${sizeCss}px`;
  canvas.style.height = `${sizeCss}px`;
  canvas.dataset.liveCatReady = '1';
  canvas.dataset.breed = skin.id || opts.breedId || 'ragdoll';
  canvas.dataset.framing = framing;
  if (loadout.face) canvas.dataset.accFace = loadout.face;
  else delete canvas.dataset.accFace;
  if (loadout.headTop) canvas.dataset.accHead = loadout.headTop;
  else delete canvas.dataset.accHead;
  if (loadout.headset) canvas.dataset.accHeadset = '1';
  else delete canvas.dataset.accHeadset;
  if (skin.rightEyeColorTop) canvas.dataset.heterochromia = '1';
  else delete canvas.dataset.heterochromia;

  const stage = mountSquareCatStage(
    canvas,
    {
      breed: normalizeSquareBreed(opts.breedId || skin.id),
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
  const triggerEl = opts.interactionTarget || (isCanvas ? target : container) || canvas;
  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const onInteract = () => {
    if (!reducedMotion) {
      stage.triggerPurrSmile();
    }
  };

  if (interactive && triggerEl) {
    triggerEl.addEventListener('pointerenter', onInteract, { passive: true });
    triggerEl.addEventListener('click', onInteract, { passive: true });
  }

  let disposed = false;
  return {
    canvas,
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
      if (createdCanvas && canvas.parentElement) {
        canvas.remove();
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
 * Manages a group of live cat avatars inside a panel or section so re-renders cleanly dispose
 * all previous engines, canvases, and listeners with zero memory leaks.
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
   * Hydrates all `[data-live-cat-avatar="1"]` placeholders inside `root`.
   */
  public hydrate(
    root: ParentNode,
    resolveOptions?: (ctx: HydrateAvatarContext) => Partial<LiveCatAvatarOptions> | null | undefined,
  ): LiveCatAvatarHandle[] {
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-live-cat-avatar="1"]'));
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

const PORTRAIT_DATA_URL_CACHE = new Map<string, string>();
const MAX_PORTRAIT_CACHE = 48;

/**
 * Renders a synchronous transparent PNG data URL of the Track 0 live cat (head or bust close-up)
 * for canvas export pipelines (badges, posters, postcards, static img fallbacks) without using
 * legacy static round-pie WebP files.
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
  if (typeof document === 'undefined') return '';
  const skin = resolveLiveCatSkin(breedId, opts.customSkins, opts.skin);
  const loadout = normalizeLiveLoadout(opts.loadout);
  const sizePx = Math.max(64, Math.min(512, Math.round(opts.sizePx || 256)));
  const framing: LiveCatFraming = opts.framing || 'head';

  const cacheKey = JSON.stringify([
    skin.id,
    sizePx,
    framing,
    skin.furColor,
    skin.faceShape,
    skin.eyeColorTop,
    skin.rightEyeColorTop,
    skin.rightEyeColorBottom,
    loadout.headTop,
    loadout.face,
    loadout.neck,
    loadout.headset,
  ]);
  const cached = PORTRAIT_DATA_URL_CACHE.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  canvas.style.width = `${sizePx}px`;
  canvas.style.height = `${sizePx}px`;

  const stage = mountSquareCatStage(
    canvas,
    {
      breed: normalizeSquareBreed(breedId || skin.id),
      displayName: skin.name || '小猫',
      recipe: {},
    },
    {
      mode: 'compact',
      sizeCss: sizePx,
      framing,
      skinOverride: skin,
      loadoutOverride: loadout,
    },
  );

  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/png');
  } catch {
    dataUrl = '';
  } finally {
    stage.destroy();
  }

  if (dataUrl) {
    if (PORTRAIT_DATA_URL_CACHE.size >= MAX_PORTRAIT_CACHE) {
      const firstKey = PORTRAIT_DATA_URL_CACHE.keys().next().value;
      if (firstKey) PORTRAIT_DATA_URL_CACHE.delete(firstKey);
    }
    PORTRAIT_DATA_URL_CACHE.set(cacheKey, dataUrl);
  }
  return dataUrl;
}
