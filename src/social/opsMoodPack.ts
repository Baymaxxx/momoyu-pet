import { getHotContentPack, onHotContentPackUpdated, type HotContentPack } from '../hotUpdateClient';

export type SeasonalSlot = 'headTop' | 'face' | 'neck' | 'deskProp';

export interface SeasonalAccessoryItem {
  id: string;
  name: string;
  slot: SeasonalSlot;
  badge?: string;
  enabled: boolean;
  defaultColor?: string;
  defaultAccent?: string;
}

export interface PetTouchQuoteGroups {
  mondayMorning: string[];
  midweekAfternoon: string[];
  fridayEvening: string[];
  lateNight: string[];
}

export interface WeeklyCardTemplate {
  headline: string;
  subline: string;
  stampText: string;
}

export interface OpsMoodPack {
  version: string;
  seasonalAccessories: SeasonalAccessoryItem[];
  petTouchQuotes: PetTouchQuoteGroups;
  weeklyCardTemplate: WeeklyCardTemplate;
}

export const QUIET_MODE_STORAGE_KEY = 'momoyu_quiet_cat_mode_v1';
export const WEEKLY_FOLD_DISMISSED_KEY = 'momoyu_weekly_fold_dismissed_week_v1';
export const TOUCH_NOTE_STATE_KEY = 'momoyu_touch_note_gate_v1';
export const WEEKLY_PETS_STORAGE_KEY = 'momoyu_weekly_pets_v1';

export const DEFAULT_OPS_MOOD_PACK: OpsMoodPack = {
  version: '2026.12-default',
  seasonalAccessories: [
    {
      id: 'winter-scarf',
      name: '冬至暖围巾',
      slot: 'neck',
      badge: '免费',
      enabled: true,
      defaultColor: '#d94f38',
      defaultAccent: '#faf0dc',
    },
    {
      id: 'xmas-antlers',
      name: '圣诞小鹿角',
      slot: 'headTop',
      badge: '免费',
      enabled: true,
      defaultColor: '#8c5634',
      defaultAccent: '#4f9d5a',
    },
    {
      id: 'monday-coffee',
      name: '续命咖啡杯',
      slot: 'deskProp',
      badge: '免费',
      enabled: true,
      defaultColor: '#fff9ec',
      defaultAccent: '#c87a42',
    },
    {
      id: 'friday-shades',
      name: '周五小墨镜',
      slot: 'face',
      badge: '免费',
      enabled: true,
      defaultColor: '#3b261b',
      defaultAccent: '#e4b857',
    },
  ],
  petTouchQuotes: {
    mondayMorning: [
      '慢慢来，先喝口热茶再开工呀',
      '新的一周，我在桌角陪着你呢',
      '刚摸的头很暖，今天会顺顺的',
    ],
    midweekAfternoon: [
      '眼睛累了就看看窗外十秒钟吧',
      '敲键盘辛苦啦，呼噜呼噜充电中',
      '别太绷着啦，允许自己发会儿呆',
      '你已经做得很好了，摸摸头',
    ],
    fridayEvening: [
      '再撑一小会儿，周末就在拐角啦',
      '天快黑啦，早点收工去吃好吃的',
      '这周全勤陪伴，给你颁朵小红花',
    ],
    lateNight: [
      '这么晚还在忙，早点休息呀',
      '夜深了，小猫替你守着最后一班',
    ],
  },
  weeklyCardTemplate: {
    headline: '这周也在你的电脑桌角',
    subline: '这周键盘敲得噼啪响，周末好好歇着呀。',
    stampText: '全勤陪敲',
  },
};

export function clampTouchQuote(raw: string): string {
  return String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, 14);
}

