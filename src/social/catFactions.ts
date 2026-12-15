/**
 * 三猫极轻周阵营赛（黑米 / 花卷 / 奶盖）：
 * - 零隐私风险：仅聚合 { faction: 'black' | 'calico' | 'ragdoll', delta, weekKey }，绝不上传按键内容、应用名或个人身份；
 * - 周一 0 点自动切换周键并结算：冠军派系可在伴侣面板免费领取「冠军海边限定贴纸」；
 * - 离线或无网关时平滑使用本地缓存 + 本地累计敲击，永不报错。
 */

export type CatFactionId = 'black' | 'calico' | 'ragdoll';

export interface CatFactionMeta {
  id: CatFactionId;
  catName: string;
  breedLabel: string;
  factionTitle: string;
  motto: string;
  barColor: string;
  softBg: string;
  posterQuotes: string[];
}

export const CAT_FACTIONS: Record<CatFactionId, CatFactionMeta> = {
  black: {
    id: 'black',
    catName: '黑米',
    breedLabel: '小黑猫',
    factionTitle: '体面摆烂派',
    motto: '准点合盖，面无表情地把活干完',
    barColor: '#3A3431',
    softBg: '#EFECE8',
    posterQuotes: [
      '黑米点评：敲得挺体面，到点记得合电脑。',
      '黑米点评：别慌，这班有我蹲桌角替你扛着。',
      '黑米点评：今日呼噜已达标，适合海边吹风。',
    ],
  },
  calico: {
    id: 'calico',
    catName: '花卷',
    breedLabel: '三花猫',
    factionTitle: '搞事社牛派',
    motto: '敲键带风，顺便去搭子屏幕串个门',
    barColor: '#E46835',
    softBg: '#FCE8DE',
    posterQuotes: [
      '花卷点评：手速起飞啦！快喊工位搭子来同频！',
      '花卷点评：这波贝壳手气不错，发群炫耀一下喵！',
      '花卷点评：干完这阵就去海边晒太阳，冲鸭！',
    ],
  },
  ragdoll: {
    id: 'ragdoll',
    catName: '奶盖',
    breedLabel: '布偶猫',
    factionTitle: '温柔治愈派',
    motto: '软乎乎呼噜充电，心情绝不内耗',
    barColor: '#5A89A8',
    softBg: '#E5F0F7',
    posterQuotes: [
      '奶盖点评：辛苦啦，把脑袋借你靠一下呼噜充电～',
      '奶盖点评：慢慢敲也没关系，我在桌角一直陪着你。',
      '奶盖点评：软乎乎贴贴，今天的贝壳一定藏着好运！',
    ],
  },
};

export const CAT_FACTION_ORDER: CatFactionId[] = ['black', 'calico', 'ragdoll'];

export interface FactionStanding {
  id: CatFactionId;
  catName: string;
  factionTitle: string;
  keys: number;
  sharePct: number;
  rank: number;
}

export interface FactionWeeklyBoard {
  weekKey: string;
  totalKeys: number;
  factions: FactionStanding[];
  leader: CatFactionId;
  source: 'remote' | 'local';
  updatedAt: number;
}

export interface LocalFactionCache {
  weekKey: string;
  totals: Record<CatFactionId, number>;
  myWeekKeys: number;
  lastWeekKey?: string;
  lastWeekLeader?: CatFactionId;
  claimedChampionWeeks: string[];
  remoteBoard?: FactionWeeklyBoard;
}

const FACTION_CACHE_KEY = 'momoyu_cat_factions_v1';

/**
 * 将任意猫品种 ID 归属到官方三猫阵营之一。
 */
export function resolveCatFaction(breedId?: string | null): CatFactionId {
  const clean = String(breedId || '').trim().toLowerCase();
  if (clean === 'black' || clean === 'heimi' || clean.includes('black')) return 'black';
  if (clean === 'calico' || clean === 'huajuan' || clean.includes('calico') || clean.includes('orange')) {
    return 'calico';
  }
  return 'ragdoll';
}

/**
 * 按本地时间周一 0 点作为周界，计算 ISO 周键 `YYYY-Www`（例如 `2026-W51`）。
 */
