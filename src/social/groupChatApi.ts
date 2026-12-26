import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';

export const GROUP_API_DEFAULT_BASE = 'https://www.dianmm.site/black-cat';
export const GROUP_INVITE_CODE_RE = /[2-9A-HJ-NP-Z]{6}/;
export const MAX_GROUP_MEMBERS = 20;
export const MAX_GROUPS_PER_USER = 10;

export interface GroupAuthTicket {
  token: string;
  expiresAt: number;
  petId: string;
}

export interface GroupMemberProfileSnapshot {
  name?: string;
  breed?: string;
  skin?: Partial<CatSkinConfig> | null;
  accessories?: Partial<AccessoryLoadout> | null;
}

export interface GroupMember {
  petId: string;
  name: string;
  breed: string;
  skin: Partial<CatSkinConfig> | null;
  accessories: Partial<AccessoryLoadout>;
  role: 'owner' | 'member';
  online: boolean;
  joinedAt: number;
}

export type GroupSignalKey = 'take_break' | 'scatter_fish' | 'highfive_cheer';

export interface GroupMessage {
  id: string;
  groupId: string;
  seq: number;
  senderPetId: string;
  senderName: string;
  senderBreed: string;
  senderSkin: Partial<CatSkinConfig> | null;
  senderAccessories: Partial<AccessoryLoadout>;
  mine: boolean;
  kind: 'text' | 'sticker' | 'signal' | 'system';
  body: string;
  stickerId: string | null;
  signalKey: GroupSignalKey | null;
  mentions: string[];
  createdAt: number;
}

export interface GroupInviteInfo {
  code: string;
  createdAt: number;
  expiresAt: number;
}

export interface GroupSummary {
  id: string;
  name: string;
  ownerPetId: string;
  myRole: 'owner' | 'member';
  muted: boolean;
  memberCount: number;
  latestSeq: number;
  lastReadSeq: number;
  unreadCount: number;
  hasUnreadMention: boolean;
  previewMembers: GroupMember[];
  lastMessage: GroupMessage | null;
  lastMessageAt: number;
  createdAt: number;
  updatedAt: number;
}

export interface GroupDetail {
  group: Omit<GroupSummary, 'unreadCount' | 'hasUnreadMention' | 'previewMembers' | 'lastMessage'>;
  members: GroupMember[];
  invite: GroupInviteInfo | null;
}

export interface GroupEventItem {
  cursor: number;
  at: number;
  type:
    | 'group_created'
    | 'group_updated'
    | 'group_dissolved'
    | 'member_joined'
    | 'member_left'
    | 'member_removed'
    | 'member_profile_updated'
    | 'message';
  groupId: string;
  groupName?: string;
  seq?: number;
  message?: GroupMessage;
  petId?: string;
  addedPetIds?: string[];
  newOwnerPetId?: string;
  name?: string;
}

export interface GroupApiResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  code?: string;
  message?: string;
}

export function resolveGroupApiBase(): string {
  try {
    const win = window as unknown as {
      __MOMOYU_GROUP_API__?: string;
      __MOMOYU_SQUARE_API__?: string;
    };
    const customGroup = win.__MOMOYU_GROUP_API__;
    if (customGroup && typeof customGroup === 'string') {
      return customGroup.replace(/\/+$/, '');
    }
    const customSquare = win.__MOMOYU_SQUARE_API__;
    if (customSquare && typeof customSquare === 'string') {
      return customSquare.replace(/\/+$/, '');
    }
  } catch {}
  return GROUP_API_DEFAULT_BASE;
}

function buildGroupUrl(base: string, subPath: string): string {
  const cleanBase = base.replace(/\/+$/, '');
  const cleanSub = subPath.startsWith('/') ? subPath : `/${subPath}`;
  if (cleanBase.endsWith('/api/groups')) {
    return cleanSub === '/' ? cleanBase : `${cleanBase}${cleanSub}`;
  }
  return cleanSub === '/' ? `${cleanBase}/api/groups` : `${cleanBase}/api/groups${cleanSub}`;
}

/**
 * Extracts a 6-character invite code (excluding 0/O/1/I) from freeform pasted text
 * such as a chat invite snippet.
 */
