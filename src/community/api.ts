export type CommunityMode = 'wechat_group' | 'wecom_live';
export type WishCategory = 'hat' | 'bug' | 'buddy';
export type WishSource = 'desktop_panel' | 'web_join' | 'web_cat' | 'web_play' | 'web_footer';
export type WishStatus = 'unread' | 'read' | 'planned' | 'done';

export interface CommunityConfig {
  version: number;
  mode: CommunityMode;
  groupName: string;
  badgeText: string;
  qrImageUrl: string;
  expiresAt: string | null;
  isFull: boolean;
  notice: string;
  keeperWechatId: string;
  keeperQrImageUrl: string;
  keeperNote: string;
  updatedAt: string;
}

export interface WishClientMeta {
  version: string;
  os: string;
}

export interface WishSubmitPayload {
  category: WishCategory;
  content: string;
  contact?: string;
  source: WishSource;
  clientMeta: WishClientMeta | null;
  website?: string;
  elapsedMs?: number;
}

export interface WishRecord {
  id: number;
  receiptCode: string;
  category: WishCategory;
  content: string;
  contact: string;
  source: WishSource;
  clientMeta: WishClientMeta | null;
  status: WishStatus;
  adminNote: string;
  createdAt: string;
  updatedAt: string;
}

export type CommunityDisplayState = 'preparing' | 'live' | 'fallback' | 'wecom_live';

export interface CommunityDisplaySummary {
  state: CommunityDisplayState;
  remainingMs: number | null;
  remainingDays: number | null;
  remainingHours: number | null;
  hasGroupQr: boolean;
  hasKeeper: boolean;
  hasKeeperQr: boolean;
}

export const COMMUNITY_REMOTE_FALLBACK_BASE = 'https://www.dianmm.site/black-cat';
export const WISH_CATEGORY_META: Record<
  WishCategory,
  {
    label: string;
    shortLabel: string;
    subLabel: string;
    catKey: 'ragdoll' | 'black' | 'calico';
    helperName: string;
    helperTip: string;
    placeholder: string;
    prompts: readonly string[];
  }
> = {
  hat: {
    label: '许愿新帽子',
    shortLabel: '许愿新帽子',
    subLabel: '配饰 / 桌搭灵感',
    catKey: 'ragdoll',
    helperName: '奶盖正在竖起耳朵听～',
    helperTip: '呼声最高的小帽子和桌角挂件，会优先画进下一版免费送大家！',
    placeholder: '想给奶盖戴个小草莓发卡，或者冬天能围条毛绒小红围巾…',
    prompts: ['小草莓发卡', '午休小毛毯', '热奶茶小纸杯'],
  },
  bug: {
    label: '报个小毛病',
    shortLabel: '报小毛病',
    subLabel: '卡顿 / 位置不对',
    catKey: 'black',
    helperName: '黑米拿出小本本记下来啦',
    helperTip: '遇到小猫位置飘了、声音没响或卡顿，写几句症状，猫管家马上修好。',
    placeholder: '比如：外接双屏切换后小猫停在副屏角落，或者开机时没跟着出现…',
    prompts: ['双屏位置偏了', '摸头没有呼噜声', '搭子串门没弹出来'],
  },
  buddy: {
    label: '找搭子 / 夸夸',
    shortLabel: '找搭子',
    subLabel: '留口令 / 聊两句',
    catKey: 'calico',
    helperName: '花卷晃着尾巴等你聊天！',
    helperTip: '想找同频摸鱼搭子，或者夸夸陪你熬过早会的小猫，猫管家都会一条条认真看。',
    placeholder: '比如：每天朝十晚七敲键盘，想找一只三花搭子互相拍桌面！',
    prompts: ['找早十晚七搭子', '夸夸今天陪我的小猫', '想要更多节日小贴纸'],
  },
};

export const WISH_STATUS_META: Record<WishStatus, { label: string; tone: string }> = {
  unread: { label: '未读', tone: 'unread' },
  read: { label: '已读', tone: 'read' },
  planned: { label: '已排进下版', tone: 'planned' },
  done: { label: '已完成', tone: 'done' },
};

