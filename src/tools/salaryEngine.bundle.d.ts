export interface ApprovedBreedInfo {
  id: 'black' | 'ragdoll' | 'calico';
  name: string;
  shortName: string;
  badge: string;
}

export interface SalaryState {
  schemaVersion: number;
  activeTab: 'daily' | 'savings52' | 'calc';
  calcMode: 'mortgage' | 'bonus';
  privacyMask: boolean;
  breed: 'black' | 'ragdoll' | 'calico';
  monthlySalary: number;
  workDaysPerMonth: number;
  startTime: string;
  endTime: string;
  savingsMode: 'fixed' | 'step';
  fixedWeeklyAmount: number;
  stepBaseAmount: number;
  stampedWeeks: number[];
  mortgagePrincipalWan: number;
  mortgageYears: number;
  mortgageRatePct: number;
  annualTaxableIncome: number;
  yearEndBonus: number;
  dailyQuoteIdx: number;
  savingsQuoteIdx: number;
}

export const APPROVED_WAVE2_BREEDS: ApprovedBreedInfo[];
export const CAT_SALARY_QUOTES: { daily: string[]; savings52: string[] };
export const COFFEE_UNIT_PRICE: number;
export const CAN_UNIT_PRICE: number;
export const SALARY_CARD_W: number;
export const SALARY_CARD_H: number;
export const SALARY_QR_URL: string;

export function lockToApprovedBreed(breedId?: string, fallback?: string): 'black' | 'ragdoll' | 'calico';
export function getApprovedBreedMeta(breedId?: string, fallback?: string): ApprovedBreedInfo;
export function createDefaultSalaryState(): SalaryState;
export function normalizeSalaryState(raw: unknown): SalaryState;
export function formatMoney(amount: number, decimals?: number): string;
export function computeDailyEarnings(state: SalaryState, nowDate?: Date): {
  phase: 'before' | 'working' | 'after';
  progressRatio: number;
  progressPct: number;
  earnedToday: number;
  perSecond: number;
  perHour: number;
  remainSec: number;
  remainText: string;
  coffeeCount: number;
  canCount: number;
  statusLabel: string;
};
export function computeSavings52Summary(state: SalaryState): {
  mode: 'fixed' | 'step';
  weeks: Array<{ week: number; label: string; amount: number; stamped: boolean }>;
  stampedCount: number;
  totalWeeks: number;
  savedAmount: number;
  targetAmount: number;
  remainingAmount: number;
  progressPct: number;
};
export function toggleSavingsWeek(state: SalaryState, weekNum: number): { nextState: SalaryState; added: boolean };
export function computeMortgageComparison(principalWan: number, years: number, annualRatePct: number): {
  principal: number;
  months: number;
  years: number;
  annualRatePct: number;
  equalInstallment: { monthlyPayment: number; totalInterest: number; totalPayment: number };
  equalPrincipal: { firstMonthPayment: number; lastMonthPayment: number; monthlyDrop: number; totalInterest: number; totalPayment: number };
  savedInterest: number;
  savedInterestWan: number;
};
export function computeYearEndBonusTax(annualTaxableIncome: number, bonus: number): {
  annualTaxableIncome: number;
  bonus: number;
  separate: { tax: number; net: number; ratePct: number };
  merged: { tax: number; net: number };
  recommended: 'separate' | 'merged' | 'equal';
  saveTax: number;
  trapNote: string;
};
export function renderSalaryShareCanvas(
  canvas: HTMLCanvasElement,
  state: SalaryState,
  opts?: { mode?: 'daily' | 'savings52'; breed?: string; catImageSrc?: string; nowDate?: Date; quoteText?: string },
): Promise<void>;
export function exportSalarySharePngBlob(
  state: SalaryState,
  opts?: { mode?: 'daily' | 'savings52'; breed?: string; catImageSrc?: string; nowDate?: Date; quoteText?: string },
): Promise<Blob>;
export function todayStamp(d?: Date): string;
