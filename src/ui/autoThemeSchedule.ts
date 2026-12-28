import { emit, listen } from '@tauri-apps/api/event';
import type { AppleThemePreference } from '../appleTheme';

export type AutoDayNightMode = 'off' | 'schedule' | 'system';
export type DayNightThemeId = 'seaside' | 'starlight';

export const AUTO_DAYNIGHT_STORAGE_KEY = 'momoyu_auto_daynight_v1';
export const AUTO_DAYNIGHT_EVENT_NAME = 'momoyu-auto-daynight-changed';

/** Default daytime window: [06:30, 18:30) -> seaside; [18:30, 06:30) -> starlight. */
export const DAY_START_MINUTES = 6 * 60 + 30; // 390 (06:30)
export const NIGHT_START_MINUTES = 18 * 60 + 30; // 1110 (18:30)

export function normalizeAutoDayNightMode(raw: unknown): AutoDayNightMode {
  if (raw === 'schedule' || raw === 'system') return raw;
  return 'off';
}

export function loadAutoDayNightMode(): AutoDayNightMode {
  try {
    return normalizeAutoDayNightMode(window.localStorage.getItem(AUTO_DAYNIGHT_STORAGE_KEY));
  } catch {
    return 'off';
  }
}

export function saveAutoDayNightMode(mode: AutoDayNightMode, broadcast = true): AutoDayNightMode {
  const normalized = normalizeAutoDayNightMode(mode);
  try {
    window.localStorage.setItem(AUTO_DAYNIGHT_STORAGE_KEY, normalized);
  } catch {
    // ignore storage failures
  }
  if (broadcast) {
    void emit(AUTO_DAYNIGHT_EVENT_NAME, { mode: normalized }).catch(() => {});
  }
  return normalized;
}

export function isDaytimeForSchedule(date: Date): boolean {
  const mins = date.getHours() * 60 + date.getMinutes();
  return mins >= DAY_START_MINUTES && mins < NIGHT_START_MINUTES;
}