export function getIsoWeekKey(now = new Date()): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = date.getDay() || 7; // Monday = 1 .. Sunday = 7
  date.setDate(date.getDate() + 4 - day);
  const yearStart = new Date(date.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${date.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getPreviousIsoWeekKey(now = new Date()): string {
  const prev = new Date(now.getTime() - 7 * 86400000);
  return getIsoWeekKey(prev);
}

export function buildFactionBoard(
  weekKey: string,
  totals: Record<CatFactionId, number>,
  source: 'remote' | 'local',
  now = Date.now(),
): FactionWeeklyBoard {
  const safeTotals: Record<CatFactionId, number> = {
    black: Math.max(0, Math.round(Number(totals.black) || 0)),
    calico: Math.max(0, Math.round(Number(totals.calico) || 0)),
    ragdoll: Math.max(0, Math.round(Number(totals.ragdoll) || 0)),
  };
  const totalKeys = safeTotals.black + safeTotals.calico + safeTotals.ragdoll;
  const sorted = [...CAT_FACTION_ORDER].sort((a, b) => safeTotals[b] - safeTotals[a]);
  const factions: FactionStanding[] = sorted.map((id, idx) => {
    const keys = safeTotals[id];
    const sharePct = totalKeys > 0 ? Math.round((keys / totalKeys) * 100) : 33;
    return {
      id,
      catName: CAT_FACTIONS[id].catName,
      factionTitle: CAT_FACTIONS[id].factionTitle,
      keys,
      sharePct,
      rank: idx + 1,
    };
  });
  return {
    weekKey,
    totalKeys,
    factions,
    leader: factions[0]?.id || 'ragdoll',
    source,
    updatedAt: now,
  };
}

function defaultCache(now = new Date()): LocalFactionCache {
  return {
    weekKey: getIsoWeekKey(now),
    totals: { black: 0, calico: 0, ragdoll: 0 },
    myWeekKeys: 0,
    claimedChampionWeeks: [],
  };
}

export function loadFactionCache(now = new Date()): LocalFactionCache {
  const curWeek = getIsoWeekKey(now);
  const base = defaultCache(now);
  try {
    if (typeof window === 'undefined' || !window.localStorage) return base;
    const raw = window.localStorage.getItem(FACTION_CACHE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<LocalFactionCache>;
    const claimed = Array.isArray(p.claimedChampionWeeks)
      ? p.claimedChampionWeeks.filter((w): w is string => typeof w === 'string')
      : [];

    // 跨周（周一 0 点）自动周结算：把旧周冠军记为上周冠军
    if (p.weekKey && p.weekKey !== curWeek) {
      const prevBoard =
        p.remoteBoard && p.remoteBoard.weekKey === p.weekKey
          ? p.remoteBoard
          : buildFactionBoard(p.weekKey, p.totals || { black: 0, calico: 0, ragdoll: 0 }, 'local');
      return {
        weekKey: curWeek,
        totals: { black: 0, calico: 0, ragdoll: 0 },
        myWeekKeys: 0,
        lastWeekKey: p.weekKey,
        lastWeekLeader: prevBoard.totalKeys > 0 ? prevBoard.leader : p.lastWeekLeader,
        claimedChampionWeeks: claimed.slice(-12),
      };
    }

    return {
      weekKey: curWeek,
      totals: {
        black: Math.max(0, Math.round(Number(p.totals?.black) || 0)),
        calico: Math.max(0, Math.round(Number(p.totals?.calico) || 0)),
        ragdoll: Math.max(0, Math.round(Number(p.totals?.ragdoll) || 0)),
      },
      myWeekKeys: Math.max(0, Math.round(Number(p.myWeekKeys) || 0)),
      lastWeekKey: typeof p.lastWeekKey === 'string' ? p.lastWeekKey : undefined,
      lastWeekLeader:
        p.lastWeekLeader === 'black' || p.lastWeekLeader === 'calico' || p.lastWeekLeader === 'ragdoll'
          ? p.lastWeekLeader
          : undefined,
      claimedChampionWeeks: claimed.slice(-12),
      remoteBoard: p.remoteBoard && p.remoteBoard.weekKey === curWeek ? p.remoteBoard : undefined,
    };
  } catch {
    return base;
  }
}

export function saveFactionCache(cache: LocalFactionCache): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(FACTION_CACHE_KEY, JSON.stringify(cache));
    }
  } catch {
    // ignore
  }
}

/**
 * 本地记录阵营敲击数（每敲键/满千键更新），返回当前最新榜单（有远端缓存则增量叠加上限展示）。
 */
