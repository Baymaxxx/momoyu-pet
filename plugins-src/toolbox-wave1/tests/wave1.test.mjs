import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeDaysUntil,
  computeLevelInfo,
  computeStreakDays,
  computeWeeklySummary,
  computeYear36Matrix,
  createDefaultHabitState,
  formatDateKey,
  getTenDayCoordinate,
  getTenDayPeriodDates,
  recordFocusSession,
  toggleTaskCheck,
  toggleTenDayStamp,
} from '../src/cat-habit-rpg/habitModel.js';
import {
  RECEIPT_BACKDROPS,
  RECEIPT_TEMPLATES,
  computeReceiptTotals,
  createTemplatePreset,
} from '../src/warm-receipt-maker/receiptModel.js';
import {
  CARD_THEMES,
  DEFAULT_DEMO_NOTE,
  autoSplitDenseNote,
  parseInlineRuns,
  parseNoteToCards,
  runsToPlainText,
} from '../src/warm-card-studio/cardParser.js';
import { encodeQrMatrix } from '../src/shared/qrMatrix.js';
import { buildStoreZip, crc32 } from '../src/shared/canvasKit.js';

// ─── #5 小猫游戏化自律打卡本 ─────────────────────────────────────────────────
test('cat-habit-rpg: level progression, daily toggle, focus session & zero-mismatch weekly report', () => {
  const ref = new Date(2026, 11, 13, 12, 0, 0); // 2026-12-13 (Sunday)
  let st = createDefaultHabitState(ref);
  assert.equal(st.tasks.length, 3);
  assert.equal(computeLevelInfo(0).level, 1);

  // Check tasks across Mon..Sun (Dec 7..13, 2026)
  for (let day = 7; day <= 13; day += 1) {
    const key = `2026-12-${String(day).padStart(2, '0')}`;
    const r1 = toggleTaskCheck(st, 't-words', key);
    st = r1.state;
    assert.equal(r1.checked, true);
    assert.equal(r1.deltaExp, 15);
    if (day % 2 === 0) {
      const r2 = toggleTaskCheck(st, 't-sleep', key);
      st = r2.state;
    }
  }

  // Record 2 focus sessions (25m + 35m = 60m = 1.0h)
  st = recordFocusSession(st, 25, '2026-12-12').state;
  st = recordFocusSession(st, 35, '2026-12-13').state;

  const summary = computeWeeklySummary(st, ref);
  assert.equal(summary.checkedDays, 7);
  assert.equal(summary.streakDays, 7);
  assert.equal(summary.focusHours, 1);

  // Strict arithmetic consistency assertions (zero mismatch!)
  const sumDone = summary.days.reduce((acc, d) => acc + d.doneCount, 0);
  const sumPlanned = summary.days.reduce((acc, d) => acc + d.plannedCount, 0);
  const sumExp = summary.days.reduce((acc, d) => acc + d.exp, 0);
  const sumFocus = summary.days.reduce((acc, d) => acc + d.focusMinutes, 0);

  assert.equal(summary.totalDoneItems, sumDone);
  assert.equal(summary.totalPlannedItems, sumPlanned);
  assert.equal(summary.weeklyExp, sumExp);
  assert.equal(summary.totalFocusMinutes, sumFocus);
  assert.equal(summary.bestHabitTitle, '背完 30 个高频词');
  assert.equal(summary.bestHabitCount, 7);
  assert.ok(summary.levelInfo.level >= 3);

  // Toggle back unchecks and reduces exp cleanly
  const undo = toggleTaskCheck(st, 't-words', '2026-12-13');
  assert.equal(undo.checked, false);
  assert.equal(undo.deltaExp, -15);
  assert.equal(undo.state.totalExp, st.totalExp - 15);
});

test('cat-habit-rpg: 36x10 matrix, manual stamp & countdown calculation', () => {
  const ref = new Date(2026, 11, 13);
  const coord = getTenDayCoordinate(ref);
  assert.equal(coord.period, 35);
  const dates = getTenDayPeriodDates(2026, 35);
  assert.equal(dates.length, 10);

  let st = createDefaultHabitState(ref);
  for (let i = 0; i < 8; i += 1) {
    st = toggleTenDayStamp(st, dates[i].dateKey, i).state;
  }
  const matrix = computeYear36Matrix(st, 2026);
  assert.equal(matrix.length, 36);
  const p35 = matrix.find((m) => m.period === 35);
  assert.equal(p35.count, 8);
  assert.equal(p35.level, 3);

  assert.equal(computeDaysUntil('2026-12-23', ref), 10);
  assert.equal(computeStreakDays(st, new Date(2026, 11, 15)) >= 0, true);
  assert.match(formatDateKey(ref), /^2026-12-13$/);
});

