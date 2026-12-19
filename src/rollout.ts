import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import {
  getHotContentPack,
  onHotContentPackUpdated,
  type HotContentPack,
} from './hotUpdateClient';
import { trackEvent } from './analytics/telemetry';

export type RolloutFeatureKey =
  | 'comedy_v1'
  | 'music_stage'
  | 'photo_studio'
  | 'social_coop_v1'
  | 'desk_fx_v1'
  | 'emotion_dramas_v1';

export const ROLLOUT_FEATURE_KEYS: readonly RolloutFeatureKey[] = [
  'comedy_v1',
  'music_stage',
  'photo_studio',
  'social_coop_v1',
  'desk_fx_v1',
  'emotion_dramas_v1',
];

export const ROLLOUT_PACK_CACHE_KEY = 'momoyu_rollout_pack_cache_v1';
export const ROLLOUT_PET_ID_CACHE_KEY = 'momoyu_rollout_pet_id_v1';

const SOCIAL_HOME_CACHE_KEY = 'momoyu_social_home_cache_v1';
const ANALYTICS_ANON_ID_KEY = 'momoyu_analytics_anon_id_v1';

export interface RolloutFeatureRule {
  label?: string;
  enabled?: boolean;
  killSwitch?: boolean;
  percent?: number;
  salt?: string;
  allowPetIds?: string[];
  allowAnonIds?: string[];
  denyPetIds?: string[];
  denyAnonIds?: string[];
}

export interface RolloutConfig {
  schemaVersion: number;
  rolloutRevision: number;
  updatedAt: string;
  defaultSalt: string;
  features: Partial<Record<RolloutFeatureKey, RolloutFeatureRule>>;
}

export interface RolloutIdentity {
  petId?: string | null;
  anonId?: string | null;
}

export type RolloutDecisionReason =
  | 'unconfigured'
  | 'kill_switch'
  | 'denied'
  | 'allow_pet_id'
  | 'allow_anon_id'
  | 'full_rollout'
  | 'zero_percent'
  | 'no_identity'
  | 'percent_hit'
  | 'percent_miss';

export interface RolloutDecision {
  flagKey: RolloutFeatureKey;
  hit: boolean;
  reason: RolloutDecisionReason;
  bucket: number | null;
  threshold: number;
  percent: number;
  stableId: string;
  salt: string;
  rolloutRevision: number;
}

export interface RolloutRuntimeSnapshot {
  config: RolloutConfig | null;
  identity: RolloutIdentity;
  initialized: boolean;
}

