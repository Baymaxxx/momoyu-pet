export type HydrateReminderIntervalMinutes = 0 | 45 | 60;

export const HYDRATE_ACTIVE_DURATION_MS = 30_000;
export const HYDRATE_QUIET_NIGHT_START_HOUR = 23;
export const HYDRATE_QUIET_NIGHT_END_HOUR = 7;

export const HYDRATE_REMINDER_MESSAGES: readonly string[] = Object.freeze([
  '拍拍玻璃～喝口温水，顺便伸个懒腰吧',
  '工作辛苦啦，端起水杯润润喉，肩膀放轻松',
  '敲了这么久键盘，小猫提醒你喝半杯温水歇歇眼',
  '轻轻敲敲桌面～喝口水，把后背和手腕一起舒展开吧',
  '水杯在等你呢，喝一口再回来陪小猫继续忙',
  '小猫踮起爪子递水杯：润润嗓子，抬抬头看看远处',
]);

export interface HydrateGateContext {
  intervalMinutes: HydrateReminderIntervalMinutes;
  nowMs?: number;
  now?: Date;
  quietMode?: boolean;
  dnd?: boolean;
  privacyActive?: boolean;
  fullscreenYielded?: boolean;
  displaySleeping?: boolean;
  draggingOrSulking?: boolean;
}

export interface HydrateReminderState {
  active: boolean;
  message: string;
  messageIndex: number;
  shownAtMs: number;
  expiresAtMs: number;
  lastCycleResetMs: number;
  lastTriggeredMs: number;
  acknowledgedCount: number;
}

export interface HydrateReminderTickResult {
  fired: boolean;
  expired: boolean;
  deferred: boolean;
  active: boolean;
  message: string | null;
  remainingMs: number;
  state: HydrateReminderState;
}

export type HydrateHideReason = 'acknowledged' | 'timeout' | 'disabled' | 'interrupted';

export interface HydrateReminderControllerOptions {
  nowMs?: number;
  activeDurationMs?: number;
  messages?: readonly string[];
  onShow?: (message: string, state: HydrateReminderState) => void;
  onHide?: (reason: HydrateHideReason, state: HydrateReminderState) => void;
}

export interface HydrateReminderController {
  tick: (ctx: HydrateGateContext) => HydrateReminderTickResult;
  acknowledge: (nowMs?: number) => boolean;
  dismiss: (nowMs?: number) => boolean;
  resetCycle: (nowMs?: number) => void;
  getState: () => HydrateReminderState;
  isActive: (nowMs?: number) => boolean;
}

function resolveNowDate(ctx: Pick<HydrateGateContext, 'now' | 'nowMs'>): Date {
  if (ctx.now instanceof Date && Number.isFinite(ctx.now.getTime())) {
    return ctx.now;
  }
  if (typeof ctx.nowMs === 'number' && Number.isFinite(ctx.nowMs)) {
    return new Date(ctx.nowMs);
  }
  return new Date();
}

function resolveNowMs(ctx: Pick<HydrateGateContext, 'now' | 'nowMs'>): number {
  if (typeof ctx.nowMs === 'number' && Number.isFinite(ctx.nowMs)) {
    return ctx.nowMs;
  }
  if (ctx.now instanceof Date && Number.isFinite(ctx.now.getTime())) {
    return ctx.now.getTime();
  }
  return Date.now();
}

export function isInQuietNightWindow(date: Date): boolean {
  const hour = date.getHours();
  return hour >= HYDRATE_QUIET_NIGHT_START_HOUR || hour < HYDRATE_QUIET_NIGHT_END_HOUR;
}

export function isHydrateGateBlocked(ctx: HydrateGateContext): boolean {
  if (ctx.intervalMinutes !== 45 && ctx.intervalMinutes !== 60) {
    return true;
  }
  if (
    ctx.quietMode ||
    ctx.dnd ||
    ctx.privacyActive ||
    ctx.fullscreenYielded ||
    ctx.displaySleeping ||
    ctx.draggingOrSulking
  ) {
    return true;
  }
  return isInQuietNightWindow(resolveNowDate(ctx));
}

export function shouldFireHydrateReminder(
  state: Pick<HydrateReminderState, 'active' | 'lastCycleResetMs'>,
  ctx: HydrateGateContext,
): boolean {
  if (state.active) return false;
  if (isHydrateGateBlocked(ctx)) return false;
  if (!Number.isFinite(state.lastCycleResetMs) || state.lastCycleResetMs <= 0) {
    return false;
  }
  const nowMs = resolveNowMs(ctx);
  const intervalMs = ctx.intervalMinutes * 60 * 1000;
  return nowMs - state.lastCycleResetMs >= intervalMs;
}

