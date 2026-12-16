export interface MacInputStatusPayload {
  supported?: boolean;
  accessibility?: boolean;
  inputMonitoring?: boolean;
  isAppBundle?: boolean;
  signingMode?: string;
}

export type MacPermActionMode = 'open' | 'reset';
export type MacPermSurface = 'onboard' | 'toast';
export type MacPermResetOutcome = 'none' | 'done' | 'legacy_fallback';

export const MAC_PERM_RESCUE_DELAY_MS = 8000;

export const MAC_PERM_TEXT = {
  onboardInitial: '需要开启 macOS「输入监控」，小猫才能跟着你实时拍键盘',
  onboardAfterOpen: '请在系统设置中勾选「摸摸鱼」，开启后立刻自动感应敲键',
  toastInitial: '⌨️ 需开启「输入监控」打字才会动',
  devBinaryHint: '源码开发态请在系统「输入监控」中授权运行它的终端/IDE 并重启',
  btnOpenOnboard: '开启输入监控',
  btnOpenToast: '去开启',
  btnResetRescue: '已开启仍提示？重置权限',
  resetDoneHint: '已清除旧签名记录，请重新勾选 Momoyu 后完全退出并重开以刷新系统权限缓存',
  resetLegacyFallbackHint:
    '请点顶部托盘：偏好与系统 → 键盘监听与权限 → 重置旧权限并重新授权',
} as const;

export interface MacPermPresentation {
  text: string;
  buttonLabel: string;
  actionMode: MacPermActionMode;
}

export interface MacPermResetResult {
  ok: boolean;
  outcome: Exclude<MacPermResetOutcome, 'none'>;
  message: string;
}

export function isMacDevBinary(status?: MacInputStatusPayload | null): boolean {
  if (!status) return false;
  return status.isAppBundle === false || status.signingMode === 'dev_binary';
}

export class MacPermissionGuideState {
  isAppBundle = true;
  signingMode = 'unknown';
  openClickedAtMs: number | null = null;
  rescueReady = false;
  resetOutcome: MacPermResetOutcome = 'none';

  updateStatus(status?: MacInputStatusPayload | null, nowMs: number = Date.now()): void {
    if (!status) return;
    if (typeof status.isAppBundle === 'boolean') {
      this.isAppBundle = status.isAppBundle;
    }
    if (typeof status.signingMode === 'string' && status.signingMode.trim()) {
      this.signingMode = status.signingMode.trim();
    }
    if (this.isDevBinary()) {
      this.rescueReady = false;
      return;
    }
    if (
      this.openClickedAtMs !== null &&
      nowMs - this.openClickedAtMs >= MAC_PERM_RESCUE_DELAY_MS
    ) {
      this.rescueReady = true;
    }
  }

  isDevBinary(): boolean {
    return this.isAppBundle === false || this.signingMode === 'dev_binary';
  }

  markOpenClicked(nowMs: number = Date.now()): void {
    this.resetOutcome = 'none';
    if (this.openClickedAtMs === null) {
      this.openClickedAtMs = nowMs;
    } else if (!this.isDevBinary()) {
      this.rescueReady = true;
    }
  }

  markRepromptedAfterOpen(): void {
    if (this.openClickedAtMs !== null && !this.isDevBinary()) {
      this.rescueReady = true;
    }
  }

  markRescueDue(nowMs: number = Date.now()): boolean {
    if (this.isDevBinary() || this.openClickedAtMs === null) {
      return false;
    }
    if (nowMs - this.openClickedAtMs >= MAC_PERM_RESCUE_DELAY_MS) {
      this.rescueReady = true;
      return true;
    }
    return false;
  }

  applyResetResult(result: MacPermResetResult): void {
    this.resetOutcome = result.outcome;
    if (result.ok) {
      this.rescueReady = true;
    }
  }

  clear(): void {
    this.openClickedAtMs = null;
    this.rescueReady = false;
    this.resetOutcome = 'none';
  }

  getPresentation(surface: MacPermSurface): MacPermPresentation {
    const openLabel =
      surface === 'onboard' ? MAC_PERM_TEXT.btnOpenOnboard : MAC_PERM_TEXT.btnOpenToast;
    const baseText =
      surface === 'onboard'
        ? this.openClickedAtMs !== null
          ? MAC_PERM_TEXT.onboardAfterOpen
          : MAC_PERM_TEXT.onboardInitial
        : MAC_PERM_TEXT.toastInitial;

    if (this.isDevBinary()) {
      return {
        text: MAC_PERM_TEXT.devBinaryHint,
        buttonLabel: openLabel,
        actionMode: 'open',
      };
    }

    if (this.resetOutcome === 'done') {
      return {
        text: MAC_PERM_TEXT.resetDoneHint,
        buttonLabel: MAC_PERM_TEXT.btnResetRescue,
        actionMode: 'reset',
      };
    }

    if (this.resetOutcome === 'legacy_fallback') {
      return {
        text: MAC_PERM_TEXT.resetLegacyFallbackHint,
        buttonLabel: openLabel,
        actionMode: 'open',
      };
    }

    if (this.rescueReady) {
      return {
        text: baseText,
        buttonLabel: MAC_PERM_TEXT.btnResetRescue,
        actionMode: 'reset',
      };
    }

    return {
      text: baseText,
      buttonLabel: openLabel,
      actionMode: 'open',
    };
  }
}

export async function executeMacPermissionReset(
  invokeFn: (cmd: string) => Promise<unknown>
): Promise<MacPermResetResult> {
  try {
    await invokeFn('reset_macos_input_permissions');
    return {
      ok: true,
      outcome: 'done',
      message: MAC_PERM_TEXT.resetDoneHint,
    };
  } catch {
    return {
      ok: false,
      outcome: 'legacy_fallback',
      message: MAC_PERM_TEXT.resetLegacyFallbackHint,
    };
  }
}
