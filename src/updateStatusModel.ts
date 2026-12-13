import type { HotContentPack, HotUpdateStatus } from './hotUpdateClient';

export const FALLBACK_APP_VERSION = '0.6.1';

export interface RawUpdateInfo {
  currentVersion?: string;
  latestVersion?: string;
  hasUpdate?: boolean;
  releaseUrl?: string;
  changelogUrl?: string;
  installKind?: string;
  notesSummary?: string;
  // Backward compatibility if a caller provides snake_case fields
  current_version?: string;
  latest_version?: string;
  has_update?: boolean;
  release_url?: string;
  changelog_url?: string;
  install_kind?: string;
  notes_summary?: string;
}

export interface NormalizedUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  changelogUrl: string;
  installKind: string;
  notesSummary: string;
}

export type UpdateFeedbackKind =
  | 'idle'
  | 'checking'
  | 'applying'
  | 'up-to-date'
  | 'native-update'
  | 'staged-update'
  | 'store-managed'
  | 'error';

export type UpdateTone = 'muted' | 'green' | 'accent' | 'error';

export interface UpdateCheckFeedback {
  kind: UpdateFeedbackKind;
  message: string;
  tone: UpdateTone;
  checkedAt?: number;
}

export interface VersionOverview {
  rawVersion: string;
  versionTag: string;
  brandVersionLabel: string;
  statusBadge: string;
  statusTone: UpdateTone;
  channelLabel: string;
  contentVersionLabel: string | null;
  experiencePatchLabel: string | null;
}

export interface UpdateControlState {
  action: 'none' | 'apply-staged' | 'open-release' | 'check';
  disabled: boolean;
  highlight: boolean;
  settingsButtonLabel: string;
  footerButtonLabel: string;
  feedbackText: string;
  feedbackTone: UpdateTone;
}

export function cleanVersionString(raw: string | null | undefined, fallback = FALLBACK_APP_VERSION): string {
  const trimmed = (raw || '').trim().replace(/^v/i, '');
  return trimmed || fallback;
}

export function normalizeUpdateInfo(raw: RawUpdateInfo | null | undefined): NormalizedUpdateInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const currentVersion = cleanVersionString(raw.currentVersion ?? raw.current_version, '');
  const latestVersion = cleanVersionString(raw.latestVersion ?? raw.latest_version, '');
  const hasUpdate = Boolean(raw.hasUpdate ?? raw.has_update);
  const releaseUrl = String(raw.releaseUrl ?? raw.release_url ?? '').trim();
  const changelogUrl = String(raw.changelogUrl ?? raw.changelog_url ?? '').trim();
  const installKind = String(raw.installKind ?? raw.install_kind ?? '').trim();
  const notesSummary = String(raw.notesSummary ?? raw.notes_summary ?? '').trim();

  if (!currentVersion && !latestVersion && !hasUpdate && !releaseUrl && !installKind) {
    return null;
  }

  return {
    currentVersion: currentVersion || FALLBACK_APP_VERSION,
    latestVersion: latestVersion || currentVersion || FALLBACK_APP_VERSION,
    hasUpdate,
    releaseUrl,
    changelogUrl,
    installKind,
    notesSummary,
  };
}

export function isStoreManagedApp(
  hotStatus: HotUpdateStatus | null | undefined,
  updateInfo: NormalizedUpdateInfo | null | undefined,
): boolean {
  return Boolean(hotStatus?.isStorePackaged || updateInfo?.installKind === 'windows-msix-store');
}

export function buildVersionOverview(
  nativeVersion: string | null | undefined,
  hotStatus: HotUpdateStatus | null | undefined,
  contentPack: HotContentPack | null | undefined,
  updateInfo?: NormalizedUpdateInfo | null,
): VersionOverview {
  const rawVersion = cleanVersionString(
    nativeVersion || hotStatus?.nativeVersion || updateInfo?.currentVersion,
    FALLBACK_APP_VERSION,
  );
  const versionTag = `v${rawVersion}`;
  const brandVersionLabel = `摸摸鱼 ${versionTag}`;
  const storeManaged = isStoreManagedApp(hotStatus, updateInfo);
  const contentPackVer = (contentPack?.packVersion || hotStatus?.contentPackVersion || '').trim() || null;
  const activePatch = (hotStatus?.activeWebVersion || '').trim() || null;

  let statusBadge = '官方正式版';
  let statusTone: UpdateTone = 'muted';

  if (hotStatus?.stagedWebVersion) {
    statusBadge = '小更新待生效';
    statusTone = 'accent';
  } else if (!storeManaged && updateInfo?.hasUpdate && updateInfo.latestVersion) {
    statusBadge = `有新版 v${cleanVersionString(updateInfo.latestVersion)}`;
    statusTone = 'accent';
  } else if (storeManaged) {
    statusBadge = contentPackVer ? '已同步最新内容' : '商店版自动更新';
    statusTone = contentPackVer ? 'green' : 'muted';
  } else if (activePatch || contentPackVer) {
    statusBadge = '已同步最新内容';
    statusTone = 'green';
  }

  return {
    rawVersion,
    versionTag,
    brandVersionLabel,
    statusBadge,
    statusTone,
    channelLabel: storeManaged ? '微软商店版（自动更新）' : '官网直装版（已开启安全签名校验）',
    contentVersionLabel: contentPackVer,
    experiencePatchLabel: activePatch,
  };
}

export interface ManualUpdateCheckInput {
  hotStatus: HotUpdateStatus | null;
  hotError?: string | null;
  nativeInfo: NormalizedUpdateInfo | null;
  nativeError?: string | null;
  contentPack: HotContentPack | null;
  nowMs?: number;
}

