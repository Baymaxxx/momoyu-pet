import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';
import { getStickerById, type StickerCatalogEntry } from '../stickers/stickerCatalog';
import { STICKER_ICONS } from '../stickers/stickerIcons';
import type { CompanionStickerController } from '../stickers/stickerPanelUI';
import { ATELIER_ICONS, ATELIER_PROP_ART, getBreedMeta, renderCatPortraitSvg } from './catIcons';
import { hydrateGroupAvatars, renderGroupAvatarPlaceholderHtml } from './groupAvatar';
import {
  extractGroupInviteCode,
  formatGroupInviteCopyText,
  formatInviteCodeDisplay,
  MAX_GROUP_MEMBERS,
  type GroupChatApiClient,
  type GroupDetail,
  type GroupEventItem,
  type GroupInviteInfo,
  type GroupMember,
  type GroupMessage,
  type GroupSignalKey,
  type GroupSummary,
} from './groupChatApi';
import {
  LiveCatAvatarScope,
  normalizeLiveLoadout,
  resolveLiveCatSkin,
  type HydrateAvatarContext,
  type LiveCatAvatarOptions,
} from './liveCatAvatar';

export interface GroupFriendCandidate {
  id: string;
  name: string;
  displayName: string;
  breed: string;
  skin?: Partial<CatSkinConfig> | null;
  accessories?: Partial<AccessoryLoadout> | null;
}

export interface GroupDesktopSignalPayload {
  groupId: string;
  groupName: string;
  senderName: string;
  signalKey: GroupSignalKey;
  summaryText: string;
}

export const GROUP_NAME_SUGGESTIONS = [
  '工位摸鱼小分队',
  '下午茶碰头处',
  '下班倒计时局',
  '桌角小猫茶话会',
] as const;

export const GROUP_SIGNAL_ITEMS: ReadonlyArray<{
  key: GroupSignalKey;
  label: string;
  propArt: string;
}> = [
  { key: 'take_break', label: '喊大家歇会', propArt: ATELIER_PROP_ART.coffee },
  { key: 'scatter_fish', label: '撒一把小鱼干', propArt: ATELIER_PROP_ART.fish },
  { key: 'highfive_cheer', label: '碰爪加油', propArt: ATELIER_PROP_ART.paw },
];

const MORE_DOTS_ICON =
  '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden="true">' +
  '<circle cx="4.5" cy="10" r="1.65" fill="currentColor"/>' +
  '<circle cx="10" cy="10" r="1.65" fill="currentColor"/>' +
  '<circle cx="15.5" cy="10" r="1.65" fill="currentColor"/></svg>';

const CHECK_MARK_ICON =
  '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
  '<path d="M3.2 8.2L6.4 11.4L12.8 4.8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const SIGNAL_COOLDOWN_MS = 8000;

export function escGroupHtml(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch),
  );
}

/**
 * Sums unread counts for the Friends tab red badge:
 * muted groups NEVER contribute to the red badge.
 */
export function computeFriendsTabGroupUnread(groups: readonly GroupSummary[]): number {
  let total = 0;
  for (const g of groups) {
    if (!g.muted && g.unreadCount > 0) {
      total += g.unreadCount;
    }
  }
  return total;
}

/**
 * Four-gate quiet check for desktop group signal bubble.
 */
export function shouldEmitDesktopGroupSignal(input: {
  isMine: boolean;
  globalDnd: boolean;
  quietCatMode: boolean;
  groupMuted: boolean;
}): boolean {
  return !input.isMine && !input.globalDnd && !input.quietCatMode && !input.groupMuted;
}

export function formatGroupTime(ts: number, now = Date.now()): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const n = new Date(now);
  const pad = (v: number) => String(v).padStart(2, '0');
  const hhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  const dDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const nDay = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  const diffDays = Math.round((nDay - dDay) / 86_400_000);
  if (diffDays === 0) return hhmm;
  if (diffDays === 1) return '昨天';
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
}

export function formatGroupExactTime(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatRemainingInviteTime(expiresAt: number, now = Date.now()): string {
  const leftMs = expiresAt - now;
  if (leftMs <= 0) return '已过期，点右侧换一个';
  const hours = Math.floor(leftMs / 3_600_000);
  if (hours >= 1) return `剩余 ${hours} 小时有效`;
  const mins = Math.max(1, Math.ceil(leftMs / 60_000));
  return `剩余 ${mins} 分钟有效`;
}

export function formatGroupMessagePreview(group: GroupSummary): string {
  const m = group.lastMessage;
  if (!m) {
    return `${group.memberCount} 只小猫已入座 · 来发第一句吧`;
  }
  if (m.kind === 'system') {
    return m.body || `${group.memberCount} 只小猫已入座 · 来发第一句吧`;
  }
  if (m.kind === 'signal') {
    return m.body || `${m.senderName} 发来摸鱼信号`;
  }
  if (m.kind === 'sticker') {
    const entry = m.stickerId ? getStickerById(m.stickerId) : null;
    const label = entry?.label || m.body || '猫咪表情';
    return `${m.senderName}：[表情 · ${label}]`;
  }
  return `${m.senderName}：${m.body}`;
}

/**
 * Safely renders text with @mention highlights only for actual group members.
 * Always escapes the entire text first to guarantee 100% XSS safety.
 */
export function renderMentionHighlightedText(
  rawText: string,
  members: readonly Pick<GroupMember, 'petId' | 'name'>[],
  resolveDisplayName?: (petId: string, fallbackName: string) => string,
): string {
  const text = String(rawText ?? '');
  if (!text) return '';
  const nameSet = new Set<string>();
  for (const m of members) {
    const raw = String(m.name || '').trim();
    if (raw) nameSet.add(raw);
    if (resolveDisplayName && m.petId) {
      const aliased = String(resolveDisplayName(m.petId, raw) || '').trim();
      if (aliased) nameSet.add(aliased);
    }
  }
  const names = Array.from(nameSet).sort((a, b) => b.length - a.length);

  if (names.length === 0) {
    return escGroupHtml(text).replace(/\n/g, '<br/>');
  }

  const escapedRegexParts = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const mentionRe = new RegExp(`@(?:${escapedRegexParts.join('|')})(?=$|\\s|[，。！？,.!?:：;；、])`, 'g');

  let out = '';
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = mentionRe.exec(text)) !== null) {
    if (match.index > lastIdx) {
      out += escGroupHtml(text.slice(lastIdx, match.index));
    }
    out += `<span class="cp-mention-tag">${escGroupHtml(match[0])}</span>`;
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length) {
    out += escGroupHtml(text.slice(lastIdx));
  }
  return out.replace(/\n/g, '<br/>');
}

export function extractMentionedPetIdsFromText(
  text: string,
  members: readonly Pick<GroupMember, 'petId' | 'name'>[],
  myPetId: string,
  resolveDisplayName?: (petId: string, fallbackName: string) => string,
): string[] {
  const found = new Set<string>();
  for (const m of members) {
    if (!m.petId || m.petId === myPetId) continue;
    const raw = String(m.name || '').trim();
    const aliased = resolveDisplayName ? String(resolveDisplayName(m.petId, raw) || '').trim() : '';
    if ((raw && text.includes(`@${raw}`)) || (aliased && text.includes(`@${aliased}`))) {
      found.add(m.petId);
    }
  }
  return Array.from(found);
}

export function matchMentionQuery(inputValue: string, caretPos: number): { query: string; startIdx: number } | null {
  const before = inputValue.slice(0, Math.max(0, caretPos));
  const m = before.match(/(?:^|\s)@([^\s@]{0,20})$/);
  if (!m) return null;
  const atIdx = before.lastIndexOf('@');
  if (atIdx < 0) return null;
  return { query: m[1] || '', startIdx: atIdx };
}

async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export interface GroupChatControllerDeps {
  api: GroupChatApiClient;
  shellEl: HTMLElement;
  getMyPetId: () => string;
  getMyBreed: () => string;
  getMyName: () => string;
  getMyLoadout: () => AccessoryLoadout;
  getCustomSkins: () => readonly CatSkinConfig[];
  getFriends: () => GroupFriendCandidate[];
  isGlobalDnd: () => boolean;
  isQuietCatMode: () => boolean;
  isActiveGroupRoom: () => boolean;
  openGroupRoomView: () => void;
  goBackToFriendsView: () => void;
  openAddFriendView: () => void;
  sendFriendRequest: (petId: string) => Promise<boolean>;
  getMemberDisplayName?: (petId: string, fallbackName: string) => string;
  getMemberAlias?: (petId: string) => string;
  setMemberAlias?: (petId: string, alias: string) => void;
  onTypingTap: () => void;
  onEmitDesktopSignal: (payload: GroupDesktopSignalPayload) => void;
  onStateChanged: () => void;
  onChromeChanged: () => void;
  showToast: (msg: string, isError?: boolean) => void;
  getStickerController: () => CompanionStickerController;
}

type SheetKind = 'none' | 'create-join' | 'settings';
type CreateJoinTab = 'create' | 'join';

export class GroupChatController {
  private readonly deps: GroupChatControllerDeps;

  private groups: GroupSummary[] = [];
  private groupsLoaded = false;
  private activeGroupId: string | null = null;
  private activeDetail: GroupDetail | null = null;
  private activeMessages: GroupMessage[] = [];
  private hasMoreMessages = false;
  private loadingOlder = false;

  // Long polling state
  private eventCursor = 0;
  private pollRunning = false;
  private pollAbort: AbortController | null = null;
  private pollRetryTimer: ReturnType<typeof setTimeout> | null = null;

  // Sheet state (Create / Join / Settings)
  private backdropEl: HTMLDivElement | null = null;
  private sheetKind: SheetKind = 'none';
  private createJoinTab: CreateJoinTab = 'create';
  private draftGroupName = '';
  private suggestionCursor = 0;
  private selectedCreateIds = new Set<string>();
  private joinCodeInput = '';
  private joinError: string | null = null;
  private joinSmartTip: string | null = null;
  private sheetBusy = false;

  // Settings drawer state
  private highlightInviteCard = false;
  private editingGroupName = false;
  private draftEditName = '';
  private showAddFriendsInline = false;
  private selectedAddMemberIds = new Set<string>();
  private confirmKickPetId: string | null = null;
  private confirmLeaveOpen = false;
  private editingMemberAliasPetId: string | null = null;
  private requestedFriendIds = new Set<string>();

