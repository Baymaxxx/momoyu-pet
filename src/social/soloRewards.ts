/**
 * 摸摸鱼单机被动成长线（敲键每 1,000 次 / 每日首次用百宝箱 / 完成番茄钟掉落暖纸小礼盒）
 * + 首次用爽后「随系统静默自启」单行温和引导状态（100% 本地存储，0 联网）。
 */

export const SOLO_REWARDS_STORAGE_KEY = 'momoyu_solo_rewards_v1';
export const AUTOSTART_NUDGE_STORAGE_KEY = 'momoyu_autostart_nudge_v1';
export const SOLO_KEYS_PER_GIFT = 1000;

export type SoloRewardCategory = 'wearable' | 'keycap' | 'seasonal';

export interface SoloRewardItem {
  id: string;
  category: SoloRewardCategory;
  name: string;
  subtitle: string;
  accentHex: string;
  /** Optional seasonal months (1-12) or weekday (5 = Friday) for contextual priority drops */
  seasonMonths?: number[];
  seasonWeekday?: number;
}

export const SOLO_REWARD_CATALOG: SoloRewardItem[] = [
  // 配饰（4）
  {
    id: 'caramel-beret',
    category: 'wearable',
    name: '焦糖贝雷帽',
    subtitle: '法式暖纸画家帽，敲代码自带文艺滤镜',
    accentHex: '#C96D3B',
  },
  {
    id: 'apricot-scarf',
    category: 'wearable',
    name: '杏橘小围巾',
    subtitle: '软绵绵毛线围巾，冬日工位不怕空调冷',
    accentHex: '#E46835',
  },
  {
    id: 'cream-round-glasses',
    category: 'wearable',
    name: '奶油圆框镜',
    subtitle: '复古玳瑁细圆框，一秒变身靠谱搭子',
    accentHex: '#9C734B',
  },
  {
    id: 'fish-hairpin',
    category: 'wearable',
    name: '小鱼干发夹',
    subtitle: '别在猫耳尖的脆脆烤鱼发卡',
    accentHex: '#D88A3E',
  },
  // 键帽配色（4）
  {
    id: 'biscuit-keys',
    category: 'keycap',
    name: '焦糖饼干键帽',
    subtitle: '奶黄与烤焦糖拼色键帽，越敲越香',
    accentHex: '#C97B42',
  },
  {
    id: 'seasalt-keys',
    category: 'keycap',
    name: '海盐苏打键帽',
    subtitle: '清爽海盐蓝白键帽，专治下午犯困',
    accentHex: '#5A89A8',
  },
  {
    id: 'sakura-keys',
    category: 'keycap',
    name: '樱花奶昔键帽',
    subtitle: '柔粉奶霜键帽，桌搭甜度拉满',
    accentHex: '#D87A90',
  },
  {
    id: 'pine-keys',
    category: 'keycap',
    name: '松烟墨绿键帽',
    subtitle: '沉稳松林绿复古键帽，深夜专注绝配',
    accentHex: '#2C8F5D',
  },
  // 节气 / 打工人限定徽章（4）
  {
    id: 'winter-solstice',
    category: 'seasonal',
    name: '冬至饺子徽章',
    subtitle: '冬至限定 · 记得吃一碗热腾腾的饺子',
    accentHex: '#D15B2E',
    seasonMonths: [12],
  },
  {
    id: 'christmas-bell',
    category: 'seasonal',
    name: '圣诞铃铛徽章',
    subtitle: '冬日铃铛暖光限定纪念章',
    accentHex: '#B9442E',
    seasonMonths: [12],
  },
  {
    id: 'spring-festival',
    category: 'seasonal',
    name: '春节福字徽章',
    subtitle: '新春限定 · 新一年摸鱼涨薪两不误',
    accentHex: '#C93A2B',
    seasonMonths: [1, 2],
  },
  {
    id: 'friday-offwork',
    category: 'seasonal',
    name: '周五下班徽章',
    subtitle: '周五限定 · 准点合电脑，快乐奔周末',
    accentHex: '#E46835',
    seasonWeekday: 5,
  },
];

export interface PendingGiftBox {
  id: string;
  source: 'keys' | 'toolbox' | 'pomodoro';
  shortLabel: string; // <= 10 chars for 38px desktop pill
  createdAt: number;
}

export interface SoloRewardsState {
  version: 1;
  totalKeys: number;
  lastKeyGiftMilestone: number;
  lastToolboxGiftDate: string;
  pomodoroCompleted: number;
  pendingBoxes: PendingGiftBox[];
  unlockedIds: string[];
  equippedWearable: string | null;
  equippedKeycap: string | null;
  equippedBadge: string | null;
}

