export type UnlockTrack = 'invite' | 'score';

export type UnlockRewardId =
  | 'headphones'
  | 'move_coffee'
  | 'breed_golden_chinchilla'
  | 'crown'
  | 'sunglasses'
  | 'kb_matcha'
  | 'move_fireworks'
  | 'breed_sakura_mochi'
  | 'gold_stamp';

export interface UnlockMilestone {
  id: UnlockRewardId;
  track: UnlockTrack;
  target: number;
  title: string;
  subtitle: string;
  badge: string;
  category: 'wearable' | 'move' | 'breed' | 'keyboard' | 'honor';
}

export const UNLOCK_MILESTONES: UnlockMilestone[] = [
  // Track A: Invite Friends (1 / 2 / 3 / 5)
  {
    id: 'headphones',
    track: 'invite',
    target: 1,
    title: '工位降噪头戴耳机',
    subtitle: '成功邀请 1 位搭子，双方立刻解锁',
    badge: '邀 1 人',
    category: 'wearable',
  },
  {
    id: 'move_coffee',
    track: 'invite',
    target: 2,
    title: '招式「递冰美式续命」',
    subtitle: '累计 2 位搭子，串门递咖啡自带蒸汽特效',
    badge: '邀 2 人',
    category: 'move',
  },
  {
    id: 'breed_golden_chinchilla',
    track: 'invite',
    target: 3,
    title: '隐藏猫「招财金渐层」',
    subtitle: '累计 3 位搭子，解锁全站限定圆脸金渐层',
    badge: '邀 3 人',
    category: 'breed',
  },
  {
    id: 'crown',
    track: 'invite',
    target: 5,
    title: '「摸鱼大王」动态金皇冠',
    subtitle: '累计 5 位搭子，戴上串门自带金星尾迹',
    badge: '邀 5 人',
    category: 'wearable',
  },
  // Track B: Interaction Score (30 / 80 / 180 / 360 / 666)
  {
    id: 'sunglasses',
    track: 'score',
    target: 30,
    title: '限定琥珀小墨镜',
    subtitle: '互动值满 30 分，首日极速解锁戴上晒图',
    badge: '30 分',
    category: 'wearable',
  },
  {
    id: 'kb_matcha',
    track: 'score',
    target: 80,
    title: '「抹茶拿铁」65 机械键盘',
    subtitle: '互动值满 80 分，解锁奶绿键帽桌搭换肤',
    badge: '80 分',
    category: 'keyboard',
  },
  {
    id: 'move_fireworks',
    track: 'score',
    target: 180,
    title: '招式「齐放摸鱼烟花」',
    subtitle: '互动值满 180 分，发版下班同屏放暖金烟花',
    badge: '180 分',
    category: 'move',
  },
  {
    id: 'breed_sakura_mochi',
    track: 'score',
    target: 360,
    title: '隐藏猫「樱花奶糕」+ 项圈刻字',
    subtitle: '互动值满 360 分，解锁粉白奶糕猫与 4 字鱼牌',
    badge: '360 分',
    category: 'breed',
  },
  {
    id: 'gold_stamp',
    track: 'score',
    target: 666,
    title: '「终身摸鱼合伙人」金邮票',
    subtitle: '互动值满 666 分，串门名牌自带温暖金边',
    badge: '666 分',
    category: 'honor',
  },
];

export interface PendingMissedVisit {
  id: string;
  senderId: string;
  senderName: string;
  breed: string;
  kind: string;
  body: string;
  receivedAt: number;
}

export interface ProgressionState {
  version: number;
  score: number;
  maxFriendsSeen: number;
  dailyDate: string;
  dailyNormalPts: number;
  dailyBonusPts: number;
  peerScores: Record<string, number>;
  aliases: Record<string, string>;
  coachHidden: boolean;
  equipped: {
    sunglasses: boolean;
    headphones: boolean;
    crown: boolean;
    keyboardTheme: 'white' | 'dark' | 'matcha';
    collarTagText: string;
  };
  weekly: {
    weekKey: string;
    keys: number;
    interactions: number;
    topPeerName: string;
  };
  missedVisits: PendingMissedVisit[];
  pomodoro: {
    mode: 'idle' | 'focus' | 'hydrate';
    endsAt: number;
    durationSec: number;
  };
}

