export const SQUARE_TRYON_BASE_ID = 'plaza-square-tryon';
export const SQUARE_TRYON_SKIN_ID = 'plaza-square-tryon-2d';
export const SQUARE_TRYON_SHORT_CODE = 'KC2D-SQTRY';
export const SQUARE_TRYON_STATE_KEY = 'momoyu_square_tryon_state_v1';
export const SQUARE_TRYON_DESKPROP_KEY = 'momoyu_square_tryon_deskprop_v1';
export const SQUARE_TRYON_LAST_LOADOUT_KEY = 'momoyu_square_last_loadout_v1';
export const SQUARE_TRYON_OVERLAY_EVENT = 'momoyu-square-tryon-overlay';

export interface SquareTryOnStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SquareTryOnOverlayPayload {
  deskProp: string | null;
  active: boolean;
  cardId: string | null;
}

const SAFE_PROP_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
let memoryFallbackDeskProp: string | null = null;

export function resolveSquareTryOnStorage(
  explicit?: SquareTryOnStorageLike | null,
): SquareTryOnStorageLike | null {
  if (explicit !== undefined) return explicit;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore restricted storage
  }
  try {
    const g = globalThis as unknown as { localStorage?: SquareTryOnStorageLike };
    if (g.localStorage) return g.localStorage;
  } catch {
    // ignore
  }
  return null;
}

export function normalizeSquareDeskPropValue(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || !SAFE_PROP_ID_RE.test(trimmed)) return null;
  return trimmed;
}

export function loadSquareTryOnDeskProp(storage?: SquareTryOnStorageLike | null): string | null {
  const store = resolveSquareTryOnStorage(storage);
  if (!store) {
    return memoryFallbackDeskProp;
  }
  try {
    return normalizeSquareDeskPropValue(store.getItem(SQUARE_TRYON_DESKPROP_KEY));
  } catch {
    return null;
  }
}

export function saveSquareTryOnDeskProp(
  deskProp: string | null | undefined,
  storage?: SquareTryOnStorageLike | null,
): void {
  const clean = normalizeSquareDeskPropValue(deskProp);
  const store = resolveSquareTryOnStorage(storage);
  if (!store) {
    memoryFallbackDeskProp = clean;
    return;
  }
  try {
    if (!clean) {
      store.removeItem(SQUARE_TRYON_DESKPROP_KEY);
    } else {
      store.setItem(SQUARE_TRYON_DESKPROP_KEY, clean);
    }
  } catch {
    // ignore
  }
}