  // Room input & mention popover state
  private roomDraft = '';
  private signalCooldownUntil = 0;
  private signalCooldownTimer: ReturnType<typeof setInterval> | null = null;
  private mentionOpen = false;
  private mentionStartIdx = -1;
  private mentionQuery = '';
  private mentionActiveIndex = 0;
  private freshStickerIds = new Set<string>();

  // Member lookup cache for avatar hydration
  private memberSnapshotMap = new Map<string, GroupMember>();

  // Scoped live-cat avatar managers (zero leaks)
  private readonly sheetAvatarScope = new LiveCatAvatarScope();
  private readonly mentionAvatarScope = new LiveCatAvatarScope();

  constructor(deps: GroupChatControllerDeps) {
    this.deps = deps;
    this.bindGlobalKeys();
  }

  public getGroups(): readonly GroupSummary[] {
    return this.groups;
  }

  public isLoaded(): boolean {
    return this.groupsLoaded;
  }

  public getActiveGroupId(): string | null {
    return this.activeGroupId;
  }

  public getUnreadBadgeCount(): number {
    return computeFriendsTabGroupUnread(this.groups);
  }

  public isSheetOpen(): boolean {
    return this.sheetKind !== 'none';
  }

  public closeSheet(): void {
    if (this.sheetKind === 'none') return;
    this.sheetKind = 'none';
    this.editingMemberAliasPetId = null;
    this.highlightInviteCard = false;
    this.editingGroupName = false;
    this.showAddFriendsInline = false;
    this.confirmKickPetId = null;
    this.confirmLeaveOpen = false;
    this.joinError = null;
    this.joinSmartTip = null;
    this.sheetAvatarScope.disposeAll();
    if (this.backdropEl) {
      this.backdropEl.classList.add('hidden');
      this.backdropEl.innerHTML = '';
    }
  }

  public disposeMentionPopover(): void {
    this.mentionOpen = false;
    this.mentionAvatarScope.disposeAll();
  }

  /**
   * Resolves member-specific live cat skin & accessories for LiveCatAvatarScope hydration.
   */
  public resolveAvatarOptions(ctx: HydrateAvatarContext): Partial<LiveCatAvatarOptions> | null {
    const customSkins = this.deps.getCustomSkins();
    const myPetId = this.deps.getMyPetId();
    const memberPetId = ctx.element.dataset.groupMemberId;
    if (ctx.syncMine || (memberPetId && myPetId && memberPetId === myPetId)) {
      return {
        customSkins,
        loadout: this.deps.getMyLoadout(),
        framing: ctx.framing,
      };
    }
    if (!memberPetId) return null;
    const member = this.memberSnapshotMap.get(memberPetId);
    if (!member) return null;
    const baseSkin = resolveLiveCatSkin(member.breed, customSkins);
    const mergedSkin = member.skin ? ({ ...baseSkin, ...member.skin } as CatSkinConfig) : baseSkin;
    return {
      skin: mergedSkin,
      customSkins,
      loadout: normalizeLiveLoadout(member.accessories),
      framing: ctx.framing,
    };
  }

  private resolveMemberName(petId: string, fallbackName: string): string {
    if (petId && this.deps.getMemberDisplayName) {
      const resolved = this.deps.getMemberDisplayName(petId, fallbackName);
      if (resolved && resolved.trim()) return resolved.trim();
    }
    return fallbackName || '小猫';
  }

  private getMemberAlias(petId: string): string {
    if (!petId || !this.deps.getMemberAlias) return '';
    return (this.deps.getMemberAlias(petId) || '').trim();
  }

  private indexMembers(members: readonly GroupMember[]): void {
    for (const m of members) {
      if (m && m.petId) {
        this.memberSnapshotMap.set(m.petId, m);
      }
    }
  }

  private renderMemberAvatarHtml(member: Pick<GroupMember, 'petId' | 'breed' | 'skin' | 'accessories'>, size: number): string {
    const isMine = Boolean(this.deps.getMyPetId() && member.petId === this.deps.getMyPetId());
    if (member.petId) {
      this.memberSnapshotMap.set(member.petId, {
        petId: member.petId,
        name: '',
        breed: member.breed || 'ragdoll',
        skin: member.skin || null,
        accessories: member.accessories || {},
        role: 'member',
        online: true,
        joinedAt: 0,
      });
    }
    const base = renderCatPortraitSvg(member.breed || 'ragdoll', size, 'none', {
      syncMine: isMine,
      framing: 'head',
    });
    const safePid = escGroupHtml(member.petId || '');
    return base.replace('data-live-cat-avatar="1"', `data-live-cat-avatar="1" data-group-member-id="${safePid}"`);
  }

  public async refreshGroups(): Promise<void> {
    const res = await this.deps.api.listGroups();
    if (!res.ok || !res.data) {
      return;
    }
    this.groups = Array.isArray(res.data.groups) ? res.data.groups : [];
    this.groupsLoaded = true;
    if (typeof res.data.cursor === 'number' && res.data.cursor > this.eventCursor) {
      this.eventCursor = res.data.cursor;
    }
    for (const g of this.groups) {
      this.indexMembers(g.previewMembers || []);
    }
    this.deps.onStateChanged();
  }

  public startRealtimeLoop(): void {
    if (this.pollRunning) return;
    this.pollRunning = true;
    void this.pollLoop();
  }

  public stopRealtimeLoop(): void {
    this.pollRunning = false;
    if (this.pollAbort) {
      try { this.pollAbort.abort(); } catch {}
      this.pollAbort = null;
    }
    if (this.pollRetryTimer !== null) {
      clearTimeout(this.pollRetryTimer);
      this.pollRetryTimer = null;
    }
  }

  private async pollLoop(): Promise<void> {
    let backoffMs = 800;
    while (this.pollRunning) {
      const auth = await this.deps.api.ensureAuth(false);
      if (!auth) {
        await this.sleep(3000);
        continue;
      }
      this.pollAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const res = await this.deps.api.waitForEvents(this.eventCursor, 8500, this.pollAbort?.signal);
      this.pollAbort = null;
      if (!this.pollRunning) break;

      if (res.ok && res.data) {
        backoffMs = 800;
        if (typeof res.data.cursor === 'number' && res.data.cursor > this.eventCursor) {
          this.eventCursor = res.data.cursor;
        }
        const events = Array.isArray(res.data.events) ? res.data.events : [];
        if (events.length > 0) {
          await this.handleRealtimeEvents(events);
        }
      } else {
        await this.sleep(backoffMs);
        backoffMs = Math.min(8000, Math.round(backoffMs * 1.6));
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.pollRetryTimer = setTimeout(() => {
        this.pollRetryTimer = null;
        resolve();
      }, ms);
    });
  }

  private async handleRealtimeEvents(events: readonly GroupEventItem[]): Promise<void> {
    const myPetId = this.deps.getMyPetId();
    let needRefreshList = false;
    let needRefreshActiveDetail = false;
    let activeGroupDissolved = false;
    let appendedToActive = false;

    for (const ev of events) {
      if (ev.type === 'message' && ev.message) {
        const msg: GroupMessage = {
          ...ev.message,
          mine: Boolean(myPetId && ev.message.senderPetId === myPetId),
        };
        needRefreshList = true;

        // Check desktop signal notification with strict 4-gate quiet check
        if (msg.kind === 'signal' && msg.signalKey) {
          const targetGroup = this.groups.find((g) => g.id === ev.groupId);
          const groupMuted = Boolean(
            targetGroup?.muted ??
              (this.activeDetail?.group.id === ev.groupId ? this.activeDetail.group.muted : false),
          );
          if (
            shouldEmitDesktopGroupSignal({
              isMine: msg.mine,
              globalDnd: this.deps.isGlobalDnd(),
              quietCatMode: this.deps.isQuietCatMode(),
              groupMuted,
            })
          ) {
            this.deps.onEmitDesktopSignal({
              groupId: ev.groupId,
              groupName: ev.groupName || targetGroup?.name || '工位猫群',
              senderName: msg.senderName,
              signalKey: msg.signalKey,
              summaryText: msg.body,
            });
          }
        }

        if (this.deps.isActiveGroupRoom() && this.activeGroupId === ev.groupId) {
          if (!this.activeMessages.some((m) => m.id === msg.id)) {
            this.activeMessages.push(msg);
            if (msg.kind === 'sticker') {
              this.freshStickerIds.add(msg.id);
              setTimeout(() => this.freshStickerIds.delete(msg.id), 650);
            }
            appendedToActive = true;
          }
          if (this.activeDetail && msg.seq > this.activeDetail.group.latestSeq) {
            this.activeDetail.group.latestSeq = msg.seq;
          }
          void this.deps.api.markRead(ev.groupId, msg.seq);
        }
      } else if (
        ev.type === 'group_created' ||
        ev.type === 'group_updated' ||
        ev.type === 'member_joined' ||
        ev.type === 'member_left' ||
        ev.type === 'member_removed' ||
        ev.type === 'member_profile_updated'
      ) {
        needRefreshList = true;
        if (this.activeGroupId === ev.groupId) {
          if (ev.type === 'member_removed' && ev.petId === myPetId) {
            activeGroupDissolved = true;
          } else {
            needRefreshActiveDetail = true;
          }
        }
      } else if (ev.type === 'group_dissolved') {
        needRefreshList = true;
        if (this.activeGroupId === ev.groupId) {
          activeGroupDissolved = true;
        }
      }
    }

    if (activeGroupDissolved) {
      this.activeGroupId = null;
      this.activeDetail = null;
      this.activeMessages = [];
      this.closeSheet();
      if (this.deps.isActiveGroupRoom()) {
        this.deps.showToast('你已离开该猫群');
        this.deps.goBackToFriendsView();
      }
    }

    if (needRefreshActiveDetail && this.activeGroupId) {
      const [detailRes, msgRes] = await Promise.all([
        this.deps.api.getGroupDetail(this.activeGroupId),
        this.deps.isActiveGroupRoom()
          ? this.deps.api.listMessages(this.activeGroupId, { limit: 40 })
          : Promise.resolve(null),
      ]);
      if (detailRes.ok && detailRes.data) {
        this.activeDetail = detailRes.data;
        this.indexMembers(detailRes.data.members);
      }
      if (msgRes && msgRes.ok && msgRes.data) {
        this.activeMessages = msgRes.data.messages;
        this.hasMoreMessages = msgRes.data.hasMore;
      }
    }

    if (needRefreshList) {
      await this.refreshGroups();
    } else if (appendedToActive) {
      this.deps.onStateChanged();
    }

    if (this.sheetKind === 'settings') {
      this.renderSheet();
    }
  }

