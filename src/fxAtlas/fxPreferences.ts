import type { HandoverGagId, HandoverGagPref } from './types';
export type { HandoverGagId, HandoverGagPref };

export const FX_HANDOVER_GAG_STORAGE_KEY = 'momoyu_fx_handover_gag_pref_v3';
export const FX_HANDOVER_GAG_CHANGED_EVENT = 'momoyu-fx-handover-gag-changed';

export const HANDOVER_GAG_IDS: readonly HandoverGagId[] = [
  'dustball',
  'box_shove',
  'pancake_drop',
] as const;

export interface HandoverGagOptionMeta {
  id: HandoverGagPref;
  label: string;
  shortLabel: string;
  hint: string;
}

export const FX_HANDOVER_GAG_OPTIONS: readonly HandoverGagOptionMeta[] = [
  {
    id: 'random',
    label: '随机爆笑',
    shortLabel: '随机爆笑',
    hint: '每次换猫随机触发三套高能 2D 喜剧大招',
  },
  {
    id: 'dustball',
    label: '打架踢飞',
    shortLabel: '打架踢飞',
    hint: '漫画尘土打架球狂转，一脚踹飞成远方小星星',
  },
  {
    id: 'box_shove',
    label: '纸箱打包',
    shortLabel: '纸箱打包',
    hint: '高拱背老吴对峙，退货纸箱扣住一脚踢滑出屏',
  },
  {
    id: 'pancake_drop',
    label: '泰山压顶',
    shortLabel: '泰山压顶',
    hint: '霸总从天而降砸落，旧猫压成扁猫饼委屈蠕动溜走',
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

export function normalizeHandoverGagPreference(raw: unknown): HandoverGagPref {
  if (
    raw === 'random' ||
    raw === 'dustball' ||
    raw === 'box_shove' ||
    raw === 'pancake_drop'
  ) {
    return raw;
  }
  return 'random';
}

export function getHandoverGagPreference(
  storage: StorageLike | null = getDefaultStorage(),
): HandoverGagPref {
  if (!storage) return 'random';
  try {
    return normalizeHandoverGagPreference(storage.getItem(FX_HANDOVER_GAG_STORAGE_KEY));
  } catch {
    return 'random';
  }
}

export function setHandoverGagPreference(
  pref: HandoverGagPref,
  storage: StorageLike | null = getDefaultStorage(),
): HandoverGagPref {
  const normalized = normalizeHandoverGagPreference(pref);
  if (storage) {
    try {
      storage.setItem(FX_HANDOVER_GAG_STORAGE_KEY, normalized);
    } catch {
      // ignore quota / private mode failures
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(
        new CustomEvent(FX_HANDOVER_GAG_CHANGED_EVENT, {
          detail: { gag: normalized },
        }),
      );
    } catch {
      // ignore
    }
  }
  return normalized;
}

export function resolveEffectiveHandoverGag(
  pref?: HandoverGagPref,
  rng: () => number = Math.random,
  storage: StorageLike | null = getDefaultStorage(),
): HandoverGagId {
  const chosen = pref ? normalizeHandoverGagPreference(pref) : getHandoverGagPreference(storage);
  if (chosen !== 'random') return chosen;
  const r = Math.max(0, Math.min(0.999999, rng()));
  const idx = Math.floor(r * HANDOVER_GAG_IDS.length);
  return HANDOVER_GAG_IDS[idx] ?? 'dustball';
}

export function subscribeHandoverGagPreference(
  listener: (pref: HandoverGagPref) => void,
): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {};
  }
  const onStorage = (ev: StorageEvent) => {
    if (ev.key === FX_HANDOVER_GAG_STORAGE_KEY) {
      listener(normalizeHandoverGagPreference(ev.newValue));
    }
  };
  const onCustom = (ev: Event) => {
    const detail = (ev as CustomEvent<{ gag?: HandoverGagPref }>).detail;
    listener(normalizeHandoverGagPreference(detail?.gag ?? getHandoverGagPreference()));
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(FX_HANDOVER_GAG_CHANGED_EVENT, onCustom);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(FX_HANDOVER_GAG_CHANGED_EVENT, onCustom);
  };
}
