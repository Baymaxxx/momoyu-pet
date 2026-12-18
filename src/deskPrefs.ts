import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';

export type KeyboardRgbMode = 'off' | 'warm' | 'cyber' | 'starlight';
export type HydrateReminderMinutes = 0 | 45 | 60;

export interface MomoyuDeskPrefs {
  keyboardRgbMode: KeyboardRgbMode;
  comboStarsEnabled: boolean;
  holidayHeadwearEnabled: boolean;
  softHoverFadeEnabled: boolean;
  hydrateReminderMinutes: HydrateReminderMinutes;
  emotionDramasEnabled: boolean;
}

export const DESK_PREFS_STORAGE_KEY = 'momoyu_desk_prefs_v1';
export const DESK_PREFS_EVENT = 'momoyu-desk-prefs-updated';

export const DEFAULT_DESK_PREFS: Readonly<MomoyuDeskPrefs> = Object.freeze({
  keyboardRgbMode: 'off',
  comboStarsEnabled: false,
  holidayHeadwearEnabled: true,
  softHoverFadeEnabled: false,
  hydrateReminderMinutes: 0,
  emotionDramasEnabled: true,
});

function isKeyboardRgbMode(v: unknown): v is KeyboardRgbMode {
  return v === 'off' || v === 'warm' || v === 'cyber' || v === 'starlight';
}

function isHydrateReminderMinutes(v: unknown): v is HydrateReminderMinutes {
  return v === 0 || v === 45 || v === 60;
}

function isTauriEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function getStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage access errors
  }
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

export function normalizeDeskPrefs(
  raw: unknown,
  fallback: MomoyuDeskPrefs = DEFAULT_DESK_PREFS,
): MomoyuDeskPrefs {
  const src =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  return {
    keyboardRgbMode:
      src && isKeyboardRgbMode(src.keyboardRgbMode)
        ? src.keyboardRgbMode
        : fallback.keyboardRgbMode,
    comboStarsEnabled:
      src && typeof src.comboStarsEnabled === 'boolean'
        ? src.comboStarsEnabled
        : fallback.comboStarsEnabled,
    holidayHeadwearEnabled:
      src && typeof src.holidayHeadwearEnabled === 'boolean'
        ? src.holidayHeadwearEnabled
        : fallback.holidayHeadwearEnabled,
    softHoverFadeEnabled:
      src && typeof src.softHoverFadeEnabled === 'boolean'
        ? src.softHoverFadeEnabled
        : fallback.softHoverFadeEnabled,
    hydrateReminderMinutes:
      src && isHydrateReminderMinutes(src.hydrateReminderMinutes)
        ? src.hydrateReminderMinutes
        : fallback.hydrateReminderMinutes,
    emotionDramasEnabled:
      src && typeof src.emotionDramasEnabled === 'boolean'
        ? src.emotionDramasEnabled
        : fallback.emotionDramasEnabled,
  };
}

export function loadDeskPrefs(): MomoyuDeskPrefs {
  const storage = getStorageSafe();
  if (!storage) {
    return { ...DEFAULT_DESK_PREFS };
  }
  try {
    const raw = storage.getItem(DESK_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_DESK_PREFS };
    return normalizeDeskPrefs(JSON.parse(raw), DEFAULT_DESK_PREFS);
  } catch {
    return { ...DEFAULT_DESK_PREFS };
  }
}

export function saveDeskPrefs(patch: Partial<MomoyuDeskPrefs>): MomoyuDeskPrefs {
  const current = loadDeskPrefs();
  const next = normalizeDeskPrefs(patch, current);
  const storage = getStorageSafe();
  if (storage) {
    try {
      storage.setItem(DESK_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota / private mode errors
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      if (typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent(DESK_PREFS_EVENT, { detail: next }));
      }
    } catch {
      // ignore browser dispatch fallback errors
    }
  }
  if (isTauriEnv()) {
    void emit(DESK_PREFS_EVENT, next).catch(() => {});
  }
  return next;
}

export function subscribeDeskPrefs(
  cb: (prefs: MomoyuDeskPrefs) => void,
): () => void {
  let disposed = false;
  let unlistenTauri: UnlistenFn | null = null;
  let lastSerialized = '';
  let lastDeliveredAt = 0;

  const deliver = (next: MomoyuDeskPrefs) => {
    if (disposed) return;
    const serialized = JSON.stringify(next);
    const now = Date.now();
    // Deduplicate same-window CustomEvent + Tauri loopback echo within 80ms
    if (serialized === lastSerialized && now - lastDeliveredAt < 80) {
      return;
    }
    lastSerialized = serialized;
    lastDeliveredAt = now;
    cb(next);
  };

  const onStorage = (ev: StorageEvent) => {
    if (ev.key !== null && ev.key !== DESK_PREFS_STORAGE_KEY) return;
    deliver(loadDeskPrefs());
  };

  const onCustomEvent = (ev: Event) => {
    const detail = (ev as CustomEvent<Partial<MomoyuDeskPrefs>>).detail;
    if (detail && typeof detail === 'object') {
      deliver(normalizeDeskPrefs(detail, loadDeskPrefs()));
    } else {
      deliver(loadDeskPrefs());
    }
  };

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', onStorage);
    window.addEventListener(DESK_PREFS_EVENT, onCustomEvent);
  }

  if (isTauriEnv()) {
    void listen<Partial<MomoyuDeskPrefs>>(DESK_PREFS_EVENT, (ev) => {
      if (disposed) return;
      const next = normalizeDeskPrefs(ev.payload, loadDeskPrefs());
      const storage = getStorageSafe();
      if (storage) {
        try {
          storage.setItem(DESK_PREFS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      deliver(next);
    })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlistenTauri = fn;
        }
      })
      .catch(() => {});
  }

  return () => {
    disposed = true;
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(DESK_PREFS_EVENT, onCustomEvent);
    }
    if (unlistenTauri) {
      const fn = unlistenTauri;
      unlistenTauri = null;
      try {
        fn();
      } catch {
        // ignore
      }
    }
  };
}