export const WISH_SOURCE_LABEL: Record<string, string> = {
  desktop_panel: '桌面伴侣面板',
  web_join: '官网 /join/',
  web_cat: '养猫证页',
  web_play: '合成大摸鱼',
  web_footer: '官网页脚',
};

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function resolveCommunityApiBase(): string {
  try {
    const custom = (window as unknown as { __MOMOYU_COMMUNITY_API__?: string }).__MOMOYU_COMMUNITY_API__;
    if (typeof custom === 'string' && custom.trim()) {
      return custom.trim().replace(/\/+$/, '');
    }
    const proto = window.location.protocol;
    const host = window.location.hostname.toLowerCase();
    if (
      proto === 'tauri:' ||
      proto === 'file:' ||
      host === 'tauri.localhost' ||
      host === 'momoyu.dianmm.site' ||
      host === 'lingjidan.cn' ||
      host === 'www.lingjidan.cn'
    ) {
      return COMMUNITY_REMOTE_FALLBACK_BASE;
    }
  } catch {
    return COMMUNITY_REMOTE_FALLBACK_BASE;
  }
  return '';
}

function shouldTryRemoteFallback(primaryBase: string): boolean {
  if (primaryBase !== '') return false;
  try {
    const host = window.location.hostname.toLowerCase();
    return host === 'momoyu.dianmm.site' || host === 'lingjidan.cn' || host === 'www.lingjidan.cn' || host === 'www.dianmm.site';
  } catch {
    return false;
  }
}

export function resolveCommunityAssetUrl(url: string, apiBase = resolveCommunityApiBase()): string {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('/api/community/qr/')) {
    return `${apiBase}${s}`;
  }
  if (/^https:\/\/[^\s"'<>]+$/i.test(s) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[^\s"'<>]+$/i.test(s)) {
    return s;
  }
  return '';
}

export function deriveCommunityDisplayState(
  config: Partial<CommunityConfig> | null | undefined,
  nowMs = Date.now(),
): CommunityDisplaySummary {
  const mode: CommunityMode = config?.mode === 'wecom_live' ? 'wecom_live' : 'wechat_group';
  const hasGroupQr = Boolean(config?.qrImageUrl && String(config.qrImageUrl).trim());
  const hasKeeperId = Boolean(config?.keeperWechatId && String(config.keeperWechatId).trim());
  const hasKeeperQr = Boolean(config?.keeperQrImageUrl && String(config.keeperQrImageUrl).trim());
  const hasKeeper = hasKeeperId || hasKeeperQr;

  let remainingMs: number | null = null;
  let remainingDays: number | null = null;
  let remainingHours: number | null = null;
  if (config?.expiresAt) {
    const expTs = Date.parse(config.expiresAt);
    if (Number.isFinite(expTs)) {
      remainingMs = expTs - nowMs;
      remainingHours = Math.ceil(remainingMs / (3600 * 1000));
      remainingDays = Math.max(0, Math.ceil(remainingMs / (24 * 3600 * 1000)));
    }
  }

  // Gate rule: when both group QR and keeper contact are empty -> preparing state (never fake QR/ID)
  if (!hasGroupQr && !hasKeeper) {
    return {
      state: 'preparing',
      remainingMs,
      remainingDays,
      remainingHours,
      hasGroupQr,
      hasKeeper,
      hasKeeperQr,
    };
  }

  if (mode === 'wecom_live' && hasGroupQr) {
    return {
      state: 'wecom_live',
      remainingMs: null,
      remainingDays: null,
      remainingHours: null,
      hasGroupQr,
      hasKeeper,
      hasKeeperQr,
    };
  }

  const isExpired = remainingMs !== null && remainingMs <= 0;
  if (Boolean(config?.isFull) || isExpired || !hasGroupQr) {
    return {
      state: 'fallback',
      remainingMs,
      remainingDays,
      remainingHours,
      hasGroupQr,
      hasKeeper,
      hasKeeperQr,
    };
  }

  return {
    state: 'live',
    remainingMs,
    remainingDays,
    remainingHours,
    hasGroupQr,
    hasKeeper,
    hasKeeperQr,
  };
}