export function evaluateManualUpdateCheck(input: ManualUpdateCheckInput): UpdateCheckFeedback {
  const { hotStatus, hotError, nativeInfo, nativeError, contentPack } = input;
  const checkedAt = input.nowMs ?? Date.now();
  const storeManaged = isStoreManagedApp(hotStatus, nativeInfo);
  const hasContentSync = Boolean(
    hotStatus?.activeWebVersion || contentPack?.packVersion || hotStatus?.contentPackVersion,
  );

  if (hotStatus?.stagedWebVersion) {
    return {
      kind: 'staged-update',
      message: '已同步最新小更新，点击「刷新生效」或重启后生效',
      tone: 'accent',
      checkedAt,
    };
  }

  if (storeManaged) {
    const hotFailed = Boolean(hotError) || Boolean(hotStatus?.lastError);
    if (hotFailed && !hasContentSync) {
      return {
        kind: 'error',
        message: '网络不太顺畅，暂时连不上更新服务，请稍后再试',
        tone: 'error',
        checkedAt,
      };
    }
    return {
      kind: 'store-managed',
      message: hasContentSync
        ? '已是最新版本，已同步最新内容'
        : '当前为微软商店版，主程序由商店自动更新',
      tone: 'green',
      checkedAt,
    };
  }

  if (nativeInfo?.hasUpdate && nativeInfo.latestVersion) {
    const targetVer = cleanVersionString(nativeInfo.latestVersion);
    return {
      kind: 'native-update',
      message: `发现新版本 v${targetVer}，前往更新`,
      tone: 'accent',
      checkedAt,
    };
  }

  const nativeFailed = Boolean(nativeError) || !nativeInfo;
  const hotFailed = Boolean(hotError) || !hotStatus || Boolean(hotStatus.lastError);

  if (nativeFailed && hotFailed) {
    return {
      kind: 'error',
      message: '网络不太顺畅，暂时无法检查更新，请稍后再试',
      tone: 'error',
      checkedAt,
    };
  }

  if (nativeFailed) {
    return {
      kind: 'error',
      message: hasContentSync
        ? '最新内容已同步，但暂未查到主程序版本，请稍后再试'
        : '暂时连不上版本服务，请检查网络后重试',
      tone: 'error',
      checkedAt,
    };
  }

  return {
    kind: 'up-to-date',
    message: hasContentSync ? '已是最新版本，已同步最新内容' : '已是最新版本',
    tone: 'green',
    checkedAt,
  };
}

export interface DeriveControlInput {
  busy: 'none' | 'checking' | 'applying';
  hotStatus: HotUpdateStatus | null;
  pendingUpdate: NormalizedUpdateInfo | null;
  contentPack: HotContentPack | null;
  feedback: UpdateCheckFeedback | null;
  enabledPluginCount?: number;
}

export function deriveUpdateControlState(input: DeriveControlInput): UpdateControlState {
  const { busy, hotStatus, pendingUpdate, contentPack, feedback } = input;
  const storeManaged = isStoreManagedApp(hotStatus, pendingUpdate);
  const pluginCount = Math.max(0, input.enabledPluginCount ?? 0);

  if (busy === 'applying') {
    return {
      action: 'none',
      disabled: true,
      highlight: true,
      settingsButtonLabel: '刷新生效中…',
      footerButtonLabel: '刷新生效中…',
      feedbackText: '正在刷新应用最新小更新…',
      feedbackTone: 'accent',
    };
  }

  if (busy === 'checking') {
    return {
      action: 'none',
      disabled: true,
      highlight: false,
      settingsButtonLabel: '检查中…',
      footerButtonLabel: '检查中…',
      feedbackText: '正在检查最新主程序与小更新…',
      feedbackTone: 'muted',
    };
  }

  if (hotStatus?.stagedWebVersion) {
    return {
      action: 'apply-staged',
      disabled: false,
      highlight: true,
      settingsButtonLabel: '刷新生效',
      footerButtonLabel: '小更新 · 刷新生效',
      feedbackText:
        feedback?.kind === 'staged-update'
          ? feedback.message
          : '已同步最新小更新，点击「刷新生效」或重启后生效',
      feedbackTone: 'accent',
    };
  }

  if (!storeManaged && pendingUpdate?.hasUpdate && pendingUpdate.latestVersion) {
    const ver = cleanVersionString(pendingUpdate.latestVersion);
    return {
      action: 'open-release',
      disabled: false,
      highlight: true,
      settingsButtonLabel: '前往更新',
      footerButtonLabel: `新版 v${ver} →`,
      feedbackText:
        feedback?.kind === 'native-update' ? feedback.message : `发现新版本 v${ver}，前往更新`,
      feedbackTone: 'accent',
    };
  }

  if (feedback && feedback.kind !== 'idle') {
    return {
      action: 'check',
      disabled: false,
      highlight: false,
      settingsButtonLabel: feedback.kind === 'error' ? '重试检查' : '检查更新',
      footerButtonLabel: storeManaged ? '商店自动更新 ✓' : '检查更新',
      feedbackText: feedback.message,
      feedbackTone: feedback.tone,
    };
  }

  const hasContentSync = Boolean(
    hotStatus?.activeWebVersion || contentPack?.packVersion || hotStatus?.contentPackVersion,
  );
  return {
    action: 'check',
    disabled: false,
    highlight: false,
    settingsButtonLabel: '检查更新',
    footerButtonLabel: storeManaged ? '商店自动更新 ✓' : '检查更新',
    feedbackText: hasContentSync
      ? `已领用 ${pluginCount} 件小道具 · 已同步最新体验`
      : `已领用 ${pluginCount} 件小道具`,
    feedbackTone: 'muted',
  };
}
