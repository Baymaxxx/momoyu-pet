import type { HotContentPack, HotUpdateStatus } from './hotUpdateClient';

export const FALLBACK_APP_VERSION = '0.6.5';
export const DEFAULT_DOMESTIC_RELEASE_URL = 'https://momoyu.dianmm.site/';

export type InstallPathIssue = 'translocated' | 'dmg_volume' | 'read_only';

export interface RawUpdateInfo {
  currentVersion?: string;
  latestVersion?: string;
  hasUpdate?: boolean;
  releaseUrl?: string;
  changelogUrl?: string;
  assetName?: string | null;
  downloadUrl?: string | null;
  downloadUrls?: string[];
  assetSha256?: string | null;
  assetSize?: number | null;
  installKind?: string;
  notesSummary?: string;
  releaseNotes?: string[];
  stagedReady?: boolean;
  stagedFileSize?: number | null;
  installPathIssue?: string | null;
  // Backward compatibility if a caller provides snake_case fields
  current_version?: string;
  latest_version?: string;
  has_update?: boolean;
  release_url?: string;
  changelog_url?: string;
  asset_name?: string | null;
  download_url?: string | null;
  download_urls?: string[];
  asset_sha256?: string | null;
  asset_size?: number | null;
  install_kind?: string;
  notes_summary?: string;
  release_notes?: string[];
  staged_ready?: boolean;
  staged_file_size?: number | null;
  install_path_issue?: string | null;
}

export interface NormalizedUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  changelogUrl: string;
  assetName: string | null;
  downloadUrl: string | null;
  downloadUrls: string[];
  assetSha256: string | null;
  assetSize: number | null;
  installKind: string;
  notesSummary: string;
  releaseNotes: string[];
  stagedReady: boolean;
  stagedFileSize: number | null;
  installPathIssue: InstallPathIssue | null;
  rawInfo: RawUpdateInfo;
}

export interface RustUpdateInfoPayload {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  changelogUrl: string;
  assetName: string | null;
  downloadUrl: string | null;
  downloadUrls: string[];
  assetSha256: string | null;
  assetSize: number | null;
  installKind: string;
  notesSummary: string;
  releaseNotes: string[];
  stagedReady: boolean;
  stagedFileSize: number | null;
  installPathIssue: InstallPathIssue | null;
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
  action: 'none' | 'apply-staged' | 'install-update' | 'reveal-applications' | 'open-release' | 'check';
  disabled: boolean;
  highlight: boolean;
  settingsButtonLabel: string;
  footerButtonLabel: string;
  cornerVisible: boolean;
  cornerLabel: string;
  cornerTone: UpdateTone;
  cornerTitle: string;
  feedbackText: string;
  feedbackTone: UpdateTone;
}

export function cleanVersionString(raw: string | null | undefined, fallback = FALLBACK_APP_VERSION): string {
  const trimmed = (raw || '').trim().replace(/^v/i, '');
  return trimmed || fallback;
}

export function sanitizeDomesticReleaseUrl(rawUrl: string | null | undefined): string {
  const trimmed = String(rawUrl ?? '').trim();
  return trimmed.startsWith(DEFAULT_DOMESTIC_RELEASE_URL) ? trimmed : DEFAULT_DOMESTIC_RELEASE_URL;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

function normalizeOptionalString(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalSize(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return Math.floor(raw);
  }
  return null;
}

function normalizeInstallPathIssue(raw: unknown): InstallPathIssue | null {
  if (raw === 'translocated' || raw === 'dmg_volume' || raw === 'read_only') {
    return raw;
  }
  return null;
}

export function normalizeUpdateInfo(raw: RawUpdateInfo | null | undefined): NormalizedUpdateInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const currentVersion = cleanVersionString(raw.currentVersion ?? raw.current_version, '');
  const latestVersion = cleanVersionString(raw.latestVersion ?? raw.latest_version, '');
  const hasUpdate = Boolean(raw.hasUpdate ?? raw.has_update);
  const releaseUrl = String(raw.releaseUrl ?? raw.release_url ?? '').trim();
  const changelogUrl = String(raw.changelogUrl ?? raw.changelog_url ?? '').trim();
  const assetName = normalizeOptionalString(raw.assetName ?? raw.asset_name);
  const downloadUrl = normalizeOptionalString(raw.downloadUrl ?? raw.download_url);
  const downloadUrls = normalizeStringArray(raw.downloadUrls ?? raw.download_urls);
  const assetSha256 = normalizeOptionalString(raw.assetSha256 ?? raw.asset_sha256);
  const assetSize = normalizeOptionalSize(raw.assetSize ?? raw.asset_size);
  const installKind = String(raw.installKind ?? raw.install_kind ?? '').trim();
  const notesSummary = String(raw.notesSummary ?? raw.notes_summary ?? '').trim();
  const releaseNotes = normalizeStringArray(raw.releaseNotes ?? raw.release_notes);
  const stagedReady = Boolean(raw.stagedReady ?? raw.staged_ready);
  const stagedFileSize = normalizeOptionalSize(raw.stagedFileSize ?? raw.staged_file_size);
  const installPathIssue = normalizeInstallPathIssue(
    raw.installPathIssue ?? raw.install_path_issue,
  );

  if (
    !currentVersion &&
    !latestVersion &&
    !hasUpdate &&
    !releaseUrl &&
    !installKind &&
    !downloadUrl &&
    downloadUrls.length === 0 &&
    !installPathIssue
  ) {
    return null;
  }

  return {
    currentVersion: currentVersion || FALLBACK_APP_VERSION,
    latestVersion: latestVersion || currentVersion || FALLBACK_APP_VERSION,
    hasUpdate,
    releaseUrl,
    changelogUrl,
    assetName,
    downloadUrl,
    downloadUrls,
    assetSha256,
    assetSize,
    installKind,
    notesSummary,
    releaseNotes,
    stagedReady,
    stagedFileSize,
    installPathIssue,
    rawInfo: { ...raw },
  };
}

