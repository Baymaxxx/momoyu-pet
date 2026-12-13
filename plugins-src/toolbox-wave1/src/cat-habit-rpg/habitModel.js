/**
 * #5 小猫游戏化自律打卡本（cat-habit-rpg）核心纯数据模型与计算引擎
 * - 0 DOM 依赖，完整 Node 单测覆盖
 * - RPG 成长等级与 8 阶温馨职阶
 * - 36 个 10 天微周期矩阵 + 4 阶杏橘热力色阶
 * - 桌角倒数 + 25 分钟轻专注
 * - 100% 真实累加的本周自律战报汇总（杜绝任何算术穿帮）
 */

export const CAT_RANKS = [
  { level: 1, title: '伸懒腰学徒', minExp: 0 },
  { level: 2, title: '准时伸爪员', minExp: 80 },
  { level: 3, title: '暖纸打卡猫', minExp: 200 },
  { level: 4, title: '自律小掌柜', minExp: 360 },
  { level: 5, title: '沉稳小猫管', minExp: 560 },
  { level: 6, title: '工位定心丸', minExp: 800 },
  { level: 7, title: '晨光书房猫', minExp: 1100 },
  { level: 8, title: '镇山大猫仙', minExp: 1480 },
];

export const STAMP_TYPES = ['paw', 'fish', 'coffee', 'moon'];

export const TASK_PRESET_PACKS = [
  {
    id: 'exam',
    label: '备考冲刺',
    tasks: [
      { title: '背完 30 个高频词', exp: 15, stampType: 'paw' },
      { title: '刷完 1 套真题并复盘', exp: 25, stampType: 'coffee' },
      { title: '睡前复述 3 个核心考点', exp: 15, stampType: 'moon' },
    ],
  },
  {
    id: 'work',
    label: '打工防摆烂',
    tasks: [
      { title: '上午干完最重要的 1 件事', exp: 20, stampType: 'coffee' },
      { title: '喝够 6 杯温水', exp: 10, stampType: 'fish' },
      { title: '下班前整理好明日清单', exp: 15, stampType: 'paw' },
    ],
  },
  {
    id: 'sleep',
    label: '早睡养生',
    tasks: [
      { title: '晚 11 点前放下手机', exp: 20, stampType: 'moon' },
      { title: '站起来拉伸 10 分钟', exp: 15, stampType: 'paw' },
      { title: '喝够 6 杯温水不点奶茶', exp: 15, stampType: 'fish' },
    ],
  },
];

export function pad2(n) {
  return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');
}

export function formatDateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(dateKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0);
}

export function addDays(date, delta) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  d.setDate(d.getDate() + delta);
  return d;
}

export function getDayOfYear(date = new Date()) {
  const start = new Date(date.getFullYear(), 0, 1, 0, 0, 0, 0);
  const cur = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  return Math.floor((cur.getTime() - start.getTime()) / 86400000) + 1;
}

/**
 * 将公历日期映射到「全年 36 个 10 天」的期号（1..36）与期内日序号（1..10）
 */
export function getTenDayCoordinate(date = new Date()) {
  const doy = getDayOfYear(date);
  const clamped = Math.min(360, Math.max(1, doy));
  const period = Math.min(36, Math.floor((clamped - 1) / 10) + 1);
  const slotIndex = Math.min(9, (clamped - 1) % 10);
  return { year: date.getFullYear(), period, slotIndex, dayOfYear: doy };
}

/**
 * 获取某一年第 period (1..36) 个 10 天的 10 个日期键
 */
export function getTenDayPeriodDates(year, period) {
  const p = Math.max(1, Math.min(36, Math.floor(period)));
  const startDoy = (p - 1) * 10; // 0-based offset from Jan 1
  const jan1 = new Date(year, 0, 1, 0, 0, 0, 0);
  const out = [];
  for (let i = 0; i < 10; i += 1) {
    const dt = addDays(jan1, startDoy + i);
    out.push({
      slotIndex: i,
      dateKey: formatDateKey(dt),
      shortLabel: `${dt.getMonth() + 1}/${dt.getDate()}`,
      dayNum: dt.getDate(),
    });
  }
  return out;
}

