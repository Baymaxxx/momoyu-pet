import { icon } from '../ui/icons';
import {
  insertNewlineAtCaret,
  isImeComposingKey,
  isModEnterNewline,
  isPlainEnterSend,
  resetComposerAfterSend,
} from './chatComposer';
import {
  CHAT_IMAGE_PREFIX,
  compressClipboardImageBlob,
  decodeChatImageMessage,
  encodeGroupImageWireText,
  extractClipboardImageFile,
  formatByteSize,
  formatChatImageSummary,
  getLocalChatImageAttachment,
  GROUP_IMAGE_LOCAL_NOTICE,
  openChatImageLightbox,
  renderPendingImagePreviewHtml,
  resolveHiResPreview,
  saveLocalChatImageAttachment,
  type PendingPastedImage,
} from './chatPasteImage';
import {
  makeReactionMessageKey,
  renderReactionPillsHtml,
  renderReactionTriggerHtml,
  wireChatReactionsContainer,
} from './chatReactions';
import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';
import { chatDisplayName, type ChatAppearance } from '../imSkinMeta';
import { getStickerById, type StickerCatalogEntry } from '../stickers/stickerCatalog';
import type { CompanionStickerController } from '../stickers/stickerPanelUI';
import { getBreedMeta, renderCatPortraitSvg } from './catIcons';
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
  icon: 'coffee' | 'fish' | 'paw';
}> = [
  { key: 'take_break', label: '喊大家歇会', icon: 'coffee' },
  { key: 'scatter_fish', label: '撒一把小鱼干', icon: 'fish' },
  { key: 'highfive_cheer', label: '碰爪加油', icon: 'paw' },
];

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
  return `${m.senderName}：${formatChatImageSummary(m.body)}`;
}

type MentionMember = Pick<GroupMember, 'petId' | 'name'>;
type MemberNameResolver = (petId: string, fallbackName: string) => string;