export function canDirectInstallUpdate(
  hotStatus: HotUpdateStatus | null | undefined,
  updateInfo: NormalizedUpdateInfo | null | undefined,
): boolean {
  if (!updateInfo || !updateInfo.hasUpdate) return false;
  if (isStoreManagedApp(hotStatus, updateInfo)) return false;
  if (updateInfo.installPathIssue) return false;
  return (
    updateInfo.stagedReady ||
    Boolean(updateInfo.downloadUrl) ||
    updateInfo.downloadUrls.length > 0
  );
}

export function toRustUpdateInfoPayload(info: NormalizedUpdateInfo): RustUpdateInfoPayload {
  const safeReleaseUrl = sanitizeDomesticReleaseUrl(info.releaseUrl);
  const primaryDownloadUrl = info.downloadUrl || info.downloadUrls[0] || null;
  const downloadUrls =
    info.downloadUrls.length > 0
      ? [...info.downloadUrls]
      : primaryDownloadUrl
        ? [primaryDownloadUrl]
        : [];
  return {
    currentVersion: info.currentVersion,
    latestVersion: info.latestVersion,
    hasUpdate: info.hasUpdate,
    releaseUrl: safeReleaseUrl,
    changelogUrl: info.changelogUrl ? sanitizeDomesticReleaseUrl(info.changelogUrl) : safeReleaseUrl,
    assetName: info.assetName,
    downloadUrl: primaryDownloadUrl,
    downloadUrls,
    assetSha256: info.assetSha256,
    assetSize: info.assetSize,
    installKind: info.installKind,
    notesSummary: info.notesSummary,
    releaseNotes: [...info.releaseNotes],
    stagedReady: info.stagedReady,
    stagedFileSize: info.stagedFileSize,
    installPathIssue: info.installPathIssue,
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

  if (!storeManaged && updateInfo?.installPathIssue) {
    statusBadge = '应用位置受限';
    statusTone = 'accent';
  } else if (!storeManaged && updateInfo?.hasUpdate && updateInfo.stagedReady && updateInfo.latestVersion) {
    statusBadge = `v${cleanVersionString(updateInfo.latestVersion)} 已就绪`;
    statusTone = 'accent';
  } else if (hotStatus?.stagedWebVersion) {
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
    if (nativeInfo.installPathIssue === 'translocated' || nativeInfo.installPathIssue === 'dmg_volume') {
      return {
        kind: 'native-update',
        message: `发现新版本 v${targetVer}，请先将应用移入「应用程序」文件夹以开启自动更新`,
        tone: 'accent',
        checkedAt,
      };
    }
    if (nativeInfo.stagedReady) {
      return {
        kind: 'native-update',
        message: `新版 v${targetVer} 已后台就绪，点此 2 秒重启更新`,
        tone: 'accent',
        checkedAt,
      };
    }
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
  busy: 'none' | 'checking' | 'applying' | 'downloading';
  hotStatus: HotUpdateStatus | null;
  pendingUpdate: NormalizedUpdateInfo | null;
  contentPack: HotContentPack | null;
  feedback: UpdateCheckFeedback | null;
  enabledPluginCount?: number;
  autoUpdateOnQuit?: boolean;
}

export function describeInstallPathIssue(issue: InstallPathIssue): {
  title: string;
  body: string;
  buttonLabel: string;
  canRevealApplications: boolean;
} {
  if (issue === 'dmg_volume') {
    return {
      title: '建议移入「应用程序」文件夹',
      body: '当前正直接从安装映像运行摸摸鱼，暂时无法在退出时自动升级。把它拖进「应用程序」后，就能享受 2 秒重启与无感升级。',
      buttonLabel: '打开应用程序文件夹',
      canRevealApplications: true,
    };
  }
  if (issue === 'translocated') {
    return {
      title: '应用正在临时隔离位置运行',
      body: '系统暂时限制了当前位置的自动替换。将摸摸鱼拖进「应用程序」文件夹重新打开，后续更新即可全自动完成。',
      buttonLabel: '打开应用程序文件夹',
      canRevealApplications: true,
    };
  }
  return {
    title: '当前应用目录暂无写入权限',
    body: '当前安装位置为只读目录，无法原地静默替换，请前往官网下载最新版覆盖安装。',
    buttonLabel: '前往官网下载',
    canRevealApplications: false,
  };
}

export function deriveUpdateControlState(input: DeriveControlInput): UpdateControlState {
  const { busy, hotStatus, pendingUpdate, contentPack, feedback } = input;
  const storeManaged = isStoreManagedApp(hotStatus, pendingUpdate);
  const pluginCount = Math.max(0, input.enabledPluginCount ?? 0);
  const autoUpdateOnQuit = input.autoUpdateOnQuit !== false;
  const hasStagedUpdate = Boolean(hotStatus?.stagedWebVersion);
  const hasNativeUpdate = Boolean(!storeManaged && pendingUpdate?.hasUpdate && pendingUpdate.latestVersion);
  const pathIssue = !storeManaged ? (pendingUpdate?.installPathIssue ?? null) : null;
  const hasNativeStaged = Boolean(hasNativeUpdate && !pathIssue && pendingUpdate?.stagedReady);
  const hasPendingActionableUpdate = hasStagedUpdate || hasNativeUpdate || Boolean(pathIssue);

  if (busy === 'downloading') {
    const msg = feedback?.message || '正在下载最新版本，请稍候…';
    return {
      action: 'none',
      disabled: true,
      highlight: true,
      settingsButtonLabel: '下载中…',
      footerButtonLabel: '下载中…',
      cornerVisible: true,
      cornerLabel: '下载中…',
      cornerTone: 'accent',
      cornerTitle: msg,
      feedbackText: msg,
      feedbackTone: 'accent',
    };
  }

  if (busy === 'applying') {
    const msg = '正在刷新应用最新小更新…';
    return {
      action: 'none',
      disabled: true,
      highlight: true,
      settingsButtonLabel: '刷新生效中…',
      footerButtonLabel: '刷新生效中…',
      cornerVisible: true,
      cornerLabel: '刷新生效中…',
      cornerTone: 'accent',
      cornerTitle: msg,
      feedbackText: msg,
      feedbackTone: 'accent',
    };
  }

  if (busy === 'checking') {
    const msg = '正在检查最新主程序与小更新…';
    return {
      action: 'none',
      disabled: true,
      highlight: false,
      settingsButtonLabel: '检查中…',
      footerButtonLabel: '检查中…',
      cornerVisible: hasPendingActionableUpdate,
      cornerLabel: hasPendingActionableUpdate ? '检查中…' : '',
      cornerTone: 'muted',
      cornerTitle: hasPendingActionableUpdate ? msg : '',
      feedbackText: msg,
      feedbackTone: 'muted',
    };
  }

  if (pathIssue) {
    const guide = describeInstallPathIssue(pathIssue);
    const canReveal = guide.canRevealApplications;
    return {
      action: canReveal ? 'reveal-applications' : 'open-release',
      disabled: false,
      highlight: true,
      settingsButtonLabel: canReveal ? '打开应用程序' : '前往官网',
      footerButtonLabel: canReveal ? '移入应用程序' : '前往官网',
      cornerVisible: hasNativeUpdate,
      cornerLabel: canReveal ? '移入应用' : (pendingUpdate?.latestVersion ? `更新 v${cleanVersionString(pendingUpdate.latestVersion)}` : '前往更新'),
      cornerTone: 'accent',
      cornerTitle: guide.body,
      feedbackText: canReveal
        ? '应用位置受限（一键引导移入应用程序）'
        : '应用目录暂无写入权限，请前往官网下载更新',
      feedbackTone: 'accent',
    };
  }

  if (hasNativeStaged && pendingUpdate) {
    const ver = cleanVersionString(pendingUpdate.latestVersion);
    const isRetry = feedback?.kind === 'error';
    const firstHighlight = pendingUpdate.releaseNotes[0] || '';
    const tooltipDetail = firstHighlight ? `：${firstHighlight}` : '';
    const quitHint = autoUpdateOnQuit ? '，或退出时自动升级' : '';
    const cornerTitle = isRetry
      ? feedback.message
      : `v${ver} 已准备就绪${tooltipDetail} · 2 秒重启${quitHint}`;
    const readyFeedback = autoUpdateOnQuit
      ? `新版 v${ver} 已后台就绪（退出自动装，或点此 2 秒重启）`
      : `新版 v${ver} 已后台就绪（点此 2 秒原地重启）`;
    return {
      action: 'install-update',
      disabled: false,
      highlight: true,
      settingsButtonLabel: isRetry ? '重试更新' : '2 秒重启更新',
      footerButtonLabel: isRetry ? '重试更新' : `重启更新 v${ver}`,
      cornerVisible: true,
      cornerLabel: isRetry ? '重试更新' : '重启更新',
      cornerTone: isRetry ? 'error' : 'accent',
      cornerTitle,
      feedbackText: isRetry ? feedback.message : readyFeedback,
      feedbackTone: isRetry ? 'error' : 'accent',
    };
  }

  if (hasStagedUpdate) {
    const isRetry = feedback?.kind === 'error';
    const msg = isRetry
      ? feedback.message
      : feedback?.kind === 'staged-update'
        ? feedback.message
        : '小更新已就绪（刷新生效）';
    return {
      action: 'apply-staged',
      disabled: false,
      highlight: true,
      settingsButtonLabel: isRetry ? '重试刷新' : '刷新生效',
      footerButtonLabel: isRetry ? '重试刷新' : '小更新 · 刷新生效',
      cornerVisible: true,
      cornerLabel: isRetry ? '重试刷新' : '刷新生效',
      cornerTone: isRetry ? 'error' : 'accent',
      cornerTitle: msg,
      feedbackText: msg,
      feedbackTone: isRetry ? 'error' : 'accent',
    };
  }

  if (hasNativeUpdate && pendingUpdate) {
    const ver = cleanVersionString(pendingUpdate.latestVersion);
    const directInstall = canDirectInstallUpdate(hotStatus, pendingUpdate);
    const isRetry = feedback?.kind === 'error';
    const msg = isRetry
      ? feedback.message
      : feedback?.kind === 'native-update'
        ? feedback.message
        : `发现新版本 v${ver}，前往更新`;
    return {
      action: directInstall ? 'install-update' : 'open-release',
      disabled: false,
      highlight: true,
      settingsButtonLabel: isRetry ? '重试更新' : (directInstall ? '立即更新' : '前往更新'),
      footerButtonLabel: isRetry ? '重试更新' : `新版 v${ver} →`,
      cornerVisible: true,
      cornerLabel: isRetry ? '重试更新' : `更新 v${ver}`,
      cornerTone: isRetry ? 'error' : 'accent',
      cornerTitle: isRetry ? msg : `发现新版本 v${ver}，点击${directInstall ? '立即更新' : '前往更新'}`,
      feedbackText: msg,
      feedbackTone: isRetry ? 'error' : 'accent',
    };
  }

  if (feedback && feedback.kind !== 'idle') {
    return {
      action: 'check',
      disabled: false,
      highlight: false,
      settingsButtonLabel: feedback.kind === 'error' ? '重试检查' : '检查更新',
      footerButtonLabel: storeManaged ? '商店自动更新 ✓' : '检查更新',
      cornerVisible: false,
      cornerLabel: '',
      cornerTone: 'muted',
      cornerTitle: '',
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
    cornerVisible: false,
    cornerLabel: '',
    cornerTone: 'muted',
    cornerTitle: '',
    feedbackText: hasContentSync
      ? `已领用 ${pluginCount} 件小道具 · 已同步最新体验`
      : `已领用 ${pluginCount} 件小道具`,
    feedbackTone: 'muted',
  };
}
