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
import { CompanionSquareController } from './social/companionSquareView';
import { CompanionCommunitySheet } from './social/companionCommunitySheet';
import {
  GroupChatApiClient,
  type GroupAuthTicket,
  type GroupMemberProfileSnapshot,
} from './social/groupChatApi';
import { GroupChatController } from './social/groupChatUi';
import {
  buildLoadoutFromSquareCard,
  type SquareCatCard,
  type SquareRecipe,
} from './social/catSquareData';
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
  getEmotionDramasEnabled,
  setEmotionDramasEnabled,
  type EmotionDramaId,
} from './emotion2d';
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
  canAddBlindBoxFriend,
  drawBlindBoxVisitor,
  type BlindBoxCatVisitor,
  type BlindBoxVisitMode,
} from './social/blindBoxVisit';
import {
  getPartnerGiftProgress,
  spendTicketAndRollGift,
} from './social/partnerGiftBox';
import { createEmptyLoadout, type AccessoryLoadout, type WardrobeState } from './wardrobeTypes';
import type { CatSkinConfig } from './catSkins';
import {
  LiveCatAvatarScope,
  normalizeLiveLoadout,
  type HydrateAvatarContext,
  type LiveCatAvatarOptions,
} from './social/liveCatAvatar';
watchErrors('menu');
let scaleReport: number | undefined;
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  applySubwindowAlwaysOnTop,
  scheduleSubwindowAlwaysOnTop,
} from './windowZOrderFallback';
import {
  initAppleTheme,
  loadAppleThemePreference,
  MOMOYU_THEME_OPTIONS,
  saveAndBroadcastAppleTheme,
  type AppleThemePreference,
} from './appleTheme';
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
  cleanVersionString,
  deriveUpdateControlState,
  evaluateManualUpdateCheck,
  FALLBACK_APP_VERSION,
  normalizeUpdateInfo,
  sanitizeDomesticReleaseUrl,
  toRustUpdateInfoPayload,
  type NormalizedUpdateInfo,
  type RawUpdateInfo,
  type UpdateCheckFeedback,
} from './updateStatusModel';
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

interface AppSettings {
  catBreed: string;
  alwaysOnTop: boolean;
  soundMuted?: boolean;
  typingSoundEnabled: boolean;
  autoStart: boolean;
  autoHideOnMeeting?: boolean;
  bossHotkey?: string;
  clipboardCompressHotkey?: string;
  obsEnabled?: boolean;
  obsPort?: number;
  scale: number;
  collarColor?: string;
  whiteKeyboard?: boolean;
  keyboardLayout?: string;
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
  autoStart: false,
  bossHotkey: 'Ctrl+Shift+H',
  clipboardCompressHotkey: '',
  scale: DEFAULT_PET_SCALE,
  collarColor: 'none',
  whiteKeyboard: true,
  keyboardLayout: '65',
};

let prog: ProgressionState = loadProgression();
let summary: SocialSummary | null = null;
let home: HomePayload | null = loadCachedHomeSnapshot();
let homeHydrated = Boolean(home);
let activeView: CompanionViewId = (() => {
  try {
    const qp = new URLSearchParams(window.location.search);
    const v = qp.get('view');
    const hashRaw = window.location.hash ? window.location.hash.replace(/^#/, '') : '';
    const candidate = v || (hashRaw.startsWith('plugin:') ? 'plugin' : hashRaw) || 'friends';
    const hashPluginId = hashRaw.startsWith('plugin:') ? hashRaw.slice('plugin:'.length) : qp.get('plugin');
    return resolveSafeCompanionView(candidate, hashPluginId);
  } catch {}
  return 'friends';
})();
let pendingAddFriendCode = '';
let weeklyFoldExpanded = false;
const squareCtrl = new CompanionSquareController();
const communitySheet = new CompanionCommunitySheet({
  shellEl: document.getElementById('companion-shell') as HTMLElement,
  getAppVersion: () => appVersion,
  onNotify: (msg) => showToast(msg),
});
const SQUARE_TAB_ICON =
  '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="2" y="2" width="5" height="5" rx="1.2"/><rect x="9" y="2" width="5" height="5" rx="1.2"/>' +
  '<rect x="2" y="9" width="5" height="5" rx="1.2"/><rect x="9" y="9" width="5" height="5" rx="1.2"/></svg>';
const WEEKLY_ENV_ICON =
  '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="2"/><path d="M2.2 4.4L8 8.8l5.8-4.4"/></svg>';
let lastShellBatchResults: OpenShellBoxResult[] = [];
let lastSmeltBanner: { item: ShellLootItem; isDuplicate: boolean } | null = null;
let cachedFactionBoard: FactionWeeklyBoard | null = null;
let lastBattlePosterUrl: string | null = null;
let activePluginId: string | null = null;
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
let stampTrack: UnlockTrack = 'invite';
let selectedPeerId: string | null = null;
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
        if (activeView === 'room' || activeView === 'group-room') {
          syncChatStickerCollectButtons();
        }
      },
    });
  }
  return stickerController;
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
  const dndOn = Boolean(home?.profile.dnd ?? summary?.dnd ?? localDndFallback);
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
const bodyEl = document.getElementById('cp-body') as HTMLElement;
const tabsNav = document.getElementById('cp-tabs') as HTMLElement;
const tabFriendsBtn = document.getElementById('tab-btn-friends') as HTMLButtonElement;
const tabSquareBtn = document.getElementById('tab-btn-square') as HTMLButtonElement;
const tabCatsBtn = document.getElementById('tab-btn-cats') as HTMLButtonElement;
const tabToolboxBtn = document.getElementById('tab-btn-toolbox') as HTMLButtonElement;
const toastEl = document.getElementById('cp-toast') as HTMLElement;
const headerSwatch = document.getElementById('header-cat-swatch') as HTMLElement;
const headerTitle = document.getElementById('header-cat-title') as HTMLElement;
const headerStatus = document.getElementById('header-status-line') as HTMLElement;
const btnPin = document.getElementById('btn-header-pin') as HTMLButtonElement | null;
const btnDnd = document.getElementById('btn-header-dnd') as HTMLButtonElement;
const btnSettings = document.getElementById('btn-header-settings') as HTMLButtonElement;
const btnClose = document.getElementById('btn-header-close') as HTMLButtonElement;
let companionPinned = false;
function resolveEffectiveCompanionPinned(requested: boolean): boolean {
  return FEATURE_FLAGS.headerPinButton ? Boolean(requested) : false;
}
const HEADER_PIN_ICON = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
const btnUpdate = document.getElementById('btn-check-update') as HTMLButtonElement;
const btnQuit = document.getElementById('btn-quit-app') as HTMLButtonElement;
const versionLabel = document.getElementById('cp-version-label') as HTMLElement;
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
    activeView === 'friends' || activeView === 'square' || activeView === 'toolbox' || activeView === 'cats';
  const visible = isMainTabView && shouldShowAutostartNudge(Boolean(settings.autoStart));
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
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 3v3M5.6 6.6l2.1 2.1M18.4 6.6l-2.1 2.1M4 15h16" />
          <path d="M7 15a5 5 0 0 1 10 0" />
          <path d="M8.5 19.5h7" />
        </svg>
      </span>
      <span>下次开机自动叫醒小猫？</span>
    </span>
    <span class="cp-as-right">
      <button type="button" class="cp-as-btn" id="btn-nudge-enable-autostart">开启</button>
      <button type="button" class="cp-as-close" id="btn-nudge-dismiss-autostart" title="不再提醒" aria-label="不再提醒">×</button>
    </span>
  `;
  document.getElementById('btn-nudge-enable-autostart')?.addEventListener('click', () => {
    void applySettingsPatch({ autoStart: true });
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
    activeView === 'friends' || activeView === 'square' || activeView === 'toolbox' || activeView === 'cats';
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
          <button type="button" class="cp-wf-close-btn" id="btn-wf-dismiss" title="本周不再显示" aria-label="关闭本周周报">×</button>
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
        <button type="button" class="cp-wf-close-btn" id="btn-wf-dismiss" title="本周不再显示" aria-label="关闭本周周报">×</button>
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

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  settings = { ...settings, ...patch };
  try {
    await invoke('update_settings', { patch: settings });
  } catch {
    // ignore in preview
  }
  renderChrome();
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
    return groupOverride;
  }
  const customSkins = getEffectiveCustomSkins();
  if (ctx.syncMine) {
    return {
      customSkins,
      loadout: getEffectiveMyLoadout(),
      framing: ctx.framing,
    };
  }
  return {
    customSkins: isCustomCatId(ctx.breedId) ? customSkins : undefined,
    loadout: createEmptyLoadout(),
    framing: ctx.framing,
  };
}

function renderChrome(): void {
  const b = getBreedMeta(settings.catBreed);
  const myDisplayName = (home?.profile.name || summary?.petName || '').trim();
  const officialNameMap: Record<string, string> = {
    ragdoll: '奶盖',
    calico: '花卷',
    black: '黑米',
  };
  const safeBreedLabel =
    officialNameMap[settings.catBreed] || (b.name && b.name !== '摸摸鱼' ? b.name : '奶盖');
  headerAvatarScope.disposeAll();
  headerSwatch.innerHTML = renderCatPortraitSvg(settings.catBreed, 30, settings.collarColor || 'none', {
    syncMine: true,
  });
  headerAvatarScope.hydrate(headerSwatch, resolveCompanionAvatarOptions);
  headerTitle.textContent =
    myDisplayName && myDisplayName !== '摸摸鱼' ? `摸摸鱼 · ${myDisplayName}` : `摸摸鱼 · ${safeBreedLabel}`;

  const dndOn = Boolean(home?.profile.dnd ?? summary?.dnd ?? localDndFallback);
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
  tabFriendsBtn.innerHTML = `${ATELIER_ICONS.paw}<span>搭子</span>${unreadBadgeCount > 0 ? `<span class="cp-tab-dot">${unreadBadgeText}</span>` : ''}`;
  // Q2 hard lock: Square tab permanently has 0 red dots, 0 badges, 0 NEW tags
  tabSquareBtn.innerHTML = `${SQUARE_TAB_ICON}<span>广场</span>`;
  tabToolboxBtn.innerHTML = `${ATELIER_ICONS.toolbox}<span>百宝箱</span>`;
  tabCatsBtn.innerHTML = `${ATELIER_ICONS.cat}<span>我的猫</span>`;
  tabFriendsBtn.classList.toggle('active', activeView === 'friends');
  tabSquareBtn.classList.toggle('active', activeView === 'square');
  tabCatsBtn.classList.toggle('active', activeView === 'cats');
  tabToolboxBtn.classList.toggle('active', activeView === 'toolbox');
  tabFriendsBtn.setAttribute('aria-selected', String(activeView === 'friends'));
  tabSquareBtn.setAttribute('aria-selected', String(activeView === 'square'));
  tabCatsBtn.setAttribute('aria-selected', String(activeView === 'cats'));
  tabToolboxBtn.setAttribute('aria-selected', String(activeView === 'toolbox'));

  tabToolboxBtn.classList.toggle('hidden', !FEATURE_FLAGS.toolboxTab);
  tabsNav.classList.toggle('cp-tabs-4', FEATURE_FLAGS.toolboxTab);
  tabsNav.classList.toggle('cp-tabs-3', !FEATURE_FLAGS.toolboxTab);
  const isTopTab =
    activeView === 'friends' ||
    activeView === 'square' ||
    activeView === 'cats' ||
    (FEATURE_FLAGS.toolboxTab && activeView === 'toolbox');
  tabsNav.classList.toggle('hidden', !isTopTab);
  bodyEl.classList.toggle('room-mode', activeView === 'room' || activeView === 'group-room');
  bodyEl.classList.toggle('square-mode', activeView === 'square');
  bodyEl.classList.toggle('toolbox-mode', activeView === 'toolbox');
  bodyEl.classList.toggle('cats-mode', activeView === 'cats');

  const overview = buildVersionOverview(appVersion, hotStatus, hotContentPack, pendingUpdate);
  const ctrl = deriveUpdateControlState({
    busy: updateBusyMode,
    hotStatus,
    pendingUpdate,
    contentPack: hotContentPack,
    feedback: updateFeedback,
    enabledPluginCount: getVisibleEnabledPluginIds(pluginSnapshot.enabled).length,
  });
  versionLabel.textContent = overview.brandVersionLabel;
  btnUpdate.textContent = ctrl.footerButtonLabel;
  btnUpdate.disabled = ctrl.disabled;
  btnUpdate.classList.toggle('has-update', ctrl.highlight);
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

function getToolIconSvg(iconKey: string): string {
  if (iconKey === 'music-stage') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="7" y="9" width="34" height="30" rx="7" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.3"/><circle cx="20.5" cy="24" r="9.5" fill="var(--cp-soft-hover)" stroke="var(--cp-ink)" stroke-width="2.1"/><circle cx="20.5" cy="24" r="3.4" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.6"/><path d="M31.5 16v13.2a3 3 0 1 1-2-2.8V19l6.5-1.8v9.5a3 3 0 1 1-2-2.8V15l-2.5 1Z" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
  }
  if (iconKey === 'money-drawer') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="8" y="10" width="32" height="28" rx="6" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.3"/><path d="M8 21h32" stroke="var(--cp-ink-2)" stroke-width="2"/><path d="M19 15.5h10" stroke="var(--cp-accent)" stroke-width="2.5" stroke-linecap="round"/><circle cx="24" cy="29.5" r="6" fill="var(--cp-accent-soft)" stroke="var(--cp-accent)" stroke-width="2"/><path d="M21.5 27.5L24 30l2.5-2.5M24 30v3.2M21.5 31h5" stroke="var(--cp-accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  if (iconKey === 'room-plan') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="9" y="9" width="30" height="30" rx="4" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.3"/><rect x="23" y="13" width="12" height="16" rx="2" fill="var(--cp-soft-hover)" stroke="var(--cp-ink-2)" stroke-width="1.8"/><path d="M9 39V28M9 28a11 11 0 0 1 11 11" stroke="var(--cp-accent)" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 2.5"/></svg>`;
  }
  if (iconKey === 'habit-rpg') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="10" y="7" width="28" height="34" rx="6" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.3"/><path d="M16 7v4M24 7v4M32 7v4" stroke="var(--cp-ink-2)" stroke-width="2.2" stroke-linecap="round"/><path d="M16 18.5h16" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="29.5" r="7.5" fill="var(--cp-accent-soft)" stroke="var(--cp-accent)" stroke-width="2" stroke-dasharray="3 2.2"/><ellipse cx="24" cy="31.2" rx="3.2" ry="2.4" fill="var(--cp-accent)"/><circle cx="21" cy="27.5" r="1.2" fill="var(--cp-accent)"/><circle cx="24" cy="26.3" r="1.2" fill="var(--cp-accent)"/><circle cx="27" cy="27.5" r="1.2" fill="var(--cp-accent)"/></svg>`;
  }
  if (iconKey === 'receipt-paper') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M12 9l3-2.5L18 9l3-2.5L24 9l3-2.5L30 9l3-2.5L36 9v30l-3 2.5-3-2.5-3 2.5-3-2.5-3 2.5-3-2.5-3 2.5-3-2.5V9Z" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.3" stroke-linejoin="round"/><path d="M17 16.5h14M17 22h10M17 27.5h14" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round"/><rect x="23" y="31.5" width="9" height="4.5" rx="1.5" fill="var(--cp-accent)"/></svg>`;
  }
  if (iconKey === 'card-layout') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="13" y="8" width="24" height="32" rx="5" fill="var(--cp-soft-hover)" stroke="var(--cp-ink-2)" stroke-width="2"/><rect x="9" y="11" width="24" height="31" rx="5" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.3"/><path d="M14.5 19h13" stroke="var(--cp-accent)" stroke-width="2.8" stroke-linecap="round"/><path d="M14.5 25.5h12M14.5 31h9" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round"/><rect x="14.5" y="34.5" width="10" height="3.5" rx="1.5" fill="var(--cp-accent-soft)"/></svg>`;
  }
  if (iconKey === 'paw-image') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="7" y="10" width="28" height="24" rx="5.5" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.4"/><path d="M11 28.5l6.5-6.8 5.2 5.2 4-3.8 5.3 5.4" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15.5" cy="17.5" r="2.2" fill="var(--cp-gold)"/><ellipse cx="33" cy="33" rx="6.2" ry="5" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="2"/><circle cx="27.2" cy="25.8" r="2.2" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.8"/><circle cx="32.8" cy="23.8" r="2.3" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.8"/><circle cx="38.2" cy="26.2" r="2.1" fill="var(--cp-accent)" stroke="var(--cp-ink)" stroke-width="1.8"/></svg>`;
  }
  if (iconKey === 'paper-pdf') {
    return `<svg width="30" height="30" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="13" y="8" width="24" height="31" rx="4.5" fill="var(--cp-soft-hover)" stroke="var(--cp-ink-2)" stroke-width="2.2"/><rect x="9" y="12" width="24" height="30" rx="4.5" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.4"/><path d="M14.5 21h13M14.5 26.5h10M14.5 32h7" stroke="var(--cp-ink-2)" stroke-width="2" stroke-linecap="round"/><path d="M27 7.5c0-1.8 1.5-3 3.2-3s3.2 1.2 3.2 3v7.5c0 1.4-1.1 2.4-2.4 2.4s-2.4-1-2.4-2.4V9.5" stroke="var(--cp-accent)" stroke-width="2.4" stroke-linecap="round"/><rect x="14" y="34" width="14" height="5.5" rx="2" fill="var(--cp-accent-soft)"/></svg>`;
  }
  if (iconKey === 'backpack') {
    return `<img src="${ATELIER_TOOL_ART.backpack}" alt="" draggable="false" />`;
  }
  if (iconKey === 'timer') {
    return `<img src="${ATELIER_TOOL_ART.timer}" alt="" draggable="false" />`;
  }
  if (iconKey === 'lamp') {
    return `<img src="${ATELIER_TOOL_ART.lamp}" alt="" draggable="false" />`;
  }
  if (iconKey === 'calendar') {
    return `<img src="${ATELIER_TOOL_ART.calendar}" alt="" draggable="false" />`;
  }
  if (iconKey === 'weather') {
    return `<img src="${ATELIER_TOOL_ART.weather}" alt="" draggable="false" />`;
  }
  if (iconKey === 'lunch') {
    return `<img src="${ATELIER_TOOL_ART.lunch}" alt="" draggable="false" />`;
  }
  return `<img src="${ATELIER_TOOL_ART.stampBox}" alt="" draggable="false" />`;
}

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
let activeBlindBoxVisitor: BlindBoxCatVisitor | null = null;
let blindBoxDrawing = false;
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

