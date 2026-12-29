/**
 * 摸摸鱼官网零第三方依赖轻量匿名埋点模块（Privacy-first）
 * - 仅收集随机匿名访客 ID（localStorage UUID），绝不采集用户文件内容或明文 IP。
 * - 优先走 navigator.sendBeacon（降级 fetch keepalive），全程静默吞错，离线自动跳过。
 */

import type { Door } from '../web/door';

export const WEB_ANALYTICS_ENDPOINT = 'https://www.dianmm.site/black-cat/analytics/web';

const ANON_ID_KEY = 'momoyu_web_anon_id_v1';
const ATTR_SESSION_KEY = 'momoyu_web_attr_v1';

const SELF_REF_HOSTS = new Set([
  'momoyu.dianmm.site',
  'lingjidan.cn',
  'www.lingjidan.cn',
  'dianmm.site',
  'www.dianmm.site',
  'localhost',
  '127.0.0.1',
]);

export type WebAnalyticsEventName =
  | 'web_pv'
  | 'web_engage'
  | 'web_challenge_start'
  | 'web_mobile_copy_link'
  | 'web_download_click'
  | 'web_tool_use'
  | 'web_badge_share'
  | 'web_demo_action';

export type WebScalarValue = string | number | boolean;
export type WebProps = Record<string, WebScalarValue | null | undefined>;

const INTERNAL_SRC_RE =
  /^(?:geo_(?:guide|purr|catage|age)|seo_[a-z0-9_-]+|web_(?:footer|cat|play|home|nav|tools)|cat_(?:test|badge)|invite|home_[a-z0-9_-]+|nav_[a-z0-9_-]+|footer_[a-z0-9_-]+|tool_[a-z0-9_-]+|internal_[a-z0-9_-]+)$/i;

export function isInternalSrcTag(raw: string | null | undefined): boolean {
  const token = cleanToken(raw, 48);
  return Boolean(token && INTERNAL_SRC_RE.test(token));
}

function isSelfReferrer(referrerRaw?: string): boolean {
  const raw = referrerRaw ?? (typeof document !== 'undefined' ? document.referrer : '');
  if (!raw) return false;
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return Boolean(host && SELF_REF_HOSTS.has(host));
  } catch {
    return false;
  }
}

export interface WebAttribution {
  utm_source?: string;
  src?: string;
  internal_src?: string;
  utm_medium?: string;
  utm_campaign?: string;
  ref_host?: string;
  os: 'macOS' | 'Windows' | 'iOS' | 'Android' | 'Linux' | 'Other';
  device: 'desktop' | 'mobile';
}

let memoryAnonId = '';
let cachedAttr: WebAttribution | null = null;
let lastPvKey = '';
let challengeId = '';
let challengeStage = '';

const DEMO_SECTION_CODE: Record<string, string> = {
  hero: 'h',
  folders: 'f',
  switch: 's',
  visit: 'v',
  skeleton: 'k',
  ecosystem: 'e',
};
let demoLastSection = '';
const demoSectionCodes = new Set<string>();
let demoActions = 0;

export function setDemoAttribution(patch: {
  lastSection?: string;
  sections?: string[];
  actions?: number;
}): void {
  if (patch.lastSection !== undefined) {
    demoLastSection = cleanToken(patch.lastSection, 24);
    const code = DEMO_SECTION_CODE[demoLastSection];
    if (code) demoSectionCodes.add(code);
  }
  if (Array.isArray(patch.sections)) {
    demoSectionCodes.clear();
    for (const sec of patch.sections) {
      const code = DEMO_SECTION_CODE[sec] || cleanToken(sec, 4);
      if (code) demoSectionCodes.add(code);
    }
  }
  if (typeof patch.actions === 'number' && Number.isFinite(patch.actions) && patch.actions >= 0) {
    demoActions = Math.min(999, Math.floor(patch.actions));
  }
}

export function recordDemoInteraction(section: string): void {
  const clean = cleanToken(section, 24);
  if (!clean) return;
  demoLastSection = clean;
  const code = DEMO_SECTION_CODE[clean] || clean.slice(0, 1);
  if (code) demoSectionCodes.add(code);
  demoActions = Math.min(999, demoActions + 1);
}

export function getDemoAttributionProps(): WebProps {
  if (demoActions <= 0 && !demoLastSection) return {};
  const out: WebProps = {};
  if (demoLastSection) out.demo_last_section = demoLastSection;
  if (demoSectionCodes.size > 0) out.demo_sections = Array.from(demoSectionCodes).join(',');
  if (demoActions > 0) out.demo_actions = demoActions;
  return out;
}

