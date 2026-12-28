import type { HotUpdateStatus } from './hotUpdateClient';
import {
  cleanVersionString,
  isStoreManagedApp,
  type NormalizedUpdateInfo,
} from './updateStatusModel';

export const UPDATE_SNOOZE_STORAGE_KEY = 'momoyu_update_snooze_v1';
export const LEGACY_DISMISSED_UPDATE_KEY = 'kurocat_dismissed_update_version';
export const DEFAULT_SNOOZE_DAYS = 7;
export const DAY_MS = 24 * 60 * 60 * 1000;

export interface UpdateSnoozeRecord {
  version: string;
  snoozedAt: number;
  expiresAt: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

function resolveStorage(explicit?: StorageLike | null): StorageLike | null {
  if (explicit !== undefined) return explicit;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return null;
}

export function normalizeSnoozeVersion(raw: string | null | undefined): string {
  const cleaned = cleanVersionString(raw, '');
  return cleaned.trim();
}

export function loadUpdateSnoozeRecord(options?: {
  storage?: StorageLike | null;
  nowMs?: number;
}): UpdateSnoozeRecord | null {
  const storage = resolveStorage(options?.storage);
  if (!storage) return null;
  const nowMs = options?.nowMs ?? Date.now();

  try {
    const raw = storage.getItem(UPDATE_SNOOZE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UpdateSnoozeRecord> | null;
      const version = normalizeSnoozeVersion(parsed?.version);
      const snoozedAt = Number(parsed?.snoozedAt);
      const expiresAt = Number(parsed?.expiresAt);
      if (
        version &&
        Number.isFinite(snoozedAt) &&
        Number.isFinite(expiresAt) &&
        expiresAt > snoozedAt
      ) {
        if (nowMs < expiresAt) {
          return { version, snoozedAt, expiresAt };
        }
        storage.removeItem?.(UPDATE_SNOOZE_STORAGE_KEY);
        return null;
      }
      storage.removeItem?.(UPDATE_SNOOZE_STORAGE_KEY);
    }
  } catch {
    storage.removeItem?.(UPDATE_SNOOZE_STORAGE_KEY);
  }

  // Migrate legacy permanent dismiss key into a 7-day snooze so users are never muted forever.
  try {
    const legacy = normalizeSnoozeVersion(storage.getItem(LEGACY_DISMISSED_UPDATE_KEY));
    if (legacy) {
      const migrated: UpdateSnoozeRecord = {
        version: legacy,
        snoozedAt: nowMs,
        expiresAt: nowMs + DEFAULT_SNOOZE_DAYS * DAY_MS,
      };
      storage.setItem(UPDATE_SNOOZE_STORAGE_KEY, JSON.stringify(migrated));
      storage.removeItem?.(LEGACY_DISMISSED_UPDATE_KEY);
      return migrated;
    }
  } catch {
    // Ignore storage errors
  }

  return null;
}

export function snoozeUpdateVersion(
  version: string,
  options?: {
    storage?: StorageLike | null;
    nowMs?: number;
    days?: number;
  },
): UpdateSnoozeRecord | null {
  const cleanVer = normalizeSnoozeVersion(version);
  if (!cleanVer) return null;
  const storage = resolveStorage(options?.storage);
  const nowMs = options?.nowMs ?? Date.now();
  const days = Math.max(1, Math.floor(options?.days ?? DEFAULT_SNOOZE_DAYS));
  const record: UpdateSnoozeRecord = {
    version: cleanVer,
    snoozedAt: nowMs,
    expiresAt: nowMs + days * DAY_MS,
  };
  if (storage) {
    try {
      storage.setItem(UPDATE_SNOOZE_STORAGE_KEY, JSON.stringify(record));
      storage.removeItem?.(LEGACY_DISMISSED_UPDATE_KEY);
    } catch {
      // Ignore storage quota errors
    }
  }
  return record;
}

export function isUpdateVersionSnoozed(
  version: string | null | undefined,
  options?: {
    storage?: StorageLike | null;
    nowMs?: number;
  },
): boolean {
  const target = normalizeSnoozeVersion(version);
  if (!target) return false;
  const nowMs = options?.nowMs ?? Date.now();
  const record = loadUpdateSnoozeRecord({ storage: options?.storage, nowMs });
  if (!record) return false;
  return record.version === target && nowMs < record.expiresAt;
}

export function clearUpdateSnooze(storage?: StorageLike | null): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.removeItem?.(UPDATE_SNOOZE_STORAGE_KEY);
    store.removeItem?.(LEGACY_DISMISSED_UPDATE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface UpdateValueCardVisibilityInput {
  updateInfo: NormalizedUpdateInfo | null;
  hotStatus: HotUpdateStatus | null;
  activeView: string;
  busy: 'none' | 'checking' | 'applying' | 'downloading';
  snoozed: boolean;
}

export function shouldShowUpdateValueCard(input: UpdateValueCardVisibilityInput): boolean {
  const { updateInfo, hotStatus, activeView, busy, snoozed } = input;
  const isHomeTab =
    activeView === 'friends' || activeView === 'cats' || activeView === 'toolbox';
  if (!isHomeTab) return false;
  if (busy === 'downloading' || busy === 'applying') return false;
  if (isStoreManagedApp(hotStatus, updateInfo)) return false;
  if (!updateInfo) return false;
  if (!updateInfo.hasUpdate && !updateInfo.installPathIssue) return false;
  if (snoozed) return false;
  return Boolean(updateInfo.latestVersion || updateInfo.installPathIssue);
}
