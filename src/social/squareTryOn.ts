import { invoke } from '@tauri-apps/api/core';
import { emit } from '@tauri-apps/api/event';
import type { CatSkinConfig } from '../catSkins';
import {
  cloneWardrobeData,
  createEmptyLoadout,
  type AccessoryLoadout,
  type WardrobeState,
} from '../wardrobeTypes';
import { isCustomCatId } from './catIcons';
import {
  buildLoadoutFromSquareCard,
  buildSkinConfigFromSquareCard,
  type SquareCatCard,
} from './catSquareData';

import {
  SQUARE_TRYON_BASE_ID,
  SQUARE_TRYON_DESKPROP_KEY,
  SQUARE_TRYON_LAST_LOADOUT_KEY,
  SQUARE_TRYON_OVERLAY_EVENT,
  SQUARE_TRYON_SHORT_CODE,
  SQUARE_TRYON_SKIN_ID,
  SQUARE_TRYON_STATE_KEY,
  loadSquareTryOnDeskProp,
  normalizeSquareDeskPropValue,
  resolveSquareTryOnStorage,
  saveSquareTryOnDeskProp,
  type SquareTryOnOverlayPayload,
  type SquareTryOnStorageLike,
} from './squareTryOnBridge';

export {
  SQUARE_TRYON_BASE_ID,
  SQUARE_TRYON_DESKPROP_KEY,
  SQUARE_TRYON_LAST_LOADOUT_KEY,
  SQUARE_TRYON_OVERLAY_EVENT,
  SQUARE_TRYON_SHORT_CODE,
  SQUARE_TRYON_SKIN_ID,
  SQUARE_TRYON_STATE_KEY,
  loadSquareTryOnDeskProp,
  saveSquareTryOnDeskProp,
  type SquareTryOnOverlayPayload,
  type SquareTryOnStorageLike,
};

export interface SquareTryOnBaseline {
  catBreed: string;
  loadout: AccessoryLoadout;
  deskProp: string | null;
}

export interface SquareTryOnState {
  baseline: SquareTryOnBaseline;
  activeCardId: string;
  activeCardName: string;
  activeBreed: string;
  startedAt: number;
}

export interface SquareTryOnSkinPayload {
  id: typeof SQUARE_TRYON_BASE_ID;
  shortCode: string;
  title: string;
  author: string;
  description: string;
  preferredMode: '2d';
  dimensions: ['2d'];
  skin: CatSkinConfig;
  accessories: AccessoryLoadout;
}

export interface ApplySquareTryOnDesktopOptions {
  card: SquareCatCard;
  currentBreed: string;
  currentLoadout?: AccessoryLoadout | null;
  currentDeskProp?: string | null;
  invokeFn?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  emitFn?: (event: string, payload?: unknown) => Promise<void>;
  isTauri?: boolean;
  applySettingsPatch?: (patch: { catBreed: string }) => Promise<void> | void;
  onPreviewSync?: (sync: {
    skin: CatSkinConfig;
    loadout: AccessoryLoadout;
    card: SquareCatCard;
  }) => void;
  storage?: SquareTryOnStorageLike | null;
  now?: number;
}

export interface ApplySquareTryOnDesktopResult {
  state: SquareTryOnState;
  skin: CatSkinConfig;
  loadout: AccessoryLoadout;
  payload: SquareTryOnSkinPayload;
  mode: 'tauri' | 'preview';
}

export interface RestoreSquareTryOnDesktopOptions {
  state?: SquareTryOnState | null;
  invokeFn?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  emitFn?: (event: string, payload?: unknown) => Promise<void>;
  isTauri?: boolean;
  applySettingsPatch?: (patch: { catBreed: string }) => Promise<void> | void;
  onPreviewRestore?: (baseline: SquareTryOnBaseline) => void;
  storage?: SquareTryOnStorageLike | null;
}

export interface RestoreSquareTryOnDesktopResult {
  restored: boolean;
  baseline: SquareTryOnBaseline | null;
  mode: 'tauri' | 'preview' | 'noop';
}

let memoryFallbackState: SquareTryOnState | null = null;

function resolveStorage(explicit?: SquareTryOnStorageLike | null): SquareTryOnStorageLike | null {
  return resolveSquareTryOnStorage(explicit);
}

function detectTauriRuntime(explicit?: boolean): boolean {
  if (typeof explicit === 'boolean') return explicit;
  try {
    return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  } catch {
    return false;
  }
}

function normalizeDeskPropValue(raw: unknown): string | null {
  return normalizeSquareDeskPropValue(raw);
}

