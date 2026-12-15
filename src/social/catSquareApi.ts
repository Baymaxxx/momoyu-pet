import {
  OFFICIAL_SQUARE_CATS,
  generateSquareDisplayName,
  sanitizeSquareFriendCode,
  sanitizeSquareRecipe,
  sortAndFilterSquareCats,
  type SquareBreedId,
  type SquareCatCard,
  type SquareRecipe,
} from './catSquareData';

export const SQUARE_API_DEFAULT_BASE = 'https://www.dianmm.site/black-cat';
export const MY_PUBLISHED_CAT_KEY = 'momoyu_square_my_published_v1';
export const SQUARE_LOCAL_CATS_KEY = 'momoyu_square_local_cache_v1';
export const SQUARE_DEVICE_ID_KEY = 'momoyu_square_device_id_v1';

export interface PublishedSquareRecord {
  item: SquareCatCard;
  deleteToken: string;
  lastKnownPetCount: number;
}

export function resolveSquareApiBase(): string {
  try {
    const custom = (window as unknown as { __MOMOYU_SQUARE_API__?: string }).__MOMOYU_SQUARE_API__;
    if (custom && typeof custom === 'string') return custom.replace(/\/+$/, '');
  } catch {}
  return SQUARE_API_DEFAULT_BASE;
}

export function getSquareDeviceId(): string {
  try {
    const existing = localStorage.getItem(SQUARE_DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const created = `sq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(SQUARE_DEVICE_ID_KEY, created);
    return created;
  } catch {
    return 'sq_local_device';
  }
}

export function loadMyPublishedCat(): PublishedSquareRecord | null {
  try {
    const raw = localStorage.getItem(MY_PUBLISHED_CAT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PublishedSquareRecord;
    if (!parsed?.item?.id || !parsed.deleteToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveMyPublishedCat(rec: PublishedSquareRecord | null): void {
  try {
    if (!rec) localStorage.removeItem(MY_PUBLISHED_CAT_KEY);
    else localStorage.setItem(MY_PUBLISHED_CAT_KEY, JSON.stringify(rec));
  } catch {}
}

function loadLocalPetOverrides(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SQUARE_LOCAL_CATS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalPetOverride(id: string, count: number): void {
  try {
    const cur = loadLocalPetOverrides();
    cur[id] = count;
    localStorage.setItem(SQUARE_LOCAL_CATS_KEY, JSON.stringify(cur));
  } catch {}
}

export function getFallbackSquareList(opts: {
  sort?: 'popular' | 'latest';
  breed?: 'all' | SquareBreedId;
} = {}): SquareCatCard[] {
  const overrides = loadLocalPetOverrides();
  const mine = loadMyPublishedCat();
  const merged: SquareCatCard[] = [];
  if (mine?.item) {
    merged.push({
      ...mine.item,
      petCount: Math.max(mine.item.petCount, overrides[mine.item.id] || 0),
    });
  }
  for (const c of OFFICIAL_SQUARE_CATS) {
    merged.push({
      ...c,
      petCount: Math.max(c.petCount, overrides[c.id] || 0),
    });
  }
  return sortAndFilterSquareCats(merged, opts);
}

export async function fetchSquareList(opts: {
  sort?: 'popular' | 'latest';
  breed?: 'all' | SquareBreedId;
  timeoutMs?: number;
} = {}): Promise<{ items: SquareCatCard[]; fromRemote: boolean }> {
  const sort = opts.sort === 'latest' ? 'latest' : 'popular';
  const breed = opts.breed && opts.breed !== 'all' ? opts.breed : 'all';
  const base = resolveSquareApiBase();
  const url = `${base}/square/list?sort=${encodeURIComponent(sort)}&breed=${encodeURIComponent(breed)}`;
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 2400) : null;
  try {
    const res = await fetch(url, { method: 'GET', signal: ctrl?.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { items?: SquareCatCard[] };
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return { items: data.items, fromRemote: true };
    }
  } catch {
    // Graceful fallback to official 12 showcase cats + local published cat
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
  return { items: getFallbackSquareList({ sort, breed }), fromRemote: false };
}

export async function publishCatToSquare(payload: {
  breed: SquareBreedId;
  recipe: SquareRecipe;
  moodId: string;
  friendCode?: string | null;
}): Promise<{ ok: boolean; record?: PublishedSquareRecord; error?: string }> {
  const cleanRecipe = sanitizeSquareRecipe(payload.recipe);
  const cleanFriendCode = sanitizeSquareFriendCode(payload.friendCode);
  const reqBody = {
    breed: payload.breed,
    moodId: payload.moodId,
    recipe: cleanRecipe,
    ...(cleanFriendCode ? { friendCode: cleanFriendCode } : {}),
  };

  const base = resolveSquareApiBase();
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 3000) : null;
  try {
    const res = await fetch(`${base}/square/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
      signal: ctrl?.signal,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      item?: SquareCatCard;
      deleteToken?: string;
      message?: string;
    };
    if (res.ok && data?.ok && data.item && data.deleteToken) {
      const rec: PublishedSquareRecord = {
        item: data.item,
        deleteToken: data.deleteToken,
        lastKnownPetCount: data.item.petCount,
      };
      saveMyPublishedCat(rec);
      return { ok: true, record: rec };
    }
    if (res.status >= 400 && res.status < 500) {
      return { ok: false, error: data?.message || '晒猫内容不符合规范' };
    }
  } catch {
    // Offline/local fallback so user still gets complete local showcase experience
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }

  const seed = Date.now() % 10000;
  const localItem: SquareCatCard = {
    id: `local_${Date.now().toString(36)}`,
    displayName: generateSquareDisplayName(payload.breed, seed),
    breed: payload.breed,
    recipe: cleanRecipe,
    moodId: payload.moodId,
    petCount: 1,
    friendCode: cleanFriendCode,
    isOfficial: false,
    createdAt: Date.now(),
  };
  const rec: PublishedSquareRecord = {
    item: localItem,
    deleteToken: `local_tok_${Math.random().toString(36).slice(2, 14)}`,
    lastKnownPetCount: 1,
  };
  saveMyPublishedCat(rec);
  return { ok: true, record: rec };
}