// Display and submission must agree on full names, including names with spaces or shared prefixes.
function mapMentions(
  text: string,
  members: readonly MentionMember[],
  resolve: MemberNameResolver | undefined,
  render: (member: MentionMember, display: string) => string,
  plain: (chunk: string) => string = value => value,
): string {
  if (!text.includes('@')) return plain(text);
  const names = new Map<string, { member: MentionMember; display: string }>();
  for (const member of members) {
    const raw = member.name.trim();
    const display = resolve?.(member.petId, raw).trim() || raw;
    const entry = { member, display };
    if (raw) names.set(raw, entry);
    if (display) names.set(display, entry);
  }
  if (!names.size) return plain(text);
  const parts = [...names.keys()].sort((a, b) => b.length - a.length)
    .map(name => name.replace(/[.*+?^$()|{}\[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`@(${parts.join('|')})(?=$|\\s|[，。！？,.!?:：;；、])`, 'g');
  let out = '';
  let end = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    const { member, display } = names.get(match[1])!;
    out += plain(text.slice(end, match.index)) + render(member, display);
    end = pattern.lastIndex;
  }
  return out + plain(text.slice(end));
}

export function renderMentionHighlightedText(
  rawText: string,
  members: readonly MentionMember[],
  resolveDisplayName?: MemberNameResolver,
): string {
  return mapMentions(
    String(rawText ?? ''), members, resolveDisplayName,
    (_, display) => `<span class="cp-mention-tag">@${escGroupHtml(display)}</span>`,
    escGroupHtml,
  ).replace(/\n/g, '<br/>');
}

// Remarks and work-mode aliases stay on this device. Send the member's actual group name and ID.
function prepareGroupMessage(
  text: string,
  members: readonly MentionMember[],
  myPetId: string,
  resolveDisplayName?: MemberNameResolver,
) {
  const found = new Set<string>();
  const body = mapMentions(text, members, resolveDisplayName, member => {
    if (member.petId && member.petId !== myPetId) found.add(member.petId);
    return `@${member.name}`;
  });
  return { body, mentions: [...found] };
}

export function extractMentionedPetIdsFromText(
  text: string,
  members: readonly MentionMember[],
  myPetId: string,
  resolveDisplayName?: MemberNameResolver,
): string[] {
  return prepareGroupMessage(text, members, myPetId, resolveDisplayName).mentions;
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
  getChatAppearance?: () => ChatAppearance;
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
  private readonly drafts = new Map<string, { text: string; masked: boolean }>();
  private readonly pendingImages = new Map<string, PendingPastedImage>();
  private openRequest = 0;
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

  public setPendingImage(groupId: string, img: PendingPastedImage | null): void {
    if (!groupId) return;
    if (img) this.pendingImages.set(groupId, img);
    else this.pendingImages.delete(groupId);
    if (this.activeGroupId === groupId) {
      this.deps.onStateChanged();
    }
  }

  public getActiveDetail(): GroupDetail | null {
    return this.activeDetail;
  }

  public getSignalCooldownLeftSec(): number {
    return Math.max(0, Math.ceil((this.signalCooldownUntil - Date.now()) / 1000));
  }

  public async sendSignal(signalKey: GroupSignalKey): Promise<void> {
    if (!this.activeGroupId) return;
    if (Date.now() < this.signalCooldownUntil) {
      const left = this.getSignalCooldownLeftSec();
      this.deps.showToast(`操作频繁，请 ${left} 秒后再试`);
      return;
    }
    this.signalCooldownUntil = Date.now() + SIGNAL_COOLDOWN_MS;
    this.startCooldownWatcher();
    this.syncCooldownUi();

    const groupId = this.activeGroupId;
    const res = await this.deps.api.sendSignal(groupId, signalKey);
    if (this.activeGroupId !== groupId) return;
    if (!res.ok || !res.data?.message) {
      this.deps.showToast(res.message || '发送信号失败', true);
      return;
    }
    const msg = res.data.message;
    if (!this.activeMessages.some((m) => m.id === msg.id)) {
      this.activeMessages.push(msg);
    }
    this.deps.onStateChanged();
    void this.refreshGroups();
  }

  private get maskNames(): boolean {
    const appearance = this.deps.getChatAppearance?.();
    return !!appearance?.maskNames && appearance.style !== 'regular';
  }

  private resolveUiMemberName(petId: string, fallbackName: string): string {
    const base = this.resolveMemberName(petId, fallbackName);
    return chatDisplayName(petId || fallbackName, base, 'dm', this.maskNames);
  }

  public getDisplayName(group: Pick<GroupSummary, 'id' | 'name'>): string {
    return chatDisplayName(group.id, group.name, 'group', this.maskNames);
  }

  public getMessagePreview(group: GroupSummary): string {
    const message = group.lastMessage;
    if (!message) return '暂无消息';
    if (message.kind === 'system') return this.maskNames ? '群动态' : formatGroupMessagePreview(group);
    const senderName = this.resolveUiMemberName(message.senderPetId, message.senderName);
    if (message.kind === 'signal') return this.getSignalText(message);
    // Group summaries include only a subset of members. Don't expose names in unresolvable mentions.
    const body = this.maskNames && message.kind === 'text' && message.body.includes('@')
      ? '提及了群成员'
      : message.body;
    return formatGroupMessagePreview({ ...group, lastMessage: { ...message, senderName, body } });
  }

  private getSignalText(message: GroupMessage): string {
    const sender = this.resolveUiMemberName(message.senderPetId, message.senderName);
    const action = GROUP_SIGNAL_ITEMS.find(item => item.key === message.signalKey);
    return this.maskNames || !message.body
      ? `${sender} · ${action?.label || '发来群互动'}`
      : message.body;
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
        framing: 'portrait',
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
      framing: 'portrait',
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
    for (const id of this.drafts.keys()) {
      if (id !== this.activeGroupId && !this.groups.some(group => group.id === id)) this.drafts.delete(id);
    }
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
              groupName: this.getDisplayName({ id: ev.groupId, name: ev.groupName || targetGroup?.name || '工位猫群' }),
              senderName: this.resolveUiMemberName(msg.senderPetId, msg.senderName),
              signalKey: msg.signalKey,
              summaryText: this.getSignalText(msg),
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
        if ((ev.type === 'member_removed' || ev.type === 'member_left') && ev.petId === myPetId) {
          this.drafts.delete(ev.groupId);
          this.pendingImages.delete(ev.groupId);
          if (this.activeGroupId === ev.groupId) activeGroupDissolved = true;
        } else if (this.activeGroupId === ev.groupId) {
          needRefreshActiveDetail = true;
        }
      } else if (ev.type === 'group_dissolved') {
        needRefreshList = true;
        this.drafts.delete(ev.groupId);
        this.pendingImages.delete(ev.groupId);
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
      const groupId = this.activeGroupId;
      const [detailRes, msgRes] = await Promise.all([
        this.deps.api.getGroupDetail(this.activeGroupId),
        this.deps.isActiveGroupRoom()
          ? this.deps.api.listMessages(this.activeGroupId, { limit: 40 })
          : Promise.resolve(null),
      ]);
      if (this.activeGroupId === groupId && detailRes.ok && detailRes.data) {
        this.activeDetail = detailRes.data;
        this.indexMembers(detailRes.data.members);
      }
      if (this.activeGroupId === groupId && msgRes?.ok && msgRes.data) {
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
    const request = ++this.openRequest;
    if (this.activeGroupId !== groupId) {
      this.deps.getStickerController().close();
      this.closeSheet();
      this.activeDetail = null;
      this.activeMessages = [];
      this.freshStickerIds.clear();
      this.loadingOlder = false;
      this.hasMoreMessages = false;
      this.activeGroupId = groupId;
    }
    this.disposeMentionPopover();
    this.deps.openGroupRoomView();

    const [detailRes, msgRes] = await Promise.all([
      this.deps.api.getGroupDetail(groupId),
      this.deps.api.listMessages(groupId, { limit: 40 }),
    ]);

    if (this.openRequest !== request || this.activeGroupId !== groupId || !this.deps.isActiveGroupRoom()) return;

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
    const groupId = this.activeGroupId;
    const res = await this.deps.api.sendStickerMessage(groupId, sticker.id, sticker.label);
    if (this.activeGroupId !== groupId) return;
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

  public renderFriendsGroupsSectionHtml(): string {
    if (this.groups.length === 0) return '';
    return `
      <div class="cp-sec-head cp-group-sec-head">
        <h2 class="cp-section-title">群聊</h2>
      </div>
      <div class="cp-group-list" id="cp-group-list">
        ${this.groups.map((g) => this.renderGroupCardHtml(g)).join('')}
      </div>
    `;
  }

  public renderInlineCreateGroupButtonHtml(): string {
    return `<button type="button" class="cp-link-btn" id="btn-open-create-group">${icon('friends',16)}建群 / 加群</button>`;
  }

  public renderEmptyJoinByCodeButtonHtml(): string {
    if (this.groups.length > 0) return '';
    return `<button type="button" class="cp-link-btn" id="btn-empty-join-group-code">用群暗号加入</button>`;
  }

  private renderGroupCardHtml(g: GroupSummary): string {
    const timeLabel = formatGroupTime(g.lastMessageAt || g.createdAt);
    const preview = this.getMessagePreview(g);
    const unreadText = g.unreadCount > 99 ? '99+' : String(g.unreadCount);

    let metaBottomHtml = `<span class="cp-group-chevron" aria-hidden="true">${icon('next', 14)}</span>`;
    if (g.unreadCount > 0 && !g.muted) {
      metaBottomHtml = `<span class="cp-tab-dot cp-group-unread-dot">${escGroupHtml(unreadText)}</span>`;
    } else if (g.unreadCount > 0 && g.muted) {
      metaBottomHtml = `<span class="cp-group-muted-dot" title="免打扰未读消息"></span>`;
    }

    return `
      <div class="cp-group-card" data-group-card="${escGroupHtml(g.id)}" role="button" tabindex="0">
        ${renderGroupAvatarPlaceholderHtml(g, 42)}
        <div class="cp-group-card-mid">
          <div class="cp-group-name-row">
            <span class="cp-group-name">${escGroupHtml(this.getDisplayName(g))}</span>
            <span class="cp-group-count-pill">${g.memberCount}人</span>
            ${g.muted ? `<span class="cp-group-mute-ic" title="本群已免打扰" aria-label="本群已免打扰">${icon('bellOff', 14)}</span>` : ''}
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
    const groupId = this.activeGroupId || detail?.group.id || summaryFallback?.id || 'group';
    const rawGroupName = detail?.group.name || summaryFallback?.name || '工位猫群';
    const memberCount = detail?.group.memberCount ?? summaryFallback?.memberCount ?? 0;
    const isMuted = Boolean(detail?.group.muted ?? summaryFallback?.muted);
    const members = detail?.members ?? summaryFallback?.previewMembers ?? [];
    const myPetId = this.deps.getMyPetId();
    const onCooldown = this.getSignalCooldownLeftSec() > 0;
    const displayGroupName = this.getDisplayName({ id: groupId, name: rawGroupName });
    const showMentions = members.some(member => member.petId !== myPetId);
    const saved = detail ? this.drafts.get(groupId) : undefined;
    const draft = saved && saved.masked !== this.maskNames
      ? mapMentions(
          saved.text, members,
          (id, name) => chatDisplayName(id, this.resolveMemberName(id, name), 'dm', saved.masked),
          member => `@${this.resolveUiMemberName(member.petId, member.name)}`,
        )
      : saved?.text || '';
    const title = escGroupHtml(displayGroupName);
    const lastBox = bodyEl.querySelector<HTMLElement>('#cp-group-chat-box');
    const sameRoom = lastBox?.dataset.groupId === groupId;
    const oldInput = sameRoom ? bodyEl.querySelector<HTMLTextAreaElement>('#cp-group-msg-input') : null;
    // Replacing the textarea during an IME session would commit or discard partial input.
    if (oldInput?.dataset.composing && (!saved || saved.masked === this.maskNames)) {
      oldInput.dataset.pendingRender = '1';
      return;
    }
    const selection = oldInput && oldInput === bodyEl.ownerDocument.activeElement
      ? [oldInput.selectionStart, oldInput.selectionEnd] as const : null;
    const readingHistory = sameRoom && lastBox.scrollHeight - lastBox.scrollTop - lastBox.clientHeight > 72;
    const oldTop = readingHistory ? lastBox.scrollTop : 0;

    const pendingImg = this.pendingImages.get(groupId) ?? null;

    bodyEl.innerHTML = `
      <div class="cp-room-bar cp-group-room-bar" data-tauri-drag-region>
        <div class="cp-group-bar-left">
          <button type="button" class="cp-back-btn" id="btn-group-room-back" title="返回搭子" aria-label="返回搭子">${icon('back')}</button>
          <strong class="cp-group-bar-title" title="${title}">${title}</strong>
          <span class="cp-group-bar-count">${memberCount} 人</span>
          ${isMuted ? `<span class="cp-group-bar-mute" title="本群已免打扰">${icon('bellOff', 14)}</span>` : ''}
        </div>
        <div class="cp-group-bar-right">
          <button type="button" class="cp-round-btn" id="btn-group-room-invite" title="邀请成员" aria-label="邀请成员">${icon('addFriend')}</button>
          <button type="button" class="cp-round-btn" id="btn-group-room-settings" title="群成员与群设置" aria-label="群设置">${icon('more')}</button>
        </div>
      </div>
      <div class="cp-chat-box is-group" id="cp-group-chat-box" data-group-id="${escGroupHtml(groupId)}" role="log" aria-label="群聊消息">
        ${this.hasMoreMessages
          ? `<button type="button" class="cp-group-load-more" id="btn-group-load-more" ${this.loadingOlder ? 'disabled' : ''}>${this.loadingOlder ? '正在加载…' : '查看更早消息'}</button>`
          : ''}
        ${this.renderGroupMessagesHtml(members, myPetId)}
      </div>
      <div class="cp-room-action-dock cp-group-dock">
        <div id="cp-group-sticker-popover-host" class="cp-sticker-popover-host hidden"></div>
        <div id="cp-mention-popover" class="cp-mention-popover hidden" role="listbox" aria-label="提及群成员"></div>
        <div class="cp-chat-tools" id="cp-group-signals-bar" role="group" aria-label="群聊工具">
          <button type="button" class="cp-chat-tool" id="btn-group-sticker-picker" title="表情" aria-label="表情" aria-expanded="false">${icon('sticker')}</button>
          ${showMentions ? `<button type="button" class="cp-chat-tool" id="btn-group-mention" title="提及成员" aria-label="提及成员" aria-controls="cp-mention-popover">${icon('mention')}</button>` : ''}
          ${GROUP_SIGNAL_ITEMS.map(item => `<button type="button" class="cp-chat-tool" data-group-signal="${item.key}" title="${item.label}" aria-label="${item.label}" ${onCooldown ? 'disabled' : ''}>${icon(item.icon)}</button>`).join('')}
        </div>
        ${renderPendingImagePreviewHtml(pendingImg, `group:${groupId}`)}
        <form class="cp-composer cp-chat-composer" id="cp-group-composer-form">
          <textarea class="cp-input" id="cp-group-msg-input" placeholder="发消息、粘贴截图，或输入 @ 提及成员" aria-label="群消息" aria-controls="cp-mention-popover" aria-autocomplete="list" rows="3" maxlength="200" autocomplete="off" ${detail ? '' : 'disabled'}>${escGroupHtml(draft)}</textarea>
          <div class="cp-composer-foot">
            <span class="cp-composer-hint"><span class="cp-hint-wide">Enter 发送 · Shift+Enter 换行 · 支持粘贴截图</span><span class="cp-hint-compact">Enter 发送 · 可粘贴截图</span></span>
            <button type="submit" class="cp-send-btn" id="btn-group-send" ${draft.trim() || pendingImg ? '' : 'disabled'}>发送</button>
          </div>
        </form>
      </div>`;

    this.wireGroupRoomEvents(bodyEl, groupId, members);
    if (selection) {
      const input = bodyEl.querySelector<HTMLTextAreaElement>('#cp-group-msg-input');
      input?.focus({ preventScroll: true });
      input?.setSelectionRange(...selection);
    }
    const chatBox = bodyEl.querySelector<HTMLElement>('#cp-group-chat-box');
    if (chatBox) chatBox.scrollTop = readingHistory ? oldTop : chatBox.scrollHeight;
  }

  private renderGroupMessagesHtml(members: readonly GroupMember[], myPetId: string): string {
    const masked = this.maskNames;
    if (!this.activeDetail) return '<div class="cp-msg event" role="status">正在加载群聊…</div>';
    if (this.activeMessages.length === 0) {
      return '<div class="cp-msg event">暂无消息，打个招呼吧</div>';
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
        parts.push(`<div class="cp-msg event" title="${escGroupHtml(exactTime)}">${masked ? '群动态已更新' : escGroupHtml(m.body)}</div>`);
        continue;
      }

      if (m.kind === 'signal') {
        const sigDef = GROUP_SIGNAL_ITEMS.find((x) => x.key === m.signalKey) || GROUP_SIGNAL_ITEMS[0];
        const signalText = this.getSignalText(m);
        parts.push(`
          <div class="cp-gmsg-signal" title="${escGroupHtml(exactTime)}">
            ${icon(sigDef.icon, 16)}
            <span>${escGroupHtml(signalText)}</span>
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
      const avatarHtml = this.renderMemberAvatarHtml(memberInfo, 30);
      const isMine = m.mine || Boolean(myPetId && m.senderPetId === myPetId);

      if (m.kind === 'sticker' && m.stickerId) {
        const entry = getStickerById(m.stickerId);
        if (entry) {
          const collected = this.deps.getStickerController().isCollected(entry.id);
          const isFresh = this.freshStickerIds.has(m.id);
          const collectBtn = `
            <div class="cp-sticker-msg-actions cp-gmsg-sticker-actions" role="group" aria-label="收藏表情">
              <button type="button" class="cp-sma-btn ${collected ? 'is-collected' : ''}" data-sticker-collect="${entry.id}" title="收藏或收进合集">
                <span class="cp-sma-ic">${icon('star', 14)}</span>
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
            const senderDisplay = this.resolveUiMemberName(m.senderPetId, m.senderName);
            const senderAlias = this.getMemberAlias(m.senderPetId);
            const senderTitle =
              !masked && senderAlias && senderAlias !== m.senderName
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

      const msgKey = makeReactionMessageKey('group', m.groupId || this.activeGroupId || 'group', m.id);
      const decodedImg = decodeChatImageMessage(m.body);
      const localImg = !decodedImg && m.body.startsWith(CHAT_IMAGE_PREFIX)
        ? getLocalChatImageAttachment(msgKey)
        : null;
      const mentionedMe = !isMine && Boolean(myPetId && Array.isArray(m.mentions) && m.mentions.includes(myPetId));

      let bubbleContentHtml: string;
      let extraBubbleCls = '';
      if (decodedImg || localImg) {
        extraBubbleCls = ' is-image';
        const imgUrl = decodedImg ? resolveHiResPreview(decodedImg.dataUrl) : localImg!.dataUrl;
        const captionRaw = decodedImg
          ? decodedImg.caption
          : m.body.slice(CHAT_IMAGE_PREFIX.length).trim();
        const metaText = decodedImg
          ? formatByteSize(decodedImg.approxBytes)
          : `${localImg!.width}×${localImg!.height} · ${formatByteSize(localImg!.bytes)}`;
        const captionHtml = captionRaw
          ? `<div class="cp-msg-img-caption">${renderMentionHighlightedText(captionRaw, members, (pid, raw) => this.resolveUiMemberName(pid, raw))}</div>`
          : '';
        bubbleContentHtml = `
          <button type="button" class="cp-msg-img-btn" data-chat-img-open="1" data-chat-img-caption="${escGroupHtml(captionRaw)}" data-chat-img-meta="${escGroupHtml(metaText)}" aria-label="查看大图">
            <img class="cp-msg-img-thumb" src="${escGroupHtml(imgUrl)}" alt="${escGroupHtml(captionRaw || '群聊图片')}" draggable="false" />
          </button>
          ${captionHtml}`;
      } else {
        bubbleContentHtml = renderMentionHighlightedText(m.body, members, (pid, raw) => this.resolveUiMemberName(pid, raw));
      }

      if (isMine) {
        parts.push(`
          <div class="cp-gmsg-row mine">
            <div class="cp-gmsg-col mine">
              <div class="cp-msg-react-shell mine" data-react-shell="${escGroupHtml(msgKey)}">
                <div class="cp-msg-bubble-row">
                  <div class="cp-msg mine cp-gmsg-bubble${extraBubbleCls}" title="${escGroupHtml(exactTime)}">${bubbleContentHtml}</div>
                  ${renderReactionTriggerHtml(msgKey)}
                </div>
                ${renderReactionPillsHtml(msgKey)}
              </div>
            </div>
            <div class="cp-gmsg-avatar-slot">${avatarHtml}</div>
          </div>
        `);
      } else {
        const senderDisplay = this.resolveUiMemberName(m.senderPetId, m.senderName);
        const senderAlias = this.getMemberAlias(m.senderPetId);
        const senderTitle =
          !masked && senderAlias && senderAlias !== m.senderName
            ? `${senderDisplay}（原昵称：${m.senderName}）`
            : senderDisplay;
        parts.push(`
          <div class="cp-gmsg-row theirs">
            <button type="button" class="cp-gmsg-avatar-btn" data-quick-mention="${escGroupHtml(senderDisplay)}" title="点我 @${escGroupHtml(senderTitle)}" aria-label="@${escGroupHtml(senderDisplay)}">${avatarHtml}</button>
            <div class="cp-gmsg-col theirs">
              <span class="cp-gmsg-sender" title="${escGroupHtml(senderTitle)}">${escGroupHtml(senderDisplay)}</span>
              <div class="cp-msg-react-shell theirs" data-react-shell="${escGroupHtml(msgKey)}">
                <div class="cp-msg-bubble-row">
                  <div class="cp-msg theirs cp-gmsg-bubble${mentionedMe ? ' is-mentioned' : ''}${extraBubbleCls}" title="${escGroupHtml(exactTime)}">${bubbleContentHtml}</div>
                  ${renderReactionTriggerHtml(msgKey)}
                </div>
                ${renderReactionPillsHtml(msgKey)}
              </div>
            </div>
          </div>
        `);
      }
    }

    return parts.join('');
  }

  private wireGroupRoomEvents(bodyEl: HTMLElement, groupId: string, members: readonly GroupMember[]): void {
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
      const res = await this.deps.api.listMessages(groupId, { before: firstSeq, limit: 40 });
      if (this.activeGroupId !== groupId) return;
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
      btn.addEventListener('click', () => {
        const skey = btn.dataset.groupSignal as GroupSignalKey;
        void this.sendSignal(skey);
      });
    });

    // Click member avatar to insert @Name
    const inputEl = bodyEl.querySelector<HTMLTextAreaElement>('#cp-group-msg-input');
    const sendBtn = bodyEl.querySelector<HTMLButtonElement>('#btn-group-send');
    const mentionPopEl = bodyEl.querySelector<HTMLElement>('#cp-mention-popover');
    const formEl = bodyEl.querySelector<HTMLFormElement>('#cp-group-composer-form');
    const masked = this.maskNames;
    const syncGroupComposerUi = () => {
      const text = inputEl?.value || '';
      if (text) this.drafts.set(groupId, { text, masked });
      else this.drafts.delete(groupId);
      if (sendBtn) sendBtn.disabled = !text.trim() && !this.pendingImages.has(groupId);
    };

    const groupChatBox = bodyEl.querySelector<HTMLElement>('#cp-group-chat-box');
    wireChatReactionsContainer(groupChatBox);
    if (groupChatBox && typeof groupChatBox.addEventListener === 'function' && groupChatBox.dataset.imgLightboxWired !== '1') {
      groupChatBox.dataset.imgLightboxWired = '1';
      groupChatBox.addEventListener('click', (ev) => {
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

    bodyEl.querySelector<HTMLButtonElement>(`[data-paste-remove="group:${groupId}"]`)?.addEventListener('click', () => {
      this.pendingImages.delete(groupId);
      if (this.activeGroupId === groupId) {
        this.deps.onStateChanged();
        bodyEl.querySelector<HTMLTextAreaElement>('#cp-group-msg-input')?.focus();
      }
    });
    inputEl?.addEventListener('paste', (ev: Event) => {
      const pe = ev as ClipboardEvent;
      const file = extractClipboardImageFile(pe.clipboardData);
      if (!file) return;
      pe.preventDefault();
      void compressClipboardImageBlob(file).then((res) => {
        if (!res.ok) {
          this.deps.showToast(res.message, true);
          return;
        }
        this.pendingImages.set(groupId, res.image);
        if (this.activeGroupId === groupId) {
          this.deps.onStateChanged();
          bodyEl.querySelector<HTMLTextAreaElement>('#cp-group-msg-input')?.focus();
        }
      });
    });

    // Insert at the current cursor (or replace a selection), never discard unsent text.
    const addMention = (name: string) => {
      if (!inputEl || inputEl.disabled) return;
      const before = inputEl.value.slice(0, inputEl.selectionStart ?? inputEl.value.length);
      const prefix = before && !/\s$/.test(before) ? ' ' : '';
      const inserted = `${prefix}@${name}${name ? ' ' : ''}`;
      const end = inputEl.selectionEnd ?? inputEl.value.length;
      if (before.length + inserted.length + inputEl.value.length - end > inputEl.maxLength) {
        this.deps.showToast('消息长度已达上限');
        return;
      }
      inputEl.setRangeText(inserted, before.length, end, 'end');
      syncGroupComposerUi();
      inputEl.focus();
      refreshMentionFromInput();
    };
    bodyEl.querySelector('#btn-group-mention')?.addEventListener('click', () => addMention(''));
    bodyEl.querySelectorAll<HTMLButtonElement>('[data-quick-mention]').forEach(btn => {
      btn.addEventListener('click', () => addMention(btn.dataset.quickMention || ''));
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
          const display = this.resolveUiMemberName(m.petId, m.name).toLowerCase();
          return display.includes(q) || (!masked && m.name.toLowerCase().includes(q));
        })
        .sort((a, b) => Number(b.online) - Number(a.online));
    };

    const closeMention = () => {
      this.disposeMentionPopover();
      if (mentionPopEl) {
        inputEl?.removeAttribute('aria-activedescendant');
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
      const inserted = `@${this.resolveUiMemberName(member.petId, member.name)} `;
      if (before.length + inserted.length + after.length > inputEl.maxLength) {
        this.deps.showToast('消息长度已达上限');
        return;
      }
      inputEl.value = `${before}${inserted}${after}`;
      const nextCaret = before.length + inserted.length;
      inputEl.setSelectionRange(nextCaret, nextCaret);
      syncGroupComposerUi();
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
      inputEl?.setAttribute('aria-activedescendant', `cp-mention-option-${this.mentionActiveIndex}`);
      mentionPopEl.classList.remove('hidden');
      mentionPopEl.innerHTML = list
        .map(
          (m, idx) => {
            const display = this.resolveUiMemberName(m.petId, m.name);
            const alias = this.getMemberAlias(m.petId);
            const subRaw = !masked && alias && alias !== m.name ? ` <small class="cp-mention-sub">(${escGroupHtml(m.name)})</small>` : '';
            return `
          <button type="button" class="cp-mention-item ${idx === this.mentionActiveIndex ? 'active' : ''}" id="cp-mention-option-${idx}" data-mention-idx="${idx}" role="option" aria-selected="${idx === this.mentionActiveIndex}">
            ${this.renderMemberAvatarHtml(m, 22)}
            <span class="cp-mention-name">${escGroupHtml(display)}${subRaw}</span>
            <span class="cp-mention-dot ${m.online ? 'online' : ''}" title="${m.online ? '在线' : '离线'}"></span>
          </button>`;
          },
        )
        .join('');
      this.mentionAvatarScope.hydrate(mentionPopEl, (ctx) => this.resolveAvatarOptions(ctx));
      mentionPopEl.querySelector('.active')?.scrollIntoView({ block: 'nearest' });

      mentionPopEl.querySelectorAll<HTMLButtonElement>('[data-mention-idx]').forEach((itemBtn) => {
        itemBtn.addEventListener('mousedown', ev => ev.preventDefault());
        itemBtn.addEventListener('click', () => {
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

    inputEl?.addEventListener('compositionstart', () => { inputEl.dataset.composing = '1'; });
    inputEl?.addEventListener('compositionend', () => {
      delete inputEl.dataset.composing;
      if (inputEl.dataset.pendingRender) {
        delete inputEl.dataset.pendingRender;
        // Let WebKit dispatch its final input event first.
        setTimeout(() => {
          if (inputEl.isConnected && this.activeGroupId === groupId) this.deps.onStateChanged();
        }, 0);
      }
    });
    inputEl?.addEventListener('input', () => {
      syncGroupComposerUi();
      this.deps.onTypingTap();
      refreshMentionFromInput();
    });
    inputEl?.addEventListener('click', refreshMentionFromInput);
    inputEl?.addEventListener('keydown', (e: Event) => {
      const ke = e as KeyboardEvent;
      const composing = Boolean(inputEl.dataset.composing);
      if (isImeComposingKey(ke, composing)) return;
      if (this.mentionOpen) {
        const list = getMentionCandidates(this.mentionQuery);
        if (list.length > 0) {
          if (ke.key === 'ArrowDown') {
            ke.preventDefault();
            this.mentionActiveIndex = (this.mentionActiveIndex + 1) % list.length;
            renderMentionPopover();
            return;
          } else if (ke.key === 'ArrowUp') {
            ke.preventDefault();
            this.mentionActiveIndex = (this.mentionActiveIndex - 1 + list.length) % list.length;
            renderMentionPopover();
            return;
          } else if (ke.key === 'Enter' || ke.key === 'Tab') {
            ke.preventDefault();
            if (list[this.mentionActiveIndex]) insertMention(list[this.mentionActiveIndex]);
            return;
          } else if (ke.key === 'Escape') {
            ke.preventDefault();
            closeMention();
            return;
          }
        }
      }
      if (isModEnterNewline(ke, composing)) {
        ke.preventDefault();
        if (insertNewlineAtCaret(inputEl)) {
          syncGroupComposerUi();
          refreshMentionFromInput();
        }
        return;
      }
      if (isPlainEnterSend(ke, composing)) {
        ke.preventDefault();
        // click also submits the form on Safari 13, which lacks requestSubmit().
        sendBtn?.click();
      }
    });

    formEl?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.activeGroupId !== groupId || !inputEl || inputEl.disabled) return;
      const text = inputEl.value.trim();
      const pendingImg = this.pendingImages.get(groupId) ?? null;
      if (!text && !pendingImg) return;
      let body: string;
      let mentions: string[] = [];
      if (pendingImg) {
        const prepared = text
          ? prepareGroupMessage(text, members, myPetId, (id, raw) => this.resolveUiMemberName(id, raw))
          : { body: '', mentions: [] };
        const encoded = encodeGroupImageWireText(prepared.body);
        if (!encoded.ok) {
          this.deps.showToast(encoded.message, true);
          return;
        }
        body = encoded.body;
        mentions = prepared.mentions;
        this.pendingImages.delete(groupId);
      } else {
        const prepared = prepareGroupMessage(
          text, members, myPetId, (id, raw) => this.resolveUiMemberName(id, raw),
        );
        body = prepared.body;
        mentions = prepared.mentions;
        if (body.length > inputEl.maxLength) {
          this.deps.showToast('消息过长，请精简后再发送');
          return;
        }
      }
      resetComposerAfterSend(inputEl, true);
      syncGroupComposerUi();
      closeMention();

      const res = await this.deps.api.sendTextMessage(groupId, body, mentions);
      if (!res.ok || !res.data?.message) {
        if (pendingImg && !this.pendingImages.has(groupId)) {
          this.pendingImages.set(groupId, pendingImg);
        }
        if (text && !this.drafts.has(groupId) && (this.activeGroupId === groupId || this.groups.some(g => g.id === groupId))) {
          this.drafts.set(groupId, { text, masked });
          if (this.activeGroupId === groupId) this.deps.onStateChanged();
        } else if (pendingImg && this.activeGroupId === groupId) {
          this.deps.onStateChanged();
        }
        this.deps.showToast(res.message || '发送失败，请稍后重试', true);
        return;
      }
      if (this.activeGroupId !== groupId) return;
      const msg = res.data.message;
      if (pendingImg) {
        saveLocalChatImageAttachment(makeReactionMessageKey('group', groupId, msg.id), pendingImg);
        if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
          this.deps.showToast(GROUP_IMAGE_LOCAL_NOTICE);
        }
      }
      if (!this.activeMessages.some((m) => m.id === msg.id)) {
        this.activeMessages.push(msg);
      }
      this.deps.onStateChanged();
      void this.refreshGroups();
      if (this.deps.isActiveGroupRoom() && !this.isSheetOpen()) {
        bodyEl.querySelector<HTMLTextAreaElement>('#cp-group-msg-input')?.focus();
      }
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
      const label = btn.getAttribute('aria-label') || '群互动';
      btn.title = onCooldown ? `${label} · 稍后可用` : label;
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
      this.backdropEl.setAttribute('aria-label', '建群或加群');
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
            aria-label="群名称" placeholder="群名称（选填）"
            value="${escGroupHtml(this.draftGroupName)}"
          />
          <button type="button" class="cp-group-dice-btn" id="btn-group-name-dice" title="随机群名" aria-label="随机群名">${icon('dice')}</button>
        </div>

        <div class="cp-group-field-head">
          <span>邀请搭子 · ${selCount} / ${MAX_GROUP_MEMBERS - 1}</span>
        </div>

        ${
          friends.length === 0
            ? `<div class="cp-group-empty-pick">
                 ${icon('friends', 28)}
                 <p>邀请一位搭子就能建群</p>
                 <div class="cp-group-empty-acts">
                   <button type="button" class="cp-btn" id="btn-create-go-add">邀请搭子</button>
                   <button type="button" class="cp-btn primary" id="btn-create-switch-join">用暗号加群</button>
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
                         <span class="cp-group-check-circle ${checked ? 'checked' : ''}" aria-hidden="true">${checked ? icon('check', 14) : ''}</span>
                         ${avatarHtml}
                         <span class="cp-group-pick-name">${escGroupHtml(this.resolveUiMemberName(f.id, f.displayName || f.name))}</span>
                         <span class="cp-breed-pill">${escGroupHtml(breedMeta.name)}</span>
                       </button>`;
                   })
                   .join('')}
               </div>
               <button type="button" class="cp-btn primary cp-group-submit-btn" id="btn-submit-create-group" ${selCount === 0 || this.sheetBusy ? 'disabled' : ''}>
                 ${this.sheetBusy ? '正在建群…' : selCount > 0 ? `建群（${selCount + 1} 人）` : '先选择一位搭子'}
               </button>`
        }
      </div>
    `;

    const cleanCode = this.joinCodeInput.toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g, '').slice(0, 6);
    const joinPane = `
      <div class="cp-group-sheet-pane" id="cp-group-join-pane">
        <div class="cp-group-code-card">
          <label class="cp-group-code-hint" for="cp-group-join-code-input">输入 6 位群暗号，或粘贴邀请消息</label>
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
        </div>

        ${this.joinSmartTip ? `<div class="cp-group-smart-tip" role="status">${escGroupHtml(this.joinSmartTip)}</div>` : ''}
        ${this.joinError ? `<div class="cp-group-inline-err" role="alert">${escGroupHtml(this.joinError)}</div>` : ''}

        <button type="button" class="cp-btn primary cp-group-submit-btn" id="btn-submit-join-code" ${cleanCode.length !== 6 || this.sheetBusy ? 'disabled' : ''}>
          ${this.sheetBusy ? '正在验证暗号…' : '加入群聊'}
        </button>
      </div>
    `;

    return `
      <div class="cp-group-sheet" id="cp-group-create-join-sheet">
        <div class="cp-group-sheet-top">
          <div class="cp-group-seg" role="tablist">
            <button type="button" class="cp-group-seg-btn ${this.createJoinTab === 'create' ? 'active' : ''}" data-group-sheet-tab="create" role="tab" aria-selected="${this.createJoinTab === 'create'}">建群</button>
            <button type="button" class="cp-group-seg-btn ${this.createJoinTab === 'join' ? 'active' : ''}" data-group-sheet-tab="join" role="tab" aria-selected="${this.createJoinTab === 'join'}">加群</button>
          </div>
          <button type="button" class="cp-group-close-btn" id="btn-group-sheet-close" aria-label="关闭">${icon('close')}</button>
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
          name: f.name || f.displayName,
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
      this.closeSheet();
      await this.refreshGroups();
      await this.openGroupRoom(newGroupId);
      this.deps.showToast('群聊已创建');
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
    this.deps.showToast(already ? '你已经在这个群里啦' : `欢迎加入「${this.getDisplayName(res.data.group)}」`);
  }

  private renderSettingsSheetHtml(): string {
    const detail = this.activeDetail;
    if (!detail) {
      return `
        <div class="cp-group-sheet cp-group-settings-sheet">
          <div class="cp-group-sheet-top">
            <strong class="cp-group-settings-title">群成员与群设置</strong>
            <button type="button" class="cp-group-close-btn" id="btn-group-sheet-close" aria-label="关闭">${icon('close')}</button>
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
           <span class="cp-group-code-hint">邀请成员</span>
           <p class="cp-group-code-full-tip">群已满（${MAX_GROUP_MEMBERS} 人）</p>
         </div>`
      : `<div class="cp-group-code-card ${this.highlightInviteCard ? 'is-highlighted' : ''}" id="cp-group-invite-card">
           <div class="cp-group-code-top">
             <span class="cp-group-code-hint">群暗号</span>
             <span class="cp-group-code-ttl">${invite ? escGroupHtml(formatRemainingInviteTime(invite.expiresAt)) : '24 小时有效'}</span>
           </div>
           <div class="cp-group-code-display" id="cp-group-invite-code-val">${invite ? escGroupHtml(formatInviteCodeDisplay(invite.code)) : '生成中…'}</div>
           <div class="cp-group-code-actions">
             <button type="button" class="cp-btn primary" id="btn-copy-group-invite" ${!invite ? 'disabled' : ''}>复制邀请</button>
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
          <button type="button" class="cp-group-close-btn" id="btn-group-sheet-close" aria-label="关闭">${icon('close')}</button>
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
                       <strong>${escGroupHtml(this.getDisplayName(group))}</strong>
                       ${isOwner ? `<button type="button" class="cp-remark-btn" id="btn-group-rename-edit" title="修改群名称">${icon('pencil', 14)}</button>` : ''}
                     </div>`
              }
            </div>
            <div class="cp-group-pref-row">
              <div class="cp-group-mute-copy">
                <span class="cp-group-pref-label">消息免打扰</span>
                <small>关闭桌面提醒和未读计数</small>
              </div>
              <button type="button" class="cp-switch ${group.muted ? 'on' : ''}" id="btn-group-mute-toggle" role="switch" aria-checked="${group.muted}" aria-label="消息免打扰"></button>
            </div>
          </div>

          <div class="cp-card cp-group-members-card">
            <div class="cp-group-members-head">
              <span>成员 · ${members.length} / ${MAX_GROUP_MEMBERS}</span>
              ${
                !isFull
                  ? `<button type="button" class="cp-link-btn" id="btn-toggle-add-friends">${this.showAddFriendsInline ? '收起' : '邀请搭子'}</button>`
                  : ''
              }
            </div>

            ${
              this.showAddFriendsInline
                ? `<div class="cp-group-inline-add" id="cp-group-inline-add">
                     ${
                       unjoinedFriends.length === 0
                         ? `<p class="cp-group-inline-empty">搭子都在群里了，可复制邀请给其他人</p>`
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
                                      <span class="cp-group-check-circle ${checked ? 'checked' : ''}">${checked ? icon('check', 14) : ''}</span>
                                      ${av}
                                      <span class="cp-group-pick-name">${escGroupHtml(this.resolveUiMemberName(f.id, f.displayName || f.name))}</span>
                                    </button>`;
                                })
                                .join('')}
                            </div>
                            <button type="button" class="cp-btn primary" id="btn-confirm-add-members" ${this.selectedAddMemberIds.size === 0 || this.sheetBusy ? 'disabled' : ''}>确认拉入（${this.selectedAddMemberIds.size} 位）</button>`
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
                  const editingAlias = !this.maskNames && !isMe && this.editingMemberAliasPetId === m.petId;
                  const displayName = this.resolveUiMemberName(m.petId, m.name);
                  const alias = isMe ? '' : this.getMemberAlias(m.petId);
                  const hasAlias = !this.maskNames && Boolean(alias && alias !== m.name);
                  const canEditAlias = !this.maskNames && !isMe && Boolean(this.deps.setMemberAlias);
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
                                     ${canEditAlias ? `<button type="button" class="cp-remark-btn" data-edit-group-alias="${escGroupHtml(m.petId)}" title="修改备注（仅自己可见）">${icon('pencil', 14)}</button>` : ''}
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
                              ? `<button type="button" class="cp-group-add-buddy-btn ${alreadyReq ? 'sent' : ''}" data-add-buddy="${escGroupHtml(m.petId)}" ${alreadyReq ? 'disabled' : ''}>${alreadyReq ? '已申请' : '加搭子'}</button>`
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
                               <span>移出「${escGroupHtml(displayName)}」？</span>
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
      this.deps.showToast(ok ? `已复制邀请和群暗号「${inv.code}」` : `群暗号：${inv.code}`);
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
      this.draftEditName = this.maskNames ? '' : this.activeDetail?.group.name || '';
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
        this.deps.showToast('群名已更新');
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
      if (this.activeDetail?.group.id !== gid) return;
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
        .map((f) => ({ petId: f.id, name: f.name || f.displayName, breed: f.breed || 'ragdoll' }));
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
        if (this.activeGroupId !== gid) return;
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
      if (res.ok) this.drafts.delete(gid);
      if (this.activeGroupId !== gid) return;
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
      this.deps.goBackToFriendsView();
      await this.refreshGroups();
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