export function extractGroupInviteCode(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const upper = raw.toUpperCase();
  // First try exact 6-char match bounded by non-alphanumeric chars (e.g. "暗号：M8K4NP")
  const bounded = upper.match(/(?:^|[^A-Z0-9])([2-9A-HJ-NP-Z]{6})(?:$|[^A-Z0-9])/);
  if (bounded && bounded[1]) return bounded[1];
  // Support spaced display format "M8K 4NP" or "M8K-4NP"
  const spaced = upper.match(/(?:^|[^A-Z0-9])([2-9A-HJ-NP-Z]{3})[\s-]+([2-9A-HJ-NP-Z]{3})(?:$|[^A-Z0-9])/);
  if (spaced && spaced[1] && spaced[2]) return `${spaced[1]}${spaced[2]}`;
  // Fallback: if input itself is purely alnum/spaces up to 10 chars, strip spaces
  const compact = upper.replace(/[\s-]+/g, '');
  if (/^[2-9A-HJ-NP-Z]{6}$/.test(compact)) return compact;
  const anywhere = upper.match(GROUP_INVITE_CODE_RE);
  return anywhere ? anywhere[0] : null;
}

export function formatInviteCodeDisplay(code: string): string {
  const clean = String(code || '')
    .toUpperCase()
    .replace(/[^2-9A-HJ-NP-Z]/g, '')
    .slice(0, 6);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3)}`;
}

export function formatGroupInviteCopyText(groupName: string, code: string): string {
  const safeName = String(groupName || '工位摸鱼小分队').trim();
  const cleanCode = String(code || '').toUpperCase().trim();
  return `来「${safeName}」一起摸鱼吧！打开摸摸鱼 → 搭子 →「建群 / 加群」→「输暗号进群」，输入 6 位群暗号：${cleanCode}（24 小时内有效）`;
}

export interface GroupChatApiClientOptions {
  refreshAuth: () => Promise<GroupAuthTicket | null>;
  getMyProfile: () => GroupMemberProfileSnapshot;
  resolveBase?: () => string;
  fetchImpl?: typeof fetch;
  nowFn?: () => number;
}

export class GroupChatApiClient {
  private authTicket: GroupAuthTicket | null = null;
  private refreshingPromise: Promise<GroupAuthTicket | null> | null = null;
  private readonly refreshAuthFn: () => Promise<GroupAuthTicket | null>;
  private readonly getMyProfileFn: () => GroupMemberProfileSnapshot;
  private readonly resolveBaseFn: () => string;
  private readonly fetchImpl: typeof fetch;
  private readonly nowFn: () => number;

  constructor(opts: GroupChatApiClientOptions) {
    this.refreshAuthFn = opts.refreshAuth;
    this.getMyProfileFn = opts.getMyProfile;
    this.resolveBaseFn = opts.resolveBase ?? resolveGroupApiBase;
    this.fetchImpl = opts.fetchImpl ?? ((input, init) => fetch(input, init));
    this.nowFn = opts.nowFn ?? (() => Date.now());
  }

  public setAuthTicket(ticket: GroupAuthTicket | null | undefined): void {
    if (ticket && typeof ticket.token === 'string' && ticket.token && ticket.petId) {
      this.authTicket = {
        token: ticket.token,
        expiresAt: Number(ticket.expiresAt) || this.nowFn() + 3600_000,
        petId: ticket.petId,
      };
    } else if (ticket === null) {
      this.authTicket = null;
    }
  }

  public getAuthTicket(): GroupAuthTicket | null {
    // Allow QA/preview harness injection via window.__MOMOYU_GROUP_AUTH__
    try {
      const injected = (window as unknown as { __MOMOYU_GROUP_AUTH__?: GroupAuthTicket | null }).__MOMOYU_GROUP_AUTH__;
      if (injected && typeof injected.token === 'string' && injected.token && injected.petId) {
        this.authTicket = injected;
      }
    } catch {}
    return this.authTicket;
  }

  public getMyPetId(): string {
    return this.getAuthTicket()?.petId || '';
  }

  public async ensureAuth(forceRefresh = false): Promise<GroupAuthTicket | null> {
    const cur = this.getAuthTicket();
    const now = this.nowFn();
    if (!forceRefresh && cur && cur.expiresAt - now > 60_000) {
      return cur;
    }
    if (this.refreshingPromise) {
      return this.refreshingPromise;
    }
    this.refreshingPromise = (async () => {
      try {
        const next = await this.refreshAuthFn();
        if (next && next.token && next.petId) {
          this.setAuthTicket(next);
          return this.authTicket;
        }
        return this.getAuthTicket();
      } catch {
        return null;
      } finally {
        this.refreshingPromise = null;
      }
    })();
    return this.refreshingPromise;
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    subPath: string,
    opts: { body?: Record<string, unknown>; timeoutMs?: number; signal?: AbortSignal } = {},
  ): Promise<GroupApiResult<T>> {
    const auth = await this.ensureAuth(false);
    if (!auth) {
      return { ok: false, status: 401, code: 'no_auth', message: '正在同步工位身份，请稍后再试' };
    }

    const execute = async (token: string): Promise<Response> => {
      const url = buildGroupUrl(this.resolveBaseFn(), subPath);
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const onExternalAbort = () => ctrl?.abort();
      if (opts.signal && ctrl) {
        if (opts.signal.aborted) ctrl.abort();
        else opts.signal.addEventListener('abort', onExternalAbort, { once: true });
      }
      if (ctrl && opts.timeoutMs) {
        timer = setTimeout(() => ctrl.abort(), opts.timeoutMs);
      }
      try {
        const headers: Record<string, string> = {
          Authorization: `Bearer ${token}`,
        };
        const init: RequestInit = {
          method,
          headers,
          signal: ctrl?.signal ?? opts.signal,
        };
        if (opts.body !== undefined && method !== 'GET') {
          headers['Content-Type'] = 'application/json';
          init.body = JSON.stringify(opts.body);
        }
        return await this.fetchImpl(url, init);
      } finally {
        if (timer !== null) clearTimeout(timer);
        if (opts.signal) opts.signal.removeEventListener('abort', onExternalAbort);
      }
    };

    try {
      let res = await execute(auth.token);
      if (res.status === 401) {
        // Silent single retry after refreshing groupAuth ticket
        this.authTicket = null;
        const refreshed = await this.ensureAuth(true);
        if (refreshed && refreshed.token) {
          res = await execute(refreshed.token);
        }
      }
      let payload: Record<string, unknown> = {};
      try {
        payload = (await res.json()) as Record<string, unknown>;
      } catch {}
      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          code: typeof payload.code === 'string' ? payload.code : undefined,
          message: typeof payload.message === 'string' ? payload.message : '小猫暂时没连上，请稍后再试',
        };
      }
      return {
        ok: true,
        status: res.status,
        data: payload as unknown as T,
      };
    } catch {
      return { ok: false, status: 0, code: 'network_error', message: '小猫暂时没连上网络，稍后再试试' };
    }
  }

  public async listGroups(): Promise<GroupApiResult<{ groups: GroupSummary[]; cursor: number }>> {
    return this.request('GET', '/', { timeoutMs: 5000 });
  }

  public async createGroup(payload: {
    name: string;
    members?: Array<{
      petId: string;
      name?: string;
      breed?: string;
      skin?: Partial<CatSkinConfig> | null;
      accessories?: Partial<AccessoryLoadout> | null;
    }>;
    memberPetIds?: string[];
  }): Promise<GroupApiResult<GroupDetail>> {
    return this.request('POST', '/', {
      body: {
        name: payload.name,
        members: payload.members,
        memberPetIds: payload.memberPetIds,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: 6000,
    });
  }

  public async getGroupDetail(groupId: string): Promise<GroupApiResult<GroupDetail>> {
    return this.request('GET', `/${encodeURIComponent(groupId)}`, { timeoutMs: 5000 });
  }

  public async addMembers(
    groupId: string,
    members: Array<{ petId: string; name?: string; breed?: string }>,
  ): Promise<GroupApiResult<{ added: string[]; group: GroupDetail['group']; members: GroupMember[] }>> {
    return this.request('POST', `/${encodeURIComponent(groupId)}/members`, {
      body: {
        members,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: 6000,
    });
  }

  public async createOrRefreshInvite(
    groupId: string,
    refresh = false,
  ): Promise<GroupApiResult<{ invite: GroupInviteInfo }>> {
    return this.request('POST', `/${encodeURIComponent(groupId)}/invite`, {
      body: { refresh, profile: this.getMyProfileFn() },
      timeoutMs: 5000,
    });
  }

  public async joinByCode(
    code: string,
  ): Promise<GroupApiResult<{ alreadyMember: boolean; group: GroupDetail['group']; members: GroupMember[] }>> {
    return this.request('POST', '/join-by-code', {
      body: {
        code,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: 6000,
    });
  }

  public async listMessages(
    groupId: string,
    opts: { before?: number; limit?: number } = {},
  ): Promise<GroupApiResult<{ messages: GroupMessage[]; hasMore: boolean }>> {
    const qs = new URLSearchParams();
    if (opts.before && opts.before > 0) qs.set('before', String(opts.before));
    if (opts.limit && opts.limit > 0) qs.set('limit', String(opts.limit));
    const q = qs.toString();
    return this.request('GET', `/${encodeURIComponent(groupId)}/messages${q ? `?${q}` : ''}`, {
      timeoutMs: 5000,
    });
  }

  public async sendTextMessage(
    groupId: string,
    body: string,
    mentions: string[] = [],
  ): Promise<GroupApiResult<{ message: GroupMessage }>> {
    return this.request('POST', `/${encodeURIComponent(groupId)}/messages`, {
      body: {
        kind: 'text',
        body,
        mentions,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: 6000,
    });
  }

  public async sendStickerMessage(
    groupId: string,
    stickerId: string,
    label = '',
  ): Promise<GroupApiResult<{ message: GroupMessage }>> {
    return this.request('POST', `/${encodeURIComponent(groupId)}/messages`, {
      body: {
        kind: 'sticker',
        stickerId,
        body: label,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: 6000,
    });
  }

  public async sendSignal(
    groupId: string,
    signalKey: GroupSignalKey,
  ): Promise<GroupApiResult<{ message: GroupMessage }>> {
    return this.request('POST', `/${encodeURIComponent(groupId)}/messages`, {
      body: {
        kind: 'signal',
        signalKey,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: 6000,
    });
  }

  public async markRead(
    groupId: string,
    lastReadSeq: number,
  ): Promise<GroupApiResult<{ lastReadSeq: number }>> {
    return this.request('POST', `/${encodeURIComponent(groupId)}/read`, {
      body: { lastReadSeq },
      timeoutMs: 4000,
    });
  }

  public async updateGroup(
    groupId: string,
    patch: { name?: string; muted?: boolean },
  ): Promise<GroupApiResult<{ group: GroupDetail['group']; members: GroupMember[] }>> {
    return this.request('PATCH', `/${encodeURIComponent(groupId)}`, {
      body: {
        ...patch,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: 5000,
    });
  }

  public async removeMember(
    groupId: string,
    petId: string,
  ): Promise<GroupApiResult<{ dissolved: boolean; removedPetId?: string; newOwnerPetId?: string }>> {
    return this.request('DELETE', `/${encodeURIComponent(groupId)}/members/${encodeURIComponent(petId)}`, {
      timeoutMs: 5000,
    });
  }

  public async syncProfile(profile?: GroupMemberProfileSnapshot): Promise<GroupApiResult<{ ok: boolean }>> {
    return this.request('POST', '/profile', {
      body: { profile: profile ?? this.getMyProfileFn() },
      timeoutMs: 4000,
    });
  }

  public async waitForEvents(
    cursor: number,
    timeoutMs = 8500,
    signal?: AbortSignal,
  ): Promise<GroupApiResult<{ cursor: number; events: GroupEventItem[] }>> {
    return this.request('POST', '/events/wait', {
      body: {
        cursor,
        timeoutMs,
        profile: this.getMyProfileFn(),
      },
      timeoutMs: timeoutMs + 4000,
      signal,
    });
  }
}
