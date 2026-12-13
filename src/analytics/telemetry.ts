import { invoke } from '@tauri-apps/api/core';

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

let flushTimer: number | null = null;
let flushing = false;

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

export function setAnalyticsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0');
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

export async function flushTelemetry(appVersion = '0.6.0'): Promise<void> {
  if (!isAnalyticsEnabled() || flushing) return;
  if (typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) return;
  const q = loadQueue();
  if (q.length === 0) return;
  flushing = true;
  const batch = q.slice(0, 25);
  try {
    await invoke('social_rpc', {
      operation: 'analytics_batch',
      payload: {
        anonId: getOrCreateAnonId(),
        platform: detectPlatform(),
        appVersion,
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