export function recordLocalFactionKeys(
  faction: CatFactionId,
  delta: number,
  now = new Date(),
): FactionWeeklyBoard {
  const safe = Math.max(0, Math.round(delta));
  const cache = loadFactionCache(now);
  if (safe > 0) {
    cache.totals[faction] = (cache.totals[faction] || 0) + safe;
    cache.myWeekKeys += safe;
    if (cache.remoteBoard && cache.remoteBoard.weekKey === cache.weekKey) {
      const merged: Record<CatFactionId, number> = { black: 0, calico: 0, ragdoll: 0 };
      for (const f of cache.remoteBoard.factions) {
        merged[f.id] = f.keys;
      }
      merged[faction] += safe;
      cache.remoteBoard = buildFactionBoard(cache.weekKey, merged, 'remote', now.getTime());
    }
    saveFactionCache(cache);
  }
  return getCurrentFactionBoard(now);
}

export function getCurrentFactionBoard(now = new Date()): FactionWeeklyBoard {
  const cache = loadFactionCache(now);
  if (cache.remoteBoard && cache.remoteBoard.weekKey === cache.weekKey) {
    return cache.remoteBoard;
  }
  return buildFactionBoard(cache.weekKey, cache.totals, 'local', now.getTime());
}

/**
 * 检查是否可免费领取上周冠军派系限定贴纸（周一 0 点结算后生效）。
 */
export function canClaimWeeklyChampionSticker(
  myFaction: CatFactionId,
  now = new Date(),
): { eligible: boolean; weekKey?: string; leader?: CatFactionId } {
  const cache = loadFactionCache(now);
  if (!cache.lastWeekKey || !cache.lastWeekLeader) {
    return { eligible: false };
  }
  if (cache.lastWeekLeader !== myFaction) {
    return { eligible: false, weekKey: cache.lastWeekKey, leader: cache.lastWeekLeader };
  }
  if (cache.claimedChampionWeeks.includes(cache.lastWeekKey)) {
    return { eligible: false, weekKey: cache.lastWeekKey, leader: cache.lastWeekLeader };
  }
  return { eligible: true, weekKey: cache.lastWeekKey, leader: cache.lastWeekLeader };
}

export function markWeeklyChampionStickerClaimed(weekKey: string, now = new Date()): void {
  const cache = loadFactionCache(now);
  if (!cache.claimedChampionWeeks.includes(weekKey)) {
    cache.claimedChampionWeeks = [...cache.claimedChampionWeeks, weekKey].slice(-12);
    saveFactionCache(cache);
  }
}

/**
 * 极轻向网关上报 { faction, delta, weekKey } 并拉取本周三派系聚合榜。
 * 离线或网关不可达时静默降级至本地数据。
 */
export async function syncFactionWeeklyTick(opts: {
  faction: CatFactionId;
  delta: number;
  baseUrl?: string;
  now?: Date;
  fetcher?: typeof fetch;
}): Promise<FactionWeeklyBoard> {
  const now = opts.now || new Date();
  const weekKey = getIsoWeekKey(now);
  const safeDelta = Math.max(0, Math.min(5000, Math.round(opts.delta)));
  const baseUrl = (opts.baseUrl || 'https://www.dianmm.site/black-cat').replace(/\/+$/, '');
  const fn = opts.fetcher || (typeof fetch === 'function' ? fetch : null);

  if (!fn) {
    return getCurrentFactionBoard(now);
  }

  try {
    const res = await fn(`${baseUrl}/api/faction-weekly-tick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ faction: opts.faction, delta: safeDelta, weekKey }),
    });
    if (!res.ok) return getCurrentFactionBoard(now);
    const data = (await res.json()) as {
      weekKey?: string;
      factions?: Array<{ id: CatFactionId; keys: number }>;
    };
    if (!data || data.weekKey !== weekKey || !Array.isArray(data.factions)) {
      return getCurrentFactionBoard(now);
    }
    const totals: Record<CatFactionId, number> = { black: 0, calico: 0, ragdoll: 0 };
    for (const item of data.factions) {
      if (item && (item.id === 'black' || item.id === 'calico' || item.id === 'ragdoll')) {
        totals[item.id] = Math.max(0, Math.round(Number(item.keys) || 0));
      }
    }
    const board = buildFactionBoard(weekKey, totals, 'remote', now.getTime());
    const cache = loadFactionCache(now);
    cache.remoteBoard = board;
    saveFactionCache(cache);
    return board;
  } catch {
    return getCurrentFactionBoard(now);
  }
}

export function pickFactionPosterQuote(faction: CatFactionId, seed = 0): string {
  const list = CAT_FACTIONS[faction].posterQuotes;
  return list[Math.abs(Math.round(seed)) % list.length];
}
