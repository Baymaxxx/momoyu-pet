import { isValidStickerId } from './stickerMeta';

export const STICKER_STORE_STORAGE_KEY = 'momoyu_partner_stickers_v1';
export const MAX_COLLECTION_NAME_LEN = 8;
export const MAX_RECENT_STICKERS = 5;
export const MAX_COLLECTIONS = 12;
export const COLLECTION_NAME_SUGGESTIONS = ['摸鱼专用', '干饭催人', '哄搭子'] as const;

export interface StickerCollection {
  id: string;
  name: string;
  stickerIds: string[];
  createdAt: number;
}

export interface StickerStoreState {
  version: 1;
  favorites: string[];
  collections: StickerCollection[];
  recentIds: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // ignore storage restrictions
  }
  return null;
}

function dedupeValidIds(list: unknown, maxLen?: number): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (!id || seen.has(id) || !isValidStickerId(id)) continue;
    seen.add(id);
    out.push(id);
    if (maxLen !== undefined && out.length >= maxLen) break;
  }
  return out;
}

export function sanitizeCollectionName(raw: string): string {
  const clean = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return Array.from(clean).slice(0, MAX_COLLECTION_NAME_LEN).join('').trim();
}

export function createDefaultStickerState(): StickerStoreState {
  return {
    version: 1,
    favorites: [],
    collections: [],
    recentIds: [],
  };
}

export function normalizeStickerState(raw: unknown): StickerStoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultStickerState();
  }
  const obj = raw as Record<string, unknown>;
  const favorites = dedupeValidIds(obj.favorites);
  const recentIds = dedupeValidIds(obj.recentIds, MAX_RECENT_STICKERS);
  const collections: StickerCollection[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(obj.collections)) {
    for (const item of obj.collections) {
      if (collections.length >= MAX_COLLECTIONS) break;
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : '';
      const name = sanitizeCollectionName(typeof rec.name === 'string' ? rec.name : '');
      if (!id || !name || seenIds.has(id)) continue;
      seenIds.add(id);
      const createdAt =
        typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
          ? rec.createdAt
          : Date.now();
      collections.push({
        id,
        name,
        stickerIds: dedupeValidIds(rec.stickerIds),
        createdAt,
      });
    }
  }
  return {
    version: 1,
    favorites,
    collections,
    recentIds,
  };
}

export function loadStickerState(storage: StorageLike | null = getDefaultStorage()): StickerStoreState {
  if (!storage) return createDefaultStickerState();
  try {
    const raw = storage.getItem(STICKER_STORE_STORAGE_KEY);
    if (!raw) return createDefaultStickerState();
    return normalizeStickerState(JSON.parse(raw));
  } catch {
    return createDefaultStickerState();
  }
}