function sendBlindBoxToDesktop(visitor: BlindBoxCatVisitor, mode: BlindBoxVisitMode): void {
  dispatchHostBridgeEvent('momoyu-blindbox-visit', { visitor, mode });
  playWarmAtelierSound('bell', Boolean(settings.soundMuted));
  showToast(
    mode === 'cat_stack'
      ? `已请「${visitor.displayName}」跳上小猫头顶叠叠乐！`
      : `已请「${visitor.displayName}」来桌面陪你敲 60 秒键盘！`,
  );
}

async function sendAction(peer: ContactCard, kind: string, body = ''): Promise<void> {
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
        if (activeView === 'room' && selectedPeerId === COACH_PEER_ID) {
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
      return;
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
    return;
  }

  if (peer.id === MOCK_PREVIEW_PEER_ID) {
    roomMessages.push({
      id: `mock_${Date.now()}`,
      mine: true,
      kind,
      body: body || kind,
      createdAt: '',
    });
    renderView();
    showToast('预览模式已发出互动 ✓');
    return;
  }

  try {
    await invoke('social_rpc', {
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
    if (activeView === 'room' && selectedPeerId === peer.id) {
      await loadRoomMessages(peer.id);
    }
  } catch (err) {
    showToast(`发送失败：${String(err)}`, true);
  }
}

async function loadRoomMessages(peerId: string): Promise<void> {
  if (peerId === COACH_PEER_ID) {
    renderView();
    return;
  }
  try {
    const res = await invoke<{ messages?: ChatMessage[] }>('social_rpc', {
      operation: 'history',
      payload: { petId: peerId },
    });
    roomMessages = Array.isArray(res?.messages) ? res.messages : [];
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

  bodyEl.innerHTML = `
    ${
      pendingTok
        ? `<div class="cp-card cp-invite-highlight-card">
             <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
               <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                 ${renderCatPortraitSvg(pendingInvitePreview?.inviterBreed || 'calico', 34, 'red')}
                 <div style="min-width:0;">
                   <strong style="display:block;font-size:12.5px;color:var(--cp-accent);">收到工位搭子邀请明信片！</strong>
                   <small style="display:block;font-size:11px;color:var(--cp-ink-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">「${esc(pendingInvitePreview?.inviterName || '工位搭子')}」喊你串门 · 牵手立解降噪耳机</small>
                 </div>
               </div>
             </div>
             <div style="display:flex;gap:6px;">
               <button type="button" class="cp-btn primary" id="btn-accept-pending-invite" style="flex:1;padding:6px 10px;font-size:11.5px;">一键牵手领耳机</button>
               <button type="button" class="cp-btn" id="btn-dismiss-pending-invite" style="padding:6px 10px;font-size:11.5px;">忽略</button>
             </div>
           </div>`
        : ''
    }

    ${
      hotBanner
        ? `<div class="cp-card" style="gap:5px;padding:10px 12px;border-style:dashed;border-color:var(--cp-accent);">
             <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
               <span style="font-size:10.5px;font-weight:750;color:var(--cp-accent);">${esc(hotBanner.badge || '小猫快讯')}</span>
               <button type="button" class="cp-link-btn" id="btn-dismiss-hot-banner" style="font-size:10.5px;">知道了</button>
             </div>
             <strong style="font-size:12px;">${esc(hotBanner.title)}</strong>
             <small style="font-size:11px;color:var(--cp-ink-2);line-height:1.45;">${esc(hotBanner.body)}</small>
           </div>`
        : ''
    }

    ${
      incomingRequests.length > 0
        ? `<div class="cp-card" style="border-color:var(--cp-accent);gap:7px;">
             <div class="cp-sec-head" style="color:var(--cp-accent);">
               <span>收到 ${incomingRequests.length} 条新搭子申请</span>
             </div>
             ${incomingRequests
               .map(
                 (r) => `
               <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                 <div style="display:flex;align-items:center;gap:7px;min-width:0;">
                   ${renderCatPortraitSvg(r.breed, 30, 'none')}
                   <strong style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.name)}</strong>
                 </div>
                 <div style="display:flex;gap:5px;">
                   <button type="button" class="cp-btn primary" style="padding:4px 9px;font-size:11px;" data-accept="${esc(r.id)}">同意</button>
                   <button type="button" class="cp-btn" style="padding:4px 8px;font-size:11px;" data-decline="${esc(r.id)}">忽略</button>
                 </div>
               </div>`,
               )
               .join('')}
           </div>`
        : ''
    }

    ${
      outgoingRequests.length > 0
        ? `<div class="cp-card" style="gap:7px;">
             <div class="cp-sec-head" style="color:var(--cp-ink-2);">
               <span>已发出 ${outgoingRequests.length} 条申请 · 等待对方确认</span>
             </div>
             ${outgoingRequests
               .map(
                 (r) => `
               <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                 <div style="display:flex;align-items:center;gap:7px;min-width:0;">
                   ${renderCatPortraitSvg(r.breed, 28, 'none')}
                   <strong style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(r.name)}</strong>
                 </div>
                 <button type="button" class="cp-btn" style="padding:4px 8px;font-size:11px;" data-cancel-req="${esc(r.id)}">撤回</button>
               </div>`,
               )
               .join('')}
           </div>`
        : ''
    }

    ${groupChatCtrl.renderFriendsGroupsSectionHtml()}

    ${
      isFeatureRolledOut('social_coop_v1')
        ? `<div class="cp-blindbox-card" id="cp-blindbox-card">
      <div class="cp-blindbox-head">
        <div class="cp-blindbox-copy">
          <strong>🎲 盲盒请一只加班猫来串门</strong>
          <small>不用先加好友，随时摇一只工位猫来桌面同频或叠叠乐</small>
        </div>
        <button type="button" class="cp-btn primary" id="btn-draw-blindbox" style="padding:5px 10px;font-size:11px;flex-shrink:0;" ${blindBoxDrawing ? 'disabled' : ''}>${blindBoxDrawing ? '抽取中…' : activeBlindBoxVisitor ? '换一只' : '摇一只'}</button>
      </div>
      ${
        activeBlindBoxVisitor
          ? `<div class="cp-blindbox-result" id="cp-blindbox-result">
               <div class="cp-blindbox-visitor">
                 ${renderCatPortraitSvg(activeBlindBoxVisitor.breed, 36, 'none')}
                 <div class="cp-blindbox-meta">
                   <div class="cp-blindbox-title-row">
                     <strong>${esc(activeBlindBoxVisitor.displayName)}</strong>
                     <span class="cp-blindbox-tag">${esc(activeBlindBoxVisitor.breedLabel)}</span>
                   </div>
                   <div class="cp-blindbox-mood">${esc(activeBlindBoxVisitor.moodLabel)}${activeBlindBoxVisitor.accessorySummary ? ` · ${esc(activeBlindBoxVisitor.accessorySummary)}` : ''}</div>
                 </div>
               </div>
               <div class="cp-blindbox-acts">
                 <button type="button" class="cp-coop-pill" id="btn-blindbox-visit">请上桌面</button>
                 <button type="button" class="cp-coop-pill" id="btn-blindbox-stack">叠叠乐</button>
                 <button type="button" class="cp-coop-pill" id="btn-blindbox-polaroid">📷 合影</button>
                 ${canAddBlindBoxFriend(activeBlindBoxVisitor) ? `<button type="button" class="cp-coop-pill is-ready" id="btn-blindbox-add-friend">递名片加搭子</button>` : ''}
               </div>
             </div>`
          : ''
      }
    </div>`
        : ''
    }

    <div class="cp-sec-head">
      <span>工位搭子 · ${
        isInitialLoading
          ? '同步中…'
          : realFriends.length > 0
            ? `${realFriends.length} 位`
            : showCoach
              ? '新手陪练中'
              : '0 位'
      }</span>
      <span class="cp-sec-actions">
        ${groupChatCtrl.renderInlineCreateGroupButtonHtml()}
        <button type="button" class="cp-link-btn" id="btn-open-add">${ATELIER_ICONS.postcard}<span>+ 邀搭子</span></button>
      </span>
    </div>

    <div class="cp-friend-list">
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
            ? `<div class="cp-card" style="align-items:center;text-align:center;padding:18px 12px;">
                 ${renderCatPortraitSvg('calico', 46, 'red')}
                 <strong style="font-size:12.5px;">还没有工位搭子</strong>
                 <small style="font-size:11px;color:var(--cp-ink-2);">发一张暖纸邀请明信片给同事，互加双方立解「工位降噪耳机」！</small>
                 <button type="button" class="cp-btn primary" id="btn-empty-invite" style="width:100%;">生成邀请明信片 / 加好友</button>
                 ${groupChatCtrl.renderEmptyJoinByCodeButtonHtml()}
               </div>`
            : displayList
                .map((c) => {
                  const isCoach = c.id === COACH_PEER_ID;
                  const displayName = resolveFriendDisplayName(prog, c.id, c.name);
                  const breedMeta = getBreedMeta(c.breed);
                  const isEditing = editingAliasPeerId === c.id;
                  const hasAlias = !isCoach && Boolean(prog.aliases[c.id]);
                  const missedCnt = getMissedVisitsForPeer(c.id).length;
                  const unreadTotal = (c.unread || 0) + missedCnt;
                  const subText = isCoach
                    ? c.mood || '新手陪练 · 随时接招'
                    : missedCnt > 0
                      ? `刚刚来串过门（点进聊天框重演）`
                      : `${hasAlias ? `原昵称「${c.name}」· ` : ''}${(c.mood || '在线摸鱼中').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '')}`;
                  return `
                    <div class="cp-card cp-friend-card" data-friend-card="${esc(c.id)}" data-enter-room="${esc(c.id)}">
                      <div class="cp-friend-top">
                        <div class="cp-friend-left">
                          <div class="cp-avatar-wrap">
                            ${renderCatPortraitSvg(c.breed, 38, 'red')}
                            <span class="cp-online-dot ${c.dnd ? 'dnd' : ''}"></span>
                          </div>
                          <div style="min-width:0;flex:1;">
                            ${
                              isEditing
                                ? `<div class="cp-remark-inline" data-stop-click="1">
                                     <input class="cp-remark-input" id="alias-input-${esc(c.id)}" value="${esc(displayName)}" maxlength="14" />
                                     <button type="button" class="cp-remark-save" data-save-alias="${esc(c.id)}">保存</button>
                                   </div>`
                                : `<div class="cp-friend-name-row">
                                     <span class="cp-friend-name">${esc(displayName)}</span>
                                     ${!isCoach ? `<button type="button" class="cp-remark-btn" data-edit-alias="${esc(c.id)}" title="修改备注（仅自己可见）">${ATELIER_ICONS.pencil}</button>` : ''}
                                     <span class="cp-breed-pill">${esc(breedMeta.name)}</span>
                                     ${unreadTotal > 0 ? `<span class="cp-tab-dot">${unreadTotal}</span>` : ''}
                                   </div>`
                            }
                            <div class="cp-friend-sub" ${missedCnt > 0 ? 'style="color:var(--cp-accent);font-weight:600;"' : ''}>${esc(subText)}</div>
                          </div>
                        </div>
                        <span class="cp-enter-pill">${isCoach ? '试玩 ›' : '串门 ›'}</span>
                      </div>
                    </div>`;
                })
                .join('')
      }
    </div>

    ${
      FEATURE_FLAGS.friendsCommunityEntry
        ? `<button type="button" class="cp-community-nudge" id="btn-friends-community-entry">
             <img src="${ATELIER_PROP_ART.envelope}" alt="" aria-hidden="true" />
             <span class="cp-community-nudge-copy">
               <strong>身边没人养猫？来猫友群领一个搭子</strong>
               <small>发领养口令互牵，双猫串门还能解锁降噪耳机</small>
             </span>
             <span class="cp-enter-pill">进群 ›</span>
           </button>`
        : ''
    }
  `;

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
  document.getElementById('btn-empty-invite')?.addEventListener('click', () => {
    activeView = 'add';
    renderView();
  });
  document.getElementById('btn-friends-community-entry')?.addEventListener('click', () => {
    communitySheet.open('join');
  });

  bodyEl.querySelectorAll<HTMLElement>('[data-stop-click]').forEach((el) => {
    el.addEventListener('click', (e) => e.stopPropagation());
  });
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
      showToast('已保存搭子备注（悬停胶囊与桌面名牌已同步）');
      renderView();
    });
  });
  bodyEl.querySelectorAll<HTMLInputElement>('.cp-remark-input').forEach((inp) => {
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const pid = inp.id.replace('alias-input-', '');
        setFriendAlias(prog, pid, inp.value);
        editingAliasPeerId = null;
        broadcastProgression();
        showToast('已保存搭子备注');
        renderView();
      } else if (e.key === 'Escape') {
        editingAliasPeerId = null;
        renderView();
      }
    });
  });

  bodyEl.querySelectorAll<HTMLElement>('[data-enter-room]').forEach((el) => {
    el.addEventListener('click', () => {
      if (editingAliasPeerId) return;
      selectedPeerId = el.dataset.enterRoom || null;
      activeView = 'room';
      void loadRoomMessages(selectedPeerId || '');
      renderView();
    });
  });
  groupChatCtrl.wireFriendsHubGroups(bodyEl);

  document.getElementById('btn-draw-blindbox')?.addEventListener('click', async () => {
    if (blindBoxDrawing) return;
    blindBoxDrawing = true;
    renderView();
    try {
      const drawn = await drawBlindBoxVisitor({
        myCatId: home?.profile?.id || null,
      });
      activeBlindBoxVisitor = drawn.visitor;
      playWarmAtelierSound('bell', Boolean(settings.soundMuted));
      showToast(`盲盒抽中「${drawn.visitor.displayName}」（${drawn.visitor.breedLabel}）！`);
    } catch {
      showToast('盲盒开小差了，请再摇一次', true);
    } finally {
      blindBoxDrawing = false;
      renderView();
    }
  });
  document.getElementById('btn-blindbox-visit')?.addEventListener('click', () => {
    if (!activeBlindBoxVisitor) return;
    sendBlindBoxToDesktop(activeBlindBoxVisitor, 'sync_typing');
  });
  document.getElementById('btn-blindbox-stack')?.addEventListener('click', () => {
    if (!activeBlindBoxVisitor) return;
    sendBlindBoxToDesktop(activeBlindBoxVisitor, 'cat_stack');
  });
  document.getElementById('btn-blindbox-polaroid')?.addEventListener('click', () => {
    if (!activeBlindBoxVisitor) return;
    void captureCompanionDualPolaroid({
      guestName: activeBlindBoxVisitor.displayName,
      guestBreed: activeBlindBoxVisitor.breed,
      pose: 'cat_stack',
      moodLabel: activeBlindBoxVisitor.moodLabel,
    });
  });
  document.getElementById('btn-blindbox-add-friend')?.addEventListener('click', async () => {
    const code = activeBlindBoxVisitor?.friendCode;
    if (!code) return;
    try {
      await invoke('social_rpc', { operation: 'request', payload: { code } });
      showToast(`已向「${activeBlindBoxVisitor?.displayName || '新搭子'}」递出工位名片！`);
      await refreshHome(true);
    } catch (err) {
      showToast(String(err || '递名片失败，请稍后重试'), true);
    }
  });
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

