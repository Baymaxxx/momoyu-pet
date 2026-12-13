/**
 * #6 工位算账小抽屉（workday-money-drawer）核心数据与精确财务计算模型（零第三方依赖）
 * - 今日摸鱼赚：每秒入账、上班进度、折合冰美式/猫罐头，脱敏架构绝不把月薪基数带进晒图卡
 * - 52周存钱：等额稳攒 / 递增挑战，4×13 猫爪印章，算术 100% 实时自动锁定
 * - 房贷对比：等额本息 vs 等额本金精确公式与省息差额
 * - 年终奖个税：2023–2027 现行中国个人所得税 7 级累进表（单独计税 vs 并入综合所得）
 */
import { lockToApprovedBreed } from '../shared/brandCats.js';

export const COFFEE_UNIT_PRICE = 18;
export const CAN_UNIT_PRICE = 12;

export const CAT_SALARY_QUOTES = {
  daily: [
    '老板画的饼啃不动，每秒入账最踏实。',
    '今天的冰美式和小鱼干，小猫先替你记账！',
    '带薪发呆三分钟，也是认真打工的一部分。',
    '离下班又近了一步，今晚给自己加个餐吧。',
  ],
  savings52: [
    '每一枚小猫爪印，都是给未来攒下的底气。',
    '慢慢攒也算数，积少成多最让人安心。',
    '今天忍住没乱买，小猫给你盖一朵小红爪！',
    '钱包鼓鼓的节奏，比刷手机治愈多了。',
  ],
};

export function createDefaultSalaryState() {
  return {
    schemaVersion: 1,
    activeTab: 'daily', // 'daily' | 'savings52' | 'calc'
    calcMode: 'mortgage', // 'mortgage' | 'bonus'
    privacyMask: false,
    breed: 'calico', // strictly locked to black | ragdoll | calico
    // 今日摸鱼赚示范口径（仅存本机，绝不上传、绝不印进晒图卡）
    monthlySalary: 12000,
    workDaysPerMonth: 21.75,
    startTime: '09:30',
    endTime: '18:30',
    // 52周存钱手账
    savingsMode: 'fixed', // 'fixed' | 'step'
    fixedWeeklyAmount: 200,
    stepBaseAmount: 10,
    stampedWeeks: [1, 2, 3, 4, 5, 6, 7, 8], // 1..52
    // 房贷对比
    mortgagePrincipalWan: 100,
    mortgageYears: 30,
    mortgageRatePct: 3.1,
    // 年终奖个税
    annualTaxableIncome: 120000,
    yearEndBonus: 48000,
    // 晒图卡自定义批注
    dailyQuoteIdx: 0,
    savingsQuoteIdx: 0,
  };
}

export function normalizeSalaryState(raw) {
  const def = createDefaultSalaryState();
  const s = raw && typeof raw === 'object' ? raw : {};
  const validWeeks = Array.isArray(s.stampedWeeks)
    ? Array.from(
        new Set(
          s.stampedWeeks
            .map((w) => Math.floor(Number(w)))
            .filter((w) => Number.isFinite(w) && w >= 1 && w <= 52),
        ),
      ).sort((a, b) => a - b)
    : def.stampedWeeks;

  return {
    schemaVersion: 1,
    activeTab: s.activeTab === 'savings52' || s.activeTab === 'calc' ? s.activeTab : 'daily',
    calcMode: s.calcMode === 'bonus' ? 'bonus' : 'mortgage',
    privacyMask: Boolean(s.privacyMask),
    breed: lockToApprovedBreed(s.breed, 'calico'),
    monthlySalary: clampNum(s.monthlySalary, 1000, 500000, def.monthlySalary),
    workDaysPerMonth: clampNum(s.workDaysPerMonth, 1, 31, def.workDaysPerMonth),
    startTime: isValidTimeStr(s.startTime) ? s.startTime : def.startTime,
    endTime: isValidTimeStr(s.endTime) ? s.endTime : def.endTime,
    savingsMode: s.savingsMode === 'step' ? 'step' : 'fixed',
    fixedWeeklyAmount: clampNum(s.fixedWeeklyAmount, 10, 50000, def.fixedWeeklyAmount),
    stepBaseAmount: clampNum(s.stepBaseAmount, 5, 1000, def.stepBaseAmount),
    stampedWeeks: validWeeks,
    mortgagePrincipalWan: clampNum(s.mortgagePrincipalWan, 1, 5000, def.mortgagePrincipalWan),
    mortgageYears: Math.round(clampNum(s.mortgageYears, 1, 40, def.mortgageYears)),
    mortgageRatePct: clampNum(s.mortgageRatePct, 0, 15, def.mortgageRatePct),
    annualTaxableIncome: clampNum(s.annualTaxableIncome, -200000, 5000000, def.annualTaxableIncome),
    yearEndBonus: clampNum(s.yearEndBonus, 0, 2000000, def.yearEndBonus),
    dailyQuoteIdx: Math.abs(Math.floor(Number(s.dailyQuoteIdx) || 0)) % CAT_SALARY_QUOTES.daily.length,
    savingsQuoteIdx: Math.abs(Math.floor(Number(s.savingsQuoteIdx) || 0)) % CAT_SALARY_QUOTES.savings52.length,
  };
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isValidTimeStr(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s.trim());
}

