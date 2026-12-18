/**
 * 「盲盒请一只加班猫来串门」（0 好友也能即刻体验双猫串门与合影）：
 * - 拉取现网猫猫广场在线猫池（2.4s 超时或离线自动无缝降级至 12 只官方猫）；
 * - 自动过滤自己与最近刚抽过的猫，每次盲盒随机抽 1 只带花色/配饰/工位心情的猫来桌面陪敲 60s；
 * - 全部字段严格走广场白名单枚举，无自由文本输入，且若对方开启串门码可一键递名片加为真搭子。
 */

import type { CatSkinConfig } from '../catSkins';
import type { AccessoryLoadout } from '../wardrobeTypes';
import { fetchSquareList, loadMyPublishedCat } from './catSquareApi';
import {
  buildLoadoutFromSquareCard,
  buildSkinConfigFromSquareCard,
  OFFICIAL_SQUARE_CATS,
  sanitizeSquareFriendCode,
  SQUARE_BREED_LABELS,
  SQUARE_MOOD_MAP,
  summarizeSquareAccessories,
  type SquareBreedId,
  type SquareCatCard,
  type SquareRecipe,
} from './catSquareData';
import type { StorageLike } from './partnerGiftBox';

export const BLINDBOX_HISTORY_STORAGE_KEY = 'momoyu_blindbox_visit_history_v1';
export const BLINDBOX_DEFAULT_VISIT_DURATION_MS = 60_000;
export const BLINDBOX_DEFAULT_TIMEOUT_MS = 2400;
const MAX_HISTORY_SIZE = 12;
const DEFAULT_AVOID_RECENT_COUNT = 6;

export type BlindBoxVisitMode = 'sync_typing' | 'cat_stack' | 'wave';

export interface BlindBoxCatVisitor {
  id: string;
  displayName: string;
  breed: SquareBreedId;
  breedLabel: string;
  moodId: string;
  moodLabel: string;
  accessorySummary: string;
  recipe: SquareRecipe;
  skin: CatSkinConfig;
  loadout: AccessoryLoadout;
  friendCode: string | null;
  isOfficial: boolean;
  fromRemote: boolean;
  petCount: number;
  visitDurationMs: number;
  drawnAt: number;
}

export interface BlindBoxHistoryEntry {
  id: string;
  displayName: string;
  breed: SquareBreedId;
  moodLabel: string;
  friendCode: string | null;
  drawnAt: number;
}

export interface DrawBlindBoxOptions {
  breed?: 'all' | SquareBreedId;
  myCatId?: string | null;
  myFriendCode?: string | null;
  excludeIds?: readonly string[];
  avoidRecentCount?: number;
  timeoutMs?: number;
  visitDurationMs?: number;
  storage?: StorageLike;
  rng?: () => number;
  now?: number;
  /** Optional custom square fetcher for unit tests or offline previews */
  fetcher?: (opts: {
    sort?: 'popular' | 'latest';
    breed?: 'all' | SquareBreedId;
    timeoutMs?: number;
  }) => Promise<{ items: SquareCatCard[]; fromRemote: boolean }>;
}

export interface DrawBlindBoxResult {
  visitor: BlindBoxCatVisitor;
  fromRemote: boolean;
  poolSize: number;
  history: BlindBoxHistoryEntry[];
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // ignore
  }
  try {
    const g = globalThis as unknown as { localStorage?: StorageLike };
    if (g.localStorage) return g.localStorage;
  } catch {
    // ignore
  }
  return null;
}

export function squareCardToBlindBoxVisitor(
  card: SquareCatCard,
  opts: { fromRemote?: boolean; visitDurationMs?: number; drawnAt?: number } = {},
): BlindBoxCatVisitor {
  const breed: SquareBreedId =
    card.breed === 'calico' || card.breed === 'black' ? card.breed : 'ragdoll';
  const moodPreset = SQUARE_MOOD_MAP.get(card.moodId);
  const moodId = moodPreset ? moodPreset.id : 'quiet_focus';
  const moodLabel = moodPreset ? moodPreset.label : '安静陪敲键盘';
  const friendCode = sanitizeSquareFriendCode(card.friendCode);
  return {
    id: card.id,
    displayName: card.displayName,
    breed,
    breedLabel: SQUARE_BREED_LABELS[breed] || '布偶',
    moodId,
    moodLabel,
    accessorySummary: summarizeSquareAccessories(card.recipe),
    recipe: card.recipe || { skin: {}, accessories: {} },
    skin: buildSkinConfigFromSquareCard(card),
    loadout: buildLoadoutFromSquareCard(card),
    friendCode,
    isOfficial: Boolean(card.isOfficial),
    fromRemote: Boolean(opts.fromRemote),
    petCount: Math.max(0, Math.round(Number(card.petCount) || 0)),
    visitDurationMs:
      typeof opts.visitDurationMs === 'number' && opts.visitDurationMs > 0
        ? Math.round(opts.visitDurationMs)
        : BLINDBOX_DEFAULT_VISIT_DURATION_MS,
    drawnAt: typeof opts.drawnAt === 'number' ? opts.drawnAt : Date.now(),
  };
}

