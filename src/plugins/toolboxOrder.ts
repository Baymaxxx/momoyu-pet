import { loadPluginKv, savePluginKv } from './registry';
import type { ToolboxPluginMeta } from './types';
import { CURSOR_ID, isWindowsCursorPlatform } from './windowEffects';

export const TOOLBOX_CUSTOM_ORDER_STORAGE_KEY = 'momoyu_toolbox_custom_order_v1';
export const TOOLBOX_CUSTOM_ORDER_KV_ID = 'toolbox-order';

export type ToolboxCategoryId = 'all' | 'installed' | 'companion' | 'share' | 'office';

/**
 * Spec 1.4: Deterministic default order (top 3 hard-locked; server activeCats must NEVER override).
 * Unknown future plugins automatically append at the end in catalog order.
 */
export const TOOLBOX_DEFAULT_ORDER: readonly string[] = [
  'travel-frog',          // 1. 硬锁第 1：旅行小背包
  'offwork-clock',        // 2. 硬锁第 2：下班倒计时
  'workday-money-drawer', // 3. 硬锁第 3：工位算账小抽屉
  'cat-habit-rpg',        // 4. 小猫自律打卡本
  'lunch-wheel',          // 5. 今天中午吃什么
  'cat-image-studio',     // 6. 猫爪压图工坊
  'paper-pdf-workshop',   // 7. 暖纸 PDF 小作坊
  'warm-receipt-maker',   // 8. 暖纸创意小票机
  'warm-card-studio',     // 9. 暖纸知识卡片
  'room-layout-sim',      // 10. 租房速测放不放得下
  'focus-timer',          // 11. 番茄喝水钟
  'desk-weather',         // 12. 窗边小天气
  'desk-calendar',        // 13. 暖纸桌历
];

/** Spec 1.2: Intent-based quick filter groups. */
export const TOOLBOX_CATEGORY_MAP: Record<Exclude<ToolboxCategoryId, 'all' | 'installed'>, readonly string[]> = {
  companion: [
    'travel-frog',
    'island-hop',
    'offwork-clock',
    'lunch-wheel',
    'focus-timer',
    'desk-weather',
    'desk-calendar',
    'ai-companion',
  ],
  share: [
    'workday-money-drawer',
    'cat-habit-rpg',
    'warm-receipt-maker',
    'warm-card-studio',
    'room-layout-sim',
  ],
  office: [
    'cat-image-studio',
    'paper-pdf-workshop',
  ],
};

/** Spec 1.3: Concise single-line subtitles (≤14 chars core meaning, instant scan). */
export const TOOLBOX_SHORT_SUBTITLES: Readonly<Record<string, string>> = {
  'island-hop': '锁屏时，跟你跳上灵动岛',
  'travel-frog': '戴草帽采风，寄回暖纸明信片',
  'offwork-clock': '离下班还有多久、发薪日倒数',
  'workday-money-drawer': '秒薪防窥、52周存钱与房贷速算',
  'cat-habit-rpg': '爪印打卡喂猫、36个10天集章',
  'lunch-wheel': '四类场景摇签，治好干饭选择困难',
  'cat-image-studio': '离线200KB压图、拼图与证件水印',
  'paper-pdf-workshop': '离线合并拆页、发票4合1拼版',
  'warm-receipt-maker': '摸鱼小票、领养证与锯齿存根',
  'warm-card-studio': '笔记秒排3:4无水印暖纸多页卡',
  'room-layout-sim': '测90°开门弧线、过道与家具尺寸',
  'focus-timer': '25分钟专注陪敲与45分钟喝水提醒',
  'desk-weather': '实时温度、带伞与穿搭轻提醒',
  'desk-calendar': '节假日倒数、月历与桌面小记',
  'desk-music-stage': '敲键弹钢琴名曲，一键切霓虹打碟',
  'cat-cursor': '9款贴纸小动物，可调大小与试玩',
  'ai-companion': 'AI 陪敲写码，报错完工提醒',
};

/** Spec 1.3: Subtle badges restricted to at most 4 featured tools to prevent visual noise. */
export const TOOLBOX_FOCUS_BADGES: Readonly<Record<string, string>> = {
  'travel-frog': '人气',
  'workday-money-drawer': '新上架',
  'cat-image-studio': '离线',
  'desk-music-stage': '新玩法',
};

export function getToolboxShortSubtitle(
  item: Pick<ToolboxPluginMeta, 'id' | 'subtitle'>,
  platform?: string,
): string {
  if (item.id === CURSOR_ID && isWindowsCursorPlatform(platform)) {
    return '三猫跟着系统箭头跑';
  }
  return TOOLBOX_SHORT_SUBTITLES[item.id] || item.subtitle;
}

export function getToolboxFocusBadge(id: string): string | null {
  return TOOLBOX_FOCUS_BADGES[id] ?? null;
}

export function matchesToolboxCategory(
  id: string,
  category: ToolboxCategoryId,
  enabledIds: readonly string[],
): boolean {
  if (category === 'all') return true;
  if (category === 'installed') return enabledIds.includes(id);
  return TOOLBOX_CATEGORY_MAP[category].includes(id);
}

