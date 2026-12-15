/**
 * 摸摸鱼《海边贝壳盲盒》纯情绪被动成长线：
 * - 100% 桌面活猫静默记账（0 红点、0 弹窗、0 强制气泡），所有开盒与熔炼入口收进伴侣面板；
 * - 3 类纯爱猫触发源：keys（每 1,000 键静默攒贝壳）、co_typing（60s 双猫同频狂打）、daily_pet（每日首次摸猫头呼噜）；
 * - 4 档稀有度（普通 72% / 稀有 22% / 史诗 5.5% 15抽保底 / 传说 0.5% 50抽保底）+ 重复自动转碎片 + 3 合 1 贝壳熔炉（75% 史诗 / 25% 传说）。
 */

import {
  BUILTIN_SHELL_LOOT_POOL,
  SHELL_RARITY_META,
  type ShellLootItem,
  type ShellLootRarity,
} from './shellLootPool';

export const SOLO_REWARDS_STORAGE_KEY = 'momoyu_solo_rewards_v2';
const LEGACY_SOLO_REWARDS_STORAGE_KEY = 'momoyu_solo_rewards_v1';
export const AUTOSTART_NUDGE_STORAGE_KEY = 'momoyu_autostart_nudge_v1';

export const SOLO_KEYS_PER_GIFT = 1000;
export const EPIC_PITY_THRESHOLD = 15;
export const LEGENDARY_PITY_THRESHOLD = 50;
export const SHELL_SHARDS_PER_SMELT = 3;
export const MAX_PENDING_SHELL_BOXES = 50;

export { SHELL_RARITY_META, BUILTIN_SHELL_LOOT_POOL };
export type { ShellLootItem, ShellLootRarity };

export type SoloRewardItem = ShellLootItem;
export const SOLO_REWARD_CATALOG: ShellLootItem[] = BUILTIN_SHELL_LOOT_POOL;

export type ShellBoxSource = 'keys' | 'co_typing' | 'daily_pet';

export interface PendingGiftBox {
  id: string;
  source: ShellBoxSource;
  /** 仅用于伴侣面板展示，绝不用于桌面活猫弹窗 */
  sourceLabel: string;
  createdAt: number;
}

export interface ShellDropRecord {
  itemId: string;
  name: string;
  rarity: ShellLootRarity;
  isDuplicate: boolean;
  shardsAwarded: number;
  fromSmelt?: boolean;
  imageUrl?: string;
  at: number;
}

export interface SoloRewardsState {
  version: 2;
  totalKeys: number;
  todayDate: string;
  todayKeys: number;
  lastKeyGiftMilestone: number;
  lastDailyPetDate: string;
  coTypingGiftsEarned: number;
  pendingBoxes: PendingGiftBox[];
  unlockedIds: string[];
  shellShards: number;
  totalOpens: number;
  pityEpic: number;
  pityLegendary: number;
  equippedWearable: string | null;
  equippedKeycap: string | null;
  equippedBadge: string | null;
  recentDrops: ShellDropRecord[];
}

export interface OpenShellBoxResult {
  opened: boolean;
  box: PendingGiftBox | null;
  reward: ShellLootItem | null;
  rarity: ShellLootRarity | null;
  isDuplicate: boolean;
  shardsAwarded: number;
  pityTriggered: 'epic' | 'legendary' | null;
  stampPointsAwarded: number;
}

export interface SmeltShellResult {
  smelted: boolean;
  reward: ShellLootItem | null;
  rarity: ShellLootRarity | null;
  isDuplicate: boolean;
  shardsSpent: number;
  stampPointsAwarded: number;
}