function normalizeLoadout(raw: AccessoryLoadout | null | undefined): AccessoryLoadout {
  const base = createEmptyLoadout();
  if (!raw || typeof raw !== 'object') return base;
  const cloned = cloneWardrobeData(raw);
  return {
    ...base,
    ...cloned,
    headTop: typeof cloned.headTop === 'string' && cloned.headTop.trim() ? cloned.headTop.trim() : null,
    face: typeof cloned.face === 'string' && cloned.face.trim() ? cloned.face.trim() : null,
    neck: typeof cloned.neck === 'string' && cloned.neck.trim() ? cloned.neck.trim() : null,
    deskProp: normalizeDeskPropValue(cloned.deskProp),
    headset: Boolean(cloned.headset),
  };
}

function normalizeBaseline(raw: Partial<SquareTryOnBaseline> | null | undefined): SquareTryOnBaseline {
  const rawBreed = typeof raw?.catBreed === 'string' ? raw.catBreed.trim() : '';
  const catBreed = rawBreed && !isSquareTryOnSkinId(rawBreed) ? rawBreed : 'ragdoll';
  const loadout = normalizeLoadout(raw?.loadout);
  const deskProp =
    raw?.deskProp !== undefined
      ? normalizeDeskPropValue(raw.deskProp)
      : normalizeDeskPropValue(loadout.deskProp);
  return {
    catBreed,
    loadout,
    deskProp,
  };
}

function dispatchWindowOverlayEvent(payload: SquareTryOnOverlayPayload): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(SQUARE_TRYON_OVERLAY_EVENT, { detail: payload }));
    }
  } catch {
    // ignore in headless / non-DOM environments
  }
}

export function isSquareTryOnSkinId(breedId: string | null | undefined): boolean {
  const normalized = typeof breedId === 'string' ? breedId.trim().toLowerCase() : '';
  return normalized === SQUARE_TRYON_SKIN_ID || normalized === SQUARE_TRYON_BASE_ID;
}

export function loadSquareTryOnState(storage?: SquareTryOnStorageLike | null): SquareTryOnState | null {
  const store = resolveStorage(storage);
  if (!store) {
    return memoryFallbackState ? cloneWardrobeData(memoryFallbackState) : null;
  }
  try {
    const raw = store.getItem(SQUARE_TRYON_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SquareTryOnState> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.activeCardId !== 'string' || !parsed.activeCardId.trim()) return null;
    if (typeof parsed.activeCardName !== 'string' || !parsed.activeCardName.trim()) return null;
    if (typeof parsed.activeBreed !== 'string' || !parsed.activeBreed.trim()) return null;
    if (!parsed.baseline || typeof parsed.baseline !== 'object') return null;
    return {
      baseline: normalizeBaseline(parsed.baseline),
      activeCardId: parsed.activeCardId.trim(),
      activeCardName: parsed.activeCardName.trim(),
      activeBreed: parsed.activeBreed.trim(),
      startedAt:
        typeof parsed.startedAt === 'number' && Number.isFinite(parsed.startedAt)
          ? parsed.startedAt
          : 0,
    };
  } catch {
    return null;
  }
}