  public async openGroupRoom(groupId: string): Promise<void> {
    this.activeGroupId = groupId;
    this.roomDraft = '';
    this.mentionOpen = false;
    this.deps.openGroupRoomView();

    const [detailRes, msgRes] = await Promise.all([
      this.deps.api.getGroupDetail(groupId),
      this.deps.api.listMessages(groupId, { limit: 40 }),
    ]);

    if (this.activeGroupId !== groupId) return;

    if (!detailRes.ok || !detailRes.data) {
      this.deps.showToast(detailRes.message || '打开猫群失败', true);
      this.activeGroupId = null;
      this.deps.goBackToFriendsView();
      return;
    }

    this.activeDetail = detailRes.data;
    this.indexMembers(detailRes.data.members);
    if (msgRes.ok && msgRes.data) {
      this.activeMessages = msgRes.data.messages;
      this.hasMoreMessages = msgRes.data.hasMore;
    } else {
      this.activeMessages = [];
      this.hasMoreMessages = false;
    }

    const latestSeq = Math.max(
      detailRes.data.group.latestSeq,
      this.activeMessages[this.activeMessages.length - 1]?.seq || 0,
    );
    if (latestSeq > 0) {
      void this.deps.api.markRead(groupId, latestSeq).then(() => {
        const g = this.groups.find((x) => x.id === groupId);
        if (g) {
          g.unreadCount = 0;
          g.hasUnreadMention = false;
          g.lastReadSeq = latestSeq;
          this.deps.onChromeChanged();
        }
      });
    }

    this.deps.onStateChanged();
  }

  public async sendStickerToActiveGroup(sticker: StickerCatalogEntry): Promise<void> {
    if (!this.activeGroupId) return;
    this.deps.getStickerController().recordSent(sticker.id);
    const res = await this.deps.api.sendStickerMessage(this.activeGroupId, sticker.id, sticker.label);
    if (!res.ok || !res.data?.message) {
      this.deps.showToast(res.message || '发送表情失败', true);
      return;
    }
    const msg = res.data.message;
    if (!this.activeMessages.some((m) => m.id === msg.id)) {
      this.activeMessages.push(msg);
      this.freshStickerIds.add(msg.id);
      setTimeout(() => this.freshStickerIds.delete(msg.id), 650);
    }
    this.deps.onStateChanged();
    void this.refreshGroups();
  }

  // =========================================================================
  // 1. Friends Tab Adaptive Section (States A / B / C)
  // =========================================================================

  /**
   * Renders the upper "猫群 · M" section when user has >= 1 group (State A).
   * Returns empty string when user has 0 groups (States B / C keep zero blank space).
   */
  public renderFriendsGroupsSectionHtml(): string {
    if (this.groups.length === 0) return '';
    return `
      <div class="cp-sec-head cp-group-sec-head">
        <span>猫群 · ${this.groups.length}</span>
        <button type="button" class="cp-group-create-pill" id="btn-open-create-group">+ 建猫群</button>
      </div>
      <div class="cp-group-list" id="cp-group-list">
        ${this.groups.map((g) => this.renderGroupCardHtml(g)).join('')}
      </div>
    `;
  }

  /**
   * Renders inline "+ 建猫群" pill for the friends header when user has 0 groups (States B / C).
   */
  public renderInlineCreateGroupButtonHtml(): string {
    if (this.groups.length > 0) return '';
    return `<button type="button" class="cp-group-create-pill" id="btn-open-create-group">+ 建猫群</button>`;
  }

  /**
   * Renders secondary "输入 6 位群暗号进群" button in empty friends state (State C).
   */
  public renderEmptyJoinByCodeButtonHtml(): string {
    if (this.groups.length > 0) return '';
    return `<button type="button" class="cp-btn cp-group-empty-join-btn" id="btn-empty-join-group-code" style="width:100%;">输入 6 位群暗号进群</button>`;
  }

  private renderGroupCardHtml(g: GroupSummary): string {
    const timeLabel = formatGroupTime(g.lastMessageAt || g.createdAt);
    const preview = formatGroupMessagePreview(g);
    const unreadText = g.unreadCount > 99 ? '99+' : String(g.unreadCount);

    let metaBottomHtml = '<span class="cp-group-chevron" aria-hidden="true">›</span>';
    if (g.unreadCount > 0 && !g.muted) {
      metaBottomHtml = `<span class="cp-tab-dot cp-group-unread-dot">${escGroupHtml(unreadText)}</span>`;
    } else if (g.unreadCount > 0 && g.muted) {
      metaBottomHtml = `<span class="cp-group-muted-dot" title="免打扰未读消息"></span>`;
    }

    return `
      <div class="cp-card cp-group-card" data-group-card="${escGroupHtml(g.id)}" role="button" tabindex="0">
        ${renderGroupAvatarPlaceholderHtml(g, 42)}
        <div class="cp-group-card-mid">
          <div class="cp-group-name-row">
            <span class="cp-group-name">${escGroupHtml(g.name)}</span>
            <span class="cp-group-count-pill">${g.memberCount}人</span>
            ${g.muted ? `<span class="cp-group-mute-ic" title="本群已免打扰" aria-label="本群已免打扰">${ATELIER_ICONS.bellOff}</span>` : ''}
          </div>
          <div class="cp-group-sub">
            ${g.hasUnreadMention ? `<span class="cp-group-mention-flag">[有人@你]</span> ` : ''}${escGroupHtml(preview)}
          </div>
        </div>
        <div class="cp-group-meta">
          <span class="cp-group-time">${escGroupHtml(timeLabel)}</span>
          ${metaBottomHtml}
        </div>
      </div>
    `;
  }