export function normalizeOpsMoodPack(raw: unknown): OpsMoodPack {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return DEFAULT_OPS_MOOD_PACK;
  }
  const src = raw as Record<string, unknown>;
  const validSlots = new Set<SeasonalSlot>(['headTop', 'face', 'neck', 'deskProp']);
  let seasonalAccessories = DEFAULT_OPS_MOOD_PACK.seasonalAccessories;
  if (Array.isArray(src.seasonalAccessories) && src.seasonalAccessories.length > 0) {
    const cleaned: SeasonalAccessoryItem[] = [];
    for (const item of src.seasonalAccessories) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim() : '';
      const slot = typeof obj.slot === 'string' && validSlots.has(obj.slot as SeasonalSlot)
        ? (obj.slot as SeasonalSlot)
        : null;
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 6) : '';
      if (!id || !slot || !name) continue;
      if (obj.enabled === false) continue;
      cleaned.push({
        id,
        name,
        slot,
        badge: typeof obj.badge === 'string' ? obj.badge.trim().slice(0, 2) : '免费',
        enabled: true,
        defaultColor: typeof obj.defaultColor === 'string' ? obj.defaultColor : undefined,
        defaultAccent: typeof obj.defaultAccent === 'string' ? obj.defaultAccent : undefined,
      });
    }
    if (cleaned.length > 0) seasonalAccessories = cleaned;
  }

  const cleanList = (arr: unknown, fallback: string[]): string[] => {
    if (!Array.isArray(arr)) return fallback;
    const list = arr
      .filter((s): s is string => typeof s === 'string')
      .map((s) => clampTouchQuote(s))
      .filter((s) => s.length > 0);
    return list.length > 0 ? list : fallback;
  };

  const qRaw = (src.petTouchQuotes && typeof src.petTouchQuotes === 'object'
    ? (src.petTouchQuotes as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const petTouchQuotes: PetTouchQuoteGroups = {
    mondayMorning: cleanList(qRaw.mondayMorning, DEFAULT_OPS_MOOD_PACK.petTouchQuotes.mondayMorning),
    midweekAfternoon: cleanList(qRaw.midweekAfternoon, DEFAULT_OPS_MOOD_PACK.petTouchQuotes.midweekAfternoon),
    fridayEvening: cleanList(qRaw.fridayEvening, DEFAULT_OPS_MOOD_PACK.petTouchQuotes.fridayEvening),
    lateNight: cleanList(qRaw.lateNight, DEFAULT_OPS_MOOD_PACK.petTouchQuotes.lateNight),
  };

  const wRaw = (src.weeklyCardTemplate && typeof src.weeklyCardTemplate === 'object'
    ? (src.weeklyCardTemplate as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const headline =
    typeof wRaw.headline === 'string' && wRaw.headline.trim()
      ? wRaw.headline.trim().slice(0, 14)
      : DEFAULT_OPS_MOOD_PACK.weeklyCardTemplate.headline;
  const subline =
    typeof wRaw.subline === 'string' && wRaw.subline.trim()
      ? wRaw.subline.trim().slice(0, 18)
      : DEFAULT_OPS_MOOD_PACK.weeklyCardTemplate.subline;
  const stampText =
    typeof wRaw.stampText === 'string' && wRaw.stampText.trim()
      ? wRaw.stampText.trim().slice(0, 6)
      : DEFAULT_OPS_MOOD_PACK.weeklyCardTemplate.stampText;

  return {
    version: typeof src.version === 'string' && src.version.trim() ? src.version.trim() : DEFAULT_OPS_MOOD_PACK.version,
    seasonalAccessories,
    petTouchQuotes,
    weeklyCardTemplate: { headline, subline, stampText },
  };
}

let cachedOpsPack: OpsMoodPack = DEFAULT_OPS_MOOD_PACK;

export function getCachedOpsMoodPack(): OpsMoodPack {
  return cachedOpsPack;
}

export async function loadOpsMoodPack(): Promise<OpsMoodPack> {
  try {
    const pack = await getHotContentPack();
    const raw = extractOpsMoodFromContentPack(pack);
    if (raw) {
      cachedOpsPack = normalizeOpsMoodPack(raw);
      return cachedOpsPack;
    }
  } catch {
    // fallback to built-in default pack
  }
  return cachedOpsPack;
}

export function extractOpsMoodFromContentPack(pack: HotContentPack | null | undefined): unknown {
  if (!pack?.pluginData || typeof pack.pluginData !== 'object') return null;
  const pd = pack.pluginData as Record<string, unknown>;
  return pd['ops-mood-pack'] ?? pd['opsMoodPack'] ?? null;
}

export async function subscribeOpsMoodPack(onChange: (pack: OpsMoodPack) => void): Promise<() => void> {
  const unlisten = await onHotContentPackUpdated((pack) => {
    const raw = extractOpsMoodFromContentPack(pack);
    if (raw) {
      cachedOpsPack = normalizeOpsMoodPack(raw);
      onChange(cachedOpsPack);
    }
  });
  return () => {
    unlisten?.();
  };
}

// --- Quiet Cat Mode ("安静养猫") ---
export function getQuietCatMode(): boolean {
  try {
    return localStorage.getItem(QUIET_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setQuietCatMode(enabled: boolean): void {
  try {
    localStorage.setItem(QUIET_MODE_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
  try {
    window.dispatchEvent(new CustomEvent('momoyu-quiet-mode-changed', { detail: { enabled } }));
  } catch {
    // ignore
  }
}

// --- Touch Note Low-Frequency Gate (Q5: <=25%, >=15min cooldown, <=6/day, <=14 chars) ---
export interface TouchNoteGateState {
  dateKey: string;
  countToday: number;
  lastShownAt: number;
}

export interface TouchNoteDecisionInput {
  quietMode: boolean;
  nowMs?: number;
  randomVal?: number;
  state: TouchNoteGateState;
  pack?: OpsMoodPack;
  forceShow?: boolean;
}

export interface TouchNoteDecisionResult {
  show: boolean;
  quote: string | null;
  nextState: TouchNoteGateState;
}

export const TOUCH_NOTE_MAX_PROBABILITY = 0.25;
export const TOUCH_NOTE_COOLDOWN_MS = 15 * 60 * 1000;
export const TOUCH_NOTE_DAILY_LIMIT = 6;

export function formatLocalDateKey(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function pickTouchQuoteForTime(now: Date, pack: OpsMoodPack = DEFAULT_OPS_MOOD_PACK, seed = 0): string {
  const day = now.getDay(); // 0 Sun .. 6 Sat
  const hour = now.getHours();
  let pool: string[];
  if (hour >= 22 || hour < 5) {
    pool = pack.petTouchQuotes.lateNight;
  } else if (day === 5 && hour >= 16) {
    pool = pack.petTouchQuotes.fridayEvening;
  } else if (day === 1 || hour < 11) {
    pool = pack.petTouchQuotes.mondayMorning;
  } else {
    pool = pack.petTouchQuotes.midweekAfternoon;
  }
  if (!pool || pool.length === 0) {
    pool = DEFAULT_OPS_MOOD_PACK.petTouchQuotes.midweekAfternoon;
  }
  const idx = Math.abs(Math.floor(seed)) % pool.length;
  return clampTouchQuote(pool[idx]);
}

export function evaluateTouchNoteTrigger(input: TouchNoteDecisionInput): TouchNoteDecisionResult {
  const nowMs = input.nowMs ?? Date.now();
  const now = new Date(nowMs);
  const dateKey = formatLocalDateKey(now);
  const baseState: TouchNoteGateState =
    input.state.dateKey === dateKey
      ? { ...input.state }
      : { dateKey, countToday: 0, lastShownAt: 0 };

  if (input.quietMode) {
    return { show: false, quote: null, nextState: baseState };
  }

  if (!input.forceShow) {
    if (baseState.countToday >= TOUCH_NOTE_DAILY_LIMIT) {
      return { show: false, quote: null, nextState: baseState };
    }
    if (baseState.lastShownAt > 0 && nowMs - baseState.lastShownAt < TOUCH_NOTE_COOLDOWN_MS) {
      return { show: false, quote: null, nextState: baseState };
    }
    const r = input.randomVal ?? Math.random();
    if (r > TOUCH_NOTE_MAX_PROBABILITY) {
      return { show: false, quote: null, nextState: baseState };
    }
  }

  const quote = pickTouchQuoteForTime(now, input.pack || cachedOpsPack, nowMs + baseState.countToday);
  return {
    show: true,
    quote,
    nextState: {
      dateKey,
      countToday: baseState.countToday + 1,
      lastShownAt: nowMs,
    },
  };
}

export function loadTouchNoteGateState(): TouchNoteGateState {
  const today = formatLocalDateKey(new Date());
  try {
    const raw = localStorage.getItem(TOUCH_NOTE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TouchNoteGateState>;
      if (parsed.dateKey === today) {
        return {
          dateKey: today,
          countToday: Number(parsed.countToday) || 0,
          lastShownAt: Number(parsed.lastShownAt) || 0,
        };
      }
    }
  } catch {
    // ignore
  }
  return { dateKey: today, countToday: 0, lastShownAt: 0 };
}

export function saveTouchNoteGateState(state: TouchNoteGateState): void {
  try {
    localStorage.setItem(TOUCH_NOTE_STATE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

// --- Cloud-Pet Glow Heart Cooldown (Q3: >=45s merge, 0 when quietMode) ---
export const CLOUD_HEART_COOLDOWN_MS = 45_000;

export function shouldTriggerCloudHeart(opts: {
  quietMode: boolean;
  delta: number;
  nowMs: number;
  lastTriggeredAt: number;
  force?: boolean;
}): boolean {
  if (opts.quietMode) return false;
  if (opts.delta <= 0 && !opts.force) return false;
  if (!opts.force && opts.lastTriggeredAt > 0 && opts.nowMs - opts.lastTriggeredAt < CLOUD_HEART_COOLDOWN_MS) {
    return false;
  }
  return true;
}

// --- Friday 17:00 - Sunday 23:59 Weekly Fold Visibility (Q5) ---
export function getIsoWeekKey(now: Date): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - (day - 1));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatWeekDateRange(now: Date): string {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = start.getDay() || 7;
  start.setDate(start.getDate() - (day - 1));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${start.getFullYear()}.${pad(start.getMonth() + 1)}.${pad(start.getDate())} – ${pad(end.getMonth() + 1)}.${pad(end.getDate())}`;
}

export function isWeeklyReportWindow(now: Date): boolean {
  const day = now.getDay(); // 0=Sun, 5=Fri, 6=Sat
  if (day === 6 || day === 0) return true;
  if (day === 5) {
    return now.getHours() >= 17;
  }
  return false;
}

export function shouldRenderWeeklyFoldBar(opts: {
  now: Date;
  quietMode: boolean;
  dismissedWeekKey?: string | null;
  autostartNudgeVisible?: boolean;
}): boolean {
  if (opts.quietMode) return false;
  if (opts.autostartNudgeVisible) return false;
  if (!isWeeklyReportWindow(opts.now)) return false;
  const wk = getIsoWeekKey(opts.now);
  if (opts.dismissedWeekKey && opts.dismissedWeekKey === wk) return false;
  return true;
}

export function getDismissedWeeklyFoldKey(): string | null {
  try {
    return localStorage.getItem(WEEKLY_FOLD_DISMISSED_KEY);
  } catch {
    return null;
  }
}

export function dismissWeeklyFoldForCurrentWeek(now: Date = new Date()): void {
  try {
    localStorage.setItem(WEEKLY_FOLD_DISMISSED_KEY, getIsoWeekKey(now));
  } catch {
    // ignore
  }
}

// --- Local Weekly Petting & Active Days Counter ---
export interface WeeklyCompanionActivity {
  weekKey: string;
  petCount: number;
  activeDays: string[];
}

export function loadWeeklyCompanionActivity(now: Date = new Date()): WeeklyCompanionActivity {
  const weekKey = getIsoWeekKey(now);
  const today = formatLocalDateKey(now);
  try {
    const raw = localStorage.getItem(WEEKLY_PETS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WeeklyCompanionActivity>;
      if (parsed.weekKey === weekKey) {
        const days = Array.isArray(parsed.activeDays)
          ? parsed.activeDays.filter((d): d is string => typeof d === 'string')
          : [];
        if (!days.includes(today)) days.push(today);
        return {
          weekKey,
          petCount: Math.max(0, Number(parsed.petCount) || 0),
          activeDays: days,
        };
      }
    }
  } catch {
    // ignore
  }
  return { weekKey, petCount: 0, activeDays: [today] };
}

export function recordWeeklyHeadPet(now: Date = new Date()): WeeklyCompanionActivity {
  const cur = loadWeeklyCompanionActivity(now);
  cur.petCount += 1;
  try {
    localStorage.setItem(WEEKLY_PETS_STORAGE_KEY, JSON.stringify(cur));
  } catch {
    // ignore
  }
  return cur;
}
