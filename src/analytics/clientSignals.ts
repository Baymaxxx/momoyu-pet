import { flushTelemetry, isAnalyticsEnabled, trackEvent } from './telemetry';

export function errorReporter(send = trackEvent) {
  const seen = new Set<string>();
  return (error: unknown, fallback = '') => {
    if (seen.size >= 5 || !isAnalyticsEnabled()) return;
    try {
      const e = error instanceof Error ? error : undefined;
      const name = e?.name || 'Error';
      const message = e?.message || (typeof error === 'string' ? error : fallback);
      // Fingerprints stay in memory only. Never transmit messages, filenames or function names.
      const key = name + '\n' + message;
      if (seen.has(key)) return;
      seen.add(key);
      const stack = (e?.stack || '')
        .split('\n')
        .slice(0, 16)
        .filter((line) => /^\s*at |@/.test(line))
        .map((line) => line.match(/:(\d{1,7}:\d{1,7})\)?$/)?.[1])
        .filter(Boolean)
        .slice(0, 3)
        .join(' ')
        .slice(0, 48);
      send('client_js_error', {
        name: /^(?:Type|Range|Reference|Syntax|URI|Eval|Aggregate)?Error$/.test(name) ? name : 'Error',
        stack,
      });
    } catch {}
  };
}

export function watchErrors() {
  const report = errorReporter();
  window.addEventListener('error', (e) => report(e.error, e.message));
  window.addEventListener('unhandledrejection', (e) => report(e.reason));
}

export function updateResult(target: string | null | undefined, error?: unknown, phase = 'apply') {
  const targetVersion = target && /^[\w.+-]{1,48}$/.test(target) ? target : 'unknown';
  const reasons: [RegExp, string][] = [
    [/timeout|超时/i, 'timeout'],
    [/signature|签名|验签/i, 'signature'],
    [/network|网络/i, 'network'],
    [/download|下载/i, 'download'],
    [/rollback|回滚/i, 'rollback'],
    [/checksum|校验/i, 'checksum'],
    [/permission|权限/i, 'permission'],
    [/槽位|文件缺失/, 'missing_slot'],
  ];
  const reason = error ? reasons.find(([pattern]) => pattern.test(String(error)))?.[1] || 'unknown' : '';
  trackEvent(error ? 'hot_update_apply_fail' : 'hot_update_apply_ok', { targetVersion, phase, reason });
}

// A staged update may activate on next launch without a manual "apply" IPC.
export function reportHealthyBundle(
  status: { activeWebVersion: string | null; lastRolledBackFrom: string | null } | null,
) {
  if (!status || !isAnalyticsEnabled()) return;
  try {
    const key = 'momoyu_last_healthy_bundle';
    const previous = localStorage.getItem(key);
    const active = status.activeWebVersion || 'builtin';
    localStorage.setItem(key, active);
    if (status.lastRolledBackFrom) updateResult(status.lastRolledBackFrom, 'rollback', 'boot');
    else if (previous && previous !== active && status.activeWebVersion) updateResult(active, null, 'boot');
  } catch {}
}

export function workshopAction(pluginId: string, message: string) {
  // Existing OTA modules expose completion via host notifications. Only send enums.
  if (
    ![
      'cat-image-studio',
      'paper-pdf-workshop',
      'warm-card-studio',
      'warm-receipt-maker',
      'workday-money-drawer',
      'room-layout-sim',
    ].includes(pluginId)
  )
    return;
  const action = /已复制/.test(message)
    ? 'copy'
    : /已.*(?:保存|导出|打包)|直接保存/.test(message)
      ? 'export'
      : /已生成|已合成|已完成|已合并|已提取/.test(message)
        ? 'complete'
        : '';
  if (action) trackEvent('plugin_action', { pluginId, action });
}

const dailyKey = 'momoyu_daily_counts_v2';
const day = () => new Date().toDateString();
const empty = () => ({ date: day(), ms: 0, keys: 0, pets: 0 });
let daily = empty();
let last = 0;
let elapsed = 0;
let active = false;

function tick(exit = false) {
  const now = Date.now();
  const delta = Math.max(0, now - last);
  last = now;
  if (!isAnalyticsEnabled()) {
    daily = empty();
    elapsed = 0;
    active = false;
    try {
      localStorage.removeItem(dailyKey);
    } catch {}
    return;
  }
  if (daily.date !== day()) {
    daily = empty();
    elapsed = 0;
  } else if (delta <= 120000) {
    daily.ms += delta;
    elapsed += delta;
  }
  active = !exit;
  try {
    localStorage.setItem(dailyKey, JSON.stringify(daily));
  } catch {}
  if (!exit && elapsed < 1800000) return;
  elapsed = 0;
  const minutes = daily.ms / 60000;
  trackEvent('app_heartbeat', {
    online: minutes < 5 ? 'lt5m' : minutes < 30 ? '5_30m' : minutes < 120 ? '30_120m' : 'gt120m',
    keys: daily.keys < 100 ? 'lt100' : daily.keys < 1000 ? '100_999' : 'gte1000',
    pets: daily.pets,
  });
  void flushTelemetry();
}

export function countInput(kind: 'keys' | 'pets') {
  if (active) daily[kind]++;
}

export function startHeartbeat() {
  try {
    const saved = JSON.parse(localStorage.getItem(dailyKey) || 'null');
    if (saved?.date === day() && [saved.ms, saved.keys, saved.pets].every(Number.isSafeInteger)) {
      daily = { date: day(), ms: saved.ms, keys: saved.keys, pets: saved.pets };
    }
  } catch {}
  tick();
  window.setInterval(() => tick(), 60000);
  window.addEventListener('storage', (e) => {
    if (e.key === 'momoyu_analytics_enabled_v1') tick();
  });
  const end = () => {
    if (active) tick(true);
  };
  window.addEventListener('pagehide', end);
  window.addEventListener('beforeunload', end);
}