function todayStr(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function defaultSoloRewardsState(now = new Date()): SoloRewardsState {
  return {
    version: 2,
    totalKeys: 0,
    todayDate: todayStr(now),
    todayKeys: 0,
    lastKeyGiftMilestone: 0,
    lastDailyPetDate: '',
    coTypingGiftsEarned: 0,
    pendingBoxes: [],
    unlockedIds: [],
    shellShards: 0,
    totalOpens: 0,
    pityEpic: 0,
    pityLegendary: 0,
    equippedWearable: null,
    equippedKeycap: null,
    equippedBadge: null,
    recentDrops: [],
  };
}

function sanitizeSource(raw: unknown): ShellBoxSource {
  if (raw === 'co_typing' || raw === 'daily_pet') return raw;
  return 'keys';
}

function sourceLabelOf(source: ShellBoxSource): string {
  if (source === 'co_typing') return '双猫同频贝壳';
  if (source === 'daily_pet') return '每日摸头呼噜贝壳';
  return '千键海边贝壳';
}

export function loadSoloRewards(now = new Date()): SoloRewardsState {
  const base = defaultSoloRewardsState(now);
  try {
    if (typeof window === 'undefined' || !window.localStorage) return base;
    const rawV2 = window.localStorage.getItem(SOLO_REWARDS_STORAGE_KEY);
    if (rawV2) {
      const p = JSON.parse(rawV2) as Partial<SoloRewardsState>;
      const curDay = todayStr(now);
      const sameDay = p.todayDate === curDay;
      const pendingBoxes = Array.isArray(p.pendingBoxes)
        ? p.pendingBoxes
            .filter((b): b is PendingGiftBox => Boolean(b && typeof b.id === 'string'))
            .slice(-MAX_PENDING_SHELL_BOXES)
            .map((b) => {
              const src = sanitizeSource(b.source);
              return {
                id: b.id,
                source: src,
                sourceLabel: typeof b.sourceLabel === 'string' && b.sourceLabel ? b.sourceLabel : sourceLabelOf(src),
                createdAt: Number(b.createdAt) || now.getTime(),
              };
            })
        : [];
      return {
        ...base,
        ...p,
        version: 2,
        totalKeys: Math.max(0, Math.round(Number(p.totalKeys) || 0)),
        todayDate: curDay,
        todayKeys: sameDay ? Math.max(0, Math.round(Number(p.todayKeys) || 0)) : 0,
        lastKeyGiftMilestone: Math.max(0, Math.round(Number(p.lastKeyGiftMilestone) || 0)),
        lastDailyPetDate: typeof p.lastDailyPetDate === 'string' ? p.lastDailyPetDate : '',
        coTypingGiftsEarned: Math.max(0, Math.round(Number(p.coTypingGiftsEarned) || 0)),
        pendingBoxes,
        unlockedIds: Array.isArray(p.unlockedIds)
          ? Array.from(new Set(p.unlockedIds.filter((id): id is string => typeof id === 'string')))
          : [],
        shellShards: Math.max(0, Math.round(Number(p.shellShards) || 0)),
        totalOpens: Math.max(0, Math.round(Number(p.totalOpens) || 0)),
        pityEpic: Math.max(0, Math.round(Number(p.pityEpic) || 0)),
        pityLegendary: Math.max(0, Math.round(Number(p.pityLegendary) || 0)),
        recentDrops: Array.isArray(p.recentDrops) ? p.recentDrops.slice(-20) : [],
      };
    }

    // 平滑迁移旧版 v1 数据（丢弃旧 toolbox / pomodoro 源）
    const rawV1 = window.localStorage.getItem(LEGACY_SOLO_REWARDS_STORAGE_KEY);
    if (rawV1) {
      const v1 = JSON.parse(rawV1) as {
        totalKeys?: number;
        lastKeyGiftMilestone?: number;
        unlockedIds?: string[];
      };
      const totalKeys = Math.max(0, Math.round(Number(v1.totalKeys) || 0));
      return {
        ...base,
        totalKeys,
        lastKeyGiftMilestone: Math.max(
          Math.floor(totalKeys / SOLO_KEYS_PER_GIFT),
          Math.round(Number(v1.lastKeyGiftMilestone) || 0),
        ),
        unlockedIds: Array.isArray(v1.unlockedIds)
          ? v1.unlockedIds.filter((id): id is string => typeof id === 'string')
          : [],
      };
    }
    return base;
  } catch {
    return base;
  }
}

export function saveSoloRewards(state: SoloRewardsState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SOLO_REWARDS_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore quota errors
  }
}

/**
 * 静默记录键盘敲击数：每满 1,000 键静默入账 1 枚海边贝壳（绝不触发桌面活猫弹窗）。
 */
export function recordSoloKeystrokesInState(
  state: SoloRewardsState,
  delta: number,
  now = new Date(),
): PendingGiftBox | null {
  const safe = Math.max(0, Math.round(delta));
  if (safe === 0) return null;
  const curDay = todayStr(now);
  if (state.todayDate !== curDay) {
    state.todayDate = curDay;
    state.todayKeys = 0;
  }
  state.totalKeys += safe;
  state.todayKeys += safe;

  const currentMilestone = Math.floor(state.totalKeys / SOLO_KEYS_PER_GIFT);
  if (currentMilestone > state.lastKeyGiftMilestone) {
    const earned = Math.min(10, currentMilestone - state.lastKeyGiftMilestone);
    state.lastKeyGiftMilestone = currentMilestone;
    let lastBox: PendingGiftBox | null = null;
    for (let i = 0; i < earned; i += 1) {
      const box: PendingGiftBox = {
        id: `shell-keys-${currentMilestone - earned + i + 1}-${now.getTime()}-${i}`,
        source: 'keys',
        sourceLabel: sourceLabelOf('keys'),
        createdAt: now.getTime(),
      };
      state.pendingBoxes = [...state.pendingBoxes.slice(-(MAX_PENDING_SHELL_BOXES - 1)), box];
      lastBox = box;
    }
    return lastBox;
  }
  return null;
}