// ─── #2 暖纸创意小票机 ───────────────────────────────────────────────────────
test('warm-receipt-maker: 4 templates valid, Chinese copy clean & arithmetic strictly locked', () => {
  assert.equal(RECEIPT_TEMPLATES.length, 4);
  assert.equal(RECEIPT_BACKDROPS.length, 3);

  // Commission currency mode must sum strictly
  const comm = createTemplatePreset('commission');
  const commTot = computeReceiptTotals(comm);
  assert.equal(commTot.numericSum, 260);
  assert.equal(commTot.totalDisplay, '¥260');

  // Modifying quantity & amount immediately updates sum
  comm.items[0].qty = 2;
  comm.items[0].amount = 100.5;
  comm.items[1].amount = 49;
  comm.items.splice(2);
  const commTot2 = computeReceiptTotals(comm);
  assert.equal(commTot2.numericSum, 250);
  assert.equal(commTot2.totalDisplay, '¥250');

  // Mood mode must NEVER output ¥ symbol and must sum percentages accurately
  const work = createTemplatePreset('workday');
  const workTot = computeReceiptTotals(work);
  assert.equal(workTot.numericSum, 100);
  assert.equal(workTot.totalDisplay, '+100%');
  assert.ok(!workTot.totalDisplay.includes('¥'));

  // Adoption & memory templates have valid Chinese copy & zero banned words
  for (const tpl of RECEIPT_TEMPLATES) {
    const preset = createTemplatePreset(tpl.id);
    const json = JSON.stringify(preset);
    assert.ok(!/Demo|Sample|ANONYMIZED|Lorem|Canvas|Base64/i.test(json));
    assert.ok(preset.items.length >= 4);
  }
});

// ─── #3 暖纸知识卡片排版器 ───────────────────────────────────────────────────
test('warm-card-studio: parses demo cleanly with ZERO markdown symbol leaks & auto-splits dense pages', () => {
  assert.equal(CARD_THEMES.length, 4);
  // Ensure zero banned purple/blue/neon colors in themes
  for (const t of CARD_THEMES) {
    const joined = JSON.stringify(t).toLowerCase();
    assert.ok(!joined.includes('#c8f538'));
    assert.ok(!joined.includes('#6366f1'));
    assert.ok(!joined.includes('#8b5cf6'));
  }

  const cards = parseNoteToCards(DEFAULT_DEMO_NOTE);
  assert.equal(cards.length, 4); // 1 cover + 3 body pages
  assert.equal(cards[0].kind, 'cover');
  assert.equal(cards[1].kind, 'body');

  // Verify highlight parsing & ZERO stray markdown characters (# * > `)
  const runs = parseInlineRuns('每天交付 **1 件关键产出** 与 `专注块`');
  assert.equal(runs.some((r) => r.highlight && r.text === '1 件关键产出'), true);
  assert.equal(runsToPlainText(runs), '每天交付 1 件关键产出 与 专注块');

  for (const card of cards) {
    assert.ok(!/[#*>`]/.test(card.titlePlain), `标题残留源码符号: ${card.titlePlain}`);
    for (const blk of card.blocks || []) {
      const txt = runsToPlainText(blk.runs);
      assert.ok(!/[#*>`]/.test(txt), `正文残留源码符号: ${txt}`);
      assert.ok(!/^-\s/.test(txt), `列表项残留短横线: ${txt}`);
    }
  }

  // Dense page detection & autoSplitDenseNote
  const denseNote = `# 长文测试\n## 01 · 很长的一节\n` + Array.from({ length: 8 }, (_, i) => `- 第 ${i + 1} 条非常有干货的效率实战建议，一定要记下来在工位上立刻用起来。`).join('\n');
  const before = parseNoteToCards(denseNote);
  assert.equal(before[1].isDense, true);
  const splitText = autoSplitDenseNote(denseNote, 130);
  const after = parseNoteToCards(splitText);
  assert.ok(after.length > before.length, `期望自动拆页后页数增加: before=${before.length}, after=${after.length}`);
});

// ─── Shared QR & Zero-Dependency ZIP STORE Builder ───────────────────────────
test('shared: ISO/IEC 18004 QR matrix & zero-dependency ZIP STORE archive integrity', () => {
  const qr = encodeQrMatrix('https://lingjidan.cn/tools/receipt');
  assert.ok(qr.size >= 25 && qr.size <= 57);
  assert.equal(qr.modules.length, qr.size);
  // Verify top-left 7x7 finder corners are dark
  assert.equal(qr.modules[0][0], true);
  assert.equal(qr.modules[0][6], true);
  assert.equal(qr.modules[6][0], true);
  assert.equal(qr.modules[3][3], true);

  // Verify ZIP STORE builder produces valid PK headers & exact CRC32
  const payloadA = new TextEncoder().encode('hello warm paper 1');
  const payloadB = new TextEncoder().encode('hello warm paper 2');
  const zip = buildStoreZip([
    { name: '01-封面.png', bytes: payloadA },
    { name: '02-正文.png', bytes: payloadB },
  ]);
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  assert.equal(dv.getUint32(0, true), 0x04034b50); // Local File Header signature
  assert.equal(dv.getUint32(14, true), crc32(payloadA));
  // EOCD at end (last 22 bytes)
  const eocdOff = zip.byteLength - 22;
  assert.equal(dv.getUint32(eocdOff, true), 0x06054b50);
  assert.equal(dv.getUint16(eocdOff + 8, true), 2);
  assert.equal(dv.getUint16(eocdOff + 10, true), 2);
});