export function computeLevelInfo(totalExp) {
  const exp = Math.max(0, Math.floor(Number(totalExp) || 0));
  let cur = CAT_RANKS[0];
  let next = CAT_RANKS[1] || null;
  for (let i = 0; i < CAT_RANKS.length; i += 1) {
    if (exp >= CAT_RANKS[i].minExp) {
      cur = CAT_RANKS[i];
      next = CAT_RANKS[i + 1] || null;
    }
  }
  if (!next) {
    return {
      level: cur.level,
      title: cur.title,
      totalExp: exp,
      expInLevel: exp - cur.minExp,
      expForNext: 0,
      progressPct: 100,
    };
  }
  const span = Math.max(1, next.minExp - cur.minExp);
  const into = exp - cur.minExp;
  return {
    level: cur.level,
    title: cur.title,
    totalExp: exp,
    expInLevel: into,
    expForNext: span,
    progressPct: Math.max(4, Math.min(100, Math.round((into / span) * 100))),
  };
}

export function createDefaultHabitState(now = new Date()) {
  const target84 = addDays(now, 84);
  const target21 = addDays(now, 21);
  return {
    schemaVersion: 1,
    totalExp: 0,
    tasks: [
      { id: 't-words', title: '背完 30 个高频词', exp: 15, stampType: 'paw' },
      { id: 't-water', title: '喝够 6 杯温水', exp: 10, stampType: 'fish' },
      { id: 't-sleep', title: '晚 11 点前放下手机', exp: 20, stampType: 'moon' },
    ],
    dailyLogs: {},
    periodGoals: {},
    countdowns: [
      {
        id: 'cd-main',
        title: '今年最想拿下的目标',
        targetDate: formatDateKey(target84),
        pinned: true,
      },
      {
        id: 'cd-sub',
        title: '下一个小长假放松',
        targetDate: formatDateKey(target21),
        pinned: false,
      },
    ],
    pinToCorner: false,
  };
}

export function normalizeHabitState(raw, now = new Date()) {
  const base = createDefaultHabitState(now);
  if (!raw || typeof raw !== 'object') return base;
  const tasks = Array.isArray(raw.tasks) && raw.tasks.length > 0
    ? raw.tasks.slice(0, 12).map((t, idx) => ({
        id: String(t.id || `t-${idx + 1}`),
        title: String(t.title || '每日小目标').trim().slice(0, 20) || '每日小目标',
        exp: Math.max(5, Math.min(50, Math.round(Number(t.exp) || 15))),
        stampType: STAMP_TYPES.includes(t.stampType) ? t.stampType : STAMP_TYPES[idx % STAMP_TYPES.length],
      }))
    : base.tasks;
  const dailyLogs = raw.dailyLogs && typeof raw.dailyLogs === 'object' ? { ...raw.dailyLogs } : {};
  const periodGoals = raw.periodGoals && typeof raw.periodGoals === 'object' ? { ...raw.periodGoals } : {};
  const countdowns = Array.isArray(raw.countdowns) && raw.countdowns.length > 0
    ? raw.countdowns.slice(0, 6).map((c, idx) => ({
        id: String(c.id || `cd-${idx + 1}`),
        title: String(c.title || '重要倒数').trim().slice(0, 18) || '重要倒数',
        targetDate: /^\d{4}-\d{2}-\d{2}$/.test(String(c.targetDate || ''))
          ? String(c.targetDate)
          : formatDateKey(addDays(now, 30)),
        pinned: Boolean(c.pinned),
      }))
    : base.countdowns;

  // Recalculate totalExp strictly from logs if stored exp is smaller or missing
  let sumExp = 0;
  for (const log of Object.values(dailyLogs)) {
    if (log && typeof log === 'object') {
      sumExp += Math.max(0, Number(log.exp) || 0);
    }
  }
  const totalExp = Math.max(sumExp, Math.max(0, Number(raw.totalExp) || 0));

  return {
    schemaVersion: 1,
    totalExp,
    tasks,
    dailyLogs,
    periodGoals,
    countdowns,
    pinToCorner: Boolean(raw.pinToCorner),
  };
}

export function getDayLog(state, dateKey) {
  const existing = state.dailyLogs[dateKey];
  if (!existing || typeof existing !== 'object') {
    return {
      doneIds: [],
      taskCount: state.tasks.length,
      exp: 0,
      focusMinutes: 0,
      stampType: 'paw',
      manualStamp: false,
    };
  }
  const doneIds = Array.isArray(existing.doneIds) ? existing.doneIds.map(String) : [];
  return {
    doneIds,
    taskCount: Math.max(doneIds.length, Number(existing.taskCount) || state.tasks.length),
    exp: Math.max(0, Number(existing.exp) || 0),
    focusMinutes: Math.max(0, Number(existing.focusMinutes) || 0),
    stampType: STAMP_TYPES.includes(existing.stampType) ? existing.stampType : 'paw',
    manualStamp: Boolean(existing.manualStamp),
  };
}

