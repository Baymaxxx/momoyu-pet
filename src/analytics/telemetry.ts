import { invoke } from '@tauri-apps/api/core';
import { FALLBACK_APP_VERSION } from '../updateStatusModel';

const ANON_ID_KEY = 'momoyu_analytics_anon_id_v1';
const ENABLED_KEY = 'momoyu_analytics_enabled_v1';
const QUEUE_KEY = 'momoyu_analytics_queue_v1';

export interface TelemetryEvent {
  name: string;
  props?: Record<string, string | number | boolean>;
  ts?: number;
}

export interface PluginPopularityRecord {
  activeCats: number;
  uses: number;
}

export interface TelemetryHotStatusLike {
  nativeVersion?: string | null;
  activeWebVersion?: string | null;
}

export interface TelemetryVersionContext {
  explicitVersion?: string | null;
  overrideVersion?: string | null;
  hotStatus?: TelemetryHotStatusLike | null;
  buildHotBundleVersion?: string | null;
  buildAppVersion?: string | null;
  fallbackVersion?: string | null;
}

let flushTimer: number | null = null;
let flushing = false;
let manualVersionOverride: string | null = null;
let cachedRuntimeHotStatus: TelemetryHotStatusLike | null = null;
let runtimeHotStatusCheckedAt = 0;

function cleanVersionToken(raw: string | null | undefined): string {
  if (!raw) return '';
  return String(raw)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/^v/i, '')
    .slice(0, 32);
}

function getBuildAppVersion(): string {
  try {
    return typeof __MOMOYU_APP_VERSION__ === 'string' ? cleanVersionToken(__MOMOYU_APP_VERSION__) : '';
  } catch {
    return '';
  }
}

function getBuildHotBundleVersion(): string {
  try {
    return typeof __MOMOYU_HOT_BUNDLE_VERSION__ === 'string'
      ? cleanVersionToken(__MOMOYU_HOT_BUNDLE_VERSION__)
      : '';
  } catch {
    return '';
  }
}

/**
 * Pure version resolution helper (unit-testable):
 * 1. Explicit argument passed to flushTelemetry(ver)
 * 2. Manual runtime override set via setTelemetryVersionOverride(ver)
 * 3. Active runtime hot-update bundle or native version from hot_update_status
 * 4. Build-time hot bundle version injected by Vite define (__MOMOYU_HOT_BUNDLE_VERSION__)
 * 5. Build-time package.json version injected by Vite define (__MOMOYU_APP_VERSION__)
 * 6. FALLBACK_APP_VERSION (never hardcoded to stale 0.6.0)
 */
export function resolveTelemetryAppVersion(ctx: TelemetryVersionContext = {}): string {
  const explicit = cleanVersionToken(ctx.explicitVersion);
  if (explicit) return explicit;

  const override = cleanVersionToken(ctx.overrideVersion ?? manualVersionOverride);
  if (override) return override;

  const hot = ctx.hotStatus !== undefined ? ctx.hotStatus : cachedRuntimeHotStatus;
  if (hot) {
    const activeWeb = cleanVersionToken(hot.activeWebVersion);
    const nativeVer = cleanVersionToken(hot.nativeVersion);
    if (activeWeb) {
      if (!nativeVer || activeWeb.startsWith(nativeVer)) {
        return activeWeb;
      }
      return `${nativeVer}+${activeWeb}`.slice(0, 32);
    }
    if (nativeVer) return nativeVer;
  }

  const buildHot = cleanVersionToken(
    ctx.buildHotBundleVersion !== undefined ? ctx.buildHotBundleVersion : getBuildHotBundleVersion(),
  );
  if (buildHot) return buildHot;

  const buildApp = cleanVersionToken(
    ctx.buildAppVersion !== undefined ? ctx.buildAppVersion : getBuildAppVersion(),
  );
  if (buildApp) return buildApp;

  return cleanVersionToken(ctx.fallbackVersion ?? FALLBACK_APP_VERSION) || '0.6.5';
}

export function setTelemetryVersionOverride(version: string | null): void {
  const cleaned = cleanVersionToken(version);
  manualVersionOverride = cleaned || null;
}

export function resetTelemetryVersionCacheForTest(): void {
  manualVersionOverride = null;
  cachedRuntimeHotStatus = null;
  runtimeHotStatusCheckedAt = 0;
}

async function resolveRuntimeTelemetryAppVersion(explicitVersion?: string): Promise<string> {
  const explicit = cleanVersionToken(explicitVersion);
  if (explicit) return explicit;

  if (!manualVersionOverride && !cachedRuntimeHotStatus) {
    const now = Date.now();
    if (now - runtimeHotStatusCheckedAt >= 60_000) {
      runtimeHotStatusCheckedAt = now;
      try {
        const status = await invoke<TelemetryHotStatusLike | null>('hot_update_status');
        if (status && typeof status === 'object') {
          const nativeVersion = cleanVersionToken(status.nativeVersion);
          const activeWebVersion = cleanVersionToken(status.activeWebVersion);
          if (nativeVersion || activeWebVersion) {
            cachedRuntimeHotStatus = { nativeVersion, activeWebVersion };
          }
        }
      } catch {
        // Fallback smoothly to Vite build-time package.json / hot bundle version
      }
    }
  }

  return resolveTelemetryAppVersion({
    explicitVersion,
    overrideVersion: manualVersionOverride,
    hotStatus: cachedRuntimeHotStatus,
  });
}

function getOrCreateAnonId(): string {
  try {
    const existing = window.localStorage.getItem(ANON_ID_KEY);
    if (existing && existing.length >= 12) return existing;
    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
    window.localStorage.setItem(ANON_ID_KEY, fresh);
    return fresh;
  } catch {
    return 'anon_fallback';
  }
}

