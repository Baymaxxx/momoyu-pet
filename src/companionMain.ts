import { rememberStudioTab } from './ui/studioEntry';
import {
  DISPLAY_MODE_EVENT_NAME,
  DISPLAY_MODE_STORAGE_KEY,
  formatDisplayModeFooterStatus,
  loadDesktopDisplayMode,
  normalizeDesktopDisplayMode,
  planDisplayModeTransition,
  saveAndBroadcastDesktopDisplayMode,
  type DesktopDisplayMode,
} from './ui/displayMode';
import { buildInvitePostcardShareText, canonicalInvite, INVITE_PAGE } from './social/inviteLink';
import {
  insertNewlineAtCaret,
  isModEnterNewline,
  isPlainEnterSend,
  resetComposerAfterSend,
} from './social/chatComposer';
import { icon, type IconName } from './ui/icons';
import {
  bindDesktopPreferences, desktopPreferencesChanged, renderDesktopPreferences, type DesktopPreferences,
} from './ui/desktopPreferences';
import { isNameTagMaterial, resolveCatNameTagEntry, type CatNameTagMap } from './catNameTag';
import { newClientId } from './social/clientId';
import { isStaleRequestOrInviteError, partitionFriendRequests } from './social/friendRequestsHelper';
import {
  FEATURE_FLAGS,
  filterVisibleToolboxPlugins,
  getVisibleEnabledPluginIds,
  isStampsRouteEnabled,
  isToolboxPluginVisible,
  resolveSafeCompanionView,
  type CompanionViewId,
} from './featureFlags';
import {
  initRolloutEngine,
  isFeatureRolledOut,
  subscribeRollout,
  syncRolloutFromContentPack,
  syncRolloutPetId,
} from './rollout';
import {
  FX_HANDOVER_GAG_OPTIONS,
  getHandoverGagPreference,
  setHandoverGagPreference,
  type HandoverGagPref,
} from './fxAtlas/fxPreferences';
import { DEFAULT_PET_SCALE, scaleToSliderPct, sliderPctToScale } from './petScale';
import { updateResult, watchErrors, workshopAction } from './analytics/clientSignals';
import { CompanionCommunitySheet } from './social/companionCommunitySheet';
import {
  GroupChatApiClient,
  type GroupAuthTicket,
  type GroupMemberProfileSnapshot,
} from './social/groupChatApi';
import {
  GroupChatController,
} from './social/groupChatUi';
import {
  sanitizeSquareRecipe,
  type SquareCatCard,
  type SquareRecipe,
} from './social/catSquareData';
import {
  SQUARE_TRYON_DESKPROP_KEY,
  SQUARE_TRYON_SKIN_ID,
  SQUARE_TRYON_STATE_KEY,
  applySquareTryOnDesktop,
  clearTryOnIfExternalBreedChanged,
  isSquareTryOnSkinId,
  loadSquareTryOnDeskProp,
  loadSquareTryOnState,
  restoreSquareTryOnDesktop,
} from './social/squareTryOn';
import {
  dismissWeeklyFoldForCurrentWeek,
  formatWeekDateRange,
  getCachedOpsMoodPack,
  getDismissedWeeklyFoldKey,
  getQuietCatMode,
  loadOpsMoodPack,
  loadWeeklyCompanionActivity,
  setQuietCatMode,
  shouldRenderWeeklyFoldBar,
} from './social/opsMoodPack';
import {
  loadDeskPrefs,
  saveDeskPrefs,
  type HydrateReminderMinutes,
  type KeyboardRgbMode,
} from './deskPrefs';
import {
  encodeCoopMessage,
  stripCoopWireMarker,
} from './social/coopProtocol';
import {
  getPartnerGiftProgress,
  spendTicketAndRollGift,
} from './social/partnerGiftBox';
import { createEmptyLoadout, type AccessoryLoadout, type WardrobeState } from './wardrobeTypes';
import { isNonCatBreedId, type CatSkinConfig } from './catSkins';
import {
  LiveCatAvatarScope,
  normalizeLiveLoadout,
  type HydrateAvatarContext,
  type LiveCatAvatarOptions,
} from './social/liveCatAvatar';
watchErrors('menu');
let scaleReport: number | undefined;
import { invoke } from '@tauri-apps/api/core';
import { LogicalSize } from '@tauri-apps/api/dpi';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  applySubwindowAlwaysOnTop,
  scheduleSubwindowAlwaysOnTop,
} from './windowZOrderFallback';
import {
  detectHostOsPlatform,
  getThemeOptionById,
  getThemesByGroup,
  initAppleTheme, legacyChatStyle, loadAppleThemePreference,
  MOMOYU_THEME_OPTIONS, saveAndBroadcastAppleTheme, type AppleThemePreference,
} from './appleTheme';
import {
  createAutoDayNightController,
  formatAutoDayNightStatus,
  loadAutoDayNightMode,
  type AutoDayNightController,
  type AutoDayNightMode,
} from './ui/autoThemeSchedule';
import {
  CHAT_IMAGE_PREFIX,
  compressClipboardImageBlob,
  decodeChatImageMessage,
  DM_IMAGE_LOCAL_NOTICE,
  encodeDmImageWireText,
  extractClipboardImageFile,
  formatByteSize,
  formatChatImageSummary,
  getLocalChatImageAttachment,
  openChatImageLightbox,
  renderPendingImagePreviewHtml,
  resolveHiResPreview,
  saveLocalChatImageAttachment,
  type PendingPastedImage,
} from './social/chatPasteImage';
import {
  makeReactionMessageKey,
  openReactionPickerForShell,
  renderReactionPillsHtml,
  renderReactionTriggerHtml,
  setMessageReactionSeed,
  wireChatReactionsContainer,
  type ChatReactionKey,
} from './social/chatReactions';
import {
  chatDisplayName, isChatStyle, loadChatAppearance, saveChatAppearance,
  type ChatAppearance,
} from './imSkinMeta';
import { ConversationList, type Conversation } from './imSkinShell';
import {
  loadSavedAgilityTuning,
  saveAgilityTuning,
  type CatAgilityTuning,
} from './catEngine';
import {
  ATELIER_CAT_CATALOG,
  ATELIER_ICONS,
  ATELIER_PROP_ART,
  ATELIER_STAMP_ART,
  ATELIER_TOOL_ART,
  CUSTOM_CAT_ID,
  CUSTOM_CAT_NAME_STORAGE_KEY,
  getBreedMeta,
  getCustomCatThumb,
  isCustomCatId,
  renderCatPortraitSvg,
} from './social/catIcons';
import {
  awardInteractionPoints,
  consumeMissedVisitsForPeer,
  exportCatPassport,
  getBondLevel,
  getCatLevelInfo,
  getMissedVisitsForPeer,
  getNextMilestone,
  getUnlockedCount,
  importCatPassport,
  isRewardUnlocked,
  loadProgression,
  playWarmAtelierSound,
  recordFriendCount,
  resolveFriendDisplayName,
  saveProgression,
  setFriendAlias,
  UNLOCK_MILESTONES,
  type ProgressionState,
  type UnlockTrack,
} from './social/progression';
import { trackEvent } from './analytics/telemetry';
import {
  copyOrDownloadPoster,
  copyPosterImageOnly,
  downloadPosterBlob,
  generateInvitePostcardBlob,
  generateWeeklyReportBlob,
} from './social/posterGenerator';
import { recordToolboxSavingsOp } from './social/savingsLedger';
import {
  clearCustomToolboxOrder,
  getToolboxFocusBadge,
  getToolboxShortSubtitle,
  hydrateCustomToolboxOrderFromKv,
  loadCustomToolboxOrder,
  matchesToolboxCategory,
  moveToolboxItemByOffset,
  moveToolboxItemToTop,
  reorderToolboxItem,
  resolveEffectiveToolboxOrder,
  saveCustomToolboxOrder,
  sortToolboxCatalog,
  type ToolboxCategoryId,
} from './plugins/toolboxOrder';
import {
  dismissAutostartNudge,
  getSoloKeyProgress,
  loadSoloRewards,
  markAutostartNudgeEligible,
  openAllGiftBoxesInState,
  openGiftBoxInState,
  recordCoTypingGiftInState,
  saveSoloRewards,
  SHELL_RARITY_META,
  SHELL_SHARDS_PER_SMELT,
  shouldShowAutostartNudge,
  smeltShellShardsInState,
  type OpenShellBoxResult,
} from './social/soloRewards';
import {
  getShellLootItemById,
  resolveShellLootPool,
  type ShellLootItem,
} from './social/shellLootPool';
import {
  canClaimWeeklyChampionSticker,
  CAT_FACTIONS,
  getCurrentFactionBoard,
  markWeeklyChampionStickerClaimed,
  resolveCatFaction,
  syncFactionWeeklyTick,
  type FactionWeeklyBoard,
} from './social/catFactions';
import {
  PLUGIN_PENDING_DROP_KEY,
  readDroppedFileToBrowserFile,
  runClipboardImageCompress,
  type PendingDropJob,
} from './plugins/dropzoneHost';
import {
  applyHotUpdateNow,
  getHotContentPack,
  getHotUpdateStatus,
  onHotContentPackUpdated,
  onHotUpdateReady,
  type HotContentPack,
  type HotUpdateStatus,
  type PluginSystemSnapshot,
} from './hotUpdateClient';
import {
  buildVersionOverview,
  canDirectInstallUpdate,
  cleanVersionString,
  deriveUpdateControlState,
  describeInstallPathIssue,
  evaluateManualUpdateCheck,
  FALLBACK_APP_VERSION,
  isStoreManagedApp,
  normalizeUpdateInfo,
  sanitizeDomesticReleaseUrl,
  toRustUpdateInfoPayload,
  type NormalizedUpdateInfo,
  type RawUpdateInfo,
  type UpdateCheckFeedback,
} from './updateStatusModel';
import {
  clearUpdateSnooze,
  isUpdateVersionSnoozed,
  shouldShowUpdateValueCard,
  snoozeUpdateVersion,
} from './updateSnooze';
import {
  buildSettingsCollapsibleMeta,
  createDefaultSettingsCollapsibleState,
  toggleSettingsCollapsibleSection,
  type SettingsCollapsibleSectionId,
  type SettingsCollapsibleState,
} from './settingsSections';
import {
  PLUGIN_DESKTOP_NOTICE_EVENT,
  PLUGIN_OPEN_PANEL_EVENT,
  PLUGIN_PENDING_OPEN_KEY,
  publishCatPresence,
  publishDesktopMail,
} from './plugins/desktopPresenceBridge';
import { getStickerById, type StickerCatalogEntry } from './stickers/stickerCatalog';
import { STICKER_ICONS } from './stickers/stickerIcons';
import {
  decodeStickerMessage,
  encodeStickerWireMessage,
  getReadableStickerFallbackText,
  pickCoachReplySticker,
} from './stickers/stickerProtocol';
import { CompanionStickerController } from './stickers/stickerPanelUI';
import {
  getHapticCapabilities,
  resolveHapticSettingVisibility,
  setPetHapticRuntimeConfig,
  triggerCatHaptic,
  type HapticCapabilities,
} from './petFeel';
import { CURSOR_ID, cursorScope } from './plugins/windowEffects';
import { bindCursorStudio, bindCursorVoice, openCursorStudio, renderCursorSwitch } from './plugins/catCursor/settings';
import {
  BUILTIN_TOOLBOX_CATALOG,
  buildMergedToolboxCatalog,
  clearToolboxPluginFault,
  disableToolboxPlugin,
  enableToolboxPlugin,
  getPluginSystemSnapshot,
  loadPluginKv,
  onPluginsUpdated,
  PluginModuleRuntime,
  reportToolboxPluginFault,
  savePluginKv,
} from './plugins/registry';
import type {
  CloudTravelPostcardRecord,
  CoopTravelPostcardPayload,
  MomoyuPluginHost,
} from './plugins/types';

interface AppSettings extends DesktopPreferences {
  catNameTags?: CatNameTagMap;
  catBreed: string;
  alwaysOnTop: boolean;
  clickThroughLocked?: boolean;
  typingSoundEnabled: boolean;
  hapticPurrEnabled?: boolean;
  autostart: boolean;
  autostartAdmin?: boolean;
  mcpEnabled?: boolean;
  renderMode?: '2d' | '3d';
  autoHideOnMeeting?: boolean;
  systemOpReactionsEnabled?: boolean;
  autoUpdateOnQuit?: boolean;
  bossHotkey?: string;
  clipboardCompressHotkey?: string;
  obsEnabled?: boolean;
  obsPort?: number;
  scale: number;
  collarColor?: string;
  whiteKeyboard?: boolean;
  [key: string]: unknown;
}

interface SocialSummary {
  signedIn: boolean;
  petId?: string | null;
  petName?: string | null;
  breed?: string | null;
  mood?: string | null;
  pendingInvite?: string | null;
  dnd: boolean;
  unreadCount: number;
  incomingRequests: number;
  friendCount: number;
}

interface ContactCard {
  id: string;
  name: string;
  breed?: string;
  mood?: string;
  dnd?: boolean;
  todayInteractions?: number;
  friend: boolean;
  muted?: boolean;
  unread?: number;
  incoming?: boolean;
}

interface HomePayload {
  profile: { id: string; name: string; breed?: string; mood?: string; dnd: boolean };
  contacts: ContactCard[];
  requests: ContactCard[];
  blocked: ContactCard[];
  invites: Array<{ id: string; expiresAt: string; used: boolean; revoked: boolean }>;
  groupAuth?: GroupAuthTicket;
}

interface ChatMessage {
  id: string;
  mine: boolean;
  body: string;
  kind: string;
  createdAt: string;
}

type UpdateInfo = RawUpdateInfo;

interface PendingInvitePreview {
  token: string;
  inviterName: string;
  inviterBreed: string;
  inviterId?: string;
}

const SLIM_PRESET: CatAgilityTuning = { slimFactor: 0.78, eyeLiveliness: 1.35, bodyAgility: 1.32, catchlightAlways: true };
const STANDARD_PRESET: CatAgilityTuning = { slimFactor: 0.84, eyeLiveliness: 1.25, bodyAgility: 1.22, catchlightAlways: true };
const CHUBBY_PRESET: CatAgilityTuning = { slimFactor: 0.96, eyeLiveliness: 1.15, bodyAgility: 1.08, catchlightAlways: true };

const COACH_PEER_ID = '__coach__';
const HOME_CACHE_STORAGE_KEY = 'momoyu_social_home_cache_v1';

function loadCachedHomeSnapshot(): HomePayload | null {
  try {
    const raw = window.localStorage.getItem(HOME_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { home?: HomePayload };
    if (parsed?.home && parsed.home.profile && Array.isArray(parsed.home.contacts)) {
      return parsed.home;
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function saveCachedHomeSnapshot(data: HomePayload): void {
  try {
    window.localStorage.setItem(
      HOME_CACHE_STORAGE_KEY,
      JSON.stringify({ cachedAt: Date.now(), home: data }),
    );
  } catch {
    // ignore quota error
  }
}

function esc(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch),
  );
}

let settings: AppSettings = {
  catBreed: 'ragdoll',
  alwaysOnTop: false,
  soundMuted: false,
  typingSoundEnabled: false,
  hapticPurrEnabled: true,
  autostart: false,
  autoUpdateOnQuit: true,
  bossHotkey: 'Ctrl+Shift+H',
  clipboardCompressHotkey: '',
  scale: DEFAULT_PET_SCALE,
  collarColor: 'none',
  whiteKeyboard: true,
  keyboardLayout: '65',
};

let prog: ProgressionState = loadProgression();
let hapticCapabilities: HapticCapabilities = { supported: false, enabled: false };
let summary: SocialSummary | null = null;
let home: HomePayload | null = loadCachedHomeSnapshot();
let homeHydrated = Boolean(home);
let activeView: CompanionViewId = (() => {
  try {
    const qp = new URLSearchParams(window.location.search);
    const v = qp.get('view') || qp.get('tab');
    const hashRaw = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
    const candidate = v || (hashRaw.startsWith('plugin:') ? 'plugin' : hashRaw) || 'toolbox';
    const hashPluginId = hashRaw.startsWith('plugin:') ? hashRaw.slice('plugin:'.length) : qp.get('plugin');
    return resolveSafeCompanionView(candidate, hashPluginId);
  } catch {}
  return resolveSafeCompanionView('toolbox');
})();
let pendingAddFriendCode = '';
let weeklyFoldExpanded = false;
type CompanionSquareControllerType = import('./social/companionSquareView').CompanionSquareController;
let squareCtrlInstance: CompanionSquareControllerType | null = null;
let squareCtrlLoadPromise: Promise<CompanionSquareControllerType> | null = null;
let squareRenderSeq = 0;

function loadSquareController(): Promise<CompanionSquareControllerType> {
  if (squareCtrlInstance) return Promise.resolve(squareCtrlInstance);
  if (squareCtrlLoadPromise) return squareCtrlLoadPromise;
  squareCtrlLoadPromise = import('./social/companionSquareView')
    .then(({ CompanionSquareController }) => {
      squareCtrlInstance = new CompanionSquareController();
      return squareCtrlInstance;
    })
    .finally(() => {
      squareCtrlLoadPromise = null;
    });
  return squareCtrlLoadPromise;
}

const communitySheet = new CompanionCommunitySheet({
  shellEl: document.getElementById('companion-shell') as HTMLElement,
  getAppVersion: () => appVersion,
  onNotify: (msg) => showToast(msg),
});
const WEEKLY_ENV_ICON = icon('postcard');
let lastShellBatchResults: OpenShellBoxResult[] = [];
let lastSmeltBanner: { item: ShellLootItem; isDuplicate: boolean } | null = null;
let cachedFactionBoard: FactionWeeklyBoard | null = null;
let lastBattlePosterUrl: string | null = null;
let activePluginId: string | null = (() => {
  try {
    const qp = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
    const pid = hashRaw.startsWith('plugin:') ? hashRaw.slice('plugin:'.length) : qp.get('plugin');
    return pid && activeView === 'plugin' ? pid : null;
  } catch {}
  return null;
})();
let pluginSnapshot: PluginSystemSnapshot = {
  isStorePackaged: false,
  otaPluginsAllowed: true,
  enabled: [],
  installedOta: {},
  faulted: {},
  remoteCatalog: [],
  catalogVersion: null,
};
const pluginRuntime = new PluginModuleRuntime();
let busyPluginId: string | null = null;
let desktopDisplayMode: DesktopDisplayMode = loadDesktopDisplayMode();
let busyDisplayMode = false;
type SettingsCategoryId = 'display' | 'interaction' | 'general';
let activeSettingsCategory: SettingsCategoryId = 'display';
let stampTrack: UnlockTrack = 'invite';
let selectedPeerId: string | null = null;
let splitLoadedPeerId: string | null = null;
let editingAliasPeerId: string | null = null;
let roomMessages: ChatMessage[] = [];
let coachMessages: ChatMessage[] = [
  { id: 'c1', mine: false, body: '嗨！我是小橘官猫，先拿我练练手：点上方「捣蛋」或「投喂」，或者点左下角表情钮发张贴纸让小猫变身吧！', kind: 'text', createdAt: '' },
];
const freshStickerMsgIds = new Set<string>();
let stickerController: CompanionStickerController | null = null;

function getMyGroupProfileSnapshot(): GroupMemberProfileSnapshot {
  const customSkins = getEffectiveCustomSkins();
  const matchedCustom = customSkins.find((s) => s.id.toLowerCase() === (settings.catBreed || '').toLowerCase());
  const myName = (home?.profile.name || summary?.petName || getBreedMeta(settings.catBreed).name || '奶盖').trim();
  return {
    name: myName,
    breed: settings.catBreed || 'ragdoll',
    skin: matchedCustom ?? null,
    accessories: getEffectiveMyLoadout(),
  };
}

const groupApi = new GroupChatApiClient({
  refreshAuth: async () => {
    try {
      const injected = (window as unknown as { __MOMOYU_GROUP_AUTH__?: GroupAuthTicket | null }).__MOMOYU_GROUP_AUTH__;
      if (injected && injected.token && injected.petId) return injected;
    } catch {}
    try {
      const data = await invoke<HomePayload>('social_rpc', { operation: 'home', payload: {} });
      if (data && data.profile) {
        home = data;
        homeHydrated = true;
        saveCachedHomeSnapshot(data);
        if (data.groupAuth) return data.groupAuth;
      }
    } catch {}
    return null;
  },
  getMyProfile: () => getMyGroupProfileSnapshot(),
});

let previewGroupFriendAccessories: Record<string, { skin?: Partial<CatSkinConfig> | null; accessories?: Partial<AccessoryLoadout> | null }> = {};

const groupChatCtrl = new GroupChatController({
  api: groupApi,
  shellEl: document.getElementById('companion-shell') as HTMLElement,
  getMyPetId: () => groupApi.getMyPetId() || home?.profile.id || summary?.petId || '',
  getMyBreed: () => settings.catBreed || 'ragdoll',
  getMyName: () => home?.profile.name || summary?.petName || getBreedMeta(settings.catBreed).name || '奶盖',
  getMyLoadout: () => getEffectiveMyLoadout(),
  getCustomSkins: () => getEffectiveCustomSkins(),
  getFriends: () =>
    getAllFriends().map((f) => ({
      id: f.id,
      name: f.name,
      displayName: resolveFriendDisplayName(prog, f.id, f.name),
      breed: f.breed || 'ragdoll',
      skin: previewGroupFriendAccessories[f.id]?.skin ?? null,
      accessories: previewGroupFriendAccessories[f.id]?.accessories ?? null,
    })),
  getMemberDisplayName: (petId: string, fallbackName: string) =>
    resolveFriendDisplayName(prog, petId, fallbackName),
  getMemberAlias: (petId: string) => prog.aliases[petId] || '',
  setMemberAlias: (petId: string, alias: string) => {
    const clean = alias.trim().slice(0, 14);
    if (clean) {
      prog.aliases[petId] = clean;
    } else {
      delete prog.aliases[petId];
    }
    saveProgression(prog);
  },
  isGlobalDnd: () => Boolean(home?.profile.dnd ?? summary?.dnd ?? localDndFallback),
  isQuietCatMode: () => getQuietCatMode(),
  isActiveGroupRoom: () => activeView === 'group-room',
  openGroupRoomView: () => {

    activeView = 'group-room';
    renderView();
  },
  goBackToFriendsView: () => {
    activeView = 'friends';
    renderView();
  },
  openAddFriendView: () => {
    activeView = 'add';
    renderView();
  },
  sendFriendRequest: async (petId: string) => {
    try {
      await invoke('social_rpc', { operation: 'request', payload: { petId } });
      return true;
    } catch {
      return !(typeof window !== 'undefined' && ('__TAURI_INTERNALS__' in window || '__TAURI__' in window));
    }
  },
  onTypingTap: () => {
    void invoke('emit_friends_typing_tap').catch(() => {});
  },
  onEmitDesktopSignal: (payload) => {
    void emit('momoyu-group-signal', payload).catch(() => {});
    try {
      window.dispatchEvent(new CustomEvent('momoyu-group-signal-emitted', { detail: payload }));
    } catch {}
  },
  onStateChanged: () => {
    if (activeView === 'friends' || activeView === 'group-room') {
      renderView();
    } else {
      renderChrome();
    }
  },
  onChromeChanged: () => {
    renderChrome();
  },
  showToast: (msg, isError) => showToast(msg, isError),
  getStickerController: () => getStickerController(),
  getChatAppearance: () => chatAppearance,
});

function getStickerController(): CompanionStickerController {
  if (!stickerController) {
    stickerController = new CompanionStickerController({
      onSendSticker: (sticker: StickerCatalogEntry) => {
        if (activeView === 'group-room') {
          void groupChatCtrl.sendStickerToActiveGroup(sticker);
          return;
        }
        const peer = getSelectedContact();
        if (!peer) return;
        void sendStickerMessage(peer, sticker);
      },
      onToast: (msg, isError) => showToast(msg, isError),
      onStateMutated: () => {
        if (activeView === 'room' || activeView === 'group-room' || (activeView === 'friends' && wideLayout())) {
          syncChatStickerCollectButtons();
        }
      },
    });
  }
  return stickerController;
}

function isCatCursorRunning(): boolean {
  return Boolean(cursorScope() && pluginSnapshot.enabled.includes(CURSOR_ID) && !pluginSnapshot.faulted[CURSOR_ID]);
}

async function switchDesktopDisplayMode(targetMode: DesktopDisplayMode): Promise<void> {
  if (busyDisplayMode || busyPluginId) return;
  const plan = planDisplayModeTransition({
    targetMode,
    cursorSupported: Boolean(cursorScope()),
    cursorEnabled: pluginSnapshot.enabled.includes(CURSOR_ID),
    cursorFaulted: Boolean(pluginSnapshot.faulted[CURSOR_ID]),
  });
  if (!plan.accepted) {
    showToast('当前系统暂不支持全局猫咪光标，已保留桌宠陪伴', true);
    return;
  }
  busyDisplayMode = true;
  if (activeView === 'settings') renderSettingsView();
  let autoEnabledCursor = false;
  try {
    if (plan.shouldEnableCursor) {
      busyPluginId = CURSOR_ID;
      try {
        pluginSnapshot = await enableToolboxPlugin(CURSOR_ID);
        await pluginRuntime.ensureLoaded(CURSOR_ID, pluginSnapshot, handlePluginFault);
        if (pluginSnapshot.faulted[CURSOR_ID] || !pluginSnapshot.enabled.includes(CURSOR_ID)) {
          throw new Error(pluginSnapshot.faulted[CURSOR_ID] || '未能启动全局猫咪光标');
        }
        autoEnabledCursor = true;
      } catch (err) {
        desktopDisplayMode = saveAndBroadcastDesktopDisplayMode('pet');
        if (isTauriDesktopEnv()) {
          void invoke('set_pet_visible_from_menu', { visible: true }).catch(() => {});
        }
        showToast(`未能开启全局猫咪光标，已保留桌宠陪伴（${String(err)}）`, true);
        return;
      } finally {
        busyPluginId = null;
      }
    }

    desktopDisplayMode = saveAndBroadcastDesktopDisplayMode(plan.nextMode);
    if (isTauriDesktopEnv()) {
      await invoke('set_pet_visible_from_menu', { visible: plan.petVisible });
    }
    if (plan.nextMode === 'cursor_only') {
      showToast(
        autoEnabledCursor
          ? '已切为仅猫咪光标模式并自动开启，点托盘或快捷键随时恢复'
          : '已隐藏桌面小猫，猫咪光标继续陪伴，点托盘或设置随时恢复',
      );
    } else {
      showToast('已恢复桌面小猫陪伴');
    }
  } catch (err) {
    showToast(`展示模式切换未完成：${String(err)}`, true);
  } finally {
    busyDisplayMode = false;
    renderView();
  }
}

function syncChatStickerCollectButtons(): void {
  const ctrl = getStickerController();
  document.querySelectorAll<HTMLButtonElement>('[data-sticker-collect]').forEach((btn) => {
    const sid = btn.dataset.stickerCollect;
    if (!sid) return;
    const collected = ctrl.isCollected(sid);
    btn.classList.toggle('is-collected', collected);
    const ic = btn.querySelector('.cp-sma-ic');
    if (ic) {
      ic.innerHTML = collected ? STICKER_ICONS.starFilled : STICKER_ICONS.starOutline;
    }
  });
}

async function replayStickerOnDesktop(
  peer: ContactCard,
  stickerId: string,
  mine: boolean,
): Promise<void> {
  const entry = getStickerById(stickerId);
  if (!entry) return;
  const displayName = resolveFriendDisplayName(prog, peer.id, peer.name);
  const authoritativeDnd = home?.profile.dnd ?? summary?.dnd;
  if (typeof authoritativeDnd === 'boolean') {
    localDndFallback = authoritativeDnd;
    try {
      const want = authoritativeDnd ? '1' : '0';
      if (window.localStorage.getItem('momoyu_social_dnd') !== want) {
        window.localStorage.setItem('momoyu_social_dnd', want);
      }
    } catch {}
  }
  const dndOn = Boolean(authoritativeDnd ?? localDndFallback);
  const quietOn = (() => {
    try {
      return window.localStorage.getItem('momoyu_quiet_mode') === '1';
    } catch {
      return false;
    }
  })();
  trackEvent('sticker_morph_replay', { stickerId: entry.id, mine });
  await emit('momoyu-sticker-morph', {
    stickerId: entry.id,
    role: mine ? 'self' : 'guest',
    senderName: mine ? undefined : displayName,
    source: 'manual_replay',
  }).catch(() => {});
  showToast(
    dndOn || quietOn
      ? '免打扰/安静模式已开，已为你本机预览变身'
      : `小猫正在桌面变身「${entry.label}」`,
  );
}

async function sendStickerMessage(peer: ContactCard, sticker: StickerCatalogEntry): Promise<void> {
  const wire = encodeStickerWireMessage(sticker);
  getStickerController().recordSent(sticker.id);
  await sendAction(peer, wire.kind, wire.body);
}
let editingMyName = false;
let localDndFallback = (() => {
  try {
    return window.localStorage.getItem('momoyu_social_dnd') === '1';
  } catch {
    return false;
  }
})();
let showAllBreeds = false;
let toolboxQuery = '';
let toolboxCategory: ToolboxCategoryId = 'all';
let toolboxReorderMode = false;
let toolboxCustomOrder: string[] | null = loadCustomToolboxOrder();
let toolboxStripIndex = 0;
let toolboxStripCollapsed = false;
let emptySearchTimer: number | null = null;
let scaleInputTimer: number | null = null;
const dismissedMissedPeerIds = new Set<string>();
let appVersion = FALLBACK_APP_VERSION;
let pendingUpdate: NormalizedUpdateInfo | null = null;
let hotStatus: HotUpdateStatus | null = null;
let hotContentPack: HotContentPack | null = null;
let updateBusyMode: 'none' | 'checking' | 'applying' | 'downloading' = 'none';
let updateFeedback: UpdateCheckFeedback | null = null;
let pendingInvitePreview: PendingInvitePreview | null = null;
let previewingInviteToken = '';
let hotBannerDismissedId = '';

// Single-flight & throttle guards (prevents 429 refresh loops)
let refreshingHome = false;
let lastHomeFetchAt = 0;
let lastSummarySig = '';
let toastTimer: number | null = null;

// 60s co-typing state
let syncActive = false;
let syncLeft = 60;
let syncCombo = 0;
let syncTimerId: number | null = null;
let syncPulseId: number | null = null;

// DOM refs
const shellEl = document.getElementById('companion-shell') as HTMLElement;
const bodyEl = document.getElementById('cp-body') as HTMLElement;
const tabsNav = document.getElementById('cp-tabs') as HTMLElement;
const tabFriendsBtn = document.getElementById('tab-btn-friends') as HTMLButtonElement;
const tabCatsBtn = document.getElementById('tab-btn-cats') as HTMLButtonElement;
const tabToolboxBtn = document.getElementById('tab-btn-toolbox') as HTMLButtonElement;
const toastEl = document.getElementById('cp-toast') as HTMLElement;
const headerSwatch = document.getElementById('header-cat-swatch') as HTMLElement;
const headerTitle = document.getElementById('header-cat-title') as HTMLElement;
const headerCatPill = document.getElementById('header-cat-pill') as HTMLElement | null;
const headerStatus = document.getElementById('header-status-line') as HTMLElement;
const tryonStripEl = document.getElementById('cp-tryon-strip') as HTMLElement | null;
const tryonTextEl = document.getElementById('cp-tryon-text') as HTMLElement | null;
const btnGlobalTryonRestore = document.getElementById('btn-global-tryon-restore') as HTMLButtonElement | null;
const panelFootEl = document.getElementById('cp-panel-foot') as HTMLElement | null;
const footStatusEl = document.getElementById('cp-foot-status') as HTMLElement | null;
const footHotkeyEl = document.getElementById('cp-foot-hotkey') as HTMLElement | null;
const btnHomeUpdateCorner = document.getElementById('btn-home-update-corner') as HTMLButtonElement | null;
const btnPin = document.getElementById('btn-header-pin') as HTMLButtonElement | null;
const btnDnd = document.getElementById('btn-header-dnd') as HTMLButtonElement;
const btnSettings = document.getElementById('btn-header-settings') as HTMLButtonElement;
const btnClose = document.getElementById('btn-header-close') as HTMLButtonElement;
let companionPinned = false;
function resolveEffectiveCompanionPinned(requested: boolean): boolean {
  return FEATURE_FLAGS.headerPinButton ? Boolean(requested) : false;
}
const HEADER_PIN_ICON = icon('pin');
const updateCardHostEl = document.getElementById('cp-update-card-host') as HTMLElement | null;
const autostartNudgeEl = document.getElementById('cp-autostart-nudge') as HTMLElement | null;
const weeklyFoldEl = document.getElementById('cp-weekly-fold') as HTMLElement | null;
const trustStripEl = document.getElementById('cp-trust-strip') as HTMLElement | null;

let obsAspectPref: '16x9' | '9x16' = '16x9';
let obsWatermarkPref = true;
let settingsSectionsExpanded: SettingsCollapsibleState = createDefaultSettingsCollapsibleState();

function formatShortcutDisplay(spec: string | undefined, fallback: string): string {
  const raw = (spec !== undefined ? spec : fallback).trim();
  if (!raw) return '已关闭';
  const isMac = /Mac/i.test(navigator.platform || navigator.userAgent || '');
  return isMac ? raw.replace(/\bCtrl\b/gi, 'Cmd') : raw;
}

function resolvePanelNow(): Date {
  try {
    const p = new URLSearchParams(window.location.search).get('simTime');
    if (p) {
      const parsed = new Date(p);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
  } catch {}
  return new Date();
}

function renderHomeUpdateValueCard(): void {
  if (!updateCardHostEl) return;
  const snoozeKey = pendingUpdate?.latestVersion || pendingUpdate?.installPathIssue || '';
  const snoozed = snoozeKey ? isUpdateVersionSnoozed(snoozeKey) : false;
  const visible = shouldShowUpdateValueCard({
    updateInfo: pendingUpdate,
    hotStatus,
    activeView,
    busy: updateBusyMode,
    snoozed,
  });
  if (!visible || !pendingUpdate) {
    updateCardHostEl.classList.add('hidden');
    updateCardHostEl.innerHTML = '';
    return;
  }

  const ver = cleanVersionString(pendingUpdate.latestVersion);
  const pathIssue = pendingUpdate.installPathIssue;
  const autoOnQuit = settings.autoUpdateOnQuit !== false;
  updateCardHostEl.classList.remove('hidden');

  if (pathIssue) {
    const guide = describeInstallPathIssue(pathIssue);
    updateCardHostEl.innerHTML = `
      <div class="cp-update-card" id="cp-update-value-card" data-kind="path-issue">
        <div class="cp-update-card-head">
          <span class="cp-update-card-title-wrap">
            <span class="cp-update-card-dot" aria-hidden="true"></span>
            <strong class="cp-update-card-title">${esc(guide.title)}</strong>
          </span>
          <span class="cp-update-card-pill">需要移入</span>
        </div>
        <p class="cp-update-card-copy">${esc(guide.body)}</p>
        <div class="cp-update-card-actions">
          <button type="button" class="cp-update-card-btn primary" id="btn-update-card-primary">${esc(guide.buttonLabel)}</button>
          <button type="button" class="cp-update-card-btn ghost" id="btn-update-card-snooze">7 天后再提醒</button>
        </div>
      </div>
    `;
  } else {
    const stagedReady = Boolean(pendingUpdate.stagedReady);
    const directInstall = canDirectInstallUpdate(hotStatus, pendingUpdate);
    const highlights =
      pendingUpdate.releaseNotes.length > 0
        ? pendingUpdate.releaseNotes.slice(0, 2)
        : pendingUpdate.notesSummary
          ? [pendingUpdate.notesSummary]
          : ['多项交互顺手度打磨与体验优化'];
    const titleText = stagedReady ? `摸摸鱼 v${ver} 已就绪` : `发现新版本 v${ver}`;
    const pillText = stagedReady ? '2 秒重启' : '新版可用';
    const primaryLabel = stagedReady
      ? '2 秒重启更新'
      : directInstall
        ? '立即更新'
        : '前往更新';
    const subCopy =
      stagedReady && autoOnQuit
        ? '已后台准备妥当，也可先继续用，下次退出时自动升级'
        : '';

    updateCardHostEl.innerHTML = `
      <div class="cp-update-card" id="cp-update-value-card" data-kind="${stagedReady ? 'native-staged' : 'available'}">
        <div class="cp-update-card-head">
          <span class="cp-update-card-title-wrap">
            <span class="cp-update-card-dot" aria-hidden="true"></span>
            <strong class="cp-update-card-title">${esc(titleText)}</strong>
          </span>
          <span class="cp-update-card-pill">${esc(pillText)}</span>
        </div>
        <ul class="cp-update-card-list">
          ${highlights.map((line) => `<li>${esc(line)}</li>`).join('')}
        </ul>
        ${subCopy ? `<div class="cp-update-card-sub" id="cp-update-card-reassurance">${esc(subCopy)}</div>` : ''}
        <div class="cp-update-card-actions">
          <button type="button" class="cp-update-card-btn primary" id="btn-update-card-primary">${esc(primaryLabel)}</button>
          <button type="button" class="cp-update-card-btn ghost" id="btn-update-card-snooze">7 天后再提醒</button>
        </div>
      </div>
    `;
  }

  document.getElementById('btn-update-card-primary')?.addEventListener('click', () => {
    void triggerManualUpdateAction();
  });
  document.getElementById('btn-update-card-snooze')?.addEventListener('click', () => {
    const key = pendingUpdate?.latestVersion || pendingUpdate?.installPathIssue;
    if (key) {
      snoozeUpdateVersion(key);
    }
    renderHomeUpdateValueCard();
    showToast('已暂缓提醒，7 天后再轻声告诉你');
  });
}

function renderAutostartNudge(): void {
  if (!autostartNudgeEl) return;
  if (!FEATURE_FLAGS.autostartNudge) {
    document.body.classList.remove('has-autostart-nudge');
    autostartNudgeEl.classList.add('hidden');
    autostartNudgeEl.innerHTML = '';
    renderWeeklyFoldBar(false);
    return;
  }
  const isMainTabView =
    activeView === 'friends' || activeView === 'toolbox' || activeView === 'cats';
  const visible = isMainTabView && shouldShowAutostartNudge(Boolean(settings.autostart));
  document.body.classList.toggle('has-autostart-nudge', visible);
  if (!visible) {
    autostartNudgeEl.classList.add('hidden');
    autostartNudgeEl.innerHTML = '';
    renderWeeklyFoldBar(false);
    return;
  }
  autostartNudgeEl.classList.remove('hidden');
  autostartNudgeEl.innerHTML = `
    <span class="cp-as-left">
      <span class="cp-as-ic" aria-hidden="true">
        ${icon('sunrise', 16)}
      </span>
      <span>下次开机自动叫醒小猫？</span>
    </span>
    <span class="cp-as-right">
      <button type="button" class="cp-as-btn" id="btn-nudge-enable-autostart">开启</button>
      <button type="button" class="cp-as-close" id="btn-nudge-dismiss-autostart" title="不再提醒" aria-label="不再提醒">${icon('close', 16)}</button>
    </span>
  `;
  document.getElementById('btn-nudge-enable-autostart')?.addEventListener('click', () => {
    void applySettingsPatch({ autostart: true });
    dismissAutostartNudge();
    renderAutostartNudge();
    showToast('已开启开机自动叫醒小猫，随时可在设置里关闭');
  });
  document.getElementById('btn-nudge-dismiss-autostart')?.addEventListener('click', () => {
    dismissAutostartNudge();
    renderAutostartNudge();
  });
  renderWeeklyFoldBar(true);
}

async function exportWarmWeeklyReportPng(): Promise<Blob> {
  const now = resolvePanelNow();
  const activity = loadWeeklyCompanionActivity(now);
  const opsPack = getCachedOpsMoodPack();
  const meta = getBreedMeta(settings.catBreed);
  const allowedBreed =
    settings.catBreed === 'ragdoll' || settings.catBreed === 'calico' || settings.catBreed === 'black'
      ? settings.catBreed
      : 'ragdoll';
  return generateWeeklyReportBlob({
    cat: {
      breedId: allowedBreed,
      breedName: meta.name,
      petName: home?.profile.name || summary?.petName || meta.name,
      moodText: '桌角安静陪伴',
      collarColor: settings.collarColor,
      sunglasses: prog.equipped.sunglasses,
      headphones: prog.equipped.headphones,
      crown: prog.equipped.crown,
    },
    weeklyKeys: Math.max(0, prog.weekly.keys),
    weeklyPets: activity.petCount,
    weeklyInteractions: Math.max(0, prog.weekly.interactions),
    companionDays: Math.max(1, activity.activeDays.length),
    weekRangeLabel: formatWeekDateRange(now),
    headline: opsPack.weeklyCardTemplate.headline,
    subline: opsPack.weeklyCardTemplate.subline,
    stampText: opsPack.weeklyCardTemplate.stampText,
    totalScore: prog.score,
    unlockedCount: getUnlockedCount(prog),
    topPeerName: prog.weekly.topPeerName,
    siteUrl: 'https://momoyu.dianmm.site/square/',
  });
}

function renderWeeklyFoldBar(autostartVisible = false): void {
  if (!weeklyFoldEl) return;
  if (!FEATURE_FLAGS.weeklyFoldBar) {
    document.body.classList.remove('has-weekly-fold');
    weeklyFoldEl.classList.add('hidden');
    weeklyFoldEl.classList.remove('is-expanded');
    weeklyFoldEl.innerHTML = '';
    return;
  }
  const isMainTabView =
    activeView === 'friends' || activeView === 'toolbox' || activeView === 'cats';
  const now = resolvePanelNow();
  const visible =
    isMainTabView &&
    shouldRenderWeeklyFoldBar({
      now,
      quietMode: getQuietCatMode(),
      dismissedWeekKey: getDismissedWeeklyFoldKey(),
      autostartNudgeVisible: autostartVisible,
    });
  document.body.classList.toggle('has-weekly-fold', visible);
  if (!visible) {
    weeklyFoldEl.classList.add('hidden');
    weeklyFoldEl.classList.remove('is-expanded');
    weeklyFoldEl.innerHTML = '';
    return;
  }

  const activity = loadWeeklyCompanionActivity(now);
  const companionDays = Math.max(1, activity.activeDays.length);
  const opsPack = getCachedOpsMoodPack();
  weeklyFoldEl.classList.remove('hidden');
  weeklyFoldEl.classList.toggle('is-expanded', weeklyFoldExpanded);

  if (!weeklyFoldExpanded) {
    weeklyFoldEl.innerHTML = `
      <div class="cp-wf-bar" id="btn-wf-toggle-head">
        <span class="cp-wf-left">
          <span class="cp-wf-ic" aria-hidden="true">${WEEKLY_ENV_ICON}</span>
          <span class="cp-wf-title">本周暖纸周报已写好 · 陪你 ${companionDays} 天</span>
        </span>
        <span class="cp-wf-right">
          <button type="button" class="cp-wf-expand-btn" id="btn-wf-expand">展开 ▾</button>
          <button type="button" class="cp-wf-close-btn" id="btn-wf-dismiss" title="本周不再显示" aria-label="关闭本周周报">${icon('close', 16)}</button>
        </span>
      </div>
    `;
    document.getElementById('btn-wf-expand')?.addEventListener('click', (e) => {
      e.stopPropagation();
      weeklyFoldExpanded = true;
      renderWeeklyFoldBar(false);
    });
    document.getElementById('btn-wf-toggle-head')?.addEventListener('click', () => {
      weeklyFoldExpanded = true;
      renderWeeklyFoldBar(false);
    });
    document.getElementById('btn-wf-dismiss')?.addEventListener('click', (e) => {
      e.stopPropagation();
      dismissWeeklyFoldForCurrentWeek(now);
      weeklyFoldExpanded = false;
      renderWeeklyFoldBar(false);
    });
    return;
  }

  weeklyFoldEl.innerHTML = `
    <div class="cp-wf-expanded">
      <div class="cp-wf-exp-head">
        <span class="cp-wf-left">
          <span class="cp-wf-ic" aria-hidden="true">${WEEKLY_ENV_ICON}</span>
          <strong class="cp-wf-title">本周陪你上班暖纸周报</strong>
        </span>
        <button type="button" class="cp-wf-close-btn" id="btn-wf-dismiss" title="本周不再显示" aria-label="关闭本周周报">${icon('close', 16)}</button>
      </div>
      <div class="cp-wf-grid">
        <div class="cp-wf-stat"><span>本周敲键</span><strong>${Math.max(0, prog.weekly.keys).toLocaleString()} 次</strong></div>
        <div class="cp-wf-stat"><span>摸头呼噜</span><strong>${activity.petCount.toLocaleString()} 次</strong></div>
        <div class="cp-wf-stat"><span>搭子串门</span><strong>${Math.max(0, prog.weekly.interactions).toLocaleString()} 次</strong></div>
        <div class="cp-wf-stat"><span>陪伴天数</span><strong>${companionDays} 天</strong></div>
      </div>
      <div class="cp-wf-quote">${esc(opsPack.weeklyCardTemplate.subline)}</div>
      <div class="cp-wf-foot">
        <button type="button" class="cp-btn primary cp-wf-export-btn" id="btn-wf-export">导出 3:4 暖纸周报图</button>
        <button type="button" class="cp-link-btn" id="btn-wf-collapse">收起</button>
      </div>
    </div>
  `;

  document.getElementById('btn-wf-collapse')?.addEventListener('click', () => {
    weeklyFoldExpanded = false;
    renderWeeklyFoldBar(false);
  });
  document.getElementById('btn-wf-dismiss')?.addEventListener('click', () => {
    dismissWeeklyFoldForCurrentWeek(now);
    weeklyFoldExpanded = false;
    renderWeeklyFoldBar(false);
  });
  document.getElementById('btn-wf-export')?.addEventListener('click', async () => {
    const btn = document.getElementById('btn-wf-export') as HTMLButtonElement | null;
    if (btn) btn.disabled = true;
    try {
      const blob = await exportWarmWeeklyReportPng();
      const mode = await copyOrDownloadPoster(blob, `momoyu-weekly-${formatWeekDateRange(now).replace(/[^0-9]/g, '')}.png`);
      showToast(mode === 'copied' ? '暖纸周报图已复制到剪贴板，可直接粘贴晒图！' : '暖纸周报图已保存为 PNG！');
    } catch {
      showToast('导出周报图失败，请稍后重试', true);
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

async function syncTrustStripMetrics(): Promise<void> {
  if (!trustStripEl) return;
  if (!FEATURE_FLAGS.trustStrip) {
    trustStripEl.classList.add('hidden');
    return;
  }
  trustStripEl.classList.remove('hidden');
  try {
    const res = await invoke<{ memoryMb?: number }>('get_runtime_trust_metrics');
    if (res && typeof res.memoryMb === 'number' && res.memoryMb > 0) {
      trustStripEl.title = `当前本机常驻 ${res.memoryMb.toFixed(1)} MB · 本地静默陪伴 · 0 打扰 0 上传`;
    }
  } catch {
    // browser preview fallback keeps default clean tooltip
  }
}

function showToast(
  msg: string,
  isError = false,
  action?: { label: string; onClick: () => void; durationMs?: number },
): void {
  toastEl.classList.toggle('error', isError);
  if (action) {
    toastEl.innerHTML = `<span class="cp-toast-msg">${esc(msg)}</span><button type="button" class="cp-toast-action" id="btn-cp-toast-action">${esc(action.label)}</button>`;
    document.getElementById('btn-cp-toast-action')?.addEventListener('click', () => {
      if (toastTimer !== null) window.clearTimeout(toastTimer);
      toastEl.classList.add('hidden');
      action.onClick();
    });
  } else {
    toastEl.textContent = msg;
  }
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), action?.durationMs ?? 2400);
}

function broadcastProgression(): void {
  saveProgression(prog);
  void emit('momoyu-progression-updated', { at: Date.now() }).catch(() => {});
}

function getSelectedContact(): ContactCard | null {
  if (!selectedPeerId) return null;
  if (selectedPeerId === COACH_PEER_ID) {
    return {
      id: COACH_PEER_ID,
      name: '小橘官猫',
      breed: 'orange-tabby',
      mood: '新手陪练 · 随时接招',
      friend: true,
      todayInteractions: prog.peerScores[COACH_PEER_ID] || 0,
    };
  }
  const found = home?.contacts.find((c) => c.id === selectedPeerId);
  if (found) return found;
  // Cold-start race guard: hydrate cached real peer name/breed passed by cat-head unread badge
  if (!home) {
    let cachedName = '';
    let cachedBreed = 'ragdoll';
    try {
      const raw = window.localStorage.getItem('momoyu_pending_room_peer_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { id?: string; name?: string; breed?: string };
        if (parsed?.id === selectedPeerId) {
          cachedName = parsed.name || '';
          cachedBreed = parsed.breed || 'ragdoll';
        }
      }
    } catch {}
    return {
      id: selectedPeerId,
      name: resolveFriendDisplayName(prog, selectedPeerId, cachedName || '工位搭子'),
      breed: cachedBreed,
      mood: '正在同步搭子消息…',
      friend: true,
    };
  }
  return null;
}

function getAllFriends(): ContactCard[] {
  return (home?.contacts ?? []).filter((c) => c.friend);
}

function getBodyPresetKey(): 'slim' | 'standard' | 'chubby' {
  const cur = loadSavedAgilityTuning();
  if (cur.slimFactor <= 0.80) return 'slim';
  if (cur.slimFactor >= 0.91) return 'chubby';
  return 'standard';
}

// Keep the current slider position responsive while serialising native full-object writes.
let settingsWrite = Promise.resolve();
let editSequence = 0;
function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  settings = { ...settings, ...patch };
  if (!isTauriDesktopEnv()) {
    renderChrome();
    return Promise.resolve();
  }
  const sequence = ++editSequence;
  settingsWrite = settingsWrite.then(async () => {
    try {
      const current = await invoke<AppSettings>('get_settings');
      const saved = await invoke<AppSettings>('update_settings', { patch: { ...current, ...patch } });
      if (sequence === editSequence) settings = saved;
    } catch (error) {
      if (sequence === editSequence) {
        settings = await invoke<AppSettings>('get_settings').catch(() => settings);
        renderView();
      }
      showToast(`未能保存设置 · ${String(error)}`, true);
    }
  });
  return settingsWrite;
}

const headerAvatarScope = new LiveCatAvatarScope();
const bodyAvatarScope = new LiveCatAvatarScope();
let cachedWardrobeState: WardrobeState | null = null;
let cachedPreviewSkins: CatSkinConfig[] = [];

function readPreviewWardrobeState(): { state: WardrobeState; extraSkins: CatSkinConfig[] } | null {
  try {
    const raw = window.localStorage.getItem('momoyu_wardrobe_preview_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WardrobeState> & { skins?: CatSkinConfig[] };
      return {
        state: {
          plazaBaseUrl: parsed.plazaBaseUrl || '',
          activeAccessories: normalizeLiveLoadout(parsed.activeAccessories),
          activeAssetSkinId: parsed.activeAssetSkinId ?? null,
          skinAccessories: parsed.skinAccessories,
          importedSkins: Array.isArray(parsed.importedSkins) ? parsed.importedSkins : [],
          importedAccessories: Array.isArray(parsed.importedAccessories) ? parsed.importedAccessories : [],
        },
        extraSkins: Array.isArray(parsed.skins) ? parsed.skins : [],
      };
    }
    const rawAcc = window.localStorage.getItem('momoyu_square_last_loadout_v1');
    if (rawAcc) {
      return {
        state: {
          plazaBaseUrl: '',
          activeAccessories: normalizeLiveLoadout(JSON.parse(rawAcc) as Partial<AccessoryLoadout>),
          importedSkins: [],
          importedAccessories: [],
        },
        extraSkins: [],
      };
    }
  } catch {}
  return null;
}

async function refreshWardrobeState(): Promise<void> {
  try {
    const state = await invoke<WardrobeState>('get_wardrobe_state');
    if (state) {
      cachedWardrobeState = {
        ...state,
        activeAccessories: normalizeLiveLoadout(state.activeAccessories),
      };
      return;
    }
  } catch {
    // Browser preview fallback
  }
  const preview = readPreviewWardrobeState();
  if (preview) {
    cachedWardrobeState = preview.state;
    cachedPreviewSkins = preview.extraSkins;
  }
}

function getEffectiveMyLoadout(): AccessoryLoadout {
  const skinSpecific = cachedWardrobeState?.skinAccessories?.[settings.catBreed];
  const base = normalizeLiveLoadout(skinSpecific ?? cachedWardrobeState?.activeAccessories);
  if (prog.equipped.sunglasses && !base.face) {
    base.face = 'sunglasses';
  }
  if (prog.equipped.headphones) {
    base.headset = true;
  }
  if (prog.equipped.crown && !base.headTop) {
    base.headTop = 'crown';
  }
  return base;
}

function getEffectiveCustomSkins(): readonly CatSkinConfig[] {
  const fromImported = (cachedWardrobeState?.importedSkins ?? [])
    .map((entry) => entry?.skin)
    .filter((s): s is CatSkinConfig => Boolean(s));
  return [...cachedPreviewSkins, ...fromImported];
}

function resolveCompanionAvatarOptions(ctx: HydrateAvatarContext): Partial<LiveCatAvatarOptions> {
  const groupOverride = groupChatCtrl.resolveAvatarOptions(ctx);
  if (groupOverride) {
    return { ...groupOverride, framing: 'portrait' };
  }
  const customSkins = getEffectiveCustomSkins();
  if (ctx.syncMine) {
    return {
      customSkins,
      loadout: getEffectiveMyLoadout(),
      framing: 'portrait',
    };
  }
  return {
    customSkins: isCustomCatId(ctx.breedId) ? customSkins : undefined,
    loadout: createEmptyLoadout(),
    framing: 'portrait',
  };
}

function renderChrome(): void {
  headerAvatarScope.disposeAll();
  headerSwatch.innerHTML = renderCatPortraitSvg(settings.catBreed, 26, settings.collarColor || 'none', {
    syncMine: true,
  });
  headerTitle.textContent = '摸摸鱼';
  const myCatDisplayName = (
    home?.profile.name ||
    summary?.petName ||
    getBreedMeta(settings.catBreed).name ||
    '奶盖'
  ).trim();
  const activeTryOn = loadSquareTryOnState();
  if (headerCatPill) {
    headerCatPill.textContent = activeTryOn ? '试穿中' : myCatDisplayName;
    headerCatPill.classList.toggle('is-tryon', Boolean(activeTryOn));
  }
  const authoritativeDnd = home?.profile.dnd ?? summary?.dnd;
  if (typeof authoritativeDnd === 'boolean') {
    localDndFallback = authoritativeDnd;
    try {
      const want = authoritativeDnd ? '1' : '0';
      if (window.localStorage.getItem('momoyu_social_dnd') !== want) {
        window.localStorage.setItem('momoyu_social_dnd', want);
      }
    } catch {}
  }
  const dndOn = Boolean(authoritativeDnd ?? localDndFallback);
  if (FEATURE_FLAGS.headerStatusLine) {
    headerStatus.classList.remove('hidden');
    if (dndOn) {
      headerStatus.textContent = '免打扰 · 已暂停桌面来访弹窗';
    } else if (home?.profile.id || summary?.petId) {
      const id = home?.profile.id || summary?.petId || '';
      headerStatus.textContent = `ID ${id} · 双击猫可唤出`;
    } else if (!homeHydrated) {
      headerStatus.textContent = '正在同步工位搭子…';
    } else {
      headerStatus.textContent = '单机陪伴中 · 联网即串门';
    }
  } else {
    headerStatus.classList.add('hidden');
    headerStatus.textContent = '';
  }

  if (tryonStripEl && tryonTextEl) {
    const showGlobalTryOn = Boolean(activeTryOn && activeView !== 'square');
    tryonStripEl.classList.toggle('hidden', !showGlobalTryOn);
    if (showGlobalTryOn && activeTryOn) {
      tryonTextEl.textContent = `正在试穿「${activeTryOn.activeCardName}」同款`;
    }
  }

  if (btnPin) {
    btnPin.classList.toggle('hidden', !FEATURE_FLAGS.headerPinButton);
    if (FEATURE_FLAGS.headerPinButton) {
      btnPin.innerHTML = HEADER_PIN_ICON;
      btnPin.title = companionPinned ? '已置顶（点击取消置顶，切到其他应用时退回后台）' : '置顶窗口（默认切到其他应用自动退回后台）';
      btnPin.setAttribute('aria-pressed', String(companionPinned));
      btnPin.classList.toggle('soft-active', companionPinned);
    }
  }
  if (trustStripEl) {
    trustStripEl.classList.toggle('hidden', !FEATURE_FLAGS.trustStrip);
  }
  btnDnd.innerHTML = dndOn ? ATELIER_ICONS.bellOff : ATELIER_ICONS.bell;
  btnDnd.title = dndOn ? '免打扰已开启（点击恢复桌面来访）' : '开启免打扰（暂停桌面来访弹窗）';
  btnDnd.setAttribute('aria-pressed', String(dndOn));
  btnDnd.classList.toggle('dnd-on', dndOn);
  btnSettings.innerHTML = ATELIER_ICONS.gear;
  btnSettings.classList.toggle('soft-active', activeView === 'settings');
  btnClose.innerHTML = ATELIER_ICONS.close;

  const unreadBadgeCount =
    (home?.requests.length ?? 0) +
    (summary?.unreadCount ?? 0) +
    prog.missedVisits.length +
    groupChatCtrl.getUnreadBadgeCount();
  const unreadBadgeText = unreadBadgeCount > 99 ? '99+' : String(unreadBadgeCount);
  tabFriendsBtn.innerHTML = `${icon('chat')}<span>搭子</span>${unreadBadgeCount > 0 ? `<span class="cp-tab-dot">${unreadBadgeText}</span>` : ''}`;
  tabToolboxBtn.innerHTML = `${ATELIER_ICONS.toolbox}<span>百宝箱</span>`;
  tabCatsBtn.innerHTML = `${ATELIER_ICONS.cat}<span>我的猫</span>`;
  const domain = activeView === 'settings' ? 'settings'
    : activeView === 'cats' || activeView === 'stamps' ? 'cats'
    : activeView === 'toolbox' || activeView === 'square' || activeView === 'cursor' || activeView === 'plugin' ? 'toolbox'
    : 'friends';
  const isPushedSubview =
    activeView === 'settings' ||
    activeView === 'square' ||
    activeView === 'cursor' ||
    activeView === 'plugin' ||
    activeView === 'add' ||
    activeView === 'stamps' ||
    activeView === 'room' ||
    activeView === 'group-room';
  shellEl.classList.toggle('is-subview', isPushedSubview);
  // Measure after the compact header is revealed. Measuring a hidden
  // portrait otherwise falls back to the 420×440 desktop canvas.
  if (!isPushedSubview || wideLayout()) {
    headerAvatarScope.hydrate(headerSwatch, resolveCompanionAvatarOptions);
  }
  tabsNav.dataset.active = domain;
  bodyEl.dataset.view = activeView;
  btnSettings.setAttribute('aria-pressed', String(activeView === 'settings'));
  bodyEl.setAttribute('aria-labelledby', domain === 'settings' ? 'btn-header-settings' : 'tab-btn-' + domain);
  for (const tab of [tabFriendsBtn, tabCatsBtn, tabToolboxBtn]) {
    const selected = tab.dataset.tab === domain;
    tab.classList.toggle('active', selected);
    tab.setAttribute('aria-selected', String(selected));
    tab.setAttribute('aria-controls', 'cp-body');
    tab.tabIndex = selected || (domain === 'settings' && tab === tabFriendsBtn) ? 0 : -1;
  }
  tabToolboxBtn.classList.toggle('hidden', !FEATURE_FLAGS.toolboxTab);
  tabsNav.classList.toggle('cp-tabs-2', !FEATURE_FLAGS.toolboxTab);
  bodyEl.classList.toggle('room-mode', activeView === 'room' || activeView === 'group-room');
  bodyEl.classList.toggle('square-mode', activeView === 'square');
  bodyEl.classList.toggle('toolbox-mode', activeView === 'toolbox');
  bodyEl.classList.toggle('cats-mode', activeView === 'cats');
  bodyEl.classList.toggle('settings-mode', activeView === 'settings');
  if (activeView !== 'friends') bodyEl.classList.remove('friends-split-mode');
  bodyEl.classList.toggle('is-sub-body', isPushedSubview);

  const ctrl = deriveUpdateControlState({
    busy: updateBusyMode,
    hotStatus,
    pendingUpdate,
    contentPack: hotContentPack,
    feedback: updateFeedback,
    enabledPluginCount: getVisibleEnabledPluginIds(pluginSnapshot.enabled).length,
    autoUpdateOnQuit: settings.autoUpdateOnQuit !== false,
  });

  renderHomeUpdateValueCard();

  if (panelFootEl && footStatusEl && footHotkeyEl) {
    panelFootEl.classList.toggle('hidden', isPushedSubview && !wideLayout());
    const scalePct = scaleToSliderPct(settings.scale ?? DEFAULT_PET_SCALE);
    const moodText = dndOn || settings.soundMuted ? '静音陪伴' : '在线';
    footStatusEl.textContent = formatDisplayModeFooterStatus({
      mode: desktopDisplayMode,
      cursorActive: isCatCursorRunning(),
      catName: myCatDisplayName,
      moodText,
      scalePct,
    });
    const hotkeyText = formatShortcutDisplay(settings.bossHotkey, 'Ctrl+Shift+H');
    const showCornerUpdate = !isPushedSubview && ctrl.cornerVisible;
    footHotkeyEl.classList.toggle('hidden', showCornerUpdate);
    footHotkeyEl.innerHTML = hotkeyText === '已关闭'
      ? ''
      : `<kbd>${esc(hotkeyText)}</kbd><span>隐藏或恢复</span>`;
    if (btnHomeUpdateCorner) {
      btnHomeUpdateCorner.classList.toggle('hidden', !showCornerUpdate);
      btnHomeUpdateCorner.disabled = ctrl.disabled;
      btnHomeUpdateCorner.dataset.tone = ctrl.cornerTone;
      btnHomeUpdateCorner.dataset.action = ctrl.action;
      btnHomeUpdateCorner.dataset.busy = updateBusyMode;
      btnHomeUpdateCorner.title = ctrl.cornerTitle || ctrl.feedbackText;
      btnHomeUpdateCorner.setAttribute('aria-label', ctrl.cornerTitle || ctrl.cornerLabel);
      btnHomeUpdateCorner.innerHTML = showCornerUpdate
        ? `<span class="cp-foot-update-dot" aria-hidden="true"></span><span class="cp-foot-update-label">${esc(ctrl.cornerLabel)}</span>`
        : '';
    }
  }

  btnSettings.classList.toggle('has-badge', ctrl.highlight);
  btnSettings.title = ctrl.highlight ? '设置 · 有可用更新' : '设置';
  syncConversationLayout();
}

const previewRoomMessagesByPeer = new Map<string, ChatMessage[]>();
const roomDrafts = new Map<string, string>();
const conversationList = new ConversationList(document.getElementById('cp-conversations')!);
const workspace = document.getElementById('cp-workspace')!;
const resetChat = document.getElementById('btn-chat-reset') as HTMLButtonElement;
const sizeChat = document.getElementById('btn-chat-size') as HTMLButtonElement;
const wideLayout = () => window.innerWidth >= 620;
let chatAppearance = loadChatAppearance();
let historySequence = 0;

function isTauriDesktopEnv(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function maskChatNames(): boolean {
  return chatAppearance.style !== 'regular' && chatAppearance.maskNames;
}

function chatName(contact: ContactCard): string {
  return chatDisplayName(contact.id, resolveFriendDisplayName(prog, contact.id, contact.name), 'dm', maskChatNames());
}

function syncNativeWindowTheme(): void {
  if (!isTauriDesktopEnv()) return;
  const isDark = document.documentElement.dataset.momoyuDark === '1';
  void getCurrentWindow().setTheme(isDark ? 'dark' : 'light').catch(() => {});
}

let autoDayNightCtrl: AutoDayNightController | null = null;
let autoDayNightBatchDepth = 0;
let autoDayNightNeedsRender = false;
let qaMockNowDate: Date | null = null;
let qaMockSystemDark: boolean | null = null;
const pendingDmImages = new Map<string, PendingPastedImage>();
let activeDmRenderPeerId = '';

function requestAutoDayNightRender(): void {
  if (autoDayNightBatchDepth > 0) {
    autoDayNightNeedsRender = true;
    return;
  }
  renderView();
}

function applyAutoManagedTheme(theme: 'seaside' | 'starlight'): void {
  saveAndBroadcastAppleTheme(theme);
  syncNativeWindowTheme();
  requestAutoDayNightRender();
}

function switchThemePreference(theme: AppleThemePreference): void {
  autoDayNightCtrl?.disableIfActive();
  saveAndBroadcastAppleTheme(theme);
  syncNativeWindowTheme();
  renderView();
}

function changeChatAppearance(patch: Partial<ChatAppearance>): void {
  chatAppearance = { ...chatAppearance, ...patch };
  saveChatAppearance(chatAppearance);
  renderView();
}

resetChat.addEventListener('click', () => {
  autoDayNightCtrl?.disableIfActive();
  saveAndBroadcastAppleTheme('light');
  syncNativeWindowTheme();
  changeChatAppearance({ style: 'regular' });
});

// CSS breakpoints follow page zoom. The window toggle follows native points:
// 720 pt at 200% is still an expanded window with a 360 CSS px layout.
let panelScale = window.devicePixelRatio || 1;
function expandedPanel(): boolean {
  return window.innerWidth * window.devicePixelRatio / panelScale >= 620;
}

function syncPanelSizeButton(): void {
  const expanded = expandedPanel();
  sizeChat.title = expanded ? '收回紧凑窗口 (344px)' : '展开双栏宽屏 (720px)';
  sizeChat.setAttribute('aria-label', sizeChat.title);
  sizeChat.setAttribute('aria-pressed', String(expanded));
  sizeChat.classList.toggle('soft-active', expanded);
}

if (isTauriDesktopEnv()) {
  const win = getCurrentWindow();
  const applyScale = (factor: number) => {
    if (Number.isFinite(factor) && factor > 0) {
      panelScale = factor;
      syncPanelSizeButton();
    }
  };
  void win.scaleFactor().then(applyScale).catch(() => {});
  void win.onScaleChanged(({ payload }) => applyScale(payload.scaleFactor)).catch(() => {});
}

sizeChat.addEventListener('click', async () => {
  if (!isTauriDesktopEnv()) return;
  try {
    const win = getCurrentWindow();
    const goingWide = !expandedPanel();
    const target = goingWide
      ? new LogicalSize(Math.min(screen.availWidth - 32, 720), Math.min(screen.availHeight - 32, 576))
      : new LogicalSize(344, 576);
    await win.setSize(target);
    if (goingWide && activeView !== 'friends' && activeView !== 'room' && activeView !== 'group-room') {
      activeView = 'friends';
      renderView();
    }
  } catch {
    showToast('可拖动面板边缘调整宽度', true);
  }
});

function syncConversationLayout(): void {
  const room = activeView === 'room' || activeView === 'group-room';
  const inChat = activeView === 'friends' || room;
  if (inChat) workspace.dataset.chatStyle = chatAppearance.style;
  else delete workspace.dataset.chatStyle;
  workspace.classList.toggle('chat-room', room);
  resetChat.hidden = !inChat || chatAppearance.style === 'regular';
  sizeChat.hidden = !isTauriDesktopEnv();
  if (!sizeChat.hidden) {
    syncPanelSizeButton();
    sizeChat.innerHTML = icon('panel', 15);
  }
  if (!room || !wideLayout()) {
    conversationList.hide();
    return;
  }
  const contacts: Conversation[] = getAllFriends().map(c => {
    const selected = activeView === 'room' && c.id === selectedPeerId;
    const messages = selected ? roomMessages : previewRoomMessagesByPeer.get(c.id);
    const last = messages?.[messages.length - 1];
    const preview = last && (last.kind === 'text' || last.kind === 'whisper')
      ? formatChatImageSummary(stripCoopWireMarker(getReadableStickerFallbackText(last.kind, last.body)))
      : c.mood || (c.dnd ? '免打扰' : '点击聊天');
    return {
      id: c.id, breed: c.breed, title: chatName(c), selected, preview,
      unread: c.muted ? 0 : (c.unread || 0) + getMissedVisitsForPeer(c.id).length,
    };
  });
  for (const group of groupChatCtrl.getGroups()) {
    contacts.push({
      id: group.id, title: groupChatCtrl.getDisplayName(group),
      selected: activeView === 'group-room' && group.id === groupChatCtrl.getActiveGroupId(),
      preview: groupChatCtrl.getMessagePreview(group), group, unread: group.muted ? 0 : group.unreadCount,
    });
  }
  conversationList.show(
    contacts,
    item => {
      if (item.group) void groupChatCtrl.openGroupRoom(item.id);
      else openFriendRoom(item.id);
    },
    () => {
      activeView = 'add';
      renderView();
    },
  );
}

const CANCEL_RENAME = `<button type="button" class="cp-remark-btn" id="btn-remark-cancel" title="取消修改" aria-label="取消修改">${icon('close')}</button>`;

function cancelRename(): void {
  editingAliasPeerId = null;
  editingMyName = false;
  renderView();
}

function openFriendRoom(peerId: string): void {
  if (!peerId) return;
  editingAliasPeerId = null;

  if (selectedPeerId !== peerId) roomMessages = [];
  selectedPeerId = peerId;
  dismissedMissedPeerIds.delete(peerId);
  activeView = 'room';
  void loadRoomMessages(peerId);
  renderView();
}

function togglePinAction(): void {
  const next = !companionPinned;
  companionPinned = next;
  renderChrome();
  void invoke('set_companion_pinned', { pinned: next }).catch(() => {});
  applySubwindowAlwaysOnTop(next);
  showToast(next ? '已置顶窗口' : '已取消置顶');
}

function toggleDndAction(): void {
  const nextDnd = !Boolean(home?.profile.dnd ?? summary?.dnd ?? localDndFallback);
  localDndFallback = nextDnd;
  try {
    localStorage.setItem('momoyu_social_dnd', nextDnd ? '1' : '0');
  } catch {}
  if (home) home.profile.dnd = nextDnd;
  if (summary) summary.dnd = nextDnd;
  trackEvent('dnd_toggle', { on: nextDnd });
  void emit('momoyu-social-dnd-changed', { dnd: nextDnd }).catch(() => {});
  void invoke('social_rpc', { operation: 'profile', payload: { dnd: nextDnd } }).catch(() => {});
  renderChrome();
  showToast(nextDnd ? '免打扰已开启，已暂停桌面来访弹窗' : '免打扰已关闭，恢复实时串门');
}

function closeCompanionWindowAction(): void {
  if (!isTauriDesktopEnv()) {
    if (window.opener && !window.opener.closed) window.close();
    else {
      const stage = new URL('./index.html', location.href);
      stage.searchParams.set('cat', settings.catBreed || 'ragdoll');
      stage.searchParams.set('mode', settings.renderMode === '3d' ? '3d' : '2d');
      stage.searchParams.set('theme', document.documentElement.dataset.momoyuTheme || 'light');
      window.location.assign(stage.href);
    }
    return;
  }
  void invoke('close_context_menu').catch(() => {
    void getCurrentWindow().hide().catch(() => {});
  });
}

function createPluginHost(pluginId: string): MomoyuPluginHost {
  return {
    pluginId,
    pet: {
      getContext: () => {
        const meta = getBreedMeta(settings.catBreed);
        const friends = getAllFriends();
        return {
          breed: settings.catBreed || 'ragdoll',
          breedName: meta.name,
          petName: home?.profile.name || summary?.petName || '摸摸鱼',
          petId: home?.profile.id || summary?.petId || '',
          collarColor: settings.collarColor || 'none',
          friendNames: friends.map((f) => resolveFriendDisplayName(prog, f.id, f.name)),
          friendPeers: friends.map((f) => ({
            id: f.id,
            name: resolveFriendDisplayName(prog, f.id, f.name),
            breed: f.breed || 'calico',
          })),
          soundMuted: Boolean(settings.soundMuted),
          isStorePackaged: Boolean(pluginSnapshot.isStorePackaged || hotStatus?.isStorePackaged),
        };
      },
      setPresence: (presence) => publishCatPresence(presence),
      setDesktopMail: (mail) => publishDesktopMail(mail),
      showToast: (msg, isError = false) => {
        if (!isError) workshopAction(pluginId, msg);
        showToast(msg, isError);
      },
      showDesktopNotice: async (text, durationMs = 4800) => {
        try {
          await emit(PLUGIN_DESKTOP_NOTICE_EVENT, { text, durationMs });
        } catch {}
      },
      playSound: (kind) => playWarmAtelierSound(kind, Boolean(settings.soundMuted)),
      awardPoints: (delta, reason) => {
        const safeDelta = Math.max(0, Math.min(20, Math.round(delta)));
        if (safeDelta <= 0) return;
        prog.score += safeDelta;
        broadcastProgression();

        // Track local-only savings (no office-tool gift box drops; shell boxes only drop from pure cat emotion triggers)
        if (pluginId === 'cat-image-studio') {
          recordToolboxSavingsOp('image', 1);
        } else if (pluginId === 'paper-pdf-workshop') {
          recordToolboxSavingsOp('pdf', 1);
        }
        markAutostartNudgeEligible();
        renderAutostartNudge();

        if (reason) {
          showToast(`${reason} · 互动值 +${safeDelta}`);
        }
      },
      copyOrDownloadBlob: (blob, filename) => copyOrDownloadPoster(blob, filename),
      renderCatPortrait: (breedId, size = 40, collarColor = 'none') =>
        renderCatPortraitSvg(breedId, size, collarColor),
      sendCoopPostcard: async (peerId, kind, payload) => {
        if (!peerId || peerId === '__coach__') return null;
        try {
          const peer = getAllFriends().find((f) => f.id === peerId);
          const res = await invoke<{ id?: string }>('social_rpc', {
            operation: 'send',
            payload: {
              petId: peerId,
              peerName: peer?.name || payload.toName || '工位搭子',
              peerBreed: peer?.breed || payload.toBreed || 'calico',
              kind,
              body: JSON.stringify(payload),
              clientId: newClientId(),
            },
          });
          return res ?? null;
        } catch (err) {
          console.warn('[momoyu] sendCoopPostcard failed:', err);
          return null;
        }
      },
      fetchCoopPostcards: async () => {
        const parsePayload = (raw: unknown): CoopTravelPostcardPayload | null => {
          if (typeof raw !== 'string') return null;
          try {
            const obj = JSON.parse(raw);
            if (obj && typeof obj === 'object' && typeof obj.city === 'string') {
              return obj as CoopTravelPostcardPayload;
            }
          } catch {}
          return null;
        };
        const myProfile = {
          id: home?.profile.id || summary?.petId || '',
          name: home?.profile.name || summary?.petName || '摸摸鱼',
          breed: settings.catBreed || 'ragdoll',
        };
        try {
          const res = await invoke<{ postcards?: Array<Record<string, unknown>> }>('social_rpc', {
            operation: 'travel_postcards',
            payload: { limit: 30 },
          });
          if (res && Array.isArray(res.postcards)) {
            const out: CloudTravelPostcardRecord[] = [];
            for (const row of res.postcards) {
              const payload = parsePayload(row.body);
              const kind = row.kind === 'travel_reply' ? 'travel_reply' : 'travel_postcard';
              if (!payload) continue;
              const fromObj = (row.from || {}) as Record<string, unknown>;
              const toObj = (row.to || {}) as Record<string, unknown>;
              out.push({
                id: String(row.id || ''),
                kind,
                mine: Boolean(row.mine),
                createdAt: String(row.createdAt || new Date().toISOString()),
                from: {
                  id: String(fromObj.id || ''),
                  name: resolveFriendDisplayName(prog, String(fromObj.id || ''), String(fromObj.name || payload.fromName || '搭子')),
                  breed: String(fromObj.breed || payload.fromBreed || 'calico'),
                },
                to: {
                  id: String(toObj.id || ''),
                  name: resolveFriendDisplayName(prog, String(toObj.id || ''), String(toObj.name || payload.toName || '搭子')),
                  breed: String(toObj.breed || payload.toBreed || 'ragdoll'),
                },
                payload,
              });
            }
            return out;
          }
        } catch {
          // Compatibility fallback for v0.5.0 native builds without `travel_postcards` RPC whitelist
        }
        const friends = getAllFriends();
        const collected: CloudTravelPostcardRecord[] = [];
        await Promise.all(
          friends.slice(0, 12).map(async (f) => {
            try {
              const hist = await invoke<{
                messages?: Array<{ id: string; kind: string; body: string; mine?: boolean; createdAt?: string }>;
              }>('social_rpc', {
                operation: 'history',
                payload: { petId: f.id },
              });
              const msgs = hist?.messages || [];
              const friendName = resolveFriendDisplayName(prog, f.id, f.name);
              for (const m of msgs) {
                if (m.kind !== 'travel_postcard' && m.kind !== 'travel_reply') continue;
                const payload = parsePayload(m.body);
                if (!payload) continue;
                collected.push({
                  id: String(m.id),
                  kind: m.kind,
                  mine: Boolean(m.mine),
                  createdAt: String(m.createdAt || new Date().toISOString()),
                  from: m.mine ? myProfile : { id: f.id, name: friendName, breed: f.breed || 'calico' },
                  to: m.mine ? { id: f.id, name: friendName, breed: f.breed || 'calico' } : myProfile,
                  payload,
                });
              }
            } catch {}
          }),
        );
        collected.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        return collected.slice(0, 30);
      },
    },
    storage: {
      load: <T,>(fallback: T) => loadPluginKv<T>(pluginId, fallback),
      save: <T,>(value: T) => savePluginKv<T>(pluginId, value),
    },
    content: {
      getPluginData: <T,>(fallback: T): T => {
        const fromMap = hotContentPack?.pluginData?.[pluginId];
        if (fromMap && typeof fromMap === 'object') {
          return fromMap as T;
        }
        // Backward-compat fallback for v0.4.1 content packs carrying legacy `travelDestinations`
        if (pluginId === 'travel-frog' && Array.isArray(hotContentPack?.travelDestinations) && hotContentPack.travelDestinations.length > 0) {
          return { destinations: hotContentPack.travelDestinations } as unknown as T;
        }
        return fallback;
      },
    },
    ui: {
      requestRerender: () => {
        if (activeView === 'friends' || activeView === 'toolbox' || (activeView === 'plugin' && activePluginId === pluginId)) {
          renderView();
        }
      },
      openPluginView: (id: string) => {
        activePluginId = id;
        activeView = 'plugin';
        renderView();
      },
      goBackToToolbox: () => {
        activeView = 'toolbox';
        renderView();
      },
    },
  };
}

async function handlePluginFault(pluginId: string, reason: string): Promise<void> {
  pluginRuntime.unload(pluginId);
  try {
    pluginSnapshot = await reportToolboxPluginFault(pluginId, reason);
  } catch {
    pluginSnapshot.faulted[pluginId] = reason;
  }
  showToast(`道具「${pluginId}」出现异常，已自动隔离保护桌面主猫`, true);
  if (activeView === 'plugin' && activePluginId === pluginId) {
    activeView = 'toolbox';
  }
  renderView();
}

function isPluginRolledOut(pluginId: string): boolean {
  if (pluginId === CURSOR_ID) return !!cursorScope();
  if (pluginId === 'desk-music-stage') {
    return isFeatureRolledOut('music_stage');
  }
  return true;
}

async function hydrateEnabledPlugins(): Promise<void> {
  for (const id of pluginSnapshot.enabled) {
    if (!isToolboxPluginVisible(id)) continue;
    if (!isPluginRolledOut(id)) continue;
    if (pluginSnapshot.faulted[id]) continue;
    await pluginRuntime.ensureLoaded(id, pluginSnapshot, handlePluginFault);
  }
}

const toolIcons = new Map<string, IconName>([
  ['cat-cursor', 'pointer'],
  ['music-stage', 'music'], ['money-drawer', 'wallet'], ['room-plan', 'home'],
  ['habit-rpg', 'paw'], ['receipt-paper', 'stamp'], ['card-layout', 'grid'],
  ['paw-image', 'camera'], ['paper-pdf', 'copy'], ['backpack', 'backpack'],
  ['timer', 'timer'], ['lamp', 'timer'], ['calendar', 'calendar'],
  ['moon', 'moon'], ['weather', 'sun'], ['lunch', 'bowl'], ['ai-companion', 'keyboard'],
]);

function stopSyncSession(completed: boolean): void {
  if (syncTimerId !== null) window.clearInterval(syncTimerId);
  if (syncPulseId !== null) window.clearInterval(syncPulseId);
  syncTimerId = null;
  syncPulseId = null;
  if (syncActive && completed) {
    const peer = getSelectedContact();
    const peerId = peer?.id || COACH_PEER_ID;
    const displayName = peer ? resolveFriendDisplayName(prog, peer.id, peer.name) : '工位搭子';
    const res = awardInteractionPoints(prog, { peerId, peerDisplayName: displayName, kind: 'sync_complete' });
    broadcastProgression();
    const solo = loadSoloRewards();
    recordCoTypingGiftInState(solo);
    saveSoloRewards(solo);
    playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
    showToast(
      FEATURE_FLAGS.catShellGrowthEntry
        ? `同频 60s 完成！双猫合击 ${syncCombo} 键，互动值 +${res.awarded}，额外攒入 1 枚双人海边贝壳`
        : `同频 60s 完成！双猫合击 ${syncCombo} 键，互动值 +${res.awarded}`,
    );
    if (res.newlyUnlocked.length > 0) {
      showToast(`恭喜解锁新成长奖励：${res.newlyUnlocked[0].title}！`);
    }
  }
  syncActive = false;
  renderView();
}

function startSyncSession(peer: ContactCard): void {
  stopSyncSession(false);
  syncActive = true;
  syncLeft = 60;
  syncCombo = 0;
  syncTimerId = window.setInterval(() => {
    syncLeft -= 1;
    const tEl = document.getElementById('cp-sync-left');
    if (tEl) tEl.textContent = `${syncLeft}s`;
    if (syncLeft <= 0) stopSyncSession(true);
  }, 1000);
  syncPulseId = window.setInterval(() => {
    if (!syncActive) return;
    syncCombo += 2;
    const cEl = document.getElementById('cp-sync-combo');
    if (cEl) cEl.textContent = String(syncCombo);
    void invoke('emit_friends_typing_tap').catch(() => {});
  }, 650);
  void emit('momoyu-social-outgoing', {
    kind: 'sync_typing',
    targetId: peer.id,
    targetName: resolveFriendDisplayName(prog, peer.id, peer.name),
    targetBreed: peer.breed || 'calico',
    myBreed: settings.catBreed,
  }).catch(() => {});
  renderView();
}

const MOCK_PREVIEW_PEER_ID = '__mock_huajuan__';
let deskPrefsDetailsOpen = false;

function dispatchHostBridgeEvent(eventName: string, detail: unknown): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      if (typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent(eventName, { detail }));
      }
    } catch {}
  }
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    void emit(eventName, detail).catch(() => {});
  }
}

async function captureCompanionDualPolaroid(opts: {
  guestName: string;
  guestBreed: string;
  pose: 'side_by_side' | 'cat_stack';
  moodLabel?: string;
}): Promise<void> {
  try {
    const hostBreed = settings.catBreed || 'ragdoll';
    const hostMeta = getBreedMeta(hostBreed);
    const hostName = prog.equipped.collarTagText?.trim() || home?.profile?.name || hostMeta.name || '我的小猫';
    const theme = document.documentElement.dataset.momoyuTheme === 'seaside' ? 'seaside' : 'warm';
    const { exportDualCatPolaroidPng } = await import('./social/dualPolaroid');
    const res = await exportDualCatPolaroidPng({
      host: {
        breedId: hostBreed,
        name: hostName,
        loadout: cachedWardrobeState?.activeAccessories ?? null,
      },
      guest: {
        breedId: opts.guestBreed || 'calico',
        name: opts.guestName || '工位搭子',
      },
      theme,
      pose: opts.pose,
      moodLabel: opts.moodLabel,
      action: 'save',
    });
    if (res.ok) {
      showToast(res.mode === 'tauri_save' ? '双猫拍立得合影已保存！' : '双猫拍立得合影已生成！');
    }
  } catch {
    showToast('生成双猫拍立得失败，请稍后再试', true);
  }
}

async function sendAction(
  peer: ContactCard,
  kind: string,
  body = '',
  opts: { pendingImage?: PendingPastedImage | null; captionDraft?: string } = {},
): Promise<boolean> {
  const displayName = resolveFriendDisplayName(prog, peer.id, peer.name);
  const res = awardInteractionPoints(prog, {
    peerId: peer.id,
    peerDisplayName: displayName,
    kind: 'normal',
  });
  broadcastProgression();

  // For real friends, Rust social_rpc emits momoyu-social-outgoing immediately
  if (peer.id === COACH_PEER_ID) {
    void emit('momoyu-social-outgoing', {
      kind,
      targetId: peer.id,
      targetName: displayName,
      targetBreed: peer.breed || 'orange-tabby',
      myBreed: settings.catBreed,
      body,
    }).catch(() => {});
  }

  if (res.newlyUnlocked.length > 0) {
    playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
    showToast(`恭喜解锁新成长奖励：${res.newlyUnlocked[0].title}！`);
  }
  trackEvent('friend_send', { kind, isCoach: peer.id === COACH_PEER_ID });

  if (kind === 'sync_typing') {
    startSyncSession(peer);
  }
  if (
    kind === 'pomodoro' &&
    (!isToolboxPluginVisible('focus-timer') || !pluginSnapshot.enabled.includes('focus-timer'))
  ) {
    showToast('提示：去「百宝箱」领个番茄喝水钟，可开启完整倒计时与喝水打卡～');
  }

  // Official Starter Coach Cat runs locally with playful instant reply!
  if (peer.id === COACH_PEER_ID) {
    const sentSticker = decodeStickerMessage(kind, body);
    const labelMap: Record<string, string> = {
      peek: '派自家小猫去「小橘官猫」屏边探头 · 已送达 ✓',
      mischief: '派自家小猫钻上「小橘官猫」键盘捣蛋 · 已送达 ✓',
      offer: '叼了一根小鱼干送给「小橘官猫」贴贴 · 已送达 ✓',
      sync_typing: '和小橘官猫开启 60s 同频狂打 ✓',
      coffee: '给小橘官猫递了一杯冰美式续命 ✓',
      fireworks: '和小橘官猫同屏放暖金烟花 ✓',
      pomodoro: '和小橘官猫开启 25m 番茄专注 ✓',
    };
    const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (opts.pendingImage) {
      saveLocalChatImageAttachment(makeReactionMessageKey('dm', peer.id, msgId), opts.pendingImage);
    }
    if (sentSticker) {
      freshStickerMsgIds.add(msgId);
      window.setTimeout(() => freshStickerMsgIds.delete(msgId), 650);
    }
    coachMessages.push({
      id: msgId,
      mine: true,
      kind: kind === 'whisper' ? 'whisper' : kind,
      body: kind === 'whisper' ? body : labelMap[kind] || '已发送串门互动 ✓',
      createdAt: '',
    });
    renderView();
    if (sentSticker) {
      // Coach playfully replies with an official sticker & triggers guest morph on desktop!
      const replyMeta = pickCoachReplySticker(sentSticker.id);
      const replyWire = encodeStickerWireMessage(replyMeta);
      window.setTimeout(() => {
        const replyId = `m_${Date.now()}_coach`;
        freshStickerMsgIds.add(replyId);
        window.setTimeout(() => freshStickerMsgIds.delete(replyId), 650);
        coachMessages.push({
          id: replyId,
          mine: false,
          kind: replyWire.kind,
          body: replyWire.body,
          createdAt: '',
        });
        if ((activeView === 'room' || (activeView === 'friends' && wideLayout())) && selectedPeerId === COACH_PEER_ID) {
          renderView();
        }
        void emit('momoyu-preview-friend-visit', {
          kind: replyWire.kind,
          sender: '小橘官猫',
          senderId: COACH_PEER_ID,
          breed: 'orange-tabby',
          body: replyWire.body,
          preview: false,
        }).catch(() => {});
      }, 1900);
      return true;
    }
    // Coach playfully visits back after 1.6s so user immediately experiences direct-click bonk!
    window.setTimeout(() => {
      void emit('momoyu-preview-friend-visit', {
        kind: kind === 'offer' ? 'offer' : 'mischief',
        sender: '小橘官猫',
        senderId: COACH_PEER_ID,
        breed: 'orange-tabby',
        preview: false,
      }).catch(() => {});
    }, 1600);
    return true;
  }

  if (peer.id === MOCK_PREVIEW_PEER_ID || !isTauriDesktopEnv()) {
    const baseList = previewRoomMessagesByPeer.get(peer.id) ?? [...roomMessages];
    const msgId = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (opts.pendingImage) {
      saveLocalChatImageAttachment(makeReactionMessageKey('dm', peer.id, msgId), opts.pendingImage);
    }
    if (decodeStickerMessage(kind, body)) {
      freshStickerMsgIds.add(msgId);
      window.setTimeout(() => freshStickerMsgIds.delete(msgId), 650);
    }
    const nextMsg: ChatMessage = {
      id: msgId,
      mine: true,
      kind,
      body,
      createdAt: '',
    };
    const nextList = [...baseList, nextMsg];
    previewRoomMessagesByPeer.set(peer.id, nextList);
    if (selectedPeerId === peer.id) {
      roomMessages = nextList;
    }
    renderView();
    if (kind !== 'whisper' && kind !== 'text' && kind !== 'sticker') showToast('已在本地预览互动');
    return true;
  }

  try {
    const sendRes = await invoke<{ id?: string; message?: { id?: string } }>('social_rpc', {
      operation: 'send',
      payload: {
        petId: peer.id,
        peerName: displayName,
        peerBreed: peer.breed || 'calico',
        kind,
        body,
        clientId: newClientId(),
      },
    });
    const sentId = sendRes?.id || sendRes?.message?.id || '';
    if (opts.pendingImage && sentId) {
      saveLocalChatImageAttachment(makeReactionMessageKey('dm', peer.id, sentId), opts.pendingImage);
    }
    if ((activeView === 'room' || (activeView === 'friends' && wideLayout())) && selectedPeerId === peer.id) {
      await loadRoomMessages(peer.id);
      if (opts.pendingImage && !sentId) {
        const latestMine = [...roomMessages]
          .reverse()
          .find((m) => m.mine && m.body === body && m.id);
        if (latestMine?.id) {
          saveLocalChatImageAttachment(makeReactionMessageKey('dm', peer.id, latestMine.id), opts.pendingImage);
          renderView();
        }
      }
    }
    if (opts.pendingImage) {
      showToast(DM_IMAGE_LOCAL_NOTICE);
    }
    return true;
  } catch (err) {
    // Restore failed text draft and pending pasted image cleanly across both narrow & split DM composers.
    const restoreImg = opts.pendingImage ?? null;
    if (restoreImg && !pendingDmImages.has(peer.id)) {
      pendingDmImages.set(peer.id, restoreImg);
    }
    const decodedFailedImg = decodeChatImageMessage(body);
    const restoreText = restoreImg
      ? (opts.captionDraft ?? '')
      : (decodedFailedImg ? decodedFailedImg.caption : body);
    if (kind === 'whisper' && restoreText && !roomDrafts.has(peer.id)) {
      roomDrafts.set(peer.id, restoreText);
      const narrowComposer = document.querySelector<HTMLTextAreaElement>('#cp-whisper-input');
      if (narrowComposer?.dataset.peer === peer.id && !narrowComposer.value) {
        narrowComposer.value = restoreText;
        const send = document.querySelector<HTMLButtonElement>('#btn-room-send');
        if (send) send.disabled = false;
      }
      const splitComposer = document.querySelector<HTMLTextAreaElement>('#cp-split-input');
      if (splitComposer && selectedPeerId === peer.id && !splitComposer.value) {
        splitComposer.value = restoreText;
        const send = document.querySelector<HTMLButtonElement>('#btn-split-send');
        if (send) send.disabled = false;
      }
    }
    if (restoreImg && (activeView === 'room' || (activeView === 'friends' && wideLayout()))) {
      renderView();
    }
    showToast(`发送失败：${String(err)}`, true);
    return false;
  }
}

async function loadRoomMessages(peerId: string): Promise<void> {
  const sequence = ++historySequence;
  if (peerId === COACH_PEER_ID) return;
  if (!isTauriDesktopEnv()) {
    roomMessages = [...(previewRoomMessagesByPeer.get(peerId) ?? [])];
    return;
  }
  try {
    const res = await invoke<{ messages?: ChatMessage[] }>('social_rpc', {
      operation: 'history',
      payload: { petId: peerId },
    });
    const inActiveChatView = activeView === 'room' || (activeView === 'friends' && wideLayout());
    if (sequence !== historySequence || selectedPeerId !== peerId || !inActiveChatView) return;
    roomMessages = Array.isArray(res?.messages) ? res.messages : [];
    splitLoadedPeerId = peerId;
    const latest = roomMessages[roomMessages.length - 1];
    if (latest?.id) {
      void invoke('social_rpc', { operation: 'read', payload: { petId: peerId, through: latest.id } }).catch(() => {});
    }
    renderView();
  } catch {
    // ignore transient network error
  }
}

async function refreshHome(force = false): Promise<void> {
  if (refreshingHome) return;
  const now = Date.now();
  if (!force && now - lastHomeFetchAt < 4500) return;
  refreshingHome = true;
  lastHomeFetchAt = now;
  try {
    const data = await invoke<HomePayload>('social_rpc', { operation: 'home', payload: {} });
    if (data && data.profile) {
      home = data;
      homeHydrated = true;
      if (data.profile.id) syncRolloutPetId(data.profile.id);
      saveCachedHomeSnapshot(data);
      if (data.groupAuth) {
        groupApi.setAuthTicket(data.groupAuth);
        void groupChatCtrl.refreshGroups();
        groupChatCtrl.startRealtimeLoop();
      }
      const realFriends = getAllFriends().length;
      const rec = recordFriendCount(prog, realFriends);
      if (rec.newlyUnlocked.length > 0) {
        broadcastProgression();
        playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
        showToast(`好友达标解锁：${rec.newlyUnlocked[0].title}！`);
      }
      renderView();
    }
  } catch {
    // offline or not signed in yet
  } finally {
    homeHydrated = true;
    refreshingHome = false;
  }
}

async function connectIfNeeded(): Promise<void> {
  try {
    const [statusRes, rustCachedHome] = await Promise.all([
      invoke<SocialSummary>('social_status').catch(() => null),
      !home ? invoke<HomePayload | null>('social_cached_home').catch(() => null) : Promise.resolve(null),
    ]);
    if (statusRes) {
      summary = statusRes;
      if (statusRes.petId) syncRolloutPetId(statusRes.petId);
    }
    if (!home && rustCachedHome && rustCachedHome.profile && Array.isArray(rustCachedHome.contacts)) {
      home = rustCachedHome;
      homeHydrated = true;
      if (rustCachedHome.profile.id) syncRolloutPetId(rustCachedHome.profile.id);
      saveCachedHomeSnapshot(rustCachedHome);
      renderView();
    }
    if (!summary?.signedIn) {
      await invoke('social_connect', { initialName: null });
      summary = await invoke<SocialSummary>('social_status');
      if (summary?.petId) syncRolloutPetId(summary.petId);
    }
    await refreshHome(true);
  } catch {
    homeHydrated = true;
    renderView();
  }
}

function renderFriendsHub(): void {
  const realFriends = getAllFriends();
  const realFriendIdSet = new Set(realFriends.map((f) => f.id));
  const { incoming: incomingRequests, outgoing: outgoingRequests } = partitionFriendRequests(
    home?.requests,
    realFriendIdSet,
  );
  const isInitialLoading = !homeHydrated && realFriends.length === 0;
  const showCoach =
    FEATURE_FLAGS.friendsCoachCat && !isInitialLoading && realFriends.length === 0 && !prog.coachHidden;
  const displayList: ContactCard[] = showCoach
    ? [
        {
          id: COACH_PEER_ID,
          name: '小橘官猫',
          breed: 'orange-tabby',
          mood: '新手陪练 · 点进聊天框试试抢键捣蛋',
          friend: true,
          todayInteractions: prog.peerScores[COACH_PEER_ID] || 0,
        },
      ]
    : realFriends;

  const pendingTok = summary?.pendingInvite || '';

  const masked = maskChatNames();
  if (pendingTok && pendingTok !== previewingInviteToken && pendingInvitePreview?.token !== pendingTok) {
    previewingInviteToken = pendingTok;
    void invoke<{ inviter?: { id?: string; name?: string; breed?: string }; name?: string; breed?: string; petId?: string }>(
      'social_rpc',
      { operation: 'preview', payload: { token: pendingTok } },
    )
      .then((res) => {
        const inviterId = res?.inviter?.id || res?.petId || '';
        if (inviterId && home?.profile?.id && inviterId === home.profile.id) {
          void invoke('social_dismiss_invite').catch(() => {});
          pendingInvitePreview = null;
          return;
        }
        pendingInvitePreview = {
          token: pendingTok,
          inviterName: res?.inviter?.name || res?.name || '工位搭子',
          inviterBreed: res?.inviter?.breed || res?.breed || 'calico',
          inviterId,
        };
        if (activeView === 'friends') renderView();
      })
      .catch(() => {
        pendingInvitePreview = {
          token: pendingTok,
          inviterName: '工位搭子',
          inviterBreed: 'calico',
        };
        if (activeView === 'friends') renderView();
      });
  } else if (!pendingTok) {
    pendingInvitePreview = null;
    previewingInviteToken = '';
  }

  const hotBanner =
    FEATURE_FLAGS.friendsHotBanner && hotContentPack?.banner && hotContentPack.banner.id !== hotBannerDismissedId
      ? hotContentPack.banner
      : null;

  const useSplit = wideLayout() && displayList.length > 0;
  bodyEl.classList.toggle('friends-split-mode', useSplit);
  const splitPeer = useSplit
    ? displayList.find((c) => c.id === selectedPeerId) || displayList[0]
    : null;
  if (splitPeer && selectedPeerId !== splitPeer.id) {
    selectedPeerId = splitPeer.id;
  }

  const listPaneHtml = `
    ${
      pendingTok
        ? `<div class="cp-card cp-invite-highlight-card">
             <div class="cp-row">
               <div class="cp-inline">
                 ${renderCatPortraitSvg(pendingInvitePreview?.inviterBreed || 'calico', 34, 'red')}
                 <div class="cp-friend-copy">
                   <strong>收到工位搭子邀请明信片！</strong>
                   <small>「${esc(pendingInvitePreview?.inviterName || '工位搭子')}」喊你串门 · 牵手立解降噪耳机</small>
                 </div>
               </div>
             </div>
             <div class="cp-inline">
               <button type="button" class="cp-btn primary" id="btn-accept-pending-invite">一键牵手领耳机</button>
               <button type="button" class="cp-btn" id="btn-dismiss-pending-invite">忽略</button>
             </div>
           </div>`
        : ''
    }

    ${
      hotBanner
        ? `<div class="cp-card">
             <div class="cp-row">
               <span>${esc(hotBanner.badge || '小猫快讯')}</span>
               <button type="button" class="cp-link-btn" id="btn-dismiss-hot-banner">知道了</button>
             </div>
             <strong>${esc(hotBanner.title)}</strong>
             <small>${esc(hotBanner.body)}</small>
           </div>`
        : ''
    }

    ${
      incomingRequests.length > 0
        ? `<div class="cp-card">
             <div class="cp-sec-head">
               <span>收到 ${incomingRequests.length} 条新搭子申请</span>
             </div>
             ${incomingRequests
               .map(
                 (r) => `
               <div class="cp-row">
                 <div class="cp-inline">
                   ${renderCatPortraitSvg(r.breed, 30, 'none')}
                   <strong>${esc(r.name)}</strong>
                 </div>
                 <div class="cp-inline">
                   <button type="button" class="cp-btn primary" data-accept="${esc(r.id)}">同意</button>
                   <button type="button" class="cp-btn" data-decline="${esc(r.id)}">忽略</button>
                 </div>
               </div>`,
               )
               .join('')}
           </div>`
        : ''
    }

    ${
      outgoingRequests.length > 0
        ? `<div class="cp-card">
             <div class="cp-sec-head">
               <span>已发出 ${outgoingRequests.length} 条申请 · 等待对方确认</span>
             </div>
             ${outgoingRequests
               .map(
                 (r) => `
               <div class="cp-row">
                 <div class="cp-inline">
                   ${renderCatPortraitSvg(r.breed, 28, 'none')}
                   <strong>${esc(r.name)}</strong>
                 </div>
                 <button type="button" class="cp-btn" data-cancel-req="${esc(r.id)}">撤回</button>
               </div>`,
               )
               .join('')}
           </div>`
        : ''
    }

    <div class="cp-page-head">
      <h2 class="cp-section-title">工位搭子与群聊</h2>
      <div class="cp-sec-actions">
        ${groupChatCtrl.renderInlineCreateGroupButtonHtml()}
        ${displayList.length || isInitialLoading || groupChatCtrl.getGroups().length
          ? `<button type="button" class="cp-link-btn" id="btn-open-add">${icon('plus',13)}邀请</button>` : ''}
      </div>
    </div>
    ${groupChatCtrl.renderFriendsGroupsSectionHtml()}
    ${groupChatCtrl.getGroups().length && displayList.length ? `<h2 class="cp-section-title">好友</h2>` : ''}
    <div class="cp-friend-list ${!isInitialLoading && displayList.length === 0 ? 'is-empty' : ''}">
      ${
        isInitialLoading
          ? `<div class="cp-card cp-skeleton-card" aria-busy="true" aria-label="正在加载工位搭子">
               <div class="cp-skel-row">
                 <div class="cp-skel-avatar"></div>
                 <div class="cp-skel-lines">
                   <div class="cp-skel-bar w-60"></div>
                   <div class="cp-skel-bar w-85"></div>
                 </div>
                 <div class="cp-skel-pill"></div>
               </div>
             </div>
             <div class="cp-card cp-skeleton-card" aria-hidden="true">
               <div class="cp-skel-row">
                 <div class="cp-skel-avatar"></div>
                 <div class="cp-skel-lines">
                   <div class="cp-skel-bar w-48"></div>
                   <div class="cp-skel-bar w-72"></div>
                 </div>
                 <div class="cp-skel-pill"></div>
               </div>
             </div>`
          : displayList.length === 0
            ? groupChatCtrl.getGroups().length ? '' : `<section class="cp-invite-empty">
                 <div class="cp-invite-art" aria-hidden="true">
                   ${renderCatPortraitSvg('calico', 84, 'none', { framing: 'bust' })}
                   <img src="${ATELIER_PROP_ART.envelope}" width="54" height="54" alt="">
                 </div>
                 <h2>给小猫找个搭子</h2>
                 <p>邀请朋友，就能去对方的桌面串门。</p>
                 <button type="button" class="cp-btn primary" id="btn-empty-invite">${icon('addFriend')}邀请搭子</button>
                 ${groupChatCtrl.renderEmptyJoinByCodeButtonHtml()}
               </section>`
            : displayList
                .map((c) => {
                  const isCoach = c.id === COACH_PEER_ID;
                  const displayName = chatName(c);

                  const isEditing = !masked && editingAliasPeerId === c.id;
                  const hasAlias = !masked && !isCoach && Boolean(prog.aliases[c.id]);
                  const missedCnt = getMissedVisitsForPeer(c.id).length;
                  const unreadTotal = (c.unread || 0) + missedCnt;
                  const subText = isCoach
                    ? c.mood || '新手陪练 · 随时接招'
                    : missedCnt > 0
                      ? `刚刚来串过门（点进聊天框重演）`
                      : `${hasAlias ? `原昵称「${c.name}」· ` : ''}${(c.mood || '在线摸鱼中').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '')}`;
                  return `
                    <div class="cp-friend-card${isEditing ? ' editing' : ''}${selectedPeerId === c.id ? ' is-selected' : ''}" data-friend-card="${esc(c.id)}">
                      <div class="cp-friend-top">
                        <div class="cp-friend-left">
                          <div class="cp-avatar-wrap">
                            ${renderCatPortraitSvg(c.breed, 36, 'none', { framing: 'head' })}
                            <span class="cp-online-dot ${c.dnd ? 'dnd' : ''}"></span>
                          </div>
                          <div class="cp-friend-copy">
                            ${
                              isEditing
                                ? `<div class="cp-remark-inline">
                                     <input class="cp-remark-input" id="alias-input-${esc(c.id)}" aria-label="搭子备注" value="${esc(displayName)}" maxlength="14" />
                                     <button type="button" class="cp-remark-save" data-save-alias="${esc(c.id)}">保存</button>${CANCEL_RENAME}
                                   </div>`
                                : `<div class="cp-friend-name-row">
                                     <span class="cp-friend-name">${esc(displayName)}</span>
                                     ${!masked && !isCoach ? `<button type="button" class="cp-remark-btn" data-edit-alias="${esc(c.id)}" title="修改备注（仅自己可见）" aria-label="修改搭子备注">${ATELIER_ICONS.pencil}</button>` : ''}

                                     ${unreadTotal > 0 ? `<span class="cp-tab-dot">${unreadTotal}</span>` : ''}
                                   </div>`
                            }
                            <div class="cp-friend-sub ${missedCnt > 0 ? 'is-missed' : ''}">${esc(subText)}</div>
                          </div>
                        </div>
                        ${isEditing ? '' : `<button type="button" class="cp-enter-pill" data-enter-room="${esc(c.id)}" aria-label="${isCoach ? '试玩' : '聊天'} · ${esc(displayName)}">${isCoach ? '试玩' : '聊天'}</button>`}
                      </div>
                    </div>`;
                })
                .join('')
      }
    </div>

    ${
      displayList.length > 0 || groupChatCtrl.getGroups().length > 0
        ? `<div class="cp-invite-banner-card">
             <div class="cp-invite-banner-copy">
               <strong>双猫桌面串门</strong>
               <small>发邀请明信片，两只猫互相探头</small>
             </div>
             <button type="button" class="cp-btn" id="btn-quick-invite-card">发邀请卡</button>
           </div>`
        : ''
    }

    ${
      FEATURE_FLAGS.friendsCommunityEntry
        ? `<button type="button" class="cp-community-nudge" id="btn-friends-community-entry">
             <img src="${ATELIER_PROP_ART.envelope}" alt="" aria-hidden="true" />
             <span class="cp-community-nudge-copy">
               <strong>身边没人养猫？来猫友群领一个搭子</strong>
               <small>发领养口令互牵，双猫串门还能解锁降噪耳机</small>
             </span>
             <span class="cp-enter-pill">进群${icon('next',14)}</span>
           </button>`
        : ''
    }
  `;

  if (useSplit && splitPeer) {
    const splitName = chatName(splitPeer);
    activeDmRenderPeerId = splitPeer.id;
    const splitPendingImg = pendingDmImages.get(splitPeer.id) ?? null;
    const splitMsgs =
      splitPeer.id === COACH_PEER_ID
        ? coachMessages
        : previewRoomMessagesByPeer.get(splitPeer.id) || (selectedPeerId === splitPeer.id ? roomMessages : []);
    const splitRightHtml = `
      <div class="cp-room-bar">
        ${renderCatPortraitSvg(splitPeer.breed, 28, 'none')}
        <strong class="cp-room-name">${esc(splitName)}</strong>
        <span class="cp-bond">${esc(splitPeer.mood || '在线摸鱼中')}</span>
        <button type="button" class="cp-link-btn" id="btn-split-open-full">展开互动${icon('next', 12)}</button>
      </div>
      <div class="cp-chat-box" id="cp-split-chat-box" role="log" aria-label="聊天消息">
        ${
          splitMsgs.length === 0
            ? `<div class="cp-msg event">点左侧搭子或直接在下方打个招呼吧</div>`
            : renderDmMessagesHtml(splitMsgs, splitName)
        }
      </div>
      <div class="cp-room-action-dock">
        <div id="cp-split-sticker-popover-host" class="cp-sticker-popover-host hidden"></div>
        <div class="cp-chat-tools" role="group" aria-label="快捷桌面互动">
          <button type="button" class="cp-chat-tool" id="btn-split-sticker-picker" title="发送表情" aria-label="表情包">${icon('sticker', 13)}<span>表情</span></button>
          <button type="button" class="cp-chat-tool" data-split-act="peek">${icon('visit', 13)}<span>串门探头</span></button>
          <button type="button" class="cp-chat-tool" data-split-act="sync_typing">${icon('bolt', 13)}<span>同频打字</span></button>
          <button type="button" class="cp-chat-tool" data-split-act="offer">${icon('fish', 13)}<span>投喂贴贴</span></button>
        </div>
        ${renderPendingImagePreviewHtml(splitPendingImg, `split:${splitPeer.id}`)}
        <form class="cp-composer cp-chat-composer" id="cp-split-composer">
          <textarea class="cp-input" id="cp-split-input" rows="3" maxlength="160" aria-label="输入消息" placeholder="发消息、粘贴截图或点上方互动">${esc(roomDrafts.get(splitPeer.id) || '')}</textarea>
          <div class="cp-composer-foot">
            <span class="cp-composer-hint"><span class="cp-hint-wide">Enter 发送 · Shift+Enter 换行 · 支持粘贴截图</span><span class="cp-hint-compact">Enter 发送 · 可粘贴截图</span></span>
            <button type="submit" class="cp-send-btn" id="btn-split-send" ${(roomDrafts.get(splitPeer.id) || '').trim() || splitPendingImg ? '' : 'disabled'}>发送</button>
          </div>
        </form>
      </div>
    `;
    bodyEl.innerHTML = `<div class="cp-buddy-split"><div class="cp-buddy-list-pane">${listPaneHtml}</div><div class="cp-buddy-preview-pane">${splitRightHtml}</div></div>`;
  } else {
    bodyEl.innerHTML = listPaneHtml;
  }

  // Wire events
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-accept]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const petId = btn.dataset.accept;
      if (!petId || btn.disabled) return;
      btn.disabled = true;
      try {
        await invoke('social_rpc', { operation: 'accept', payload: { petId } });
        trackEvent('friend_accept', { via: 'request' });
        showToast('已同意好友申请！双方立刻解锁「工位降噪头戴耳机」');
        await refreshHome(true);
      } catch (e) {
        if (isStaleRequestOrInviteError(e)) {
          if (home?.requests) {
            home = { ...home, requests: home.requests.filter((r) => r.id !== petId) };
            renderView();
          }
          showToast('该好友申请已处理或已失效，已为你刷新列表');
          await refreshHome(true);
        } else {
          btn.disabled = false;
          showToast(String(e), true);
        }
      }
    });
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-decline]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const petId = btn.dataset.decline;
      if (!petId || btn.disabled) return;
      btn.disabled = true;
      try {
        await invoke('social_rpc', { operation: 'reject', payload: { petId } });
        if (home?.requests) {
          home = { ...home, requests: home.requests.filter((r) => !(r.id === petId && r.incoming !== false)) };
          renderView();
        }
        await refreshHome(true);
      } catch (e) {
        btn.disabled = false;
        showToast(String(e || '忽略申请失败，请稍后重试'), true);
        await refreshHome(true);
      }
    });
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-cancel-req]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const petId = btn.dataset.cancelReq;
      if (!petId || btn.disabled) return;
      btn.disabled = true;
      try {
        await invoke('social_rpc', { operation: 'cancel', payload: { petId } });
        if (home?.requests) {
          home = { ...home, requests: home.requests.filter((r) => !(r.id === petId && r.incoming === false)) };
          renderView();
        }
        showToast('已撤回好友申请');
        await refreshHome(true);
      } catch (e) {
        btn.disabled = false;
        showToast(String(e || '撤回申请失败，请稍后重试'), true);
        await refreshHome(true);
      }
    });
  });

  document.getElementById('btn-accept-pending-invite')?.addEventListener('click', async () => {
    const tok = summary?.pendingInvite;
    if (!tok) return;
    try {
      await invoke('social_rpc', { operation: 'redeem', payload: { token: tok } });
      pendingInvitePreview = null;
      previewingInviteToken = '';
      if (summary) summary = { ...summary, pendingInvite: null };
      try {
        await invoke('social_dismiss_invite');
      } catch {}
      trackEvent('friend_accept', { via: 'invite_card' });
      playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
      showToast('牵手成功！已互加搭子并解锁「工位降噪头戴耳机」');
      await refreshHome(true);
    } catch (err) {
      if (isStaleRequestOrInviteError(err)) {
        pendingInvitePreview = null;
        previewingInviteToken = '';
        if (summary) summary = { ...summary, pendingInvite: null };
        try {
          await invoke('social_dismiss_invite');
        } catch {}
        showToast('这条邀请已失效或已被使用，已为你收起');
        renderView();
        await refreshHome(true);
      } else {
        showToast(String(err || '接受邀请失败'), true);
      }
    }
  });
  document.getElementById('btn-dismiss-pending-invite')?.addEventListener('click', async () => {
    pendingInvitePreview = null;
    previewingInviteToken = '';
    if (summary) summary = { ...summary, pendingInvite: null };
    renderView();
    try {
      await invoke('social_dismiss_invite');
    } catch {}
  });
  document.getElementById('btn-dismiss-hot-banner')?.addEventListener('click', () => {
    if (hotContentPack?.banner?.id) hotBannerDismissedId = hotContentPack.banner.id;
    renderView();
  });

  document.getElementById('btn-open-add')?.addEventListener('click', () => {
    activeView = 'add';
    renderView();
  });
  document.getElementById('btn-quick-invite-card')?.addEventListener('click', () => {
    activeView = 'add';
    renderView();
  });
  document.getElementById('btn-empty-invite')?.addEventListener('click', () => {
    activeView = 'add';
    renderView();
  });
  document.getElementById('btn-friends-community-entry')?.addEventListener('click', () => {
    communitySheet.open('join');
  });

  document.getElementById('btn-remark-cancel')?.addEventListener('click', cancelRename);
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-edit-alias]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      editingAliasPeerId = btn.dataset.editAlias || null;
      renderView();
      const inp = document.getElementById(`alias-input-${editingAliasPeerId}`) as HTMLInputElement | null;
      inp?.focus();
      inp?.select();
    });
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-save-alias]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const pid = btn.dataset.saveAlias || '';
      const inp = document.getElementById(`alias-input-${pid}`) as HTMLInputElement | null;
      setFriendAlias(prog, pid, inp?.value || '');
      editingAliasPeerId = null;
      broadcastProgression();
      showToast('已保存搭子备注');
      renderView();
    });
  });
  bodyEl.querySelector<HTMLInputElement>('.cp-remark-input')?.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter') bodyEl.querySelector<HTMLButtonElement>('[data-save-alias]')?.click();
    else if (event.key === 'Escape') cancelRename();
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-enter-room]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.enterRoom || '';
      if (useSplit && pid) {
        if (pid !== selectedPeerId) {
          getStickerController().close();
          selectedPeerId = pid;
          roomMessages = [];
          splitLoadedPeerId = null;
          void loadRoomMessages(pid);
          renderFriendsHub();
        }
        return;
      }
      openFriendRoom(pid);
    });
  });
  if (useSplit && splitPeer) {
    if (splitPeer.id !== COACH_PEER_ID && splitLoadedPeerId !== splitPeer.id) {
      splitLoadedPeerId = splitPeer.id;
      void loadRoomMessages(splitPeer.id);
    }
    bodyEl.querySelectorAll<HTMLElement>('[data-friend-card]').forEach((card) => {
      card.addEventListener('click', (ev) => {
        if ((ev.target as HTMLElement | null)?.closest('button, input')) return;
        const pid = card.dataset.friendCard || '';
        if (!pid || pid === selectedPeerId) return;
        getStickerController().close();
        selectedPeerId = pid;
        roomMessages = [];
        splitLoadedPeerId = null;
        void loadRoomMessages(pid);
        renderFriendsHub();
      });
    });
    const splitBox = document.getElementById('cp-split-chat-box');
    if (splitBox) splitBox.scrollTop = splitBox.scrollHeight;
    document.getElementById('btn-split-open-full')?.addEventListener('click', () => {
      getStickerController().close();
      openFriendRoom(splitPeer.id);
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-split-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.splitAct || 'peek';
        void sendAction(splitPeer, act);
      });
    });
    const splitMsgsForWire =
      splitPeer.id === COACH_PEER_ID
        ? coachMessages
        : previewRoomMessagesByPeer.get(splitPeer.id) || (selectedPeerId === splitPeer.id ? roomMessages : []);
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-replay-msg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.replayMsg);
        const targetMsg = splitMsgsForWire[idx];
        if (targetMsg) {
          void replayVisitOnDesktop(splitPeer, targetMsg.kind, targetMsg.body);
        }
      });
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-sticker-collect]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const sid = btn.dataset.stickerCollect;
        if (!sid) return;
        getStickerController().handleChatCollectClick(sid);
      });
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-sticker-replay]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const sid = btn.dataset.stickerReplay;
        if (!sid) return;
        const mine = btn.dataset.stickerMine === '1';
        void replayStickerOnDesktop(splitPeer, sid, mine);
      });
    });
    const splitChatBox = document.getElementById('cp-split-chat-box');
    wireChatReactionsContainer(splitChatBox);
    wireDmImageLightboxClicks(splitChatBox);
    if (splitChatBox) splitChatBox.scrollTop = splitChatBox.scrollHeight;

    getStickerController().mount(
      document.getElementById('cp-split-sticker-popover-host'),
      document.getElementById('btn-split-sticker-picker') as HTMLButtonElement | null,
    );
    const splitForm = document.getElementById('cp-split-composer');
    const splitInput = document.getElementById('cp-split-input') as HTMLTextAreaElement | null;
    const splitSendBtn = document.getElementById('btn-split-send') as HTMLButtonElement | null;
    const syncSplitComposerUi = () => {
      const val = splitInput?.value || '';
      if (val) roomDrafts.set(splitPeer.id, val);
      else roomDrafts.delete(splitPeer.id);
      if (splitSendBtn) splitSendBtn.disabled = !val.trim() && !pendingDmImages.has(splitPeer.id);
    };
    syncSplitComposerUi();
    bodyEl.querySelector<HTMLButtonElement>(`[data-paste-remove="split:${splitPeer.id}"]`)?.addEventListener('click', () => {
      pendingDmImages.delete(splitPeer.id);
      renderFriendsHub();
      (document.getElementById('cp-split-input') as HTMLTextAreaElement | null)?.focus();
    });
    splitInput?.addEventListener('paste', (ev) => {
      const file = extractClipboardImageFile(ev.clipboardData);
      if (!file) return;
      ev.preventDefault();
      void compressClipboardImageBlob(file).then((res) => {
        if (!res.ok) {
          showToast(res.message, true);
          return;
        }
        pendingDmImages.set(splitPeer.id, res.image);
        if (activeView === 'friends') {
          renderFriendsHub();
          (document.getElementById('cp-split-input') as HTMLTextAreaElement | null)?.focus();
        }
      });
    });
    splitInput?.addEventListener('compositionstart', () => { splitInput.dataset.composing = '1'; });
    splitInput?.addEventListener('compositionend', () => {
      delete splitInput.dataset.composing;
      syncSplitComposerUi();
    });
    splitInput?.addEventListener('input', () => {
      syncSplitComposerUi();
    });
    splitInput?.addEventListener('keydown', (ev) => {
      const composing = Boolean(splitInput.dataset.composing);
      if (isModEnterNewline(ev, composing)) {
        ev.preventDefault();
        if (insertNewlineAtCaret(splitInput)) syncSplitComposerUi();
        return;
      }
      if (isPlainEnterSend(ev, composing)) {
        ev.preventDefault();
        splitSendBtn?.click();
      }
    });
    splitForm?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const val = (splitInput?.value || '').trim();
      const pendingImg = pendingDmImages.get(splitPeer.id) ?? null;
      if (!val && !pendingImg) return;
      let wireBody = val;
      if (pendingImg) {
        const encoded = encodeDmImageWireText(val);
        if (!encoded.ok) {
          showToast(encoded.message, true);
          return;
        }
        wireBody = encoded.body;
        pendingDmImages.delete(splitPeer.id);
      }
      roomDrafts.delete(splitPeer.id);
      resetComposerAfterSend(splitInput, true);
      syncSplitComposerUi();
      void sendAction(splitPeer, 'whisper', wireBody, { pendingImage: pendingImg, captionDraft: val }).then(() => {
        if (activeView === 'friends') {
          renderFriendsHub();
          (document.getElementById('cp-split-input') as HTMLTextAreaElement | null)?.focus();
        }
      });
    });
  }
  groupChatCtrl.wireFriendsHubGroups(bodyEl);
}

const REPLAYABLE_VISIT_KINDS = new Set([
  'peek',
  'mischief',
  'offer',
  'coffee',
  'fireworks',
  'sync_typing',
  'wave',
  'highfive',
  'pomodoro',
  'counter_bonk',
  'counter_poke',
  'counter_feed',
]);

async function replayVisitOnDesktop(
  peer: ContactCard,
  kind: string,
  body = '',
): Promise<void> {
  const displayName = resolveFriendDisplayName(prog, peer.id, peer.name);
  consumeMissedVisitsForPeer(peer.id);
  prog = loadProgression();
  dismissedMissedPeerIds.add(peer.id);
  broadcastProgression();
  trackEvent('room_replay_click', { kind });
  await emit('momoyu-replay-friend-visit', {
    kind,
    sender: displayName,
    senderId: peer.id,
    breed: peer.breed || 'calico',
    body,
  }).catch(() => {});
  renderView();
}

function triggerRoomCoopStack(peer: ContactCard, displayName: string): void {
  const wire = encodeCoopMessage({ v: 1, t: 'cat_stack' });
  void sendAction(peer, wire.kind, wire.body);
  if (peer.id === COACH_PEER_ID || peer.id === MOCK_PREVIEW_PEER_ID) {
    dispatchHostBridgeEvent('momoyu-preview-friend-visit', {
      kind: wire.kind,
      sender: displayName,
      senderId: peer.id,
      breed: peer.breed || 'calico',
      body: wire.body,
      preview: true,
    });
  }
}

function triggerRoomCoopPolaroid(peer: ContactCard, displayName: string): void {
  dispatchHostBridgeEvent('momoyu-capture-dual-polaroid', {
    guestName: displayName,
    guestBreed: peer.breed || 'calico',
    isStacked: false,
  });
  void captureCompanionDualPolaroid({
    guestName: displayName,
    guestBreed: peer.breed || 'calico',
    pose: 'side_by_side',
  });
}

function triggerRoomCoopGift(peer: ContactCard, displayName: string): void {
  const soloNow = loadSoloRewards();
  const res = spendTicketAndRollGift(soloNow.totalKeys, displayName, { targetId: peer.id });
  if (!res.ok || !res.wireMessage || !res.gift) {
    showToast(`再敲 ${res.progress.keysToNextTicket} 键就能拆下一份礼盒`);
    return;
  }
  void sendAction(peer, res.wireMessage.kind, res.wireMessage.body);
  playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
  showToast(`给${chatName(peer)}拆出了「${res.gift.itemName}」`);
  renderView();
}

function closeChatTools(): void {
  for (const trigger of bodyEl.querySelectorAll<HTMLButtonElement>('.cp-chat-tools [aria-controls][aria-expanded="true"]')) {
    const panel = document.getElementById(trigger.getAttribute('aria-controls')!);
    if (panel) panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }
}
document.addEventListener('click', event => {
  if (activeView !== 'room' || (event.target as HTMLElement).closest('.cp-chat-tools [aria-controls]')) return;
  closeChatTools();
});
document.addEventListener('keydown', event => {
  if (activeView === 'room' && event.key === 'Escape') closeChatTools();
});

function wireDmImageLightboxClicks(container: HTMLElement | null): void {
  if (!container || typeof container.addEventListener !== 'function' || container.dataset.imgLightboxWired === '1') return;
  container.dataset.imgLightboxWired = '1';
  container.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-chat-img-open]');
    if (!btn) return;
    ev.stopPropagation();
    const imgEl = btn.querySelector<HTMLImageElement>('img');
    const src = imgEl?.getAttribute('src') || '';
    if (!src) return;
    openChatImageLightbox(src, {
      caption: btn.dataset.chatImgCaption || '',
      metaText: btn.dataset.chatImgMeta || '',
    });
  });
}

function renderDmMessagesHtml(msgs: ChatMessage[], displayName: string): string {
  const peerKey = activeDmRenderPeerId || selectedPeerId || 'dm';
  return msgs
    .map((m, idx) => {
      const decodedSticker = decodeStickerMessage(m.kind, m.body);
      if (decodedSticker) {
        const stickerEntry = getStickerById(decodedSticker.id);
        if (stickerEntry) {
          const sideCls = m.mine ? 'mine' : 'theirs';
          const isFresh = freshStickerMsgIds.has(m.id);
          const collected = getStickerController().isCollected(stickerEntry.id);
          const actionsHtml = `<div class="cp-sticker-msg-actions" role="group" aria-label="表情快捷操作">
            <button type="button" class="cp-sma-btn ${collected ? 'is-collected' : ''}" data-sticker-collect="${stickerEntry.id}" title="收藏或收进合集">
              <span class="cp-sma-ic">${collected ? STICKER_ICONS.starFilled : STICKER_ICONS.starOutline}</span>
              <span>收藏</span>
            </button>
            <button type="button" class="cp-sma-btn" data-sticker-replay="${stickerEntry.id}" data-sticker-mine="${m.mine ? '1' : '0'}" title="让桌面小猫重演这个表情变身">
              <span class="cp-sma-ic">${STICKER_ICONS.sparkle}</span>
              <span>再看变身</span>
            </button>
          </div>`;
          const artHtml = `<div class="cp-msg-sticker-art">
            <img class="cp-msg-sticker-img" src="${stickerEntry.url}" alt="${esc(stickerEntry.label)}" title="${esc(stickerEntry.label)}" width="104" height="104" draggable="false" />
          </div>`;
          return `<div class="cp-msg-sticker-row ${sideCls}${isFresh ? ' is-fresh' : ''}" data-sticker-msg="${stickerEntry.id}" data-msg-idx="${idx}">
            ${m.mine ? `${actionsHtml}${artHtml}` : `${artHtml}${actionsHtml}`}
          </div>`;
        }
      }
      const msgKey = makeReactionMessageKey('dm', peerKey, m.id || `idx_${idx}`);
      const decodedImg = decodeChatImageMessage(m.body);
      const localImg = !decodedImg && m.body.startsWith(CHAT_IMAGE_PREFIX)
        ? getLocalChatImageAttachment(msgKey)
        : null;
      if (decodedImg || localImg) {
        const sideCls = m.mine ? 'mine' : 'theirs';
        const displayUrl = decodedImg ? resolveHiResPreview(decodedImg.dataUrl) : localImg!.dataUrl;
        const captionRaw = decodedImg
          ? decodedImg.caption
          : m.body.slice(CHAT_IMAGE_PREFIX.length).trim();
        const metaText = decodedImg
          ? formatByteSize(decodedImg.approxBytes)
          : `${localImg!.width}×${localImg!.height} · ${formatByteSize(localImg!.bytes)}`;
        const captionHtml = captionRaw
          ? `<div class="cp-msg-img-caption">${esc(captionRaw)}</div>`
          : '';
        return `<div class="cp-msg-react-shell ${sideCls}" data-react-shell="${esc(msgKey)}">
          <div class="cp-msg-bubble-row">
            <div class="cp-msg ${sideCls} is-image">
              <button type="button" class="cp-msg-img-btn" data-chat-img-open="1" data-chat-img-caption="${esc(captionRaw)}" data-chat-img-meta="${esc(metaText)}" aria-label="查看大图">
                <img class="cp-msg-img-thumb" src="${esc(displayUrl)}" alt="${esc(captionRaw || '聊天图片')}" draggable="false" />
              </button>
              ${captionHtml}
            </div>
            ${renderReactionTriggerHtml(msgKey)}
          </div>
          ${renderReactionPillsHtml(msgKey)}
        </div>`;
      }
      const isText = m.kind === 'text' || m.kind === 'whisper' || m.kind === 'sticker';
      const cls = !isText ? 'event' : m.mine ? 'mine' : 'theirs';
      let displayText = stripCoopWireMarker(getReadableStickerFallbackText(m.kind, m.body));
      if (m.kind === 'travel_postcard' || m.kind === 'travel_reply') {
        try {
          const p = JSON.parse(m.body);
          if (m.kind === 'travel_reply') {
            displayText = `${m.mine ? '你' : displayName}寄出「${p.city || '采风'}」手信回礼 · ${p.souvenir || '暖心小礼'}`;
          } else {
            displayText = `${m.mine ? '你' : displayName}寄出「${p.city || '远方'}」联名明信片 · 手信「${p.souvenir || '小鱼干'}」`;
          }
        } catch {
          displayText = m.kind === 'travel_reply' ? '寄出一份暖心手信回礼' : '寄出一张采风联名明信片';
        }
      } else if (!displayText) {
        const defaultLabel: Record<string, string> = {
          peek: `${m.mine ? '你' : displayName}派小猫在屏边探头偷瞄了一下`,
          mischief: `${m.mine ? '你' : displayName}派小猫钻上键盘抢键捣蛋`,
          offer: `${m.mine ? '你' : displayName}叼来一根小鱼干投喂贴贴`,
          coffee: `${m.mine ? '你' : displayName}递来一杯冰美式续命`,
          fireworks: `${m.mine ? '你' : displayName}一起放起了暖金摸鱼烟花`,
          sync_typing: `${m.mine ? '你' : displayName}发起了 60s 双猫同频狂打`,
        };
        displayText = defaultLabel[m.kind] || '发来一次串门互动';
      }
      const canReplay = !m.mine && REPLAYABLE_VISIT_KINDS.has(m.kind);
      if (canReplay) {
        return `<div class="cp-msg-wrap ${cls === 'event' ? 'event-row' : ''}">
          <div class="cp-msg ${cls}">${esc(displayText)}</div>
          <button type="button" class="cp-msg-replay-btn" data-replay-msg="${idx}" title="在桌面重演这次串门动画">${ATELIER_ICONS.replay}<span>重播</span></button>
        </div>`;
      }
      if (cls === 'mine' || cls === 'theirs') {
        return `<div class="cp-msg-react-shell ${cls}" data-react-shell="${esc(msgKey)}">
          <div class="cp-msg-bubble-row">
            <div class="cp-msg ${cls}">${esc(displayText)}</div>
            ${renderReactionTriggerHtml(msgKey)}
          </div>
          ${renderReactionPillsHtml(msgKey)}
        </div>`;
      }
      return `<div class="cp-msg ${cls}">${esc(displayText)}</div>`;
    })
    .join('');
}

function renderFriendRoom(): void {
  const peer = getSelectedContact();
  if (!peer) {
    activeView = 'friends';
    renderView();
    return;
  }
  const isCoach = peer.id === COACH_PEER_ID;
  const displayName = chatName(peer);
  const bond = getBondLevel(prog.peerScores[peer.id] || 0);
  const hasCoffee = isRewardUnlocked(prog, 'move_coffee');
  const hasFireworks = isRewardUnlocked(prog, 'move_fireworks');
  const msgs = isCoach ? coachMessages : roomMessages;
  const isEditing = editingAliasPeerId === peer.id;
  const missedForPeer = dismissedMissedPeerIds.has(peer.id)
    ? []
    : getMissedVisitsForPeer(peer.id);
  const latestMissed = missedForPeer.length > 0 ? missedForPeer[missedForPeer.length - 1] : null;

  activeDmRenderPeerId = peer.id;
  const roomPendingImg = pendingDmImages.get(peer.id) ?? null;
  const coop = isFeatureRolledOut('social_coop_v1');
  const gift = coop ? getPartnerGiftProgress(loadSoloRewards().totalKeys) : null;
  const masked = maskChatNames();
  const regular = chatAppearance.style === 'regular';
  const quickReplies = ['喝杯咖啡？', '一起吃饭吗？', '摸会儿鱼', ...(hotContentPack?.extraQuickReplies || []).slice(0, 2)];
  const roomDockHtml = `
    <div class="cp-room-action-dock">
      <div id="cp-sticker-popover-host" class="cp-sticker-popover-host hidden"></div>
      <div class="cp-chat-tools" role="group" aria-label="聊天工具">
        <button type="button" class="cp-chat-tool" id="btn-sticker-picker" title="发送表情" aria-label="表情包">${icon('sticker')}</button>
        <button type="button" class="cp-chat-tool" data-room-act="peek" aria-label="串门" title="派猫串门，在对方屏边探头">${icon('visit')}<span>串门</span></button>
        ${coop ? `<button type="button" class="cp-chat-tool" id="btn-room-coop-polaroid" title="双猫拍立得" aria-label="拍立得">${icon('camera')}<span>拍立得</span></button>` : ''}
        <button type="button" class="cp-chat-tool" id="btn-room-actions" title="发小动作" aria-label="发小动作" aria-expanded="false" aria-controls="cp-moves">${icon('paw')}<span>动作</span></button>
        <button type="button" class="cp-chat-tool" id="btn-quick-replies" title="快捷回复" aria-label="快捷回复" aria-expanded="false" aria-controls="cp-replies">${icon('bolt')}</button>
      </div>
      <div class="cp-moves" id="cp-moves" role="group" aria-label="小动作" hidden>
        <button data-room-act="mischief">${icon('keyboard')}抢键捣蛋</button>
        <button data-room-act="offer">${icon('fish')}投喂贴贴</button>
        <button data-room-act="sync_typing">${icon('bolt')}同频打字</button>
        ${hasCoffee ? `<button data-room-act="coffee">${icon('coffee')}送咖啡</button>` : ''}
        ${hasFireworks ? `<button data-room-act="fireworks">${icon('spark')}放烟花</button>` : ''}
        ${isToolboxPluginVisible('focus-timer') && pluginSnapshot.enabled.includes('focus-timer') ? `<button data-room-act="pomodoro">${icon('timer')}番茄专注</button>` : ''}
        ${gift ? `<button id="btn-room-coop-stack">${icon('cat')}叠叠乐</button>
          <button id="btn-room-coop-gift" title="每敲满 1000 键可拆一份礼盒">${icon('gift')}礼盒 ${gift.availableTickets ? '×' + gift.availableTickets : gift.inCycleKeys + '/1000'}</button>` : ''}
      </div>
      <div class="cp-moves cp-replies" id="cp-replies" role="group" aria-label="快捷回复" hidden>
        ${quickReplies.map(q => `<button data-quick-msg="${esc(q)}">${esc(q)}</button>`).join('')}
      </div>
      ${renderPendingImagePreviewHtml(roomPendingImg, `room:${peer.id}`)}
      <form class="cp-composer cp-chat-composer" id="cp-whisper-form">
        <textarea class="cp-input" id="cp-whisper-input" data-peer="${esc(peer.id)}" rows="3" maxlength="160" aria-label="输入消息" placeholder="输入消息或粘贴截图">${esc(roomDrafts.get(peer.id) || '')}</textarea>
        <div class="cp-composer-foot">
          <span class="cp-composer-hint"><span class="cp-hint-wide">Enter 发送 · Shift+Enter 换行 · 支持粘贴截图</span><span class="cp-hint-compact">Enter 发送 · 可粘贴截图</span></span>
          <button type="submit" class="cp-send-btn" id="btn-room-send">发送</button>
        </div>
      </form>
    </div>`;

  bodyEl.innerHTML = `
    <div class="cp-room-bar" data-tauri-drag-region>
      <button type="button" class="cp-chat-tool" id="btn-room-back" title="返回搭子" aria-label="返回搭子">${icon('back')}</button>
      ${renderCatPortraitSvg(peer.breed, 32, 'none')}
      ${isEditing && !masked ? `<div class="cp-remark-inline">
          <input class="cp-remark-input" id="room-alias-input" aria-label="搭子备注" value="${esc(displayName)}" maxlength="14">
          <button type="button" class="cp-remark-save" id="btn-room-alias-save">保存</button>${CANCEL_RENAME}
        </div>` : `<strong class="cp-room-name">${esc(displayName)}</strong>
        ${!isCoach && !masked ? `<button type="button" class="cp-remark-btn" id="btn-room-alias-edit" title="修改备注" aria-label="修改备注">${icon('pencil')}</button>` : ''}`}
      ${regular && !isEditing ? `<span class="cp-bond">${esc(bond.label)}</span>` : ''}
    </div>
    ${latestMissed ? `<div class="cp-missed-banner" id="cp-missed-banner">
      <span>错过了 ${missedForPeer.length} 次串门</span>
      <div class="cp-missed-acts">
        <button type="button" class="cp-missed-replay-btn" id="btn-missed-replay">桌面重播</button>
        <button type="button" class="cp-missed-dismiss" id="btn-missed-dismiss" aria-label="收起提示">${icon('close', 14)}</button>
      </div>
    </div>` : ''}
    ${syncActive ? `<div class="cp-sync-strip">
        <span>同频打字 · <strong id="cp-sync-left">${syncLeft}s</strong> · 同步 <strong id="cp-sync-combo">${syncCombo}</strong></span>
        <button type="button" class="cp-link-btn" id="btn-stop-sync">结算</button>
      </div>` : ''}

    <div class="cp-chat-box" id="cp-chat-box" role="log" aria-label="聊天消息">
      ${
        msgs.length === 0
          ? `<div class="cp-msg event">还没有消息，和搭子打个招呼吧</div>`
          : renderDmMessagesHtml(msgs, displayName)
      }
    </div>

    ${roomDockHtml}
  `;

  document.getElementById('btn-room-back')?.addEventListener('click', () => {
    getStickerController().close();
    editingAliasPeerId = null;
    activeView = 'friends';
    renderView();
  });
  for (const trigger of bodyEl.querySelectorAll<HTMLButtonElement>('.cp-chat-tools [aria-controls]')) {
    trigger.addEventListener('click', () => {
      const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!;
      const open = panel.hidden;
      closeChatTools();
      if (open) {
        getStickerController().close();
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  }

  document.getElementById('btn-missed-replay')?.addEventListener('click', () => {
    if (!latestMissed) return;
    void replayVisitOnDesktop(peer, latestMissed.kind, latestMissed.body);
  });
  document.getElementById('btn-missed-dismiss')?.addEventListener('click', () => {
    consumeMissedVisitsForPeer(peer.id);
    prog = loadProgression();
    dismissedMissedPeerIds.add(peer.id);
    broadcastProgression();
    renderView();
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-replay-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.replayMsg);
      const targetMsg = msgs[idx];
      if (targetMsg) {
        void replayVisitOnDesktop(peer, targetMsg.kind, targetMsg.body);
      }
    });
  });
  document.getElementById('btn-room-alias-edit')?.addEventListener('click', () => {
    editingAliasPeerId = peer.id;
    renderView();
    const inp = document.getElementById('room-alias-input') as HTMLInputElement | null;
    inp?.focus();
    inp?.select();
  });
  const commitRoomAlias = () => {
    const inp = document.getElementById('room-alias-input') as HTMLInputElement | null;
    setFriendAlias(prog, peer.id, inp?.value || '');
    editingAliasPeerId = null;
    broadcastProgression();
    showToast('已保存备注');
    renderView();
  };
  document.getElementById('btn-room-alias-save')?.addEventListener('click', commitRoomAlias);
  document.getElementById('btn-remark-cancel')?.addEventListener('click', cancelRename);
  document.getElementById('room-alias-input')?.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') commitRoomAlias();
    else if (e.key === 'Escape') cancelRename();
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-room-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void sendAction(peer, btn.dataset.roomAct || 'mischief');
    });
  });
  document.getElementById('btn-room-coop-stack')?.addEventListener('click', () => {
    triggerRoomCoopStack(peer, displayName);
  });
  document.getElementById('btn-room-coop-polaroid')?.addEventListener('click', () => {
    triggerRoomCoopPolaroid(peer, displayName);
  });
  document.getElementById('btn-room-coop-gift')?.addEventListener('click', () => {
    triggerRoomCoopGift(peer, displayName);
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-quick-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void sendAction(peer, 'whisper', btn.dataset.quickMsg || '摸会儿鱼');
    });
  });
  document.getElementById('btn-stop-sync')?.addEventListener('click', () => stopSyncSession(true));

  const inputEl = document.getElementById('cp-whisper-input') as HTMLInputElement | HTMLTextAreaElement | null;
  const roomSendBtn = document.getElementById('btn-room-send') as HTMLButtonElement | null;
  const whisperForm = document.getElementById('cp-whisper-form') as HTMLFormElement | null;

  const syncRoomComposerUi = () => {
    const val = inputEl?.value || '';
    if (val) roomDrafts.set(peer.id, val);
    else roomDrafts.delete(peer.id);
    if (roomSendBtn) roomSendBtn.disabled = !val.trim() && !pendingDmImages.has(peer.id);
  };
  syncRoomComposerUi();

  bodyEl.querySelector<HTMLButtonElement>(`[data-paste-remove="room:${peer.id}"]`)?.addEventListener('click', () => {
    pendingDmImages.delete(peer.id);
    renderFriendRoom();
    (document.getElementById('cp-whisper-input') as HTMLTextAreaElement | null)?.focus();
  });
  inputEl?.addEventListener('paste', (e: Event) => {
    const pe = e as ClipboardEvent;
    const file = extractClipboardImageFile(pe.clipboardData);
    if (!file) return;
    pe.preventDefault();
    void compressClipboardImageBlob(file).then((res) => {
      if (!res.ok) {
        showToast(res.message, true);
        return;
      }
      pendingDmImages.set(peer.id, res.image);
      if (activeView === 'room' && selectedPeerId === peer.id) {
        renderFriendRoom();
        (document.getElementById('cp-whisper-input') as HTMLTextAreaElement | null)?.focus();
      }
    });
  });

  inputEl?.addEventListener('compositionstart', () => { inputEl.dataset.composing = '1'; });
  inputEl?.addEventListener('compositionend', () => {
    delete inputEl.dataset.composing;
    syncRoomComposerUi();
    if (inputEl.dataset.pendingRender) window.queueMicrotask(() => {
      if (inputEl.isConnected) renderView();
    });
  });
  inputEl?.addEventListener('input', () => {
    syncRoomComposerUi();
    void invoke('emit_friends_typing_tap').catch(() => {});
  });
  inputEl?.addEventListener('keydown', (e: Event) => {
    const ke = e as KeyboardEvent;
    if (!(inputEl instanceof HTMLTextAreaElement)) return;
    const composing = Boolean(inputEl.dataset.composing);
    if (isModEnterNewline(ke, composing)) {
      ke.preventDefault();
      if (insertNewlineAtCaret(inputEl)) syncRoomComposerUi();
      return;
    }
    if (isPlainEnterSend(ke, composing)) {
      ke.preventDefault();
      roomSendBtn?.click();
    }
  });
  whisperForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (inputEl?.value || '').trim();
    const pendingImg = pendingDmImages.get(peer.id) ?? null;
    if (!val && !pendingImg) return;
    let wireBody = val;
    if (pendingImg) {
      const encoded = encodeDmImageWireText(val);
      if (!encoded.ok) {
        showToast(encoded.message, true);
        return;
      }
      wireBody = encoded.body;
      pendingDmImages.delete(peer.id);
    }
    if (inputEl instanceof HTMLTextAreaElement) {
      resetComposerAfterSend(inputEl, true);
    } else if (inputEl) {
      inputEl.value = '';
      inputEl.focus();
    }
    syncRoomComposerUi();
    void sendAction(peer, 'whisper', wireBody, { pendingImage: pendingImg, captionDraft: val });
  });

  const chatBox = document.getElementById('cp-chat-box');
  wireChatReactionsContainer(chatBox);
  wireDmImageLightboxClicks(chatBox);
  if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-sticker-collect]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const sid = btn.dataset.stickerCollect;
      if (!sid) return;
      getStickerController().handleChatCollectClick(sid);
    });
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-sticker-replay]').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const sid = btn.dataset.stickerReplay;
      if (!sid) return;
      const mine = btn.dataset.stickerMine === '1';
      void replayStickerOnDesktop(peer, sid, mine);
    });
  });

  getStickerController().mount(
    document.getElementById('cp-sticker-popover-host'),
    document.getElementById('btn-sticker-picker') as HTMLButtonElement | null,
  );
}

function renderStampBook(): void {
  if (!isStampsRouteEnabled()) {
    activeView = 'cats';
    renderCatsGallery();
    return;
  }
  const unlockedCount = getUnlockedCount(prog);
  const items = UNLOCK_MILESTONES.filter((m) => m.track === stampTrack);
  const solo = loadSoloRewards();
  const lootPool = resolveShellLootPool(hotContentPack);
  const keyProg = getSoloKeyProgress(solo);
  const ownedSolo = new Set(solo.unlockedIds);
  const myFaction = resolveCatFaction(settings.catBreed);
  const myFactionMeta = CAT_FACTIONS[myFaction];
  const board = cachedFactionBoard || getCurrentFactionBoard();
  const champClaim = canClaimWeeklyChampionSticker(myFaction);
  const latestDrop = solo.recentDrops[0] || null;
  const latestRewardItem = latestDrop ? getShellLootItemById(latestDrop.itemId, lootPool) || null : null;
  const canSmelt = solo.shellShards >= SHELL_SHARDS_PER_SMELT;

  const renderRarityTag = (rarity: ShellLootItem['rarity']) => {
    const meta = SHELL_RARITY_META[rarity];
    return `<span class="cp-rarity-pill r-${rarity}">${meta.label}</span>`;
  };
  const rarityRank: Record<ShellLootItem['rarity'], number> = {
    common: 1,
    rare: 2,
    epic: 3,
    legendary: 4,
  };
  const batchTopRarity: ShellLootItem['rarity'] | null = lastShellBatchResults.reduce<ShellLootItem['rarity'] | null>(
    (best, r) => {
      if (!r.reward) return best;
      if (!best || rarityRank[r.reward.rarity] > rarityRank[best]) return r.reward.rarity;
      return best;
    },
    null,
  );
  const batchTopReward: ShellLootItem | null =
    lastShellBatchResults.find((r) => r.reward && r.reward.rarity === batchTopRarity)?.reward ||
    lastShellBatchResults[0]?.reward ||
    null;

  bodyEl.innerHTML = `
    <div class="cp-room-bar">
      <button type="button" class="cp-back-btn" id="btn-stamps-back">${icon('back',16)}我的猫</button>
      <span class="cp-stamp">${ATELIER_ICONS.gift} 海边贝壳 · 三猫阵营</span>
    </div>

    <!-- 海边贝壳盲盒 + 3 合 1 熔炉 -->
    <div class="cp-card cp-shell-card">
      <div class="cp-sec-head">
        <span>海边贝壳礼盒（${solo.unlockedIds.length}/${lootPool.length}）</span>
        <span>${keyProg.inCycle}/${keyProg.target} 键</span>
      </div>
      <div class="cp-mile-bar"><progress class="cp-mile-fill" value="${keyProg.pct}" max="100"></progress></div>
      <div class="cp-shell-pity-note">
        <span>桌面活猫静默记账 · 每 1,000 键 / 同频 60s / 每日摸头攒贝壳</span>
        <span>保底：${keyProg.toEpicPity} 抽史诗 · ${keyProg.toLegendaryPity} 抽传说</span>
      </div>

      <div class="cp-shell-stats">
        <div class="cp-shell-stat">
          <b id="cp-shell-pending-count">${solo.pendingBoxes.length}</b>
          <span>待开贝壳</span>
        </div>
        <div class="cp-shell-stat">
          <b id="cp-shell-shards-count">${solo.shellShards}/${SHELL_SHARDS_PER_SMELT}</b>
          <span>贝壳碎片</span>
        </div>
        <div class="cp-shell-stat">
          <b>${solo.todayKeys.toLocaleString('zh-CN')}</b>
          <span>今日敲击</span>
        </div>
      </div>

      <div class="cp-shell-actions">
        <button type="button" class="cp-shell-btn primary" id="btn-solo-open-box" ${solo.pendingBoxes.length === 0 ? 'disabled' : ''}>
          单开 1 枚${solo.pendingBoxes.length > 0 ? ` (${solo.pendingBoxes.length})` : ''}
        </button>
        <button type="button" class="cp-shell-btn sea" id="btn-solo-open-all" ${solo.pendingBoxes.length === 0 ? 'disabled' : ''}>
          一键连开
        </button>
        <button type="button" class="cp-shell-btn gold ${canSmelt ? 'ready' : ''}" id="btn-shell-smelt" ${canSmelt ? '' : 'disabled'}>
          3合1 熔炉${canSmelt ? ' · 可熔炼' : ''}
        </button>
      </div>

      ${
        lastSmeltBanner
          ? `<div class="cp-shell-result cp-shell-smelt-result">
               <div class="cp-shell-result-head">
                 <span>贝壳熔炉出炉</span>
                 ${renderRarityTag(lastSmeltBanner.item.rarity)}
               </div>
               <div class="cp-shell-result-body">
                 ${
                   lastSmeltBanner.item.imageUrl
                     ? `<div class="cp-shell-thumb dark"><img src="${lastSmeltBanner.item.imageUrl}" alt="${esc(lastSmeltBanner.item.name)}" /></div>`
                     : ''
                 }
                 <div class="cp-shell-result-meta">
                   <strong>${esc(lastSmeltBanner.item.name)}</strong>
                   <small>${esc(lastSmeltBanner.item.subtitle)}</small>
                 </div>
               </div>
               <div class="cp-shell-result-foot">
                 <button type="button" class="cp-link-btn" data-equip-shell="${esc(lastSmeltBanner.item.id)}">佩戴预览</button>
                 <button type="button" class="cp-link-btn" id="btn-shell-export-poster-inline">导出 3:4 晒图卡</button>
               </div>
             </div>`
          : lastShellBatchResults.length > 0
            ? `<div class="cp-shell-result">
                 <div class="cp-shell-result-head">
                   <span>${lastShellBatchResults.length > 1 ? `本次连开 ${lastShellBatchResults.length} 枚贝壳` : '拆开 1 枚海边贝壳'}</span>
                   ${batchTopRarity ? renderRarityTag(batchTopRarity) : ''}
                 </div>
                 <div class="cp-shell-drop-list">
                   ${lastShellBatchResults
                     .slice(0, 5)
                     .map((r) => {
                       if (!r.reward) return '';
                       return `
                         <div class="cp-shell-drop-row">
                           ${
                             r.reward.imageUrl
                               ? `<img class="cp-shell-mini-img" src="${r.reward.imageUrl}" alt="${esc(r.reward.name)}" />`
                               : ''
                           }
                           <span class="cp-shell-drop-name">${esc(r.reward.name)}</span>
                           ${renderRarityTag(r.reward.rarity)}
                           <small>${r.isDuplicate ? '重复 → 碎片 +1' : '新收入'}</small>
                         </div>`;
                     })
                     .join('')}
                 </div>
                 <div class="cp-shell-result-foot">
                   ${
                     batchTopReward
                       ? `<button type="button" class="cp-link-btn" data-equip-shell="${esc(batchTopReward.id)}">佩戴最佳配饰</button>`
                       : ''
                   }
                   <button type="button" class="cp-link-btn" id="btn-shell-export-poster-inline">导出 3:4 晒图卡</button>
                 </div>
               </div>`
            : `<div class="cp-shell-empty-hint">攒满 1,000 键或摸猫头呼噜后，回来这里集中拆开，重复自动变碎片 3 合 1 必出史诗/传说。</div>`
      }

      <div class="cp-solo-grid">
        ${lootPool
          .map((item) => {
            const has = ownedSolo.has(item.id);
            const equipped =
              solo.equippedWearable === item.id ||
              solo.equippedBadge === item.id ||
              solo.equippedKeycap === item.id;
            return `
              <div class="cp-solo-tile ${has ? 'owned' : 'locked'} r-${item.rarity}">
                <div class="cp-solo-tile-top">
                  <strong>${esc(item.name)}</strong>
                  ${renderRarityTag(item.rarity)}
                </div>
                ${
                  item.imageUrl
                    ? `<div class="cp-solo-art-preview"><img src="${item.imageUrl}" alt="${esc(item.name)}" loading="lazy" /></div>`
                    : ''
                }
                <small>${esc(item.subtitle)}</small>
                <div class="cp-solo-tile-foot">
                  <span>${has ? (equipped ? '佩戴中' : '已收藏') : '未获得'}</span>
                  ${
                    has
                      ? `<button type="button" class="cp-link-btn" data-equip-shell="${esc(item.id)}">${equipped ? '已戴' : '佩戴'}</button>`
                      : ''
                  }
                </div>
              </div>`;
          })
          .join('')}
      </div>
    </div>

    <!-- 三猫极轻周阵营赛 -->
    <div class="cp-card cp-faction-card">
      <div class="cp-sec-head">
        <span>三猫周阵营赛 · ${esc(board.weekKey)}</span>
        <button type="button" class="cp-link-btn" id="btn-faction-refresh">刷新榜</button>
      </div>
      <div class="cp-faction-mine">
        <span>当前归属：<strong>${esc(myFactionMeta.catName)}（${esc(myFactionMeta.factionTitle)}）</strong></span>
        <small>换猫自动切换派系 · 仅匿名聚合敲击数</small>
      </div>
      <div class="cp-faction-rows">
        ${board.factions
          .map((row) => {
            const meta = CAT_FACTIONS[row.id];
            const isMine = row.id === myFaction;
            return `
              <div class="cp-faction-row ${isMine ? 'mine' : ''}">
                <div class="cp-faction-row-head">
                  <span>#${row.rank} ${esc(meta.catName)} · ${esc(meta.factionTitle)}${isMine ? '（我）' : ''}</span>
                  <b>${row.sharePct}% · ${row.keys.toLocaleString('zh-CN')}</b>
                </div>
                <div class="cp-faction-track">
                  <progress class="cp-faction-fill" value="${Math.max(6, row.sharePct)}" max="100"></progress>
                </div>
              </div>`;
          })
          .join('')}
      </div>
      ${
        champClaim.eligible && champClaim.weekKey
          ? `<div class="cp-solo-banner">
               <span>上周 ${esc(myFactionMeta.catName)} 派夺冠！免费领冠军海边限定贴纸</span>
               <button type="button" class="cp-as-btn" id="btn-claim-champ" data-week="${esc(champClaim.weekKey)}">免费领取</button>
             </div>`
          : ''
      }
      <div class="cp-faction-actions">
        <button type="button" class="cp-shell-btn primary" id="btn-shell-export-poster">
          导出 900×1200 战报晒图卡
        </button>
      </div>
      ${
        lastBattlePosterUrl
          ? `<div class="cp-poster-preview">
               <img src="${lastBattlePosterUrl}" alt="3:4 海边贝壳战报晒图卡预览" />
               <a class="cp-link-btn" href="${lastBattlePosterUrl}" download="momoyu-shell-battle-poster.png">保存战报 PNG</a>
             </div>`
          : ''
      }
    </div>

    <div class="cp-mini-seg">
      <button type="button" class="${stampTrack === 'invite' ? 'active' : ''}" data-track="invite">邀搭子解锁 (4)</button>
      <button type="button" class="${stampTrack === 'score' ? 'active' : ''}" data-track="score">互动值解锁 (5)</button>
    </div>

    <div>
      ${
        stampTrack === 'invite'
          ? `当前历史最高好友数：<strong>${prog.maxFriendsSeen}</strong> 位（互加真搭子立刻解锁稀缺装扮与招式）`
          : `当前累计互动值：<strong>${prog.score}</strong> 分（今日常规 ${prog.dailyNormalPts}/60 · 反击/同频加成 ${prog.dailyBonusPts}/40）`
      }
    </div>

    <div class="cp-stamp-grid">
      ${items
        .map((m) => {
          const unlocked = isRewardUnlocked(prog, m.id);
          const cur = m.track === 'invite' ? prog.maxFriendsSeen : prog.score;
          const pct = Math.min(100, Math.round((cur / Math.max(1, m.target)) * 100));
          const stampArt = ATELIER_STAMP_ART[m.id] || ATELIER_TOOL_ART.stampBox;
          return `
            <div class="cp-postage-card ${unlocked ? 'unlocked' : 'locked'}">
              <div class="cp-postage-frame">
                <img class="cp-postage-img" src="${stampArt}" alt="${esc(m.title)}" draggable="false" />
                ${unlocked ? `<span class="cp-postage-seal">已解锁</span>` : `<span class="cp-postage-req">${esc(m.badge)}</span>`}
              </div>
              <strong class="cp-postage-title">${esc(m.title)}</strong>
              <small class="cp-postage-sub">${esc(m.subtitle)}</small>
              <div class="cp-mile-bar"><progress class="cp-mile-fill" value="${pct}" max="100"></progress></div>
              <div class="cp-postage-foot">
                <span>${unlocked ? '已收入衣柜' : `${Math.min(cur, m.target)}/${m.target}`}</span>
                ${
                  unlocked
                    ? `<button type="button" class="cp-link-btn" data-equip-reward="${m.id}">去使用${icon('next',14)}</button>`
                    : `<button type="button" class="cp-link-btn" data-go-unlock="${m.track}">${m.track === 'invite' ? '去邀请' : '去串门'}${icon('next',14)}</button>`
                }
              </div>
            </div>`;
        })
        .join('')}
    </div>
  `;

  document.getElementById('btn-stamps-back')?.addEventListener('click', () => {
    activeView = 'cats';
    renderView();
  });

  document.getElementById('btn-solo-open-box')?.addEventListener('click', () => {
    const s = loadSoloRewards();
    const res = openGiftBoxInState(s, undefined, new Date(), lootPool);
    if (!res.opened) return;
    saveSoloRewards(s);
    lastSmeltBanner = null;
    lastShellBatchResults = [res];
    if (res.stampPointsAwarded > 0) {
      prog.score += res.stampPointsAwarded;
      broadcastProgression();
    }
    playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
    if (res.reward) {
      const rLabel = SHELL_RARITY_META[res.reward.rarity].label;
      showToast(
        res.isDuplicate
          ? `拆出重复【${rLabel}】${res.reward.name} → 自动转为贝壳碎片 +1`
          : `拆出【${rLabel}】${res.reward.name}！互动值 +${res.stampPointsAwarded}`,
      );
    }
    renderView();
  });

  document.getElementById('btn-solo-open-all')?.addEventListener('click', () => {
    const s = loadSoloRewards();
    const results = openAllGiftBoxesInState(s, new Date(), lootPool);
    if (results.length === 0) return;
    saveSoloRewards(s);
    lastSmeltBanner = null;
    lastShellBatchResults = results;
    const totalPts = results.reduce((acc, r) => acc + r.stampPointsAwarded, 0);
    const totalShards = results.reduce((acc, r) => acc + r.shardsAwarded, 0);
    if (totalPts > 0) {
      prog.score += totalPts;
      broadcastProgression();
    }
    playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
    showToast(`连开 ${results.length} 枚海边贝壳！互动值 +${totalPts}${totalShards > 0 ? ` · 碎片 +${totalShards}` : ''}`);
    renderView();
  });

  document.getElementById('btn-shell-smelt')?.addEventListener('click', () => {
    const s = loadSoloRewards();
    const res = smeltShellShardsInState(s, new Date(), lootPool);
    if (!res.smelted || !res.reward) {
      showToast(`还差 ${Math.max(0, SHELL_SHARDS_PER_SMELT - s.shellShards)} 枚贝壳碎片才可 3 合 1 熔炼`, true);
      return;
    }
    saveSoloRewards(s);
    lastSmeltBanner = { item: res.reward, isDuplicate: res.isDuplicate };
    lastShellBatchResults = [];
    if (res.stampPointsAwarded > 0) {
      prog.score += res.stampPointsAwarded;
      broadcastProgression();
    }
    playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
    const rLabel = SHELL_RARITY_META[res.reward.rarity].label;
    showToast(`3 合 1 贝壳熔炉出炉！【${rLabel}】${res.reward.name}`);
    renderView();
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-equip-shell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.equipShell || '';
      const item = getShellLootItemById(id, lootPool);
      if (!item) return;
      const s = loadSoloRewards();
      if (item.slot === 'keycap') s.equippedKeycap = item.id;
      else if (item.slot === 'badge' || item.slot === 'frame') s.equippedBadge = item.id;
      else s.equippedWearable = item.id;
      saveSoloRewards(s);
      if (item.id === 'l01_pearl_starfish_crown' || item.id === 'pearl-starfish-crown') prog.equipped.crown = true;
      else if (item.id === 'r02_retro_sunglasses' || item.id === 'retro-round-sunglasses') prog.equipped.sunglasses = true;
      else if (item.id === 'e02_sunset_cat_headset' || item.id === 'sunset-cat-headphones') prog.equipped.headphones = true;
      broadcastProgression();
      playWarmAtelierSound('bell', Boolean(settings.soundMuted));
      showToast(`已给 ${myFactionMeta.catName} 佩戴「${item.name}」！`);
      renderView();
    });
  });

  document.getElementById('btn-faction-refresh')?.addEventListener('click', async () => {
    const nextBoard = await syncFactionWeeklyTick({ faction: myFaction, delta: 0 });
    cachedFactionBoard = nextBoard;
    showToast(nextBoard.source === 'remote' ? '三猫周阵营榜已同步最新战况' : '离线模式：展示本地三猫阵营累计');
    renderView();
  });

  document.getElementById('btn-claim-champ')?.addEventListener('click', (ev) => {
    const wk = (ev.currentTarget as HTMLButtonElement).dataset.week || '';
    if (!wk) return;
    markWeeklyChampionStickerClaimed(wk);
    const s = loadSoloRewards();
    if (!s.unlockedIds.includes('l02_seaside_purr_plaque')) {
      s.unlockedIds = [...s.unlockedIds, 'l02_seaside_purr_plaque'];
    }
    saveSoloRewards(s);
    prog.score += 15;
    broadcastProgression();
    playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
    showToast(`已领取 ${wk} 冠军海边限定贴纸！`);
    renderView();
  });

  const handleExportPoster = async () => {
    try {
      const { renderShellBattlePoster } = await import('./social/shellPoster');
      const canvas = await renderShellBattlePoster({
        faction: myFaction,
        todayKeys: solo.todayKeys,
        totalKeys: solo.totalKeys,
        unlockedCount: solo.unlockedIds.length,
        totalPoolCount: lootPool.length,
        latestReward: latestRewardItem,
        board,
      });
      lastBattlePosterUrl = canvas.toDataURL('image/png');
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const mode = await copyOrDownloadPoster(blob, `momoyu-shell-battle-${board.weekKey}.png`);
        showToast(mode === 'copied' ? '已复制 900×1200 战报晒图卡到剪贴板' : '已导出 900×1200 战报晒图卡 PNG');
      }
      renderView();
    } catch (err) {
      showToast(`生成战报晒图卡失败：${String(err)}`, true);
    }
  };
  document.getElementById('btn-shell-export-poster')?.addEventListener('click', () => void handleExportPoster());
  document.getElementById('btn-shell-export-poster-inline')?.addEventListener('click', () => void handleExportPoster());

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-track]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stampTrack = (btn.dataset.track as UnlockTrack) || 'invite';
      renderView();
    });
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-go-unlock]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeView = btn.dataset.goUnlock === 'invite' ? 'add' : 'friends';
      renderView();
    });
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-equip-reward]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.equipReward;
      if (id === 'sunglasses') prog.equipped.sunglasses = true;
      else if (id === 'headphones') prog.equipped.headphones = true;
      else if (id === 'crown') prog.equipped.crown = true;
      else if (id === 'kb_matcha') prog.equipped.keyboardTheme = 'matcha';
      else if (id === 'breed_golden_chinchilla') {
        clearTryOnIfExternalBreedChanged('golden-chinchilla');
        void applySettingsPatch({ catBreed: 'golden-chinchilla' });
      } else if (id === 'breed_sakura_mochi') {
        clearTryOnIfExternalBreedChanged('sakura-mochi');
        void applySettingsPatch({ catBreed: 'sakura-mochi' });
      }
      broadcastProgression();
      showToast('已生效！看看桌面小猫的新造型～');
      activeView = 'cats';
      renderView();
    });
  });
}

function collectCatCapabilities(): Array<{ label: string; accent?: boolean }> {
  const caps: Array<{ label: string; accent?: boolean }> = [];
  if (isCustomCatId(settings.catBreed)) caps.push({ label: '专属捏脸', accent: true });
  if (prog.equipped.headphones) caps.push({ label: '降噪耳机', accent: true });
  else if (isRewardUnlocked(prog, 'headphones')) caps.push({ label: '耳机已解' });
  if (prog.equipped.sunglasses) caps.push({ label: '琥珀墨镜', accent: true });
  else if (isRewardUnlocked(prog, 'sunglasses')) caps.push({ label: '墨镜已解' });
  if (prog.equipped.crown) caps.push({ label: '摸鱼皇冠', accent: true });
  if (isRewardUnlocked(prog, 'move_coffee')) caps.push({ label: '递冰美式' });
  if (isRewardUnlocked(prog, 'move_fireworks')) caps.push({ label: '齐放烟花' });
  if (prog.equipped.keyboardTheme === 'matcha') caps.push({ label: '抹茶键盘' });
  if (pluginSnapshot.enabled.includes('travel-frog')) caps.push({ label: '出门采风' });
  if (caps.length === 0) {
    caps.push({ label: '双爪拍键' }, { label: '桌面串门' });
  }
  return caps;
}

let deskOptionsOpen = false;

function renderCatsGallery(): void {
  const breedMeta = getBreedMeta(settings.catBreed);
  const myName = (home?.profile.name || summary?.petName || breedMeta.name).trim();
  const myId = home?.profile.id || summary?.petId || '';
  const lv = getCatLevelInfo(prog.score);
  const nextGoal = getNextMilestone(prog);
  const unlockedCount = getUnlockedCount(prog);
  const fixedMode = settings.catBreed === 'naiwa' ? '3d' : settings.catBreed === 'dafeiyu' ? '2d' : null;
  const tag = resolveCatNameTagEntry(settings.catBreed, settings.catNameTags, breedMeta.name, !isCustomCatId(settings.catBreed));
  const allCaps = collectCatCapabilities();
  const visibleCaps = allCaps.slice(0, 4);
  const extraCapCount = Math.max(0, allCaps.length - 4);

  const hasCustomThumb = Boolean(getCustomCatThumb());
  const quickBreeds = [
    ...(hasCustomThumb ? [{ id: CUSTOM_CAT_ID, label: '专属猫' }] : []),
    ...['ragdoll', 'calico', 'black', 'orange-tabby']
      .slice(0, hasCustomThumb ? 3 : 4)
      .map(id => ({ id, label: getBreedMeta(id).name })),
  ];
  const pendingBoxCount = loadSoloRewards().pendingBoxes.length;

  const kbTheme =
    prog.equipped.keyboardTheme === 'matcha'
      ? 'matcha'
      : settings.whiteKeyboard === false
        ? 'dark'
        : 'white';
  const kbLabel = kbTheme === 'matcha' ? '抹茶绿' : kbTheme === 'dark' ? '深空黑' : '奶油白';
  const collarLabels: Record<string, string> = {
    none: '不戴项圈',
    red: '红铃铛',
    blue: '晴空蓝',
    pink: '樱花粉',
    green: '抹茶铃铛',
  };
  const collarLabel = collarLabels[settings.collarColor || 'none'] || '不戴项圈';
  const myLoadout = getEffectiveMyLoadout();
  const wearLabels: string[] = [];
  if (settings.collarColor && settings.collarColor !== 'none') wearLabels.push(collarLabel);
  if (myLoadout.headTop) wearLabels.push('头饰');
  if (myLoadout.face) wearLabels.push('脸饰');
  if (myLoadout.neck && myLoadout.neck !== 'bell-collar') wearLabels.push('颈饰');
  if (myLoadout.headset) wearLabels.push('耳机');
  const hasMatcha = isRewardUnlocked(prog, 'kb_matcha');
  const hasGlasses = isRewardUnlocked(prog, 'sunglasses');
  const hasHeadset = isRewardUnlocked(prog, 'headphones');
  const hasCrown = isRewardUnlocked(prog, 'crown');
  const hasEngrave = isRewardUnlocked(prog, 'breed_sakura_mochi');
  const bodyKey = getBodyPresetKey();

  bodyEl.innerHTML = `
    <section class="cp-profile" aria-label="猫咪档案">
      <div class="cp-profile-ava">
        ${renderCatPortraitSvg(settings.catBreed, 58, settings.collarColor || 'none', { syncMine: true, framing: 'bust' })}
      </div>
      <div class="cp-profile-copy">
        <div class="cp-profile-top">
          ${editingMyName ? `<div class="cp-remark-inline">
            <input class="cp-remark-input" id="my-cat-name-input" value="${esc(myName)}" maxlength="12" aria-label="猫咪昵称" />
            <button type="button" class="cp-remark-save" id="btn-save-my-name">保存</button>${CANCEL_RENAME}
          </div>` : `<div class="cp-profile-name-row"><h1>${esc(myName)}</h1>
            <button class="cp-remark-btn" id="btn-edit-my-name" title="修改昵称" aria-label="修改昵称">${icon('pencil')}</button>
          </div>`}
          <div class="cp-mini-seg cp-dimension" ${editingMyName ? 'hidden' : ''} role="group" aria-label="桌宠模式">
            ${(['2d', '3d'] as const).map(mode => {
              const active = (fixedMode ?? settings.renderMode ?? '2d') === mode;
              const lock = fixedMode && !active ? `disabled title="当前角色仅支持 ${fixedMode.toUpperCase()}"` : '';
              return `<button data-render-mode="${mode}" aria-pressed="${active}" class="${active ? 'active' : ''}" ${lock}>${mode.toUpperCase()}</button>`;
            }).join('')}
          </div>
        </div>
        <span>${esc(breedMeta.name)} · Lv.${lv.level} · 互动值 ${prog.score}</span>
        ${myId ? `<div class="cp-id-row"><button class="cp-id-copy" id="btn-profile-copy-id" title="复制宠物 ID">ID: ${esc(myId)} ${icon('copy', 12)}</button></div>` : ''}
        ${wearLabels.length ? `<div class="cp-wear-tags">${wearLabels.slice(0, 3).map(t => `<span class="cp-wear-chip">${esc(t)}</span>`).join('')}</div>` : ''}
      </div>
    </section>
    ${FEATURE_FLAGS.catProfileCapabilities ? `<div class="cp-cap-row">${visibleCaps.map(c => `<span>${esc(c.label)}</span>`).join('')}${extraCapCount ? '+' + extraCapCount : ''}</div>` : ''}
    <div class="cp-studio-links">
      <button class="cp-btn" data-studio-tab="wear" id="btn-open-wear"><span class="cp-tile-l">${icon('shirt', 15)}配饰穿搭</span>${icon('next', 12)}</button>
      <button class="cp-btn primary" data-studio-tab="coat" id="btn-open-cat-studio"><span class="cp-tile-l">${icon('spark', 15)}捏脸工坊</span>${icon('next', 12)}</button>
    </div>
    <section class="cp-collection">
      <div class="cp-page-head">
        <h2 class="cp-section-title">换猫图鉴</h2>
        <button type="button" class="cp-link-btn" id="btn-toggle-all-breeds" aria-expanded="${showAllBreeds}">
          ${showAllBreeds ? '收起图鉴' : `全部 ${ATELIER_CAT_CATALOG.length} 品种`}${icon(showAllBreeds ? 'up' : 'next', 12)}
        </button>
      </div>
      <div class="cp-breeds ${showAllBreeds ? 'is-expanded' : ''}">
        ${(showAllBreeds
            ? [...quickBreeds.filter(b => b.id === CUSTOM_CAT_ID), ...ATELIER_CAT_CATALOG.map(b => ({ id: b.id, label: b.name }))]
            : quickBreeds).map(cat => {
          const meta = getBreedMeta(cat.id);
          const locked = !!meta.unlockRewardId && !isRewardUnlocked(prog, meta.unlockRewardId);
          const selected = settings.catBreed === cat.id;
          return `<button type="button" class="cp-breed ${locked ? 'is-locked' : ''}" data-pick-breed="${cat.id}" aria-pressed="${selected}" title="${esc(meta.unlockHint || meta.vibe)}">
            ${renderCatPortraitSvg(cat.id, 42, selected ? settings.collarColor || 'none' : 'none', { syncMine: selected, framing: 'bust' })}
            <span>${esc(cat.label)}</span>
            ${locked || selected ? `<i>${icon(locked ? 'lock' : 'check', 11)}</i>` : ''}
          </button>`;
        }).join('')}
      </div>
    </section>
    <details class="cp-desk-options" ${deskOptionsOpen ? 'open' : ''}>
      <summary>
        <span class="cp-desk-summary-copy">
          <strong>桌搭与项圈</strong>
          <small>${esc(kbLabel)}键盘 · ${esc(collarLabel)}</small>
        </span>
        ${icon('down', 14)}
      </summary>
      <div class="cp-options">
               ${
                 FEATURE_FLAGS.catBodyPresetSelector
                   ? `<div class="cp-ctrl-row">
                        <span>猫咪身材</span>
                        <div class="cp-mini-seg">
                          <button type="button" class="${bodyKey === 'standard' ? 'active' : ''}" data-body="standard">修长</button>
                          <button type="button" class="${bodyKey === 'slim' ? 'active' : ''}" data-body="slim">幼猫</button>
                          <button type="button" class="${bodyKey === 'chubby' ? 'active' : ''}" data-body="chubby">圆润</button>
                        </div>
                      </div>`
                   : ''
               }

               <div class="cp-ctrl-row">
                 <span>键盘配色</span>
                 <div class="cp-mini-seg">
                   <button type="button" class="${kbTheme === 'white' ? 'active' : ''}" data-kb="white">奶油白</button>
                   <button type="button" class="${kbTheme === 'dark' ? 'active' : ''}" data-kb="dark">深空黑</button>
                   <button type="button" class="${kbTheme === 'matcha' ? 'active' : ''}" data-kb="matcha">${hasMatcha ? '抹茶' : `抹茶 ${ATELIER_ICONS.lock}`}</button>
                 </div>
               </div>

               ${(() => {
                 if (!isFeatureRolledOut('desk_fx_v1')) return '';
                 const dp = loadDeskPrefs();
                 return `
               <div class="cp-ctrl-row">
                 <span>键盘 RGB 流光</span>
                 <div class="cp-mini-seg" role="radiogroup" aria-label="键盘 RGB 流光">
                   <button type="button" class="${dp.keyboardRgbMode === 'off' ? 'active' : ''}" data-kb-rgb="off">关</button>
                   <button type="button" class="${dp.keyboardRgbMode === 'warm' ? 'active' : ''}" data-kb-rgb="warm">暖杏</button>
                   <button type="button" class="${dp.keyboardRgbMode === 'cyber' ? 'active' : ''}" data-kb-rgb="cyber">霓虹</button>
                   <button type="button" class="${dp.keyboardRgbMode === 'starlight' ? 'active' : ''}" data-kb-rgb="starlight">星光</button>
                 </div>
               </div>

               <div class="cp-ctrl-row">
                 <span>连击冒星星</span>
                 <button type="button" class="cp-switch ${dp.comboStarsEnabled ? 'on' : ''}" id="sw-combo-stars" aria-pressed="${dp.comboStarsEnabled}"></button>
               </div>`;
               })()}

               <div class="cp-ctrl-row">
                 <span>铃铛项圈</span>
                 <div class="cp-dots">
                   ${(['none', 'red', 'blue', 'pink', 'green'] as const)
                     .map((col) => {
                       const label = {none:'不戴',red:'红色',blue:'蓝色',pink:'粉色',green:'绿色'}[col];
                       return `<button class="cp-dot ${(settings.collarColor || 'none') === col ? 'active' : ''}" data-collar="${col}" title="${label}" aria-label="${label}"></button>`;
                     })
                     .join('')}
                 </div>
               </div>

               ${settings.collarColor && settings.collarColor !== 'none' && !isNonCatBreedId(settings.catBreed)
                 ? `<label class="cp-ctrl-row"><span>小鱼名牌</span><span class="cp-native-choice">
                      <select aria-label="小鱼名牌" id="cp-tag-material">
                        ${Object.entries({hidden:'不显示',silver:'拉丝钛银',gold:'香槟雾金',rose:'玫瑰金',cobalt:'宝石蓝',obsidian:'黑钛',cream:'奶油滴胶',crimson:'朱砂红'}).map(([key,label]) =>
                          `<option value="${key}" ${key === (tag.hidden ? 'hidden' : tag.material) ? 'selected' : ''}>${label}</option>`
                        ).join('')}
                      </select>${icon('down',14)}</span></label>` : ''}
               ${
                 hasEngrave && settings.collarColor && settings.collarColor !== 'none'
                   ? `<div class="cp-ctrl-row">
                        <span>项圈刻字</span>
                        <div class="cp-remark-inline">
                          <input class="cp-remark-input" id="collar-engrave-input" value="${esc(prog.equipped.collarTagText)}" placeholder="准点下班" maxlength="4" />
                          <button type="button" class="cp-remark-save" id="btn-save-engrave">刻上</button>
                        </div>
                      </div>`
                   : ''
               }

        <div class="cp-reward-set" role="group" aria-label="奖励穿戴">
          <span>奖励穿戴</span>
          <div class="cp-acc-pills">
            ${([
              ['sunglasses', 'glasses', '墨镜', hasGlasses],
              ['headphones', 'headset', '耳机', hasHeadset],
              ['crown', 'crown', '皇冠', hasCrown],
            ] as const).map(([id, glyph, name, unlocked]) => `
              <button type="button" data-acc="${id}" aria-pressed="${!!prog.equipped[id]}"
                aria-label="${name}${unlocked ? '' : '，查看解锁条件'}">
                ${icon(glyph, 16)}${name}${unlocked ? '' : icon('lock',13)}
              </button>`).join('')}
          </div>
        </div>
      </div>
    </details>
    <button type="button" class="cp-feed" id="btn-feed-churu">${icon('fish', 16)}喂${esc(myName)}吃一根猫条</button>

    ${
      FEATURE_FLAGS.catShellGrowthEntry
        ? `<!-- Section 3: Compact Full-Width Growth Rewards Card -->
           <div class="cp-growth-card">
             <div class="cp-growth-head">
               <div class="cp-growth-head-left">
                 <span class="cp-growth-ic">${ATELIER_ICONS.gift}</span>
                 <span>${
                   nextGoal.milestone
                     ? `下一档解锁：${esc(nextGoal.milestone.title)}`
                     : '全套 9 项成长奖励已解锁！'
                 }</span>
               </div>
               <span>${
                 nextGoal.milestone
                   ? `${Math.min(nextGoal.current, nextGoal.target)}/${nextGoal.target}`
                   : '已集齐'
               }</span>
             </div>
             <div class="cp-mile-bar"><progress class="cp-mile-fill" value="${nextGoal.pct}" max="100"></progress></div>
             <button type="button" class="cp-growth-entry-btn" id="btn-open-growth">
               <span class="cp-growth-entry-left">
                 ${ATELIER_ICONS.gift}
                 <span>海边贝壳礼盒 · 三猫阵营</span>
               </span>
               <span class="cp-growth-entry-right">
                 ${
                   pendingBoxCount > 0
                     ? `<span class="cp-growth-box-pill">${pendingBoxCount} 枚贝壳待拆</span><span class="cp-growth-chevron">${icon('next',14)}</span>`
                     : `<span class="cp-growth-more">查看图鉴${icon('next',14)}</span>`
                 }
               </span>
             </button>
           </div>`
        : ''
    }
  `;

  // Wire Profile Card events
  document.getElementById('btn-edit-my-name')?.addEventListener('click', () => {
    editingMyName = true;
    renderView();
    const inp = document.getElementById('my-cat-name-input') as HTMLInputElement | null;
    inp?.focus();
    inp?.select();
  });
  const commitMyName = async () => {
    const inp = document.getElementById('my-cat-name-input') as HTMLInputElement | null;
    const nextName = (inp?.value || '').trim().slice(0, 12);
    editingMyName = false;
    if (!nextName) {
      renderView();
      return;
    }
    const custom = isCustomCatId(settings.catBreed);
    let synced = false;
    if (isTauriDesktopEnv()) {
      try {
        await invoke('social_rpc', { operation: 'profile', payload: { name: nextName } });
        synced = true;
      } catch {
        if (!custom) {
          editingMyName = true;
          showToast('昵称未保存，请检查网络后重试', true);
          return;
        }
      }
    }
    if (custom) {
      try {
        localStorage.setItem(CUSTOM_CAT_NAME_STORAGE_KEY, nextName);
      } catch {
        if (!synced) {
          editingMyName = true;
          showToast('无法保存昵称，请重试', true);
          return;
        }
      }
    }
    if (home?.profile) home.profile.name = nextName;
    if (summary) summary.petName = nextName;
    if (synced && groupApi.getAuthTicket()) {
      void groupApi.syncProfile();
    }
    trackEvent('cat_rename', { len: nextName.length });
    showToast(synced ? '昵称已保存' : isTauriDesktopEnv() ? '昵称仅保存在本机' : '预览昵称已更新');
    renderView();
  };
  document.getElementById('btn-save-my-name')?.addEventListener('click', () => void commitMyName());
  document.getElementById('btn-remark-cancel')?.addEventListener('click', cancelRename);
  document.getElementById('my-cat-name-input')?.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') void commitMyName();
    else if (e.key === 'Escape') cancelRename();
  });
  document.getElementById('btn-profile-copy-id')?.addEventListener('click', async () => {
    if (!myId) return;
    try {
      await navigator.clipboard.writeText(myId);
      showToast('宠物 ID 已复制');
    } catch {
      showToast('无法访问剪贴板，请手动复制宠物 ID', true);
    }
  });

  // Wire Studio CTA & Expand toggle
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-studio-tab]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const tab = btn.dataset.studioTab === 'wear' ? 'wear' : 'coat';
      trackEvent('studio_open', { source: 'my_cat_tab', tab });
      if (!isTauriDesktopEnv()) {
        const studio = window.open('', 'momoyu-cat-studio', 'width=780,height=560');
        if (!studio) return showToast('请允许打开工坊窗口', true);
        try {
          if (studio.location.origin === location.origin && studio.location.pathname === '/cat-studio.html') {
            studio.postMessage({ type: 'momoyu-cat-studio-opened', tab }, location.origin);
            studio.focus();
            return;
          }
        } catch { /* Reuse a named window only through the same-origin route. */ }
        studio.location.href = `/cat-studio.html?tab=${tab}&breed=${encodeURIComponent(settings.catBreed)}`;
        return;
      }
      try {
        rememberStudioTab(tab);
        applySubwindowAlwaysOnTop(false);
        await invoke('open_cat_studio_window', { tab });
      } catch (error) {
        scheduleSubwindowAlwaysOnTop(() => companionPinned);
        showToast(`未能打开工坊 · ${String(error)}`, true);
      }
    });
  });
  const options = bodyEl.querySelector<HTMLDetailsElement>('.cp-desk-options');
  options?.addEventListener('toggle', () => { if (options.isConnected) deskOptionsOpen = options.open; });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-render-mode]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const renderMode = btn.dataset.renderMode === '3d' ? '3d' : '2d';
      await applySettingsPatch({ renderMode });
      if (activeView === 'cats') renderView();
    });
  });
  document.getElementById('btn-toggle-all-breeds')?.addEventListener('click', () => {
    showAllBreeds = !showAllBreeds;
    renderView();
  });

  // Wire Growth Card
  document.getElementById('btn-open-growth')?.addEventListener('click', () => {
    activeView = 'stamps';
    renderView();
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-pick-breed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.pickBreed || 'ragdoll';
      if (isCustomCatId(id)) {
        clearTryOnIfExternalBreedChanged(id);
        playWarmAtelierSound('bell', Boolean(settings.soundMuted));
        void invoke('apply_wardrobe_skin', { id }).catch(() => {
          void applySettingsPatch({ catBreed: id });
        });
        settings.catBreed = id;
        renderView();
        return;
      }
      const meta = getBreedMeta(id);
      if (meta.unlockRewardId && !isRewardUnlocked(prog, meta.unlockRewardId)) {
        showToast(meta.unlockHint || '尚未解锁，请到「成长奖励」查看条件');
        return;
      }
      clearTryOnIfExternalBreedChanged(id);
      playWarmAtelierSound('bell', Boolean(settings.soundMuted));
      void applySettingsPatch({ catBreed: id });
      void invoke('social_rpc', { operation: 'profile', payload: { breed: id } }).catch(() => {});
      if (groupApi.getAuthTicket()) {
        void groupApi.syncProfile();
      }
      renderView();
    });
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-body]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.body;
      const preset = key === 'slim' ? SLIM_PRESET : key === 'chubby' ? CHUBBY_PRESET : STANDARD_PRESET;
      saveAgilityTuning(preset);
      void emit('momoyu-agility-changed', preset).catch(() => {});
      renderView();
    });
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-kb]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.kb as 'white' | 'dark' | 'matcha';
      if (k === 'matcha' && !hasMatcha) {
        showToast('互动值满 80 分即可免费解锁「抹茶拿铁」65 机械键盘！');
        return;
      }
      prog.equipped.keyboardTheme = k;
      broadcastProgression();
      void applySettingsPatch({ whiteKeyboard: k !== 'dark' });
      renderView();
    });
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-kb-rgb]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = (btn.dataset.kbRgb as KeyboardRgbMode) || 'off';
      saveDeskPrefs({ keyboardRgbMode: mode });
      const names: Record<KeyboardRgbMode, string> = {
        off: '已关闭键盘流光',
        warm: '已切换键盘暖杏流光',
        cyber: '已切换键盘赛博霓虹流光',
        starlight: '已切换键盘呼吸星光',
      };
      showToast(names[mode] || '已更新键盘流光');
      renderView();
    });
  });

  document.getElementById('sw-combo-stars')?.addEventListener('click', () => {
    const cur = loadDeskPrefs();
    const next = !cur.comboStarsEnabled;
    saveDeskPrefs({ comboStarsEnabled: next });
    showToast(next ? '已开启打字 15+ 连击冒星星' : '已关闭打字连击冒星星');
    renderView();
  });

  bodyEl.querySelectorAll<HTMLElement>('[data-collar]').forEach((dot) => {
    dot.addEventListener('click', () => {
      void applySettingsPatch({ collarColor: dot.dataset.collar || 'none' });
      renderView();
    });
  });

  bodyEl.querySelector<HTMLSelectElement>('#cp-tag-material')?.addEventListener('change', (event) => {
    const material = (event.target as HTMLSelectElement).value;
    if (material !== 'hidden' && !isNameTagMaterial(material)) return;
    const entry = { ...tag, hidden: material === 'hidden', material: material === 'hidden' ? tag.material : material };
    void applySettingsPatch({ catNameTags: { ...settings.catNameTags, [settings.catBreed]: entry } });
  });
  document.getElementById('btn-save-engrave')?.addEventListener('click', () => {
    const inp = document.getElementById('collar-engrave-input') as HTMLInputElement | null;
    prog.equipped.collarTagText = (inp?.value || '').trim().slice(0, 4);
    broadcastProgression();
    showToast(prog.equipped.collarTagText ? `已刻上「${prog.equipped.collarTagText}」` : '已恢复默认铭牌');
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-acc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const acc = btn.dataset.acc as 'sunglasses' | 'headphones' | 'crown';
      if (acc === 'sunglasses' && !hasGlasses) {
        showToast('互动值满 30 分即可免费解锁限定琥珀小墨镜！');
        return;
      }
      if (acc === 'headphones' && !hasHeadset) {
        showToast('成功邀请 1 位工位搭子即可双方免费解锁工位降噪耳机！');
        return;
      }
      if (acc === 'crown' && !hasCrown) {
        showToast('累计邀请 5 位工位搭子即可解锁摸鱼大王动态金皇冠！');
        return;
      }
      prog.equipped[acc] = !prog.equipped[acc];
      broadcastProgression();
      if (groupApi.getAuthTicket()) {
        void groupApi.syncProfile();
      }
      playWarmAtelierSound('boop', Boolean(settings.soundMuted));
      renderView();
    });
  });

  document.getElementById('btn-feed-churu')?.addEventListener('click', () => {
    playWarmAtelierSound('bell', Boolean(settings.soundMuted));
    void invoke('start_treat_feed_from_menu', { flavor: 'tuna' }).catch(() => {});
    markAutostartNudgeEligible();
    renderAutostartNudge();
    showToast('已投喂金枪鱼猫条，快看桌面小猫抱着吃！');
  });
}

function enrichInviteUrl(raw: string): string {
  const rawUrl = canonicalInvite(raw);
  const hashIdx = rawUrl.indexOf('#');
  const base = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
  const hash = hashIdx >= 0 ? rawUrl.slice(hashIdx) : '';
  const petName = (home?.profile.name || summary?.petName || '').trim().slice(0, 12);
  const breed = (settings.catBreed || 'ragdoll').trim();
  const qp = new URLSearchParams();
  if (breed) qp.set('b', breed);
  if (petName) qp.set('n', petName);
  const qs = qp.toString();
  const sep = base.includes('?') ? '&' : '?';
  return qs ? `${base}${sep}${qs}${hash}` : rawUrl;
}

interface GeneratedInvitePostcardState {
  blob: Blob;
  objectUrl: string;
  inviteUrl: string;
  shareText: string;
  petId: string;
  copiedOnGenerate: boolean;
}

let generatedInvitePostcard: GeneratedInvitePostcardState | null = null;
let invitePostcardBackdropEl: HTMLDivElement | null = null;
let invitePostcardBusy = false;

async function copyTextFallback(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.className = 'cp-copy-scratch';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function closeInvitePostcardPreview(): void {
  if (generatedInvitePostcard?.objectUrl) {
    URL.revokeObjectURL(generatedInvitePostcard.objectUrl);
  }
  generatedInvitePostcard = null;
  if (invitePostcardBackdropEl) {
    invitePostcardBackdropEl.classList.add('hidden');
    invitePostcardBackdropEl.innerHTML = '';
  }
}

function openInvitePostcardPreview(state: GeneratedInvitePostcardState): void {
  if (generatedInvitePostcard?.objectUrl && generatedInvitePostcard.objectUrl !== state.objectUrl) {
    URL.revokeObjectURL(generatedInvitePostcard.objectUrl);
  }
  generatedInvitePostcard = state;

  if (!invitePostcardBackdropEl) {
    const backdrop = document.createElement('div');
    backdrop.id = 'cp-postcard-backdrop';
    backdrop.className = 'cp-postcard-backdrop hidden';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '邀请明信片预览');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeInvitePostcardPreview();
    });
    shellEl.appendChild(backdrop);
    invitePostcardBackdropEl = backdrop;
  }

  const badgeText = state.copiedOnGenerate ? '已复制图片 · 已附带链接' : '明信片已生成 · 已附带链接';
  invitePostcardBackdropEl.classList.remove('hidden');
  invitePostcardBackdropEl.innerHTML = `
    <div class="cp-postcard-sheet" id="cp-postcard-sheet">
      <div class="cp-postcard-sheet-top">
        <div class="cp-postcard-sheet-title">
          <strong>邀请明信片</strong>
          <span class="cp-stamp green">${esc(badgeText)}</span>
        </div>
        <button type="button" class="cp-group-close-btn" id="btn-postcard-close" aria-label="关闭明信片预览">${icon('close', 15)}</button>
      </div>
      <div class="cp-postcard-sheet-body">
        <div class="cp-postcard-preview-frame">
          <img class="cp-postcard-preview-img" src="${state.objectUrl}" alt="邀请明信片预览" />
        </div>
        <div class="cp-postcard-link-box">
          <div class="cp-postcard-link-head">
            <span>附带邀请链接</span>
            <button type="button" class="cp-link-btn" id="btn-postcard-copy-link">${icon('copy', 13)}复制链接</button>
          </div>
          <input type="text" readonly class="cp-input cp-postcard-link-input" id="cp-postcard-link-input" aria-label="附带邀请链接" value="${esc(state.inviteUrl)}" />
        </div>
        <div class="cp-postcard-actions">
          <button type="button" class="cp-btn primary cp-postcard-share-btn" id="btn-postcard-copy-share">${icon('copy', 14)}复制邀请文案（含链接）</button>
          <div class="cp-quick-2">
            <button type="button" class="cp-btn" id="btn-postcard-copy-img">${icon('postcard', 14)}复制图片</button>
            <button type="button" class="cp-btn" id="btn-postcard-save-img">保存图片</button>
          </div>
        </div>
      </div>
    </div>
  `;

  invitePostcardBackdropEl.querySelector('#btn-postcard-close')?.addEventListener('click', () => {
    closeInvitePostcardPreview();
  });
  const linkInput = invitePostcardBackdropEl.querySelector<HTMLInputElement>('#cp-postcard-link-input');
  linkInput?.addEventListener('click', () => {
    linkInput.select();
  });
  invitePostcardBackdropEl.querySelector('#btn-postcard-copy-link')?.addEventListener('click', async () => {
    const ok = await copyTextFallback(state.inviteUrl);
    trackEvent('invite_copy', { via: 'postcard_link' });
    showToast(ok ? '邀请链接已复制，发给搭子打开即可互加！' : '请全选复制上方邀请链接', !ok);
  });
  invitePostcardBackdropEl.querySelector('#btn-postcard-copy-share')?.addEventListener('click', async () => {
    const ok = await copyTextFallback(state.shareText);
    trackEvent('invite_copy', { via: 'postcard_share_text' });
    showToast(ok ? '已复制带链接邀请文案，可直接和明信片一起发给好友！' : '复制失败，请手动复制上方邀请链接', !ok);
  });
  invitePostcardBackdropEl.querySelector('#btn-postcard-copy-img')?.addEventListener('click', async () => {
    const mode = await copyOrDownloadPoster(state.blob, `momoyu-invite-${Date.now()}.png`);
    showToast(
      mode === 'copied'
        ? '已复制明信片图片，可直接粘贴发送！'
        : '当前环境不支持直接复制图片，已为你保存明信片 PNG！',
    );
  });
  invitePostcardBackdropEl.querySelector('#btn-postcard-save-img')?.addEventListener('click', () => {
    downloadPosterBlob(state.blob, `momoyu-invite-${Date.now()}.png`);
    showToast('已保存 900×1200 暖纸邀请明信片 PNG！');
  });
}

async function resolveInviteUrlForShare(): Promise<string> {
  const myId = (home?.profile.id || summary?.petId || '').trim();
  const fallbackUrl =
    !isTauriDesktopEnv() && myId && myId !== '正在生成…'
      ? enrichInviteUrl(`${INVITE_PAGE}#preview-${myId}`)
      : enrichInviteUrl(INVITE_PAGE);
  if (!isTauriDesktopEnv()) {
    return fallbackUrl;
  }
  try {
    const res = await invoke<{ link?: string }>('social_rpc', { operation: 'invite', payload: {} });
    if (res?.link) {
      return enrichInviteUrl(res.link);
    }
  } catch {}
  return fallbackUrl;
}

async function triggerInvitePostcardPoster(): Promise<void> {
  if (invitePostcardBusy) return;
  invitePostcardBusy = true;
  const genBtn = document.getElementById('btn-gen-postcard') as HTMLButtonElement | null;
  const prevBtnHtml = genBtn?.innerHTML ?? '';
  if (genBtn) {
    genBtn.disabled = true;
    genBtn.textContent = '生成中…';
  }
  try {
    const inviteUrl = await resolveInviteUrlForShare();
    const meta = getBreedMeta(settings.catBreed);
    const petName = home?.profile.name || summary?.petName || '摸摸鱼';
    const petId = home?.profile.id || summary?.petId || 'MOMOYU';
    const blob = await generateInvitePostcardBlob({
      cat: {
        breedId: settings.catBreed,
        breedName: meta.name,
        petName,
        moodText: (home?.profile.mood || '摸鱼中').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, ''),
        collarColor: settings.collarColor,
        sunglasses: prog.equipped.sunglasses,
        headphones: prog.equipped.headphones,
        crown: prog.equipped.crown,
      },
      inviteUrl,
      petId,
    });
    const copiedOnGenerate = await copyPosterImageOnly(blob);
    const shareText = buildInvitePostcardShareText({ petName, inviteUrl, petId });
    const objectUrl = URL.createObjectURL(blob);
    openInvitePostcardPreview({
      blob,
      objectUrl,
      inviteUrl,
      shareText,
      petId,
      copiedOnGenerate,
    });
    trackEvent('invite_postcard_generated', { copied: copiedOnGenerate });
  } catch (e) {
    showToast(`生成明信片失败：${String(e)}`, true);
  } finally {
    invitePostcardBusy = false;
    if (genBtn && genBtn.isConnected) {
      genBtn.disabled = false;
      genBtn.innerHTML = prevBtnHtml;
    }
  }
}

function renderAddFriendView(): void {
  const myId = home?.profile.id || summary?.petId || '正在生成…';
  const addBackLabel = getViewLabel(peekReturnView('friends'));
  bodyEl.innerHTML = `
    <div class="cp-sub-hdr" data-tauri-drag-region>
      <button type="button" class="cp-sub-back" id="btn-add-back">${icon('back', 15)}${esc(addBackLabel)}</button>
      <span class="cp-sub-title">邀请搭子</span>
      <span class="cp-sub-spacer" aria-hidden="true"></span>
    </div>
    <section class="cp-card cp-invitation">
      <img src="${ATELIER_PROP_ART.envelope}" width="60" height="60" alt="">
      <h2>寄一张邀请明信片</h2>
      <p class="cp-note">成为搭子后，双方都能领到降噪耳机。</p>
      <div class="cp-quick-2">
        <button type="button" class="cp-btn primary" id="btn-gen-postcard">${icon('postcard')}生成明信片</button>
        <button type="button" class="cp-btn" id="btn-copy-invite-link">复制邀请链接</button>
      </div>
    </section>
    <h2>已有邀请</h2>
    <form id="cp-add-form">
      <input class="cp-input" id="cp-add-input" placeholder="好友 ID 或邀请链接" aria-label="好友 ID 或邀请链接" value="${esc(pendingAddFriendCode)}" />
      <button type="submit" class="cp-btn">添加</button>
    </form>
    <div class="cp-row">
      <span class="cp-note">我的 ID　${esc(myId)}</span>
      <button type="button" class="cp-link-btn" id="btn-copy-my-id">复制 ID</button>
    </div>
  `;

  document.getElementById('btn-add-back')?.addEventListener('click', () => {
    popSubview('friends');
  });
  document.getElementById('btn-gen-postcard')?.addEventListener('click', () => void triggerInvitePostcardPoster());
  document.getElementById('btn-copy-invite-link')?.addEventListener('click', async () => {
    try {
      const res = await invoke<{ link?: string }>('social_rpc', { operation: 'invite', payload: {} });
      const url = res?.link ? enrichInviteUrl(res.link) : INVITE_PAGE;
      await navigator.clipboard.writeText(url);
      trackEvent('invite_copy', { via: 'link' });
      showToast('邀请链接已复制，发给搭子粘贴即可互加！');
    } catch (e) {
      showToast(`生成链接失败：${String(e)}`, true);
    }
  });
  document.getElementById('btn-copy-my-id')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(myId);
      showToast(`已复制宠物 ID：${myId}`);
    } catch {}
  });
  document.getElementById('cp-add-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = document.getElementById('cp-add-input') as HTMLInputElement | null;
    const raw = (inp?.value || '').trim();
    if (!raw) return;
    try {
      if (raw.includes('http') || raw.includes('#') || raw.length >= 60) {
        await invoke('social_rpc', { operation: 'redeem', payload: { token: raw } });
        showToast('已通过邀请链接互为工位搭子！双方解锁「工位降噪耳机」');
      } else {
        await invoke('social_rpc', { operation: 'request', payload: { petId: raw.toUpperCase() } });
        showToast('已发出好友申请，等待对方确认');
      }
      if (inp) inp.value = '';
      await refreshHome(true);
      activeView = 'friends';
      renderView();
    } catch (err) {
      showToast(`添加失败：${String(err)}`, true);
    }
  });
}

const SETTINGS_CHEVRON_ICON = icon('down', 16);

function renderChatAppearance(): void {
  const root = document.getElementById('chat-appearance');
  if (!root) return;
  root.innerHTML = `<div class="cp-row">
      <div class="cp-ctrl-copy"><strong>工位低调聊天外观</strong></div>
      ${chatAppearance.style === 'regular' ? '' : `<button id="sw-im-mask-names" class="cp-switch ${chatAppearance.maskNames ? 'on' : ''}" role="switch" aria-checked="${chatAppearance.maskNames}" aria-label="昵称脱敏代号" title="昵称脱敏代号"></button>`}
    </div>
    <div class="cp-swatch-row" aria-label="聊天外观" role="group">
      ${(['regular','blue','green'] as const).map((style, index) =>
        `<button type="button" class="cp-swatch-btn ${chatAppearance.style === style ? 'active' : ''}" data-chat="${style}" title="${['跟随玻璃主题','清爽蓝白低调风','极简灰绿低调风'][index]}" aria-pressed="${chatAppearance.style === style}">${['常规','蓝白低调','灰绿低调'][index]}</button>`).join('')}
    </div>
    ${chatAppearance.style === 'regular' ? '' : '<small>右上角开关可开启「昵称脱敏代号」，上班聊天更隐蔽</small>'}`;
  for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-chat]')) {
    btn.onclick = () => {
      const style = btn.dataset.chat;
      if (isChatStyle(style)) changeChatAppearance({ style });
    };
  }
  root.querySelector('#sw-im-mask-names')?.addEventListener('click', () => {
    changeChatAppearance({ maskNames: !chatAppearance.maskNames });
  });
}

function revealExpandedContent(panel: HTMLElement): void {
  if (!panel.isConnected) return;
  const viewport = bodyEl.getBoundingClientRect();
  const rect = panel.getBoundingClientRect();
  const inset = 16;
  if (rect.top >= viewport.top + inset && rect.bottom <= viewport.bottom - inset) return;
  const offset = rect.height >= viewport.height - inset * 2 || rect.top < viewport.top + inset
    ? rect.top - viewport.top - inset : rect.bottom - viewport.bottom + inset;
  bodyEl.scrollBy({
    top: offset,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}

// Only a deliberate expansion should move the page. Rebuilding a previously open
// section in response to a settings event must not move the user's scroll position.
bodyEl.addEventListener('click', event => {
  const node = (event.target as Element | null)?.closest('summary')?.parentElement;
  if (!(node instanceof HTMLDetailsElement) || node.open || (activeView !== 'cats' && activeView !== 'settings')) return;
  requestAnimationFrame(() => { if (node.open) revealExpandedContent(node); });
});

function renderSettingsView(): void {
  const prevScrollTop = bodyEl.scrollTop;
  const prevMainScrollTop = bodyEl.querySelector<HTMLElement>('.cp-set-main')?.scrollTop ?? 0;
  const themeMode = loadAppleThemePreference();
  const autoDayNightMode = autoDayNightCtrl ? autoDayNightCtrl.getMode() : loadAutoDayNightMode();
  const autoDayNightOn = autoDayNightMode !== 'off';
  const autoDayNightStatus = autoDayNightCtrl
    ? autoDayNightCtrl.getStatusText()
    : formatAutoDayNightStatus(autoDayNightMode);
  const tactileThemes = getThemesByGroup('tactile');
  const glassThemes = getThemesByGroup('glass');
  const paletteThemes = getThemesByGroup('palette');
  const isWindows = detectHostOsPlatform() === 'win';
  const advancedOpen = bodyEl.querySelector<HTMLDetailsElement>('#cp-advanced')?.open ?? false;
  const themeOpen = bodyEl.querySelector<HTMLDetailsElement>('#cp-themes')?.open ?? false;
  const petWindowFoldOpen = bodyEl.querySelector<HTMLDetailsElement>('#cp-pet-window-fold')?.open ?? false;
  const selectedPalette = paletteThemes.find((theme) => themeMode === theme.id);
  const scalePct = scaleToSliderPct(settings.scale ?? DEFAULT_PET_SCALE);
  const passportMeta = buildSettingsCollapsibleMeta('passport');
  const obsMeta = buildSettingsCollapsibleMeta('obs', {
    obsEnabled: Boolean(settings.obsEnabled),
    obsAspect: obsAspectPref,
  });
  const passportOpen = Boolean(settingsSectionsExpanded.passport);
  const obsOpen = Boolean(settingsSectionsExpanded.obs);
  const cursorSupported = Boolean(cursorScope());
  const cursorActive = isCatCursorRunning();
  const isCursorOnly = desktopDisplayMode === 'cursor_only';
  const hotkeyDisplay = formatShortcutDisplay(settings.bossHotkey, 'Ctrl+Shift+H');
  const overview = buildVersionOverview(appVersion, hotStatus, hotContentPack, pendingUpdate);
  const storeManaged = isStoreManagedApp(hotStatus, pendingUpdate);
  const pathIssueGuide =
    !storeManaged && pendingUpdate?.installPathIssue
      ? describeInstallPathIssue(pendingUpdate.installPathIssue)
      : null;
  const ctrl = deriveUpdateControlState({
    busy: updateBusyMode,
    hotStatus,
    pendingUpdate,
    contentPack: hotContentPack,
    feedback: updateFeedback,
    enabledPluginCount: getVisibleEnabledPluginIds(pluginSnapshot.enabled).length,
    autoUpdateOnQuit: settings.autoUpdateOnQuit !== false,
  });
  const deskFxOn = isFeatureRolledOut('desk_fx_v1');
  const dp = deskFxOn ? loadDeskPrefs() : null;

  const petWindowRowsHtml = `
      ${settings.clickThroughLocked ? `<div class="cp-ctrl-row">
        <div class="cp-ctrl-copy"><strong>鼠标穿透中</strong><small>恢复后可以拖动和右键点猫</small></div>
        <button class="cp-btn" id="btn-unlock-pet">${icon('pointer', 16)}取消穿透</button>
      </div>` : ''}
      <div class="cp-ctrl-row">
        <span id="lbl-scale-pct">桌宠缩放 (${scalePct}%)</span>
        <input type="range" id="rng-scale" aria-labelledby="lbl-scale-pct" min="0" max="100" value="${scalePct}" />
        <button type="button" class="cp-link-btn" id="btn-reset-scale" title="恢复默认缩放 60%">重置</button>
      </div>
      <div class="cp-ctrl-row">
        <span>桌宠置顶</span>
        <button type="button" class="cp-switch ${settings.alwaysOnTop ? 'on' : ''}" id="sw-top"></button>
      </div>
      <div class="cp-ctrl-row">
        <span>全屏或共享屏幕时隐藏</span>
        <button type="button" class="cp-switch ${settings.autoHideOnMeeting !== false ? 'on' : ''}" id="sw-auto-hide-meeting"></button>
      </div>`;

  const petWindowSectionHtml = isCursorOnly
    ? `<details class="cp-settings-block cp-pet-window-fold" id="cp-pet-window-fold" ${petWindowFoldOpen ? 'open' : ''}>
        <summary><span>桌宠窗口选项</span><span class="cp-fold-meta">切回桌宠时生效${icon('down', 14)}</span></summary>
        <div class="cp-pet-window-fold-body">${petWindowRowsHtml}</div>
      </details>`
    : `<h2 class="cp-section-title">桌宠窗口</h2>
      <section class="cp-settings-block" id="cp-settings-pet-window-card">${petWindowRowsHtml}</section>`;

  const settingsBackLabel = getViewLabel(peekReturnView('toolbox'));
  const currentThemeMeta = getThemeOptionById(themeMode);

  bodyEl.innerHTML = `
    <div class="cp-sub-hdr" data-tauri-drag-region>
      <button type="button" class="cp-sub-back" id="btn-set-back">${icon('back', 15)}${esc(settingsBackLabel)}</button>
      <span class="cp-sub-title">设置</span>
      <span class="cp-sub-spacer" aria-hidden="true"></span>
    </div>
    <div class="cp-set-layout">
      <nav class="cp-set-nav" role="tablist" aria-label="设置分组">
        <button type="button" class="cp-set-nav-btn ${activeSettingsCategory === 'display' ? 'active' : ''}" id="btn-set-cat-display" data-set-cat="display" role="tab" aria-selected="${activeSettingsCategory === 'display'}">
          ${icon('palette', 15)}<span class="cp-set-nav-label">显示与外观</span>
          <small class="cp-set-nav-meta">${esc(isCursorOnly ? '仅光标' : (currentThemeMeta?.label || '主题'))}</small>
        </button>
        <button type="button" class="cp-set-nav-btn ${activeSettingsCategory === 'interaction' ? 'active' : ''}" id="btn-set-cat-interaction" data-set-cat="interaction" role="tab" aria-selected="${activeSettingsCategory === 'interaction'}">
          ${icon('sound', 15)}<span class="cp-set-nav-label">互动与声音</span>
          <small class="cp-set-nav-meta">${getQuietCatMode() ? '安静中' : '轻陪伴'}</small>
        </button>
        <button type="button" class="cp-set-nav-btn ${activeSettingsCategory === 'general' ? 'active' : ''}" id="btn-set-cat-general" data-set-cat="general" role="tab" aria-selected="${activeSettingsCategory === 'general'}">
          ${icon('sliders', 15)}<span class="cp-set-nav-label">通用与关于</span>
          ${ctrl.highlight ? '<span class="cp-set-nav-dot" aria-label="有可用更新"></span>' : `<small class="cp-set-nav-meta">v${esc(appVersion)}</small>`}
        </button>
      </nav>

      <div class="cp-set-main">
        <div class="cp-set-pane ${activeSettingsCategory === 'display' ? 'is-active' : ''}" data-set-pane="display" role="tabpanel" aria-labelledby="btn-set-cat-display" ${activeSettingsCategory === 'display' ? '' : 'hidden'}>
          <h2 class="cp-section-title">桌面展示形态</h2>
          <section class="cp-set-hero" id="cp-settings-display-mode" role="radiogroup" aria-label="桌面展示形态">
            <div class="cp-mode-grid">
              <button type="button" class="cp-mode-card ${!isCursorOnly ? 'is-active' : ''}" id="btn-mode-pet" data-display-mode="pet" role="radio" aria-checked="${!isCursorOnly}" ${busyDisplayMode || busyPluginId ? 'disabled' : ''}>
                <span class="cp-mode-top">
                  <span class="cp-mode-ico">${icon('cat', 18)}</span>
                  <span class="cp-mode-check" aria-hidden="true">${!isCursorOnly ? icon('check', 13) : ''}</span>
                </span>
                <strong class="cp-mode-title">桌宠陪伴</strong>
                <small class="cp-mode-desc">桌面小猫常驻，可自由搭配光标</small>
              </button>
              <button type="button" class="cp-mode-card ${isCursorOnly ? 'is-active' : ''}" id="btn-mode-cursor-only" data-display-mode="cursor_only" role="radio" aria-checked="${isCursorOnly}" ${!cursorSupported || busyDisplayMode || busyPluginId ? 'disabled' : ''}>
                <span class="cp-mode-top">
                  <span class="cp-mode-ico">${icon('pointer', 18)}</span>
                  <span class="cp-mode-check" aria-hidden="true">${isCursorOnly ? icon('check', 13) : ''}</span>
                </span>
                <strong class="cp-mode-title">仅用猫咪光标</strong>
                <small class="cp-mode-desc">${cursorSupported ? '隐藏桌宠，专注全局猫咪光标' : '当前系统暂不支持全局光标'}</small>
              </button>
            </div>
            ${isCursorOnly ? `<div class="cp-mode-status-bar" id="cp-cursor-only-banner" role="status">
              <span class="cp-mode-status-dot" aria-hidden="true"></span>
              <span class="cp-mode-status-copy">${cursorActive ? '仅猫咪光标运行中' : '桌宠已隐藏'} · 点托盘或 ${esc(hotkeyDisplay)} 可随时恢复桌宠</span>
              <button type="button" class="cp-link-btn" id="btn-mode-restore-pet">恢复桌宠</button>
            </div>` : ''}
          </section>

          ${cursorSupported ? `<h2 class="cp-section-title">全局猫咪光标</h2>${renderCursorSwitch(pluginSnapshot, !!busyPluginId || busyDisplayMode, { omitHeading: true })}` : ''}

          <h2 class="cp-section-title">外观与主题</h2>
          <section class="cp-settings-block cp-theme-card" id="cp-settings-general-card">
            <div class="cp-theme-subblock">
              <div class="cp-theme-subhead">
                <strong>特色质感主题</strong>
                <small>手工像素顶栏与立体键帽</small>
              </div>
              <div class="cp-daynight-bar ${autoDayNightOn ? 'is-on' : ''}" id="cp-auto-daynight-bar">
                <div class="cp-daynight-top">
                  <div class="cp-daynight-copy">
                    <i class="cp-daynight-ico" aria-hidden="true">${icon(themeMode === 'starlight' ? 'moon' : 'sun', 13)}</i>
                    <div class="cp-daynight-text">
                      <strong>随昼夜自动切换</strong>
                      <span class="cp-daynight-status" id="cp-auto-daynight-status">${esc(autoDayNightStatus)}</span>
                    </div>
                  </div>
                  <button type="button" class="cp-switch ${autoDayNightOn ? 'on' : ''}" id="sw-auto-daynight" aria-pressed="${autoDayNightOn}" aria-label="随昼夜自动切换"></button>
                </div>
                ${autoDayNightOn ? `<div class="cp-daynight-modes" role="radiogroup" aria-label="昼夜自动切换方式">
                  <button type="button" class="cp-daynight-mode-btn ${autoDayNightMode === 'schedule' ? 'active' : ''}" data-daynight-mode="schedule" role="radio" aria-checked="${autoDayNightMode === 'schedule'}">06:30 / 18:30 定时</button>
                  <button type="button" class="cp-daynight-mode-btn ${autoDayNightMode === 'system' ? 'active' : ''}" data-daynight-mode="system" role="radio" aria-checked="${autoDayNightMode === 'system'}">跟随系统深浅色</button>
                </div>` : ''}
              </div>
              <div class="cp-tactile-grid" role="group" aria-label="特色质感主题">
                ${tactileThemes.map((opt) => {
                  const active = themeMode === opt.id;
                  return `<button type="button" class="cp-tactile-card ${active ? 'is-active' : ''}" data-theme="${opt.id}" data-tactile-theme="${opt.id}" aria-pressed="${active}">
                    <span class="cp-tactile-sky" aria-hidden="true">
                      <span class="cp-tactile-keycap"></span>
                    </span>
                    <span class="cp-tactile-meta">
                      <span class="cp-tactile-title-row">
                        <strong>${esc(opt.label)}</strong>
                        ${active ? `<span class="cp-tactile-active-mark">${icon('check', 11)}使用中</span>` : (opt.badge ? `<span class="cp-tactile-tag">${esc(opt.badge)}</span>` : '')}
                      </span>
                      <small>${esc(opt.subtitle || '')}</small>
                    </span>
                  </button>`;
                }).join('')}
              </div>
            </div>

            <div class="cp-theme-subblock">
              <div class="cp-ctrl-row cp-glass-theme-row">
                <div class="cp-ctrl-copy"><strong>极简毛玻璃</strong></div>
                <div class="cp-swatch-row" role="group" aria-label="极简毛玻璃">
                  ${glassThemes.map((opt) => {
                    const active = themeMode === opt.id;
                    return `<button type="button" class="cp-swatch-btn ${active ? 'active' : ''}" data-theme="${opt.id}" aria-pressed="${active}">${esc(opt.label)}</button>`;
                  }).join('')}
                </div>
              </div>
            </div>

            <details id="cp-themes" ${themeOpen || Boolean(selectedPalette) ? 'open' : ''}>
              <summary>更多配色<span>${esc(selectedPalette ? selectedPalette.label : `${paletteThemes.length} 款柔和色板`)}${icon('down', 14)}</span></summary>
              <div class="cp-theme-grid" role="group" aria-label="更多配色">
                ${paletteThemes.map((opt) => `<button type="button" class="cp-theme-pill" data-theme="${opt.id}" aria-pressed="${themeMode === opt.id}">
                   <i></i><span>${esc(opt.label)}</span>
                 </button>`).join('')}
              </div>
            </details>

            <div id="chat-appearance"></div>
          </section>

          ${petWindowSectionHtml}
        </div>

        <div class="cp-set-pane ${activeSettingsCategory === 'interaction' ? 'is-active' : ''}" data-set-pane="interaction" role="tabpanel" aria-labelledby="btn-set-cat-interaction" ${activeSettingsCategory === 'interaction' ? '' : 'hidden'}>
          <h2 class="cp-section-title">陪伴与互动</h2>
          <section class="cp-settings-block">
            <div class="cp-ctrl-row cp-quiet-mode-row" id="row-quiet-cat-mode">
              <div class="cp-ctrl-copy">
                <strong>安静养猫</strong>
                <small>${FEATURE_FLAGS.weeklyFoldBar ? '关闭广场回馈、摸头纸条与周五周报' : '关闭广场回馈与摸头纸条'}</small>
              </div>
              <button type="button" class="cp-switch ${getQuietCatMode() ? 'on' : ''}" id="sw-quiet-cat" aria-pressed="${getQuietCatMode()}"></button>
            </div>

            <div class="cp-ctrl-row" id="row-system-op-reactions">
              <div class="cp-ctrl-copy">
                <strong>桌面操作小反应</strong>
                <small>复制粘贴、截屏、清空废纸篓等 7 项互动彩蛋</small>
              </div>
              <button type="button" class="cp-switch ${settings.systemOpReactionsEnabled !== false ? 'on' : ''}" id="sw-system-op-reactions"></button>
            </div>

            <div class="cp-ctrl-row cp-fx-style-row" id="row-fx-handover-gag">
              <span>换猫大招</span>
              <div class="cp-mini-seg cp-fx-style-seg" role="radiogroup" aria-label="换猫大招">
                ${FX_HANDOVER_GAG_OPTIONS.map((opt) => {
                  const active = getHandoverGagPreference() === opt.id;
                  return `<button type="button" class="${active ? 'active' : ''}" data-fx-gag="${opt.id}" role="radio" aria-checked="${active ? 'true' : 'false'}" title="${esc(opt.hint)}">${esc(opt.shortLabel)}</button>`;
                }).join('')}
              </div>
            </div>
          </section>

          <h2 class="cp-section-title">声音与轻提醒</h2>
          <section class="cp-settings-block">
            <div class="cp-ctrl-row">
              <div class="cp-ctrl-copy">
                <strong>敲键音效</strong>
                <small>打字时伴随轻柔机械敲击反馈</small>
              </div>
              <button type="button" class="cp-switch ${settings.typingSoundEnabled ? 'on' : ''}" id="sw-typing-sound"></button>
            </div>
            ${resolveHapticSettingVisibility(hapticCapabilities) ? `
            <div class="cp-ctrl-row" id="row-haptic-purr">
              <div class="cp-ctrl-copy">
                <strong>触控板呼噜反馈</strong>
                <small>摸头或喂猫条时，触控板发出细腻微震动</small>
              </div>
              <div class="cp-inline cp-haptic-controls">
                <button type="button" class="cp-link-btn cp-haptic-test-btn" id="btn-test-haptic-purr" ${settings.hapticPurrEnabled === false ? 'disabled' : ''}>试摸一下</button>
                <button type="button" class="cp-switch ${settings.hapticPurrEnabled !== false ? 'on' : ''}" id="sw-haptic-purr" aria-pressed="${settings.hapticPurrEnabled !== false}" aria-label="触控板呼噜反馈"></button>
              </div>
            </div>` : ''}
            ${dp ? `
            <div class="cp-ctrl-row">
              <span>拍玻璃喝水提醒</span>
              <div class="cp-mini-seg" role="radiogroup" aria-label="拍玻璃喝水提醒">
                <button type="button" class="${dp.hydrateReminderMinutes === 0 ? 'active' : ''}" data-hydrate-min="0">关</button>
                <button type="button" class="${dp.hydrateReminderMinutes === 45 ? 'active' : ''}" data-hydrate-min="45">45分</button>
                <button type="button" class="${dp.hydrateReminderMinutes === 60 ? 'active' : ''}" data-hydrate-min="60">60分</button>
              </div>
            </div>
            <div class="cp-ctrl-row">
              <span>节假日自动限定头饰</span>
              <button type="button" class="cp-switch ${dp.holidayHeadwearEnabled ? 'on' : ''}" id="sw-holiday-headwear" aria-pressed="${dp.holidayHeadwearEnabled}"></button>
            </div>
            <div class="cp-ctrl-row">
              <span>鼠标经过自动柔化透明</span>
              <button type="button" class="cp-switch ${dp.softHoverFadeEnabled ? 'on' : ''}" id="sw-soft-hover-fade" aria-pressed="${dp.softHoverFadeEnabled}"></button>
            </div>
            <div class="cp-desk-prefs-tip">小贴士：把小猫拖到屏幕左右边缘松手，它会自动扒边偷看。</div>` : ''}
          </section>
        </div>

        <div class="cp-set-pane ${activeSettingsCategory === 'general' ? 'is-active' : ''}" data-set-pane="general" role="tabpanel" aria-labelledby="btn-set-cat-general" ${activeSettingsCategory === 'general' ? '' : 'hidden'}>
          <h2 class="cp-section-title">启动与快捷键</h2>
          <section class="cp-settings-block">
            <div class="cp-ctrl-row">
              <span>开机自启</span>
              <button type="button" class="cp-switch ${settings.autostart ? 'on' : ''}" id="sw-autostart"></button>
            </div>
            <div class="cp-ctrl-row">
              <span>隐藏与唤回</span>
              <div class="cp-inline">
                <span class="cp-hotkey-badge">${esc(hotkeyDisplay)}</span>
                <button type="button" class="cp-link-btn" id="btn-test-boss-key">试用</button>
              </div>
            </div>
            ${FEATURE_FLAGS.settingsClipboardCompress
              ? `<div class="cp-ctrl-row">
                   <span>剪贴板一键压图</span>
                   <div class="cp-inline">
                     <span class="cp-hotkey-badge">${esc(formatShortcutDisplay(settings.clipboardCompressHotkey, ''))}</span>
                     <button type="button" class="cp-link-btn" id="btn-run-clip-compress">立即压</button>
                   </div>
                 </div>`
              : ''}
          </section>

          <h2 class="cp-section-title">版本与社群</h2>
          <div class="cp-card cp-version-card" id="cp-settings-version-card">
            <div class="cp-version-top">
              <div class="cp-version-title-row">
                <strong class="cp-version-title" id="settings-version-title">${esc(overview.experiencePatchLabel ? '摸摸鱼 v' + overview.experiencePatchLabel : overview.brandVersionLabel)}</strong>
                <span class="cp-version-badge tone-${overview.statusTone}" id="settings-version-badge">${esc(overview.statusBadge)}</span>
              </div>
              <button type="button" class="cp-version-btn ${ctrl.highlight ? 'has-update' : ''}" id="btn-settings-check-update" ${ctrl.disabled ? 'disabled' : ''}>${esc(ctrl.settingsButtonLabel)}</button>
            </div>
            <div class="cp-version-feedback tone-${ctrl.feedbackTone}" id="settings-update-feedback" role="status" aria-live="polite">${esc(ctrl.feedbackText)}</div>
            ${pathIssueGuide ? `<div class="cp-version-path-guide" id="cp-settings-path-issue">
              <strong>${esc(pathIssueGuide.title)}</strong>
              <p>${esc(pathIssueGuide.body)}</p>
              <div class="cp-version-path-actions">
                <button type="button" class="cp-version-btn has-update" id="btn-settings-reveal-apps">${esc(pathIssueGuide.buttonLabel)}</button>
              </div>
            </div>` : ''}
            ${!storeManaged ? `<div class="cp-version-toggle-row">
              <div class="cp-version-toggle-copy">
                <strong>后台自动准备更新，退出时静默安装</strong>
                <small>空闲时自动准备好新版，关闭摸摸鱼时无感升级</small>
              </div>
              <button type="button" class="cp-switch ${settings.autoUpdateOnQuit !== false ? 'on' : ''}" id="sw-auto-update-on-quit"></button>
            </div>` : ''}
            <details class="cp-version-details">
              <summary class="cp-version-summary">关于与版本说明</summary>
              <div class="cp-version-extra">
                ${esc(overview.channelLabel)}${overview.contentVersionLabel ? ` · 内容版本 ${esc(overview.contentVersionLabel)}` : ''}${overview.experiencePatchLabel ? ` · 体验修订 ${esc(overview.experiencePatchLabel)}` : ''}
              </div>
              <div class="cp-version-extra">
                <button type="button" class="cp-version-btn" id="btn-copy-diagnostics">复制脱敏诊断信息</button>
                <button type="button" class="cp-version-btn" id="btn-reset-interface">重置界面缓存</button>
              </div>
            </details>
          </div>

          ${FEATURE_FLAGS.settingsCommunityEntry
            ? `<button type="button" class="cp-card cp-community-settings-row" id="btn-settings-community-entry">
                 <img src="${ATELIER_PROP_ART.envelope}" alt="" aria-hidden="true" />
                 <span class="cp-community-settings-copy">
                   <strong>猫友群 &amp; 小猫许愿箱</strong>
                   <small>找工位搭子 · 许愿新帽子 · 报小毛病</small>
                 </span>
                 <span class="cp-enter-pill">打开${icon('next', 14)}</span>
               </button>`
            : ''}

          <details class="cp-advanced" id="cp-advanced" ${advancedOpen ? 'open' : ''}>
            <summary>高级 / 开发者${icon('down', 16)}</summary>
            ${renderDesktopPreferences(settings, bodyEl, {
              mac: /Mac/i.test(navigator.platform || navigator.userAgent), windows: isWindows, cat: !isNonCatBreedId(settings.catBreed),
            })}
            <div class="cp-settings-block">
              ${isWindows ? `<div class="cp-ctrl-row"><span>管理员自启</span>
                <button class="cp-switch ${settings.autostartAdmin ? 'on' : ''}" id="sw-start-admin"></button>
              </div>` : ''}
              <div class="cp-ctrl-row"><span>MCP 接入</span>
                <button class="cp-switch ${settings.mcpEnabled ? 'on' : ''}" id="sw-mcp"></button>
              </div>
              <div class="cp-studio-links">
                <button class="cp-btn" id="copy-mcp">复制 MCP 配置</button>
                <button class="cp-btn" id="copy-hooks">复制 Hook 配置</button>
              </div>
            </div>
            <section class="cp-card cp-collapse-card ${passportOpen ? 'is-open' : ''}" id="${passportMeta.cardId}" data-settings-section="passport">
              <button
                type="button"
                class="cp-collapse-head"
                id="${passportMeta.toggleId}"
                data-collapse-toggle="passport"
                aria-expanded="${passportOpen ? 'true' : 'false'}"
                aria-controls="${passportMeta.panelId}"
              >
                <span class="cp-collapse-title">${esc(passportMeta.title)}</span>
                ${SETTINGS_CHEVRON_ICON}
              </button>
              <div
                class="cp-collapse-panel"
                id="${passportMeta.panelId}"
                aria-hidden="${passportOpen ? 'false' : 'true'}"
                ${passportOpen ? '' : 'inert'}
              >
                <div class="cp-collapse-panel-inner">
                  <div class="cp-collapse-content">
                    <div class="cp-collapse-desc">${FEATURE_FLAGS.growthStampsPage ? '无需注册账号，导出/粘贴口令即可同步全部搭子备注、互动值与 9 项成长奖励。' : '无需注册账号，导出/粘贴口令即可同步全部搭子备注与互动值。'}</div>
                    <button type="button" class="cp-btn primary" id="btn-export-pass">一键复制我的小猫护照口令</button>
                    <form class="cp-composer" id="cp-import-pass-form">
                      <input class="cp-input" id="cp-import-pass-input" placeholder="粘贴 MOMOYU-PASS-... 口令恢复" />
                      <button type="submit" class="cp-send-btn">恢复</button>
                    </form>
                  </div>
                </div>
              </div>
            </section>

            ${FEATURE_FLAGS.settingsObsCard
              ? `<section class="cp-card cp-collapse-card ${obsOpen ? 'is-open' : ''}" id="${obsMeta.cardId}" data-settings-section="obs">
                   <button
                     type="button"
                     class="cp-collapse-head"
                     id="${obsMeta.toggleId}"
                     data-collapse-toggle="obs"
                     aria-expanded="${obsOpen ? 'true' : 'false'}"
                     aria-controls="${obsMeta.panelId}"
                   >
                     <span class="cp-collapse-title">${esc(obsMeta.title)}</span>
                     ${settings.obsEnabled ? '<small>已开启</small>' : ''}
                     ${SETTINGS_CHEVRON_ICON}
                   </button>
                   <div
                     class="cp-collapse-panel"
                     id="${obsMeta.panelId}"
                     aria-hidden="${obsOpen ? 'false' : 'true'}"
                     ${obsOpen ? '' : 'inert'}
                   >
                     <div class="cp-collapse-panel-inner">
                       <div class="cp-collapse-content">
                         <div class="cp-ctrl-row">
                           <span>OBS 直播源</span>
                           <button type="button" class="cp-switch ${settings.obsEnabled ? 'on' : ''}" id="sw-obs"></button>
                         </div>
                         <div class="cp-ctrl-row">
                           <span>直播画幅布局</span>
                           <div class="cp-mini-seg">
                             <button type="button" class="${obsAspectPref === '16x9' ? 'active' : ''}" data-obs-aspect="16x9">横屏 16:9</button>
                             <button type="button" class="${obsAspectPref === '9x16' ? 'active' : ''}" data-obs-aspect="9x16">竖屏 9:16</button>
                           </div>
                         </div>
                         <div class="cp-ctrl-row">
                           <span>极淡角标「摸摸鱼 Momoyu」</span>
                           <button type="button" class="cp-switch ${obsWatermarkPref ? 'on' : ''}" id="sw-obs-watermark"></button>
                         </div>
                         <button type="button" class="cp-btn primary" id="btn-copy-obs-url">${settings.obsEnabled ? '复制 OBS 透明源链接' : '开启并复制 OBS 透明源链接'}</button>
                         <ol class="cp-obs-steps">
                           <li>打开 OBS → 来源点「+」选择「浏览器」</li>
                           <li>粘贴链接并设尺寸（横屏 640×360 / 竖屏 420×740）</li>
                           <li>透明底自动生效，打字与换装实时同步</li>
                         </ol>
                       </div>
                     </div>
                   </div>
                 </section>`
              : ''}
          </details>

          <button type="button" class="cp-quit-row" id="btn-quit-app">${icon('logout')}退出摸摸鱼</button>
        </div>
      </div>
    </div>
  `;

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-set-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.setCat as SettingsCategoryId | undefined;
      if (!cat || cat === activeSettingsCategory) return;
      activeSettingsCategory = cat;
      renderSettingsView();
      const setMain = bodyEl.querySelector<HTMLElement>('.cp-set-main');
      if (setMain) setMain.scrollTop = 0;
      bodyEl.scrollTop = 0;
    });
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-display-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.displayMode as DesktopDisplayMode | undefined;
      if (!mode || mode === desktopDisplayMode) return;
      void switchDesktopDisplayMode(mode);
    });
  });
  document.getElementById('btn-mode-restore-pet')?.addEventListener('click', () => {
    void switchDesktopDisplayMode('pet');
  });

  renderChatAppearance();
  for (const toggle of bodyEl.querySelectorAll<HTMLButtonElement>('.cp-switch')) {
    toggle.removeAttribute('aria-pressed');
    toggle.setAttribute('role', 'switch');
    toggle.setAttribute('aria-checked', String(toggle.classList.contains('on')));
    const existingLabel = toggle.getAttribute('aria-label')?.trim();
    if (!existingLabel) {
      const rowLabel =
        toggle.closest('.cp-ctrl-row')?.querySelector('strong,span')?.textContent?.trim() ||
        toggle.parentElement?.querySelector('strong,span')?.textContent?.trim();
      toggle.setAttribute('aria-label', rowLabel || '开关');
    }
  }
  bindDesktopPreferences(bodyEl, patch => { void applySettingsPatch(patch); });
  const nativeCommand = (id: string, command: string, success = '') => {
    document.getElementById(id)?.addEventListener('click', async () => {
      if (!isTauriDesktopEnv()) return showToast('请在桌面客户端使用此操作');
      try {
        await settingsWrite;
        await invoke(command);
        if (success) showToast(success);
      } catch (error) {
        showToast(`操作未完成 · ${String(error)}`, true);
      }
    });
  };
  nativeCommand('btn-tail-keys', 'open_tail_picker_from_menu');
  nativeCommand('btn-reset-position', 'reset_position', '桌宠位置已还原');
  nativeCommand('btn-desktop-shortcut', 'create_desktop_shortcut', '桌面快捷方式已创建');
  nativeCommand('btn-restart-admin', 'restart_as_admin');
  if (isTauriDesktopEnv()) {
    const trackpad = bodyEl.querySelector<HTMLButtonElement>('[data-desktop-pref="trackpadEnabled"]');
    if (trackpad) void invoke<boolean>('trackpad_unavailable').then(unavailable => {
      if (unavailable && !settings.trackpadEnabled) {
        trackpad.disabled = true;
        trackpad.title = '当前设备无法读取触控板';
      }
    }).catch(() => {});
    const restart = document.getElementById('btn-restart-admin');
    if (restart) void invoke<{supported:boolean; elevated:boolean}>('get_admin_status').then(status => {
      restart.hidden = !status.supported || status.elevated;
    }).catch(() => {});
  }
  document.getElementById('btn-quit-app')?.addEventListener('click', () => {
    void invoke('quit_app').catch(() => showToast('请在桌面客户端退出应用'));
  });
  document.getElementById('sw-mcp')?.addEventListener('click', () => {
    void applySettingsPatch({ mcpEnabled: !settings.mcpEnabled });
    renderSettingsView();
  });
  document.getElementById('sw-obs')?.addEventListener('click', () => {
    void applySettingsPatch({ obsEnabled: !settings.obsEnabled });
    renderSettingsView();
  });
  for (const [id, command] of [['copy-hooks', 'get_agent_hooks_config'], ['copy-mcp', 'get_mcp_config']]) {
    document.getElementById(id)?.addEventListener('click', async () => {
      try {
        const value = await invoke<string>(command);
        await navigator.clipboard.writeText(value);
        showToast('配置已复制');
      } catch {
        showToast('未能复制，请在桌面客户端重试', true);
      }
    });
  }

  if (prevScrollTop > 0) {
    bodyEl.scrollTop = prevScrollTop;
  }
  const setMainEl = bodyEl.querySelector<HTMLElement>('.cp-set-main');
  if (setMainEl && prevMainScrollTop > 0) {
    setMainEl.scrollTop = prevMainScrollTop;
  }

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-collapse-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.collapseToggle as SettingsCollapsibleSectionId | undefined;
      if (!id) return;
      settingsSectionsExpanded = toggleSettingsCollapsibleSection(settingsSectionsExpanded, id);
      const isOpen = settingsSectionsExpanded[id];
      const card = btn.closest<HTMLElement>('.cp-collapse-card');
      const panelId = btn.getAttribute('aria-controls');
      const panel = panelId ? (document.getElementById(panelId) as HTMLElement | null) : null;
      btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      card?.classList.toggle('is-open', isOpen);
      if (panel) {
        panel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
        if (isOpen) panel.removeAttribute('inert');
        else panel.setAttribute('inert', '');
      }
      if (isOpen && card) {
        window.setTimeout(() => {
          if (card.classList.contains('is-open')) revealExpandedContent(card);
        }, 230);
      }
    });
  });

  document.getElementById('btn-set-back')?.addEventListener('click', () => {
    popSubview('toolbox');
  });
  document.getElementById('btn-settings-community-entry')?.addEventListener('click', () => {
    communitySheet.open('wish');
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchThemePreference((btn.dataset.theme as AppleThemePreference) || 'auto');
    });
  });
  const runBatchedAutoDayNightChange = (fn: () => void) => {
    autoDayNightBatchDepth += 1;
    autoDayNightNeedsRender = false;
    try {
      fn();
    } finally {
      autoDayNightBatchDepth = Math.max(0, autoDayNightBatchDepth - 1);
      if (autoDayNightBatchDepth === 0 && (autoDayNightNeedsRender || activeView === 'settings')) {
        autoDayNightNeedsRender = false;
        renderView();
      }
    }
  };
  document.getElementById('sw-auto-daynight')?.addEventListener('click', () => {
    if (!autoDayNightCtrl) return;
    const cur = autoDayNightCtrl.getMode();
    runBatchedAutoDayNightChange(() => {
      if (cur === 'off') {
        const target = autoDayNightCtrl!.setMode('schedule');
        showToast(target === 'starlight' ? '已开启昼夜流转 · 当前星夜工位' : '已开启昼夜流转 · 当前海边工位');
      } else {
        autoDayNightCtrl!.setMode('off');
        showToast('已关闭随昼夜自动切换');
      }
    });
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-daynight-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!autoDayNightCtrl) return;
      const mode = btn.dataset.daynightMode === 'system' ? 'system' : 'schedule';
      runBatchedAutoDayNightChange(() => {
        const target = autoDayNightCtrl!.setMode(mode);
        showToast(
          mode === 'system'
            ? `已切换跟随系统深浅色 · ${target === 'starlight' ? '星夜工位' : '海边工位'}`
            : `已切换 06:30 / 18:30 定时 · ${target === 'starlight' ? '星夜工位' : '海边工位'}`,
        );
      });
    });
  });
  document.getElementById('btn-unlock-pet')?.addEventListener('click', async () => {
    await applySettingsPatch({ clickThroughLocked: false });
    if (activeView === 'settings') renderSettingsView();
  });
  document.getElementById('sw-quiet-cat')?.addEventListener('click', () => {
    const nextQuiet = !getQuietCatMode();
    setQuietCatMode(nextQuiet);
    void emit('momoyu-quiet-mode-updated', { enabled: nextQuiet }).catch(() => {});
    renderSettingsView();
    renderWeeklyFoldBar(false);
    showToast(nextQuiet ? '已开启安静养猫，桌面只留小猫陪打字' : '已恢复轻柔陪伴模式');
  });

  const deskPrefsDetailsEl = document.getElementById('details-desk-prefs') as HTMLDetailsElement | null;
  deskPrefsDetailsEl?.addEventListener('toggle', () => {
    deskPrefsDetailsOpen = Boolean(deskPrefsDetailsEl.open);
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-hydrate-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = Number(btn.dataset.hydrateMin || 0);
      const mins: HydrateReminderMinutes = raw === 45 ? 45 : raw === 60 ? 60 : 0;
      saveDeskPrefs({ hydrateReminderMinutes: mins });
      renderSettingsView();
      showToast(mins === 0 ? '已关闭拍玻璃喝水提醒' : `已开启每 ${mins} 分钟无打扰拍玻璃喝水提醒`);
    });
  });

  document.getElementById('sw-holiday-headwear')?.addEventListener('click', () => {
    const next = !loadDeskPrefs().holidayHeadwearEnabled;
    saveDeskPrefs({ holidayHeadwearEnabled: next });
    renderSettingsView();
    showToast(next ? '已开启节假日自动限定头饰' : '已关闭节假日自动限定头饰');
  });

  document.getElementById('sw-soft-hover-fade')?.addEventListener('click', () => {
    const next = !loadDeskPrefs().softHoverFadeEnabled;
    saveDeskPrefs({ softHoverFadeEnabled: next });
    renderSettingsView();
    showToast(next ? '已开启鼠标经过自动柔化透明' : '已关闭鼠标经过自动柔化透明');
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-fx-gag]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextGag = (btn.dataset.fxGag as HandoverGagPref) || 'random';
      const saved = setHandoverGagPreference(nextGag);
      void emit('momoyu-fx-handover-gag-updated', { gag: saved }).catch(() => {});
      renderSettingsView();
      const chosen = FX_HANDOVER_GAG_OPTIONS.find((o) => o.id === saved);
      showToast(`已切换换猫大招：${chosen?.label ?? '随机爆笑'}`);
    });
  });

  document.getElementById('sw-typing-sound')?.addEventListener('click', () => {
    const nextOn = !settings.typingSoundEnabled;
    void applySettingsPatch({ typingSoundEnabled: nextOn });
    if (nextOn && (settings.soundMuted || settings.soundVolume === 0)) showToast('当前静音，可在高级设置的「声音与动作」中恢复');
    renderView();
  });
  document.getElementById('sw-haptic-purr')?.addEventListener('click', () => {
    const nextOn = settings.hapticPurrEnabled === false;
    hapticCapabilities = { ...hapticCapabilities, enabled: hapticCapabilities.supported && nextOn };
    setPetHapticRuntimeConfig({ supported: hapticCapabilities.supported, enabled: nextOn });
    void applySettingsPatch({ hapticPurrEnabled: nextOn });
    renderView();
    showToast(nextOn ? '已开启触控板呼噜反馈' : '已关闭触控板呼噜反馈');
  });
  document.getElementById('btn-test-haptic-purr')?.addEventListener('click', async () => {
    if (settings.hapticPurrEnabled === false) {
      showToast('请先开启「触控板呼噜反馈」');
      return;
    }
    setPetHapticRuntimeConfig({
      supported: hapticCapabilities.supported,
      enabled: true,
      quietMode: getQuietCatMode(),
    });
    const fired = await triggerCatHaptic('purr_short', { isUserInteraction: true, isTestPreview: true });
    showToast(fired ? '呼噜呼噜～ 已在触控板轻震了一下' : '呼噜呼噜～（请在支持 Force Touch 的 MacBook 触控板感受）');
  });
  bindCursorVoice(reason => showToast(`喵声设置失败：${reason}`, true));
  bindCursorStudio(
    reason => showToast(`打开光标试玩台失败：${reason}`, true),
    () => {
      pushSubview('cursor');
    },
  );
  document.getElementById('sw-cat-cursor')?.addEventListener('click', async (event) => {
    if (busyPluginId || busyDisplayMode) return;
    busyPluginId = CURSOR_ID;
    (event.currentTarget as HTMLButtonElement).disabled = true;
    try {
      if (pluginSnapshot.enabled.includes(CURSOR_ID) && !pluginSnapshot.faulted[CURSOR_ID]) {
        pluginSnapshot = await disableToolboxPlugin(CURSOR_ID);
        pluginRuntime.unload(CURSOR_ID);
        if (desktopDisplayMode === 'cursor_only') {
          desktopDisplayMode = saveAndBroadcastDesktopDisplayMode('pet');
          if (isTauriDesktopEnv()) {
            void invoke('set_pet_visible_from_menu', { visible: true }).catch(() => {});
          }
          showToast('已关闭全局猫咪光标，已自动恢复桌面小猫');
        }
      } else {
        pluginSnapshot = await enableToolboxPlugin(CURSOR_ID);
        await pluginRuntime.ensureLoaded(CURSOR_ID, pluginSnapshot, handlePluginFault);
      }
    } catch (error) {
      showToast(`光标切换失败：${String(error)}`, true);
    } finally {
      busyPluginId = null;
      if (activeView === 'settings') renderView();
      else renderChrome();
    }
  });
  document.getElementById('sw-top')?.addEventListener('click', () => {
    void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
    renderView();
  });
  const updateAutostart = async (autostart: boolean, autostartAdmin: boolean) => {
    try {
      if (isTauriDesktopEnv()) {
        await settingsWrite;
        settings = await invoke<AppSettings>('set_autostart_mode', { autostart, autostartAdmin });
      } else {
        settings = { ...settings, autostart, autostartAdmin };
      }
      if (activeView === 'settings') renderView();
    } catch (error) {
      showToast(`未能更改自启 · ${String(error)}`, true);
    }
  };
  document.getElementById('sw-autostart')?.addEventListener('click', () => {
    void updateAutostart(!settings.autostart, false);
  });
  document.getElementById('sw-start-admin')?.addEventListener('click', () => {
    void updateAutostart(true, !settings.autostartAdmin);
  });
  document.getElementById('sw-auto-hide-meeting')?.addEventListener('click', () => {
    const next = settings.autoHideOnMeeting === false;
    void applySettingsPatch({ autoHideOnMeeting: next });
    showToast(next ? '已开启全屏演示 / 投屏自动躲到桌底' : '已关闭全屏演示自动躲猫');
    renderView();
  });
  document.getElementById('sw-system-op-reactions')?.addEventListener('click', () => {
    const next = settings.systemOpReactionsEnabled === false;
    void applySettingsPatch({ systemOpReactionsEnabled: next });
    showToast(next ? '已开启桌面操作小反应' : '已关闭桌面操作小反应');
    renderView();
  });
  document.getElementById('btn-test-boss-key')?.addEventListener('click', () => {
    void invoke('toggle_pause_guard_from_menu')
      .then(() => showToast('已切换隐身状态，按快捷键可唤回'))
      .catch(() => showToast('请在桌面客户端试用快捷键', true));
  });
  document.getElementById('btn-run-clip-compress')?.addEventListener('click', () => {
    void runClipboardImageCompress({
      onNotify: (msg) => showToast(msg),
      isMuted: () => Boolean(settings.soundMuted),
    });
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-obs-aspect]').forEach((btn) => {
    btn.addEventListener('click', () => {
      obsAspectPref = btn.dataset.obsAspect === '9x16' ? '9x16' : '16x9';
      renderView();
    });
  });
  document.getElementById('sw-obs-watermark')?.addEventListener('click', () => {
    obsWatermarkPref = !obsWatermarkPref;
    renderView();
  });
  document.getElementById('btn-copy-obs-url')?.addEventListener('click', async () => {
    try {
      const res = await invoke<{ url: string; enabled: boolean }>('get_obs_source_url', {
        aspect: obsAspectPref,
        watermark: obsWatermarkPref,
        autoEnable: true,
      });
      settings.obsEnabled = Boolean(res?.enabled ?? true);
      await navigator.clipboard.writeText(res.url);
      showToast(`已复制 ${obsAspectPref === '9x16' ? '竖屏 9:16' : '横屏 16:9'} OBS 透明源链接！`);
      renderView();
    } catch {
      showToast('已备好 OBS 透明源参数，请在桌面端内复制使用', true);
    }
  });
  const rngScale = document.getElementById('rng-scale') as HTMLInputElement | null;
  const lblScale = document.getElementById('lbl-scale-pct');
  rngScale?.addEventListener('input', (e) => {
    const pct = Number((e.target as HTMLInputElement).value);
    if (lblScale) lblScale.textContent = `桌宠缩放 (${Math.round(pct)}%)`;
    const nextScale = sliderPctToScale(pct);
    if (scaleInputTimer !== null) window.clearTimeout(scaleInputTimer);
    scaleInputTimer = window.setTimeout(() => {
      scaleInputTimer = null;
      void applySettingsPatch({ scale: nextScale });
    }, 90);
  });
  const commitScale = (pct: number) => {
    window.clearTimeout(scaleReport);
    scaleReport = window.setTimeout(() => trackEvent('pet_scale_change', { scalePct: Math.round(pct) }), 500);
    if (scaleInputTimer !== null) {
      window.clearTimeout(scaleInputTimer);
      scaleInputTimer = null;
    }
    if (lblScale) lblScale.textContent = `桌宠缩放 (${Math.round(pct)}%)`;
    void applySettingsPatch({ scale: sliderPctToScale(pct) });
  };
  rngScale?.addEventListener('change', () => commitScale(Number(rngScale.value)));
  document.getElementById('btn-reset-scale')?.addEventListener('click', () => {
    const pct = scaleToSliderPct(DEFAULT_PET_SCALE);
    if (rngScale) rngScale.value = String(pct);
    commitScale(pct);
  });

  document.getElementById('btn-export-pass')?.addEventListener('click', async () => {
    const token = exportCatPassport({
      breed: settings.catBreed,
      collarColor: settings.collarColor,
      bodyProfile: getBodyPresetKey(),
    });
    try {
      await navigator.clipboard.writeText(token);
      showToast('小猫护照口令已复制，去新电脑粘贴即可 10 秒恢复！');
    } catch {
      showToast('复制失败，请检查剪贴板权限', true);
    }
  });
  document.getElementById('cp-import-pass-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('cp-import-pass-input') as HTMLInputElement | null;
    const res = importCatPassport(inp?.value || '');
    if (!res.ok) {
      showToast(res.error, true);
      return;
    }
    prog = res.state;
    if (res.extra.breed) {
      clearTryOnIfExternalBreedChanged(res.extra.breed);
      void applySettingsPatch({ catBreed: res.extra.breed });
    }
    if (res.extra.collarColor) void applySettingsPatch({ collarColor: res.extra.collarColor });
    broadcastProgression();
    if (inp) inp.value = '';
    showToast(`小猫护照恢复成功！互动值 ${prog.score} · 已解锁 ${getUnlockedCount(prog)}/9`);
    renderView();
  });
  document.getElementById('btn-copy-diagnostics')?.addEventListener('click', () => {
    void invoke('copy_diagnostics_summary')
      .then(() => showToast('已复制脱敏诊断信息'))
      .catch(() => showToast('复制失败，请检查剪贴板权限', true));
  });
  document.getElementById('btn-reset-interface')?.addEventListener('click', () => {
    void invoke('reset_hot_update_cache').catch(() => showToast('界面缓存未完全清理', true));
  });
  document.getElementById('btn-settings-check-update')?.addEventListener('click', () => {
    void triggerManualUpdateAction();
  });
  document.getElementById('sw-auto-update-on-quit')?.addEventListener('click', () => {
    const next = settings.autoUpdateOnQuit === false;
    void applySettingsPatch({ autoUpdateOnQuit: next });
    showToast(
      next
        ? '已开启后台自动准备更新，退出时静默安装'
        : '已关闭自动准备更新，可随时手动检查',
    );
    renderSettingsView();
    renderHomeUpdateValueCard();
  });
  document.getElementById('btn-settings-reveal-apps')?.addEventListener('click', () => {
    void revealApplicationsOrFallback();
  });
}

const TB_ARRANGE_ICON = icon('grid', 16);
const TB_GRIP_ICON = icon('grip', 16);
const TB_TOP_ICON = icon('up', 16);
const TB_UP_ICON = icon('up', 16);
const TB_DOWN_ICON = icon('down', 16);
const TB_REMOVE_ICON = icon('close', 16);

const TOOLBOX_FUZZY_ALIASES: Record<string, string> = {
  'workday-money-drawer': '工位算账小抽屉 算账 摸鱼赚 薪资 时薪 秒薪 52周 存钱 攒钱 房贷 等额本息 等额本金 年终奖 个税 防窥 遮眼 财报 suanzhang cunqian fangdai geshui',
  'room-layout-sim': '租房速测放不放得下 租房 摆家具 房间 尺寸 平面图 户型 开门 过道 猫爬架 小猫比例 zufang jiaju huxing fangjian',
  'cat-habit-rpg': '小猫自律打卡本 打卡 自律 习惯 养成 RPG 36个10天 倒计时 倒数 考研 考公 战报 专注 印章 daka zilv',
  'warm-receipt-maker': '暖纸创意小票机 小票 热敏小票 摸鱼小票 宠物领养证 约稿结单 纪念存根 晒图 二维码 xiaopiao lingyang yuegao',
  'warm-card-studio': '暖纸知识卡片 知识卡片 小红书排版 干货图文 无水印 多页 杂志卡片 笔记排版 kapian paiban ganhuo',
  'cat-image-studio': '猫爪压图工坊 压图 压缩 图片 200KB 过审 格式转换 webp jpg png 拼长图 九宫格 证件 正反 A4 水印 防盗 身份证 yatu tupian shuiyin',
  'paper-pdf-workshop': '暖纸 PDF 小作坊 pdf 合并 拆页 提取 发票 2合1 4合1 虚线 报销 图转pdf 转长图 水印 证件 A4 hebing fapiao chaiye',
  'lunch-wheel': '今天中午吃什么 干饭 午饭 午餐 外卖 抽签 转盘 吃啥 饭搭子 下午茶 轻食 chifan wufan ganfan',
  'travel-frog': '旅行青蛙 采风 明信片 手信 背包 出门 寄信 lvxing qingwa',
  'offwork-clock': '下班倒计时 加班 暖灯 发薪日 工资 倒计时 xiaban djs faxin',
  'desk-calendar': '暖纸桌历 月历 日历 节假日 小长假 放假 小记 rili zhuoli',
  'desk-weather': '窗边小天气 天气 温度 下雨 带伞 穿搭 预报 tianqi',
  'focus-timer': '番茄喝水钟 番茄钟 专注 喝水 久坐 计时器 fanqie heshui',
  'desk-music-stage': '摸鱼演奏台 演奏 钢琴 卡农 致爱丽丝 梦中的婚礼 青花瓷 DJ 打碟 蹦迪 音乐 yanzou gangqin yinyue',
  'ai-companion': 'AI 编程搭子 ai claude cursor codex hook mcp 编程 代码 助手 报错 完工 biancheng dazi',
};

function matchesToolboxQuery(item: ReturnType<typeof buildMergedToolboxCatalog>[number], rawQ: string): boolean {
  const q = rawQ.trim().toLowerCase();
  if (!q) return true;
  const shortSub = getToolboxShortSubtitle(item);
  const hay = `${item.id} ${item.name} ${shortSub} ${item.subtitle} ${item.badge} ${TOOLBOX_FUZZY_ALIASES[item.id] || ''}`.toLowerCase();
  if (hay.includes(q)) return true;
  // Character subsequence fuzzy match (e.g. "旅蛙" matches "旅行青蛙")
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => {
    if (hay.includes(tok)) return true;
    let pos = 0;
    for (const ch of tok) {
      const idx = hay.indexOf(ch, pos);
      if (idx < 0) return false;
      pos = idx + 1;
    }
    return true;
  });
}

function playToolboxAction(id: string, kind: 'unlock' | 'boop'): void {
  if (BUILTIN_TOOLBOX_CATALOG.find(item => item.id === id)?.useSwitch) return;
  playWarmAtelierSound(kind, Boolean(settings.soundMuted));
}

function getOrderedToolboxCatalog(): ReturnType<typeof buildMergedToolboxCatalog> {
  const catalog = filterVisibleToolboxPlugins(buildMergedToolboxCatalog(pluginSnapshot)).filter((item) =>
    isPluginRolledOut(item.id),
  );
  const customOrder = FEATURE_FLAGS.toolboxSearchAndArrange ? toolboxCustomOrder : null;
  return sortToolboxCatalog(catalog, customOrder);
}

function commitToolboxOrder(nextOrder: string[]): void {
  toolboxCustomOrder = saveCustomToolboxOrder(nextOrder);
  renderToolboxListOnly();
}

let cursorPreviewSizePct = 50;
let cursorPreviewBreed = 'ragdoll';
let cursorPreviewTouched = false;

async function toggleCatCursorPlugin(): Promise<void> {
  if (busyPluginId) return;
  busyPluginId = CURSOR_ID;
  renderView();
  try {
    if (pluginSnapshot.enabled.includes(CURSOR_ID) && !pluginSnapshot.faulted[CURSOR_ID]) {
      pluginSnapshot = await disableToolboxPlugin(CURSOR_ID);
      pluginRuntime.unload(CURSOR_ID);
      showToast('已恢复系统原指针');
    } else {
      pluginSnapshot = await enableToolboxPlugin(CURSOR_ID);
      await pluginRuntime.ensureLoaded(CURSOR_ID, pluginSnapshot, handlePluginFault);
      showToast('全局猫咪光标已开启');
    }
  } catch (error) {
    showToast(`光标切换失败：${String(error)}`, true);
  } finally {
    busyPluginId = null;
    renderView();
  }
}

function buildToolboxSquareCardHtml(): string {
  const activeTryOn = loadSquareTryOnState();
  const scope = cursorScope();
  const cursorFault = pluginSnapshot.faulted[CURSOR_ID];
  const cursorOn = pluginSnapshot.enabled.includes(CURSOR_ID) && !cursorFault;
  const cursorSub = cursorFault
    ? '已暂停 · 可重试'
    : scope === 'macos'
      ? (cursorOn ? '9款贴纸指针 · 已开' : '9款贴纸指针 · 已关')
      : (cursorOn ? '跟随系统箭头 · 已开' : '跟随系统箭头 · 已关');
  const cursorTitle = scope === 'macos' ? '打开猫咪光标预览' : '前往全局猫咪光标设置';
  const cursorTileHtml = scope
    ? `<div class="cp-spot-tile cp-spot-cool">
         <button type="button" class="cp-spot-open" id="cp-tb-cursor-card" title="${cursorTitle}" aria-label="${cursorTitle}" aria-describedby="cp-tb-cursor-status"></button>
         <div class="cp-spot-top">
           <div class="cp-spot-cats" aria-hidden="true">
             ${renderCatPortraitSvg(resolveCatFaction(settings.catBreed), 34, 'none', { framing: 'bust' })}
           </div>
           <button type="button" class="cp-switch ${cursorOn ? 'on' : ''}" id="sw-tb-cursor" role="switch" aria-checked="${cursorOn}" aria-label="开关全局猫咪光标" ${busyPluginId === CURSOR_ID ? 'disabled' : ''}></button>
         </div>
         <div>
           <div class="cp-spot-title">猫咪光标</div>
           <div class="cp-spot-sub" id="cp-tb-cursor-status">${esc(cursorSub)}</div>
         </div>
       </div>`
    : '';
  return `
    <section class="cp-dual-spot ${scope ? '' : 'is-single'}">
      <div class="cp-spot-tile cp-spot-warm">
        <button class="cp-spot-open" type="button" id="cp-tb-square-card" data-open-square-card="1" aria-label="打开猫咪广场"></button>
        <div class="cp-spot-top">
          <div class="cp-spot-cats" aria-hidden="true">
            ${renderCatPortraitSvg('orange-tabby', 34, 'none', { framing: 'bust' })}
            ${renderCatPortraitSvg('black', 34, 'none', { framing: 'bust' })}
          </div>
          <span class="cp-spot-arrow" aria-hidden="true">${icon('next', 12)}</span>
        </div>
        <div>
          <div class="cp-spot-title">猫咪广场</div>
          <div class="cp-spot-sub">${activeTryOn ? `试穿中 · ${esc(activeTryOn.activeCardName)}` : '晒猫，试穿同款'}</div>
        </div>
      </div>
      ${cursorTileHtml}
    </section>`;
}

function buildToolboxListHtml(): string {
  const ordered = getOrderedToolboxCatalog().filter((item) => item.id !== CURSOR_ID);
  const effectiveReorderMode = FEATURE_FLAGS.toolboxSearchAndArrange && toolboxReorderMode;
  const q = effectiveReorderMode || !FEATURE_FLAGS.toolboxSearchAndArrange ? '' : toolboxQuery.trim();
  const effectiveCategory: ToolboxCategoryId = FEATURE_FLAGS.toolboxCategoryPills ? toolboxCategory : 'all';
  const showPinnedSquareCard =
    !effectiveReorderMode &&
    (effectiveCategory === 'all' || effectiveCategory === 'companion') &&
    (!q || '猫咪广场 逛同款 穿同款 晒猫 皮肤 配饰'.indexOf(q) >= 0);
  const pinnedSquareHtml = showPinnedSquareCard ? buildToolboxSquareCardHtml() : '';
  const filtered = effectiveReorderMode
    ? ordered
    : ordered.filter(
        (item) =>
          matchesToolboxCategory(item.id, effectiveCategory, pluginSnapshot.enabled) &&
          matchesToolboxQuery(item, q),
      );

  const officeTipHtml =
    FEATURE_FLAGS.toolboxClipboardTip && !effectiveReorderMode && effectiveCategory === 'office' && !q
      ? `<div class="cp-tb-office-tip">
           <span>截图在剪贴板？本机离线秒压</span>
           <button type="button" class="cp-tb-office-tip-btn" id="btn-tb-clip-compress">压剪贴板图</button>
         </div>`
      : '';

  if (filtered.length === 0) {
    if (pinnedSquareHtml) {
      return `${pinnedSquareHtml}${officeTipHtml}`;
    }
    return `${officeTipHtml}<div class="cp-card">
      ${
        toolboxCategory === 'installed' && !q
          ? '还没有领用小道具，切到「全部」挑一件放上桌面吧～'
          : `没找到和「${esc(q)}」相关的道具，试试搜“旅行”“算账”或“压图”`
      }
    </div>`;
  }

  const cardsHtml = filtered
    .map((item, idx) => {
      const isEquipped = pluginSnapshot.enabled.includes(item.id);
      const faultReason = pluginSnapshot.faulted[item.id];
      const isBusy = busyPluginId === item.id;
      const installedOta = pluginSnapshot.installedOta?.[item.id];
      const hasOtaUpdate = Boolean(
        isEquipped &&
          item.delivery === 'signed-ota' &&
          installedOta &&
          item.version &&
          installedOta.version !== item.version,
      );
      const shortSub = getToolboxShortSubtitle(item);
      const canClickCard = !toolboxReorderMode && isEquipped && !faultReason && !isBusy;
      const isFirst = idx === 0;
      const isLast = idx === filtered.length - 1;

      const activationSwitch = item.useSwitch && !hasOtaUpdate
        ? `${isEquipped ? `<button type="button" class="cp-tool-open-btn" data-open-plugin-btn="${esc(item.id)}">打开</button>` : ''}
           <button type="button" class="cp-switch${isEquipped ? ' on' : ''}" role="switch"
            aria-label="${esc(item.name)}" aria-checked="${isEquipped}"
            data-${isEquipped ? 'disable' : 'enable'}-plugin="${esc(item.id)}" ${isBusy ? 'disabled' : ''}></button>`
        : '';

      const rightControlsHtml = toolboxReorderMode
        ? `<div class="cp-tool-order-acts">
             <button type="button" class="cp-order-icon-btn" data-order-top="${esc(item.id)}" title="置顶到第 1 位" aria-label="置顶到第 1 位" ${isFirst ? 'disabled' : ''}>${TB_TOP_ICON}</button>
             <button type="button" class="cp-order-icon-btn" data-order-up="${esc(item.id)}" title="上移一位" aria-label="上移一位" ${isFirst ? 'disabled' : ''}>${TB_UP_ICON}</button>
             <button type="button" class="cp-order-icon-btn" data-order-down="${esc(item.id)}" title="下移一位" aria-label="下移一位" ${isLast ? 'disabled' : ''}>${TB_DOWN_ICON}</button>
           </div>`
        : `<div class="cp-tool-acts">
             ${
               faultReason
                 ? `<button type="button" class="cp-tool-open-btn" data-recover-plugin="${esc(item.id)}">恢复</button>
                    <button type="button" class="cp-tool-remove-btn" data-disable-plugin="${esc(item.id)}" title="收起道具" aria-label="收起道具">${TB_REMOVE_ICON}</button>`
                 : activationSwitch || (isEquipped
                   ? hasOtaUpdate
                     ? `<button type="button" class="cp-tool-claim-btn" data-upgrade-plugin="${esc(item.id)}" ${isBusy ? 'disabled' : ''}>${isBusy ? '更新中…' : '更新'}</button>
                        <button type="button" class="cp-tool-remove-btn" data-disable-plugin="${esc(item.id)}" title="收起道具" aria-label="收起道具" ${isBusy ? 'disabled' : ''}>${TB_REMOVE_ICON}</button>`
                     : `<button type="button" class="cp-tool-open-btn" data-open-plugin-btn="${esc(item.id)}">打开</button>
                        <button type="button" class="cp-tool-remove-btn" data-disable-plugin="${esc(item.id)}" title="收起道具" aria-label="收起道具" ${isBusy ? 'disabled' : ''}>${TB_REMOVE_ICON}</button>`
                   : `<button type="button" class="cp-tool-claim-btn" data-enable-plugin="${esc(item.id)}" ${isBusy ? 'disabled' : ''}>${isBusy ? '领用中…' : '领用'}</button>`)
             }
           </div>`;

      return `
        <div class="cp-tool-card is-compact ${isEquipped ? 'is-equipped' : ''} ${faultReason ? 'is-faulted' : ''} ${toolboxReorderMode ? 'is-reordering' : ''} ${canClickCard ? 'is-clickable' : ''}" data-tool-id="${esc(item.id)}" ${toolboxReorderMode ? `data-reorder-id="${esc(item.id)}"` : ''} ${canClickCard ? `data-open-plugin-card="${esc(item.id)}"` : ''}>
          ${
            toolboxReorderMode
              ? `<span class="cp-drag-handle" data-drag-handle="${esc(item.id)}" title="按住上下拖拽调整顺序" aria-label="拖拽排序">${TB_GRIP_ICON}</span>`
              : ''
          }
          <span class="cp-tool-icon-wrap">
            <span class="cp-tool-icon" data-art="${esc(item.iconKey)}">${icon(toolIcons.get(item.iconKey) || 'toolbox', 17)}</span>
            ${isEquipped && !activationSwitch ? '<span class="cp-tool-equipped-dot" aria-hidden="true"></span>' : ''}
          </span>
          <div class="cp-tool-meta">
            <div class="cp-tool-title-row">
              <strong>${esc(item.name)}</strong>

            </div>
            ${
              faultReason
                ? `<div class="cp-tool-desc is-fault" title="${esc(faultReason)}">已隔离保护主猫</div>`
                : `<div class="cp-tool-desc" title="${esc(item.subtitle)}">${esc(shortSub)}</div>`
            }
          </div>
          ${rightControlsHtml}
        </div>`;
    })
    .join('');

  return `${pinnedSquareHtml}${officeTipHtml}<div class="cp-tool-sec-lbl"><span>小道具</span><span>${filtered.length} 项</span></div><div class="cp-tool-group">${cardsHtml}</div>`;
}

function wireToolboxDragReorder(container: HTMLElement): void {
  if (!toolboxReorderMode) return;
  container.querySelectorAll<HTMLElement>('[data-drag-handle]').forEach((handle) => {
    handle.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      const dragId = handle.dataset.dragHandle || '';
      if (!dragId) return;
      const card = handle.closest<HTMLElement>('[data-reorder-id]');
      if (!card) return;

      ev.preventDefault();
      const startY = ev.clientY;
      let dragging = false;
      let targetId = '';
      let dropPos: 'before' | 'after' = 'before';

      const clearIndicators = () => {
        container.querySelectorAll<HTMLElement>('[data-reorder-id]').forEach((el) => {
          el.classList.remove('is-drop-before', 'is-drop-after');
        });
      };

      const onMove = (moveEv: PointerEvent) => {
        if (!dragging && Math.abs(moveEv.clientY - startY) < 4) return;
        if (!dragging) {
          dragging = true;
          card.classList.add('is-dragging');
          document.body.style.cursor = 'grabbing';
        }
        clearIndicators();
        targetId = '';
        const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-reorder-id]'));
        for (const candidate of cards) {
          const cid = candidate.dataset.reorderId || '';
          if (!cid || cid === dragId) continue;
          const rect = candidate.getBoundingClientRect();
          if (moveEv.clientY >= rect.top - 4 && moveEv.clientY <= rect.bottom + 4) {
            targetId = cid;
            dropPos = moveEv.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
            candidate.classList.add(dropPos === 'before' ? 'is-drop-before' : 'is-drop-after');
            break;
          }
        }
        if (!targetId && cards.length > 1) {
          const first = cards[0];
          const last = cards[cards.length - 1];
          const firstRect = first.getBoundingClientRect();
          const lastRect = last.getBoundingClientRect();
          if (moveEv.clientY < firstRect.top && first.dataset.reorderId !== dragId) {
            targetId = first.dataset.reorderId || '';
            dropPos = 'before';
            first.classList.add('is-drop-before');
          } else if (moveEv.clientY > lastRect.bottom && last.dataset.reorderId !== dragId) {
            targetId = last.dataset.reorderId || '';
            dropPos = 'after';
            last.classList.add('is-drop-after');
          }
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        document.body.style.cursor = '';
        card.classList.remove('is-dragging');
        clearIndicators();
        if (dragging && targetId && targetId !== dragId) {
          const catalogIds = buildMergedToolboxCatalog(pluginSnapshot).map((x) => x.id);
          const curOrder = resolveEffectiveToolboxOrder(catalogIds, toolboxCustomOrder);
          const nextOrder = reorderToolboxItem(curOrder, dragId, targetId, dropPos);
          commitToolboxOrder(nextOrder);
        }
      };

      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });
  });
}

function wireToolboxCardEvents(container: HTMLElement): void {
  const openSquareFromToolbox = () => {
    trackEvent('tab_switch', { tab: 'square', source: 'toolbox' });
    pushSubview('square');
  };
  const openCursorFromToolbox = () => {
    if (!cursorPreviewTouched && settings.catBreed) {
      cursorPreviewBreed = settings.catBreed;
    }
    pushSubview('cursor');
  };
  // The full-card targets are native buttons. The switch and restore controls are siblings.
  container.querySelector<HTMLButtonElement>('#cp-tb-square-card')?.addEventListener('click', openSquareFromToolbox);
  container.querySelector<HTMLButtonElement>('#cp-tb-cursor-card')?.addEventListener('click', openCursorFromToolbox);
  container.querySelector<HTMLButtonElement>('#sw-tb-cursor')?.addEventListener('click', (e) => {
    e.stopPropagation();
    void toggleCatCursorPlugin();
  });
  container.querySelector<HTMLButtonElement>('#btn-tb-open-square')?.addEventListener('click', (e) => {
    e.stopPropagation();
    openSquareFromToolbox();
  });
  container.querySelector<HTMLButtonElement>('#btn-tb-square-restore')?.addEventListener('click', (e) => {
    e.stopPropagation();
    void handleRestoreSquareTryOn();
  });

  container.querySelector<HTMLButtonElement>('#btn-tb-clip-compress')?.addEventListener('click', () => {
    void runClipboardImageCompress({
      onNotify: (msg) => showToast(msg),
      isMuted: () => Boolean(settings.soundMuted),
    });
  });

  if (toolboxReorderMode) {
    const getCurOrder = () => {
      const catalogIds = buildMergedToolboxCatalog(pluginSnapshot).map((x) => x.id);
      return resolveEffectiveToolboxOrder(catalogIds, toolboxCustomOrder);
    };

    container.querySelectorAll<HTMLButtonElement>('[data-order-top]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.orderTop || '';
        if (!id) return;
        commitToolboxOrder(moveToolboxItemToTop(getCurOrder(), id));
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-order-up]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.orderUp || '';
        if (!id) return;
        commitToolboxOrder(moveToolboxItemByOffset(getCurOrder(), id, -1));
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-order-down]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.orderDown || '';
        if (!id) return;
        commitToolboxOrder(moveToolboxItemByOffset(getCurOrder(), id, 1));
      });
    });

    wireToolboxDragReorder(container);
    return;
  }

  container.querySelectorAll<HTMLElement>('[data-open-plugin-card]').forEach((card) => {
    card.setAttribute('tabindex', '0');
    const openPlugin = () => {
      const id = card.dataset.openPluginCard || '';
      if (!id) return;
      trackEvent('plugin_open', { pluginId: id });
      activePluginId = id;
      pushSubview('plugin');
    };
    card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      openPlugin();
    });
    card.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      e.preventDefault();
      openPlugin();
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-enable-plugin]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.enablePlugin || '';
      if (!id || busyPluginId) return;
      busyPluginId = id;
      renderToolboxListOnly();
      try {
        pluginSnapshot = await enableToolboxPlugin(id);
        const mod = await pluginRuntime.ensureLoaded(id, pluginSnapshot, handlePluginFault);
        trackEvent('plugin_enable', { pluginId: id });
        if (mod) {
          playToolboxAction(id, 'unlock');
          activePluginId = id;
          activeView = 'plugin';
          showToast('道具已领用，立刻试试看吧！');
        }
      } catch (err) {
        showToast(`领用失败：${String(err)}`, true);
      } finally {
        busyPluginId = null;
        renderView();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-upgrade-plugin]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.upgradePlugin || '';
      if (!id || busyPluginId) return;
      busyPluginId = id;
      renderToolboxListOnly();
      try {
        pluginRuntime.unload(id);
        pluginSnapshot = await enableToolboxPlugin(id);
        const mod = await pluginRuntime.ensureLoaded(id, pluginSnapshot, handlePluginFault);
        trackEvent('plugin_enable', { pluginId: id, upgrade: true });
        if (mod) {
          playToolboxAction(id, 'unlock');
          activePluginId = id;
          activeView = 'plugin';
          showToast('道具已升级至新版！');
        }
      } catch (err) {
        showToast(`升级失败：${String(err)}`, true);
      } finally {
        busyPluginId = null;
        renderView();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-open-plugin-btn]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.openPluginBtn || '';
      if (!id) return;
      trackEvent('plugin_open', { pluginId: id });
      activePluginId = id;
      activeView = 'plugin';
      renderView();
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-disable-plugin]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.disablePlugin || '';
      if (!id || busyPluginId) return;
      busyPluginId = id;
      renderToolboxListOnly();
      try {
        const mod = pluginRuntime.getLoaded(id);
        if (mod?.onDisable) {
          await Promise.resolve(mod.onDisable(createPluginHost(id))).catch(() => {});
        }
        pluginRuntime.unload(id);
        pluginSnapshot = await disableToolboxPlugin(id, true);
        if (activePluginId === id) activePluginId = null;
        trackEvent('plugin_disable', { pluginId: id });
        playToolboxAction(id, 'boop');
        showToast('已收起道具，桌面恢复极简清净');
      } catch (err) {
        showToast(`收起失败：${String(err)}`, true);
      } finally {
        busyPluginId = null;
        renderView();
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-recover-plugin]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.recoverPlugin || '';
      if (!id) return;
      try {
        pluginSnapshot = await clearToolboxPluginFault(id);
        showToast('已解除隔离，可重新打开试用');
      } catch {}
      renderView();
    });
  });
}

function renderToolboxListOnly(): void {
  const host = document.getElementById('cp-tb-list-host');
  if (!host) {
    renderToolboxView();
    return;
  }
  bodyAvatarScope.disposeAll();
  host.innerHTML = buildToolboxListHtml();
  bodyAvatarScope.hydrate(host, resolveCompanionAvatarOptions);
  wireToolboxCardEvents(host);
}

function collectActiveToolboxStrips(): Array<{ id: string; html: string; hasCustomBind: boolean }> {
  const out: Array<{ id: string; html: string; hasCustomBind: boolean }> = [];
  for (const id of pluginSnapshot.enabled) {
    if (!isPluginRolledOut(id)) continue;
    if (pluginSnapshot.faulted[id]) continue;
    const mod = pluginRuntime.getLoaded(id);
    if (!mod) continue;
    const raw = pluginRuntime.safeRenderStrip(mod, createPluginHost(id), (pid, reason) => {
      void handlePluginFault(pid, reason);
    });
    if (!raw || !raw.trim()) continue;
    const trimmed = raw.trim();
    const html = trimmed.includes('cp-plugin-strip')
      ? trimmed
      : `<div class="cp-plugin-strip" data-open-plugin="${esc(id)}">
           <div class="cp-plugin-strip-main">
             <span class="cp-plugin-strip-text">${esc(trimmed)}</span>
           </div>
           <span class="cp-plugin-strip-cta">打开${icon('next',14)}</span>
         </div>`;
    out.push({ id, html, hasCustomBind: typeof mod.bindStatusStrip === 'function' });
  }
  return out;
}

function renderToolboxView(): void {
  const catalog = filterVisibleToolboxPlugins(buildMergedToolboxCatalog(pluginSnapshot)).filter((item) =>
    isPluginRolledOut(item.id),
  );
  const totalCount = catalog.length;
  const enabledCount = catalog.filter((item) => pluginSnapshot.enabled.includes(item.id)).length;
  const effectiveReorderMode = FEATURE_FLAGS.toolboxSearchAndArrange && toolboxReorderMode;
  const activeStrips =
    !FEATURE_FLAGS.toolboxStatusStrips || effectiveReorderMode ? [] : collectActiveToolboxStrips();
  const safeStripIdx = activeStrips.length > 0 ? toolboxStripIndex % activeStrips.length : 0;
  const currentStrip = activeStrips[safeStripIdx] || null;

  const mountedBarHtml =
    FEATURE_FLAGS.toolboxStatusStrips && currentStrip
      ? toolboxStripCollapsed
        ? `<div class="cp-desk-mounted-collapsed" id="cp-desk-mounted-wrap">
             <button type="button" class="cp-strip-expand-btn" id="btn-strip-expand">已收起 ${activeStrips.length} 条桌宠动态 ▾</button>
           </div>`
        : `<div class="cp-desk-mounted-wrap" id="cp-desk-mounted-wrap">
             <div class="cp-desk-mounted-slot">${currentStrip.html}</div>
             ${
               activeStrips.length > 1
                 ? `<button type="button" class="cp-strip-cycle-btn" id="btn-strip-cycle" title="切换下一条动态">${safeStripIdx + 1}/${activeStrips.length} ▾</button>
                    <button type="button" class="cp-strip-hide-btn" id="btn-strip-collapse" title="收起动态条" aria-label="收起动态条">${icon('close', 16)}</button>`
                 : ''
             }
           </div>`
      : '';

  const showToolboxHead = FEATURE_FLAGS.toolboxSearchAndArrange || FEATURE_FLAGS.toolboxCategoryPills;
  const toolboxHeadHtml = showToolboxHead
    ? `<div class="cp-tb-head">
         ${
           FEATURE_FLAGS.toolboxSearchAndArrange
             ? `<div class="cp-tb-topbar">
                  <div class="cp-tb-search ${effectiveReorderMode ? 'is-disabled' : ''}">
                    ${ATELIER_ICONS.search}
                    <input id="cp-tb-search-input" type="text" value="${esc(effectiveReorderMode ? '' : toolboxQuery)}" placeholder="${effectiveReorderMode ? '整理排序中…' : '搜道具…'}" ${effectiveReorderMode ? 'disabled' : ''} />
                    ${!effectiveReorderMode && toolboxQuery ? `<button type="button" class="cp-tb-clear" id="cp-tb-clear-btn" title="清空搜索">${icon('close', 16)}</button>` : ''}
                  </div>
                  <button type="button" class="cp-tb-arrange-btn ${effectiveReorderMode ? 'is-active' : ''}" id="btn-tb-arrange">
                    ${effectiveReorderMode ? '完成' : `${TB_ARRANGE_ICON}<span>整理</span>`}
                  </button>
                </div>`
             : ''
         }
         ${
           effectiveReorderMode
             ? `<div class="cp-tb-reorder-bar">
                  <span class="cp-tb-reorder-hint">拖抓手或点按钮调顺序</span>
                  <button type="button" class="cp-link-btn" id="btn-tb-reset-order">恢复默认</button>
                </div>`
             : FEATURE_FLAGS.toolboxCategoryPills
               ? `<div class="cp-tb-filter-row" role="tablist" aria-label="道具意图分类">
                    <button type="button" class="cp-sort-pill ${toolboxCategory === 'all' ? 'active' : ''}" data-tb-cat="all">全部(${totalCount})</button>
                    <button type="button" class="cp-sort-pill ${toolboxCategory === 'installed' ? 'active' : ''}" data-tb-cat="installed">已领用(${enabledCount})</button>
                    <button type="button" class="cp-sort-pill ${toolboxCategory === 'companion' ? 'active' : ''}" data-tb-cat="companion">摸鱼陪伴</button>
                    <button type="button" class="cp-sort-pill ${toolboxCategory === 'share' ? 'active' : ''}" data-tb-cat="share">晒图算账</button>
                    <button type="button" class="cp-sort-pill ${toolboxCategory === 'office' ? 'active' : ''}" data-tb-cat="office">办公文件</button>
                  </div>`
               : ''
         }
       </div>`
    : '';

  bodyEl.innerHTML = `
    ${toolboxHeadHtml}

    ${mountedBarHtml}

    <div id="cp-tb-list-host" class="cp-tb-list-host">
      ${buildToolboxListHtml()}
    </div>
  `;

  document.getElementById('btn-tb-arrange')?.addEventListener('click', () => {
    if (!toolboxReorderMode) {
      toolboxReorderMode = true;
      toolboxCategory = 'all';
      toolboxQuery = '';
    } else {
      toolboxReorderMode = false;
    }
    renderToolboxView();
  });

  document.getElementById('btn-tb-reset-order')?.addEventListener('click', () => {
    toolboxCustomOrder = null;
    clearCustomToolboxOrder();
    showToast('已恢复默认排序');
    renderToolboxView();
  });

  const searchInp = document.getElementById('cp-tb-search-input') as HTMLInputElement | null;
  searchInp?.addEventListener('input', () => {
    toolboxQuery = searchInp.value;
    const clearBtn = document.getElementById('cp-tb-clear-btn');
    if (toolboxQuery && !clearBtn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cp-tb-clear';
      btn.id = 'cp-tb-clear-btn';
      btn.title = '清空搜索';
      btn.innerHTML = icon('close',16);
      btn.addEventListener('click', () => {
        toolboxQuery = '';
        renderToolboxView();
      });
      searchInp.parentElement?.appendChild(btn);
    } else if (!toolboxQuery && clearBtn) {
      clearBtn.remove();
    }
    renderToolboxListOnly();
    if (emptySearchTimer !== null) window.clearTimeout(emptySearchTimer);
    const trimmed = toolboxQuery.trim();
    if (trimmed) {
      emptySearchTimer = window.setTimeout(() => {
        const matches = buildMergedToolboxCatalog(pluginSnapshot).filter((item) =>
          matchesToolboxQuery(item, trimmed),
        );
        if (matches.length === 0) {
          trackEvent('toolbox_search_empty', { q: trimmed.slice(0, 20) });
        }
      }, 600);
    }
  });
  document.getElementById('cp-tb-clear-btn')?.addEventListener('click', () => {
    toolboxQuery = '';
    renderToolboxView();
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-tb-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toolboxCategory = (btn.dataset.tbCat as ToolboxCategoryId) || 'all';
      renderToolboxView();
    });
  });

  document.getElementById('btn-strip-cycle')?.addEventListener('click', () => {
    if (activeStrips.length > 1) {
      toolboxStripIndex = (safeStripIdx + 1) % activeStrips.length;
      renderToolboxView();
    }
  });
  document.getElementById('btn-strip-collapse')?.addEventListener('click', () => {
    toolboxStripCollapsed = true;
    renderToolboxView();
  });
  document.getElementById('btn-strip-expand')?.addEventListener('click', () => {
    toolboxStripCollapsed = false;
    renderToolboxView();
  });

  // Bind only the single currently visible mounted strip
  const mountedWrap = document.getElementById('cp-desk-mounted-wrap');
  if (mountedWrap && currentStrip && !toolboxStripCollapsed) {
    const mod = pluginRuntime.getLoaded(currentStrip.id);
    if (mod?.bindStatusStrip) {
      try {
        mod.bindStatusStrip(mountedWrap, createPluginHost(currentStrip.id));
      } catch (err) {
        void handlePluginFault(currentStrip.id, `状态条交互异常：${String(err)}`);
      }
    } else {
      mountedWrap
        .querySelector<HTMLElement>(`[data-open-plugin="${currentStrip.id}"]`)
        ?.addEventListener('click', () => {
          activePluginId = currentStrip.id;
          activeView = 'plugin';
          renderView();
        });
    }
  }

  const listHost = document.getElementById('cp-tb-list-host');
  if (listHost) wireToolboxCardEvents(listHost);
}

const CURSOR_STYLE_OPTIONS = [
  { id: 'ragdoll', name: '奶盖布偶' },
  { id: 'calico', name: '花卷三花' },
  { id: 'black', name: '黑米小黑' },
  { id: 'orange-tabby', name: '大橘猫' },
  { id: 'tuxedo', name: '警长奶牛' },
  { id: 'siamese', name: '焦糖暹罗' },
  { id: 'golden-chinchilla', name: '招财金渐层' },
  { id: 'sakura-mochi', name: '樱花奶糕' },
  { id: 'british-blue', name: '英短蓝胖' },
] as const;

function renderCursorPlaygroundView(): void {
  const scope = cursorScope();
  const isMac = scope === 'macos';
  const cursorFault = pluginSnapshot.faulted[CURSOR_ID];
  const cursorOn = pluginSnapshot.enabled.includes(CURSOR_ID) && !cursorFault;
  const backLabel = getViewLabel(peekReturnView('toolbox'));

  bodyEl.innerHTML = `
    <div class="cp-sub-hdr" data-tauri-drag-region>
      <button type="button" class="cp-sub-back" id="btn-cursor-back">${icon('back', 15)}${esc(backLabel)}</button>
      <span class="cp-sub-title">全局猫咪光标试玩台</span>
      <button type="button" class="cp-switch ${cursorOn ? 'on' : ''}" id="sw-cursor-sub" role="switch" aria-checked="${cursorOn}" aria-label="开关全局猫咪光标" ${busyPluginId === CURSOR_ID ? 'disabled' : ''}></button>
    </div>

    <div class="cp-cursor-pad" id="cp-cursor-pad" tabindex="0" role="button" aria-label="光标试玩区，移动鼠标或按空格试玩">
      <span class="cp-cursor-pad-hint">把鼠标移到这里试滑，点击小猫会蹦一下</span>
      <div class="cp-pad-follower" id="cp-pad-follower">
        ${renderCatPortraitSvg(cursorPreviewBreed, 40, 'none', { framing: 'bust' })}
      </div>
    </div>

    <div class="cp-glass-group">
      <div class="cp-g-row cp-g-row-col">
        <div class="cp-row">
          <span class="cp-g-name">面板预览大小</span>
          <strong id="cp-cursor-size-lbl">${cursorPreviewSizePct}%</strong>
        </div>
        <input class="cp-cursor-range" id="cp-cursor-size-range" type="range" min="25" max="150" value="${cursorPreviewSizePct}" aria-label="指针预览大小" />
      </div>
      <div class="cp-g-row">
        <div class="cp-g-txt">
          <div class="cp-g-name">调音量时喵一声</div>
          <div class="cp-g-sub">按系统音量键触发轻柔猫叫</div>
        </div>
        <button type="button" class="cp-switch" id="sw-cursor-sub-voice" role="switch" aria-label="调音量时喵一声" disabled></button>
      </div>
      <div class="cp-g-row cp-g-row-col">
        <div class="cp-g-sub">暂停 <kbd class="cp-kbd">⌃⌥⌘P</kbd> · 紧急退出恢复原指针 <kbd class="cp-kbd">⌃⌥⌘K</kbd></div>
        ${
          isMac
            ? `<div class="cp-cursor-studio-acts">
                 <button type="button" class="cp-btn primary" id="btn-cursor-native-studio" ${busyPluginId ? 'disabled' : ''}>${cursorOn ? '打开原生试玩台' : '开启光标并打开原生试玩台'}</button>
                 <button type="button" class="cp-btn" id="btn-cursor-native-mech" ${busyPluginId ? 'disabled' : ''}>${cursorOn ? '骨骼动作' : '开启并看动作'}</button>
               </div>`
            : ''
        }
      </div>
    </div>

    <div class="cp-tool-sec-lbl">
      <span>小猫试滑 · 仅面板预览</span>
      <span>桌面另有 9 款小动物</span>
    </div>
    <div class="cp-cursor-grid" id="cp-cursor-grid">
      ${CURSOR_STYLE_OPTIONS.map((opt) => `
        <button type="button" class="cp-cursor-opt ${opt.id === cursorPreviewBreed ? 'active' : ''}" aria-pressed="${opt.id === cursorPreviewBreed}" data-cur-breed="${esc(opt.id)}">
          ${renderCatPortraitSvg(opt.id, 34, 'none', { framing: 'bust' })}
          <span>${esc(opt.name)}</span>
        </button>
      `).join('')}
    </div>
  `;

  document.getElementById('btn-cursor-back')?.addEventListener('click', () => {
    popSubview('toolbox');
  });
  document.getElementById('sw-cursor-sub')?.addEventListener('click', () => {
    void toggleCatCursorPlugin();
  });
  bindCursorVoice((reason) => showToast(`喵声设置失败：${reason}`, true), '#sw-cursor-sub-voice');

  const pad = document.getElementById('cp-cursor-pad');
  const follower = document.getElementById('cp-pad-follower');
  const applyPreviewSize = (pct: number) => {
    if (!follower) return;
    const scale = (0.72 + ((pct - 25) / 125) * 0.72).toFixed(2);
    follower.style.setProperty('scale', scale);
  };
  const triggerPadHop = () => {
    if (!follower) return;
    follower.classList.add('is-hop');
    window.setTimeout(() => follower.classList.remove('is-hop'), 160);
  };
  applyPreviewSize(cursorPreviewSizePct);

  pad?.addEventListener('mousemove', (ev) => {
    if (!follower) return;
    const rect = pad.getBoundingClientRect();
    follower.style.left = `${ev.clientX - rect.left}px`;
    follower.style.top = `${ev.clientY - rect.top}px`;
  });
  pad?.addEventListener('mousedown', triggerPadHop);
  pad?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      triggerPadHop();
    }
  });

  const sizeRange = document.getElementById('cp-cursor-size-range') as HTMLInputElement | null;
  const sizeLbl = document.getElementById('cp-cursor-size-lbl');
  sizeRange?.addEventListener('input', () => {
    cursorPreviewSizePct = Number(sizeRange.value) || 50;
    if (sizeLbl) sizeLbl.textContent = `${cursorPreviewSizePct}%`;
    applyPreviewSize(cursorPreviewSizePct);
  });

  document.getElementById('btn-cursor-native-studio')?.addEventListener('click', () => {
    if (!isTauriDesktopEnv()) {
      showToast('桌面客户端内将呼出 MomoyuPurrsor 原生试玩台');
      return;
    }
    void openCursorStudio('playground').catch((err) => showToast(`打开试玩台失败：${String(err)}`, true));
  });
  document.getElementById('btn-cursor-native-mech')?.addEventListener('click', () => {
    if (!isTauriDesktopEnv()) {
      showToast('桌面客户端内将展示 16 骨骼动画视图');
      return;
    }
    void openCursorStudio('mechanism').catch((err) => showToast(`打开骨骼动作失败：${String(err)}`, true));
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-cur-breed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.curBreed || 'ragdoll';
      cursorPreviewBreed = id;
      cursorPreviewTouched = true;
      showToast('已切换预览指针小猫');
      renderCursorPlaygroundView();
      bodyAvatarScope.hydrate(bodyEl, resolveCompanionAvatarOptions);
    });
  });
}

function renderPluginView(): void {
  const pid = activePluginId;
  if (!pid || !isToolboxPluginVisible(pid) || !isPluginRolledOut(pid) || !pluginSnapshot.enabled.includes(pid)) {
    activePluginId = null;
    activeView = resolveSafeCompanionView('toolbox');
    renderView();
    return;
  }
  if (pluginSnapshot.faulted[pid]) {
    activePluginId = null;
    activeView = 'toolbox';
    renderView();
    return;
  }
  const mod = pluginRuntime.getLoaded(pid);
  if (!mod) {
    bodyEl.innerHTML = `<div class="cp-center-note" role="status">正在打开道具…</div>`;
    void pluginRuntime.ensureLoaded(pid, pluginSnapshot, handlePluginFault).then((loaded) => {
      if (loaded && activeView === 'plugin' && activePluginId === pid) {
        renderView();
      }
    });
    return;
  }
  pluginRuntime.safeRenderView(mod, bodyEl, createPluginHost(pid), (faultId, reason) => {
    void handlePluginFault(faultId, reason);
  });
}

let lastRenderedView: string | null = null;

async function handleApplySquareTryOn(card: SquareCatCard): Promise<void> {
  const currentLoadout = getEffectiveMyLoadout();
  const currentDeskProp = loadSquareTryOnDeskProp() ?? currentLoadout.deskProp ?? null;
  const res = await applySquareTryOnDesktop({
    card,
    currentBreed: settings.catBreed || 'ragdoll',
    currentLoadout,
    currentDeskProp,
    applySettingsPatch: async (patch) => {
      await applySettingsPatch(patch);
    },
    onPreviewSync: ({ skin, loadout }) => {
      cachedPreviewSkins = [skin, ...cachedPreviewSkins.filter((s) => s.id !== skin.id)];
      const normalized = normalizeLiveLoadout(loadout);
      cachedWardrobeState = {
        plazaBaseUrl: cachedWardrobeState?.plazaBaseUrl || '',
        activeAccessories: normalized,
        activeAssetSkinId: skin.id,
        skinAccessories: {
          ...(cachedWardrobeState?.skinAccessories || {}),
          [skin.id]: normalized,
        },
        importedSkins: cachedWardrobeState?.importedSkins ?? [],
        importedAccessories: cachedWardrobeState?.importedAccessories ?? [],
      };
      settings = { ...settings, catBreed: SQUARE_TRYON_SKIN_ID };
    },
  });
  if (res.mode === 'tauri') {
    settings = { ...settings, catBreed: SQUARE_TRYON_SKIN_ID };
    await refreshWardrobeState();
  }
  playWarmAtelierSound('bell', Boolean(settings.soundMuted));
  renderChrome();
  if (activeView === 'toolbox') {
    renderToolboxListOnly();
  }
  if (activeView !== 'square') {
    showToast(`已换上「${card.displayName}」同款`, false, {
      label: '还原',
      durationMs: 4000,
      onClick: () => {
        void handleRestoreSquareTryOn();
      },
    });
  } else {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastEl.classList.add('hidden');
  }
}

async function handleRestoreSquareTryOn(): Promise<void> {
  const res = await restoreSquareTryOnDesktop({
    applySettingsPatch: async (patch) => {
      await applySettingsPatch(patch);
    },
    onPreviewRestore: (baseline) => {
      cachedPreviewSkins = cachedPreviewSkins.filter((s) => !isSquareTryOnSkinId(s.id));
      const normalized = normalizeLiveLoadout(baseline.loadout);
      const nextSkinAcc = { ...(cachedWardrobeState?.skinAccessories || {}) };
      delete nextSkinAcc[SQUARE_TRYON_SKIN_ID];
      cachedWardrobeState = {
        plazaBaseUrl: cachedWardrobeState?.plazaBaseUrl || '',
        activeAccessories: normalized,
        activeAssetSkinId: baseline.catBreed,
        skinAccessories: nextSkinAcc,
        importedSkins: (cachedWardrobeState?.importedSkins ?? []).filter(
          (entry) => !isSquareTryOnSkinId(entry?.skin?.id),
        ),
        importedAccessories: cachedWardrobeState?.importedAccessories ?? [],
      };
      settings = { ...settings, catBreed: baseline.catBreed };
    },
  });
  if (res.restored && res.baseline) {
    settings = { ...settings, catBreed: res.baseline.catBreed };
  }
  if (res.mode === 'tauri') {
    await refreshWardrobeState();
  }
  playWarmAtelierSound('boop', Boolean(settings.soundMuted));
  renderChrome();
  if (activeView === 'toolbox') {
    renderToolboxListOnly();
  } else if (activeView === 'square') {
    squareCtrlInstance?.refresh();
  }
  if (res.restored) {
    showToast('已还原我原来的装扮');
  }
}

function buildCurrentSquareRecipe(): SquareRecipe {
  const customSkins = getEffectiveCustomSkins();
  const curId = (settings.catBreed || '').toLowerCase();
  const matched = customSkins.find((s) => s.id.toLowerCase() === curId) ?? null;
  const skin: SquareRecipe['skin'] = matched
    ? {
        furColor: matched.furColor,
        furSecondaryColor: matched.furSecondaryColor,
        outlineColor: matched.outlineColor,
        pattern: matched.pattern,
        maskColor: matched.maskColor,
        bellyBibColor: matched.bellyBibColor,
        calicoPatchColor: matched.calicoPatchColor,
        earOuterColor: matched.earOuterColor,
        earInnerColor: matched.earInnerColor,
        eyeColorTop: matched.eyeColorTop,
        eyeColorBottom: matched.eyeColorBottom,
        rightEyeColorTop: matched.rightEyeColorTop,
        rightEyeColorBottom: matched.rightEyeColorBottom,
        pupilColor: matched.pupilColor,
        pupilShape: matched.pupilShape,
        eyeCatchlight: matched.eyeCatchlight,
        eyeCatchlightStyle: matched.eyeCatchlightStyle,
        faceShape: matched.faceShape,
        earShape: matched.earShape,
        noseShape: matched.noseShape,
        mouthShape: matched.mouthShape,
        blushAlways: matched.blushAlways,
        blushColor: matched.blushColor,
        headWidth: matched.headWidth,
        eyeScale: matched.eyeScale,
        bodyChubbiness: matched.bodyChubbiness,
      }
    : {};
  const acc = getEffectiveMyLoadout();
  const overlayDeskProp = loadSquareTryOnDeskProp();
  return sanitizeSquareRecipe({
    skin,
    accessories: {
      headTop: acc.headTop ?? null,
      face: acc.face ?? null,
      neck: acc.neck ?? null,
      deskProp: acc.deskProp ?? overlayDeskProp ?? null,
      headset: Boolean(acc.headset),
    },
  });
}

function renderSquareView(): void {
  const seq = ++squareRenderSeq;
  const host = {
    container: bodyEl,
    getCurrentBreed: () => settings.catBreed || 'ragdoll',
    getCurrentRecipe: buildCurrentSquareRecipe,
    localPreview: !isTauriDesktopEnv() && new URLSearchParams(location.search).get('mockTauri') === '1',
    getMyFriendCode: () => home?.profile.id || summary?.petId || null,
    getActiveTryOn: () => loadSquareTryOnState(),
    onBackToToolbox: () => {
      popSubview('toolbox');
    },
    onApplyTryOn: handleApplySquareTryOn,
    onRestoreLook: handleRestoreSquareTryOn,
    onPassCard: (friendCode: string, displayName: string) => {
      pendingAddFriendCode = friendCode;
      pushSubview('add');
      showToast(`已为你填好「${displayName}」的串门码，点添加即可互加搭子`);
    },
    onOpenExternal: (url: string) => {
      void invoke('open_url', { url }).catch(() => {
        window.open(url, '_blank', 'noopener');
      });
    },
    showToast: (msg: string, isError?: boolean) => showToast(msg, isError),
  };

  if (squareCtrlInstance) {
    void squareCtrlInstance.render(host);
    return;
  }

  bodyEl.innerHTML = `<div class="cp-card">正在推开猫咪广场小门…</div>`;
  void loadSquareController()
    .then((ctrl) => {
      if (seq !== squareRenderSeq || activeView !== 'square') return;
      void ctrl.render(host);
    })
    .catch(() => {
      if (seq !== squareRenderSeq || activeView !== 'square') return;
      showToast('猫咪广场暂时打不开，请稍后再试', true);
      activeView = resolveSafeCompanionView('toolbox');
      renderView();
    });
}

function renderView(): void {
  prog = loadProgression();
  if (activeView === 'cursor' && cursorScope() !== 'macos') {
    previousView = 'toolbox';
    activeView = cursorScope() === 'system' ? 'settings' : 'toolbox';
  }
  const safeView = resolveSafeCompanionView(activeView, activePluginId);
  if (safeView !== activeView) {
    activeView = safeView;
    if (safeView !== 'plugin') activePluginId = null;
  }
  const switchedView = lastRenderedView !== activeView;
  const composer = document.getElementById('cp-whisper-input') as HTMLTextAreaElement | null;
  const sameRoom = !switchedView && activeView === 'room' && composer?.dataset.peer === selectedPeerId;
  if (sameRoom && composer?.dataset.composing) {
    composer.dataset.pendingRender = '1';
    return;
  }
  const oldChat = sameRoom ? document.getElementById('cp-chat-box') : null;
  const readingTop = oldChat && oldChat.scrollHeight - oldChat.clientHeight - oldChat.scrollTop > 36
    ? oldChat.scrollTop : null;
  const refocus = sameRoom && composer && composer === document.activeElement;
  const selection = refocus ? [composer.selectionStart, composer.selectionEnd] : null;
  lastRenderedView = activeView;
  if (switchedView && activeView !== 'square') {
    squareCtrlInstance?.unmount();
  }
  if (switchedView && activeView !== 'toolbox' && toolboxReorderMode) {
    toolboxReorderMode = false;
  }
  if (switchedView && activeView !== 'settings') {
    settingsSectionsExpanded = createDefaultSettingsCollapsibleState();
  }
  if (switchedView) {
    editingMyName = false;
    editingAliasPeerId = null;
    stickerController?.close();
  }
  if (switchedView && activeView !== 'group-room') {
    groupChatCtrl.disposeMentionPopover();
  }
  if (switchedView && activeView !== 'add') {
    closeInvitePostcardPreview();
  }
  bodyAvatarScope.disposeAll();
  renderChrome();
  renderAutostartNudge();
  if (activeView === 'friends') renderFriendsHub();
  else if (activeView === 'square') renderSquareView();
  else if (activeView === 'cursor') renderCursorPlaygroundView();
  else if (activeView === 'room') renderFriendRoom();
  else if (activeView === 'group-room') groupChatCtrl.renderGroupRoom(bodyEl);
  else if (activeView === 'cats') renderCatsGallery();
  else if (activeView === 'stamps') renderStampBook();
  else if (activeView === 'add') renderAddFriendView();
  else if (activeView === 'toolbox') renderToolboxView();
  else if (activeView === 'plugin') renderPluginView();
  else renderSettingsView();
  bodyAvatarScope.hydrate(bodyEl, resolveCompanionAvatarOptions);
  if (readingTop !== null) {
    const nextChat = document.getElementById('cp-chat-box');
    if (nextChat) nextChat.scrollTop = readingTop;
  }
  if (selection && activeView === 'room') {
    const next = document.getElementById('cp-whisper-input') as HTMLTextAreaElement | null;
    next?.focus({ preventScroll: true });
    next?.setSelectionRange(selection[0], selection[1]);
  }
  if (switchedView) {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const enteringSub =
        activeView === 'settings' ||
        activeView === 'square' ||
        activeView === 'cursor' ||
        activeView === 'plugin' ||
        activeView === 'add' ||
        activeView === 'room' ||
        activeView === 'group-room';
      bodyEl.animate?.(
        enteringSub
          ? [{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'translateX(0)' }]
          : [{ opacity: .6, transform: 'translateY(3px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' },
      );
    }
    bodyEl.scrollTop = 0;
  }
}

// Header & Tab Controls
tabsNav.addEventListener('keydown', (event) => {
  const tabs = [tabFriendsBtn, tabCatsBtn, tabToolboxBtn].filter(tab => !tab.classList.contains('hidden'));
  const index = tabs.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  const move = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
    : move ? (index + move + tabs.length) % tabs.length : -1;
  if (next < 0) return;
  event.preventDefault();
  tabs[next].click();
  tabs[next].focus();
});
tabFriendsBtn.addEventListener('click', () => {
  viewStack.length = 0;
  activeView = 'friends';
  trackEvent('tab_switch', { tab: 'friends' });
  renderView();
});
tabCatsBtn.addEventListener('click', () => {
  viewStack.length = 0;
  activeView = 'cats';
  trackEvent('tab_switch', { tab: 'cats' });
  renderView();
});
tabToolboxBtn.addEventListener('click', () => {
  viewStack.length = 0;
  activeView = 'toolbox';
  trackEvent('tab_switch', { tab: 'toolbox' });
  renderView();
});
btnPin?.addEventListener('click', () => {
  togglePinAction();
});
btnDnd.addEventListener('click', () => {
  toggleDndAction();
});
btnGlobalTryonRestore?.addEventListener('click', () => {
  void handleRestoreSquareTryOn();
});
let previousView: CompanionViewId = 'toolbox';
// Save a stable target, never a detached DOM node. WebKit does not always
// focus clicked buttons, so resolve the opening control from the transition.
interface ReturnPoint {
  view: CompanionViewId;
  opener: string | null;
  plugin?: string;
  scrollTop: number;
}
const viewStack: ReturnPoint[] = [];

function returnPoint(next: CompanionViewId): ReturnPoint {
  const opener = next === 'settings' ? btnSettings.id
    : next === 'cursor' ? (activeView === 'settings' ? 'btn-open-cursor-studio' : 'cp-tb-cursor-card')
    : next === 'square' ? 'cp-tb-square-card'
    : document.activeElement?.id || null;
  return {
    view: activeView, opener, scrollTop: bodyEl.scrollTop,
    plugin: next === 'plugin' ? activePluginId ?? undefined : undefined,
  };
}

function restoreReturnPoint(point: ReturnPoint): void {
  if (point.view !== activeView) return;
  bodyEl.scrollTop = point.scrollTop;
  const target = point.plugin
    ? Array.from(bodyEl.querySelectorAll<HTMLElement>('[data-open-plugin-card]'))
        .find(card => card.dataset.openPluginCard === point.plugin)
    : point.opener ? document.getElementById(point.opener) : null;
  const fallback = activeView === 'toolbox' ? tabToolboxBtn
    : activeView === 'cats' ? tabCatsBtn : activeView === 'friends' ? tabFriendsBtn
    : bodyEl.querySelector<HTMLElement>('.cp-sub-back');
  const control = target && !target.matches(':disabled') && target.getClientRects().length ? target : fallback;
  control?.focus({ preventScroll: true });
  control?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
const VIEW_LABELS: Record<CompanionViewId, string> = {
  friends: '搭子',
  cats: '我的猫',
  toolbox: '百宝箱',
  square: '猫咪广场',
  cursor: '猫咪光标',
  settings: '设置',
  add: '邀请搭子',
  room: '聊天',
  'group-room': '群聊',
  stamps: '成长',
  plugin: '小道具',
};
function getViewLabel(view: CompanionViewId): string {
  return VIEW_LABELS[view] || '返回';
}
function peekReturnView(fallback: CompanionViewId = 'toolbox'): CompanionViewId {
  if (viewStack.length > 0) return viewStack[viewStack.length - 1].view;
  if (previousView !== activeView) return previousView;
  return resolveSafeCompanionView(fallback);
}
function pushSubview(next: CompanionViewId): void {
  if (activeView !== next) {
    if (viewStack[viewStack.length - 1]?.view !== activeView) {
      viewStack.push(returnPoint(next));
      if (viewStack.length > 8) viewStack.shift();
    }
    previousView = activeView;
  }
  activeView = resolveSafeCompanionView(next, activePluginId);
  renderView();
}
function popSubview(fallback: CompanionViewId = 'toolbox'): void {
  let target: CompanionViewId | undefined;
  let point: ReturnPoint | undefined;
  while (viewStack.length > 0) {
    const popped = viewStack.pop()!;
    if (popped.view !== activeView) {
      target = popped.view;
      point = popped;
      break;
    }
  }
  if (!target) {
    target = previousView !== activeView ? previousView : resolveSafeCompanionView(fallback);
  }
  previousView = viewStack.length > 0 ? viewStack[viewStack.length - 1].view : resolveSafeCompanionView(fallback);
  activeView = resolveSafeCompanionView(target, activePluginId);
  renderView();
  if (point) restoreReturnPoint(point);
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented) return;
  if (invitePostcardBackdropEl && !invitePostcardBackdropEl.classList.contains('hidden')) {
    event.preventDefault();
    closeInvitePostcardPreview();
    return;
  }
  const activeEl = document.activeElement as HTMLElement | null;
  if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
    return;
  }
  if (document.querySelector('.cp-sq-drawer-mask, .cp-group-backdrop, .cp-comm-backdrop, .cp-postcard-backdrop:not(.hidden), .cp-sticker-popover:not(.hidden), .cp-react-picker')) {
    return;
  }
  const openMove = document.querySelector<HTMLElement>('.cp-moves:not([hidden])');
  if (openMove) return;
  const isPoppable =
    activeView === 'settings' ||
    activeView === 'square' ||
    activeView === 'cursor' ||
    activeView === 'plugin' ||
    activeView === 'add' ||
    activeView === 'stamps' ||
    (!wideLayout() && (activeView === 'room' || activeView === 'group-room'));
  if (!isPoppable) return;
  event.preventDefault();
  popSubview(activeView === 'room' || activeView === 'group-room' || activeView === 'add' ? 'friends' : 'toolbox');
});

btnSettings.addEventListener('click', () => {
  if (activeView === 'settings' || (activeView === 'cursor' && peekReturnView() === 'settings')) {
    popSubview('toolbox');
    return;
  }
  pushSubview('settings');
});
btnClose.addEventListener('click', () => {
  closeCompanionWindowAction();
});
btnHomeUpdateCorner?.addEventListener('click', () => {
  void triggerManualUpdateAction();
});
function refreshUpdateViews(): void {
  renderChrome();
  if (activeView === 'settings') {
    renderSettingsView();
  }
}

async function revealApplicationsOrFallback(): Promise<void> {
  const issue = pendingUpdate?.installPathIssue;
  if (issue === 'read_only') {
    const targetUrl = sanitizeDomesticReleaseUrl(pendingUpdate?.releaseUrl);
    void invoke('open_release_page', { url: targetUrl }).catch(() => {
      try {
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      } catch {}
    });
    return;
  }
  if (!isTauriDesktopEnv()) {
    showToast('已打开「应用程序」文件夹，拖入后即可自动无感更新');
    return;
  }
  try {
    await invoke('reveal_macos_applications_setup');
    showToast('已打开「应用程序」文件夹，把摸摸鱼拖进去重新打开即可自动更新');
  } catch {
    showToast('请在访达中将摸摸鱼拖入「应用程序」文件夹后重新打开', true);
  }
}

async function triggerManualUpdateAction(): Promise<void> {
  if (updateBusyMode !== 'none') return;

  const ctrl = deriveUpdateControlState({
    busy: updateBusyMode,
    hotStatus,
    pendingUpdate,
    contentPack: hotContentPack,
    feedback: updateFeedback,
    enabledPluginCount: getVisibleEnabledPluginIds(pluginSnapshot.enabled).length,
    autoUpdateOnQuit: settings.autoUpdateOnQuit !== false,
  });

  if (ctrl.action === 'reveal-applications') {
    await revealApplicationsOrFallback();
    return;
  }

  if (ctrl.action === 'apply-staged') {
    updateBusyMode = 'applying';
    refreshUpdateViews();
    try {
      const applied = await applyHotUpdateNow(hotStatus?.stagedWebVersion);
      if (applied) {
        hotStatus = applied;
        updateFeedback = {
          kind: 'up-to-date',
          message: '最新小更新已同步生效',
          tone: 'green',
          checkedAt: Date.now(),
        };
        showToast('最新小更新已同步生效');
      } else {
        updateFeedback = {
          kind: 'error',
          message: '暂时未能应用小更新，请重启后再试',
          tone: 'error',
          checkedAt: Date.now(),
        };
        showToast('暂时未能应用小更新，请重启后再试', true);
      }
    } finally {
      updateBusyMode = 'none';
      refreshUpdateViews();
    }
    return;
  }

  if (ctrl.action === 'install-update' && pendingUpdate) {
    const targetVer = cleanVersionString(pendingUpdate.latestVersion);
    const payload = toRustUpdateInfoPayload(pendingUpdate);
    const fallbackUrl = sanitizeDomesticReleaseUrl(pendingUpdate.releaseUrl);
    const isStaged = Boolean(pendingUpdate.stagedReady);
    updateBusyMode = 'downloading';
    updateFeedback = {
      kind: 'native-update',
      message: isStaged
        ? `正在原地重启并切换至 v${targetVer}…`
        : `正在下载 v${targetVer} 安装包…`,
      tone: 'accent',
      checkedAt: Date.now(),
    };
    refreshUpdateViews();
    showToast(
      isStaged
        ? `正在原地重启并切换至 v${targetVer}…`
        : `正在下载 v${targetVer} 安装包，请稍候…`,
    );
    try {
      await invoke('install_update', { info: payload });
      window.setTimeout(() => {
        if (updateBusyMode === 'downloading') {
          updateBusyMode = 'none';
          refreshUpdateViews();
        }
      }, 3000);
    } catch {
      updateBusyMode = 'none';
      updateFeedback = {
        kind: 'error',
        message: '自动下载未成功，已为你打开国内官网下载页',
        tone: 'error',
        checkedAt: Date.now(),
      };
      refreshUpdateViews();
      showToast('自动下载未成功，已为你打开国内官网下载页', true);
      void invoke('open_release_page', { url: fallbackUrl }).catch(() => {
        try {
          window.open(fallbackUrl, '_blank', 'noopener,noreferrer');
        } catch {}
      });
    }
    return;
  }

  if (ctrl.action === 'open-release') {
    const targetUrl = sanitizeDomesticReleaseUrl(pendingUpdate?.releaseUrl);
    void invoke('open_release_page', { url: targetUrl }).catch(() => {
      try {
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
      } catch {}
    });
    return;
  }

  updateBusyMode = 'checking';
  refreshUpdateViews();

  try {
    const [hotSettled, nativeSettled] = await Promise.allSettled([
      invoke<HotUpdateStatus>('hot_update_check_now'),
      invoke<RawUpdateInfo>('check_for_update'),
    ]);

    let hotError: string | null = null;
    if (hotSettled.status === 'fulfilled' && hotSettled.value) {
      hotStatus = hotSettled.value;
      if (hotStatus.lastError) updateResult(hotStatus.stagedWebVersion, hotStatus.lastError, 'check');
      if (hotSettled.value.nativeVersion) {
        appVersion = cleanVersionString(hotSettled.value.nativeVersion, appVersion);
      }
    } else if (hotSettled.status === 'rejected') {
      hotError = String(hotSettled.reason || '检查内容更新失败');
      updateResult(hotStatus?.stagedWebVersion, hotError, 'check');
    }

    let nativeError: string | null = null;
    let normalizedNative: NormalizedUpdateInfo | null = null;
    if (nativeSettled.status === 'fulfilled') {
      normalizedNative = normalizeUpdateInfo(nativeSettled.value);
      if (normalizedNative) {
        pendingUpdate = normalizedNative;
        if (normalizedNative.currentVersion) {
          appVersion = cleanVersionString(normalizedNative.currentVersion, appVersion);
        }
      } else {
        nativeError = '未获取到版本信息';
      }
    } else {
      nativeError = String(nativeSettled.reason || '检查版本失败');
    }

    const pack = await getHotContentPack().catch(() => null);
    if (pack) {
      hotContentPack = pack;
      syncRolloutFromContentPack(pack);
    }

    updateFeedback = evaluateManualUpdateCheck({
      hotStatus,
      hotError,
      nativeInfo: normalizedNative,
      nativeError,
      contentPack: hotContentPack,
    });
    showToast(updateFeedback.message, updateFeedback.tone === 'error');
  } catch {
    updateFeedback = {
      kind: 'error',
      message: '网络不太顺畅，暂时无法检查更新，请稍后再试',
      tone: 'error',
      checkedAt: Date.now(),
    };
    showToast(updateFeedback.message, true);
  } finally {
    updateBusyMode = 'none';
    refreshUpdateViews();
  }
}

// Live 1s heartbeat ONLY ticks enabled & loaded plugins (zero overhead when none equipped or window hidden!)
window.setInterval(() => {
  for (const id of pluginSnapshot.enabled) {
    if (!isToolboxPluginVisible(id)) continue;
    if (document.hidden) break;
    if (!isPluginRolledOut(id)) continue;
    if (pluginSnapshot.faulted[id]) continue;
    const mod = pluginRuntime.getLoaded(id);
    if (!mod) continue;
    pluginRuntime.safeTick(mod, createPluginHost(id), (pid, reason) => {
      void handlePluginFault(pid, reason);
    });
  }
}, 1000);

// Boot Sequence (SWR 0ms first paint + parallel IPC + non-blocking plugin hydration)
async function boot(): Promise<void> {
  const isMacPlatform = /mac/i.test(navigator.platform || navigator.userAgent);
  if (isTauriDesktopEnv() && isMacPlatform) {
    document.documentElement.dataset.nativeVibrancy = '1';
  }
  let bootInitialized = false;
  initAppleTheme(() => {
    syncNativeWindowTheme();
    if (bootInitialized) renderView();
  });
  autoDayNightCtrl = createAutoDayNightController({
    getCurrentTheme: () => ({
      pref: loadAppleThemePreference(),
      resolved: document.documentElement.dataset.momoyuTheme || 'light',
    }),
    applyTheme: (target) => {
      applyAutoManagedTheme(target);
    },
    onModeChanged: () => {
      if (bootInitialized && activeView === 'settings') requestAutoDayNightRender();
    },
    nowFn: () => qaMockNowDate ?? new Date(),
    systemDarkFn: () =>
      qaMockSystemDark !== null
        ? qaMockSystemDark
        : Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches),
  });
  syncNativeWindowTheme();
  chatAppearance = loadChatAppearance();
  bootInitialized = true;
  let lastWideState = wideLayout();
  let resizeRafId: number | null = null;
  let resizeIdleTimer: number | null = null;
  window.addEventListener('resize', () => {
    shellEl.dataset.resizing = '1';
    if (resizeIdleTimer !== null) window.clearTimeout(resizeIdleTimer);
    resizeIdleTimer = window.setTimeout(() => {
      resizeIdleTimer = null;
      delete shellEl.dataset.resizing;
    }, 120);
    if (resizeRafId !== null) return;
    resizeRafId = window.requestAnimationFrame(() => {
      resizeRafId = null;
      const nowWide = wideLayout();
      syncConversationLayout();
      if (nowWide !== lastWideState) {
        lastWideState = nowWide;
        if (activeView === 'friends') renderView();
        else if (nowWide && headerAvatarScope.count === 0) {
          headerAvatarScope.hydrate(headerSwatch, resolveCompanionAvatarOptions);
        }
      }
    });
  });
  if (!FEATURE_FLAGS.headerPinButton) {
    companionPinned = false;
    void invoke('set_companion_pinned', { pinned: false }).catch(() => {});
  }
  scheduleSubwindowAlwaysOnTop(() => companionPinned);
  // Wire 8 edge/corner window resize handles:
  // - macOS: Rust polls NSEvent::mouseLocation() + pressedMouseButtons() at ~80Hz (works even outside window bounds)
  // - Windows/Linux: native Tauri startResizeDragging (with pointermove fallback)
  document.querySelectorAll<HTMLElement>('[data-resize]').forEach((handle) => {
    handle.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      const dir = handle.dataset.resize as
        | 'North'
        | 'South'
        | 'East'
        | 'West'
        | 'NorthWest'
        | 'NorthEast'
        | 'SouthWest'
        | 'SouthEast'
        | undefined;
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();

      const runManualResize = () => {
        const startScreenX = e.screenX;
        const startScreenY = e.screenY;
        const startClientX = e.clientX;
        const startClientY = e.clientY;
        let pendingDx = 0;
        let pendingDy = 0;
        let hasDelta = false;
        let rafId: number | null = null;
        let ready = false;
        let finished = false;
        let chain: Promise<unknown> = invoke('begin_menu_manual_resize', { dir })
          .then(() => {
            ready = true;
            if (hasDelta) {
              return invoke('step_menu_manual_resize', { dx: pendingDx, dy: pendingDy }).catch(() => {});
            }
          })
          .catch(() => {});

        const flush = () => {
          rafId = null;
          if (!ready || finished || !hasDelta) return;
          const dx = pendingDx;
          const dy = pendingDy;
          chain = chain.then(() => invoke('step_menu_manual_resize', { dx, dy }).catch(() => {}));
        };
        const updateDelta = (ev: MouseEvent) => {
          const sdx = ev.screenX - startScreenX;
          const sdy = ev.screenY - startScreenY;
          const cdx = ev.clientX - startClientX;
          const cdy = ev.clientY - startClientY;
          pendingDx = sdx !== 0 ? sdx : cdx;
          pendingDy = sdy !== 0 ? sdy : cdy;
          if (pendingDx !== 0 || pendingDy !== 0) hasDelta = true;
        };
        const onMove = (ev: MouseEvent) => {
          if (finished) return;
          updateDelta(ev);
          if (rafId === null) rafId = window.requestAnimationFrame(flush);
        };
        const cleanup = (ev?: MouseEvent) => {
          if (finished) return;
          if (ev) updateDelta(ev);
          finished = true;
          if (rafId !== null) window.cancelAnimationFrame(rafId);
          window.removeEventListener('mousemove', onMove, true);
          window.removeEventListener('mouseup', cleanup, true);
          const finalDx = pendingDx;
          const finalDy = pendingDy;
          const applyFinal = hasDelta;
          chain = chain
            .then(() =>
              applyFinal
                ? invoke('step_menu_manual_resize', { dx: finalDx, dy: finalDy }).catch(() => {})
                : undefined,
            )
            .then(() => invoke('end_menu_manual_resize').catch(() => {}));
        };
        window.addEventListener('mousemove', onMove, true);
        window.addEventListener('mouseup', cleanup, true);
      };

      if (isMacPlatform) {
        runManualResize();
        return;
      }

      void getCurrentWindow()
        .startResizeDragging(dir)
        .catch(() => runManualResize());
    });
  });
  // Frame 0: paint cached SWR friends (or calm warm-paper skeleton on cold start) immediately!
  renderView();

  // Start social connection & SWR background refresh IN PARALLEL with local metadata IPCs!
  const socialBootPromise = connectIfNeeded().then(() => {
    void invoke<string | null>('social_check_clipboard_invite').catch(() => null);
  });

  const [ver, loaded, cachedUpdate, hotHealthy, pack, snap, hydratedOrder, loadedHaptics] = await Promise.all([
    invoke<string>('get_app_version').catch(() => ''),
    invoke<Partial<AppSettings>>('get_settings').catch(() => null),
    invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
    getHotUpdateStatus().catch(() => null),
    getHotContentPack().catch(() => null),
    getPluginSystemSnapshot().catch(() => null),
    hydrateCustomToolboxOrderFromKv().catch(() => null),
    getHapticCapabilities().catch(() => ({ supported: false, enabled: false })),
  ]);

  if (ver) appVersion = cleanVersionString(ver, appVersion);
  if (loaded) settings = { ...settings, ...loaded };
  if (loadedHaptics) {
    hapticCapabilities = {
      supported: Boolean(loadedHaptics.supported),
      enabled: Boolean(loadedHaptics.supported) && settings.hapticPurrEnabled !== false,
    };
    setPetHapticRuntimeConfig({
      supported: hapticCapabilities.supported,
      enabled: settings.hapticPurrEnabled !== false,
      quietMode: getQuietCatMode(),
    });
  }
  if (cachedUpdate) pendingUpdate = normalizeUpdateInfo(cachedUpdate);
  if (hotHealthy) {
    hotStatus = hotHealthy;
    if (hotHealthy.nativeVersion) {
      appVersion = cleanVersionString(hotHealthy.nativeVersion, appVersion);
    }
  }
  if (pack) {
    hotContentPack = pack;
    syncRolloutFromContentPack(pack);
  }
  if (snap) pluginSnapshot = snap;
  if (hydratedOrder && hydratedOrder.length > 0) toolboxCustomOrder = hydratedOrder;

  subscribeRollout(() => {
    if (activeView === 'plugin' && activePluginId && !isPluginRolledOut(activePluginId)) {
      activePluginId = null;
      activeView = resolveSafeCompanionView('toolbox');
    }
    if (isFeatureRolledOut('music_stage') && pluginSnapshot.enabled.includes('desk-music-stage')) {
      void hydrateEnabledPlugins().then(() => renderView());
    } else {
      renderView();
    }
  });
  void initRolloutEngine();

  try {
    const pendingPid = window.localStorage.getItem(PLUGIN_PENDING_OPEN_KEY);
    if (pendingPid) {
      window.localStorage.removeItem(PLUGIN_PENDING_OPEN_KEY);
      if (isToolboxPluginVisible(pendingPid) && pluginSnapshot.enabled.includes(pendingPid)) {
        activePluginId = pendingPid;
        activeView = 'plugin';
      } else {
        activePluginId = null;
        activeView = resolveSafeCompanionView('toolbox');
      }
    }
  } catch {}
  if (activeView === 'plugin' && activePluginId && !isPluginRolledOut(activePluginId)) {
    activePluginId = null;
    activeView = resolveSafeCompanionView('toolbox');
  }

  renderView();
  renderAutostartNudge();
  void syncTrustStripMetrics();

  async function consumePendingDropJob(explicitJob?: PendingDropJob | null): Promise<void> {
    let job: PendingDropJob | null = explicitJob || null;
    if (!job) {
      try {
        const raw = window.localStorage.getItem(PLUGIN_PENDING_DROP_KEY);
        if (raw) {
          window.localStorage.removeItem(PLUGIN_PENDING_DROP_KEY);
          job = JSON.parse(raw) as PendingDropJob;
        }
      } catch {}
    } else {
      try {
        window.localStorage.removeItem(PLUGIN_PENDING_DROP_KEY);
      } catch {}
    }
    if (!job || !job.pluginId || !job.files?.length) return;
    if (!isToolboxPluginVisible(job.pluginId)) {
      activePluginId = null;
      activeView = resolveSafeCompanionView('toolbox');
      renderView();
      return;
    }
    try {
      if (!pluginSnapshot.enabled.includes(job.pluginId)) {
        pluginSnapshot = await enableToolboxPlugin(job.pluginId);
      }
      const mod = await pluginRuntime.ensureLoaded(job.pluginId, pluginSnapshot, handlePluginFault);
      if (!mod) return;
      activePluginId = job.pluginId;
      activeView = 'plugin';
      renderView();
      const browserFiles: File[] = [];
      for (const entry of job.files) {
        try {
          browserFiles.push(await readDroppedFileToBrowserFile(entry));
        } catch {}
      }
      if (browserFiles.length > 0 && typeof mod.onDropFiles === 'function') {
        await mod.onDropFiles(browserFiles, job.actionId, createPluginHost(job.pluginId));
      }
    } catch (err) {
      showToast(`接收拖放文件失败：${String(err)}`, true);
    }
  }
  void consumePendingDropJob();

  try {
    await listen<PendingDropJob>('momoyu-open-plugin-drop', (ev) => {
      if (ev.payload?.pluginId) {
        void consumePendingDropJob(ev.payload);
      }
    });
  } catch {}

  // Hydrate enabled plugins asynchronously so friend cards are NEVER blocked by plugin modules.
  if (pluginSnapshot.enabled.length > 0) {
    void hydrateEnabledPlugins().then(() => {
      if (activeView === 'toolbox' || activeView === 'plugin' || activeView === 'room') {
        renderView();
      }
    });
  }
  void socialBootPromise;

  window.addEventListener('focus', () => {
    if (!companionPinned) {
      applySubwindowAlwaysOnTop(false);
    }
    void invoke<string | null>('social_check_clipboard_invite').catch(() => null);
  });

  window.addEventListener('blur', () => {
    if (!companionPinned) {
      scheduleSubwindowAlwaysOnTop(() => companionPinned);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (!companionPinned) {
      applySubwindowAlwaysOnTop(false);
    }
  });

  // Quick actions and tray controls can change these while the panel stays open.
  try {
    await listen<AppSettings>('kuro-settings', ({ payload }) => {
      if (!payload) return;
      const changedByDesktop = desktopPreferencesChanged(payload, settings) ||
        payload.collarColor !== settings.collarColor || payload.whiteKeyboard !== settings.whiteKeyboard ||
        payload.obsEnabled !== settings.obsEnabled || payload.mcpEnabled !== settings.mcpEnabled ||
        payload.autoHideOnMeeting !== settings.autoHideOnMeeting ||
        payload.systemOpReactionsEnabled !== settings.systemOpReactionsEnabled ||
        payload.scale !== settings.scale ||
        payload.clickThroughLocked !== settings.clickThroughLocked ||
        payload.typingSoundEnabled !== settings.typingSoundEnabled ||
        payload.hapticPurrEnabled !== settings.hapticPurrEnabled ||
        payload.alwaysOnTop !== settings.alwaysOnTop || payload.autostart !== settings.autostart ||
        payload.autostartAdmin !== settings.autostartAdmin || payload.renderMode !== settings.renderMode ||
        payload.catBreed !== settings.catBreed;
      if (!changedByDesktop) return;
      const atChange = editSequence;
      void settingsWrite.then(async () => {
        const fresh = await invoke<AppSettings>('get_settings').catch(() => null);
        if (!fresh || atChange !== editSequence) return;
        settings = fresh;
        hapticCapabilities = {
          ...hapticCapabilities,
          enabled: hapticCapabilities.supported && settings.hapticPurrEnabled !== false,
        };
        setPetHapticRuntimeConfig({
          supported: hapticCapabilities.supported,
          enabled: settings.hapticPurrEnabled !== false,
          quietMode: getQuietCatMode(),
        });
        if (activeView === 'cats' || activeView === 'settings') renderView();
        else renderChrome();
      });
    });
  } catch { /* Browser preview has no desktop events. */ }

  // When the kept-alive companion panel is reopened, silently refresh friends via SWR (<15ms).
  try {
    await listen('kuro-menu-opened', () => {
      if (!FEATURE_FLAGS.headerPinButton) {
        companionPinned = false;
        void invoke('set_companion_pinned', { pinned: false }).catch(() => {});
      }
      scheduleSubwindowAlwaysOnTop(() => companionPinned);
      void refreshHome(false);
    });
  } catch {}

  try {
    await listen<string>('momoyu-invite-received', () => {
      activeView = 'friends';
      void invoke<SocialSummary>('social_status')
        .then((s) => {
          summary = s;
          renderView();
        })
        .catch(() => renderView());
    });
  } catch {}

  void onHotUpdateReady(() => {
    void getHotUpdateStatus().then((st) => {
      if (st) hotStatus = st;
      updateFeedback = {
        kind: 'staged-update',
        message: '已同步最新小更新，点击「刷新生效」或重启后生效',
        tone: 'accent',
        checkedAt: Date.now(),
      };
      refreshUpdateViews();
      showToast('已同步最新小更新，点击刷新或重启后生效');
    });
  });

  void onHotContentPackUpdated((pack) => {
    hotContentPack = pack;
    syncRolloutFromContentPack(pack);
    refreshUpdateViews();
  });

  try {
    await listen<{ stage?: string; message?: string; info?: RawUpdateInfo | null }>('kuro-update-status', (ev) => {
      const payload = ev.payload;
      if (!payload) return;
      if (payload.info) {
        const norm = normalizeUpdateInfo(payload.info);
        if (norm) pendingUpdate = norm;
      }
      if (payload.stage === 'checking') {
        updateBusyMode = 'checking';
      } else if (
        payload.stage === 'downloading' ||
        payload.stage === 'verifying' ||
        payload.stage === 'installing'
      ) {
        updateBusyMode = 'downloading';
        updateFeedback = {
          kind: 'native-update',
          message: payload.message || '正在下载最新版本…',
          tone: 'accent',
          checkedAt: Date.now(),
        };
      } else if (payload.stage === 'native_staged') {
        updateBusyMode = 'none';
        if (pendingUpdate) {
          pendingUpdate = { ...pendingUpdate, stagedReady: true };
        }
        const targetVer = pendingUpdate?.latestVersion || '';
        updateFeedback = {
          kind: 'native-update',
          message: targetVer
            ? `新版 v${targetVer} 已后台就绪（退出自动装，或点此 2 秒重启）`
            : (payload.message || '新版本已后台就绪，点此 2 秒重启更新'),
          tone: 'accent',
          checkedAt: Date.now(),
        };
      } else if (payload.stage === 'available') {
        updateBusyMode = 'none';
        const targetVer = pendingUpdate?.latestVersion || '';
        updateFeedback = {
          kind: 'native-update',
          message: targetVer ? `发现新版本 v${targetVer}，前往更新` : (payload.message || '发现新版本，前往更新'),
          tone: 'accent',
          checkedAt: Date.now(),
        };
      } else if (payload.stage === 'hot_staged') {
        updateBusyMode = 'none';
        updateFeedback = {
          kind: 'staged-update',
          message: payload.message || '已同步最新小更新，点击「刷新生效」或重启后生效',
          tone: 'accent',
          checkedAt: Date.now(),
        };
        void getHotUpdateStatus().then((st) => {
          if (st) {
            hotStatus = st;
            refreshUpdateViews();
          }
        });
      } else if (payload.stage === 'up_to_date') {
        updateBusyMode = 'none';
        updateFeedback = {
          kind: 'up-to-date',
          message: payload.message || '已是最新版本',
          tone: 'green',
          checkedAt: Date.now(),
        };
      } else if (payload.stage === 'error') {
        updateBusyMode = 'none';
        updateFeedback = {
          kind: 'error',
          message: payload.message || '网络不太顺畅，暂时无法检查更新，请稍后再试',
          tone: 'error',
          checkedAt: Date.now(),
        };
      }
      refreshUpdateViews();
    });
  } catch {}

  void onPluginsUpdated((snap) => {
    pluginSnapshot = snap;
    void hydrateEnabledPlugins().then(() => renderView());
  });

  try {
    await listen<{ pluginId?: string }>(PLUGIN_OPEN_PANEL_EVENT, (ev) => {
      try {
        window.localStorage.removeItem(PLUGIN_PENDING_OPEN_KEY);
      } catch {}
      const pid = ev.payload?.pluginId;
      if (pid && isToolboxPluginVisible(pid) && isPluginRolledOut(pid) && pluginSnapshot.enabled.includes(pid)) {
        activePluginId = pid;
        activeView = 'plugin';
      } else {
        activePluginId = null;
        activeView = resolveSafeCompanionView('toolbox');
      }
      renderView();
    });
  } catch {}

  try {
    await listen<boolean>('momoyu-companion-pin-state', (ev) => {
      const nextPinned = resolveEffectiveCompanionPinned(Boolean(ev.payload));
      companionPinned = nextPinned;
      if (Boolean(ev.payload) && !nextPinned) {
        void invoke('set_companion_pinned', { pinned: false }).catch(() => {});
      }
      renderChrome();
      scheduleSubwindowAlwaysOnTop(() => companionPinned);
    });
  } catch {}

  try {
    await listen<{ tab?: string; peerId?: string | null; pinned?: boolean }>('momoyu-companion-navigate', (ev) => {
      if (typeof ev.payload?.pinned === 'boolean') {
        const nextPinned = resolveEffectiveCompanionPinned(ev.payload.pinned);
        companionPinned = nextPinned;
        if (ev.payload.pinned && !nextPinned) {
          void invoke('set_companion_pinned', { pinned: false }).catch(() => {});
        }
      }
      scheduleSubwindowAlwaysOnTop(() => companionPinned);
      try {
        const pendingPid = window.localStorage.getItem(PLUGIN_PENDING_OPEN_KEY);
        if (pendingPid) {
          window.localStorage.removeItem(PLUGIN_PENDING_OPEN_KEY);
          if (isToolboxPluginVisible(pendingPid) && isPluginRolledOut(pendingPid) && pluginSnapshot.enabled.includes(pendingPid)) {
            activePluginId = pendingPid;
            activeView = 'plugin';
            renderView();
            return;
          }
        }
      } catch {}
      const tab = ev.payload?.tab;
      if (tab === 'settings') {
        if (activeView === 'cursor' && peekReturnView() === 'settings') popSubview();
        else pushSubview('settings');
        return;
      }
      viewStack.length = 0;
      previousView = tab === 'add' || tab === 'room' ? 'friends' : 'toolbox';
      if (tab && tab.startsWith('plugin:')) {
        const pid = tab.slice('plugin:'.length);
        if (pid && isToolboxPluginVisible(pid) && isPluginRolledOut(pid) && pluginSnapshot.enabled.includes(pid)) {
          activePluginId = pid;
          activeView = 'plugin';
        } else {
          activePluginId = null;
          activeView = resolveSafeCompanionView('toolbox');
        }
      } else if (tab === 'add') activeView = 'add';
      else if (tab === 'cats') activeView = 'cats';
      else if (tab === 'square') activeView = resolveSafeCompanionView('square');
      else if (tab === 'toolbox') activeView = resolveSafeCompanionView('toolbox');
      else if (tab === 'stamps') activeView = resolveSafeCompanionView('stamps');
      else if (tab === 'room' && ev.payload?.peerId) {
        openFriendRoom(ev.payload.peerId);
        return;
      } else {
        activeView = 'friends';
      }
      renderView();
    });
  } catch {}

  try {
    await listen<{ name?: string; id?: string }>('momoyu-custom-cat-saved', async (ev) => {
      try {
        const loaded = await invoke<Partial<AppSettings>>('get_settings');
        if (loaded) settings = { ...settings, ...loaded };
      } catch {}
      clearTryOnIfExternalBreedChanged(ev.payload?.id || settings.catBreed);
      await refreshWardrobeState();
      await refreshHome(true);
      renderView();
    });
  } catch {}

  try {
    await listen<SocialSummary>('momoyu-social-summary', (ev) => {
      summary = ev.payload;
      const sig = `${ev.payload?.signedIn}|${ev.payload?.friendCount}|${ev.payload?.unreadCount}|${ev.payload?.incomingRequests}|${ev.payload?.dnd}`;
      if (sig !== lastSummarySig) {
        lastSummarySig = sig;
        if (ev.payload?.signedIn) void refreshHome(false);
      }
      renderChrome();
    });
  } catch {}

  try {
    await listen('momoyu-progression-updated', () => {
      void refreshWardrobeState().then(() => renderView());
    });
  } catch {}
  try {
    await listen<{ mode?: string }>(DISPLAY_MODE_EVENT_NAME, (ev) => {
      const next = normalizeDesktopDisplayMode(ev.payload?.mode);
      if (next !== desktopDisplayMode) {
        desktopDisplayMode = next;
        if (activeView === 'settings') renderView();
        else renderChrome();
      }
    });
  } catch {}
  await refreshWardrobeState();
  renderView();
  window.addEventListener('storage', (ev) => {
    if (ev.key === DISPLAY_MODE_STORAGE_KEY) {
      const next = loadDesktopDisplayMode();
      if (next !== desktopDisplayMode) {
        desktopDisplayMode = next;
        if (activeView === 'settings') renderView();
        else renderChrome();
      }
    }
    if (ev.key === 'momoyu_wardrobe_preview_v1' && !isTauriDesktopEnv() && ev.newValue) {
      try {
        const { activeAssetSkinId, collarColor } = JSON.parse(ev.newValue);
        if (activeAssetSkinId === CUSTOM_CAT_ID) settings.catBreed = activeAssetSkinId;
        if (typeof collarColor === 'string') settings.collarColor = collarColor;
      } catch { /* Ignore incomplete preview records. */ }
    }
    if (
      ev.key === 'momoyu_wardrobe_preview_v1' ||
      ev.key === 'momoyu_square_last_loadout_v1' ||
      ev.key === 'momoyu_progression_v1' ||
      ev.key === SQUARE_TRYON_STATE_KEY ||
      ev.key === SQUARE_TRYON_DESKPROP_KEY
    ) {
      void refreshWardrobeState().then(() => renderView());
    }
  });
  void loadOpsMoodPack();

  // Support optional QA query parameters (?tab=square|settings|cats&theme=seaside|dark|light&mockTauri=1)
  try {
    const qp = new URLSearchParams(window.location.search);
    const isMockTauri = qp.get('mockTauri') === '1' && !('__TAURI_INTERNALS__' in window);
    let sampleGroup = '';
    if (isMockTauri) {
      home = {
        profile: {
          id: 'MM7N2A59P3C8',
          name: '奶盖',
          breed: 'ragdoll',
          mood: '专心敲字中',
          dnd: false,
        },
        contacts: [
          {
            id: MOCK_PREVIEW_PEER_ID,
            name: '花卷',
            breed: 'calico',
            mood: '在线摸鱼 · 等你来叠叠乐',
            friend: true,
            todayInteractions: 18,
          },
        ],
        requests: [],
        blocked: [],
        invites: [],
      };
      homeHydrated = true;
      roomMessages = [
        {
          id: 'mock_m1',
          mine: false,
          kind: 'whisper',
          body: '我整理了上午讨论的方案，你下午有空一起看看吗？',
          createdAt: '',
        },
        {
          id: 'mock_m2',
          mine: true,
          kind: 'whisper',
          body: '好，三点见。我把新版本也带上。',
          createdAt: '',
        },
      ];
      if (import.meta.env.DEV && qp.get('sample') === '1') {
        const { installConversationSample } = await import('../scripts/ui-craft-sample');
        const sample = installConversationSample(groupApi, home.profile.id, MOCK_PREVIEW_PEER_ID);
        sampleGroup = sample.groupId;
        home.contacts.push(...sample.others);
        await groupChatCtrl.refreshGroups();
      }
      previewRoomMessagesByPeer.set(MOCK_PREVIEW_PEER_ID, [...roomMessages]);
      if (!selectedPeerId) {
        selectedPeerId = MOCK_PREVIEW_PEER_ID;
      }
    }
    const qTheme = qp.get('theme');
    const qChat = qp.get('chat') || legacyChatStyle(qTheme);
    if (qTheme && MOMOYU_THEME_OPTIONS.some(theme => theme.id === qTheme)) {
      autoDayNightCtrl?.disableIfActive();
      saveAndBroadcastAppleTheme(qTheme as AppleThemePreference);
      syncNativeWindowTheme();
    }
    const qMockTime = qp.get('mockTime');
    if (qMockTime && /^\d{1,2}:\d{2}$/.test(qMockTime)) {
      const [hh, mm] = qMockTime.split(':').map(Number);
      const d = new Date();
      d.setHours(hh, mm, 0, 0);
      qaMockNowDate = d;
    }
    const qAutoDayNight = qp.get('autoDayNight');
    if (qAutoDayNight === 'schedule' || qAutoDayNight === 'system' || qAutoDayNight === 'off') {
      autoDayNightCtrl?.setMode(qAutoDayNight);
    }
    if (isChatStyle(qChat)) {
      chatAppearance = { ...chatAppearance, style: qChat };
      saveChatAppearance(chatAppearance);
    }
    const qSettingsCat = qp.get('settingsCat');
    if (qSettingsCat === 'display' || qSettingsCat === 'interaction' || qSettingsCat === 'general') {
      activeSettingsCategory = qSettingsCat;
    }
    const qTab = qp.get('tab');
    if (qTab) {
      if (qTab === 'group-room' && sampleGroup) {
        await groupChatCtrl.openGroupRoom(sampleGroup);
      } else if (qTab === 'room' && isMockTauri) {
        selectedPeerId = MOCK_PREVIEW_PEER_ID;
        activeView = 'room';
      } else {
        activeView = resolveSafeCompanionView(qTab, qp.get('plugin'));
      }
      renderView();
    } else if (isMockTauri || qTheme || qChat) {
      renderView();
    }
  } catch {}

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      tabsNav.dataset.ready = '1';
    });
  });

  if (groupApi.getAuthTicket()) {
    void groupChatCtrl.refreshGroups();
    groupChatCtrl.startRealtimeLoop();
  }

  (window as unknown as Record<string, unknown>).__MOMOYU_COMPANION_QA__ = {
    exportWeeklyReportDataUrl: async () => {
      const blob = await exportWarmWeeklyReportPng();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(blob);
      });
    },
    getCurrentBreed: () => settings.catBreed,
    setWeeklyExpanded: (exp: boolean) => {
      weeklyFoldExpanded = exp;
      renderWeeklyFoldBar(false);
    },
    setPreviewWardrobe: (patch: {
      activeAccessories?: Partial<AccessoryLoadout>;
      skins?: CatSkinConfig[];
      breedId?: string;
    }) => {
      if (patch.breedId) {
        settings = { ...settings, catBreed: patch.breedId };
      }
      if (patch.skins) {
        cachedPreviewSkins = patch.skins;
      }
      cachedWardrobeState = {
        plazaBaseUrl: cachedWardrobeState?.plazaBaseUrl || '',
        importedSkins: cachedWardrobeState?.importedSkins ?? [],
        importedAccessories: cachedWardrobeState?.importedAccessories ?? [],
        activeAccessories: normalizeLiveLoadout(
          patch.activeAccessories ?? cachedWardrobeState?.activeAccessories,
        ),
      };
      renderView();
    },
    setShowAllBreeds: (show: boolean) => {
      showAllBreeds = Boolean(show);
      renderView();
    },
    getLiveAvatarStats: () => ({
      headerCount: headerAvatarScope.count,
      bodyCount: bodyAvatarScope.count,
      activeRunningCount: headerAvatarScope.activeRunningCount + bodyAvatarScope.activeRunningCount,
    }),
    setPreviewHome: (patch: {
      profile: HomePayload['profile'];
      contacts?: ContactCard[];
      friendAccessories?: Record<string, { skin?: Partial<CatSkinConfig> | null; accessories?: Partial<AccessoryLoadout> | null }>;
      groupAuth?: GroupAuthTicket | null;
    }) => {
      if (patch.friendAccessories) {
        previewGroupFriendAccessories = patch.friendAccessories;
      }
      home = {
        profile: patch.profile,
        contacts: patch.contacts ?? [],
        requests: [],
        blocked: [],
        invites: [],
        groupAuth: patch.groupAuth ?? undefined,
      };
      homeHydrated = true;
      if (patch.profile.breed) {
        settings = { ...settings, catBreed: patch.profile.breed };
      }
      if (patch.groupAuth) {
        groupApi.setAuthTicket(patch.groupAuth);
        void groupChatCtrl.refreshGroups();
        groupChatCtrl.startRealtimeLoop();
      }
      renderView();
    },
    refreshGroups: () => groupChatCtrl.refreshGroups(),
    openGroupRoom: (groupId: string) => groupChatCtrl.openGroupRoom(groupId),
    openCreateGroupSheet: (tab: 'create' | 'join' = 'create') => groupChatCtrl.openCreateJoinSheet(tab),
    openGroupSettingsSheet: (highlightInvite = false) => groupChatCtrl.openSettingsSheet(highlightInvite),
    setTheme: (theme: AppleThemePreference) => {
      switchThemePreference(theme);
    },
    setAutoDayNightMode: (mode: AutoDayNightMode) => {
      autoDayNightCtrl?.setMode(mode);
      if (activeView === 'settings') renderSettingsView();
    },
    setMockDayNightClock: (hhmm: string | null, systemDark?: boolean | null) => {
      if (hhmm && /^\d{1,2}:\d{2}$/.test(hhmm)) {
        const [hh, mm] = hhmm.split(':').map(Number);
        const d = new Date();
        d.setHours(hh, mm, 0, 0);
        qaMockNowDate = d;
      } else {
        qaMockNowDate = null;
      }
      if (typeof systemDark === 'boolean' || systemDark === null) {
        qaMockSystemDark = systemDark;
      }
      autoDayNightCtrl?.syncNow();
      if (activeView === 'settings') renderSettingsView();
    },
    getAutoDayNightState: () => ({
      mode: autoDayNightCtrl?.getMode() ?? 'off',
      status: autoDayNightCtrl?.getStatusText() ?? '',
      themePref: loadAppleThemePreference(),
      resolvedTheme: document.documentElement.dataset.momoyuTheme || 'light',
    }),
    injectDmPendingImage: (peerId: string, img: PendingPastedImage) => {
      pendingDmImages.set(peerId, img);
      renderView();
    },
    injectGroupPendingImage: (groupId: string, img: PendingPastedImage) => {
      groupChatCtrl.setPendingImage(groupId, img);
    },
    seedChatReaction: (scope: 'dm' | 'group', convId: string, msgId: string, key: ChatReactionKey, count = 1, mine = true) => {
      const mKey = makeReactionMessageKey(scope, convId, msgId);
      setMessageReactionSeed(mKey, key, count, mine);
      renderView();
    },
    openReactionPickerForMessage: (scope: 'dm' | 'group', convId: string, msgId: string) => {
      const mKey = makeReactionMessageKey(scope, convId, msgId);
      const container = document.querySelector<HTMLElement>('.cp-chat-box');
      if (!container) return false;
      const shell = Array.from(container.querySelectorAll<HTMLElement>('[data-react-shell]')).find(
        (el) => el.dataset.reactShell === mKey,
      );
      if (!shell) return false;
      openReactionPickerForShell(container, shell, mKey);
      return true;
    },
    setDisplayMode: (mode: DesktopDisplayMode) => switchDesktopDisplayMode(mode),
    setSettingsCategory: (cat: SettingsCategoryId) => {
      activeSettingsCategory = cat;
      if (activeView === 'settings') renderSettingsView();
    },
    setChatAppearance: changeChatAppearance,
    setImMaskNames: (mask: boolean) => changeChatAppearance({ maskNames: mask }),
    openFriendRoom: (peerId: string) => {
      openFriendRoom(peerId);
    },
    getGroupDiagnostics: () => groupChatCtrl.getDiagnostics(),
    openSquare: () => {
      activeView = 'square';
      renderView();
    },
    openCursor: () => {
      pushSubview('cursor');
    },
    getSquareTryOnState: () => loadSquareTryOnState(),
    restoreSquareTryOn: () => handleRestoreSquareTryOn(),
    setPreviewUpdateState: (patch: {
      appVersion?: string;
      hotStatus?: HotUpdateStatus | null;
      pendingUpdate?: RawUpdateInfo | null;
      busy?: 'none' | 'checking' | 'applying' | 'downloading';
      feedback?: UpdateCheckFeedback | null;
      autoUpdateOnQuit?: boolean;
      clearSnooze?: boolean;
    }) => {
      if (isTauriDesktopEnv()) return;
      if (patch.clearSnooze) {
        clearUpdateSnooze();
      }
      if (typeof patch.autoUpdateOnQuit === 'boolean') {
        settings = { ...settings, autoUpdateOnQuit: patch.autoUpdateOnQuit };
      }
      if (typeof patch.appVersion === 'string') {
        appVersion = cleanVersionString(patch.appVersion, appVersion);
      }
      if ('hotStatus' in patch) {
        hotStatus = patch.hotStatus ?? null;
      }
      if ('pendingUpdate' in patch) {
        pendingUpdate = patch.pendingUpdate ? normalizeUpdateInfo(patch.pendingUpdate) : null;
      }
      if (patch.busy) {
        updateBusyMode = patch.busy;
      }
      if ('feedback' in patch) {
        updateFeedback = patch.feedback ?? null;
      }
      refreshUpdateViews();
    },
    snoozeUpdate: (version: string) => {
      if (isTauriDesktopEnv()) return;
      snoozeUpdateVersion(version);
      refreshUpdateViews();
    },
    clearUpdateSnooze: () => {
      if (isTauriDesktopEnv()) return;
      clearUpdateSnooze();
      refreshUpdateViews();
    },
    getUpdateState: () => ({
      appVersion,
      busy: updateBusyMode,
      hotStatus,
      pendingUpdate,
      feedback: updateFeedback,
      autoUpdateOnQuit: settings.autoUpdateOnQuit !== false,
      control: deriveUpdateControlState({
        busy: updateBusyMode,
        hotStatus,
        pendingUpdate,
        contentPack: hotContentPack,
        feedback: updateFeedback,
        enabledPluginCount: getVisibleEnabledPluginIds(pluginSnapshot.enabled).length,
        autoUpdateOnQuit: settings.autoUpdateOnQuit !== false,
      }),
    }),
  };

  void invoke('companion_menu_ready').catch(() => {});
}

void boot();
