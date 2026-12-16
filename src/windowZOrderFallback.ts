import { getCurrentWindow } from '@tauri-apps/api/window';

export const SUBWINDOW_ZORDER_RETRY_DELAYS_MS = [80, 280] as const;

type TimerHandle = ReturnType<typeof setTimeout>;

export interface SubwindowZOrderDeps {
  isTauri?: () => boolean;
  setAlwaysOnTop?: (pinned: boolean) => Promise<unknown> | void;
  setTimer?: (fn: () => void, ms: number) => TimerHandle;
  clearTimer?: (handle: TimerHandle) => void;
  retryDelaysMs?: readonly number[];
}

export interface SubwindowZOrderFallbackController {
  applySubwindowAlwaysOnTop: (pinned: boolean) => void;
  scheduleSubwindowAlwaysOnTop: (getPinned: () => boolean) => void;
  clearScheduled: () => void;
}

export function isTauriWindowRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

function defaultSetAlwaysOnTop(pinned: boolean): Promise<void> {
  return getCurrentWindow().setAlwaysOnTop(pinned);
}

export function createSubwindowZOrderFallback(
  deps: SubwindowZOrderDeps = {},
): SubwindowZOrderFallbackController {
  const isTauri = deps.isTauri ?? isTauriWindowRuntime;
  const setAlwaysOnTop = deps.setAlwaysOnTop ?? defaultSetAlwaysOnTop;
  const setTimer =
    deps.setTimer ??
    ((fn: () => void, ms: number) => globalThis.setTimeout(fn, ms));
  const clearTimer =
    deps.clearTimer ??
    ((handle: TimerHandle) => globalThis.clearTimeout(handle));
  const retryDelaysMs = deps.retryDelaysMs ?? SUBWINDOW_ZORDER_RETRY_DELAYS_MS;

  let pendingTimers: TimerHandle[] = [];

  const clearScheduled = (): void => {
    if (pendingTimers.length === 0) return;
    const timers = pendingTimers;
    pendingTimers = [];
    for (const handle of timers) {
      try {
        clearTimer(handle);
      } catch {
        // ignore timer cleanup failure
      }
    }
  };

  const applySubwindowAlwaysOnTop = (pinned: boolean): void => {
    try {
      if (!isTauri()) return;
      const result = setAlwaysOnTop(Boolean(pinned));
      if (result && typeof (result as PromiseLike<unknown>).then === 'function') {
        void Promise.resolve(result).catch(() => {});
      }
    } catch {
      // safe no-op in preview or unsupported shells
    }
  };

  const scheduleSubwindowAlwaysOnTop = (getPinned: () => boolean): void => {
    clearScheduled();
    const run = (): void => {
      try {
        applySubwindowAlwaysOnTop(Boolean(getPinned()));
      } catch {
        // safe no-op
      }
    };
    run();
    if (!isTauri()) return;
    for (const delayMs of retryDelaysMs) {
      try {
        const handle = setTimer(run, delayMs);
        pendingTimers.push(handle);
      } catch {
        // ignore timer scheduling failure
      }
    }
  };

  return {
    applySubwindowAlwaysOnTop,
    scheduleSubwindowAlwaysOnTop,
    clearScheduled,
  };
}

const defaultController = createSubwindowZOrderFallback();

/**
 * Pure-frontend z-order fallback for legacy v0.6.4/v0.6.5 shells that hardcode
 * set_always_on_top(true) on subwindows (menu / cat-studio / wardrobe).
 */
export function applySubwindowAlwaysOnTop(pinned: boolean): void {
  defaultController.applySubwindowAlwaysOnTop(pinned);
}

/**
 * Immediately applies always-on-top state and retries at 80ms & 280ms to beat
 * legacy Windows run_on_main_thread(win_activate_menu_window) races.
 */
export function scheduleSubwindowAlwaysOnTop(getPinned: () => boolean): void {
  defaultController.scheduleSubwindowAlwaysOnTop(getPinned);
}

export function clearScheduledSubwindowAlwaysOnTop(): void {
  defaultController.clearScheduled();
}