export function detectBrowser(ua = navigator.userAgent): string {
  if (/xiaohongshu|redapp|xhs\/|xhsdiscover/i.test(ua)) return 'xiaohongshu';
  if (/micromessenger/i.test(ua)) return 'wechat';
  if (/edg(e|a|ios)?\//i.test(ua)) return 'edge';
  if (/firefox|fxios/i.test(ua)) return 'firefox';
  if (/chrome|crios/i.test(ua)) return 'chrome';
  return /safari/i.test(ua) ? 'safari' : 'other';
}

export function startChallenge(seconds: number): void {
  challengeId = Math.random().toString(36).slice(2, 14);
  challengeStage = 'start';
  trackWebEvent('web_challenge_start', { seconds });
}

function cleanToken(raw: string | null | undefined, maxLen = 64): string {
  if (!raw) return '';
  return String(raw)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function detectWebOs(uaRaw?: string, platformRaw?: string, maxTouchPoints = 0): WebAttribution['os'] {
  const ua = (uaRaw ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')) || '';
  const plat = (platformRaw ?? (typeof navigator !== 'undefined' ? navigator.platform : '')) || '';
  const touchPts =
    maxTouchPoints ||
    (typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0);
  if (/iPhone|iPad|iPod/i.test(ua) || (plat === 'MacIntel' && touchPts > 1)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS X/i.test(ua) || /Mac/i.test(plat)) return 'macOS';
  if (/Windows|Win32|Win64/i.test(ua) || /Win/i.test(plat)) return 'Windows';
  if (/Linux/i.test(ua) || /Linux/i.test(plat)) return 'Linux';
  return 'Other';
}

export function detectWebDevice(
  uaRaw?: string,
  platformRaw?: string,
  maxTouchPoints = 0,
  innerWidthRaw?: number,
): WebAttribution['device'] {
  const ua = (uaRaw ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')) || '';
  const plat = (platformRaw ?? (typeof navigator !== 'undefined' ? navigator.platform : '')) || '';
  const touchPts =
    maxTouchPoints ||
    (typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0);
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return 'mobile';
  if (plat === 'MacIntel' && touchPts > 1) return 'mobile';
  const width = innerWidthRaw ?? (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const coarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  if (coarse && width < 760) return 'mobile';
  return 'desktop';
}

export function extractRefHost(referrerRaw?: string): string {
  const raw = referrerRaw ?? (typeof document !== 'undefined' ? document.referrer : '');
  if (!raw) return '';
  try {
    const host = new URL(raw).hostname.toLowerCase();
    if (!host || SELF_REF_HOSTS.has(host) || !/^[a-z0-9.-]+$/i.test(host) || /^[\d.]+$/.test(host)) return '';
    return cleanToken(host, 64);
  } catch {
    return '';
  }
}

export function normalizeWebPath(pathnameRaw?: string): string {
  const raw = pathnameRaw ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  let p = String(raw || '/').split('?')[0].split('#')[0].trim() || '/';
  if (!p.startsWith('/')) p = `/${p}`;
  // Unify Shanghai mirror (/momoyu/...) and EdgeOne root (/...) into identical canonical paths
  if (p === '/momoyu' || p === '/momoyu/') {
    p = '/';
  } else if (p.startsWith('/momoyu/')) {
    p = p.slice('/momoyu'.length);
  }
  p = p.replace(/\/index\.html$/i, '/');
  p = p.replace(/\/{2,}/g, '/');
  if (p !== '/' && !p.endsWith('/')) p = `${p}/`;
  return cleanToken(p, 80) || '/';
}

export function classifyDownloadTarget(href: string, fallback = 'desktop_cta'): string {
  const low = String(href || '').toLowerCase();
  if (low.includes('chromewebstore.google.com')) return 'chrome_ext_store';
  if (low.includes('momoyu-pet-chrome-') && low.endsWith('.zip')) return 'chrome_ext_zip';
  if (low.includes('brew install')) return 'homebrew_copy';
  if (low.includes('scoop install') || low.includes('scoop-momoyu') || low === 'scoop_copy') return 'scoop_copy';
  if ((low.includes('winget install') && low.includes('9mwj1r4vjp6s')) || low === 'winget_store_copy') {
    return 'winget_store_copy';
  }
  if (low.includes('ai-install.md') || low === 'ai_prompt_copy') return 'ai_prompt_copy';
  if (low.includes('install.sh') || low === 'ai_install_sh') return 'ai_install_sh';
  if (low.includes('install.ps1') || low === 'ai_install_ps1') return 'ai_install_ps1';
  if (low.includes('apps.microsoft.com') || low.startsWith('ms-windows-store://')) return 'ms_store';
  if (low.includes('github.com') && low.includes('/releases')) return 'github_releases';
  if (low.includes('github.com')) return 'github';
  if (low.endsWith('.dmg') || low.includes('_macos.dmg')) return 'mac_dmg';
  if (low.endsWith('.exe') || low.includes('setup.exe')) return 'win_exe';
  if (low.endsWith('.zip') || low.includes('windows_x64.zip')) return 'win_zip';
  if (low.startsWith('momoyu://')) return 'open_app';
  return fallback;
}

export function extractAttribution(input: {
  search?: string;
  referrer?: string;
  stored?: Partial<WebAttribution> | null;
  ua?: string;
  platform?: string;
  maxTouchPoints?: number;
  innerWidth?: number;
}): WebAttribution {
  const params = new URLSearchParams(input.search || '');
  const rawUtmSource = cleanToken(params.get('utm_source'), 48);
  const rawSrc = cleanToken(params.get('src'), 48);
  const urlSource = rawUtmSource || rawSrc;
  const urlMedium = cleanToken(params.get('utm_medium'), 48);
  const urlCampaign = cleanToken(params.get('utm_campaign'), 64);
  const refHost = extractRefHost(input.referrer || '');
  const selfRef = isSelfReferrer(input.referrer || '');
  const prev = input.stored && typeof input.stored === 'object' ? input.stored : {};

  const attr: WebAttribution = {
    os: detectWebOs(input.ua, input.platform, input.maxTouchPoints),
    device: detectWebDevice(input.ua, input.platform, input.maxTouchPoints, input.innerWidth),
  };

  const prevUtmSource = cleanToken(prev.utm_source || prev.src, 48);
  const prevSrc = cleanToken(prev.src, 48);
  const prevInternalSrc = cleanToken(prev.internal_src, 48);
  const prevMedium = cleanToken(prev.utm_medium, 48);
  const prevCampaign = cleanToken(prev.utm_campaign, 64);
  const storedRef = cleanToken(prev.ref_host, 64);
  const validStoredRef =
    /^[a-z0-9.-]+$/i.test(storedRef) && !/^[\d.]+$/.test(storedRef) ? storedRef : '';
  const finalRef = validStoredRef || refHost;

  const hasExternalPrevUtm = Boolean(prevUtmSource && !isInternalSrcTag(prevUtmSource));
  const hasExternalContext = Boolean(hasExternalPrevUtm || finalRef);
  const incomingIsInternalNav = Boolean(
    urlSource &&
      (isInternalSrcTag(urlSource) || (selfRef && !rawUtmSource && Boolean(rawSrc))),
  );

  let utmSource = '';
  let srcTag = '';
  let internalSrc = prevInternalSrc;
  let utmMedium = prevMedium;
  let utmCampaign = prevCampaign;

  if (hasExternalContext && incomingIsInternalNav) {
    // Internal navigation (?src=geo_guide / ?src=seo_mac / self-referral) must NEVER clobber
    // first-touch external utm_source or external ref_host in sessionStorage.
    utmSource = hasExternalPrevUtm ? prevUtmSource : '';
    srcTag = prevSrc && !isInternalSrcTag(prevSrc) ? prevSrc : '';
    internalSrc = rawSrc || rawUtmSource || prevInternalSrc;
  } else if (hasExternalPrevUtm && selfRef) {
    // Preserve first-touch external attribution on any same-site navigation.
    utmSource = prevUtmSource;
    srcTag = prevSrc;
    if (rawSrc && rawSrc !== prevSrc) internalSrc = rawSrc;
  } else {
    const hasFreshUtm = Boolean(urlSource || urlMedium || urlCampaign);
    utmSource = hasFreshUtm ? urlSource : prevUtmSource;
    srcTag = rawSrc || (hasFreshUtm ? '' : prevSrc);
    utmMedium = hasFreshUtm ? urlMedium : prevMedium;
    utmCampaign = hasFreshUtm ? urlCampaign : prevCampaign;
  }

  if (utmSource) attr.utm_source = utmSource;
  if (srcTag) attr.src = srcTag;
  if (internalSrc) attr.internal_src = internalSrc;
  if (utmMedium) attr.utm_medium = utmMedium;
  if (utmCampaign) attr.utm_campaign = utmCampaign;
  if (finalRef) attr.ref_host = finalRef;
  return attr;
}

export function resetWebAnalyticsCacheForTest(): void {
  cachedAttr = null;
  lastPvKey = '';
}

function getOrCreateWebAnonId(): string {
  try {
    const existing = window.localStorage.getItem(ANON_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) return existing;
    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 14)}`;
    window.localStorage.setItem(ANON_ID_KEY, fresh);
    return fresh;
  } catch {
    if (!memoryAnonId) {
      memoryAnonId = `wm${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    }
    return memoryAnonId;
  }
}

function getOrUpdateAttribution(door?: Door): WebAttribution {
  if (cachedAttr) return cachedAttr;
  let stored: Partial<WebAttribution> | null = null;
  try {
    const raw = window.sessionStorage.getItem(ATTR_SESSION_KEY);
    if (raw) stored = JSON.parse(raw) as Partial<WebAttribution>;
  } catch {}
  const attr = extractAttribution({
    search: !door && typeof window !== 'undefined' ? window.location.search : '',
    referrer: typeof document !== 'undefined' ? document.referrer : '',
    stored: door ? null : stored,
  });
  // The issued path is the campaign, including when coming from another page on this host.
  if (door) attr.src = attr.utm_source = 'door_' + door;
  cachedAttr = attr;
  try {
    window.sessionStorage.setItem(ATTR_SESSION_KEY, JSON.stringify(attr));
  } catch {}
  return attr;
}

function sanitizeProps(props: WebProps): Record<string, WebScalarValue> {
  const clean: Record<string, WebScalarValue> = {};
  let count = 0;
  for (const [k, v] of Object.entries(props)) {
    if (count >= 20) break;
    if (!/^[a-zA-Z0-9_]{1,32}$/.test(k)) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') {
      const s = cleanToken(v, 100);
      if (s) {
        clean[k] = s;
        count += 1;
      }
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      clean[k] = v;
      count += 1;
    } else if (typeof v === 'boolean') {
      clean[k] = v;
      count += 1;
    }
  }
  return clean;
}

function sendPayload(events: Array<{ name: WebAnalyticsEventName; props: Record<string, WebScalarValue> }>): void {
  try {
    if (typeof window === 'undefined' || events.length === 0) return;
    if (['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    const attr = getOrUpdateAttribution();
    const payload = JSON.stringify({
      anonId: getOrCreateWebAnonId(),
      platform: attr.device === 'mobile' ? 'web_mobile' : 'web_desktop',
      events: events.slice(0, 20),
    });

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon(WEB_ANALYTICS_ENDPOINT, blob)) {
          return;
        }
      } catch {}
    }

    if (typeof fetch === 'function') {
      void fetch(WEB_ANALYTICS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: payload,
        keepalive: true,
        mode: 'cors',
        credentials: 'omit',
      }).catch(() => {});
    }
  } catch {
    // Strictly silent: telemetry errors must never disturb page UX or console
  }
}