export function isAnalyticsEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(ENABLED_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export type InstallChannel =
  | 'ms_store_msix'
  | 'homebrew_cask'
  | 'scoop'
  | 'ai_install_script'
  | 'win_nsis_exe'
  | 'win_portable_zip'
  | 'mac_dmg_direct';

const VALID_INSTALL_CHANNELS = new Set<InstallChannel>([
  'ms_store_msix',
  'homebrew_cask',
  'scoop',
  'ai_install_script',
  'win_nsis_exe',
  'win_portable_zip',
  'mac_dmg_direct',
]);

export function normalizeInstallChannel(
  raw: string | null | undefined,
  fallbackPlatform?: 'macos' | 'windows' | string,
): InstallChannel {
  const clean = String(raw || '').trim().toLowerCase() as InstallChannel;
  if (VALID_INSTALL_CHANNELS.has(clean)) return clean;
  const plat = String(fallbackPlatform || detectPlatform()).toLowerCase();
  return plat.includes('mac') ? 'mac_dmg_direct' : 'win_portable_zip';
}

export async function resolveInstallChannel(
  fallbackPlatform?: 'macos' | 'windows' | string,
): Promise<InstallChannel> {
  const fallback = normalizeInstallChannel(null, fallbackPlatform);
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) {
    return fallback;
  }
  try {
    const detected = await invoke<string>('get_install_channel');
    return normalizeInstallChannel(detected, fallbackPlatform);
  } catch {
    return fallback;
  }
}

export function syncNativeAnalyticsPreference(): void {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
  const anonId = isAnalyticsEnabled() ? getOrCreateAnonId() : null;
  void invoke('sync_analytics_preference', { anonId }).catch(() => {});
}

export function setAnalyticsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0');
    syncNativeAnalyticsPreference();
    if (!enabled) {
      window.localStorage.removeItem(QUEUE_KEY);
    }
  } catch {}
}

function loadQueue(): TelemetryEvent[] {
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.slice(-40) : [];
  } catch {
    return [];
  }
}

function saveQueue(q: TelemetryEvent[]): void {
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-40)));
  } catch {}
}

function detectPlatform(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  if (ua.includes('mac')) return 'macos';
  if (ua.includes('win')) return 'windows';
  if (ua.includes('linux')) return 'linux';
  return 'web';
}

function scheduleFlush(delayMs = 12000): void {
  if (flushTimer !== null) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushTelemetry();
  }, delayMs);
}

/**
 * Privacy-first anonymous telemetry:
 * - Never collects keystrokes, user messages, window titles, or PII.
 * - Strictly respects the user-visible Settings switch (`isAnalyticsEnabled()`).
 */
export function trackEvent(
  name: string,
  props?: Record<string, string | number | boolean | null | undefined>,
): void {
  if (!isAnalyticsEnabled() || !name) return;
  const cleanProps: Record<string, string | number | boolean> = {};
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined) continue;
      if (typeof v === 'string') cleanProps[k] = v.slice(0, 48);
      else if (typeof v === 'number' && Number.isFinite(v)) cleanProps[k] = v;
      else if (typeof v === 'boolean') cleanProps[k] = v;
    }
  }
  const q = loadQueue();
  q.push({ name: name.slice(0, 48), props: cleanProps, ts: Date.now() });
  saveQueue(q);
  if (q.length >= 6) {
    void flushTelemetry();
  } else {
    scheduleFlush(12000);
  }
}

export async function flushTelemetry(appVersion?: string): Promise<void> {
  if (!isAnalyticsEnabled() || flushing) return;
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
  const q = loadQueue();
  if (q.length === 0) return;
  flushing = true;
  const batch = q.slice(0, 25);
  try {
    const resolvedVersion = await resolveRuntimeTelemetryAppVersion(appVersion);
    await invoke('social_rpc', {
      operation: 'analytics_batch',
      payload: {
        anonId: getOrCreateAnonId(),
        platform: detectPlatform(),
        appVersion: resolvedVersion,
        events: batch.map((e) => ({ name: e.name, props: e.props || {} })),
      },
    });
    const remaining = loadQueue().slice(batch.length);
    saveQueue(remaining);
  } catch {
    // Offline or not signed in yet; keep queued safely
  } finally {
    flushing = false;
  }
}

export async function fetchPluginPopularityStats(): Promise<Record<string, PluginPopularityRecord>> {
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) {
    return {};
  }
  try {
    const res = await invoke<{ stats?: Record<string, PluginPopularityRecord> }>('social_rpc', {
      operation: 'plugin_stats',
      payload: {},
    });
    return res && res.stats && typeof res.stats === 'object' ? res.stats : {};
  } catch {
    return {};
  }
}

/**
 * Cold-start friendly popularity label per Design Director spec:
 * - < 30: warm discovery badge (never awkward "3 人在用")
 * - 30..999: rounded "N+ 只猫在用"
 * - >= 1000: "1.2k 只猫在用"
 */
export function formatPopularityBadge(activeCats: number, isNew = false): string {
  if (!Number.isFinite(activeCats) || activeCats < 30) {
    return isNew ? '口碑新上架' : '搭子们在试玩';
  }
  if (activeCats < 1000) {
    const step = activeCats < 100 ? 10 : 50;
    const rounded = Math.max(30, Math.floor(activeCats / step) * step);
    return `${rounded}+ 只猫在用`;
  }
  return `${(activeCats / 1000).toFixed(1)}k 只猫在用`;
}