  public wireFriendsHubGroups(root: HTMLElement): void {
    hydrateGroupAvatars(root, this.groups, {
      customSkins: this.deps.getCustomSkins(),
      myPetId: this.deps.getMyPetId(),
      myLoadout: this.deps.getMyLoadout(),
    });

    root.querySelector('#btn-open-create-group')?.addEventListener('click', () => {
      this.openCreateJoinSheet('create');
    });
    root.querySelector('#btn-empty-join-group-code')?.addEventListener('click', () => {
      this.openCreateJoinSheet('join');
    });

    root.querySelectorAll<HTMLElement>('[data-group-card]').forEach((card) => {
      const open = () => {
        const gid = card.dataset.groupCard;
        if (gid) void this.openGroupRoom(gid);
      };
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  // =========================================================================
  // 2. Group Room View (activeView = 'group-room')
  // =========================================================================

  public renderGroupRoom(bodyEl: HTMLElement): void {
    this.disposeMentionPopover();

    const detail = this.activeDetail;
    const summaryFallback = this.groups.find((g) => g.id === this.activeGroupId);
    const groupName = detail?.group.name || summaryFallback?.name || '工位猫群';
    const memberCount = detail?.group.memberCount ?? summaryFallback?.memberCount ?? 0;
    const isMuted = Boolean(detail?.group.muted ?? summaryFallback?.muted);
    const members = detail?.members ?? summaryFallback?.previewMembers ?? [];
    const myPetId = this.deps.getMyPetId();
    const cooldownLeftSec = Math.max(0, Math.ceil((this.signalCooldownUntil - Date.now()) / 1000));
    const onCooldown = cooldownLeftSec > 0;

    const msgsHtml = this.renderGroupMessagesHtml(members, myPetId);

    bodyEl.innerHTML = `
      <div class="cp-room-bar cp-group-room-bar">
        <div class="cp-group-bar-left">
          <button type="button" class="cp-back-btn" id="btn-group-room-back">‹ 返回</button>
          <strong class="cp-group-bar-title" title="${escGroupHtml(groupName)}">${escGroupHtml(groupName)}</strong>
          <span class="cp-group-bar-count">(${memberCount})</span>
          ${isMuted ? `<span class="cp-group-bar-mute" title="本群已免打扰">${ATELIER_ICONS.bellOff}</span>` : ''}
        </div>
        <div class="cp-group-bar-right">
          <button type="button" class="cp-group-invite-btn" id="btn-group-room-invite">拉人</button>
          <button type="button" class="cp-group-more-btn" id="btn-group-room-settings" title="群成员与群设置" aria-label="群设置">${MORE_DOTS_ICON}</button>
        </div>
      </div>

      <div class="cp-room-extra-moves cp-group-signals" id="cp-group-signals-bar">
        ${GROUP_SIGNAL_ITEMS.map(
          (item) => `
          <button type="button" class="cp-chip cp-group-signal-pill ${onCooldown ? 'is-cooldown' : ''}" data-group-signal="${item.key}" ${onCooldown ? 'disabled' : ''}>
            <img src="${item.propArt}" alt="" width="14" height="14" draggable="false" />
            <span>${escGroupHtml(item.label)}</span>
          </button>`,
        ).join('')}
      </div>

      <div class="cp-chat-box is-group" id="cp-group-chat-box">
        ${
          this.hasMoreMessages
            ? `<button type="button" class="cp-group-load-more" id="btn-group-load-more" ${this.loadingOlder ? 'disabled' : ''}>${this.loadingOlder ? '正在拉取更早消息…' : '查看更早消息'}</button>`
            : ''
        }
        ${msgsHtml}
      </div>

      <div class="cp-room-action-dock cp-group-dock">
        <div id="cp-group-sticker-popover-host" class="cp-sticker-popover-host hidden"></div>
        <div id="cp-mention-popover" class="cp-mention-popover hidden" role="listbox" aria-label="提及群内搭子"></div>
        <form class="cp-composer" id="cp-group-composer-form">
          <button type="button" class="cp-sticker-trigger-btn" id="btn-group-sticker-picker" title="发送官方猫咪表情包" aria-label="表情包" aria-expanded="false">${STICKER_ICONS.catFace}</button>
          <input class="cp-input" id="cp-group-msg-input" placeholder="说点什么，输入 @ 可呼叫搭子…" maxlength="200" autocomplete="off" value="${escGroupHtml(this.roomDraft)}" />
          <button type="submit" class="cp-send-btn" id="btn-group-send" ${this.roomDraft.trim() ? '' : 'disabled'}>发送</button>
        </form>
      </div>
    `;

    this.wireGroupRoomEvents(bodyEl, members);
  }

  private renderGroupMessagesHtml(members: readonly GroupMember[], myPetId: string): string {
    if (this.activeMessages.length === 0) {
      return `<div class="cp-msg event">小猫们都入座啦，打个招呼或发张表情包吧</div>`;
    }

    const parts: string[] = [];
    let lastTs = 0;

    for (const m of this.activeMessages) {
      if (m.createdAt && (lastTs === 0 || m.createdAt - lastTs > 5 * 60 * 1000)) {
        parts.push(`<div class="cp-gmsg-time-sep">${escGroupHtml(formatGroupTime(m.createdAt))}</div>`);
      }
      if (m.createdAt) lastTs = m.createdAt;

      const exactTime = formatGroupExactTime(m.createdAt);

      if (m.kind === 'system') {
        parts.push(`<div class="cp-msg event" title="${escGroupHtml(exactTime)}">${escGroupHtml(m.body)}</div>`);
        continue;
      }

      if (m.kind === 'signal') {
        const sigDef = GROUP_SIGNAL_ITEMS.find((x) => x.key === m.signalKey) || GROUP_SIGNAL_ITEMS[0];
        parts.push(`
          <div class="cp-gmsg-signal" title="${escGroupHtml(exactTime)}">
            <img src="${sigDef.propArt}" alt="" width="14" height="14" draggable="false" />
            <span>${escGroupHtml(m.body)}</span>
          </div>
        `);
        continue;
      }

      const memberInfo: Pick<GroupMember, 'petId' | 'breed' | 'skin' | 'accessories'> = {
        petId: m.senderPetId,
        breed: m.senderBreed,
        skin: m.senderSkin,
        accessories: m.senderAccessories,
      };
      const avatarHtml = this.renderMemberAvatarHtml(memberInfo, 28);
      const isMine = m.mine || Boolean(myPetId && m.senderPetId === myPetId);

      if (m.kind === 'sticker' && m.stickerId) {
        const entry = getStickerById(m.stickerId);
        if (entry) {
          const collected = this.deps.getStickerController().isCollected(entry.id);
          const isFresh = this.freshStickerIds.has(m.id);
          const collectBtn = `
            <div class="cp-sticker-msg-actions cp-gmsg-sticker-actions" role="group" aria-label="收藏表情">
              <button type="button" class="cp-sma-btn ${collected ? 'is-collected' : ''}" data-sticker-collect="${entry.id}" title="收藏或收进合集">
                <span class="cp-sma-ic">${collected ? STICKER_ICONS.starFilled : STICKER_ICONS.starOutline}</span>
                <span>收藏</span>
              </button>
            </div>`;
          const stickerImg = `
            <div class="cp-gmsg-sticker-art" data-group-sticker-tap="${entry.id}" title="${escGroupHtml(entry.label)} · ${escGroupHtml(exactTime)}">
              <img class="cp-msg-sticker-img cp-gmsg-sticker-img" src="${entry.url}" alt="${escGroupHtml(entry.label)}" width="92" height="92" draggable="false" />
            </div>`;

          if (isMine) {
            parts.push(`
              <div class="cp-gmsg-row mine is-sticker${isFresh ? ' is-fresh' : ''}">
                <div class="cp-gmsg-col mine">
                  <div class="cp-gmsg-sticker-wrap mine">${collectBtn}${stickerImg}</div>
                </div>
                <div class="cp-gmsg-avatar-slot">${avatarHtml}</div>
              </div>
            `);
          } else {
            const senderDisplay = this.resolveMemberName(m.senderPetId, m.senderName);
            const senderAlias = this.getMemberAlias(m.senderPetId);
            const senderTitle = senderAlias && senderAlias !== m.senderName
              ? `${senderDisplay}（原昵称：${m.senderName}）`
              : senderDisplay;
            parts.push(`
              <div class="cp-gmsg-row theirs is-sticker${isFresh ? ' is-fresh' : ''}">
                <button type="button" class="cp-gmsg-avatar-btn" data-quick-mention="${escGroupHtml(senderDisplay)}" title="点我 @${escGroupHtml(senderTitle)}" aria-label="@${escGroupHtml(senderDisplay)}">${avatarHtml}</button>
                <div class="cp-gmsg-col theirs">
                  <span class="cp-gmsg-sender" title="${escGroupHtml(senderTitle)}">${escGroupHtml(senderDisplay)}</span>
                  <div class="cp-gmsg-sticker-wrap theirs">${stickerImg}${collectBtn}</div>
                </div>
              </div>
            `);
          }
          continue;
        }
      }

      const bodyHtml = renderMentionHighlightedText(m.body, members, (pid, raw) => this.resolveMemberName(pid, raw));
      const mentionedMe = !isMine && Boolean(myPetId && Array.isArray(m.mentions) && m.mentions.includes(myPetId));

      if (isMine) {
        parts.push(`
          <div class="cp-gmsg-row mine">
            <div class="cp-gmsg-col mine">
              <div class="cp-msg mine cp-gmsg-bubble" title="${escGroupHtml(exactTime)}">${bodyHtml}</div>
            </div>
            <div class="cp-gmsg-avatar-slot">${avatarHtml}</div>
          </div>
        `);
      } else {
        const senderDisplay = this.resolveMemberName(m.senderPetId, m.senderName);
        const senderAlias = this.getMemberAlias(m.senderPetId);
        const senderTitle = senderAlias && senderAlias !== m.senderName
          ? `${senderDisplay}（原昵称：${m.senderName}）`
          : senderDisplay;
        parts.push(`
          <div class="cp-gmsg-row theirs">
            <button type="button" class="cp-gmsg-avatar-btn" data-quick-mention="${escGroupHtml(senderDisplay)}" title="点我 @${escGroupHtml(senderTitle)}" aria-label="@${escGroupHtml(senderDisplay)}">${avatarHtml}</button>
            <div class="cp-gmsg-col theirs">
              <span class="cp-gmsg-sender" title="${escGroupHtml(senderTitle)}">${escGroupHtml(senderDisplay)}</span>
              <div class="cp-msg theirs cp-gmsg-bubble${mentionedMe ? ' is-mentioned' : ''}" title="${escGroupHtml(exactTime)}">${bodyHtml}</div>
            </div>
          </div>
        `);
      }
    }

    return parts.join('');
  }

  private wireGroupRoomEvents(bodyEl: HTMLElement, members: readonly GroupMember[]): void {
    const chatBox = bodyEl.querySelector<HTMLElement>('#cp-group-chat-box');
    if (chatBox) {
      chatBox.scrollTop = chatBox.scrollHeight;
    }

    bodyEl.querySelector('#btn-group-room-back')?.addEventListener('click', () => {
      this.deps.getStickerController().close();
      this.disposeMentionPopover();
      const gid = this.activeGroupId;
      const latestSeq = Math.max(
        this.activeDetail?.group.latestSeq || 0,
        this.activeMessages[this.activeMessages.length - 1]?.seq || 0,
      );
      if (gid && latestSeq > 0) {
        void this.deps.api.markRead(gid, latestSeq).then(() => this.refreshGroups());
      }
      this.activeGroupId = null;
      this.deps.goBackToFriendsView();
    });

    bodyEl.querySelector('#btn-group-room-invite')?.addEventListener('click', () => {
      this.openSettingsSheet(true);
    });
    bodyEl.querySelector('#btn-group-room-settings')?.addEventListener('click', () => {
      this.openSettingsSheet(false);
    });

    bodyEl.querySelector('#btn-group-load-more')?.addEventListener('click', async () => {
      if (!this.activeGroupId || this.loadingOlder || this.activeMessages.length === 0) return;
      const firstSeq = this.activeMessages[0].seq;
      const box = document.getElementById('cp-group-chat-box');
      const prevHeight = box?.scrollHeight || 0;
      const prevTop = box?.scrollTop || 0;
      this.loadingOlder = true;
      const res = await this.deps.api.listMessages(this.activeGroupId, { before: firstSeq, limit: 40 });
      this.loadingOlder = false;
      if (res.ok && res.data) {
        const existingIds = new Set(this.activeMessages.map((m) => m.id));
        const older = res.data.messages.filter((m) => !existingIds.has(m.id));
        this.activeMessages = [...older, ...this.activeMessages];
        this.hasMoreMessages = res.data.hasMore;
        this.deps.onStateChanged();
        const newBox = document.getElementById('cp-group-chat-box');
        if (newBox) {
          newBox.scrollTop = Math.max(0, newBox.scrollHeight - prevHeight + prevTop);
        }
      }
    });

    // Group signals (with 8s anti-spam cooldown)
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-group-signal]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!this.activeGroupId || Date.now() < this.signalCooldownUntil) return;
        const skey = btn.dataset.groupSignal as GroupSignalKey;
        this.signalCooldownUntil = Date.now() + SIGNAL_COOLDOWN_MS;
        this.startCooldownWatcher();
        this.syncCooldownUi();

        const res = await this.deps.api.sendSignal(this.activeGroupId, skey);
        if (!res.ok || !res.data?.message) {
          this.deps.showToast(res.message || '发送摸鱼信号失败', true);
          return;
        }
        const msg = res.data.message;
        if (!this.activeMessages.some((m) => m.id === msg.id)) {
          this.activeMessages.push(msg);
        }
        this.deps.onStateChanged();
        void this.refreshGroups();
      });
    });

    // Click member avatar to insert @Name
    const inputEl = bodyEl.querySelector<HTMLInputElement>('#cp-group-msg-input');
    const sendBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-group-send');
    const mentionPopEl = bodyEl.querySelector<HTMLElement>('#cp-mention-popover');

    bodyEl.querySelectorAll<HTMLButtonElement>('[data-quick-mention]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.quickMention || '';
        if (!name || !inputEl) return;
        const prefix = inputEl.value && !inputEl.value.endsWith(' ') ? `${inputEl.value} ` : inputEl.value;
        inputEl.value = `${prefix}@${name} `;
        this.roomDraft = inputEl.value;
        if (sendBtn) sendBtn.disabled = !this.roomDraft.trim();
        inputEl.focus();
      });
    });

    // Sticker tap gentle bounce & collect button
    bodyEl.querySelectorAll<HTMLElement>('[data-group-sticker-tap]').forEach((el) => {
      el.addEventListener('click', () => {
        el.classList.remove('is-bouncing');
        void el.offsetWidth;
        el.classList.add('is-bouncing');
      });
    });
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-sticker-collect]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const sid = btn.dataset.stickerCollect;
        if (sid) this.deps.getStickerController().handleChatCollectClick(sid);
      });
    });

    // Mention popover logic
    const myPetId = this.deps.getMyPetId();
    const getMentionCandidates = (query: string): GroupMember[] => {
      const q = query.trim().toLowerCase();
      return members
        .filter((m) => {
          if (m.petId === myPetId) return false;
          if (!q) return true;
          const display = this.resolveMemberName(m.petId, m.name).toLowerCase();
          return m.name.toLowerCase().includes(q) || display.includes(q);
        })
        .sort((a, b) => Number(b.online) - Number(a.online));
    };

    const closeMention = () => {
      this.disposeMentionPopover();
      if (mentionPopEl) {
        mentionPopEl.classList.add('hidden');
        mentionPopEl.innerHTML = '';
      }
    };

    const insertMention = (member: GroupMember) => {
      if (!inputEl) return;
      const val = inputEl.value;
      const caret = inputEl.selectionStart ?? val.length;
      const start = this.mentionStartIdx >= 0 ? this.mentionStartIdx : caret;
      const before = val.slice(0, start);
      const after = val.slice(caret);
      const inserted = `@${this.resolveMemberName(member.petId, member.name)} `;
      inputEl.value = `${before}${inserted}${after}`;
      const nextCaret = before.length + inserted.length;
      inputEl.setSelectionRange(nextCaret, nextCaret);
      this.roomDraft = inputEl.value;
      if (sendBtn) sendBtn.disabled = !this.roomDraft.trim();
      closeMention();
      inputEl.focus();
    };

    const renderMentionPopover = () => {
      if (!mentionPopEl) return;
      const list = getMentionCandidates(this.mentionQuery);
      if (!this.mentionOpen || list.length === 0) {
        closeMention();
        return;
      }
      if (this.mentionActiveIndex >= list.length) this.mentionActiveIndex = 0;
      if (this.mentionActiveIndex < 0) this.mentionActiveIndex = list.length - 1;

      this.mentionAvatarScope.disposeAll();
      mentionPopEl.classList.remove('hidden');
      mentionPopEl.innerHTML = list
        .map(
          (m, idx) => {
            const display = this.resolveMemberName(m.petId, m.name);
            const alias = this.getMemberAlias(m.petId);
            const subRaw = alias && alias !== m.name ? ` <small class="cp-mention-sub">(${escGroupHtml(m.name)})</small>` : '';
            return `
          <button type="button" class="cp-mention-item ${idx === this.mentionActiveIndex ? 'active' : ''}" data-mention-idx="${idx}" role="option" aria-selected="${idx === this.mentionActiveIndex}">
            ${this.renderMemberAvatarHtml(m, 22)}
            <span class="cp-mention-name">${escGroupHtml(display)}${subRaw}</span>
            <span class="cp-mention-dot ${m.online ? 'online' : ''}" title="${m.online ? '在线' : '离线'}"></span>
          </button>`;
          },
        )
        .join('');
      this.mentionAvatarScope.hydrate(mentionPopEl, (ctx) => this.resolveAvatarOptions(ctx));

      mentionPopEl.querySelectorAll<HTMLButtonElement>('[data-mention-idx]').forEach((itemBtn) => {
        itemBtn.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          const idx = Number(itemBtn.dataset.mentionIdx);
          if (list[idx]) insertMention(list[idx]);
        });
      });
    };

    const refreshMentionFromInput = () => {
      if (!inputEl) return;
      const caret = inputEl.selectionStart ?? inputEl.value.length;
      const matched = matchMentionQuery(inputEl.value, caret);
      if (matched) {
        this.deps.getStickerController().close();
        this.mentionOpen = true;
        this.mentionStartIdx = matched.startIdx;
        this.mentionQuery = matched.query;
        this.mentionActiveIndex = 0;
        renderMentionPopover();
      } else {
        closeMention();
      }
    };

    inputEl?.addEventListener('input', () => {
      this.roomDraft = inputEl.value;
      if (sendBtn) sendBtn.disabled = !this.roomDraft.trim();
      this.deps.onTypingTap();
      refreshMentionFromInput();
    });
    inputEl?.addEventListener('click', refreshMentionFromInput);
    inputEl?.addEventListener('keydown', (e) => {
      if (!this.mentionOpen) return;
      const list = getMentionCandidates(this.mentionQuery);
      if (list.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.mentionActiveIndex = (this.mentionActiveIndex + 1) % list.length;
        renderMentionPopover();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.mentionActiveIndex = (this.mentionActiveIndex - 1 + list.length) % list.length;
        renderMentionPopover();
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        if (list[this.mentionActiveIndex]) insertMention(list[this.mentionActiveIndex]);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeMention();
      }
    });

    bodyEl.querySelector<HTMLFormElement>('#cp-group-composer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!this.activeGroupId || !inputEl) return;
      const text = inputEl.value.trim();
      if (!text) return;
      const mentions = extractMentionedPetIdsFromText(text, members, myPetId, (pid, raw) =>
        this.resolveMemberName(pid, raw),
      );
      inputEl.value = '';
      this.roomDraft = '';
      if (sendBtn) sendBtn.disabled = true;
      closeMention();

      const res = await this.deps.api.sendTextMessage(this.activeGroupId, text, mentions);
      if (!res.ok || !res.data?.message) {
        this.roomDraft = text;
        if (inputEl) inputEl.value = text;
        if (sendBtn) sendBtn.disabled = false;
        this.deps.showToast(res.message || '发送失败，请稍后重试', true);
        return;
      }
      const msg = res.data.message;
      if (!this.activeMessages.some((m) => m.id === msg.id)) {
        this.activeMessages.push(msg);
      }
      this.deps.onStateChanged();
      void this.refreshGroups();
      document.getElementById('cp-group-msg-input')?.focus();
    });

    // Mount shared official sticker picker controller onto group room dock
    const stickerHost = bodyEl.querySelector<HTMLElement>('#cp-group-sticker-popover-host');
    const stickerBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-group-sticker-picker');
    this.deps.getStickerController().mount(stickerHost, stickerBtn);
    stickerBtn?.addEventListener('click', () => {
      closeMention();
    });
  }

  private startCooldownWatcher(): void {
    if (this.signalCooldownTimer !== null) return;
    this.signalCooldownTimer = setInterval(() => {
      if (Date.now() >= this.signalCooldownUntil) {
        if (this.signalCooldownTimer !== null) {
          clearInterval(this.signalCooldownTimer);
          this.signalCooldownTimer = null;
        }
        this.syncCooldownUi();
      }
    }, 400);
  }

  private syncCooldownUi(): void {
    const onCooldown = Date.now() < this.signalCooldownUntil;
    document.querySelectorAll<HTMLButtonElement>('[data-group-signal]').forEach((btn) => {
      btn.disabled = onCooldown;
      btn.classList.toggle('is-cooldown', onCooldown);
    });
  }

  // =========================================================================
  // 3. Bottom Sheets: Create/Join & Settings Drawer
  // =========================================================================

  private bindGlobalKeys(): void {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.sheetKind !== 'none') {
        e.preventDefault();
        this.closeSheet();
      }
    });
  }

  private ensureBackdrop(): HTMLDivElement {
    if (this.backdropEl) return this.backdropEl;
    const backdrop = document.createElement('div');
    backdrop.id = 'cp-group-backdrop';
    backdrop.className = 'cp-group-backdrop hidden';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.closeSheet();
    });
    this.deps.shellEl.appendChild(backdrop);
    this.backdropEl = backdrop;
    return backdrop;
  }

  public openCreateJoinSheet(tab: CreateJoinTab = 'create'): void {
    this.ensureBackdrop();
    this.sheetKind = 'create-join';
    this.createJoinTab = tab;
    this.draftGroupName = '';
    this.selectedCreateIds.clear();
    this.joinCodeInput = '';
    this.joinError = null;
    this.joinSmartTip = null;
    this.sheetBusy = false;
    this.backdropEl?.classList.remove('hidden');
    this.renderSheet();
  }

  public openSettingsSheet(highlightInvite = false): void {
    if (!this.activeGroupId) return;
    this.ensureBackdrop();
    this.sheetKind = 'settings';
    this.highlightInviteCard = highlightInvite;
    this.editingGroupName = false;
    this.showAddFriendsInline = false;
    this.selectedAddMemberIds.clear();
    this.confirmKickPetId = null;
    this.confirmLeaveOpen = false;
    this.sheetBusy = false;
    this.backdropEl?.classList.remove('hidden');
    this.renderSheet();

    // Ensure fresh detail & active 6-char invite code when opened
    const gid = this.activeGroupId;
    void (async () => {
      const detailRes = await this.deps.api.getGroupDetail(gid);
      if (this.sheetKind !== 'settings' || this.activeGroupId !== gid) return;
      if (detailRes.ok && detailRes.data) {
        this.activeDetail = detailRes.data;
        this.indexMembers(detailRes.data.members);
        if (!detailRes.data.invite && detailRes.data.members.length < MAX_GROUP_MEMBERS) {
          const invRes = await this.deps.api.createOrRefreshInvite(gid, false);
          if (invRes.ok && invRes.data?.invite && this.activeDetail?.group.id === gid) {
            this.activeDetail.invite = invRes.data.invite;
          }
        }
        if (this.sheetKind === 'settings') this.renderSheet();
      }
    })();
  }

  private renderSheet(): void {
    if (!this.backdropEl || this.sheetKind === 'none') return;
    this.sheetAvatarScope.disposeAll();

    if (this.sheetKind === 'create-join') {
      this.backdropEl.setAttribute('aria-label', '建猫群或输暗号进群');
      this.backdropEl.innerHTML = this.renderCreateJoinSheetHtml();
      this.wireCreateJoinSheetEvents();
    } else {
      this.backdropEl.setAttribute('aria-label', '群成员与群设置');
      this.backdropEl.innerHTML = this.renderSettingsSheetHtml();
      this.wireSettingsSheetEvents();
    }

    this.sheetAvatarScope.hydrate(this.backdropEl, (ctx) => this.resolveAvatarOptions(ctx));
  }

  private renderCreateJoinSheetHtml(): string {
    const friends = this.deps.getFriends();
    const selCount = this.selectedCreateIds.size;

    const createPane = `
      <div class="cp-group-sheet-pane" id="cp-group-create-pane">
        <div class="cp-group-name-field">
          <input
            type="text"
            id="cp-group-create-name"
            class="cp-group-text-input"
            maxlength="24"
            placeholder="给猫群起个名（如：工位摸鱼小分队）"
            value="${escGroupHtml(this.draftGroupName)}"
          />
          <button type="button" class="cp-group-dice-btn" id="btn-group-name-dice" title="换个暖心灵感群名" aria-label="随机群名">${ATELIER_ICONS.dice}</button>
        </div>

        <div class="cp-group-field-head">
          <span>勾选工位搭子一起进群（已选 ${selCount} / ${MAX_GROUP_MEMBERS - 1}）</span>
        </div>

        ${
          friends.length === 0
            ? `<div class="cp-group-empty-pick">
                 ${renderCatPortraitSvg('calico', 44, 'red')}
                 <p>先邀 1 位工位搭子就能拉小群，也可以先输暗号进同事的群</p>
                 <div class="cp-group-empty-acts">
                   <button type="button" class="cp-btn" id="btn-create-go-add">去邀搭子</button>
                   <button type="button" class="cp-btn primary" id="btn-create-switch-join">切到输暗号进群</button>
                 </div>
               </div>`
            : `<div class="cp-group-pick-list" id="cp-group-pick-list">
                 ${friends
                   .map((f) => {
                     const checked = this.selectedCreateIds.has(f.id);
                     const breedMeta = getBreedMeta(f.breed);
                     const avatarHtml = this.renderMemberAvatarHtml(
                       { petId: f.id, breed: f.breed, skin: f.skin ?? null, accessories: f.accessories ?? {} },
                       28,
                     );
                     return `
                       <button type="button" class="cp-group-pick-row ${checked ? 'selected' : ''}" data-pick-friend="${escGroupHtml(f.id)}" role="checkbox" aria-checked="${checked}">
                         <span class="cp-group-check-circle ${checked ? 'checked' : ''}" aria-hidden="true">${checked ? CHECK_MARK_ICON : ''}</span>
                         ${avatarHtml}
                         <span class="cp-group-pick-name">${escGroupHtml(f.displayName)}</span>
                         <span class="cp-breed-pill">${escGroupHtml(breedMeta.name)}</span>
                       </button>`;
                   })
                   .join('')}
               </div>
               <button type="button" class="cp-btn primary cp-group-submit-btn" id="btn-submit-create-group" ${selCount === 0 || this.sheetBusy ? 'disabled' : ''}>
                 ${this.sheetBusy ? '正在拉猫入座…' : selCount > 0 ? `建群并进入（含我共 ${selCount + 1} 人）` : '请至少勾选 1 位搭子'}
               </button>`
        }
      </div>
    `;

    const cleanCode = this.joinCodeInput.toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, '').slice(0, 6);
    const joinPane = `
      <div class="cp-group-sheet-pane" id="cp-group-join-pane">
        <div class="cp-group-code-card">
          <span class="cp-group-code-hint">粘贴同事发来的 6 位群暗号或整段邀请话术</span>
          <input
            type="text"
            id="cp-group-join-code-input"
            class="cp-group-code-input"
            maxlength="6"
            autocomplete="off"
            spellcheck="false"
            placeholder="M8K4NP"
            value="${escGroupHtml(cleanCode)}"
          />
          <small class="cp-group-code-sub">免先加搭子 · 输入暗号直接进同一工位猫群</small>
        </div>

        ${this.joinSmartTip ? `<div class="cp-group-smart-tip" role="status">${escGroupHtml(this.joinSmartTip)}</div>` : ''}
        ${this.joinError ? `<div class="cp-group-inline-err" role="alert">${escGroupHtml(this.joinError)}</div>` : ''}

        <button type="button" class="cp-btn primary cp-group-submit-btn" id="btn-submit-join-code" ${cleanCode.length !== 6 || this.sheetBusy ? 'disabled' : ''}>
          ${this.sheetBusy ? '正在验证暗号…' : '验证暗号并进群'}
        </button>
      </div>
    `;

    return `
      <div class="cp-group-sheet" id="cp-group-create-join-sheet">
        <div class="cp-group-sheet-top">
          <div class="cp-group-seg" role="tablist">
            <button type="button" class="cp-group-seg-btn ${this.createJoinTab === 'create' ? 'active' : ''}" data-group-sheet-tab="create" role="tab" aria-selected="${this.createJoinTab === 'create'}">建新群</button>
            <button type="button" class="cp-group-seg-btn ${this.createJoinTab === 'join' ? 'active' : ''}" data-group-sheet-tab="join" role="tab" aria-selected="${this.createJoinTab === 'join'}">输暗号进群</button>
          </div>
          <button type="button" class="cp-group-close-btn" id="btn-group-sheet-close" aria-label="关闭">${ATELIER_ICONS.close}</button>
        </div>
        <div class="cp-group-sheet-body">
          ${this.createJoinTab === 'create' ? createPane : joinPane}
        </div>
      </div>
    `;
  }

  private wireCreateJoinSheetEvents(): void {
    if (!this.backdropEl) return;

    this.backdropEl.querySelector('#btn-group-sheet-close')?.addEventListener('click', () => this.closeSheet());
    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-group-sheet-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.groupSheetTab === 'join' ? 'join' : 'create';
        if (this.createJoinTab !== next) {
          this.createJoinTab = next;
          this.joinError = null;
          this.joinSmartTip = null;
          this.renderSheet();
        }
      });
    });

    const nameInput = this.backdropEl.querySelector<HTMLInputElement>('#cp-group-create-name');
    nameInput?.addEventListener('input', () => {
      this.draftGroupName = nameInput.value;
    });
    this.backdropEl.querySelector('#btn-group-name-dice')?.addEventListener('click', () => {
      this.draftGroupName = GROUP_NAME_SUGGESTIONS[this.suggestionCursor % GROUP_NAME_SUGGESTIONS.length];
      this.suggestionCursor += 1;
      if (nameInput) nameInput.value = this.draftGroupName;
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-pick-friend]').forEach((row) => {
      row.addEventListener('click', () => {
        const fid = row.dataset.pickFriend;
        if (!fid) return;
        if (this.selectedCreateIds.has(fid)) {
          this.selectedCreateIds.delete(fid);
        } else {
          if (this.selectedCreateIds.size >= MAX_GROUP_MEMBERS - 1) {
            this.deps.showToast(`最多只能勾选 ${MAX_GROUP_MEMBERS - 1} 位搭子哦`);
            return;
          }
          this.selectedCreateIds.add(fid);
        }
        this.renderSheet();
      });
    });

    this.backdropEl.querySelector('#btn-create-go-add')?.addEventListener('click', () => {
      this.closeSheet();
      this.deps.openAddFriendView();
    });
    this.backdropEl.querySelector('#btn-create-switch-join')?.addEventListener('click', () => {
      this.createJoinTab = 'join';
      this.renderSheet();
    });

    this.backdropEl.querySelector('#btn-submit-create-group')?.addEventListener('click', async () => {
      if (this.selectedCreateIds.size === 0 || this.sheetBusy) return;
      const friends = this.deps.getFriends();
      const chosen = friends
        .filter((f) => this.selectedCreateIds.has(f.id))
        .map((f) => ({
          petId: f.id,
          name: f.displayName || f.name,
          breed: f.breed || 'ragdoll',
          skin: f.skin ?? null,
          accessories: f.accessories ?? {},
        }));
      const finalName = this.draftGroupName.trim() || '工位摸鱼小分队';
      this.sheetBusy = true;
      this.renderSheet();

      const res = await this.deps.api.createGroup({
        name: finalName,
        members: chosen,
      });
      this.sheetBusy = false;

      if (!res.ok || !res.data?.group) {
        this.deps.showToast(res.message || '建群失败，请稍后重试', true);
        this.renderSheet();
        return;
      }

      const newGroupId = res.data.group.id;
      this.activeDetail = res.data;
      this.indexMembers(res.data.members);
      this.closeSheet();
      await this.refreshGroups();
      await this.openGroupRoom(newGroupId);
      this.deps.showToast('猫群建好啦！点右上「拉人」可复制 6 位群暗号');
    });

    const codeInput = this.backdropEl.querySelector<HTMLInputElement>('#cp-group-join-code-input');
    const joinBtn = this.backdropEl.querySelector<HTMLButtonElement>('#btn-submit-join-code');

    const applyJoinCodeValue = (rawVal: string, fromPaste: boolean) => {
      const extracted = extractGroupInviteCode(rawVal);
      if (extracted && (fromPaste || rawVal.trim().length > 6)) {
        this.joinCodeInput = extracted;
        this.joinSmartTip = '已自动识别 6 位群暗号';
        this.joinError = null;
        this.renderSheet();
        return;
      }
      const cleaned = rawVal.toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, '').slice(0, 6);
      this.joinCodeInput = cleaned;
      this.joinError = null;
      this.joinSmartTip = null;
      if (codeInput && codeInput.value !== cleaned) {
        codeInput.value = cleaned;
      }
      if (joinBtn) joinBtn.disabled = cleaned.length !== 6 || this.sheetBusy;
    };

    codeInput?.addEventListener('paste', (ev) => {
      const pasted = ev.clipboardData?.getData('text') || '';
      if (pasted) {
        ev.preventDefault();
        applyJoinCodeValue(pasted, true);
      }
    });
    codeInput?.addEventListener('input', () => {
      applyJoinCodeValue(codeInput.value, false);
    });
    codeInput?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && this.joinCodeInput.length === 6 && !this.sheetBusy) {
        ev.preventDefault();
        void this.submitJoinByCode();
      }
    });

    joinBtn?.addEventListener('click', () => {
      void this.submitJoinByCode();
    });
  }

  private async submitJoinByCode(): Promise<void> {
    const code = this.joinCodeInput.toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, '').slice(0, 6);
    if (code.length !== 6 || this.sheetBusy) return;
    this.sheetBusy = true;
    this.joinError = null;
    this.renderSheet();

    const res = await this.deps.api.joinByCode(code);
    this.sheetBusy = false;

    if (!res.ok || !res.data?.group) {
      if (res.code === 'group_full') {
        this.joinError = '这个小群已经满 20 只猫啦';
      } else if (res.code === 'rate_limited' || res.status === 429) {
        this.joinError = '输入次数太多啦，稍等 1 分钟再试试';
      } else {
        this.joinError = res.message || '这个群暗号不存在或已过期，请让群友重新复制一个';
      }
      this.renderSheet();
      return;
    }

    const gid = res.data.group.id;
    const already = Boolean(res.data.alreadyMember);
    this.closeSheet();
    await this.refreshGroups();
    await this.openGroupRoom(gid);
    this.deps.showToast(already ? '你已经在这个群里啦' : `欢迎加入「${res.data.group.name}」`);
  }

  private renderSettingsSheetHtml(): string {
    const detail = this.activeDetail;
    if (!detail) {
      return `
        <div class="cp-group-sheet cp-group-settings-sheet">
          <div class="cp-group-sheet-top">
            <strong class="cp-group-settings-title">群成员与群设置</strong>
            <button type="button" class="cp-group-close-btn" id="btn-group-sheet-close" aria-label="关闭">${ATELIER_ICONS.close}</button>
          </div>
          <div class="cp-group-sheet-body"><div class="cp-msg event">正在同步猫群资料…</div></div>
        </div>
      `;
    }

    const { group, members, invite } = detail;
    const myPetId = this.deps.getMyPetId();
    const isOwner = group.myRole === 'owner' || group.ownerPetId === myPetId;
    const isFull = members.length >= MAX_GROUP_MEMBERS;
    const friends = this.deps.getFriends();
    const friendIdSet = new Set(friends.map((f) => f.id));
    const memberIdSet = new Set(members.map((m) => m.petId));
    const unjoinedFriends = friends.filter((f) => !memberIdSet.has(f.id));

    const inviteCardHtml = isFull
      ? `<div class="cp-group-code-card is-full">
           <span class="cp-group-code-hint">6 位群暗号邀人</span>
           <p class="cp-group-code-full-tip">群内已满 ${MAX_GROUP_MEMBERS} 只猫啦</p>
         </div>`
      : `<div class="cp-group-code-card ${this.highlightInviteCard ? 'is-highlighted' : ''}" id="cp-group-invite-card">
           <div class="cp-group-code-top">
             <span class="cp-group-code-hint">6 位群暗号 · 拉同事直进群</span>
             <span class="cp-group-code-ttl">${invite ? escGroupHtml(formatRemainingInviteTime(invite.expiresAt)) : '24 小时有效'}</span>
           </div>
           <div class="cp-group-code-display" id="cp-group-invite-code-val">${invite ? escGroupHtml(formatInviteCodeDisplay(invite.code)) : '生成中…'}</div>
           <div class="cp-group-code-actions">
             <button type="button" class="cp-btn primary" id="btn-copy-group-invite" style="flex:1;" ${!invite ? 'disabled' : ''}>复制暗号和话术</button>
             <button type="button" class="cp-btn" id="btn-refresh-group-invite" ${this.sheetBusy ? 'disabled' : ''}>换一个</button>
           </div>
         </div>`;

    const leaveConfirmText =
      members.length <= 1
        ? '群里只剩你啦，退出后本群将自动解散，确定退出吗？'
        : isOwner
          ? '你是群主，退出后群主将自动顺延给最早入群的搭子，确定退出吗？'
          : '退出后不再接收本群消息，确定退出吗？';

    return `
      <div class="cp-group-sheet cp-group-settings-sheet" id="cp-group-settings-sheet">
        <div class="cp-group-sheet-top">
          <strong class="cp-group-settings-title">群成员与群设置</strong>
          <button type="button" class="cp-group-close-btn" id="btn-group-sheet-close" aria-label="关闭">${ATELIER_ICONS.close}</button>
        </div>

        <div class="cp-group-sheet-body cp-group-settings-body">
          ${inviteCardHtml}

          <div class="cp-card cp-group-pref-card">
            <div class="cp-group-pref-row">
              <span class="cp-group-pref-label">群名称</span>
              ${
                this.editingGroupName
                  ? `<div class="cp-remark-inline">
                       <input class="cp-remark-input" id="cp-group-rename-input" value="${escGroupHtml(this.draftEditName)}" maxlength="24" />
                       <button type="button" class="cp-remark-save" id="btn-group-rename-save">保存</button>
                     </div>`
                  : `<div class="cp-group-pref-val">
                       <strong>${escGroupHtml(group.name)}</strong>
                       ${isOwner ? `<button type="button" class="cp-remark-btn" id="btn-group-rename-edit" title="修改群名称">${ATELIER_ICONS.pencil}</button>` : ''}
                     </div>`
              }
            </div>
            <div class="cp-group-pref-divider"></div>
            <div class="cp-group-pref-row">
              <div class="cp-group-mute-copy">
                <span class="cp-group-pref-label">单群消息免打扰</span>
                <small>不弹桌面提示 · 不计入搭子未读数</small>
              </div>
              <button type="button" class="cp-switch ${group.muted ? 'on' : ''}" id="btn-group-mute-toggle" role="switch" aria-checked="${group.muted}" aria-label="单群消息免打扰"></button>
            </div>
          </div>

          <div class="cp-card cp-group-members-card">
            <div class="cp-group-members-head">
              <span>成员 · ${members.length} / ${MAX_GROUP_MEMBERS}</span>
              ${
                !isFull
                  ? `<button type="button" class="cp-link-btn" id="btn-toggle-add-friends">${this.showAddFriendsInline ? '收起' : '+ 拉已有搭子'}</button>`
                  : ''
              }
            </div>

            ${
              this.showAddFriendsInline
                ? `<div class="cp-group-inline-add" id="cp-group-inline-add">
                     ${
                       unjoinedFriends.length === 0
                         ? `<p class="cp-group-inline-empty">已有搭子都在群里啦，用上方群暗号拉新同事吧</p>`
                         : `<div class="cp-group-inline-pick-list">
                              ${unjoinedFriends
                                .map((f) => {
                                  const checked = this.selectedAddMemberIds.has(f.id);
                                  const av = this.renderMemberAvatarHtml(
                                    { petId: f.id, breed: f.breed, skin: f.skin ?? null, accessories: f.accessories ?? {} },
                                    24,
                                  );
                                  return `
                                    <button type="button" class="cp-group-pick-row compact ${checked ? 'selected' : ''}" data-add-member-pick="${escGroupHtml(f.id)}">
                                      <span class="cp-group-check-circle ${checked ? 'checked' : ''}">${checked ? CHECK_MARK_ICON : ''}</span>
                                      ${av}
                                      <span class="cp-group-pick-name">${escGroupHtml(f.displayName)}</span>
                                    </button>`;
                                })
                                .join('')}
                            </div>
                            <button type="button" class="cp-btn primary" id="btn-confirm-add-members" style="width:100%;padding:6px 10px;font-size:11.5px;" ${this.selectedAddMemberIds.size === 0 || this.sheetBusy ? 'disabled' : ''}>确认拉入（${this.selectedAddMemberIds.size} 位）</button>`
                     }
                   </div>`
                : ''
            }

            <div class="cp-group-member-list">
              ${members
                .map((m) => {
                  const isMe = m.petId === myPetId;
                  const isMemberOwner = m.role === 'owner' || m.petId === group.ownerPetId;
                  const isFriend = isMe || friendIdSet.has(m.petId);
                  const alreadyReq = this.requestedFriendIds.has(m.petId);
                  const kickingThis = this.confirmKickPetId === m.petId;
                  const editingAlias = !isMe && this.editingMemberAliasPetId === m.petId;
                  const displayName = isMe ? m.name : this.resolveMemberName(m.petId, m.name);
                  const alias = isMe ? '' : this.getMemberAlias(m.petId);
                  const hasAlias = Boolean(alias && alias !== m.name);
                  const canEditAlias = !isMe && Boolean(this.deps.setMemberAlias);
                  const av = this.renderMemberAvatarHtml(m, 28);
                  return `
                    <div class="cp-group-member-wrap">
                      <div class="cp-group-member-row">
                        <div class="cp-group-member-left">
                          <span class="cp-group-member-av">
                            ${av}
                            <span class="cp-online-dot ${m.online ? '' : 'offline'}"></span>
                          </span>
                          ${
                            editingAlias
                              ? `<div class="cp-remark-inline">
                                   <input class="cp-remark-input" id="group-member-alias-input-${escGroupHtml(m.petId)}" value="${escGroupHtml(alias || m.name)}" maxlength="14" placeholder="输入备注（留空恢复原昵称）" />
                                   <button type="button" class="cp-remark-save" data-save-group-alias="${escGroupHtml(m.petId)}">保存</button>
                                 </div>`
                              : `<div class="cp-group-member-meta">
                                   <div class="cp-group-member-name-row">
                                     <span class="cp-group-member-name" title="${escGroupHtml(hasAlias ? `${displayName}（原昵称：${m.name}）` : displayName)}">${escGroupHtml(displayName)}</span>
                                     ${canEditAlias ? `<button type="button" class="cp-remark-btn" data-edit-group-alias="${escGroupHtml(m.petId)}" title="修改备注（仅自己可见）">${ATELIER_ICONS.pencil}</button>` : ''}
                                     ${isMe ? `<span class="cp-group-me-tag">(我)</span>` : ''}
                                     ${isMemberOwner ? `<span class="cp-group-owner-pill">群主</span>` : ''}
                                   </div>
                                   ${hasAlias ? `<span class="cp-group-member-raw-name">原昵称「${escGroupHtml(m.name)}」</span>` : ''}
                                 </div>`
                          }
                        </div>
                        <div class="cp-group-member-acts">
                          ${
                            !isFriend
                              ? `<button type="button" class="cp-group-add-buddy-btn ${alreadyReq ? 'sent' : ''}" data-add-buddy="${escGroupHtml(m.petId)}" ${alreadyReq ? 'disabled' : ''}>${alreadyReq ? '已申请' : '+ 加搭子'}</button>`
                              : ''
                          }
                          ${
                            isOwner && !isMe
                              ? `<button type="button" class="cp-group-kick-btn" data-kick-member="${escGroupHtml(m.petId)}">移出</button>`
                              : ''
                          }
                        </div>
                      </div>
                      ${
                        kickingThis
                          ? `<div class="cp-group-inline-confirm" data-kick-confirm="${escGroupHtml(m.petId)}">
                               <span>移出「${escGroupHtml(m.name)}」？</span>
                               <div class="cp-group-confirm-btns">
                                 <button type="button" class="cp-btn" id="btn-cancel-kick">取消</button>
                                 <button type="button" class="cp-btn danger" id="btn-confirm-kick">确认</button>
                               </div>
                             </div>`
                          : ''
                      }
                    </div>`;
                })
                .join('')}
            </div>
          </div>

          <div class="cp-group-leave-zone">
            ${
              this.confirmLeaveOpen
                ? `<div class="cp-group-inline-confirm is-leave" id="cp-group-leave-confirm">
                     <span>${escGroupHtml(leaveConfirmText)}</span>
                     <div class="cp-group-confirm-btns">
                       <button type="button" class="cp-btn" id="btn-cancel-leave">取消</button>
                       <button type="button" class="cp-btn danger" id="btn-confirm-leave" ${this.sheetBusy ? 'disabled' : ''}>确认退出</button>
                     </div>
                   </div>`
                : `<button type="button" class="cp-btn cp-group-leave-btn" id="btn-open-leave-confirm">退出群聊</button>`
            }
          </div>
        </div>
      </div>
    `;
  }

  private wireSettingsSheetEvents(): void {
    if (!this.backdropEl || !this.activeDetail) return;
    const gid = this.activeDetail.group.id;

    this.backdropEl.querySelector('#btn-group-sheet-close')?.addEventListener('click', () => this.closeSheet());

    this.backdropEl.querySelector('#btn-copy-group-invite')?.addEventListener('click', async () => {
      const inv = this.activeDetail?.invite;
      if (!inv) return;
      const text = formatGroupInviteCopyText(this.activeDetail?.group.name || '工位猫群', inv.code);
      const ok = await copyTextSafe(text);
      this.deps.showToast(ok ? `已复制群暗号「${inv.code}」和邀请话术` : `群暗号：${inv.code}`);
    });

    this.backdropEl.querySelector('#btn-refresh-group-invite')?.addEventListener('click', async () => {
      if (this.sheetBusy) return;
      this.sheetBusy = true;
      this.renderSheet();
      const res = await this.deps.api.createOrRefreshInvite(gid, true);
      this.sheetBusy = false;
      if (res.ok && res.data?.invite && this.activeDetail?.group.id === gid) {
        this.activeDetail.invite = res.data.invite;
        this.deps.showToast(`已生成新群暗号「${res.data.invite.code}」，旧暗号已失效`);
      } else {
        this.deps.showToast(res.message || '刷新群暗号失败', true);
      }
      this.renderSheet();
    });

    this.backdropEl.querySelector('#btn-group-rename-edit')?.addEventListener('click', () => {
      this.editingGroupName = true;
      this.draftEditName = this.activeDetail?.group.name || '';
      this.renderSheet();
      const inp = this.backdropEl?.querySelector<HTMLInputElement>('#cp-group-rename-input');
      inp?.focus();
      inp?.select();
    });

    const commitRename = async () => {
      const inp = this.backdropEl?.querySelector<HTMLInputElement>('#cp-group-rename-input');
      const next = (inp?.value || '').trim();
      if (!next || next.length > 24) {
        this.deps.showToast('群名需要 1～24 个字哦', true);
        return;
      }
      this.editingGroupName = false;
      const res = await this.deps.api.updateGroup(gid, { name: next });
      if (res.ok && res.data?.group && this.activeDetail?.group.id === gid) {
        this.activeDetail.group = res.data.group;
        this.activeDetail.members = res.data.members;
        this.deps.showToast(`群名已改为「${next}」`);
        await this.refreshGroups();
      } else {
        this.deps.showToast(res.message || '改名失败', true);
      }
      if (this.sheetKind === 'settings') this.renderSheet();
    };

    this.backdropEl.querySelector('#btn-group-rename-save')?.addEventListener('click', () => {
      void commitRename();
    });
    this.backdropEl.querySelector<HTMLInputElement>('#cp-group-rename-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void commitRename();
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.editingGroupName = false;
        this.renderSheet();
      }
    });

    this.backdropEl.querySelector('#btn-group-mute-toggle')?.addEventListener('click', async () => {
      if (!this.activeDetail) return;
      const nextMuted = !this.activeDetail.group.muted;
      this.activeDetail.group.muted = nextMuted;
      const found = this.groups.find((g) => g.id === gid);
      if (found) found.muted = nextMuted;
      this.renderSheet();
      this.deps.onStateChanged();

      const res = await this.deps.api.updateGroup(gid, { muted: nextMuted });
      if (!res.ok) {
        this.activeDetail.group.muted = !nextMuted;
        if (found) found.muted = !nextMuted;
        this.deps.showToast(res.message || '切换免打扰失败', true);
        this.renderSheet();
        this.deps.onStateChanged();
      } else {
        this.deps.showToast(nextMuted ? '本群已开启免打扰，不再弹桌面提示与红点' : '已恢复本群消息提醒');
      }
    });

    this.backdropEl.querySelector('#btn-toggle-add-friends')?.addEventListener('click', () => {
      this.showAddFriendsInline = !this.showAddFriendsInline;
      this.selectedAddMemberIds.clear();
      this.renderSheet();
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-add-member-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.addMemberPick;
        if (!fid) return;
        if (this.selectedAddMemberIds.has(fid)) {
          this.selectedAddMemberIds.delete(fid);
        } else {
          const curCount = this.activeDetail?.members.length || 0;
          if (curCount + this.selectedAddMemberIds.size >= MAX_GROUP_MEMBERS) {
            this.deps.showToast(`群内最多 ${MAX_GROUP_MEMBERS} 只猫啦`);
            return;
          }
          this.selectedAddMemberIds.add(fid);
        }
        this.renderSheet();
      });
    });

    this.backdropEl.querySelector('#btn-confirm-add-members')?.addEventListener('click', async () => {
      if (this.selectedAddMemberIds.size === 0 || this.sheetBusy) return;
      const friends = this.deps.getFriends();
      const chosen = friends
        .filter((f) => this.selectedAddMemberIds.has(f.id))
        .map((f) => ({ petId: f.id, name: f.displayName || f.name, breed: f.breed || 'ragdoll' }));
      this.sheetBusy = true;
      this.renderSheet();
      const res = await this.deps.api.addMembers(gid, chosen);
      this.sheetBusy = false;
      if (res.ok && res.data) {
        if (this.activeDetail?.group.id === gid) {
          this.activeDetail.group = res.data.group;
          this.activeDetail.members = res.data.members;
          this.indexMembers(res.data.members);
        }
        this.showAddFriendsInline = false;
        this.selectedAddMemberIds.clear();
        this.deps.showToast(`已拉 ${res.data.added.length} 位搭子进群`);
        await this.refreshGroups();
      } else {
        this.deps.showToast(res.message || '拉人进群失败', true);
      }
      if (this.sheetKind === 'settings') this.renderSheet();
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-edit-group-alias]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const pid = btn.dataset.editGroupAlias || null;
        this.editingMemberAliasPetId = pid;
        this.renderSheet();
        if (pid) {
          const inp = this.backdropEl?.querySelector<HTMLInputElement>(`#group-member-alias-input-${CSS.escape(pid)}`);
          inp?.focus();
          inp?.select();
        }
      });
    });

    const commitGroupMemberAlias = (pid: string) => {
      const inp = this.backdropEl?.querySelector<HTMLInputElement>(`#group-member-alias-input-${CSS.escape(pid)}`);
      const nextVal = (inp?.value || '').trim();
      this.deps.setMemberAlias?.(pid, nextVal);
      this.editingMemberAliasPetId = null;
      this.deps.showToast(nextVal ? `备注已更新为「${nextVal}」` : '已恢复原昵称');
      this.renderSheet();
      this.deps.onStateChanged();
    };

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-save-group-alias]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const pid = btn.dataset.saveGroupAlias;
        if (pid) commitGroupMemberAlias(pid);
      });
    });

    this.backdropEl.querySelectorAll<HTMLInputElement>('[id^="group-member-alias-input-"]').forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const pid = inp.id.replace('group-member-alias-input-', '');
          if (pid) commitGroupMemberAlias(pid);
        }
        if (e.key === 'Escape') {
          e.stopPropagation();
          this.editingMemberAliasPetId = null;
          this.renderSheet();
        }
      });
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-add-buddy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.dataset.addBuddy;
        if (!pid || this.requestedFriendIds.has(pid)) return;
        const ok = await this.deps.sendFriendRequest(pid);
        if (ok) {
          this.requestedFriendIds.add(pid);
          this.deps.showToast('已发送工位搭子申请');
          this.renderSheet();
        }
      });
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-kick-member]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.kickMember || null;
        this.confirmKickPetId = this.confirmKickPetId === pid ? null : pid;
        this.confirmLeaveOpen = false;
        this.renderSheet();
      });
    });

    this.backdropEl.querySelector('#btn-cancel-kick')?.addEventListener('click', () => {
      this.confirmKickPetId = null;
      this.renderSheet();
    });
    this.backdropEl.querySelector('#btn-confirm-kick')?.addEventListener('click', async () => {
      const targetPid = this.confirmKickPetId;
      if (!targetPid || this.sheetBusy) return;
      this.sheetBusy = true;
      const res = await this.deps.api.removeMember(gid, targetPid);
      this.sheetBusy = false;
      this.confirmKickPetId = null;
      if (res.ok) {
        const detailRes = await this.deps.api.getGroupDetail(gid);
        if (detailRes.ok && detailRes.data) {
          this.activeDetail = detailRes.data;
          this.indexMembers(detailRes.data.members);
        }
        this.deps.showToast('已移出该成员');
        await this.refreshGroups();
      } else {
        this.deps.showToast(res.message || '移出失败', true);
      }
      if (this.sheetKind === 'settings') this.renderSheet();
    });

    this.backdropEl.querySelector('#btn-open-leave-confirm')?.addEventListener('click', () => {
      this.confirmLeaveOpen = true;
      this.confirmKickPetId = null;
      this.renderSheet();
    });
    this.backdropEl.querySelector('#btn-cancel-leave')?.addEventListener('click', () => {
      this.confirmLeaveOpen = false;
      this.renderSheet();
    });
    this.backdropEl.querySelector('#btn-confirm-leave')?.addEventListener('click', async () => {
      const myPetId = this.deps.getMyPetId();
      if (!myPetId || this.sheetBusy) return;
      this.sheetBusy = true;
      this.renderSheet();
      const res = await this.deps.api.removeMember(gid, myPetId);
      this.sheetBusy = false;
      if (!res.ok) {
        this.deps.showToast(res.message || '退出群聊失败', true);
        this.renderSheet();
        return;
      }
      this.closeSheet();
      this.activeGroupId = null;
      this.activeDetail = null;
      this.activeMessages = [];
      await this.refreshGroups();
      this.deps.goBackToFriendsView();
      this.deps.showToast(res.data?.dissolved ? '已退出并解散该猫群' : '已退出群聊');
    });
  }

  /**
   * Exposes read-only diagnostics & QA hooks without leaking internals.
   */
  public getDiagnostics(): {
    groupCount: number;
    activeGroupId: string | null;
    sheetKind: SheetKind;
    sheetAvatarCount: number;
    mentionAvatarCount: number;
  } {
    return {
      groupCount: this.groups.length,
      activeGroupId: this.activeGroupId,
      sheetKind: this.sheetKind,
      sheetAvatarCount: this.sheetAvatarScope.count,
      mentionAvatarCount: this.mentionAvatarScope.count,
    };
  }
}
