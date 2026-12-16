export const CAT_HANDOVER_ANIM_V2_KEY = 'momoyu.catHandoverAnimV2' as const;
export const CAT_HANDOVER_SOUND_V2_KEY = 'momoyu.catHandoverSoundV2' as const;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage access errors
  }
  return null;
}

function readBoolPref(key: string, defaultValue: boolean, storage?: StorageLike | null): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return defaultValue;
  try {
    const raw = store.getItem(key);
    if (raw === null || raw === undefined || raw === '') return defaultValue;
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
    return defaultValue;
  } catch {
    return defaultValue;
  }
}

function writeBoolPref(key: string, value: boolean, storage?: StorageLike | null): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(key, value ? 'true' : 'false');
  } catch {
    // ignore storage quota errors
  }
}

export function getCatHandoverAnimV2Enabled(storage?: StorageLike | null): boolean {
  return readBoolPref(CAT_HANDOVER_ANIM_V2_KEY, true, storage);
}

export function setCatHandoverAnimV2Enabled(enabled: boolean, storage?: StorageLike | null): void {
  writeBoolPref(CAT_HANDOVER_ANIM_V2_KEY, Boolean(enabled), storage);
}

export function getCatHandoverSoundV2Enabled(storage?: StorageLike | null): boolean {
  return readBoolPref(CAT_HANDOVER_SOUND_V2_KEY, true, storage);
}

export function setCatHandoverSoundV2Enabled(enabled: boolean, storage?: StorageLike | null): void {
  writeBoolPref(CAT_HANDOVER_SOUND_V2_KEY, Boolean(enabled), storage);
}

export interface HandoverDuelSoundGateInput {
  soundPrefEnabled: boolean;
  globalMuted: boolean;
  quietMode: boolean;
  dnd: boolean;
  privacyActive: boolean;
  fullscreenYielded: boolean;
  displaySleeping: boolean;
}

/**
 * Pure sound gate for cat-handover duel yowl:
 * - Respects global mute, quiet mode, DND, privacy, fullscreen yield, and display sleep.
 * - Intentionally decoupled from daily keyboard `sound_enabled` (which defaults to false in v0.6.5).
 */
export function evaluateHandoverDuelSoundAllowed(input: HandoverDuelSoundGateInput): boolean {
  if (!input.soundPrefEnabled) return false;
  if (input.globalMuted) return false;
  if (input.quietMode || input.dnd) return false;
  if (input.privacyActive || input.fullscreenYielded || input.displaySleeping) return false;
  return true;
}
