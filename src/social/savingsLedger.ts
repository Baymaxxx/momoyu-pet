/**
 * 摸摸鱼本地「反会员税省钱账本」（0 联网上传，100% 本机 localStorage 统计）
 * 记录每月通过猫爪压图工坊、暖纸 PDF 小作坊、剪贴板一键压图与拖文件喂猫处理的次数，
 * 用于生成 900x1200 暖纸「本月反会员税省钱战报卡 PNG」。
 */

export const SAVINGS_LEDGER_STORAGE_KEY = 'momoyu_savings_ledger_v1';
export const SAVINGS_CARD_NUDGE_THRESHOLD = 20;

export type SavingsOpCategory = 'image' | 'pdf';

export interface MonthlySavingsEntry {
  monthKey: string; // YYYY-MM
  imageOps: number;
  pdfOps: number;
  filesProcessed: number;
  bytesSaved: number;
  nudgeDismissed: boolean;
}

export interface SavingsLedgerSnapshot {
  version: 1;
  months: Record<string, MonthlySavingsEntry>;
}

export function currentMonthKey(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  return `${m[1]}年${Number(m[2])}月`;
}

function emptyMonth(monthKey: string): MonthlySavingsEntry {
  return {
    monthKey,
    imageOps: 0,
    pdfOps: 0,
    filesProcessed: 0,
    bytesSaved: 0,
    nudgeDismissed: false,
  };
}

export function loadSavingsLedger(now = new Date()): SavingsLedgerSnapshot {
  const fallback: SavingsLedgerSnapshot = {
    version: 1,
    months: { [currentMonthKey(now)]: emptyMonth(currentMonthKey(now)) },
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return fallback;
    const raw = window.localStorage.getItem(SAVINGS_LEDGER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavingsLedgerSnapshot>;
    const months: Record<string, MonthlySavingsEntry> = {};
    if (parsed && parsed.months && typeof parsed.months === 'object') {
      for (const [k, v] of Object.entries(parsed.months)) {
        if (!v || typeof v !== 'object') continue;
        months[k] = {
          monthKey: k,
          imageOps: Math.max(0, Math.round(Number(v.imageOps) || 0)),
          pdfOps: Math.max(0, Math.round(Number(v.pdfOps) || 0)),
          filesProcessed: Math.max(0, Math.round(Number(v.filesProcessed) || 0)),
          bytesSaved: Math.max(0, Math.round(Number(v.bytesSaved) || 0)),
          nudgeDismissed: Boolean(v.nudgeDismissed),
        };
      }
    }
    const cur = currentMonthKey(now);
    if (!months[cur]) months[cur] = emptyMonth(cur);
    return { version: 1, months };
  } catch {
    return fallback;
  }
}

export function saveSavingsLedger(snap: SavingsLedgerSnapshot): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SAVINGS_LEDGER_STORAGE_KEY, JSON.stringify(snap));
    }
  } catch {
    // ignore quota errors
  }
}

export function getCurrentMonthSavings(now = new Date()): MonthlySavingsEntry {
  const snap = loadSavingsLedger(now);
  const key = currentMonthKey(now);
  return snap.months[key] || emptyMonth(key);
}

/**
 * Pure transparent estimate of monthly membership fees avoided (in CNY):
 * - Image compression / ID watermark / A4 layout: ¥3 per batch op (vs image VIP / pay-per-use sites)
 * - PDF merge / split / invoice N-up / watermark: ¥5 per batch op (vs WPS / PDF VIP)
 */
export function estimateMonthlySavingsYuan(entry: Pick<MonthlySavingsEntry, 'imageOps' | 'pdfOps'>): number {
  const img = Math.max(0, Math.round(entry.imageOps || 0));
  const pdf = Math.max(0, Math.round(entry.pdfOps || 0));
  const raw = img * 3 + pdf * 5;
  if (raw === 0) return 0;
  // Cap at realistic annual-bundle equivalent for high-volume users so copy always stays credible
  return Math.min(998, raw);
}

export function recordToolboxSavingsOp(
  category: SavingsOpCategory,
  filesCount = 1,
  bytesSaved = 0,
  now = new Date(),
): {
  entry: MonthlySavingsEntry;
  totalOps: number;
  estimatedYuan: number;
  justHitNudgeThreshold: boolean;
} {
  const snap = loadSavingsLedger(now);
  const key = currentMonthKey(now);
  const cur = snap.months[key] || emptyMonth(key);
  const prevOps = cur.imageOps + cur.pdfOps;

  if (category === 'image') {
    cur.imageOps += 1;
  } else {
    cur.pdfOps += 1;
  }
  cur.filesProcessed += Math.max(1, Math.round(filesCount));
  cur.bytesSaved += Math.max(0, Math.round(bytesSaved));
  snap.months[key] = cur;
  saveSavingsLedger(snap);

  const totalOps = cur.imageOps + cur.pdfOps;
  const justHitNudgeThreshold =
    prevOps < SAVINGS_CARD_NUDGE_THRESHOLD &&
    totalOps >= SAVINGS_CARD_NUDGE_THRESHOLD &&
    !cur.nudgeDismissed;

  return {
    entry: cur,
    totalOps,
    estimatedYuan: estimateMonthlySavingsYuan(cur),
    justHitNudgeThreshold,
  };
}

export function shouldShowSavingsReportNudge(entry: MonthlySavingsEntry): boolean {
  return !entry.nudgeDismissed && entry.imageOps + entry.pdfOps >= SAVINGS_CARD_NUDGE_THRESHOLD;
}

export function dismissSavingsReportNudge(now = new Date()): void {
  const snap = loadSavingsLedger(now);
  const key = currentMonthKey(now);
  const cur = snap.months[key] || emptyMonth(key);
  cur.nudgeDismissed = true;
  snap.months[key] = cur;
  saveSavingsLedger(snap);
}