export const PROGRESSION_STORAGE_KEY = 'momoyu_v040_progression_v1';

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function currentWeekKey(): string {
  const d = new Date();
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  return `${d.getFullYear()}-W${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export function defaultProgressionState(): ProgressionState {
  return {
    version: 1,
    score: 0,
    maxFriendsSeen: 0,
    dailyDate: todayKey(),
    dailyNormalPts: 0,
    dailyBonusPts: 0,
    peerScores: {},
    aliases: {},
    coachHidden: false,
    equipped: {
      sunglasses: false,
      headphones: false,
      crown: false,
      keyboardTheme: 'white',
      collarTagText: '',
    },
    weekly: {
      weekKey: currentWeekKey(),
      keys: 0,
      interactions: 0,
      topPeerName: '',
    },
    missedVisits: [],
    pomodoro: {
      mode: 'idle',
      endsAt: 0,
      durationSec: 1500,
    },
  };
}

export function loadProgression(): ProgressionState {
  const base = defaultProgressionState();
  try {
    const raw = localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    const merged: ProgressionState = {
      ...base,
      ...parsed,
      peerScores: { ...(parsed.peerScores || {}) },
      aliases: { ...(parsed.aliases || {}) },
      equipped: { ...base.equipped, ...(parsed.equipped || {}) },
      weekly: { ...base.weekly, ...(parsed.weekly || {}) },
      missedVisits: Array.isArray(parsed.missedVisits) ? parsed.missedVisits.slice(-8) : [],
      pomodoro: { ...base.pomodoro, ...(parsed.pomodoro || {}) },
    };
    if (merged.dailyDate !== todayKey()) {
      merged.dailyDate = todayKey();
      merged.dailyNormalPts = 0;
      merged.dailyBonusPts = 0;
    }
    if (merged.weekly.weekKey !== currentWeekKey()) {
      merged.weekly = { weekKey: currentWeekKey(), keys: 0, interactions: 0, topPeerName: '' };
    }
    return merged;
  } catch {
    return base;
  }
}

export function saveProgression(state: ProgressionState): void {
  try {
    localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function isRewardUnlocked(state: ProgressionState, id: UnlockRewardId): boolean {
  const m = UNLOCK_MILESTONES.find((x) => x.id === id);
  if (!m) return false;
  return m.track === 'invite' ? state.maxFriendsSeen >= m.target : state.score >= m.target;
}

export function getUnlockedCount(state: ProgressionState): number {
  return UNLOCK_MILESTONES.filter((m) => isRewardUnlocked(state, m.id)).length;
}

export function getNextMilestone(state: ProgressionState): {
  milestone: UnlockMilestone | null;
  current: number;
  target: number;
  pct: number;
} {
  const locked = UNLOCK_MILESTONES.filter((m) => !isRewardUnlocked(state, m.id));
  if (locked.length === 0) {
    return { milestone: null, current: 9, target: 9, pct: 100 };
  }
  // Pick the closest milestone by completion ratio (tie-break: score track first for immediate joy)
  let best = locked[0];
  let bestRatio = -1;
  for (const m of locked) {
    const cur = m.track === 'invite' ? state.maxFriendsSeen : state.score;
    const ratio = Math.min(0.999, cur / Math.max(1, m.target));
    const weighted = ratio + (m.track === 'score' ? 0.04 : 0);
    if (weighted > bestRatio) {
      bestRatio = weighted;
      best = m;
    }
  }
  const current = best.track === 'invite' ? state.maxFriendsSeen : state.score;
  return {
    milestone: best,
    current,
    target: best.target,
    pct: Math.min(100, Math.round((current / Math.max(1, best.target)) * 100)),
  };
}

export function getBondLevel(peerScore: number): { level: number; label: string; nextAt: number } {
  if (peerScore >= 120) return { level: 4, label: 'Lv.4 灵魂猫友', nextAt: 120 };
  if (peerScore >= 50) return { level: 3, label: 'Lv.3 铁杆战友', nextAt: 120 };
  if (peerScore >= 15) return { level: 2, label: 'Lv.2 摸鱼搭子', nextAt: 50 };
  return { level: 1, label: 'Lv.1 刚认识', nextAt: 15 };
}

export function recordFriendCount(
  state: ProgressionState,
  friendCount: number,
): { state: ProgressionState; newlyUnlocked: UnlockMilestone[] } {
  const before = new Set(UNLOCK_MILESTONES.filter((m) => isRewardUnlocked(state, m.id)).map((m) => m.id));
  if (friendCount > state.maxFriendsSeen) {
    state.maxFriendsSeen = friendCount;
  }
  if (friendCount > 0) {
    state.coachHidden = true;
  }
  const newlyUnlocked = UNLOCK_MILESTONES.filter(
    (m) => !before.has(m.id) && isRewardUnlocked(state, m.id),
  );
  saveProgression(state);
  return { state, newlyUnlocked };
}

export function awardInteractionPoints(
  state: ProgressionState,
  opts: {
    peerId: string;
    peerDisplayName: string;
    kind: 'normal' | 'counter' | 'sync_complete';
  },
): { state: ProgressionState; awarded: number; newlyUnlocked: UnlockMilestone[] } {
  if (state.dailyDate !== todayKey()) {
    state.dailyDate = todayKey();
    state.dailyNormalPts = 0;
    state.dailyBonusPts = 0;
  }
  const before = new Set(UNLOCK_MILESTONES.filter((m) => isRewardUnlocked(state, m.id)).map((m) => m.id));
  let awarded = 0;
  if (opts.kind === 'normal') {
    const room = Math.max(0, 60 - state.dailyNormalPts);
    awarded = Math.min(2, room);
    state.dailyNormalPts += awarded;
  } else {
    const raw = opts.kind === 'sync_complete' ? 15 : 5;
    const room = Math.max(0, 40 - state.dailyBonusPts);
    awarded = Math.min(raw, room);
    state.dailyBonusPts += awarded;
  }
  state.score += awarded;
  if (opts.peerId) {
    state.peerScores[opts.peerId] = (state.peerScores[opts.peerId] || 0) + Math.max(1, awarded);
  }
  state.weekly.interactions += 1;
  if (opts.peerDisplayName) {
    state.weekly.topPeerName = opts.peerDisplayName;
  }
  const newlyUnlocked = UNLOCK_MILESTONES.filter(
    (m) => !before.has(m.id) && isRewardUnlocked(state, m.id),
  );
  saveProgression(state);
  return { state, awarded, newlyUnlocked };
}

export function resolveFriendDisplayName(
  state: ProgressionState,
  peerId: string,
  fallbackRawName: string,
): string {
  const alias = (state.aliases[peerId] || '').trim();
  if (alias) return alias;
  return (fallbackRawName || '工位搭子').trim();
}

export function setFriendAlias(state: ProgressionState, peerId: string, alias: string): ProgressionState {
  const cleaned = alias.trim().slice(0, 14);
  if (cleaned) state.aliases[peerId] = cleaned;
  else delete state.aliases[peerId];
  saveProgression(state);
  return state;
}

export function recordWeeklyKeystrokes(delta: number): void {
  if (delta <= 0) return;
  const st = loadProgression();
  st.weekly.keys += delta;
  saveProgression(st);
}

export function queueMissedVisit(visit: Omit<PendingMissedVisit, 'id' | 'receivedAt'>): ProgressionState {
  const st = loadProgression();
  st.missedVisits.push({
    ...visit,
    id: `mv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    receivedAt: Date.now(),
  });
  if (st.missedVisits.length > 8) st.missedVisits = st.missedVisits.slice(-8);
  saveProgression(st);
  return st;
}