export function formatExpiryHeadline(config: CommunityConfig, nowMs = Date.now()): string {
  if (config.mode === 'wecom_live') {
    return '永久活码 · 满 200 人自动换新群 · 永不过期';
  }
  if (!config.expiresAt) {
    return '群码定时维护中 · 扫码即可加入';
  }
  const ts = Date.parse(config.expiresAt);
  if (!Number.isFinite(ts)) return '群码定时维护中 · 扫码即可加入';
  const diff = ts - nowMs;
  if (diff <= 0) return '当前批群码已到期 · 请直接加猫管家拉新群';
  const hours = Math.ceil(diff / (3600 * 1000));
  const d = new Date(ts);
  const dateLabel = `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
  if (hours <= 24) {
    return `本群码还剩 ${hours} 小时有效 · ${dateLabel}前可扫`;
  }
  const days = Math.ceil(diff / (24 * 3600 * 1000));
  return `本群码还剩 ${days} 天有效 · ${dateLabel}前可扫`;
}

export function formatShortTime(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso || '';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function detectClientOsLabel(): string {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent || '';
  const plat = navigator.platform || '';
  if (/Macintosh|Mac OS X/i.test(ua) || /Mac/i.test(plat)) {
    const m = ua.match(/Mac OS X (\d+)[_.](\d+)/i);
    return m ? `macOS ${m[1]}.${m[2]}` : 'macOS';
  }
  if (/Windows/i.test(ua) || /Win/i.test(plat)) return 'Windows';
  if (/Linux/i.test(ua) || /Linux/i.test(plat)) return 'Linux';
  return 'Desktop';
}

export async function copyPlainText(text: string): Promise<boolean> {
  const clean = String(text || '');
  if (!clean) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(clean);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = clean;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 6000): Promise<Response> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    return await fetch(url, { ...init, signal: ctrl?.signal });
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

export async function fetchCommunityConfig(
  timeoutMs = 5000,
): Promise<{ ok: true; config: CommunityConfig; apiBase: string } | { ok: false; message: string }> {
  const primaryBase = resolveCommunityApiBase();
  const candidates = shouldTryRemoteFallback(primaryBase)
    ? [primaryBase, COMMUNITY_REMOTE_FALLBACK_BASE]
    : [primaryBase];

  for (const base of candidates) {
    try {
      const res = await fetchWithTimeout(
        `${base}/api/community/config`,
        { method: 'GET', cache: 'no-store' },
        timeoutMs,
      );
      if (res.status === 404 && candidates.length > 1 && base === '') continue;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as CommunityConfig;
      if (data && typeof data.version === 'number') {
        return { ok: true, config: data, apiBase: base };
      }
    } catch {
      // try next candidate
    }
  }
  return { ok: false, message: '小猫暂时连不上网络，稍后再试' };
}

export async function submitCommunityWish(
  payload: WishSubmitPayload,
  timeoutMs = 6500,
): Promise<
  | { ok: true; receiptCode: string }
  | { ok: false; rateLimited?: boolean; message: string }
> {
  const primaryBase = resolveCommunityApiBase();
  const candidates = shouldTryRemoteFallback(primaryBase)
    ? [primaryBase, COMMUNITY_REMOTE_FALLBACK_BASE]
    : [primaryBase];

  for (const base of candidates) {
    try {
      const res = await fetchWithTimeout(
        `${base}/api/community/wishbox`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        timeoutMs,
      );
      if (res.status === 404 && candidates.length > 1 && base === '') continue;
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        receiptCode?: string;
        rateLimited?: boolean;
        message?: string;
      };
      if (res.ok && data?.ok) {
        return { ok: true, receiptCode: data.receiptCode || 'W-RECEIVED' };
      }
      return {
        ok: false,
        rateLimited: Boolean(data?.rateLimited || res.status === 429),
        message: data?.message || '小纸条没能投出去，请稍后再试',
      };
    } catch {
      // try fallback base if configured
    }
  }
  return { ok: false, message: '小猫暂时连不上网络，稍后再试' };
}
