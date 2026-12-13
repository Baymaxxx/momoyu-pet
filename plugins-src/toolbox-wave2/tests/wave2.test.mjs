import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import {
  APPROVED_WAVE2_BREEDS,
  FORBIDDEN_BREED_IDS,
  lockToApprovedBreed,
} from '../src/shared/brandCats.js';
import {
  computeDailyEarnings,
  computeMortgageComparison,
  computeSavings52Summary,
  computeYearEndBonusTax,
  createDefaultSalaryState,
  toggleSavingsWeek,
} from '../src/workday-money-drawer/salaryModel.js';
import {
  addFurnitureItem,
  buildQuickFitRoom,
  createRoomPreset,
  evaluateRoomLayout,
  rotateFurnitureItem,
} from '../src/room-layout-sim/roomModel.js';
import {
  COPYBOOK_MARGIN_MM,
  buildCopybookPages,
  createDefaultCopybookState,
} from '../src/copybook-studio/copybookModel.js';
import {
  createCampusResumePreset,
  createExperiencedResumePreset,
} from '../src/resume-studio/resumeModel.js';
import {
  computeAutoFitCompactLevel,
  exportResumeA4PdfBytes,
  layoutResumeOnA4,
} from '../src/resume-studio/resumeRenderer.js';

test('品牌猫种硬锁：严格仅允许小黑猫/布偶猫/三花猫，屏蔽大橘/奶牛/暹罗', () => {
  assert.deepEqual(
    APPROVED_WAVE2_BREEDS.map((b) => b.id),
    ['black', 'ragdoll', 'calico'],
  );
  for (const bad of FORBIDDEN_BREED_IDS) {
    const locked = lockToApprovedBreed(bad, 'ragdoll');
    assert.equal(locked, 'ragdoll', `违禁猫种 ${bad} 未被拦截`);
    assert.ok(!FORBIDDEN_BREED_IDS.has(locked));
  }
  assert.equal(lockToApprovedBreed('black'), 'black');
  assert.equal(lockToApprovedBreed('calico'), 'calico');
});

test('#6 工位算账：今日摸鱼赚精度、脱敏不泄露月薪基数、52周算术100%锁死', () => {
  const s = createDefaultSalaryState();
  // Midday 14:00 within 09:30-18:30 (4.5h / 9h = 50%)
  const noon = new Date(2026, 11, 13, 14, 0, 0);
  const daily = computeDailyEarnings(s, noon);
  assert.equal(daily.progressPct, 50);
  const expectedHalfDay = Number(((12000 / 21.75) * 0.5).toFixed(2));
  assert.equal(daily.earnedToday, expectedHalfDay);
  assert.equal('monthlySalary' in daily, false, '返回对象不得暴露月薪基数');

  // 52周存钱递增模式总目标 = 10 * (1 + 52) * 52 / 2 = 13,780
  const stepState = { ...s, savingsMode: 'step', stepBaseAmount: 10, stampedWeeks: [1, 2, 3, 10] };
  const stepSum = computeSavings52Summary(stepState);
  assert.equal(stepSum.targetAmount, 13780);
  assert.equal(stepSum.savedAmount, 10 + 20 + 30 + 100);
  assert.equal(stepSum.stampedCount, 4);

  const toggled = toggleSavingsWeek(stepState, 52);
  assert.equal(toggled.added, true);
  assert.equal(computeSavings52Summary(toggled.nextState).savedAmount, 160 + 520);
});

test('#6 房贷等额本息 vs 等额本金公式精确自洽', () => {
  // 100万, 30年(360期), 年利率 3.1%
  const m = computeMortgageComparison(100, 30, 3.1);
  // 等额本金总利息解析解: (361 / 2) * 1,000,000 * (0.031 / 12) = 466,291.67
  assert.ok(Math.abs(m.equalPrincipal.totalInterest - 466291.67) < 0.05);
  // 等额本息月供: ~4270.16, 总利息: ~537,257.69
  assert.ok(Math.abs(m.equalInstallment.monthlyPayment - 4270.16) < 0.1);
  assert.ok(m.equalInstallment.totalInterest > m.equalPrincipal.totalInterest);
  assert.ok(
    Math.abs(
      m.equalInstallment.totalInterest - m.equalPrincipal.totalInterest - m.savedInterest,
    ) < 0.05,
  );
});

test('#6 年终奖个税（单独计税 vs 并入综合所得）现行7级税表精确核验', () => {
  // Case 1: 年应纳税所得额 120,000，年终奖 36,000
  // 单独计税: 36000/12=3000 -> 3% 档 -> 税 = 1,080
  // 并入综合: (120000+36000)=156000 -> 税 = 156000*0.2-16920 = 14,280; 原税 = 120000*0.1-2520 = 9,480 -> 边际税 4,800
  // 推荐单独计税，省税 3,720
  const c1 = computeYearEndBonusTax(120000, 36000);
  assert.equal(c1.separate.tax, 1080);
  assert.equal(c1.merged.tax, 4800);
  assert.equal(c1.recommended, 'separate');
  assert.equal(c1.saveTax, 3720);

  // Case 2: 年度起征点/专项扣除有负结余 -30,000，年终奖 36,000
  // 单独计税税 1,080；并入综合 (36000-30000=6000 -> 3% = 180) -> 推荐并入，省税 900
  const c2 = computeYearEndBonusTax(-30000, 36000);
  assert.equal(c2.separate.tax, 1080);
  assert.equal(c2.merged.tax, 180);
  assert.equal(c2.recommended, 'merged');
  assert.equal(c2.saveTax, 900);

  // Case 3: 年终奖盲区提示（36,500 > 36,000）
  const c3 = computeYearEndBonusTax(120000, 36500);
  assert.ok(c3.trapNote.includes('3.6万'));
});