export function isDayStamped(state, dateKey) {
  const log = state.dailyLogs[dateKey];
  if (!log) return false;
  return Boolean(log.manualStamp) || (Array.isArray(log.doneIds) && log.doneIds.length > 0) || Number(log.focusMinutes) > 0;
}

/**
 * 切换某日某任务的打卡状态，返回新的 state 与本次增减的经验值
 */
export function toggleTaskCheck(state, taskId, dateKey = formatDateKey()) {
  const task = state.tasks.find((t) => t.id === taskId);
  if (!task) return { state, deltaExp: 0, checked: false };

  const cur = getDayLog(state, dateKey);
  const exists = cur.doneIds.includes(taskId);
  const nextDoneIds = exists ? cur.doneIds.filter((id) => id !== taskId) : [...cur.doneIds, taskId];
  const deltaExp = exists ? -task.exp : task.exp;
  const nextDayExp = Math.max(0, cur.exp + deltaExp);
  const nextTotalExp = Math.max(0, state.totalExp + deltaExp);

  const nextLogs = {
    ...state.dailyLogs,
    [dateKey]: {
      ...cur,
      doneIds: nextDoneIds,
      taskCount: Math.max(state.tasks.length, nextDoneIds.length),
      exp: nextDayExp,
      stampType: task.stampType || cur.stampType || 'paw',
    },
  };

  return {
    state: {
      ...state,
      totalExp: nextTotalExp,
      dailyLogs: nextLogs,
    },
    deltaExp,
    checked: !exists,
    task,
  };
}

/**
 * 在「36个10天」视图中点击某一天直接盖章 / 取消补签
 */
export function toggleTenDayStamp(state, dateKey, stampIdx = 0) {
  const cur = getDayLog(state, dateKey);
  const already = isDayStamped(state, dateKey);
  if (already) {
    // 若仅是手工盖章，允许取消；若有真实任务打卡则保留，提示去今日打卡调整
    if (cur.doneIds.length > 0) {
      return { state, deltaExp: 0, stamped: true, lockedByTasks: true };
    }
    const delta = -Math.min(cur.exp, 15);
    const nextLogs = { ...state.dailyLogs };
    delete nextLogs[dateKey];
    return {
      state: {
        ...state,
        totalExp: Math.max(0, state.totalExp + delta),
        dailyLogs: nextLogs,
      },
      deltaExp: delta,
      stamped: false,
      lockedByTasks: false,
    };
  }

  const gain = 15;
  const stampType = STAMP_TYPES[stampIdx % STAMP_TYPES.length];
  const nextLogs = {
    ...state.dailyLogs,
    [dateKey]: {
      ...cur,
      manualStamp: true,
      taskCount: Math.max(1, cur.taskCount),
      exp: cur.exp + gain,
      stampType,
    },
  };
  return {
    state: {
      ...state,
      totalExp: state.totalExp + gain,
      dailyLogs: nextLogs,
    },
    deltaExp: gain,
    stamped: true,
    lockedByTasks: false,
  };
}

/**
 * 完成一次桌角轻专注，计入当天专注时长与经验
 */
export function recordFocusSession(state, minutes = 25, dateKey = formatDateKey()) {
  const mins = Math.max(1, Math.round(Number(minutes) || 25));
  const gain = Math.max(10, Math.round(mins));
  const cur = getDayLog(state, dateKey);
  const nextLogs = {
    ...state.dailyLogs,
    [dateKey]: {
      ...cur,
      focusMinutes: cur.focusMinutes + mins,
      exp: cur.exp + gain,
      stampType: cur.stampType || 'coffee',
    },
  };
  return {
    state: {
      ...state,
      totalExp: state.totalExp + gain,
      dailyLogs: nextLogs,
    },
    deltaExp: gain,
    minutes: mins,
  };
}

/**
 * 计算截至 refDate 的真实连续打卡天数（若今日尚未打但昨日打了，仍保留昨日起算的连续数）
 */