interface SocialStatusLike {
  petId?: string | null;
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function normalizeRolloutId(raw: unknown): string {
  return String(raw || '').trim().toUpperCase();
}

export function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function computeRolloutBucket(
  featureKey: string,
  salt: string,
  stableId: string,
): number {
  const input =
    String(featureKey || '') +
    ':' +
    String(salt || '') +
    ':' +
    normalizeRolloutId(stableId);
  return fnv1a32(input) % 10000;
}

function clampPercent(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return 0;
  if (num < 0) return 0;
  if (num > 100) return 100;
  return num;
}

function listHasNormalizedId(list: unknown, target: string): boolean {
  if (!target || !Array.isArray(list) || list.length === 0) return false;
  for (let i = 0; i < list.length; i += 1) {
    if (normalizeRolloutId(list[i]) === target) return true;
  }
  return false;
}

export function evaluateRolloutFlag(
  flagKey: RolloutFeatureKey,
  config: RolloutConfig | null | undefined,
  identity: RolloutIdentity | null | undefined,
): RolloutDecision {
  const petId = normalizeRolloutId(identity?.petId);
  const anonId = normalizeRolloutId(identity?.anonId);
  const stableId = petId || anonId;
  const revision =
    config && typeof config.rolloutRevision === 'number' && Number.isFinite(config.rolloutRevision)
      ? config.rolloutRevision
      : 0;

  if (
    !config ||
    typeof config !== 'object' ||
    !config.features ||
    typeof config.features !== 'object' ||
    !hasOwn(config.features, flagKey)
  ) {
    return {
      flagKey,
      hit: false,
      reason: 'unconfigured',
      bucket: null,
      threshold: 0,
      percent: 0,
      stableId,
      salt: '',
      rolloutRevision: revision,
    };
  }

  const rule = config.features[flagKey];
  if (!rule || typeof rule !== 'object') {
    return {
      flagKey,
      hit: false,
      reason: 'unconfigured',
      bucket: null,
      threshold: 0,
      percent: 0,
      stableId,
      salt: '',
      rolloutRevision: revision,
    };
  }

  const percent = clampPercent(rule.percent);
  const threshold = Math.round(percent * 100);
  const salt =
    typeof rule.salt === 'string' && rule.salt.trim()
      ? rule.salt.trim()
      : typeof config.defaultSalt === 'string'
        ? config.defaultSalt.trim()
        : '';

  if (rule.killSwitch === true || rule.enabled === false) {
    return {
      flagKey,
      hit: false,
      reason: 'kill_switch',
      bucket: null,
      threshold,
      percent,
      stableId,
      salt,
      rolloutRevision: revision,
    };
  }

  if (
    listHasNormalizedId(rule.denyPetIds, petId) ||
    listHasNormalizedId(rule.denyAnonIds, anonId)
  ) {
    return {
      flagKey,
      hit: false,
      reason: 'denied',
      bucket: null,
      threshold,
      percent,
      stableId,
      salt,
      rolloutRevision: revision,
    };
  }

  if (listHasNormalizedId(rule.allowPetIds, petId)) {
    return {
      flagKey,
      hit: true,
      reason: 'allow_pet_id',
      bucket: null,
      threshold,
      percent,
      stableId,
      salt,
      rolloutRevision: revision,
    };
  }

  if (listHasNormalizedId(rule.allowAnonIds, anonId)) {
    return {
      flagKey,
      hit: true,
      reason: 'allow_anon_id',
      bucket: null,
      threshold,
      percent,
      stableId,
      salt,
      rolloutRevision: revision,
    };
  }

  if (percent >= 100) {
    const bucket = stableId ? computeRolloutBucket(flagKey, salt, stableId) : null;
    return {
      flagKey,
      hit: true,
      reason: 'full_rollout',
      bucket,
      threshold: 10000,
      percent: 100,
      stableId,
      salt,
      rolloutRevision: revision,
    };
  }

  if (percent <= 0) {
    return {
      flagKey,
      hit: false,
      reason: 'zero_percent',
      bucket: null,
      threshold: 0,
      percent: 0,
      stableId,
      salt,
      rolloutRevision: revision,
    };
  }

  if (!stableId) {
    return {
      flagKey,
      hit: false,
      reason: 'no_identity',
      bucket: null,
      threshold,
      percent,
      stableId: '',
      salt,
      rolloutRevision: revision,
    };
  }

  const bucket = computeRolloutBucket(flagKey, salt, stableId);
  const hit = bucket < threshold;
  return {
    flagKey,
    hit,
    reason: hit ? 'percent_hit' : 'percent_miss',
    bucket,
    threshold,
    percent,
    stableId,
    salt,
    rolloutRevision: revision,
  };
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const cleaned = normalizeRolloutId(raw[i]);
    if (cleaned && out.indexOf(cleaned) < 0) {
      out.push(cleaned);
    }
  }
  return out;
}