function todayStr(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function defaultSoloRewardsState(): SoloRewardsState {
  return {
    version: 1,
    totalKeys: 0,
    lastKeyGiftMilestone: 0,
    lastToolboxGiftDate: '',
    pomodoroCompleted: 0,
    pendingBoxes: [],
    unlockedIds: [],
    equippedWearable: null,
    equippedKeycap: null,
    equippedBadge: null,
  };
}

export function loadSoloRewards(): SoloRewardsState {
  const base = defaultSoloRewardsState();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return base;
    const raw = window.localStorage.getItem(SOLO_REWARDS_STORAGE_KEY);
    if (!raw) return base;
    const p = JSON.parse(raw) as Partial<SoloRewardsState>;
    return {
      ...base,
      ...p,
      totalKeys: Math.max(0, Math.round(Number(p.totalKeys) || 0)),
      lastKeyGiftMilestone: Math.max(0, Math.round(Number(p.lastKeyGiftMilestone) || 0)),
      pomodoroCompleted: Math.max(0, Math.round(Number(p.pomodoroCompleted) || 0)),
      pendingBoxes: Array.isArray(p.pendingBoxes) ? p.pendingBoxes.slice(-12) : [],
      unlockedIds: Array.isArray(p.unlockedIds) ? p.unlockedIds : [],
    };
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

export function recordSoloKeystrokesInState(
  state: SoloRewardsState,
  delta: number,
  now = new Date(),
): PendingGiftBox | null {
  const safe = Math.max(0, Math.round(delta));
  if (safe === 0) return null;
  state.totalKeys += safe;
  const currentMilestone = Math.floor(state.totalKeys / SOLO_KEYS_PER_GIFT);
  if (currentMilestone > state.lastKeyGiftMilestone) {
    state.lastKeyGiftMilestone = currentMilestone;
    const box: PendingGiftBox = {
      id: `gift-keys-${currentMilestone}-${now.getTime()}`,
      source: 'keys',
      shortLabel: '敲满1000下掉礼盒',
      createdAt: now.getTime(),
    };
    state.pendingBoxes = [...state.pendingBoxes.slice(-11), box];
    return box;
  }
  return null;
}

export function recordDailyToolboxGiftInState(
  state: SoloRewardsState,
  now = new Date(),
): PendingGiftBox | null {
  const today = todayStr(now);
  if (state.lastToolboxGiftDate === today) return null;
  state.lastToolboxGiftDate = today;
  const box: PendingGiftBox = {
    id: `gift-tbx-${today}`,
    source: 'toolbox',
    shortLabel: '首用工坊 · 领礼盒',
    createdAt: now.getTime(),
  };
  state.pendingBoxes = [...state.pendingBoxes.slice(-11), box];
  return box;
}

export function recordPomodoroGiftInState(
  state: SoloRewardsState,
  now = new Date(),
): PendingGiftBox {
  state.pomodoroCompleted += 1;
  const box: PendingGiftBox = {
    id: `gift-pomo-${state.pomodoroCompleted}-${now.getTime()}`,
    source: 'pomodoro',
    shortLabel: '专注完成掉小礼盒',
    createdAt: now.getTime(),
  };
  state.pendingBoxes = [...state.pendingBoxes.slice(-11), box];
  return box;
}

/**
 * Opens one pending gift box and picks the best unowned item (preferring contextual
 * seasonal/Friday badges first, then alternating wearables & keycaps).
 */
export function openGiftBoxInState(
  state: SoloRewardsState,
  boxId?: string,
  now = new Date(),
): {
  opened: boolean;
  box: PendingGiftBox | null;
  reward: SoloRewardItem | null;
  stampPointsAwarded: number;
} {
  if (state.pendingBoxes.length === 0) {
    return { opened: false, box: null, reward: null, stampPointsAwarded: 0 };
  }
  const idx = boxId ? state.pendingBoxes.findIndex((b) => b.id === boxId) : 0;
  const targetIdx = idx >= 0 ? idx : 0;
  const [box] = state.pendingBoxes.splice(targetIdx, 1);

  const owned = new Set(state.unlockedIds);
  const unowned = SOLO_REWARD_CATALOG.filter((item) => !owned.has(item.id));
  if (unowned.length === 0) {
    return { opened: true, box, reward: null, stampPointsAwarded: 12 };
  }

  const month = now.getMonth() + 1;
  const weekday = now.getDay();
  const contextual = unowned.find(
    (item) =>
      (item.seasonWeekday !== undefined && item.seasonWeekday === weekday) ||
      (item.seasonMonths !== undefined && item.seasonMonths.includes(month)),
  );
  const picked = contextual || unowned[0];
  state.unlockedIds = [...state.unlockedIds, picked.id];

  // Auto-equip first badge so user gets immediate tactile delight
  if (picked.category === 'seasonal' && !state.equippedBadge) {
    state.equippedBadge = picked.id;
  }

  return { opened: true, box, reward: picked, stampPointsAwarded: 8 };
}

export function getSoloKeyProgress(state: SoloRewardsState): {
  inCycle: number;
  target: number;
  pct: number;
} {
  const inCycle = state.totalKeys % SOLO_KEYS_PER_GIFT;
  return {
    inCycle,
    target: SOLO_KEYS_PER_GIFT,
    pct: Math.min(100, Math.round((inCycle / SOLO_KEYS_PER_GIFT) * 100)),
  };
}

// ─── Gentle Autostart Nudge State (Spec 3.2) ─────────────────────────────────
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