function sanitizeOrderList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/**
 * Spec 1.4 & 1.5: Compute effective order for a given catalog.
 * - Without custom order: TOOLBOX_DEFAULT_ORDER first, unknown future items appended in catalog order.
 * - With custom order: valid saved IDs first in user's order, newly added catalog items appended in TOOLBOX_DEFAULT_ORDER then catalog order.
 */
export function resolveEffectiveToolboxOrder(
  catalogIds: readonly string[],
  customOrder?: readonly string[] | null,
): string[] {
  const validSet = new Set(catalogIds);
  const defaultRank = new Map<string, number>();
  TOOLBOX_DEFAULT_ORDER.forEach((id, idx) => defaultRank.set(id, idx));

  const catalogRank = new Map<string, number>();
  catalogIds.forEach((id, idx) => {
    if (!catalogRank.has(id)) catalogRank.set(id, idx);
  });

  const remaining = Array.from(validSet).sort((a, b) => {
    const ra = defaultRank.has(a) ? (defaultRank.get(a) as number) : Number.MAX_SAFE_INTEGER;
    const rb = defaultRank.has(b) ? (defaultRank.get(b) as number) : Number.MAX_SAFE_INTEGER;
    if (ra !== rb) return ra - rb;
    return (catalogRank.get(a) ?? 0) - (catalogRank.get(b) ?? 0);
  });

  const saved = sanitizeOrderList(customOrder).filter((id) => validSet.has(id));
  if (saved.length === 0) {
    return remaining;
  }

  const savedSet = new Set(saved);
  const appended = remaining.filter((id) => !savedSet.has(id));
  return [...saved, ...appended];
}

export function sortToolboxCatalog<T extends Pick<ToolboxPluginMeta, 'id'>>(
  catalog: readonly T[],
  customOrder?: readonly string[] | null,
): T[] {
  const byId = new Map<string, T>();
  const ids: string[] = [];
  for (const item of catalog) {
    if (!byId.has(item.id)) {
      byId.set(item.id, item);
      ids.push(item.id);
    }
  }
  const effectiveIds = resolveEffectiveToolboxOrder(ids, customOrder);
  return effectiveIds.map((id) => byId.get(id)!).filter(Boolean);
}

export function moveToolboxItemToTop(order: readonly string[], id: string): string[] {
  const idx = order.indexOf(id);
  if (idx <= 0) return [...order];
  return [id, ...order.slice(0, idx), ...order.slice(idx + 1)];
}

export function moveToolboxItemByOffset(
  order: readonly string[],
  id: string,
  delta: -1 | 1,
): string[] {
  const idx = order.indexOf(id);
  if (idx < 0) return [...order];
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= order.length) return [...order];
  const copy = [...order];
  const [moved] = copy.splice(idx, 1);
  copy.splice(nextIdx, 0, moved);
  return copy;
}

export function reorderToolboxItem(
  order: readonly string[],
  dragId: string,
  targetId: string,
  position: 'before' | 'after',
): string[] {
  if (!dragId || !targetId || dragId === targetId) return [...order];
  const fromIdx = order.indexOf(dragId);
  const toIdx = order.indexOf(targetId);
  if (fromIdx < 0 || toIdx < 0) return [...order];
  const without = order.filter((x) => x !== dragId);
  const targetIdx = without.indexOf(targetId);
  const insertAt = position === 'after' ? targetIdx + 1 : targetIdx;
  without.splice(insertAt, 0, dragId);
  return without;
}

export function loadCustomToolboxOrder(): string[] | null {
  try {
    const raw = window.localStorage.getItem(TOOLBOX_CUSTOM_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = sanitizeOrderList(JSON.parse(raw));
    return parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCustomToolboxOrder(order: readonly string[]): string[] {
  const clean = sanitizeOrderList(order);
  try {
    if (clean.length > 0) {
      window.localStorage.setItem(TOOLBOX_CUSTOM_ORDER_STORAGE_KEY, JSON.stringify(clean));
    } else {
      window.localStorage.removeItem(TOOLBOX_CUSTOM_ORDER_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota / private mode
  }
  void savePluginKv(TOOLBOX_CUSTOM_ORDER_KV_ID, clean).catch(() => {});
  return clean;
}

export function clearCustomToolboxOrder(): void {
  try {
    window.localStorage.removeItem(TOOLBOX_CUSTOM_ORDER_STORAGE_KEY);
  } catch {
    // ignore
  }
  void savePluginKv(TOOLBOX_CUSTOM_ORDER_KV_ID, []).catch(() => {});
}

export async function hydrateCustomToolboxOrderFromKv(): Promise<string[] | null> {
  const local = loadCustomToolboxOrder();
  if (local && local.length > 0) return local;
  try {
    const fromKv = await loadPluginKv<string[] | null>(TOOLBOX_CUSTOM_ORDER_KV_ID, null);
    const clean = sanitizeOrderList(fromKv);
    if (clean.length > 0) {
      try {
        window.localStorage.setItem(TOOLBOX_CUSTOM_ORDER_STORAGE_KEY, JSON.stringify(clean));
      } catch {}
      return clean;
    }
  } catch {
    // ignore
  }
  return null;
}
