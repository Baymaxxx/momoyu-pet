import type { FxResolvedStyle, FxStylePref } from './types';
export type { FxResolvedStyle, FxStylePref };

export const FX_STYLE_STORAGE_KEY = 'momoyu_fx_style_pref_v1';
export const FX_STYLE_CHANGED_EVENT = 'momoyu-fx-style-changed';

export interface FxStyleOptionMeta {
  id: FxStylePref;
  label: string;
  shortLabel: string;
  hint: string;
}

export const FX_STYLE_OPTIONS: readonly FxStyleOptionMeta[] = [
  {
    id: 'flat',
    label: '剧场 2D',
    shortLabel: '剧场 2D',
    hint: '番剧绘本手绘大招，无缝融入桌面',
  },
  {
    id: 'felt',
    label: '破次元毛毡',
    shortLabel: '破次元毛毡',
    hint: '手作羊毛毡定格动画质感，反差感拉满',
  },
  {
    id: 'random',
    label: '随机惊喜',
    shortLabel: '随机惊喜',
    hint: '每次换猫与串门大招随机切换 2D 或毛毡',
  },
] as const;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage access errors in restricted webviews
  }
  return null;
}

export function normalizeFxStylePreference(raw: unknown): FxStylePref {
  if (raw === 'felt' || raw === 'random' || raw === 'flat') {
    return raw;
  }
  return 'flat';
}

export function getFxStylePreference(storage: StorageLike | null = getDefaultStorage()): FxStylePref {
  if (!storage) return 'flat';
  try {
    return normalizeFxStylePreference(storage.getItem(FX_STYLE_STORAGE_KEY));
  } catch {
    return 'flat';
  }
}

export function setFxStylePreference(
  pref: FxStylePref,
  storage: StorageLike | null = getDefaultStorage(),
): FxStylePref {
  const normalized = normalizeFxStylePreference(pref);
  if (storage) {
    try {
      storage.setItem(FX_STYLE_STORAGE_KEY, normalized);
    } catch {
      // ignore quota / private mode failures
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(
        new CustomEvent(FX_STYLE_CHANGED_EVENT, {
          detail: { style: normalized },
        }),
      );
    } catch {
      // ignore
    }
  }
  return normalized;
}

export function resolveEffectiveFxStyle(
  pref?: FxStylePref,
  rng: () => number = Math.random,
  storage: StorageLike | null = getDefaultStorage(),
): FxResolvedStyle {
  const chosen = pref ? normalizeFxStylePreference(pref) : getFxStylePreference(storage);
  if (chosen === 'flat') return 'flat';
  if (chosen === 'felt') return 'felt';
  return rng() < 0.5 ? 'flat' : 'felt';
}

export function subscribeFxStylePreference(
  listener: (pref: FxStylePref) => void,
): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === FX_STYLE_STORAGE_KEY) {
      listener(normalizeFxStylePreference(ev.newValue));
    }
  };
  const onCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<{ style?: FxStylePref }>).detail;
    listener(normalizeFxStylePreference(detail?.style ?? getFxStylePreference()));
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(FX_STYLE_CHANGED_EVENT, onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(FX_STYLE_CHANGED_EVENT, onCustom);
  };
}