// Batch nearby events and flush on backgrounding, including bfcache entry.
type PendingEvent = Parameters<typeof sendPayload>[0][number];
const pending: PendingEvent[] = [];
function flush() {
  if (pending.length) sendPayload(pending.splice(0, 20));
}
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}

export function trackWebEvent(name: WebAnalyticsEventName, extraProps: WebProps = {}): void {
  try {
    const attr = getOrUpdateAttribution();
    const host = typeof window !== 'undefined' ? cleanToken(window.location.hostname, 64) : '';
    const demoAttr =
      name === 'web_download_click' || name === 'web_mobile_copy_link'
        ? getDemoAttributionProps()
        : {};
    const safeExtra: WebProps = { ...extraProps };
    const hasExternalAttr = Boolean(
      (attr.utm_source && !isInternalSrcTag(attr.utm_source)) || attr.ref_host,
    );
    if (hasExternalAttr) {
      const extraUtm =
        typeof safeExtra.utm_source === 'string' ? cleanToken(safeExtra.utm_source, 48) : '';
      const extraSrc = typeof safeExtra.src === 'string' ? cleanToken(safeExtra.src, 48) : '';
      if (extraUtm && isInternalSrcTag(extraUtm)) {
        delete safeExtra.utm_source;
        if (!safeExtra.internal_src) safeExtra.internal_src = extraUtm;
      }
      if (extraSrc && isInternalSrcTag(extraSrc)) {
        delete safeExtra.src;
        if (!safeExtra.internal_src) safeExtra.internal_src = extraSrc;
      }
    }
    const merged: WebProps = {
      path: lastPvKey.split('|')[0] || normalizeWebPath(),
      os: attr.os.toLowerCase(),
      browser: detectBrowser(),
      referrer_host: attr.ref_host || 'direct',
      ...(challengeId ? { challengeId, challengeStage } : {}),
      device: attr.device,
      ...(host ? { host } : {}),
      ...(attr.utm_source ? { utm_source: attr.utm_source } : {}),
      ...(attr.src ? { src: attr.src } : {}),
      ...(attr.internal_src ? { internal_src: attr.internal_src } : {}),
      ...(attr.utm_medium ? { utm_medium: attr.utm_medium } : {}),
      ...(attr.utm_campaign ? { utm_campaign: attr.utm_campaign } : {}),
      ...(attr.ref_host ? { ref_host: attr.ref_host } : {}),
      ...demoAttr,
      ...safeExtra,
    };
    const sanitized = sanitizeProps(merged);
    if (
      typeof window !== 'undefined' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(window.location.hostname)
    ) {
      const w = window as unknown as { __MOMOYU_WEB_ANALYTICS_LOG__?: PendingEvent[] };
      (w.__MOMOYU_WEB_ANALYTICS_LOG__ ??= []).push({ name, props: sanitized });
      if (w.__MOMOYU_WEB_ANALYTICS_LOG__.length > 120) w.__MOMOYU_WEB_ANALYTICS_LOG__.shift();
    }
    pending.push({ name, props: sanitized });
    if (pending.length >= 20 || document.visibilityState === 'hidden' ||
        name === 'web_download_click' || name === 'web_engage' || name === 'web_mobile_copy_link') flush();
    else if (pending.length === 1) {
      if (window.requestIdleCallback) window.requestIdleCallback(flush, {timeout: 1000});
      else window.setTimeout(flush, 200);
    }
  } catch {}
}