export function normalizeRolloutConfig(raw: unknown): RolloutConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!obj.features || typeof obj.features !== 'object' || Array.isArray(obj.features)) {
    return null;
  }
  const rawFeatures = obj.features as Record<string, unknown>;
  const features: Partial<Record<RolloutFeatureKey, RolloutFeatureRule>> = {};
  const defaultSalt = typeof obj.defaultSalt === 'string' ? obj.defaultSalt.trim() : '';

  for (let i = 0; i < ROLLOUT_FEATURE_KEYS.length; i += 1) {
    const key = ROLLOUT_FEATURE_KEYS[i];
    if (!hasOwn(rawFeatures, key)) continue;
    const item = rawFeatures[key];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const rule: RolloutFeatureRule = {
      enabled: typeof r.enabled === 'boolean' ? r.enabled : true,
      killSwitch: r.killSwitch === true,
      percent: clampPercent(r.percent),
      salt: typeof r.salt === 'string' && r.salt.trim() ? r.salt.trim() : defaultSalt,
      allowPetIds: normalizeStringList(r.allowPetIds),
      allowAnonIds: normalizeStringList(r.allowAnonIds),
      denyPetIds: normalizeStringList(r.denyPetIds),
    };
    if (typeof r.label === 'string') {
      rule.label = r.label;
    }
    if (Array.isArray(r.denyAnonIds) && r.denyAnonIds.length > 0) {
      rule.denyAnonIds = normalizeStringList(r.denyAnonIds);
    }
    features[key] = rule;
  }

  return {
    schemaVersion:
      typeof obj.schemaVersion === 'number' && Number.isFinite(obj.schemaVersion)
        ? obj.schemaVersion
        : 1,
    rolloutRevision:
      typeof obj.rolloutRevision === 'number' && Number.isFinite(obj.rolloutRevision)
        ? obj.rolloutRevision
        : 1,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    defaultSalt,
    features,
  };
}

export function extractRolloutConfigFromPack(
  pack: HotContentPack | null | undefined,
): RolloutConfig | null {
  if (!pack || typeof pack !== 'object') return null;
  const pluginData = pack.pluginData;
  if (!pluginData || typeof pluginData !== 'object') return null;
  if (!hasOwn(pluginData, 'rollout')) return null;
  return normalizeRolloutConfig((pluginData as Record<string, unknown>).rollout);
}

function getStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {}
  return null;
}

function generateSafeAnonHex(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      let hex = '';
      for (let i = 0; i < bytes.length; i += 1) {
        const part = bytes[i].toString(16);
        hex += part.length < 2 ? '0' + part : part;
      }
      return hex;
    }
  } catch {}
  const a = Date.now().toString(16);
  const b = Math.floor(Math.random() * 0xffffffff).toString(16);
  const c = Math.floor(Math.random() * 0xffffffff).toString(16);
  return (a + b + c + '0000000000000000').slice(0, 32);
}

function readCachedPetId(storage: Storage | null): string {
  if (!storage) return '';
  try {
    const direct = normalizeRolloutId(storage.getItem(ROLLOUT_PET_ID_CACHE_KEY));
    if (direct) return direct;
  } catch {}
  try {
    const rawHome = storage.getItem(SOCIAL_HOME_CACHE_KEY);
    if (rawHome) {
      const parsed = JSON.parse(rawHome) as {
        home?: { profile?: { id?: string } };
      } | null;
      const fromHome = normalizeRolloutId(parsed?.home?.profile?.id);
      if (fromHome) {
        try {
          storage.setItem(ROLLOUT_PET_ID_CACHE_KEY, fromHome);
        } catch {}
        return fromHome;
      }
    }
  } catch {}
  return '';
}

function readOrCreateCachedAnonId(storage: Storage | null): string {
  if (!storage) return '';
  try {
    const existing = String(storage.getItem(ANALYTICS_ANON_ID_KEY) || '').trim();
    if (existing.length >= 12) return existing;
    const fresh = generateSafeAnonHex();
    storage.setItem(ANALYTICS_ANON_ID_KEY, fresh);
    return fresh;
  } catch {
    return '';
  }
}

function readCachedRolloutConfig(storage: Storage | null): RolloutConfig | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(ROLLOUT_PACK_CACHE_KEY);
    if (!raw) return null;
    return normalizeRolloutConfig(JSON.parse(raw));
  } catch {
    return null;
  }
}

let hydratedFromCache = false;
let engineInitialized = false;
let liveConfig: RolloutConfig | null = null;
let liveConfigSerialized = '';
let liveIdentity: RolloutIdentity = { petId: '', anonId: '' };

const listeners = new Set<() => void>();
const reportedExposureFlags = new Set<string>();
const unlistenFns: Array<() => void> = [];

function serializeConfig(config: RolloutConfig | null): string {
  if (!config) return '';
  try {
    return JSON.stringify(config);
  } catch {
    return '';
  }
}