/**
 * 与工位搭子完成 60s 双猫同频狂打，静默额外掉 1 枚双人贝壳。
 */
export function recordCoTypingGiftInState(
  state: SoloRewardsState,
  now = new Date(),
): PendingGiftBox {
  state.coTypingGiftsEarned += 1;
  const box: PendingGiftBox = {
    id: `shell-cotype-${state.coTypingGiftsEarned}-${now.getTime()}`,
    source: 'co_typing',
    sourceLabel: sourceLabelOf('co_typing'),
    createdAt: now.getTime(),
  };
  state.pendingBoxes = [...state.pendingBoxes.slice(-(MAX_PENDING_SHELL_BOXES - 1)), box];
  return box;
}

/**
 * 每日首次摸猫头呼噜，静默掉 1 枚欢迎贝壳（每天限 1 次）。
 */
export function recordDailyPetGiftInState(
  state: SoloRewardsState,
  now = new Date(),
): PendingGiftBox | null {
  const today = todayStr(now);
  if (state.lastDailyPetDate === today) return null;
  state.lastDailyPetDate = today;
  const box: PendingGiftBox = {
    id: `shell-pet-${today}`,
    source: 'daily_pet',
    sourceLabel: sourceLabelOf('daily_pet'),
    createdAt: now.getTime(),
  };
  state.pendingBoxes = [...state.pendingBoxes.slice(-(MAX_PENDING_SHELL_BOXES - 1)), box];
  return box;
}

function rollRarityWithPity(
  pityEpic: number,
  pityLegendary: number,
  rng: () => number,
): { rarity: ShellLootRarity; pityTriggered: 'epic' | 'legendary' | null } {
  // 50 抽传说硬保底优先
  if (pityLegendary + 1 >= LEGENDARY_PITY_THRESHOLD) {
    return { rarity: 'legendary', pityTriggered: 'legendary' };
  }
  // 15 抽史诗及以上硬保底
  const rawRoll = Math.max(0, Math.min(0.9999999, rng())) * 100;
  if (pityEpic + 1 >= EPIC_PITY_THRESHOLD) {
    // 仍有 0.5% 自然出传说机会，其余保底出史诗
    if (rawRoll < SHELL_RARITY_META.legendary.weight) {
      return { rarity: 'legendary', pityTriggered: null };
    }
    return { rarity: 'epic', pityTriggered: 'epic' };
  }
  // 正常 4 档概率：传说 0.5% / 史诗 5.5% / 稀有 22% / 普通 72%
  if (rawRoll < 0.5) return { rarity: 'legendary', pityTriggered: null };
  if (rawRoll < 6.0) return { rarity: 'epic', pityTriggered: null };
  if (rawRoll < 28.0) return { rarity: 'rare', pityTriggered: null };
  return { rarity: 'common', pityTriggered: null };
}

function pickFromRarityPool(
  pool: ShellLootItem[],
  rarity: ShellLootRarity,
  owned: Set<string>,
  preferUnowned: boolean,
  rng: () => number,
): ShellLootItem | null {
  const tierItems = pool.filter((item) => item.rarity === rarity);
  const candidates = tierItems.length > 0 ? tierItems : pool;
  if (candidates.length === 0) return null;
  if (preferUnowned) {
    const unowned = candidates.filter((item) => !owned.has(item.id));
    if (unowned.length > 0) {
      const idx = Math.floor(Math.max(0, Math.min(0.9999999, rng())) * unowned.length);
      return unowned[idx];
    }
  }
  const idx = Math.floor(Math.max(0, Math.min(0.9999999, rng())) * candidates.length);
  return candidates[idx];
}

function pointsForRarity(rarity: ShellLootRarity, isDuplicate: boolean): number {
  if (isDuplicate) return 4;
  if (rarity === 'legendary') return 25;
  if (rarity === 'epic') return 15;
  if (rarity === 'rare') return 10;
  return 6;
}

/**
 * 单开 1 枚海边贝壳盲盒：
 * - 支持 4 档概率 + 15 抽史诗硬保底 + 50 抽传说硬保底；
 * - 抽到已拥有配饰自动转为「海边贝壳碎片 +1」。
 */