export function computeStreakDays(state, refDate = new Date()) {
  const todayStr = formatDateKey(refDate);
  let cursor = isDayStamped(state, todayStr) ? refDate : addDays(refDate, -1);
  let streak = 0;
  for (let i = 0; i < 400; i += 1) {
    if (isDayStamped(state, formatDateKey(cursor))) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

/**
 * 计算全年 36 期的热力格状态（每期 0..10 枚印章 → 4 阶杏橘色阶 0/1/2/3）
 */
export function computeYear36Matrix(state, year) {
  const cells = [];
  for (let p = 1; p <= 36; p += 1) {
    const dates = getTenDayPeriodDates(year, p);
    let count = 0;
    for (const d of dates) {
      if (isDayStamped(state, d.dateKey)) count += 1;
    }
    const level = count === 0 ? 0 : count <= 3 ? 1 : count <= 7 ? 2 : 3;
    cells.push({ period: p, count, level });
  }
  return cells;
}

/**
 * 计算倒计时剩余天数（向上取整日差，0 表示就是今天，负数表示已过）
 */
export function computeDaysUntil(targetDateKey, now = new Date()) {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const target = parseDateKey(targetDateKey);
  return Math.round((target.getTime() - todayStart.getTime()) / 86400000);
}

/**
 * 计算本周（周一至周日）自律战报全量真实汇总（所有数值严格累加自 dailyLogs，0 算术穿帮）
 */
export function computeWeeklySummary(state, refDate = new Date()) {
  const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate(), 0, 0, 0, 0);
  const dow = today.getDay(); // 0=Sun, 1=Mon..6=Sat
  const offsetToMon = dow === 0 ? -6 : 1 - dow;
  const monday = addDays(today, offsetToMon);
  const labels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

  const days = [];
  let checkedDays = 0;
  let totalDoneItems = 0;
  let totalPlannedItems = 0;
  let weeklyExp = 0;
  let totalFocusMinutes = 0;
  const habitFreq = new Map();

  for (let i = 0; i < 7; i += 1) {
    const dt = addDays(monday, i);
    const key = formatDateKey(dt);
    const raw = state.dailyLogs[key];
    const hasLog = Boolean(raw);
    const doneIds = hasLog && Array.isArray(raw.doneIds) ? raw.doneIds.map(String) : [];
    const manualBonus = hasLog && raw.manualStamp && doneIds.length === 0 ? 1 : 0;
    const doneCount = doneIds.length + manualBonus;
    const plannedCount = Math.max(doneCount, hasLog ? Number(raw.taskCount) || state.tasks.length : state.tasks.length);
    const exp = hasLog ? Math.max(0, Number(raw.exp) || 0) : 0;
    const focusMinutes = hasLog ? Math.max(0, Number(raw.focusMinutes) || 0) : 0;
    const stamped = doneCount > 0 || focusMinutes > 0;

    if (stamped) checkedDays += 1;
    totalDoneItems += doneCount;
    totalPlannedItems += plannedCount;
    weeklyExp += exp;
    totalFocusMinutes += focusMinutes;

    for (const tid of doneIds) {
      habitFreq.set(tid, (habitFreq.get(tid) || 0) + 1);
    }

    days.push({
      label: labels[i],
      dateKey: key,
      dayNum: dt.getDate(),
      doneCount,
      plannedCount,
      stamped,
      exp,
      focusMinutes,
      stampType: (hasLog && STAMP_TYPES.includes(raw.stampType) && raw.stampType) || STAMP_TYPES[i % STAMP_TYPES.length],
      isFuture: dt.getTime() > today.getTime(),
      isToday: dt.getTime() === today.getTime(),
    });
  }

  let bestHabitTitle = state.tasks[0]?.title || '坚持每日小目标';
  let bestHabitCount = 0;
  for (const [tid, cnt] of habitFreq.entries()) {
    if (cnt > bestHabitCount) {
      bestHabitCount = cnt;
      const found = state.tasks.find((t) => t.id === tid);
      if (found) bestHabitTitle = found.title;
    }
  }

  const levelInfo = computeLevelInfo(state.totalExp);
  const streakDays = computeStreakDays(state, refDate);
  const tenDay = getTenDayCoordinate(refDate);
  const focusHours = Math.round((totalFocusMinutes / 60) * 10) / 10;

  let catQuote = '「今天也没偷懒，奖励本喵蹭你一下手背。」';
  if (checkedDays >= 7) {
    catQuote = '「本周满勤大满贯！本喵宣布你就是工位自律冠军。」';
  } else if (checkedDays === 0) {
    catQuote = '「先从今天最小的一件小事盖章开始，本喵陪你。」';
  } else if (streakDays >= 5) {
    catQuote = `「已经稳稳连签 ${streakDays} 天啦，继续保持这份松弛节奏！」`;
  }

  return {
    periodNumber: tenDay.period,
    levelInfo,
    streakDays,
    checkedDays,
    totalDoneItems,
    totalPlannedItems,
    weeklyExp,
    totalFocusMinutes,
    focusHours,
    days,
    bestHabitTitle,
    bestHabitCount,
    catQuote,
  };
}