export function shiftMissedVisit(): { visit: PendingMissedVisit | null; remaining: number } {
  const st = loadProgression();
  const visit = st.missedVisits.shift() ?? null;
  saveProgression(st);
  return { visit, remaining: st.missedVisits.length };
}

/** Export portable "Cat Passport" backup token (no phone/email signup required!) */
export function exportCatPassport(extra: {
  breed?: string;
  collarColor?: string;
  bodyProfile?: string;
}): string {
  const st = loadProgression();
  const payload = {
    v: 1,
    score: st.score,
    maxFriendsSeen: st.maxFriendsSeen,
    peerScores: st.peerScores,
    aliases: st.aliases,
    equipped: st.equipped,
    weekly: st.weekly,
    extra,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `MOMOYU-PASS-${btoa(bin)}`;
}

export function importCatPassport(
  token: string,
): { ok: true; state: ProgressionState; extra: { breed?: string; collarColor?: string; bodyProfile?: string } } | { ok: false; error: string } {
  const cleaned = token.trim();
  if (!cleaned.startsWith('MOMOYU-PASS-')) {
    return { ok: false, error: '口令格式不对，请以 MOMOYU-PASS- 开头' };
  }
  try {
    const b64 = cleaned.slice('MOMOYU-PASS-'.length);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const data = JSON.parse(json) as {
      score?: number;
      maxFriendsSeen?: number;
      peerScores?: Record<string, number>;
      aliases?: Record<string, string>;
      equipped?: Partial<ProgressionState['equipped']>;
      weekly?: Partial<ProgressionState['weekly']>;
      extra?: { breed?: string; collarColor?: string; bodyProfile?: string };
    };
    const st = loadProgression();
    st.score = Math.max(st.score, Number(data.score) || 0);
    st.maxFriendsSeen = Math.max(st.maxFriendsSeen, Number(data.maxFriendsSeen) || 0);
    st.peerScores = { ...st.peerScores, ...(data.peerScores || {}) };
    st.aliases = { ...st.aliases, ...(data.aliases || {}) };
    st.equipped = { ...st.equipped, ...(data.equipped || {}) };
    if (data.weekly && typeof data.weekly.keys === 'number') {
      st.weekly.keys = Math.max(st.weekly.keys, data.weekly.keys);
      st.weekly.interactions = Math.max(st.weekly.interactions, Number(data.weekly.interactions) || 0);
    }
    saveProgression(st);
    return { ok: true, state: st, extra: data.extra || {} };
  } catch {
    return { ok: false, error: '无法解析小猫护照口令，请检查是否复制完整' };
  }
}

export interface CatLevelInfo {
  level: number;
  title: string;
  minScore: number;
  nextScore: number | null;
  progressPct: number;
}

const CAT_LEVEL_TIERS: Array<{ level: number; title: string; minScore: number }> = [
  { level: 1, title: '见习萌猫', minScore: 0 },
  { level: 2, title: '键盘搭子', minScore: 30 },
  { level: 3, title: '熟络搭子', minScore: 80 },
  { level: 4, title: '摸鱼大师', minScore: 180 },
  { level: 5, title: '桌宠传奇', minScore: 360 },
];

export function getCatLevelInfo(score: number): CatLevelInfo {
  const safe = Math.max(0, Number(score) || 0);
  let cur = CAT_LEVEL_TIERS[0];
  let next: { level: number; title: string; minScore: number } | null = null;
  for (let i = 0; i < CAT_LEVEL_TIERS.length; i += 1) {
    if (safe >= CAT_LEVEL_TIERS[i].minScore) {
      cur = CAT_LEVEL_TIERS[i];
      next = CAT_LEVEL_TIERS[i + 1] ?? null;
    }
  }
  const progressPct = next
    ? Math.max(4, Math.min(100, Math.round(((safe - cur.minScore) / Math.max(1, next.minScore - cur.minScore)) * 100)))
    : 100;
  return {
    level: cur.level,
    title: cur.title,
    minScore: cur.minScore,
    nextScore: next ? next.minScore : null,
    progressPct,
  };
}

export function getLatestMissedVisit(): PendingMissedVisit | null {
  const st = loadProgression();
  if (st.missedVisits.length === 0) return null;
  return st.missedVisits[st.missedVisits.length - 1] ?? null;
}

export function getMissedVisitsForPeer(peerId: string): PendingMissedVisit[] {
  if (!peerId) return [];
  const st = loadProgression();
  return st.missedVisits.filter((v) => v.senderId === peerId);
}

export function consumeMissedVisitsForPeer(peerId: string): PendingMissedVisit[] {
  if (!peerId) return [];
  const st = loadProgression();
  const matched = st.missedVisits.filter((v) => v.senderId === peerId);
  if (matched.length > 0) {
    st.missedVisits = st.missedVisits.filter((v) => v.senderId !== peerId);
    saveProgression(st);
  }
  return matched;
}

/** Gentle warm WebAudio chime & wooden key boop (zero external sound files) */
let warmAudioCtx: AudioContext | null = null;
export function playWarmAtelierSound(variant: 'bell' | 'boop' | 'unlock', muted = false): void {
  if (muted) return;
  try {
    if (!warmAudioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      warmAudioCtx = new AC();
    }
    if (warmAudioCtx.state === 'suspended') void warmAudioCtx.resume();
    const now = warmAudioCtx.currentTime;
    const notes =
      variant === 'unlock'
        ? [523.25, 659.25, 783.99, 1046.5]
        : variant === 'boop'
          ? [415, 622]
          : [587.33, 880];
    notes.forEach((freq, idx) => {
      if (!warmAudioCtx) return;
      const osc = warmAudioCtx.createOscillator();
      const gain = warmAudioCtx.createGain();
      osc.type = 'sine';
      const t0 = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.075, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.28);
      osc.connect(gain).connect(warmAudioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  } catch {
    // ignore audio errors
  }
}