export function openGiftBoxInState(
  state: SoloRewardsState,
  boxId?: string,
  now = new Date(),
  pool: ShellLootItem[] = BUILTIN_SHELL_LOOT_POOL,
  rng: () => number = Math.random,
): OpenShellBoxResult {
  if (state.pendingBoxes.length === 0) {
    return {
      opened: false,
      box: null,
      reward: null,
      rarity: null,
      isDuplicate: false,
      shardsAwarded: 0,
      pityTriggered: null,
      stampPointsAwarded: 0,
    };
  }

  const idx = boxId ? state.pendingBoxes.findIndex((b) => b.id === boxId) : 0;
  const targetIdx = idx >= 0 ? idx : 0;
  const [box] = state.pendingBoxes.splice(targetIdx, 1);

  const activePool = pool.length > 0 ? pool : BUILTIN_SHELL_LOOT_POOL;
  const { rarity, pityTriggered } = rollRarityWithPity(state.pityEpic, state.pityLegendary, rng);
  const owned = new Set(state.unlockedIds);

  // 史诗与传说优先给未拥有，普通/稀有允许自然重复以稳定产出贝壳碎片
  const preferUnowned = rarity === 'epic' || rarity === 'legendary';
  const picked = pickFromRarityPool(activePool, rarity, owned, preferUnowned, rng);

  state.totalOpens += 1;
  if (rarity === 'legendary') {
    state.pityLegendary = 0;
    state.pityEpic = 0;
  } else if (rarity === 'epic') {
    state.pityEpic = 0;
    state.pityLegendary += 1;
  } else {
    state.pityEpic += 1;
    state.pityLegendary += 1;
  }

  if (!picked) {
    return {
      opened: true,
      box,
      reward: null,
      rarity,
      isDuplicate: false,
      shardsAwarded: 0,
      pityTriggered,
      stampPointsAwarded: 6,
    };
  }

  const isDuplicate = owned.has(picked.id);
  let shardsAwarded = 0;
  if (isDuplicate) {
    shardsAwarded = 1;
    state.shellShards += 1;
  } else {
    state.unlockedIds = [...state.unlockedIds, picked.id];
    if (picked.slot === 'badge' && !state.equippedBadge) {
      state.equippedBadge = picked.id;
    } else if ((picked.slot === 'headTop' || picked.slot === 'face' || picked.slot === 'neck') && !state.equippedWearable) {
      state.equippedWearable = picked.id;
    } else if (picked.slot === 'keycap' && !state.equippedKeycap) {
      state.equippedKeycap = picked.id;
    }
  }

  const dropRec: ShellDropRecord = {
    itemId: picked.id,
    name: picked.name,
    rarity: picked.rarity,
    isDuplicate,
    shardsAwarded,
    imageUrl: picked.imageUrl,
    at: now.getTime(),
  };
  state.recentDrops = [dropRec, ...state.recentDrops].slice(0, 20);

  return {
    opened: true,
    box,
    reward: picked,
    rarity: picked.rarity,
    isDuplicate,
    shardsAwarded,
    pityTriggered,
    stampPointsAwarded: pointsForRarity(picked.rarity, isDuplicate),
  };
}

/**
 * 一键连开全部待开海边贝壳（复刻下班拆一摞快递的集中爽感）。
 */
export function openAllGiftBoxesInState(
  state: SoloRewardsState,
  now = new Date(),
  pool: ShellLootItem[] = BUILTIN_SHELL_LOOT_POOL,
  rng: () => number = Math.random,
): OpenShellBoxResult[] {
  const results: OpenShellBoxResult[] = [];
  const count = state.pendingBoxes.length;
  for (let i = 0; i < count; i += 1) {
    const res = openGiftBoxInState(state, undefined, now, pool, rng);
    if (!res.opened) break;
    results.push(res);
  }
  return results;
}

/**
 * 3 合 1 海边贝壳熔炉：
 * - 消耗 3 枚「海边贝壳碎片」；
 * - 75% 必出未拥有史诗、25% 直出传说（优先未拥有）；
 * - 若目标稀有度已全收集，则顺延至另一高稀有度未拥有项；若史诗+传说全收集，仍优雅保底产出高稀有项并返还互动值。
 */