function ensureHydratedFromCache(): void {
  if (hydratedFromCache) return;
  hydratedFromCache = true;
  const storage = getStorageSafe();
  liveConfig = readCachedRolloutConfig(storage);
  liveConfigSerialized = serializeConfig(liveConfig);
  liveIdentity = {
    petId: readCachedPetId(storage),
    anonId: readOrCreateCachedAnonId(storage),
  };
}

function notifyRolloutListeners(): void {
  listeners.forEach((cb) => {
    try {
      cb();
    } catch {}
  });
}

function updateLiveConfig(next: RolloutConfig | null, persist: boolean): boolean {
  ensureHydratedFromCache();
  const nextSerialized = serializeConfig(next);
  if (persist) {
    const storage = getStorageSafe();
    if (storage) {
      try {
        if (next) storage.setItem(ROLLOUT_PACK_CACHE_KEY, nextSerialized);
        else storage.removeItem(ROLLOUT_PACK_CACHE_KEY);
      } catch {}
    }
  }
  if (nextSerialized === liveConfigSerialized) {
    return false;
  }
  liveConfig = next;
  liveConfigSerialized = nextSerialized;
  return true;
}

function updateLivePetId(rawPetId: string | null | undefined, persist: boolean): boolean {
  ensureHydratedFromCache();
  const normalized = normalizeRolloutId(rawPetId);
  if (!normalized) return false;
  if (persist) {
    const storage = getStorageSafe();
    if (storage) {
      try {
        storage.setItem(ROLLOUT_PET_ID_CACHE_KEY, normalized);
      } catch {}
    }
  }
  if (normalizeRolloutId(liveIdentity.petId) === normalized) {
    return false;
  }
  liveIdentity = {
    petId: normalized,
    anonId: liveIdentity.anonId || readOrCreateCachedAnonId(getStorageSafe()),
  };
  return true;
}

function maybeReportRolloutExposure(decision: RolloutDecision): void {
  if (!isTauriRuntime()) return;
  if (!liveConfig) return;
  if (reportedExposureFlags.has(decision.flagKey)) return;
  reportedExposureFlags.add(decision.flagKey);
  try {
    trackEvent('rollout_exposure', {
      flag: decision.flagKey,
      hit: decision.hit,
      reason: decision.reason,
      bucket: decision.bucket === null ? -1 : decision.bucket,
      percent: decision.percent,
      rev: decision.rolloutRevision,
    });
  } catch {}
}

function parseBrowserRolloutOverride(flagKey: RolloutFeatureKey): boolean | null {
  if (typeof window === 'undefined' || isTauriRuntime()) return null;
  const search = window.location && typeof window.location.search === 'string'
    ? window.location.search
    : '';
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('rollout');
    if (raw === null) return null;
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return null;
    if (trimmed === 'off' || trimmed === 'none' || trimmed === '0' || trimmed === 'false') {
      return false;
    }
    if (trimmed === 'all' || trimmed === 'on' || trimmed === '1' || trimmed === 'true') {
      return true;
    }
    const parts = trimmed.split(',');
    const target = flagKey.toLowerCase();
    for (let i = 0; i < parts.length; i += 1) {
      if (parts[i].trim() === target) return true;
    }
    return false;
  } catch {
    return null;
  }
}

export function getRolloutDecision(flagKey: RolloutFeatureKey): RolloutDecision {
  ensureHydratedFromCache();
  return evaluateRolloutFlag(flagKey, liveConfig, liveIdentity);
}

export function isFeatureRolledOut(flagKey: RolloutFeatureKey): boolean {
  if (!isTauriRuntime()) {
    const override = parseBrowserRolloutOverride(flagKey);
    if (override !== null) return override;
    return true;
  }
  const decision = getRolloutDecision(flagKey);
  maybeReportRolloutExposure(decision);
  return decision.hit;
}

export function getRolloutSnapshot(): RolloutRuntimeSnapshot {
  ensureHydratedFromCache();
  return {
    config: liveConfig,
    identity: {
      petId: liveIdentity.petId || '',
      anonId: liveIdentity.anonId || '',
    },
    initialized: engineInitialized,
  };
}

export function syncRolloutFromContentPack(pack: HotContentPack | null | undefined): boolean {
  if (!pack || typeof pack !== 'object') return false;
  const extracted = extractRolloutConfigFromPack(pack);
  const changed = updateLiveConfig(extracted, true);
  if (changed) {
    notifyRolloutListeners();
  }
  return changed;
}