export function trackWebPageView(options?: { pagePath?: string; toolId?: string }): void {
  try {
    const path = options?.pagePath ? normalizeWebPath(options.pagePath) : normalizeWebPath();
    const key = `${path}|${options?.toolId || ''}`;
    if (key === lastPvKey) return;
    lastPvKey = key;
    watchEngagement(path);
    trackWebEvent('web_pv', {
      path,
      ...(options?.toolId ? { toolId: options.toolId } : {}),
    });
  } catch {}
}

let stopEngagement: (() => void) | undefined;
function watchEngagement(path: string): void {
  stopEngagement?.();
  const start = performance.now();
  let max = 0;
  function measure() {
    const range = document.documentElement.scrollHeight - window.innerHeight;
    max = Math.max(max, range > 0 ? Math.min(100, Math.round(window.scrollY * 100 / range)) : 100);
  }
  function hidden() {
    if (document.visibilityState === 'hidden') finish();
  }
  function finish() {
    if (stopEngagement !== finish) return;
    stopEngagement = undefined;
    window.removeEventListener('scroll', measure);
    window.removeEventListener('pagehide', finish);
    document.removeEventListener('visibilitychange', hidden);
    measure();
    trackWebEvent('web_engage', {
      path, dwell_sec: Math.min(1800, Math.floor((performance.now() - start) / 1000)), max_scroll_pct: max,
    });
  }
  stopEngagement = finish;
  window.addEventListener('scroll', measure, { passive: true });
  window.addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', hidden);
}

