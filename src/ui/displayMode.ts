import { emit } from '@tauri-apps/api/event';

export type DesktopDisplayMode = 'pet' | 'cursor_only';

export const DISPLAY_MODE_STORAGE_KEY = 'momoyu_display_mode_v1';
export const DISPLAY_MODE_EVENT_NAME = 'momoyu-display-mode-updated';

export function normalizeDesktopDisplayMode(raw: unknown): DesktopDisplayMode {
  return raw === 'cursor_only' ? 'cursor_only' : 'pet';
}

export function loadDesktopDisplayMode(): DesktopDisplayMode {
  try {
    return normalizeDesktopDisplayMode(window.localStorage.getItem(DISPLAY_MODE_STORAGE_KEY));
  } catch {
    return 'pet';
  }
}

export function saveAndBroadcastDesktopDisplayMode(mode: DesktopDisplayMode): DesktopDisplayMode {
  const normalized = normalizeDesktopDisplayMode(mode);
  try {
    window.localStorage.setItem(DISPLAY_MODE_STORAGE_KEY, normalized);
  } catch {
    // ignore storage failures
  }
  void emit(DISPLAY_MODE_EVENT_NAME, { mode: normalized }).catch(() => {});
  return normalized;
}

export interface DisplayModeTransitionInput {
  targetMode: DesktopDisplayMode;
  cursorSupported: boolean;
  cursorEnabled: boolean;
  cursorFaulted: boolean;
}

export interface DisplayModeTransitionPlan {
  accepted: boolean;
  nextMode: DesktopDisplayMode;
  petVisible: boolean;
  shouldEnableCursor: boolean;
  reason?: 'cursor_unsupported';
}

/**
 * Pure transition planner for switching between "桌宠陪伴" (`pet`) and "仅用猫咪光标" (`cursor_only`):
 * - Switching to `cursor_only` requires a cursor-capable platform and auto-enables `cat-cursor`
 *   whenever it is off or faulted so the desktop never goes completely invisible.
 * - Switching to `pet` restores desktop pet visibility while keeping the user's current cursor state intact.
 */
export function planDisplayModeTransition(input: DisplayModeTransitionInput): DisplayModeTransitionPlan {
  if (input.targetMode === 'cursor_only') {
    if (!input.cursorSupported) {
      return {
        accepted: false,
        nextMode: 'pet',
        petVisible: true,
        shouldEnableCursor: false,
        reason: 'cursor_unsupported',
      };
    }
    return {
      accepted: true,
      nextMode: 'cursor_only',
      petVisible: false,
      shouldEnableCursor: !input.cursorEnabled || input.cursorFaulted,
    };
  }
  return {
    accepted: true,
    nextMode: 'pet',
    petVisible: true,
    shouldEnableCursor: false,
  };
}

export function formatDisplayModeFooterStatus(opts: {
  mode: DesktopDisplayMode;
  cursorActive: boolean;
  catName: string;
  moodText: string;
  scalePct: number;
}): string {
  if (opts.mode === 'cursor_only') {
    return opts.cursorActive
      ? '仅猫咪光标运行中 · 桌宠已隐藏'
      : '桌宠已隐藏 · 可随时恢复桌宠';
  }
  return `${opts.catName}${opts.moodText} · 桌面缩放 ${opts.scalePct}%`;
}