export function createHydrateReminderController(
  opts: HydrateReminderControllerOptions = {},
): HydrateReminderController {
  const activeDurationMs =
    typeof opts.activeDurationMs === 'number' && opts.activeDurationMs > 0
      ? opts.activeDurationMs
      : HYDRATE_ACTIVE_DURATION_MS;
  const messages =
    opts.messages && opts.messages.length > 0
      ? opts.messages
      : HYDRATE_REMINDER_MESSAGES;

  const state: HydrateReminderState = {
    active: false,
    message: '',
    messageIndex: 0,
    shownAtMs: 0,
    expiresAtMs: 0,
    lastCycleResetMs:
      typeof opts.nowMs === 'number' && Number.isFinite(opts.nowMs) && opts.nowMs > 0
        ? opts.nowMs
        : 0,
    lastTriggeredMs: 0,
    acknowledgedCount: 0,
  };

  const snapshot = (): HydrateReminderState => ({
    active: state.active,
    message: state.message,
    messageIndex: state.messageIndex,
    shownAtMs: state.shownAtMs,
    expiresAtMs: state.expiresAtMs,
    lastCycleResetMs: state.lastCycleResetMs,
    lastTriggeredMs: state.lastTriggeredMs,
    acknowledgedCount: state.acknowledgedCount,
  });

  const hideNow = (reason: HydrateHideReason, nowMs: number): boolean => {
    const wasActive = state.active;
    state.active = false;
    state.message = '';
    state.shownAtMs = 0;
    state.expiresAtMs = 0;
    if (reason === 'disabled') {
      state.lastCycleResetMs = 0;
    } else if (Number.isFinite(nowMs) && nowMs > 0) {
      state.lastCycleResetMs = nowMs;
    }
    if (wasActive && opts.onHide) {
      opts.onHide(reason, snapshot());
    }
    return wasActive;
  };

  const acknowledge = (nowMs = Date.now()): boolean => {
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    const wasActive = state.active;
    if (wasActive) {
      state.acknowledgedCount += 1;
    }
    hideNow('acknowledged', t);
    return wasActive;
  };

  const dismiss = (nowMs = Date.now()): boolean => {
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    return hideNow('acknowledged', t);
  };

  const resetCycle = (nowMs = Date.now()): void => {
    const t = Number.isFinite(nowMs) ? nowMs : Date.now();
    state.lastCycleResetMs = t;
  };

  const tick = (ctx: HydrateGateContext): HydrateReminderTickResult => {
    const nowMs = resolveNowMs(ctx);

    if (ctx.intervalMinutes !== 45 && ctx.intervalMinutes !== 60) {
      const wasActive = hideNow('disabled', nowMs);
      return {
        fired: false,
        expired: wasActive,
        deferred: false,
        active: false,
        message: null,
        remainingMs: 0,
        state: snapshot(),
      };
    }

    if (state.active) {
      if (isHydrateGateBlocked(ctx)) {
        hideNow('interrupted', nowMs);
        return {
          fired: false,
          expired: true,
          deferred: true,
          active: false,
          message: null,
          remainingMs: 0,
          state: snapshot(),
        };
      }
      if (nowMs >= state.expiresAtMs) {
        hideNow('timeout', nowMs);
        return {
          fired: false,
          expired: true,
          deferred: false,
          active: false,
          message: null,
          remainingMs: 0,
          state: snapshot(),
        };
      }
      return {
        fired: false,
        expired: false,
        deferred: false,
        active: true,
        message: state.message,
        remainingMs: Math.max(0, state.expiresAtMs - nowMs),
        state: snapshot(),
      };
    }

    if (state.lastCycleResetMs <= 0) {
      state.lastCycleResetMs = nowMs;
      return {
        fired: false,
        expired: false,
        deferred: false,
        active: false,
        message: null,
        remainingMs: 0,
        state: snapshot(),
      };
    }

    const intervalMs = ctx.intervalMinutes * 60 * 1000;
    const due = nowMs - state.lastCycleResetMs >= intervalMs;
    if (!due) {
      return {
        fired: false,
        expired: false,
        deferred: false,
        active: false,
        message: null,
        remainingMs: 0,
        state: snapshot(),
      };
    }

    if (!shouldFireHydrateReminder(state, ctx)) {
      return {
        fired: false,
        expired: false,
        deferred: true,
        active: false,
        message: null,
        remainingMs: 0,
        state: snapshot(),
      };
    }

    const msg = messages[state.messageIndex % messages.length];
    state.messageIndex += 1;
    state.active = true;
    state.message = msg;
    state.shownAtMs = nowMs;
    state.expiresAtMs = nowMs + activeDurationMs;
    state.lastTriggeredMs = nowMs;
    state.lastCycleResetMs = nowMs;

    if (opts.onShow) {
      opts.onShow(msg, snapshot());
    }

    return {
      fired: true,
      expired: false,
      deferred: false,
      active: true,
      message: msg,
      remainingMs: activeDurationMs,
      state: snapshot(),
    };
  };

  return {
    tick,
    acknowledge,
    dismiss,
    resetCycle,
    getState: snapshot,
    isActive: (nowMs = Date.now()) => state.active && nowMs < state.expiresAtMs,
  };
}