export function saveSquareTryOnState(
  state: SquareTryOnState | null,
  storage?: SquareTryOnStorageLike | null,
): void {
  const store = resolveStorage(storage);
  if (!store) {
    memoryFallbackState = state ? cloneWardrobeData(state) : null;
    return;
  }
  try {
    if (!state) {
      store.removeItem(SQUARE_TRYON_STATE_KEY);
    } else {
      store.setItem(SQUARE_TRYON_STATE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearSquareTryOnState(storage?: SquareTryOnStorageLike | null): void {
  saveSquareTryOnState(null, storage);
}

/**
 * Starts or updates an active Cat Square try-on session.
 * Core invariant: the first try-on locks the user's true original baseline;
 * consecutive try-ons (Cat A -> Cat B -> Cat C) NEVER overwrite that baseline.
 */
export function beginOrUpdateTryOnState(
  currentBaseline: SquareTryOnBaseline,
  card: Pick<SquareCatCard, 'id' | 'displayName' | 'breed'>,
  opts: {
    storage?: SquareTryOnStorageLike | null;
    existingState?: SquareTryOnState | null;
    now?: number;
  } = {},
): SquareTryOnState {
  const existing =
    opts.existingState !== undefined
      ? opts.existingState
      : loadSquareTryOnState(opts.storage);
  const ts = typeof opts.now === 'number' && Number.isFinite(opts.now) ? opts.now : Date.now();
  const lockedBaseline = existing
    ? normalizeBaseline(existing.baseline)
    : normalizeBaseline(currentBaseline);

  const nextState: SquareTryOnState = {
    baseline: lockedBaseline,
    activeCardId: card.id,
    activeCardName: card.displayName,
    activeBreed: card.breed,
    startedAt: existing && existing.startedAt > 0 ? existing.startedAt : ts,
  };
  saveSquareTryOnState(nextState, opts.storage);
  return nextState;
}

/**
 * Builds an isolated `import_wardrobe_skin` payload bound to slot `plaza-square-tryon`
 * (persisted by Rust as `plaza-square-tryon-2d`), guaranteed never to touch `momoyu-custom-cat-2d`.
 */
export function buildSquareTryOnSkinPayload(
  card: Pick<SquareCatCard, 'id' | 'displayName' | 'breed' | 'recipe'>,
): SquareTryOnSkinPayload {
  const baseSkin = buildSkinConfigFromSquareCard(card);
  const cleanTitle = (card.displayName || '广场同款小猫').trim().slice(0, 32) || '广场同款小猫';
  const skin: CatSkinConfig = {
    ...baseSkin,
    id: SQUARE_TRYON_SKIN_ID,
    name: cleanTitle,
    builtin: false,
  };
  const accessories = buildLoadoutFromSquareCard(card);
  return {
    id: SQUARE_TRYON_BASE_ID,
    shortCode: SQUARE_TRYON_SHORT_CODE,
    title: cleanTitle,
    author: '猫猫广场',
    description: `猫猫广场同款试穿 · ${card.id}`,
    preferredMode: '2d',
    dimensions: ['2d'],
    skin,
    accessories,
  };
}

export async function applySquareTryOnDesktop(
  opts: ApplySquareTryOnDesktopOptions,
): Promise<ApplySquareTryOnDesktopResult> {
  const isTauri = detectTauriRuntime(opts.isTauri);
  const invokeFn = opts.invokeFn || (invoke as <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>);
  const emitFn = opts.emitFn || emit;
  const store = resolveStorage(opts.storage);

  const existing = loadSquareTryOnState(opts.storage);
  let baseLoadout: AccessoryLoadout = createEmptyLoadout();
  if (!existing) {
    if (opts.currentLoadout) {
      baseLoadout = normalizeLoadout(opts.currentLoadout);
    } else if (isTauri) {
      try {
        const w = await invokeFn<WardrobeState>('get_wardrobe_state');
        if (w && w.activeAccessories) {
          baseLoadout = normalizeLoadout(w.activeAccessories);
        }
      } catch {
        // fallback to empty/cached loadout
      }
    } else if (store) {
      try {
        const cached = store.getItem(SQUARE_TRYON_LAST_LOADOUT_KEY);
        if (cached) {
          baseLoadout = normalizeLoadout(JSON.parse(cached) as AccessoryLoadout);
        }
      } catch {
        // ignore
      }
    }
  }

  const baseDeskProp =
    opts.currentDeskProp !== undefined
      ? normalizeDeskPropValue(opts.currentDeskProp)
      : loadSquareTryOnDeskProp(opts.storage) ?? normalizeDeskPropValue(baseLoadout.deskProp);

  const state = beginOrUpdateTryOnState(
    {
      catBreed: opts.currentBreed,
      loadout: baseLoadout,
      deskProp: baseDeskProp,
    },
    opts.card,
    {
      storage: opts.storage,
      existingState: existing,
      now: opts.now,
    },
  );

  const payload = buildSquareTryOnSkinPayload(opts.card);
  const nextDeskProp = normalizeDeskPropValue(payload.accessories.deskProp);
  saveSquareTryOnDeskProp(nextDeskProp, opts.storage);
  if (store) {
    try {
      store.setItem(SQUARE_TRYON_LAST_LOADOUT_KEY, JSON.stringify(payload.accessories));
    } catch {
      // ignore
    }
  }

  const overlayPayload: SquareTryOnOverlayPayload = {
    deskProp: nextDeskProp,
    active: true,
    cardId: opts.card.id,
  };

  if (isTauri) {
    let imported = false;
    try {
      await invokeFn('import_wardrobe_skin', { payload });
      imported = true;
    } catch {
      // Fallback if import_wardrobe_skin is unavailable in a stubbed environment
    }
    if (!imported) {
      if (opts.applySettingsPatch) {
        await opts.applySettingsPatch({ catBreed: opts.card.breed });
      }
      try {
        await invokeFn('set_active_wardrobe_accessories', { accessories: payload.accessories });
      } catch {
        // ignore
      }
    }
    try {
      await emitFn(SQUARE_TRYON_OVERLAY_EVENT, overlayPayload);
    } catch {
      // ignore
    }
    dispatchWindowOverlayEvent(overlayPayload);
    try {
      await emitFn('momoyu-progression-updated', { at: Date.now() });
    } catch {
      // ignore
    }
    return {
      state,
      skin: payload.skin,
      loadout: payload.accessories,
      payload,
      mode: 'tauri',
    };
  }

  if (opts.applySettingsPatch) {
    await opts.applySettingsPatch({ catBreed: opts.card.breed });
  }
  if (opts.onPreviewSync) {
    opts.onPreviewSync({
      skin: payload.skin,
      loadout: payload.accessories,
      card: opts.card,
    });
  }
  dispatchWindowOverlayEvent(overlayPayload);

  return {
    state,
    skin: payload.skin,
    loadout: payload.accessories,
    payload,
    mode: 'preview',
  };
}

export async function restoreSquareTryOnDesktop(
  opts: RestoreSquareTryOnDesktopOptions = {},
): Promise<RestoreSquareTryOnDesktopResult> {
  const isTauri = detectTauriRuntime(opts.isTauri);
  const invokeFn = opts.invokeFn || (invoke as <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>);
  const emitFn = opts.emitFn || emit;
  const store = resolveStorage(opts.storage);

  const state = opts.state !== undefined ? opts.state : loadSquareTryOnState(opts.storage);
  if (!state) {
    saveSquareTryOnDeskProp(null, opts.storage);
    return { restored: false, baseline: null, mode: 'noop' };
  }

  const baseline = normalizeBaseline(state.baseline);
  const prevBreed = baseline.catBreed;
  const prevLoadout = normalizeLoadout(baseline.loadout);
  const prevDeskProp = baseline.deskProp ?? normalizeDeskPropValue(prevLoadout.deskProp);

  clearSquareTryOnState(opts.storage);
  saveSquareTryOnDeskProp(prevDeskProp, opts.storage);
  if (store) {
    try {
      store.setItem(SQUARE_TRYON_LAST_LOADOUT_KEY, JSON.stringify(prevLoadout));
    } catch {
      // ignore
    }
  }

  const overlayPayload: SquareTryOnOverlayPayload = {
    deskProp: prevDeskProp,
    active: false,
    cardId: null,
  };

  if (isTauri) {
    // 1. Switch catBreed back BEFORE deleting temporary try-on skin (lib.rs resets active deleted skin to "black")
    if (isCustomCatId(prevBreed)) {
      let appliedCustom = false;
      try {
        await invokeFn('apply_wardrobe_skin', { id: prevBreed });
        appliedCustom = true;
      } catch {
        // fallback below
      }
      if (!appliedCustom && opts.applySettingsPatch) {
        await opts.applySettingsPatch({ catBreed: prevBreed });
      }
    } else if (opts.applySettingsPatch) {
      await opts.applySettingsPatch({ catBreed: prevBreed });
    } else {
      try {
        await invokeFn('apply_wardrobe_skin', { id: prevBreed });
      } catch {
        // ignore
      }
    }

    // 2. Restore exact accessories using the real Rust command `set_active_wardrobe_accessories`
    try {
      await invokeFn('set_active_wardrobe_accessories', { accessories: prevLoadout });
    } catch {
      // ignore
    }

    // 3. Delete temporary try-on skin slot cleanly
    try {
      await invokeFn('delete_wardrobe_skin', { id: SQUARE_TRYON_SKIN_ID });
    } catch {
      // ignore if already absent
    }

    try {
      await emitFn(SQUARE_TRYON_OVERLAY_EVENT, overlayPayload);
    } catch {
      // ignore
    }
    dispatchWindowOverlayEvent(overlayPayload);
    try {
      await emitFn('momoyu-progression-updated', { at: Date.now() });
    } catch {
      // ignore
    }

    return {
      restored: true,
      baseline,
      mode: 'tauri',
    };
  }

  if (opts.applySettingsPatch) {
    await opts.applySettingsPatch({ catBreed: prevBreed });
  }
  if (opts.onPreviewRestore) {
    opts.onPreviewRestore(baseline);
  }
  dispatchWindowOverlayEvent(overlayPayload);

  return {
    restored: true,
    baseline,
    mode: 'preview',
  };
}

/**
 * Automatically clears active try-on state & deskProp overlay when the user explicitly
 * switches to another cat in "我的猫" or saves a new cat in Cat Studio.
 */
export function clearTryOnIfExternalBreedChanged(
  newBreed: string | null | undefined,
  opts: {
    storage?: SquareTryOnStorageLike | null;
    emitFn?: (event: string, payload?: unknown) => Promise<void>;
    isTauri?: boolean;
  } = {},
): boolean {
  if (isSquareTryOnSkinId(newBreed)) {
    return false;
  }
  const existing = loadSquareTryOnState(opts.storage);
  if (!existing) {
    return false;
  }
  clearSquareTryOnState(opts.storage);
  saveSquareTryOnDeskProp(null, opts.storage);
  const overlayPayload: SquareTryOnOverlayPayload = {
    deskProp: null,
    active: false,
    cardId: null,
  };
  dispatchWindowOverlayEvent(overlayPayload);
  if (detectTauriRuntime(opts.isTauri) || opts.emitFn) {
    const emitFn = opts.emitFn || emit;
    try {
      void emitFn(SQUARE_TRYON_OVERLAY_EVENT, overlayPayload).catch(() => {});
    } catch {
      // ignore
    }
  }
  return true;
}