export function parseTimeToSeconds(hhmm) {
  const [hStr, mStr] = String(hhmm || '09:30').split(':');
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const m = Math.max(0, Math.min(59, Number(mStr) || 0));
  return h * 3600 + m * 60;
}

export function formatCountdownHms(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatMoney(amount, decimals = 2) {
  const n = Number(amount) || 0;
  return n.toLocaleString('zh-CN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * 计算今日带薪入账快照（支持传入任意时间点便于单测与示范预览）
 */
export function computeDailyEarnings(state, nowDate = new Date()) {
  const s = normalizeSalaryState(state);
  const startSec = parseTimeToSeconds(s.startTime);
  let endSec = parseTimeToSeconds(s.endTime);
  if (endSec <= startSec) endSec = startSec + 9 * 3600;
  const workDurationSec = Math.max(60, endSec - startSec);

  const dailyWage = s.monthlySalary / s.workDaysPerMonth;
  const perSecond = dailyWage / workDurationSec;
  const perHour = dailyWage / (workDurationSec / 3600);

  const nowSec =
    nowDate.getHours() * 3600 + nowDate.getMinutes() * 60 + nowDate.getSeconds() + nowDate.getMilliseconds() / 1000;

  let phase = 'working'; // 'before' | 'working' | 'after'
  let elapsedSec = 0;
  let remainSec = 0;

  if (nowSec < startSec) {
    phase = 'before';
    elapsedSec = 0;
    remainSec = workDurationSec;
  } else if (nowSec >= endSec) {
    phase = 'after';
    elapsedSec = workDurationSec;
    remainSec = 0;
  } else {
    phase = 'working';
    elapsedSec = nowSec - startSec;
    remainSec = endSec - nowSec;
  }

  const progressRatio = Math.max(0, Math.min(1, elapsedSec / workDurationSec));
  const progressPct = Math.round(progressRatio * 100);
  const earnedToday = Number((dailyWage * progressRatio).toFixed(2));
  const coffeeCount = Math.floor(earnedToday / COFFEE_UNIT_PRICE);
  const canCount = Math.floor(earnedToday / CAN_UNIT_PRICE);

  // 注意：刻意不导出 monthlySalary，防晒图卡误泄月薪基数
  return {
    phase,
    progressRatio,
    progressPct,
    earnedToday,
    perSecond,
    perHour,
    remainSec,
    remainText: phase === 'after' ? '已下班' : phase === 'before' ? '尚未开班' : formatCountdownHms(remainSec),
    coffeeCount,
    canCount,
    statusLabel:
      phase === 'after'
        ? '今日已满额落袋'
        : phase === 'before'
          ? '早起摸鱼准备中'
          : `距下班 ${formatCountdownHms(remainSec)}`,
  };
}

/**
 * 计算 52 周存钱金额表与汇总（100% 实时算术锁死）
 */
export function getWeekDepositAmount(weekIndex1Based, state) {
  const w = Math.max(1, Math.min(52, Math.floor(weekIndex1Based)));
  if (state.savingsMode === 'step') {
    return Math.round(w * state.stepBaseAmount);
  }
  return Math.round(state.fixedWeeklyAmount);
}

export function computeSavings52Summary(state) {
  const s = normalizeSalaryState(state);
  const stampedSet = new Set(s.stampedWeeks);
  const weeks = [];
  let savedAmount = 0;
  let targetAmount = 0;

  for (let w = 1; w <= 52; w += 1) {
    const amount = getWeekDepositAmount(w, s);
    const stamped = stampedSet.has(w);
    targetAmount += amount;
    if (stamped) savedAmount += amount;
    weeks.push({ week: w, label: `W${String(w).padStart(2, '0')}`, amount, stamped });
  }

  const stampedCount = s.stampedWeeks.length;
  const progressPct = targetAmount > 0 ? Math.round((savedAmount / targetAmount) * 100) : 0;

  return {
    mode: s.savingsMode,
    weeks,
    stampedCount,
    totalWeeks: 52,
    savedAmount,
    targetAmount,
    remainingAmount: Math.max(0, targetAmount - savedAmount),
    progressPct,
  };
}

export function toggleSavingsWeek(state, weekNum) {
  const s = normalizeSalaryState(state);
  const w = Math.floor(Number(weekNum));
  if (!Number.isFinite(w) || w < 1 || w > 52) return { nextState: s, added: false };
  const set = new Set(s.stampedWeeks);
  let added = false;
  if (set.has(w)) {
    set.delete(w);
  } else {
    set.add(w);
    added = true;
  }
  return {
    nextState: {
      ...s,
      stampedWeeks: Array.from(set).sort((a, b) => a - b),
    },
    added,
  };
}

/**
 * 房贷精确对比计算：等额本息 vs 等额本金
 */
export function computeMortgageComparison(principalWan, years, annualRatePct) {
  const P = Math.max(0, Number(principalWan) || 0) * 10000;
  const Y = Math.max(1, Math.min(40, Math.round(Number(years) || 30)));
  const N = Y * 12;
  const r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;

  // 等额本息 (Equal Principal & Interest)
  let epiMonthly = 0;
  let epiTotalPayment = P;
  let epiTotalInterest = 0;
  if (P > 0) {
    if (r === 0) {
      epiMonthly = P / N;
      epiTotalPayment = P;
      epiTotalInterest = 0;
    } else {
      const factor = Math.pow(1 + r, N);
      epiMonthly = (P * r * factor) / (factor - 1);
      epiTotalPayment = epiMonthly * N;
      epiTotalInterest = epiTotalPayment - P;
    }
  }

  // 等额本金 (Equal Principal)
  const monthlyPrincipal = P / N;
  const epFirstMonth = monthlyPrincipal + P * r;
  const epLastMonth = monthlyPrincipal + monthlyPrincipal * r;
  const epMonthlyDrop = monthlyPrincipal * r;
  const epTotalInterest = ((N + 1) / 2) * P * r;
  const epTotalPayment = P + epTotalInterest;

  const savedInterest = Math.max(0, epiTotalInterest - epTotalInterest);

  return {
    principal: P,
    months: N,
    years: Y,
    annualRatePct: Math.max(0, Number(annualRatePct) || 0),
    equalInstallment: {
      monthlyPayment: round2(epiMonthly),
      totalInterest: round2(epiTotalInterest),
      totalPayment: round2(epiTotalPayment),
    },
    equalPrincipal: {
      firstMonthPayment: round2(epFirstMonth),
      lastMonthPayment: round2(epLastMonth),
      monthlyDrop: round2(epMonthlyDrop),
      totalInterest: round2(epTotalInterest),
      totalPayment: round2(epTotalPayment),
    },
    savedInterest: round2(savedInterest),
    savedInterestWan: round2(savedInterest / 10000),
  };
}

// ─── 中国个人所得税现行 7 级累进税率表（2023-2027）───────────────────────────
const ANNUAL_TAX_BRACKETS = [
  { limit: 36000, rate: 0.03, deduction: 0 },
  { limit: 144000, rate: 0.1, deduction: 2520 },
  { limit: 300000, rate: 0.2, deduction: 16920 },
  { limit: 420000, rate: 0.25, deduction: 31920 },
  { limit: 660000, rate: 0.3, deduction: 52920 },
  { limit: 960000, rate: 0.35, deduction: 85920 },
  { limit: Infinity, rate: 0.45, deduction: 181920 },
];

const MONTHLY_BONUS_BRACKETS = [
  { limit: 3000, rate: 0.03, deduction: 0 },
  { limit: 12000, rate: 0.1, deduction: 210 },
  { limit: 25000, rate: 0.2, deduction: 1410 },
  { limit: 35000, rate: 0.25, deduction: 2660 },
  { limit: 55000, rate: 0.3, deduction: 4410 },
  { limit: 80000, rate: 0.35, deduction: 7160 },
  { limit: Infinity, rate: 0.45, deduction: 15160 },
];

export function calcComprehensiveAnnualTax(taxableIncome) {
  const income = Math.max(0, Number(taxableIncome) || 0);
  if (income <= 0) return 0;
  for (const b of ANNUAL_TAX_BRACKETS) {
    if (income <= b.limit) {
      return round2(Math.max(0, income * b.rate - b.deduction));
    }
  }
  return 0;
}

export function calcSeparateBonusTax(bonus) {
  const bAmt = Math.max(0, Number(bonus) || 0);
  if (bAmt <= 0) return { tax: 0, rate: 0.03, deduction: 0 };
  const monthlyAvg = bAmt / 12;
  for (const b of MONTHLY_BONUS_BRACKETS) {
    if (monthlyAvg <= b.limit) {
      return {
        tax: round2(Math.max(0, bAmt * b.rate - b.deduction)),
        rate: b.rate,
        deduction: b.deduction,
      };
    }
  }
  return { tax: 0, rate: 0.03, deduction: 0 };
}

/**
 * 年终奖个税对比：单独计税 vs 并入综合所得
 * @param {number} annualTaxableIncome 不含年终奖的年度应纳税所得额（可为负数，代表免征额/专项扣除尚有结余）
 * @param {number} bonus 年终奖总额（税前）
 */
export function computeYearEndBonusTax(annualTaxableIncome, bonus) {
  const baseTaxable = Number(annualTaxableIncome) || 0;
  const bonusAmt = Math.max(0, Number(bonus) || 0);

  const baseTax = calcComprehensiveAnnualTax(baseTaxable);
  const sepInfo = calcSeparateBonusTax(bonusAmt);
  const separateBonusTax = sepInfo.tax;
  const separateNet = round2(Math.max(0, bonusAmt - separateBonusTax));

  const mergedTotalTax = calcComprehensiveAnnualTax(baseTaxable + bonusAmt);
  const mergedBonusTax = round2(Math.max(0, mergedTotalTax - baseTax));
  const mergedNet = round2(Math.max(0, bonusAmt - mergedBonusTax));

  let recommended = 'equal';
  if (separateBonusTax < mergedBonusTax) recommended = 'separate';
  else if (mergedBonusTax < separateBonusTax) recommended = 'merged';

  const saveTax = round2(Math.abs(separateBonusTax - mergedBonusTax));

  // 检测著名年终奖盲区提示（如略超 3.6万/14.4万/30万 临界点）
  const trapRanges = [
    [36000, 38566.67, '3.6万'],
    [144000, 160500, '14.4万'],
    [300000, 318333.33, '30万'],
    [420000, 447500, '42万'],
    [660000, 706538.46, '66万'],
    [960000, 1120000, '96万'],
  ];
  let trapNote = '';
  for (const [lo, hi, label] of trapRanges) {
    if (bonusAmt > lo && bonusAmt <= hi) {
      trapNote = `金额略高于 ${label} 跳档线，建议留意单独计税与并入差额`;
      break;
    }
  }

  return {
    annualTaxableIncome: baseTaxable,
    bonus: bonusAmt,
    separate: {
      tax: separateBonusTax,
      net: separateNet,
      ratePct: Math.round(sepInfo.rate * 100),
    },
    merged: {
      tax: mergedBonusTax,
      net: mergedNet,
    },
    recommended, // 'separate' | 'merged' | 'equal'
    saveTax,
    trapNote,
  };
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}