export function initWebAnalytics(options?: { pagePath?: string; toolId?: string; door?: Door }): WebAttribution {
  const attr = getOrUpdateAttribution(options?.door);
  trackWebPageView(options);
  return attr;
}

export function trackDownloadClick(target: string, placement: string, extraProps: WebProps = {}): void {
  trackWebEvent('web_download_click', {
    target,
    placement,
    ...extraProps,
  });
}

export function trackToolUse(toolId: string, action: string, extraProps: WebProps = {}): void {
  trackWebEvent('web_tool_use', {
    toolId,
    action,
    ...extraProps,
  });
}

export function trackBadgeShare(action: string, extraProps: WebProps = {}): void {
  if (challengeId && extraProps.timed !== false) challengeStage = action;
  trackWebEvent('web_badge_share', {
    action,
    ...extraProps,
  });
}

export function trackMobileCopyLink(extraProps: WebProps = {}): void {
  trackWebEvent('web_mobile_copy_link', extraProps);
}

export function trackDemoAction(
  section: string,
  action: string,
  extraProps: WebProps = {},
  opts?: { countAsInteraction?: boolean },
): void {
  const passive = action === 'section_view' || action === 'auto_preview' || action === 'roam_auto_start';
  if (opts?.countAsInteraction ?? !passive) {
    recordDemoInteraction(section);
  }
  trackWebEvent('web_demo_action', {
    section,
    action,
    ...extraProps,
  });
}