/** 12 只官方兜底盲盒串门猫（断网/超时无缝降级） */
export const OFFICIAL_BLINDBOX_FALLBACK: readonly BlindBoxCatVisitor[] = OFFICIAL_SQUARE_CATS.map((card) =>
  squareCardToBlindBoxVisitor(card, { fromRemote: false, drawnAt: card.createdAt }),
);

export function getRecentBlindBoxHistory(
  opts: { storage?: StorageLike } = {},
): BlindBoxHistoryEntry[] {
  const store = opts.storage ?? getDefaultStorage();
  if (!store) return [];
  try {
    const raw = store.getItem(BLINDBOX_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: BlindBoxHistoryEntry[] = [];
    for (let i = 0; i < parsed.length && out.length < MAX_HISTORY_SIZE; i += 1) {
      const item = parsed[i] as Partial<BlindBoxHistoryEntry> | null;
      if (!item || typeof item.id !== 'string' || !item.id) continue;
      const breed: SquareBreedId =
        item.breed === 'calico' || item.breed === 'black' ? item.breed : 'ragdoll';
      out.push({
        id: item.id,
        displayName: typeof item.displayName === 'string' && item.displayName ? item.displayName : '工位小猫',
        breed,
        moodLabel: typeof item.moodLabel === 'string' && item.moodLabel ? item.moodLabel : '安静陪敲键盘',
        friendCode: sanitizeSquareFriendCode(item.friendCode),
        drawnAt: Number(item.drawnAt) || 0,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function saveBlindBoxHistory(entries: readonly BlindBoxHistoryEntry[], storage?: StorageLike): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  try {
    store.setItem(BLINDBOX_HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY_SIZE)));
  } catch {
    // ignore quota errors
  }
}

export function clearBlindBoxHistory(opts: { storage?: StorageLike } = {}): void {
  const store = opts.storage ?? getDefaultStorage();
  if (!store) return;
  try {
    if (typeof store.removeItem === 'function') {
      store.removeItem(BLINDBOX_HISTORY_STORAGE_KEY);
    } else {
      store.setItem(BLINDBOX_HISTORY_STORAGE_KEY, '[]');
    }
  } catch {
    // ignore
  }
}

async function fetchWithTimeout(
  fetcher: NonNullable<DrawBlindBoxOptions['fetcher']>,
  opts: { sort: 'latest'; breed: 'all' | SquareBreedId; timeoutMs: number },
): Promise<{ items: SquareCatCard[]; fromRemote: boolean }> {
  let timerId: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<null>((resolve) => {
    timerId = setTimeout(() => resolve(null), Math.max(50, opts.timeoutMs));
  });
  try {
    const result = await Promise.race([
      fetcher(opts).catch(() => null),
      timeoutPromise,
    ]);
    if (result && Array.isArray(result.items) && result.items.length > 0) {
      return result;
    }
  } finally {
    if (timerId !== null) clearTimeout(timerId);
  }
  const fallbackCards =
    opts.breed === 'all'
      ? OFFICIAL_SQUARE_CATS.slice()
      : OFFICIAL_SQUARE_CATS.filter((c) => c.breed === opts.breed);
  return {
    items: fallbackCards.length > 0 ? fallbackCards : OFFICIAL_SQUARE_CATS.slice(),
    fromRemote: false,
  };
}

/**
 * 盲盒随机抽 1 只在线/官方猫来桌面串门：
 * 1) 优先从现网猫猫广场拉取（2.4s 超时或离线自动兜底 12 只官方猫）；
 * 2) 自动剔除自己（已晒猫 ID、本人串门码与 excludeIds）；
 * 3) 自动避开最近抽过的猫（全部抽遍时自动放松为仅避开上一只），保证每次抽盒都有新鲜感。
 */
export async function drawBlindBoxVisitor(
  options: DrawBlindBoxOptions = {},
): Promise<DrawBlindBoxResult> {
  const breedFilter: 'all' | SquareBreedId =
    options.breed === 'ragdoll' || options.breed === 'calico' || options.breed === 'black'
      ? options.breed
      : 'all';
  const timeoutMs =
    typeof options.timeoutMs === 'number' && options.timeoutMs > 0
      ? options.timeoutMs
      : BLINDBOX_DEFAULT_TIMEOUT_MS;
  const visitDurationMs =
    typeof options.visitDurationMs === 'number' && options.visitDurationMs > 0
      ? options.visitDurationMs
      : BLINDBOX_DEFAULT_VISIT_DURATION_MS;
  const avoidRecentCount =
    typeof options.avoidRecentCount === 'number' && options.avoidRecentCount >= 0
      ? Math.floor(options.avoidRecentCount)
      : DEFAULT_AVOID_RECENT_COUNT;
  const rng = options.rng ?? Math.random;
  const now = typeof options.now === 'number' && Number.isFinite(options.now) ? options.now : Date.now();

  const fetcher = options.fetcher ?? fetchSquareList;
  const fetched = await fetchWithTimeout(fetcher, {
    sort: 'latest',
    breed: breedFilter,
    timeoutMs,
  });

  // Deduplicate by card id
  const seenIds = new Set<string>();
  const uniqueCards: SquareCatCard[] = [];
  for (let i = 0; i < fetched.items.length; i += 1) {
    const c = fetched.items[i];
    if (!c || typeof c.id !== 'string' || !c.id || seenIds.has(c.id)) continue;
    if (breedFilter !== 'all' && c.breed !== breedFilter) continue;
    seenIds.add(c.id);
    uniqueCards.push(c);
  }

  // Fallback to official 12 if remote list was empty after breed filter
  const sourceCards =
    uniqueCards.length > 0
      ? uniqueCards
      : (breedFilter === 'all'
          ? OFFICIAL_SQUARE_CATS.slice()
          : OFFICIAL_SQUARE_CATS.filter((c) => c.breed === breedFilter));

  // Build self-exclusion set
  const selfIds = new Set<string>();
  if (options.myCatId) selfIds.add(options.myCatId.trim());
  const publishedMine = options.storage ? null : loadMyPublishedCat();
  if (publishedMine?.item?.id) selfIds.add(publishedMine.item.id);
  if (options.excludeIds) {
    for (let i = 0; i < options.excludeIds.length; i += 1) {
      const id = options.excludeIds[i];
      if (id) selfIds.add(id.trim());
    }
  }
  const myCode = sanitizeSquareFriendCode(options.myFriendCode);

  const nonSelfCards = sourceCards.filter((card) => {
    if (selfIds.has(card.id)) return false;
    if (myCode && sanitizeSquareFriendCode(card.friendCode) === myCode) return false;
    return true;
  });

  const basePool =
    nonSelfCards.length > 0
      ? nonSelfCards
      : OFFICIAL_SQUARE_CATS.filter((c) => !selfIds.has(c.id));
  const safePool = basePool.length > 0 ? basePool : OFFICIAL_SQUARE_CATS.slice();

  // Filter out recently drawn cats
  const history = getRecentBlindBoxHistory({ storage: options.storage });
  const recentSet = new Set<string>();
  for (let i = 0; i < Math.min(avoidRecentCount, history.length); i += 1) {
    recentSet.add(history[i].id);
  }

  let candidates = safePool.filter((c) => !recentSet.has(c.id));
  if (candidates.length === 0 && history.length > 0) {
    // All cats visited recently: relax to avoid immediate back-to-back repeat only
    const lastId = history[0].id;
    const withoutImmediate = safePool.filter((c) => c.id !== lastId);
    candidates = withoutImmediate.length > 0 ? withoutImmediate : safePool;
  }

  const pickRand = Math.max(0, Math.min(0.999999, rng()));
  const chosenCard = candidates[Math.floor(pickRand * candidates.length)];
  const fromRemote = fetched.fromRemote && !chosenCard.isOfficial;
  const visitor = squareCardToBlindBoxVisitor(chosenCard, {
    fromRemote,
    visitDurationMs,
    drawnAt: now,
  });

  const nextEntry: BlindBoxHistoryEntry = {
    id: visitor.id,
    displayName: visitor.displayName,
    breed: visitor.breed,
    moodLabel: visitor.moodLabel,
    friendCode: visitor.friendCode,
    drawnAt: now,
  };
  const nextHistory = [nextEntry, ...history.filter((h) => h.id !== visitor.id)].slice(0, MAX_HISTORY_SIZE);
  saveBlindBoxHistory(nextHistory, options.storage);

  return {
    visitor,
    fromRemote: fetched.fromRemote,
    poolSize: safePool.length,
    history: nextHistory,
  };
}

/**
 * 构造盲盒访客的一键桌面串门事件载荷（可直接喂给 `petFriendStage.triggerVisit`
 * 或 `guestStage.enqueueVisit`，支持普通串门 / 60s 同频敲键 / 双猫叠叠乐）。
 */
export function buildBlindBoxVisitPayload(
  visitor: BlindBoxCatVisitor,
  mode: BlindBoxVisitMode = 'cat_stack',
): {
  kind: BlindBoxVisitMode;
  sender: string;
  senderId: string;
  breed: SquareBreedId;
  durationMs: number;
  moodLabel: string;
  friendCode: string | null;
  blindBoxVisitor: BlindBoxCatVisitor;
} {
  return {
    kind: mode,
    sender: visitor.displayName,
    senderId: `blindbox:${visitor.id}`,
    breed: visitor.breed,
    durationMs: visitor.visitDurationMs || BLINDBOX_DEFAULT_VISIT_DURATION_MS,
    moodLabel: visitor.moodLabel,
    friendCode: visitor.friendCode,
    blindBoxVisitor: visitor,
  };
}

export function canAddBlindBoxFriend(visitor: Pick<BlindBoxCatVisitor, 'friendCode'> | null | undefined): boolean {
  return Boolean(visitor && sanitizeSquareFriendCode(visitor.friendCode));
}