export function saveStickerState(
  state: StickerStoreState,
  storage: StorageLike | null = getDefaultStorage(),
): StickerStoreState {
  const normalized = normalizeStickerState(state);
  if (storage) {
    try {
      storage.setItem(STICKER_STORE_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // ignore quota error
    }
  }
  return normalized;
}

export function isStickerFavorited(state: StickerStoreState, stickerId: string): boolean {
  return state.favorites.includes(stickerId);
}

export function isStickerCollectedAnywhere(state: StickerStoreState, stickerId: string): boolean {
  if (state.favorites.includes(stickerId)) return true;
  return state.collections.some((col) => col.stickerIds.includes(stickerId));
}

export function toggleFavoriteSticker(
  state: StickerStoreState,
  stickerId: string,
): { state: StickerStoreState; added: boolean } {
  if (!isValidStickerId(stickerId)) {
    return { state, added: false };
  }
  const exists = state.favorites.includes(stickerId);
  const favorites = exists
    ? state.favorites.filter((id) => id !== stickerId)
    : [stickerId, ...state.favorites];
  return {
    state: { ...state, favorites },
    added: !exists,
  };
}

export function recordRecentSticker(
  state: StickerStoreState,
  stickerId: string,
): StickerStoreState {
  if (!isValidStickerId(stickerId)) return state;
  const recentIds = [stickerId, ...state.recentIds.filter((id) => id !== stickerId)].slice(
    0,
    MAX_RECENT_STICKERS,
  );
  return { ...state, recentIds };
}

export function createCollection(
  state: StickerStoreState,
  rawName: string,
  initialStickerIds: string[] = [],
  now = Date.now(),
): { state: StickerStoreState; collection: StickerCollection | null; error?: string } {
  const name = sanitizeCollectionName(rawName);
  if (!name) {
    return { state, collection: null, error: '请输入合集名称' };
  }
  if (state.collections.length >= MAX_COLLECTIONS) {
    return { state, collection: null, error: `最多新建 ${MAX_COLLECTIONS} 个自建合集` };
  }
  if (state.collections.some((c) => c.name === name)) {
    return { state, collection: null, error: '已有同名合集啦' };
  }
  let suffix = 0;
  let id = `col_${now.toString(36)}`;
  while (state.collections.some((c) => c.id === id)) {
    suffix += 1;
    id = `col_${now.toString(36)}_${suffix}`;
  }
  const collection: StickerCollection = {
    id,
    name,
    stickerIds: dedupeValidIds(initialStickerIds),
    createdAt: now,
  };
  return {
    state: {
      ...state,
      collections: [...state.collections, collection],
    },
    collection,
  };
}

export function renameCollection(
  state: StickerStoreState,
  collectionId: string,
  rawName: string,
): { state: StickerStoreState; ok: boolean; error?: string } {
  const name = sanitizeCollectionName(rawName);
  if (!name) {
    return { state, ok: false, error: '名称不能为空' };
  }
  const target = state.collections.find((c) => c.id === collectionId);
  if (!target) {
    return { state, ok: false, error: '合集不存在' };
  }
  if (state.collections.some((c) => c.id !== collectionId && c.name === name)) {
    return { state, ok: false, error: '已有同名合集啦' };
  }
  return {
    state: {
      ...state,
      collections: state.collections.map((c) => (c.id === collectionId ? { ...c, name } : c)),
    },
    ok: true,
  };
}

export function deleteCollection(
  state: StickerStoreState,
  collectionId: string,
): { state: StickerStoreState; deleted: boolean } {
  const next = state.collections.filter((c) => c.id !== collectionId);
  if (next.length === state.collections.length) {
    return { state, deleted: false };
  }
  return {
    state: { ...state, collections: next },
    deleted: true,
  };
}

export function toggleStickerInCollection(
  state: StickerStoreState,
  collectionId: string,
  stickerId: string,
): { state: StickerStoreState; added: boolean } {
  if (!isValidStickerId(stickerId)) return { state, added: false };
  const target = state.collections.find((c) => c.id === collectionId);
  if (!target) return { state, added: false };
  const exists = target.stickerIds.includes(stickerId);
  const nextIds = exists
    ? target.stickerIds.filter((id) => id !== stickerId)
    : [...target.stickerIds, stickerId];
  return {
    state: {
      ...state,
      collections: state.collections.map((c) =>
        c.id === collectionId ? { ...c, stickerIds: nextIds } : c,
      ),
    },
    added: !exists,
  };
}

export function removeStickerFromCollection(
  state: StickerStoreState,
  collectionId: string,
  stickerId: string,
): StickerStoreState {
  return {
    ...state,
    collections: state.collections.map((c) =>
      c.id === collectionId
        ? { ...c, stickerIds: c.stickerIds.filter((id) => id !== stickerId) }
        : c,
    ),
  };
}

export function moveStickerInCollection(
  state: StickerStoreState,
  collectionId: string,
  stickerId: string,
  direction: -1 | 1,
): StickerStoreState {
  const target = state.collections.find((c) => c.id === collectionId);
  if (!target) return state;
  const idx = target.stickerIds.indexOf(stickerId);
  if (idx < 0) return state;
  const nextIdx = idx + direction;
  if (nextIdx < 0 || nextIdx >= target.stickerIds.length) return state;
  const nextIds = [...target.stickerIds];
  [nextIds[idx], nextIds[nextIdx]] = [nextIds[nextIdx], nextIds[idx]];
  return {
    ...state,
    collections: state.collections.map((c) =>
      c.id === collectionId ? { ...c, stickerIds: nextIds } : c,
    ),
  };
}

export function getCollectionsContainingSticker(
  state: StickerStoreState,
  stickerId: string,
): StickerCollection[] {
  return state.collections.filter((c) => c.stickerIds.includes(stickerId));
}

export function exportStickerState(state: StickerStoreState): string {
  return JSON.stringify(normalizeStickerState(state), null, 2);
}

export function importStickerState(
  rawJson: string,
): { ok: true; state: StickerStoreState } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '无效的表情收藏数据格式' };
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.version !== undefined && obj.version !== 1) {
      return { ok: false, error: '不支持的表情收藏数据版本' };
    }
    return { ok: true, state: normalizeStickerState(obj) };
  } catch {
    return { ok: false, error: 'JSON 解析失败' };
  }
}