export function detectSystemPrefersDark(): boolean {
  try {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
}

export function resolveAutoDayNightTheme(
  mode: AutoDayNightMode,
  opts: { now?: Date; systemDark?: boolean } = {},
): DayNightThemeId | null {
  if (mode === 'off') return null;
  if (mode === 'system') {
    const isDark = typeof opts.systemDark === 'boolean' ? opts.systemDark : detectSystemPrefersDark();
    return isDark ? 'starlight' : 'seaside';
  }
  const now = opts.now ?? new Date();
  return isDaytimeForSchedule(now) ? 'seaside' : 'starlight';
}

export function formatAutoDayNightStatus(
  mode: AutoDayNightMode,
  opts: { now?: Date; systemDark?: boolean } = {},
): string {
  if (mode === 'off') return '海边工位 ⇄ 星夜工位';
  const target = resolveAutoDayNightTheme(mode, opts);
  if (mode === 'system') {
    return target === 'starlight'
      ? '系统深色 · 星夜工位'
      : '系统浅色 · 海边工位';
  }
  return target === 'starlight'
    ? '夜间 · 星夜工位 · 06:30 切海边'
    : '白昼 · 海边工位 · 18:30 切星夜';
}

/**
 * Pure helper: decides whether selecting a manual theme should turn off auto day/night.
 * Enforces strict single-source-of-truth: any manual theme selection disables auto day/night.
 */
export function shouldDisableAutoDayNightOnManualTheme(
  currentMode: AutoDayNightMode,
  _manualTheme: AppleThemePreference,
): boolean {
  return currentMode !== 'off';
}

export function msUntilNextMinuteBoundary(now: Date = new Date()): number {
  const elapsedInMinute = now.getSeconds() * 1000 + now.getMilliseconds();
  const remaining = 60_000 - elapsedInMinute;
  return Math.max(250, Math.min(60_050, remaining + 40));
}

export interface AutoDayNightControllerOptions {
  getCurrentTheme: () => { pref: string; resolved: string };
  applyTheme: (theme: DayNightThemeId) => void;
  onModeChanged?: (mode: AutoDayNightMode) => void;
  nowFn?: () => Date;
  systemDarkFn?: () => boolean;
}

export interface AutoDayNightController {
  getMode: () => AutoDayNightMode;
  setMode: (mode: AutoDayNightMode) => DayNightThemeId | null;
  disableIfActive: () => boolean;
  syncNow: () => DayNightThemeId | null;
  getStatusText: () => string;
  destroy: () => void;
}

export function createAutoDayNightController(
  opts: AutoDayNightControllerOptions,
): AutoDayNightController {
  let mode: AutoDayNightMode = loadAutoDayNightMode();
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const getNow = () => (opts.nowFn ? opts.nowFn() : new Date());
  const getSystemDark = () => (opts.systemDarkFn ? opts.systemDarkFn() : detectSystemPrefersDark());

  const clearMinuteTimer = () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  };

  const scheduleNextMinuteTick = () => {
    clearMinuteTimer();
    if (disposed || mode !== 'schedule') return;
    timerId = setTimeout(() => {
      timerId = null;
      if (disposed) return;
      syncNow();
      scheduleNextMinuteTick();
    }, msUntilNextMinuteBoundary(getNow()));
  };

  const syncNow = (): DayNightThemeId | null => {
    if (disposed || mode === 'off') return null;
    const target = resolveAutoDayNightTheme(mode, {
      now: getNow(),
      systemDark: getSystemDark(),
    });
    if (!target) return null;
    const cur = opts.getCurrentTheme();
    if (cur.pref !== target || cur.resolved !== target) {
      opts.applyTheme(target);
    }
    return target;
  };

  const setMode = (nextRaw: AutoDayNightMode): DayNightThemeId | null => {
    const next = saveAutoDayNightMode(nextRaw, true);
    const changed = next !== mode;
    mode = next;
    if (mode === 'schedule') {
      scheduleNextMinuteTick();
    } else {
      clearMinuteTimer();
    }
    const applied = mode !== 'off' ? syncNow() : null;
    if (changed) {
      opts.onModeChanged?.(mode);
    }
    return applied;
  };

  const disableIfActive = (): boolean => {
    if (mode === 'off') return false;
    mode = saveAutoDayNightMode('off', true);
    clearMinuteTimer();
    opts.onModeChanged?.('off');
    return true;
  };

  const onVisibilityChange = () => {
    if (disposed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      syncNow();
      if (mode === 'schedule') scheduleNextMinuteTick();
    }
  };

  const onMediaChange = () => {
    if (disposed) return;
    if (mode === 'system') syncNow();
  };

  const onStorage = (ev: StorageEvent) => {
    if (disposed || ev.key !== AUTO_DAYNIGHT_STORAGE_KEY) return;
    const next = normalizeAutoDayNightMode(ev.newValue);
    if (next === mode) return;
    mode = next;
    if (mode === 'schedule') scheduleNextMinuteTick();
    else clearMinuteTimer();
    syncNow();
    opts.onModeChanged?.(mode);
  };

  let mq: MediaQueryList | null = null;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMediaChange);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(onMediaChange);
      }
    }
  } catch {
    mq = null;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  let unlistenTauri: (() => void) | null = null;
  void listen<{ mode?: AutoDayNightMode }>(AUTO_DAYNIGHT_EVENT_NAME, (ev) => {
    if (disposed) return;
    const next = normalizeAutoDayNightMode(ev.payload?.mode);
    if (next === mode) return;
    mode = saveAutoDayNightMode(next, false);
    if (mode === 'schedule') scheduleNextMinuteTick();
    else clearMinuteTimer();
    syncNow();
    opts.onModeChanged?.(mode);
  })
    .then((fn) => {
      if (disposed) fn();
      else unlistenTauri = fn;
    })
    .catch(() => {});

  // Startup evaluation
  if (mode !== 'off') {
    syncNow();
    if (mode === 'schedule') scheduleNextMinuteTick();
  }

  return {
    getMode: () => mode,
    setMode,
    disableIfActive,
    syncNow,
    getStatusText: () =>
      formatAutoDayNightStatus(mode, {
        now: getNow(),
        systemDark: getSystemDark(),
      }),
    destroy: () => {
      disposed = true;
      clearMinuteTimer();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onMediaChange);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(onMediaChange);
        }
      }
      if (unlistenTauri) {
        unlistenTauri();
        unlistenTauri = null;
      }
    },
  };
}