export function syncRolloutPetId(petId: string | null | undefined): boolean {
  const changed = updateLivePetId(petId, true);
  if (changed) {
    notifyRolloutListeners();
  }
  return changed;
}

export function subscribeRollout(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function attachStorageListenerOnce(): void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  const onStorage = (ev: StorageEvent) => {
    const key = ev && typeof ev.key === 'string' ? ev.key : '';
    if (
      key &&
      key !== ROLLOUT_PACK_CACHE_KEY &&
      key !== ROLLOUT_PET_ID_CACHE_KEY &&
      key !== SOCIAL_HOME_CACHE_KEY &&
      key !== ANALYTICS_ANON_ID_KEY
    ) {
      return;
    }
    const storage = getStorageSafe();
    let changed = false;
    if (!key || key === ROLLOUT_PACK_CACHE_KEY) {
      if (updateLiveConfig(readCachedRolloutConfig(storage), false)) {
        changed = true;
      }
    }
    if (!key || key === ROLLOUT_PET_ID_CACHE_KEY || key === SOCIAL_HOME_CACHE_KEY) {
      const nextPetId = readCachedPetId(storage);
      if (normalizeRolloutId(liveIdentity.petId) !== nextPetId) {
        liveIdentity = {
          petId: nextPetId,
          anonId: liveIdentity.anonId || readOrCreateCachedAnonId(storage),
        };
        changed = true;
      }
    }
    if (!key || key === ANALYTICS_ANON_ID_KEY) {
      const nextAnonId = readOrCreateCachedAnonId(storage);
      if (String(liveIdentity.anonId || '') !== nextAnonId) {
        liveIdentity = {
          petId: liveIdentity.petId || '',
          anonId: nextAnonId,
        };
        changed = true;
      }
    }
    if (changed) {
      notifyRolloutListeners();
    }
  };
  window.addEventListener('storage', onStorage);
  unlistenFns.push(() => {
    try {
      window.removeEventListener('storage', onStorage);
    } catch {}
  });
}

export async function initRolloutEngine(): Promise<RolloutRuntimeSnapshot> {
  ensureHydratedFromCache();
  const isFirstInit = !engineInitialized;
  engineInitialized = true;

  if (isFirstInit) {
    attachStorageListenerOnce();
  }

  if (!isTauriRuntime()) {
    return getRolloutSnapshot();
  }

  if (isFirstInit) {
    try {
      const unlistenPack = await onHotContentPackUpdated((pack) => {
        syncRolloutFromContentPack(pack);
      });
      if (unlistenPack) unlistenFns.push(unlistenPack);
    } catch {}

    try {
      const unlistenSocial: UnlistenFn = await listen<SocialStatusLike>(
        'momoyu-social-summary',
        (ev) => {
          if (ev && ev.payload && ev.payload.petId) {
            syncRolloutPetId(ev.payload.petId);
          }
        },
      );
      unlistenFns.push(unlistenSocial);
    } catch {}
  }

  const [packResult, socialResult] = await Promise.all([
    getHotContentPack().catch(() => null),
    invoke<SocialStatusLike | null>('social_status').catch(() => null),
  ]);

  let changed = false;
  if (packResult) {
    const extracted = extractRolloutConfigFromPack(packResult);
    if (updateLiveConfig(extracted, true)) {
      changed = true;
    }
  }
  if (socialResult && socialResult.petId) {
    if (updateLivePetId(socialResult.petId, true)) {
      changed = true;
    }
  }

  if (changed) {
    notifyRolloutListeners();
  }

  return getRolloutSnapshot();
}

export function resetRolloutEngineForTest(): void {
  while (unlistenFns.length > 0) {
    const fn = unlistenFns.pop();
    if (fn) {
      try {
        fn();
      } catch {}
    }
  }
  listeners.clear();
  reportedExposureFlags.clear();
  hydratedFromCache = false;
  engineInitialized = false;
  liveConfig = null;
  liveConfigSerialized = '';
  liveIdentity = { petId: '', anonId: '' };
}