function renderFriendRoom(): void {
  const peer = getSelectedContact();
  if (!peer) {
    activeView = 'friends';
    renderView();
    return;
  }
  const isCoach = peer.id === COACH_PEER_ID;
  const displayName = resolveFriendDisplayName(prog, peer.id, peer.name);
  const bond = getBondLevel(prog.peerScores[peer.id] || 0);
  const hasGoldStamp = isRewardUnlocked(prog, 'gold_stamp');
  const hasCoffee = isRewardUnlocked(prog, 'move_coffee');
  const hasFireworks = isRewardUnlocked(prog, 'move_fireworks');
  const msgs = isCoach ? coachMessages : roomMessages;
  const isEditing = editingAliasPeerId === peer.id;
  const missedForPeer = dismissedMissedPeerIds.has(peer.id)
    ? []
    : getMissedVisitsForPeer(peer.id);
  const latestMissed = missedForPeer.length > 0 ? missedForPeer[missedForPeer.length - 1] : null;

  bodyEl.innerHTML = `
    <div class="cp-room-bar">
      <div style="display:flex;align-items:center;gap:5px;min-width:0;">
        <button type="button" class="cp-back-btn" id="btn-room-back">‹ 返回</button>
        ${
          isEditing
            ? `<span class="cp-remark-inline">
                 <input class="cp-remark-input" id="room-alias-input" value="${esc(displayName)}" maxlength="14" />
                 <button type="button" class="cp-remark-save" id="btn-room-alias-save">存</button>
               </span>`
            : `<strong style="font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(displayName)}</strong>
               ${!isCoach ? `<button type="button" class="cp-remark-btn" id="btn-room-alias-edit" title="改备注">${ATELIER_ICONS.pencil}</button>` : ''}`
        }
      </div>
      <span class="cp-stamp ${hasGoldStamp ? 'gold' : ''}">${ATELIER_ICONS.spark} ${esc(bond.label)}</span>
    </div>

    ${
      latestMissed
        ? `<div class="cp-missed-banner" id="cp-missed-banner">
             <span>TA 刚刚来串过门${missedForPeer.length > 1 ? `（${missedForPeer.length} 次）` : ''}</span>
             <div class="cp-missed-acts">
               <button type="button" class="cp-missed-replay-btn" id="btn-missed-replay">在桌面演一遍</button>
               <button type="button" class="cp-missed-dismiss" id="btn-missed-dismiss" title="收起提示">×</button>
             </div>
           </div>`
        : ''
    }

    <div class="cp-room-extra-moves">
      <button type="button" class="cp-chip" data-room-act="mischief" title="钻去乱踩键盘 · 对方直点可反拍"><img src="${ATELIER_PROP_ART.paw}" alt="" width="14" height="14" style="width:14px;height:14px;object-fit:contain;" /><span>抢键捣蛋</span></button>
      <button type="button" class="cp-chip" data-room-act="offer" title="叼小鱼干蹭脸留爪印"><img src="${ATELIER_PROP_ART.fish}" alt="" width="15" height="15" style="width:15px;height:15px;object-fit:contain;" /><span>投喂贴贴</span></button>
      <button type="button" class="cp-chip" data-room-act="peek" title="屏边偷瞄 · 被点炸毛">${ATELIER_ICONS.eye}<span>探头</span></button>
      <button type="button" class="cp-chip" data-room-act="sync_typing" title="真双猫 60s 同步敲键">${ATELIER_ICONS.bolt}<span>同频</span></button>
      ${hasCoffee ? `<button type="button" class="cp-chip" data-room-act="coffee"><img src="${ATELIER_PROP_ART.coffee}" alt="" width="14" height="14" style="width:14px;height:14px;object-fit:contain;" /><span>冰美式</span></button>` : ''}
      ${hasFireworks ? `<button type="button" class="cp-chip" data-room-act="fireworks"><img src="${ATELIER_STAMP_ART.move_fireworks}" alt="" width="14" height="14" style="width:14px;height:14px;object-fit:contain;" /><span>烟花</span></button>` : ''}
      ${isToolboxPluginVisible('focus-timer') && pluginSnapshot.enabled.includes('focus-timer') ? `<button type="button" class="cp-chip" data-room-act="pomodoro"><img src="${ATELIER_TOOL_ART.timer}" alt="" width="14" height="14" style="width:14px;height:14px;object-fit:contain;" /><span>番茄</span></button>` : ''}
    </div>

    ${(() => {
      if (!isFeatureRolledOut('social_coop_v1')) return '';
      const soloNow = loadSoloRewards();
      const giftProg = getPartnerGiftProgress(soloNow.totalKeys);
      const giftLabel =
        giftProg.availableTickets > 0
          ? `🎁 拆礼盒 ×${giftProg.availableTickets}`
          : `🎁 拆礼盒 ${giftProg.inCycleKeys}/1000`;
      return `<div class="cp-room-coop-bar" id="cp-room-coop-bar">
        <button type="button" class="cp-coop-pill" id="btn-room-coop-stack" title="派小猫跳到搭子头顶一起敲键盘">叠叠乐</button>
        <button type="button" class="cp-coop-pill" id="btn-room-coop-polaroid" title="拍一张 3:4 双猫拍立得合影">📷 合影</button>
        <button type="button" class="cp-coop-pill ${giftProg.availableTickets > 0 ? 'is-ready' : ''}" id="btn-room-coop-gift" title="每敲满 1000 键可帮搭子拆 1 份装扮礼盒">${esc(giftLabel)}</button>
      </div>`;
    })()}

    ${
      syncActive
        ? `<div class="cp-sync-strip">
             <span>双猫同频狂打 · <strong id="cp-sync-left">${syncLeft}s</strong> · 合击 <strong id="cp-sync-combo">${syncCombo}</strong> 键</span>
             <button type="button" class="cp-link-btn" id="btn-stop-sync">结算</button>
           </div>`
        : ''
    }

    <div class="cp-chat-box" id="cp-chat-box">
      ${
        msgs.length === 0
          ? `<div class="cp-msg event">点上方招式派猫去串门，或发一句悄悄话吧</div>`
          : msgs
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
                return `<div class="cp-msg ${cls}">${esc(displayText)}</div>`;
              })
              .join('')
      }
    </div>

    <div class="cp-room-action-dock">
      <div id="cp-sticker-popover-host" class="cp-sticker-popover-host hidden"></div>
      <div class="cp-chips cp-chips-scroll" style="flex-shrink:0;">
        <button type="button" class="cp-chip" data-quick-msg="喝杯冰拿铁歇五分钟？">喝咖啡?</button>
        <button type="button" class="cp-chip" data-quick-msg="干饭时间到，楼下集合！">干饭了</button>
        <button type="button" class="cp-chip" data-quick-msg="摸会儿鱼，保护发际线">摸会儿鱼</button>
        ${(hotContentPack?.extraQuickReplies || [])
          .slice(0, 2)
          .map((q) => `<button type="button" class="cp-chip" data-quick-msg="${esc(q)}">${esc(q)}</button>`)
          .join('')}
      </div>
      <form class="cp-composer" id="cp-whisper-form">
        <button type="button" class="cp-sticker-trigger-btn" id="btn-sticker-picker" title="发送猫咪表情包（触发桌面变身）" aria-label="表情包" aria-expanded="false">${STICKER_ICONS.catFace}</button>
        <input class="cp-input" id="cp-whisper-input" placeholder="发一句悄悄话（打字同步拍键）" maxlength="160" />
        <button type="submit" class="cp-send-btn">发送</button>
      </form>
    </div>
  `;

  document.getElementById('btn-room-back')?.addEventListener('click', () => {
    getStickerController().close();
    editingAliasPeerId = null;
    activeView = 'friends';
    renderView();
  });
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
    showToast('已保存搭子备注');
    renderView();
  };
  document.getElementById('btn-room-alias-save')?.addEventListener('click', commitRoomAlias);
  document.getElementById('room-alias-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commitRoomAlias();
    if (e.key === 'Escape') {
      editingAliasPeerId = null;
      renderView();
    }
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-room-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void sendAction(peer, btn.dataset.roomAct || 'mischief');
    });
  });
  document.getElementById('btn-room-coop-stack')?.addEventListener('click', () => {
    const wire = encodeCoopMessage({ v: 1, t: 'cat_stack' });
    void sendAction(peer, wire.kind, wire.body);
    if (isCoach || peer.id === MOCK_PREVIEW_PEER_ID) {
      dispatchHostBridgeEvent('momoyu-preview-friend-visit', {
        kind: wire.kind,
        sender: displayName,
        senderId: peer.id,
        breed: peer.breed || 'calico',
        body: wire.body,
        preview: true,
      });
    }
  });
  document.getElementById('btn-room-coop-polaroid')?.addEventListener('click', () => {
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
  });
  document.getElementById('btn-room-coop-gift')?.addEventListener('click', () => {
    const soloNow = loadSoloRewards();
    const res = spendTicketAndRollGift(soloNow.totalKeys, displayName, { targetId: peer.id });
    if (!res.ok || !res.wireMessage || !res.gift) {
      showToast(`还差 ${res.progress.keysToNextTicket} 键即可帮「${displayName}」拆下一份装扮礼盒～`);
      return;
    }
    void sendAction(peer, res.wireMessage.kind, res.wireMessage.body);
    playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
    showToast(`已帮「${displayName}」拆出「${res.gift.itemName}」并派猫送去啦！`);
    renderView();
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-quick-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void sendAction(peer, 'whisper', btn.dataset.quickMsg || '摸会儿鱼');
    });
  });
  document.getElementById('btn-stop-sync')?.addEventListener('click', () => stopSyncSession(true));

  const inputEl = document.getElementById('cp-whisper-input') as HTMLInputElement | null;
  inputEl?.addEventListener('input', () => {
    void invoke('emit_friends_typing_tap').catch(() => {});
  });
  document.getElementById('cp-whisper-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (inputEl?.value || '').trim();
    if (!val) return;
    if (inputEl) inputEl.value = '';
    void sendAction(peer, 'whisper', val);
  });

  const chatBox = document.getElementById('cp-chat-box');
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
    return `<span class="cp-rarity-pill r-${rarity}" style="background:${meta.softBg};color:${meta.color};border-color:${meta.border};">${meta.label}</span>`;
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
      <button type="button" class="cp-back-btn" id="btn-stamps-back">‹ 返回我的猫咪</button>
      <span class="cp-stamp">${ATELIER_ICONS.gift} 海边贝壳 · 三猫阵营</span>
    </div>

    <!-- 海边贝壳盲盒 + 3 合 1 熔炉 -->
    <div class="cp-card cp-shell-card" style="gap:9px;">
      <div class="cp-sec-head" style="padding:0;">
        <span>海边贝壳礼盒（${solo.unlockedIds.length}/${lootPool.length}）</span>
        <span style="font-size:10.5px;color:var(--cp-ink-2);">${keyProg.inCycle}/${keyProg.target} 键</span>
      </div>
      <div class="cp-mile-bar"><div class="cp-mile-fill" style="width:${keyProg.pct}%"></div></div>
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
                      ? `<button type="button" class="cp-link-btn" style="font-size:10px;" data-equip-shell="${esc(item.id)}">${equipped ? '已戴' : '佩戴'}</button>`
                      : ''
                  }
                </div>
              </div>`;
          })
          .join('')}
      </div>
    </div>

    <!-- 三猫极轻周阵营赛 -->
    <div class="cp-card cp-faction-card" style="gap:9px;">
      <div class="cp-sec-head" style="padding:0;">
        <span>三猫周阵营赛 · ${esc(board.weekKey)}</span>
        <button type="button" class="cp-link-btn" id="btn-faction-refresh" style="font-size:10.5px;">刷新榜</button>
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
                  <div class="cp-faction-fill" style="width:${Math.max(6, row.sharePct)}%;background:${meta.barColor};"></div>
                </div>
              </div>`;
          })
          .join('')}
      </div>
      ${
        champClaim.eligible && champClaim.weekKey
          ? `<div class="cp-solo-banner">
               <span style="font-size:11px;font-weight:700;color:var(--cp-ink);">上周 ${esc(myFactionMeta.catName)} 派夺冠！免费领冠军海边限定贴纸</span>
               <button type="button" class="cp-as-btn" id="btn-claim-champ" data-week="${esc(champClaim.weekKey)}">免费领取</button>
             </div>`
          : ''
      }
      <div class="cp-faction-actions">
        <button type="button" class="cp-shell-btn primary" id="btn-shell-export-poster" style="flex:1;">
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

    <div class="cp-mini-seg" style="width:100%;display:grid;grid-template-columns:1fr 1fr;padding:3px;">
      <button type="button" class="${stampTrack === 'invite' ? 'active' : ''}" data-track="invite">邀搭子解锁 (4)</button>
      <button type="button" class="${stampTrack === 'score' ? 'active' : ''}" data-track="score">互动值解锁 (5)</button>
    </div>

    <div style="font-size:10.5px;color:var(--cp-ink-2);padding:0 2px;">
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
              <div class="cp-mile-bar" style="margin-top:4px;"><div class="cp-mile-fill" style="width:${pct}%"></div></div>
              <div class="cp-postage-foot">
                <span>${unlocked ? '已收入衣柜' : `${Math.min(cur, m.target)}/${m.target}`}</span>
                ${
                  unlocked
                    ? `<button type="button" class="cp-link-btn" style="font-size:10.5px;" data-equip-reward="${m.id}">去使用 ›</button>`
                    : `<button type="button" class="cp-link-btn" style="font-size:10.5px;" data-go-unlock="${m.track}">${m.track === 'invite' ? '去邀请 ›' : '去串门 ›'}</button>`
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
      else if (id === 'breed_golden_chinchilla') void applySettingsPatch({ catBreed: 'golden-chinchilla' });
      else if (id === 'breed_sakura_mochi') void applySettingsPatch({ catBreed: 'sakura-mochi' });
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

function renderCatsGallery(): void {
  const breedMeta = getBreedMeta(settings.catBreed);
  const myName = (home?.profile.name || summary?.petName || breedMeta.name).trim();
  const myId = home?.profile.id || summary?.petId || '';
  const lv = getCatLevelInfo(prog.score);
  const nextGoal = getNextMilestone(prog);
  const unlockedCount = getUnlockedCount(prog);
  const allCaps = collectCatCapabilities();
  const visibleCaps = allCaps.slice(0, 4);
  const extraCapCount = Math.max(0, allCaps.length - 4);

  const hasCustomThumb = Boolean(getCustomCatThumb());
  const quickBreeds: Array<{ id: string; label: string }> = hasCustomThumb
    ? [
        { id: CUSTOM_CAT_ID, label: '专属猫' },
        { id: 'ragdoll', label: '奶盖' },
        { id: 'calico', label: '花卷' },
        { id: 'black', label: '黑米' },
      ]
    : [
        { id: 'ragdoll', label: '奶盖' },
        { id: 'calico', label: '花卷' },
        { id: 'black', label: '黑米' },
      ];
  const pendingBoxCount = loadSoloRewards().pendingBoxes.length;

  const kbTheme =
    prog.equipped.keyboardTheme === 'matcha'
      ? 'matcha'
      : settings.whiteKeyboard === false
        ? 'dark'
        : 'white';
  const hasMatcha = isRewardUnlocked(prog, 'kb_matcha');
  const hasGlasses = isRewardUnlocked(prog, 'sunglasses');
  const hasHeadset = isRewardUnlocked(prog, 'headphones');
  const hasCrown = isRewardUnlocked(prog, 'crown');
  const hasEngrave = isRewardUnlocked(prog, 'breed_sakura_mochi');
  const bodyKey = getBodyPresetKey();

  bodyEl.innerHTML = `
    <!-- Section 1: Cat Identity Profile Card -->
    <div class="cp-profile-card">
      <div class="cp-profile-top">
        <div class="cp-profile-avatar">
          ${renderCatPortraitSvg(settings.catBreed, 44, settings.collarColor || 'none', { syncMine: true })}
        </div>
        <div class="cp-profile-meta">
          ${
            editingMyName
              ? `<div class="cp-remark-inline">
                   <input class="cp-remark-input" id="my-cat-name-input" value="${esc(myName)}" maxlength="12" placeholder="输入小猫昵称" />
                   <button type="button" class="cp-remark-save" id="btn-save-my-name">保存</button>
                 </div>`
              : `<div class="cp-profile-name-row">
                   <span class="cp-profile-name">${esc(myName)}</span>
                   <button type="button" class="cp-remark-btn" id="btn-edit-my-name" title="修改小猫昵称（同步给好友）">${ATELIER_ICONS.pencil}</button>
                   <span class="cp-lv-badge">Lv.${lv.level} ${esc(lv.title)}</span>
                 </div>`
          }
          <div class="cp-profile-sub-row">
            ${
              myId
                ? `<button type="button" class="cp-id-copy" id="btn-profile-copy-id" title="点此复制宠物 ID">ID ${esc(myId)} · 复制</button>`
                : `<span class="cp-breed-pill">单机模式</span>`
            }
            <span class="cp-breed-pill">互动值 ${prog.score}</span>
          </div>
        </div>
      </div>

      ${
        FEATURE_FLAGS.catProfileCapabilities
          ? `<div class="cp-cap-row">
               ${visibleCaps
                 .map((c) => `<span class="cp-cap-pill ${c.accent ? 'accent' : ''}">${esc(c.label)}</span>`)
                 .join('')}
               ${extraCapCount > 0 ? `<span class="cp-cap-pill">+${extraCapCount}</span>` : ''}
             </div>`
          : ''
      }
    </div>

    <!-- Section 2: Quick Breed Switch + Independent Cat Studio Entry -->
    <div class="cp-card" style="gap:9px;">
      <div class="cp-sec-head" style="padding:0;">
        <span>快捷换猫与定制</span>
        <button type="button" class="cp-link-btn" id="btn-toggle-all-breeds" style="font-size:11px;">
          ${showAllBreeds ? '收起装扮 ▴' : '更多品种与桌搭 ▾'}
        </button>
      </div>

      <div class="cp-quick-breeds">
        ${quickBreeds
          .map((qb) => {
            const sel = settings.catBreed === qb.id;
            return `
              <button type="button" class="cp-qbreed-btn ${sel ? 'selected' : ''}" data-pick-breed="${qb.id}">
                ${renderCatPortraitSvg(qb.id, 34, sel ? settings.collarColor || 'none' : 'none', { syncMine: sel })}
                <span>${esc(qb.label)}</span>
              </button>`;
          })
          .join('')}
      </div>

      <button type="button" class="cp-studio-cta" id="btn-open-cat-studio">
        ${ATELIER_ICONS.spark}<span>打开猫咪捏脸工坊 ›</span>
      </button>

      ${
        showAllBreeds
          ? `<div style="display:flex;flex-direction:column;gap:9px;padding-top:4px;border-top:1px dashed var(--cp-border);">
               <div class="cp-cat-grid">
                 ${ATELIER_CAT_CATALOG.map((c) => {
                   const locked = Boolean(c.unlockRewardId && !isRewardUnlocked(prog, c.unlockRewardId));
                   const selected = settings.catBreed === c.id;
                   return `
                     <button type="button" class="cp-cat-tile ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}" data-pick-breed="${c.id}" title="${esc(c.unlockHint || c.vibe)}">
                       ${locked ? `<span class="cp-lock-badge">${ATELIER_ICONS.lock}</span>` : ''}
                       ${renderCatPortraitSvg(c.id, 40, selected ? settings.collarColor || 'none' : 'none', { syncMine: selected })}
                       <strong>${esc(c.name.replace('猫', ''))}</strong>
                       <small>${esc(c.vibe)}</small>
                     </button>`;
                 }).join('')}
               </div>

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
                 <span>65 机械键盘</span>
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
                       const bg =
                         col === 'none'
                           ? 'linear-gradient(135deg,#fff 46%,#e46835 48%,#e46835 52%,#fff 54%)'
                           : col === 'red'
                             ? '#e46835'
                             : col === 'blue'
                               ? '#3b8df5'
                               : col === 'pink'
                                 ? '#ec6294'
                                 : '#2c8f5d';
                       return `<span class="cp-dot ${(settings.collarColor || 'none') === col ? 'active' : ''}" data-collar="${col}" style="background:${bg}"></span>`;
                     })
                     .join('')}
                 </div>
               </div>

               ${
                 hasEngrave && settings.collarColor && settings.collarColor !== 'none'
                   ? `<div class="cp-ctrl-row">
                        <span>项圈刻字</span>
                        <div class="cp-remark-inline">
                          <input class="cp-remark-input" id="collar-engrave-input" value="${esc(prog.equipped.collarTagText)}" placeholder="准点下班" maxlength="4" style="width:88px;" />
                          <button type="button" class="cp-remark-save" id="btn-save-engrave">刻上</button>
                        </div>
                      </div>`
                   : ''
               }

               <div class="cp-ctrl-row">
                 <span>奖励穿戴</span>
                 <div class="cp-acc-pills">
                   <button type="button" class="cp-chip ${prog.equipped.sunglasses ? 'active' : ''}" data-acc="sunglasses"><img src="${ATELIER_STAMP_ART.sunglasses}" alt="" width="15" height="15" style="width:15px;height:15px;object-fit:contain;" /> 墨镜${hasGlasses ? '' : ATELIER_ICONS.lock}</button>
                   <button type="button" class="cp-chip ${prog.equipped.headphones ? 'active' : ''}" data-acc="headphones"><img src="${ATELIER_STAMP_ART.headphones}" alt="" width="15" height="15" style="width:15px;height:15px;object-fit:contain;" /> 耳机${hasHeadset ? '' : ATELIER_ICONS.lock}</button>
                   <button type="button" class="cp-chip ${prog.equipped.crown ? 'active' : ''}" data-acc="crown"><img src="${ATELIER_STAMP_ART.crown}" alt="" width="15" height="15" style="width:15px;height:15px;object-fit:contain;" /> 皇冠${hasCrown ? '' : ATELIER_ICONS.lock}</button>
                 </div>
               </div>

               <button type="button" class="cp-btn" id="btn-feed-churu" style="width:100%;padding:7px;">
                 <img src="${ATELIER_PROP_ART.fish}" alt="" width="18" height="18" style="width:18px;height:18px;object-fit:contain;" /><span>喂一根金枪鱼小鱼干猫条</span>
               </button>
             </div>`
          : ''
      }
    </div>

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
               <span style="font-size:10.5px;color:var(--cp-ink-2);flex-shrink:0;">${
                 nextGoal.milestone
                   ? `${Math.min(nextGoal.current, nextGoal.target)}/${nextGoal.target}`
                   : '已集齐'
               }</span>
             </div>
             <div class="cp-mile-bar"><div class="cp-mile-fill" style="width:${nextGoal.pct}%"></div></div>
             <button type="button" class="cp-growth-entry-btn" id="btn-open-growth">
               <span class="cp-growth-entry-left">
                 ${ATELIER_ICONS.gift}
                 <span>海边贝壳礼盒 · 三猫阵营</span>
               </span>
               <span class="cp-growth-entry-right">
                 ${
                   pendingBoxCount > 0
                     ? `<span class="cp-growth-box-pill">${pendingBoxCount} 枚贝壳待拆</span><span class="cp-growth-chevron">›</span>`
                     : `<span class="cp-growth-more">查看图鉴 ›</span>`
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
    if (home?.profile) home.profile.name = nextName;
    if (summary) summary.petName = nextName;
    try {
      if (isCustomCatId(settings.catBreed)) {
        localStorage.setItem(CUSTOM_CAT_NAME_STORAGE_KEY, nextName);
      }
    } catch {}
    try {
      await invoke('social_rpc', { operation: 'profile', payload: { name: nextName } });
    } catch {}
    if (groupApi.getAuthTicket()) {
      void groupApi.syncProfile();
    }
    trackEvent('cat_rename', { len: nextName.length });
    showToast(`小猫已改名为「${nextName}」并同步给搭子！`);
    renderView();
  };
  document.getElementById('btn-save-my-name')?.addEventListener('click', () => void commitMyName());
  document.getElementById('my-cat-name-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void commitMyName();
    else if (e.key === 'Escape') {
      editingMyName = false;
      renderView();
    }
  });
  document.getElementById('btn-profile-copy-id')?.addEventListener('click', async () => {
    if (!myId) return;
    try {
      await navigator.clipboard.writeText(myId);
      showToast(`已复制宠物 ID：${myId}`);
    } catch {}
  });

  // Wire Studio CTA & Expand toggle
  document.getElementById('btn-open-cat-studio')?.addEventListener('click', async () => {
    trackEvent('studio_open', { source: 'my_cat_tab' });
    try {
      companionPinned = false;
      applySubwindowAlwaysOnTop(false);
      await invoke('set_companion_pinned', { pinned: false }).catch(() => {});
      await invoke('open_cat_studio_window');
    } catch (err) {
      showToast(`打开捏脸工坊失败：${String(err)}`, true);
    }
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
      void applySettingsPatch({ whiteKeyboard: k !== 'dark', keyboardLayout: '65' });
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

function enrichInviteUrl(rawUrl: string): string {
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

async function triggerInvitePostcardPoster(): Promise<void> {
  try {
    let inviteUrl = 'https://lingjidan.cn/invite/';
    try {
      const res = await invoke<{ link?: string }>('social_rpc', { operation: 'invite', payload: {} });
      if (res?.link) inviteUrl = enrichInviteUrl(res.link);
    } catch {}
    const meta = getBreedMeta(settings.catBreed);
    const blob = await generateInvitePostcardBlob({
      cat: {
        breedId: settings.catBreed,
        breedName: meta.name,
        petName: home?.profile.name || summary?.petName || '摸摸鱼',
        moodText: (home?.profile.mood || '摸鱼中').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, ''),
        collarColor: settings.collarColor,
        sunglasses: prog.equipped.sunglasses,
        headphones: prog.equipped.headphones,
        crown: prog.equipped.crown,
      },
      inviteUrl,
      petId: home?.profile.id || summary?.petId || 'MOMOYU',
    });
    const mode = await copyOrDownloadPoster(blob, `momoyu-invite-${Date.now()}.png`);
    showToast(mode === 'copied' ? '已生成 900×1200 暖纸明信片并复制，直接 Cmd+V 发群里！' : '已保存 900×1200 暖纸邀请明信片 PNG！');
  } catch (e) {
    showToast(`生成明信片失败：${String(e)}`, true);
  }
}

function renderAddFriendView(): void {
  const myId = home?.profile.id || summary?.petId || '正在生成…';
  bodyEl.innerHTML = `
    <div class="cp-room-bar">
      <button type="button" class="cp-back-btn" id="btn-add-back">‹ 返回搭子</button>
      <span class="cp-stamp">双向送礼 · 互加领降噪耳机</span>
    </div>

    <div class="cp-card">
      <div class="cp-sec-head" style="padding:0;"><span>方式一：发高颜值暖纸邀请明信片（推荐）</span></div>
      <div style="font-size:11px;color:var(--cp-ink-2);line-height:1.5;">
        一键生成 900×1200 奶油暖纸手绘明信片 PNG，直接粘贴到微信群 / 大象 / 小红书；对方接受后，<strong>双方立刻解锁工位降噪头戴耳机</strong>。
      </div>
      <div class="cp-quick-2">
        <button type="button" class="cp-btn primary" id="btn-gen-postcard">${ATELIER_ICONS.postcard}<span>生成明信片</span></button>
        <button type="button" class="cp-btn" id="btn-copy-invite-link">复制邀请链接</button>
      </div>
    </div>

    <div class="cp-card">
      <div class="cp-sec-head" style="padding:0;"><span>方式二：输入搭子宠物 ID 或邀请链接</span></div>
      <form class="cp-composer" id="cp-add-form">
        <input class="cp-input" id="cp-add-input" placeholder="粘贴好友 ID 或邀请链接…" value="${esc(pendingAddFriendCode)}" />
        <button type="submit" class="cp-send-btn">添加</button>
      </form>
      <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--cp-ink-2);">
        <span>我的 ID：<strong>${esc(myId)}</strong></span>
        <button type="button" class="cp-link-btn" id="btn-copy-my-id">复制我的 ID</button>
      </div>
    </div>
  `;

  document.getElementById('btn-add-back')?.addEventListener('click', () => {
    activeView = 'friends';
    renderView();
  });
  document.getElementById('btn-gen-postcard')?.addEventListener('click', () => void triggerInvitePostcardPoster());
  document.getElementById('btn-copy-invite-link')?.addEventListener('click', async () => {
    try {
      const res = await invoke<{ link?: string }>('social_rpc', { operation: 'invite', payload: {} });
      const url = res?.link ? enrichInviteUrl(res.link) : 'https://lingjidan.cn/invite/';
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

const SETTINGS_CHEVRON_ICON = `<svg class="cp-collapse-chevron-svg" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4.2 6.2 8 10l3.8-3.8" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function renderSettingsView(): void {
  const prevScrollTop = bodyEl.scrollTop;
  const themeMode = loadAppleThemePreference();
  const scalePct = scaleToSliderPct(settings.scale ?? DEFAULT_PET_SCALE);
  const passportMeta = buildSettingsCollapsibleMeta('passport');
  const obsMeta = buildSettingsCollapsibleMeta('obs', {
    obsEnabled: Boolean(settings.obsEnabled),
    obsAspect: obsAspectPref,
  });
  const passportOpen = Boolean(settingsSectionsExpanded.passport);
  const obsOpen = Boolean(settingsSectionsExpanded.obs);

  bodyEl.innerHTML = `
    <div class="cp-room-bar">
      <button type="button" class="cp-back-btn" id="btn-set-back">‹ 返回</button>
      <span class="cp-stamp">常用设置</span>
    </div>

    <div class="cp-card" id="cp-settings-general-card" style="gap:9px;">
      <div>
        <div style="font-size:12px;font-weight:700;color:var(--cp-ink);">主题配色</div>
        <div class="cp-theme-grid">
          ${MOMOYU_THEME_OPTIONS.map((opt) => {
            const isSelected = themeMode === opt.id;
            if (opt.featured) {
              return `
              <button type="button" class="cp-theme-pill is-featured ${isSelected ? 'active' : ''}" data-theme="${opt.id}">
                <span class="cp-theme-dot is-seaside-dot" style="background:${opt.paper};--dot-accent:${opt.accent};" aria-hidden="true"></span>
                <span class="cp-theme-featured-copy">
                  <strong class="cp-theme-featured-title">${esc(opt.label)}</strong>
                  ${opt.subtitle ? `<small class="cp-theme-featured-sub">${esc(opt.subtitle)}</small>` : ''}
                </span>
                <span class="cp-theme-featured-badge">${isSelected ? '使用中' : esc(opt.badge || '官网同款')}</span>
              </button>`;
            }
            return `
              <button type="button" class="cp-theme-pill ${isSelected ? 'active' : ''}" data-theme="${opt.id}">
                <span class="cp-theme-dot" style="background:${opt.paper};--dot-accent:${opt.accent};" aria-hidden="true"></span>
                <span>${esc(opt.label)}</span>
              </button>`;
          }).join('')}
        </div>
      </div>

      <div class="cp-ctrl-row cp-quiet-mode-row" id="row-quiet-cat-mode">
        <div class="cp-ctrl-copy">
          <strong style="font-size:12px;font-weight:700;color:var(--cp-ink);">安静养猫</strong>
          <small style="font-size:10.5px;color:var(--cp-ink-3);display:block;margin-top:1px;">${FEATURE_FLAGS.weeklyFoldBar ? '关闭广场回馈、摸头纸条与周五周报' : '关闭广场回馈与摸头纸条'}</small>
        </div>
        <button type="button" class="cp-switch ${getQuietCatMode() ? 'on' : ''}" id="sw-quiet-cat" aria-pressed="${getQuietCatMode()}"></button>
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

      <div class="cp-ctrl-row">
        <span>敲键与提示音效</span>
        <button type="button" class="cp-switch ${!settings.soundMuted && settings.typingSoundEnabled ? 'on' : ''}" id="sw-typing-sound"></button>
      </div>

      <div class="cp-ctrl-row">
        <span>桌宠总是在最前</span>
        <button type="button" class="cp-switch ${settings.alwaysOnTop ? 'on' : ''}" id="sw-top"></button>
      </div>

      <div class="cp-ctrl-row">
        <span>开机静默自启</span>
        <button type="button" class="cp-switch ${settings.autoStart ? 'on' : ''}" id="sw-autostart"></button>
      </div>

      <div class="cp-ctrl-row">
        <span>全屏演示 / 共享屏幕时自动躲到桌底</span>
        <button type="button" class="cp-switch ${settings.autoHideOnMeeting !== false ? 'on' : ''}" id="sw-auto-hide-meeting"></button>
      </div>

      <div class="cp-ctrl-row">
        <span>一键老板键（隐身/唤回）</span>
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="cp-hotkey-badge">${esc(formatShortcutDisplay(settings.bossHotkey, 'Ctrl+Shift+H'))}</span>
          <button type="button" class="cp-link-btn" id="btn-test-boss-key" style="font-size:11px;">试躲</button>
        </div>
      </div>

      ${
        FEATURE_FLAGS.settingsClipboardCompress
          ? `<div class="cp-ctrl-row">
               <span>剪贴板一键压图</span>
               <div style="display:flex;align-items:center;gap:6px;">
                 <span class="cp-hotkey-badge">${esc(formatShortcutDisplay(settings.clipboardCompressHotkey, ''))}</span>
                 <button type="button" class="cp-link-btn" id="btn-run-clip-compress" style="font-size:11px;">立即压</button>
               </div>
             </div>`
          : ''
      }

      <div class="cp-ctrl-row">
        <span id="lbl-scale-pct">桌宠缩放 (${scalePct}%)</span>
        <input type="range" id="rng-scale" aria-labelledby="lbl-scale-pct" min="0" max="100" value="${scalePct}" style="width:136px;min-width:0;accent-color:var(--cp-accent);" />
        <button type="button" class="cp-link-btn" id="btn-reset-scale" title="恢复默认缩放 60%">重置</button>
      </div>

      ${(() => {
        const deskFxOn = isFeatureRolledOut('desk_fx_v1');
        const emotionDramaOn = isFeatureRolledOut('emotion_dramas_v1');
        if (!deskFxOn && !emotionDramaOn) return '';
        const dp = loadDeskPrefs();
        const emotionOn = getEmotionDramasEnabled();
        return `
      <details class="cp-version-details cp-desk-prefs-details" id="details-desk-prefs" ${deskPrefsDetailsOpen ? 'open' : ''}>
        <summary class="cp-version-summary">桌面互动与提醒 ▾</summary>
        <div class="cp-desk-prefs-body">
          ${
            emotionDramaOn
              ? `<div class="cp-emotion-drama-row" id="row-emotion-dramas">
            <div class="cp-emotion-drama-top">
              <div class="cp-ctrl-copy">
                <strong style="font-size:12px;font-weight:700;color:var(--cp-ink);">活猫陪伴小剧场</strong>
                <small style="font-size:10.5px;color:var(--cp-ink-3);display:block;margin-top:1px;">贴屏求摸头、下班横幅/深夜暖灯、偷吃抓包</small>
              </div>
              <button type="button" class="cp-switch ${emotionOn ? 'on' : ''}" id="sw-emotion-dramas" aria-pressed="${emotionOn}"></button>
            </div>
            <div class="cp-emotion-demo-bar" role="group" aria-label="试演活猫陪伴小剧场">
              <span class="cp-emotion-demo-label">试演</span>
              <button type="button" class="cp-emotion-demo-btn" id="btn-demo-emotion-boop" data-emotion-demo="screen_boop">贴屏</button>
              <button type="button" class="cp-emotion-demo-btn" id="btn-demo-emotion-work" data-emotion-demo="work_cycle">下班&amp;深夜</button>
              <button type="button" class="cp-emotion-demo-btn" id="btn-demo-emotion-sneak" data-emotion-demo="fish_sneak">偷吃抓包</button>
            </div>
          </div>`
              : ''
          }

          ${
            deskFxOn
              ? `<div class="cp-ctrl-row">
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
          </div>`
              : ''
          }

          <div class="cp-desk-prefs-tip">小贴士：把小猫拖到屏幕左右边缘松手，它会自动扒边偷看。</div>
        </div>
      </details>`;
      })()}
    </div>

    ${(() => {
      const overview = buildVersionOverview(appVersion, hotStatus, hotContentPack, pendingUpdate);
      const ctrl = deriveUpdateControlState({
        busy: updateBusyMode,
        hotStatus,
        pendingUpdate,
        contentPack: hotContentPack,
        feedback: updateFeedback,
        enabledPluginCount: getVisibleEnabledPluginIds(pluginSnapshot.enabled).length,
      });
      return `
    <div class="cp-card cp-version-card" id="cp-settings-version-card">
      <div class="cp-version-top">
        <div class="cp-version-title-row">
          <strong class="cp-version-title" id="settings-version-title">${esc(overview.brandVersionLabel)}</strong>
          <span class="cp-version-badge tone-${overview.statusTone}" id="settings-version-badge">${esc(overview.statusBadge)}</span>
        </div>
        <button type="button" class="cp-version-btn ${ctrl.highlight ? 'has-update' : ''}" id="btn-settings-check-update" ${ctrl.disabled ? 'disabled' : ''}>${esc(ctrl.settingsButtonLabel)}</button>
      </div>
      <div class="cp-version-feedback tone-${ctrl.feedbackTone}" id="settings-update-feedback" role="status" aria-live="polite">${esc(ctrl.feedbackText)}</div>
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
    </div>`;
    })()}

    ${
      FEATURE_FLAGS.settingsCommunityEntry
        ? `<button type="button" class="cp-card cp-community-settings-row" id="btn-settings-community-entry">
             <img src="${ATELIER_PROP_ART.envelope}" alt="" aria-hidden="true" />
             <span class="cp-community-settings-copy">
               <strong>猫友群 &amp; 小猫许愿箱</strong>
               <small>找工位搭子 · 许愿新帽子 · 报小毛病</small>
             </span>
             <span class="cp-enter-pill">打开 ›</span>
           </button>`
        : ''
    }

    <section class="cp-card cp-collapse-card ${passportOpen ? 'is-open' : ''}" id="${passportMeta.cardId}" data-settings-section="passport">
      <button
        type="button"
        class="cp-collapse-head"
        id="${passportMeta.toggleId}"
        data-collapse-toggle="passport"
        aria-expanded="${passportOpen ? 'true' : 'false'}"
        aria-controls="${passportMeta.panelId}"
      >
        <span class="cp-collapse-head-text">
          <span class="cp-collapse-title">${esc(passportMeta.title)}</span>
          <span class="cp-collapse-hint">${esc(passportMeta.hint)}</span>
        </span>
        <span class="cp-collapse-head-right">
          <span class="cp-collapse-pill tone-${passportMeta.badgeTone}">${esc(passportMeta.badgeText)}</span>
          <span class="cp-collapse-chevron" aria-hidden="true">${SETTINGS_CHEVRON_ICON}</span>
        </span>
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
            <button type="button" class="cp-btn primary" id="btn-export-pass" style="width:100%;">一键复制我的小猫护照口令</button>
            <form class="cp-composer" id="cp-import-pass-form">
              <input class="cp-input" id="cp-import-pass-input" placeholder="粘贴 MOMOYU-PASS-... 口令恢复" />
              <button type="submit" class="cp-send-btn">恢复</button>
            </form>
          </div>
        </div>
      </div>
    </section>

    ${
      FEATURE_FLAGS.settingsObsCard && FEATURE_FLAGS.obsWindow
        ? `<section class="cp-card cp-collapse-card ${obsOpen ? 'is-open' : ''}" id="${obsMeta.cardId}" data-settings-section="obs">
             <button
               type="button"
               class="cp-collapse-head"
               id="${obsMeta.toggleId}"
               data-collapse-toggle="obs"
               aria-expanded="${obsOpen ? 'true' : 'false'}"
               aria-controls="${obsMeta.panelId}"
             >
               <span class="cp-collapse-head-text">
                 <span class="cp-collapse-title">${esc(obsMeta.title)}</span>
                 <span class="cp-collapse-hint">${esc(obsMeta.hint)}</span>
               </span>
               <span class="cp-collapse-head-right">
                 <span class="cp-collapse-pill tone-${obsMeta.badgeTone}">${esc(obsMeta.badgeText)}</span>
                 <span class="cp-collapse-chevron" aria-hidden="true">${SETTINGS_CHEVRON_ICON}</span>
               </span>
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
                   <button type="button" class="cp-btn primary" id="btn-copy-obs-url" style="width:100%;">一键复制 OBS 透明源链接</button>
                   <ol class="cp-obs-steps">
                     <li>打开 OBS → 来源点「+」选择「浏览器」</li>
                     <li>粘贴链接并设尺寸（横屏 640×360 / 竖屏 420×740）</li>
                     <li>透明底自动生效，打字与换装实时同步</li>
                   </ol>
                 </div>
               </div>
             </div>
           </section>`
        : ''
    }
  `;

  if (prevScrollTop > 0) {
    bodyEl.scrollTop = prevScrollTop;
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
          card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 140);
      }
    });
  });

  document.getElementById('btn-set-back')?.addEventListener('click', () => {
    activeView = 'friends';
    renderView();
  });
  document.getElementById('btn-settings-community-entry')?.addEventListener('click', () => {
    communitySheet.open('wish');
  });
  bodyEl.querySelectorAll<HTMLButtonElement>('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      saveAndBroadcastAppleTheme((btn.dataset.theme as AppleThemePreference) || 'auto');
      renderView();
    });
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

  document.getElementById('sw-emotion-dramas')?.addEventListener('click', () => {
    const nextEnabled = !getEmotionDramasEnabled();
    setEmotionDramasEnabled(nextEnabled);
    saveDeskPrefs({ emotionDramasEnabled: nextEnabled });
    void emit('momoyu-emotion-drama-config', { enabled: nextEnabled }).catch(() => {});
    renderSettingsView();
    showToast(nextEnabled ? '已开启活猫陪伴小剧场' : '已关闭活猫陪伴小剧场自然触发');
  });

  bodyEl.querySelectorAll<HTMLButtonElement>('[data-emotion-demo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const raw = btn.dataset.emotionDemo || '';
      let dramaId: EmotionDramaId = 'screen_boop';
      let tip = '已让桌面小猫试演：贴屏大头杀求摸头';
      if (raw === 'work_cycle') {
        const nextIsNight = btn.dataset.nextWork === 'night';
        btn.dataset.nextWork = nextIsNight ? 'offwork' : 'night';
        dramaId = nextIsNight ? 'night_lamp' : 'offwork_banner';
        tip = nextIsNight
          ? '已让桌面小猫试演：深夜叼毯亮暖灯（再点切下班横幅）'
          : '已让桌面小猫试演：下班拉横幅催走（再点切深夜暖灯）';
      } else if (raw === 'fish_sneak') {
        dramaId = 'fish_sneak';
        tip = '已让桌面小猫试演：偷吃小鱼干（动鼠标或敲键 0.1 秒抓包）';
      }
      void emit('momoyu-emotion-drama-preview', { dramaId }).catch(() => {});
      showToast(tip);
    });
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
    const nextOn = Boolean(settings.soundMuted) || !settings.typingSoundEnabled;
    void applySettingsPatch({ soundMuted: !nextOn, typingSoundEnabled: nextOn });
    showToast(nextOn ? '音效已开启' : '已切换为静音');
    renderView();
  });
  document.getElementById('sw-top')?.addEventListener('click', () => {
    void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
    renderView();
  });
  document.getElementById('sw-autostart')?.addEventListener('click', () => {
    void applySettingsPatch({ autoStart: !settings.autoStart });
    renderAutostartNudge();
    renderView();
  });
  document.getElementById('sw-auto-hide-meeting')?.addEventListener('click', () => {
    const next = settings.autoHideOnMeeting === false;
    void applySettingsPatch({ autoHideOnMeeting: next });
    showToast(next ? '已开启全屏演示 / 投屏自动躲到桌底' : '已关闭全屏演示自动躲猫');
    renderView();
  });
  document.getElementById('btn-test-boss-key')?.addEventListener('click', () => {
    void invoke('toggle_pause_guard_from_menu').catch(() => {});
    showToast('已切换老板键隐身态，再按快捷键或托盘即可唤回');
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
    if (res.extra.breed) void applySettingsPatch({ catBreed: res.extra.breed });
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
}

const TB_ARRANGE_ICON = `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 4.2h11M2.5 8h7.5M2.5 11.8h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12.2 6.8v5.8m0 0-1.9-1.9m1.9 1.9 1.9-1.9" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TB_GRIP_ICON = `<svg width="10" height="14" viewBox="0 0 10 14" fill="none" aria-hidden="true"><circle cx="3" cy="2.5" r="1.15" fill="currentColor"/><circle cx="7" cy="2.5" r="1.15" fill="currentColor"/><circle cx="3" cy="7" r="1.15" fill="currentColor"/><circle cx="7" cy="7" r="1.15" fill="currentColor"/><circle cx="3" cy="11.5" r="1.15" fill="currentColor"/><circle cx="7" cy="11.5" r="1.15" fill="currentColor"/></svg>`;
const TB_TOP_ICON = `<svg width="11" height="11" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 2.5h8M7 11.5V4.8m0 0L4.2 7.6M7 4.8l2.8 2.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TB_UP_ICON = `<svg width="11" height="11" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 11V3.5m0 0L3.8 6.7M7 3.5l3.2 3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TB_DOWN_ICON = `<svg width="11" height="11" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 3v7.5m0 0L3.8 7.3M7 10.5l3.2-3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TB_REMOVE_ICON = `<svg width="10" height="10" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;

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

function buildToolboxListHtml(): string {
  const ordered = getOrderedToolboxCatalog();
  const effectiveReorderMode = FEATURE_FLAGS.toolboxSearchAndArrange && toolboxReorderMode;
  const q = effectiveReorderMode || !FEATURE_FLAGS.toolboxSearchAndArrange ? '' : toolboxQuery.trim();
  const effectiveCategory: ToolboxCategoryId = FEATURE_FLAGS.toolboxCategoryPills ? toolboxCategory : 'all';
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
    return `${officeTipHtml}<div class="cp-card" style="text-align:center;padding:18px 12px;color:var(--cp-ink-2);font-size:11.5px;">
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
      const installedOta = pluginSnapshot.installedOta[item.id];
      const hasOtaUpdate = Boolean(
        isEquipped &&
          item.delivery === 'signed-ota' &&
          installedOta &&
          item.version &&
          installedOta.version !== item.version,
      );
      const shortSub = getToolboxShortSubtitle(item);
      const focusBadge = !toolboxReorderMode ? getToolboxFocusBadge(item.id) : null;
      const canClickCard = !toolboxReorderMode && isEquipped && !faultReason && !isBusy;
      const isFirst = idx === 0;
      const isLast = idx === filtered.length - 1;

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
                 : isEquipped
                   ? hasOtaUpdate
                     ? `<button type="button" class="cp-tool-claim-btn" data-upgrade-plugin="${esc(item.id)}" ${isBusy ? 'disabled' : ''}>${isBusy ? '更新中…' : '更新'}</button>
                        <button type="button" class="cp-tool-remove-btn" data-disable-plugin="${esc(item.id)}" title="收起道具" aria-label="收起道具" ${isBusy ? 'disabled' : ''}>${TB_REMOVE_ICON}</button>`
                     : `<button type="button" class="cp-tool-open-btn" data-open-plugin-btn="${esc(item.id)}">打开</button>
                        <button type="button" class="cp-tool-remove-btn" data-disable-plugin="${esc(item.id)}" title="收起道具" aria-label="收起道具" ${isBusy ? 'disabled' : ''}>${TB_REMOVE_ICON}</button>`
                   : `<button type="button" class="cp-tool-claim-btn" data-enable-plugin="${esc(item.id)}" ${isBusy ? 'disabled' : ''}>${isBusy ? '领用中…' : '领用'}</button>`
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
            <span class="cp-tool-icon">${getToolIconSvg(item.iconKey)}</span>
            ${isEquipped ? '<span class="cp-tool-equipped-dot" aria-hidden="true"></span>' : ''}
          </span>
          <div class="cp-tool-meta">
            <div class="cp-tool-title-row">
              <strong>${esc(item.name)}</strong>
              ${focusBadge ? `<span class="cp-tool-tag">${esc(focusBadge)}</span>` : ''}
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

  return `${officeTipHtml}${cardsHtml}`;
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
    card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      const id = card.dataset.openPluginCard || '';
      if (!id) return;
      trackEvent('plugin_open', { pluginId: id });
      activePluginId = id;
      activeView = 'plugin';
      renderView();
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
          playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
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
          playWarmAtelierSound('unlock', Boolean(settings.soundMuted));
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
        playWarmAtelierSound('boop', Boolean(settings.soundMuted));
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
  host.innerHTML = buildToolboxListHtml();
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
           <span class="cp-plugin-strip-cta">打开 ›</span>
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
                    <button type="button" class="cp-strip-hide-btn" id="btn-strip-collapse" title="收起动态条" aria-label="收起动态条">×</button>`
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
                    ${!effectiveReorderMode && toolboxQuery ? `<button type="button" class="cp-tb-clear" id="cp-tb-clear-btn" title="清空搜索">×</button>` : ''}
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
                  <button type="button" class="cp-link-btn" id="btn-tb-reset-order" style="font-size:11px;">恢复默认</button>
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
      btn.textContent = '×';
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

function renderPluginView(): void {
  const pid = activePluginId;
  if (!pid || !isToolboxPluginVisible(pid) || !isPluginRolledOut(pid) || !pluginSnapshot.enabled.includes(pid)) {
    activePluginId = null;
    activeView = resolveSafeCompanionView('toolbox');
    if (activeView === 'toolbox') renderToolboxView();
    else renderFriendsHub();
    return;
  }
  if (pluginSnapshot.faulted[pid]) {
    activeView = 'toolbox';
    renderToolboxView();
    return;
  }
  const mod = pluginRuntime.getLoaded(pid);
  if (!mod) {
    bodyEl.innerHTML = `<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在按需加载道具模块…</div>`;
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

function renderSquareView(): void {
  const getCurrentRecipe = (): SquareRecipe => {
    try {
      const raw = window.localStorage.getItem('momoyu_square_last_loadout_v1');
      const acc = raw ? (JSON.parse(raw) as AccessoryLoadout) : createEmptyLoadout();
      return {
        skin: {},
        accessories: {
          headTop: acc.headTop ?? null,
          face: acc.face ?? null,
          neck: acc.neck ?? null,
          deskProp: acc.deskProp ?? null,
          headset: Boolean(acc.headset),
        },
      };
    } catch {
      return { skin: {}, accessories: {} };
    }
  };

  void squareCtrl.render({
    container: bodyEl,
    getCurrentBreed: () => settings.catBreed || 'ragdoll',
    getCurrentRecipe,
    getMyFriendCode: () => home?.profile.id || summary?.petId || null,
    onApplyTryOn: async (card: SquareCatCard) => {
      const prevBreed = settings.catBreed || 'ragdoll';
      let prevLoadout: AccessoryLoadout = createEmptyLoadout();
      try {
        const w = await invoke<WardrobeState>('get_wardrobe_state');
        if (w?.activeAccessories) prevLoadout = { ...createEmptyLoadout(), ...w.activeAccessories };
      } catch {
        try {
          const cached = window.localStorage.getItem('momoyu_square_last_loadout_v1');
          if (cached) prevLoadout = { ...createEmptyLoadout(), ...JSON.parse(cached) };
        } catch {}
      }

      const nextLoadout = buildLoadoutFromSquareCard(card);
      await applySettingsPatch({ catBreed: card.breed });
      try {
        window.localStorage.setItem('momoyu_square_last_loadout_v1', JSON.stringify(nextLoadout));
      } catch {}
      try {
        await invoke('set_wardrobe_accessories', { loadout: nextLoadout });
      } catch {}
      void emit('momoyu-progression-updated', { at: Date.now() }).catch(() => {});
      renderChrome();

      showToast('已换上同款外观', false, {
        label: '撤销',
        durationMs: 4000,
        onClick: () => {
          void (async () => {
            await applySettingsPatch({ catBreed: prevBreed });
            try {
              window.localStorage.setItem('momoyu_square_last_loadout_v1', JSON.stringify(prevLoadout));
            } catch {}
            try {
              await invoke('set_wardrobe_accessories', { loadout: prevLoadout });
            } catch {}
            void emit('momoyu-progression-updated', { at: Date.now() }).catch(() => {});
            renderChrome();
            showToast('已还原原本的小猫外观');
          })();
        },
      });
    },
    onPassCard: (friendCode: string, displayName: string) => {
      pendingAddFriendCode = friendCode;
      activeView = 'add';
      renderView();
      showToast(`已为你填好「${displayName}」的串门码，点添加即可互加搭子`);
    },
    onOpenExternal: (url: string) => {
      void invoke('open_url', { url }).catch(() => {
        window.open(url, '_blank', 'noopener');
      });
    },
    showToast: (msg, isError) => showToast(msg, isError),
  });
}

function renderView(): void {
  prog = loadProgression();
  const safeView = resolveSafeCompanionView(activeView, activePluginId);
  if (safeView !== activeView) {
    activeView = safeView;
    if (safeView !== 'plugin') activePluginId = null;
  }
  const switchedView = lastRenderedView !== activeView;
  lastRenderedView = activeView;
  if (switchedView && activeView !== 'square') {
    squareCtrl.unmountStages();
  }
  if (switchedView && activeView !== 'toolbox' && toolboxReorderMode) {
    toolboxReorderMode = false;
  }
  if (switchedView && activeView !== 'settings') {
    settingsSectionsExpanded = createDefaultSettingsCollapsibleState();
  }
  if (switchedView && activeView !== 'room' && activeView !== 'group-room') {
    stickerController?.close();
  }
  if (switchedView && activeView !== 'group-room') {
    groupChatCtrl.disposeMentionPopover();
  }
  bodyAvatarScope.disposeAll();
  renderChrome();
  renderAutostartNudge();
  if (activeView === 'friends') renderFriendsHub();
  else if (activeView === 'square') renderSquareView();
  else if (activeView === 'room') renderFriendRoom();
  else if (activeView === 'group-room') groupChatCtrl.renderGroupRoom(bodyEl);
  else if (activeView === 'cats') renderCatsGallery();
  else if (activeView === 'stamps') renderStampBook();
  else if (activeView === 'add') renderAddFriendView();
  else if (activeView === 'toolbox') renderToolboxView();
  else if (activeView === 'plugin') renderPluginView();
  else renderSettingsView();
  bodyAvatarScope.hydrate(bodyEl, resolveCompanionAvatarOptions);
  if (switchedView) {
    bodyEl.scrollTop = 0;
  }
}

// Header & Tab Controls
document.getElementById('btn-identity')?.addEventListener('click', () => {
  activeView = activeView === 'cats' ? 'friends' : 'cats';
  trackEvent('tab_switch', { tab: activeView });
  renderView();
});
tabFriendsBtn.addEventListener('click', () => {
  activeView = 'friends';
  trackEvent('tab_switch', { tab: 'friends' });
  renderView();
});
tabSquareBtn.addEventListener('click', () => {
  activeView = 'square';
  trackEvent('tab_switch', { tab: 'square' });
  renderView();
});
tabCatsBtn.addEventListener('click', () => {
  activeView = 'cats';
  trackEvent('tab_switch', { tab: 'cats' });
  renderView();
});
tabToolboxBtn.addEventListener('click', () => {
  activeView = 'toolbox';
  trackEvent('tab_switch', { tab: 'toolbox' });
  renderView();
});
btnPin?.addEventListener('click', () => {
  const next = !companionPinned;
  companionPinned = next;
  renderChrome();
  void invoke('set_companion_pinned', { pinned: next }).catch(() => {});
  applySubwindowAlwaysOnTop(next);
  showToast(next ? '已置顶伴侣面板' : '已取消置顶，切到其他软件将自动退回后台');
});
btnDnd.addEventListener('click', async () => {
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
});
btnSettings.addEventListener('click', () => {
  activeView = activeView === 'settings' ? 'friends' : 'settings';
  renderView();
});
btnClose.addEventListener('click', () => {
  void invoke('close_context_menu').catch(() => {
    void getCurrentWindow().hide().catch(() => {});
  });
});
function refreshUpdateViews(): void {
  renderChrome();
  if (activeView === 'settings') {
    renderSettingsView();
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
  });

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
    updateBusyMode = 'downloading';
    updateFeedback = {
      kind: 'native-update',
      message: `正在下载 v${targetVer} 安装包…`,
      tone: 'accent',
      checkedAt: Date.now(),
    };
    refreshUpdateViews();
    showToast(`正在下载 v${targetVer} 安装包，请稍候…`);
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

btnUpdate.addEventListener('click', () => {
  void triggerManualUpdateAction();
});
btnQuit.addEventListener('click', () => {
  void invoke('quit_app').catch(() => {});
});

// Live 1s heartbeat ONLY ticks enabled & loaded plugins (zero overhead when none equipped!)
window.setInterval(() => {
  for (const id of pluginSnapshot.enabled) {
    if (!isToolboxPluginVisible(id)) continue;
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
  initAppleTheme();
  if (!FEATURE_FLAGS.headerPinButton) {
    companionPinned = false;
    void invoke('set_companion_pinned', { pinned: false }).catch(() => {});
  }
  scheduleSubwindowAlwaysOnTop(() => companionPinned);
  // Wire 8 edge/corner window resize handles:
  // - macOS: Rust polls NSEvent::mouseLocation() + pressedMouseButtons() at ~80Hz (works even outside window bounds)
  // - Windows/Linux: native Tauri startResizeDragging (with pointermove fallback)
  const isMacPlatform = /mac/i.test(navigator.platform || navigator.userAgent);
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

  const [ver, loaded, cachedUpdate, hotHealthy, pack, snap, hydratedOrder] = await Promise.all([
    invoke<string>('get_app_version').catch(() => ''),
    invoke<Partial<AppSettings>>('get_settings').catch(() => null),
    invoke<UpdateInfo | null>('get_cached_update_info').catch(() => null),
    getHotUpdateStatus().catch(() => null),
    getHotContentPack().catch(() => null),
    getPluginSystemSnapshot().catch(() => null),
    hydrateCustomToolboxOrderFromKv().catch(() => null),
  ]);

  if (ver) appVersion = cleanVersionString(ver, appVersion);
  if (loaded) settings = { ...settings, ...loaded };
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
      if (tab && tab.startsWith('plugin:')) {
        const pid = tab.slice('plugin:'.length);
        if (pid && isToolboxPluginVisible(pid) && isPluginRolledOut(pid) && pluginSnapshot.enabled.includes(pid)) {
          activePluginId = pid;
          activeView = 'plugin';
        } else {
          activePluginId = null;
          activeView = resolveSafeCompanionView('toolbox');
        }
      } else if (tab === 'cats') activeView = 'cats';
      else if (tab === 'toolbox') activeView = resolveSafeCompanionView('toolbox');
      else if (tab === 'stamps') activeView = resolveSafeCompanionView('stamps');
      else if (tab === 'settings') activeView = 'settings';
      else if (tab === 'room' && ev.payload?.peerId) {
        selectedPeerId = ev.payload.peerId;
        dismissedMissedPeerIds.delete(selectedPeerId);
        activeView = 'room';
        void loadRoomMessages(selectedPeerId);
      } else {
        activeView = 'friends';
      }
      renderView();
    });
  } catch {}

  try {
    await listen<{ name?: string; id?: string }>('momoyu-custom-cat-saved', async () => {
      try {
        const loaded = await invoke<Partial<AppSettings>>('get_settings');
        if (loaded) settings = { ...settings, ...loaded };
      } catch {}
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
  await refreshWardrobeState();
  renderView();
  window.addEventListener('storage', (ev) => {
    if (
      ev.key === 'momoyu_wardrobe_preview_v1' ||
      ev.key === 'momoyu_square_last_loadout_v1' ||
      ev.key === 'momoyu_progression_v1'
    ) {
      void refreshWardrobeState().then(() => renderView());
    }
  });
  void loadOpsMoodPack();

  // Support optional QA query parameters (?tab=square|settings|cats&theme=seaside|dark|light&mockTauri=1)
  try {
    const qp = new URLSearchParams(window.location.search);
    const isMockTauri = qp.get('mockTauri') === '1' && !('__TAURI_INTERNALS__' in window);
    if (isMockTauri) {
      home = {
        profile: {
          id: 'mock-self-naigai',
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
          body: '今天敲键盘敲得好顺手，要不要一起叠叠乐拍张拍立得？',
          createdAt: '',
        },
      ];
      if (!selectedPeerId) {
        selectedPeerId = MOCK_PREVIEW_PEER_ID;
      }
    }
    const qTheme = qp.get('theme') as AppleThemePreference | null;
    if (qTheme) saveAndBroadcastAppleTheme(qTheme);
    const qTab = qp.get('tab');
    if (qTab) {
      if (qTab === 'room' && isMockTauri) {
        selectedPeerId = MOCK_PREVIEW_PEER_ID;
        activeView = 'room';
      } else {
        activeView = resolveSafeCompanionView(qTab, qp.get('plugin'));
      }
      renderView();
    } else if (isMockTauri) {
      renderView();
    }
  } catch {}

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
      saveAndBroadcastAppleTheme(theme);
      renderView();
    },
    getGroupDiagnostics: () => groupChatCtrl.getDiagnostics(),
  };

  void invoke('companion_menu_ready').catch(() => {});
}

void boot();