export function smeltShellShardsInState(
  state: SoloRewardsState,
  now = new Date(),
  pool: ShellLootItem[] = BUILTIN_SHELL_LOOT_POOL,
  rng: () => number = Math.random,
): SmeltShellResult {
  if (state.shellShards < SHELL_SHARDS_PER_SMELT) {
    return {
      smelted: false,
      reward: null,
      rarity: null,
      isDuplicate: false,
      shardsSpent: 0,
      stampPointsAwarded: 0,
    };
  }

  state.shellShards -= SHELL_SHARDS_PER_SMELT;
  const activePool = pool.length > 0 ? pool : BUILTIN_SHELL_LOOT_POOL;
  const owned = new Set(state.unlockedIds);

  const roll = Math.max(0, Math.min(0.9999999, rng()));
  const targetRarity: ShellLootRarity = roll < 0.25 ? 'legendary' : 'epic';
  const fallbackRarity: ShellLootRarity = targetRarity === 'legendary' ? 'epic' : 'legendary';

  const unownedTarget = activePool.filter((item) => item.rarity === targetRarity && !owned.has(item.id));
  const unownedFallback = activePool.filter((item) => item.rarity === fallbackRarity && !owned.has(item.id));

  let picked: ShellLootItem | null = null;
  if (unownedTarget.length > 0) {
    picked = unownedTarget[Math.floor(Math.max(0, Math.min(0.9999999, rng())) * unownedTarget.length)];
  } else if (unownedFallback.length > 0) {
    picked = unownedFallback[Math.floor(Math.max(0, Math.min(0.9999999, rng())) * unownedFallback.length)];
  } else {
    // 史诗与传说已全部集齐：优雅兜底从目标高稀有档返场并给额外互动值
    picked = pickFromRarityPool(activePool, targetRarity, owned, false, rng);
  }

  if (!picked) {
    return {
      smelted: true,
      reward: null,
      rarity: targetRarity,
      isDuplicate: false,
      shardsSpent: SHELL_SHARDS_PER_SMELT,
      stampPointsAwarded: 15,
    };
  }

  const isDuplicate = owned.has(picked.id);
  if (!isDuplicate) {
    state.unlockedIds = [...state.unlockedIds, picked.id];
  }

  const dropRec: ShellDropRecord = {
    itemId: picked.id,
    name: picked.name,
    rarity: picked.rarity,
    isDuplicate,
    shardsAwarded: 0,
    fromSmelt: true,
    imageUrl: picked.imageUrl,
    at: now.getTime(),
  };
  state.recentDrops = [dropRec, ...state.recentDrops].slice(0, 20);

  return {
    smelted: true,
    reward: picked,
    rarity: picked.rarity,
    isDuplicate,
    shardsSpent: SHELL_SHARDS_PER_SMELT,
    stampPointsAwarded: isDuplicate ? 18 : pointsForRarity(picked.rarity, false) + 5,
  };
}

export function getSoloKeyProgress(state: SoloRewardsState): {
  inCycle: number;
  target: number;
  pct: number;
  toEpicPity: number;
  toLegendaryPity: number;
} {
  const inCycle = state.totalKeys % SOLO_KEYS_PER_GIFT;
  return {
    inCycle,
    target: SOLO_KEYS_PER_GIFT,
    pct: Math.min(100, Math.round((inCycle / SOLO_KEYS_PER_GIFT) * 100)),
    toEpicPity: Math.max(1, EPIC_PITY_THRESHOLD - state.pityEpic),
    toLegendaryPity: Math.max(1, LEGENDARY_PITY_THRESHOLD - state.pityLegendary),
  };
}

// ─── Gentle Autostart Nudge State ────────────────────────────────────────────
interface AutostartNudgeState {
  eligible: boolean;
  dismissed: boolean;
}

function loadAutostartNudge(): AutostartNudgeState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { eligible: false, dismissed: false };
    }
    const raw = window.localStorage.getItem(AUTOSTART_NUDGE_STORAGE_KEY);
    if (!raw) return { eligible: false, dismissed: false };
    const p = JSON.parse(raw) as Partial<AutostartNudgeState>;
    return { eligible: Boolean(p.eligible), dismissed: Boolean(p.dismissed) };
  } catch {
    return { eligible: false, dismissed: false };
  }
}

function saveAutostartNudge(s: AutostartNudgeState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUTOSTART_NUDGE_STORAGE_KEY, JSON.stringify(s));
    }
  } catch {
    // ignore
  }
}

export function markAutostartNudgeEligible(): void {
  const cur = loadAutostartNudge();
  if (!cur.eligible && !cur.dismissed) {
    saveAutostartNudge({ eligible: true, dismissed: false });
  }
}

export function shouldShowAutostartNudge(autoStartEnabled: boolean): boolean {
  if (autoStartEnabled) return false;
  const cur = loadAutostartNudge();
  return cur.eligible && !cur.dismissed;
}

export function dismissAutostartNudge(): void {
  const cur = loadAutostartNudge();
  saveAutostartNudge({ ...cur, dismissed: true });
}