export async function unpublishCatFromSquare(record: PublishedSquareRecord): Promise<{ ok: boolean }> {
  const base = resolveSquareApiBase();
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 2400) : null;
  try {
    if (!record.item.id.startsWith('local_')) {
      await fetch(`${base}/square/publish`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Square-Token': record.deleteToken,
        },
        body: JSON.stringify({ id: record.item.id, deleteToken: record.deleteToken }),
        signal: ctrl?.signal,
      });
    }
  } catch {
    // still clear local record
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
  saveMyPublishedCat(null);
  return { ok: true };
}

const clientPetCooldown = new Map<string, number>();

export async function petSquareCat(
  id: string,
  currentCount: number,
): Promise<{ ok: boolean; petCount: number; rateLimited?: boolean; message?: string }> {
  const now = Date.now();
  const lastAt = clientPetCooldown.get(id) || 0;
  if (now - lastAt < 10_000) {
    return {
      ok: false,
      rateLimited: true,
      petCount: currentCount,
      message: '小猫呼噜累啦，稍后再吸',
    };
  }
  clientPetCooldown.set(id, now);

  const base = resolveSquareApiBase();
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 2200) : null;
  try {
    const res = await fetch(`${base}/square/pet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, deviceId: getSquareDeviceId() }),
      signal: ctrl?.signal,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      petCount?: number;
      rateLimited?: boolean;
      message?: string;
    };
    if (res.status === 429) {
      return {
        ok: false,
        rateLimited: true,
        petCount: typeof data?.petCount === 'number' ? data.petCount : currentCount,
        message: data?.message || '小猫呼噜累啦，稍后再吸',
      };
    }
    if (res.ok && typeof data?.petCount === 'number') {
      saveLocalPetOverride(id, data.petCount);
      return { ok: true, petCount: data.petCount };
    }
  } catch {
    // Graceful local optimistic increment when gateway is unreachable
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
  const next = currentCount + 1;
  saveLocalPetOverride(id, next);
  return { ok: true, petCount: next };
}