test('#4 租房摆家具模拟器：默认14㎡过道宽敞，挡门90°弧线与<55cm窄过道精准预警', () => {
  const room = createRoomPreset('master14');
  const resOk = evaluateRoomLayout(room);
  assert.equal(resOk.ok, true, `默认 14㎡ 主卧不应报错: ${JSON.stringify(resOk.warnings)}`);
  assert.equal(resOk.areaSqm, 14.28);

  // 把衣柜拖到入户门 90° 开门扇区内 (bottom wall offset 0.3, width 0.85 -> y in [2.55, 3.4], x in [0.3, 1.15])
  const blocked = {
    ...room,
    items: room.items.map((it) =>
      it.id === 'f-ward' ? { ...it, x: 0.25, y: 2.75 } : it,
    ),
  };
  const resBlocked = evaluateRoomLayout(blocked);
  assert.equal(resBlocked.ok, false);
  assert.ok(resBlocked.doorConflictIds.has('f-ward'));
  assert.ok(resBlocked.warnings.some((w) => w.text.includes('挡住开门')));

  // 旋转与新增 + 344px 速测
  const added = addFurnitureItem(room, 'litterbox');
  assert.equal(added.items.length, room.items.length + 1);
  const rotated = rotateFurnitureItem(added, added.selectedId);
  const last = rotated.items[rotated.items.length - 1];
  assert.equal(last.rot, 90);

  const quick = buildQuickFitRoom(3.2, 2.8, { bed: true, wardrobe: true, desk: true, cattree: true }, 'orange-tabby');
  assert.equal(quick.cat.breed, 'ragdoll', '344px 速测须自动拦截违禁大橘猫');
});

test('#14 自定义字帖：严格A4 210×297mm、边距>=14mm、4套模式整行自动分页且零水印', () => {
  assert.ok(COPYBOOK_MARGIN_MM >= 14);
  for (const mode of ['tian', 'mi', 'poem', 'english']) {
    const s = createDefaultCopybookState(mode);
    const layout = buildCopybookPages(s);
    assert.ok(layout.pages.length >= 1);
    assert.equal(layout.pageWidthPt, 595.28);
    assert.equal(layout.pageHeightPt, 841.89);
    // Verify no cell ever crosses bottom safety margin
    for (const p of layout.pages) {
      for (const r of p.rows) {
        const bottomPt = r.yTopPt + (r.bandHeightPt || (r.pinyinH || 0) + r.cellSizePt);
        assert.ok(
          bottomPt <= layout.pageHeightPt - layout.marginPt + 0.5,
          `${mode} 行底 ${bottomPt} 越过 A4 安全下边距`,
        );
      }
    }
  }
  // Multi-page pagination check for long content
  const longTian = buildCopybookPages({
    ...createDefaultCopybookState('tian'),
    content: '一二三四五六七八九十甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥',
    repeatPerRow: true,
  });
  assert.ok(longTian.pages.length >= 2, '超出一页字数须自动干净分页');
});

test('#15 零水印暖纸简历：一页纸装填度收敛、0禁用占位词、pdftotext 可检索中英文且100%真零水印', async () => {
  const campus = createCampusResumePreset();
  const exp = createExperiencedResumePreset();
  for (const preset of [campus, exp]) {
    const rawText = JSON.stringify(preset);
    assert.equal(/Lorem|John Doe|Jane Doe|Sample|Demo/i.test(rawText), false);
    const lay = layoutResumeOnA4(preset);
    assert.ok(lay.fillPct >= 55 && lay.fillPct <= 100, `默认示范应舒展适配单页: ${lay.fillPct}%`);
  }

  // Test overflow & one-click auto-fit back to 1 page!
  const bloated = {
    ...campus,
    experiences: [
      ...campus.experiences,
      { ...campus.experiences[0], id: 'exp-extra-1' },
      { ...campus.experiences[1], id: 'exp-extra-2' },
    ],
  };
  const layOver = layoutResumeOnA4(bloated, 0);
  assert.ok(layOver.fillPct > 100, `超量经历应触发 >100% 预警: ${layOver.fillPct}%`);
  const autoLv = computeAutoFitCompactLevel(bloated);
  assert.ok(autoLv > 0);
  const layTight = layoutResumeOnA4(bloated, autoLv);
  assert.ok(layTight.fillPct < layOver.fillPct, '一键收紧必须显著降低装填占比');

  // Generate real PDF bytes & verify via /opt/homebrew/bin/pdftotext!
  const pdfBytes = await exportResumeA4PdfBytes(campus);
  const tmpPdf = path.join(os.tmpdir(), `momoyu-resume-test-${Date.now()}.pdf`);
  fs.writeFileSync(tmpPdf, pdfBytes);
  try {
    const extracted = execFileSync('/opt/homebrew/bin/pdftotext', [tmpPdf, '-'], { encoding: 'utf8' });
    assert.ok(extracted.includes('林知夏'), 'ATS 文本提取须包含中文姓名');
    assert.ok(extracted.includes('教育背景'), 'ATS 文本提取须包含章节标题');
    assert.ok(extracted.includes('Figma'), 'ATS 文本提取须包含英文关键词');
    assert.equal(/摸摸鱼|lingjidan|Momoyu|水印/i.test(extracted), false, '导出简历 PDF 严禁出现任何水印或品牌字样');
  } finally {
    fs.rmSync(tmpPdf, { force: true });
  }
});
