/**
 * 摸摸鱼百宝箱 Layer C 插件：#6 工位算账小抽屉（workday-money-drawer）
 * 严格对齐 wave2-free-tools-design-spec.md 第 1.1 节：
 * - 344×576 窄屏独立纵排 flex（.w1-shell + .w1-scroll-body + 不透明 .w1-act-bar，零压盖表单、按钮零折行）
 * - 三态分段：今日摸鱼赚 | 52周存钱 | 速算抽屉
 * - 老板防窥「小猫遮眼」秒切 ¥ ***.** + 小黑猫捂眼态
 * - 52周 4×13 暖纸手账格盖朱红小猫爪，实时算术锁死并喂桌面小猫 +10 经验
 * - 品牌猫种强锁：严格仅使用【小黑猫、布偶猫、三花猫】
 * - 切子视图自动清 Toast
 */
import {
  escHtml,
  exportPngWithHost,
  todayStamp,
} from '../../../toolbox-wave1/src/shared/canvasKit.js';
import { injectWave1Styles } from '../../../toolbox-wave1/src/shared/wave1Styles.js';
import {
  APPROVED_WAVE2_BREEDS,
  extractApprovedCatSrcFromHost,
  lockToApprovedBreed,
} from '../shared/brandCats.js';
import {
  computeDailyEarnings,
  computeMortgageComparison,
  computeSavings52Summary,
  computeYearEndBonusTax,
  createDefaultSalaryState,
  formatMoney,
  normalizeSalaryState,
  toggleSavingsWeek,
} from './salaryModel.js';
import { exportSalarySharePngBlob, renderSalaryShareCanvas } from './salaryCardCanvas.js';

const EYE_HIDE_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12c2.5-4.5 5.8-6.5 9-6.5s6.5 2 9 6.5"/><path d="M5 14l-1.5 2.5M12 15.5V18.5M19 14l1.5 2.5"/></svg>`;
const EYE_OPEN_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>`;
const PAW_SEAL_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="15.4" rx="5.2" ry="4" fill="currentColor"/><circle cx="6.8" cy="10.2" r="2.1" fill="currentColor"/><circle cx="10.4" cy="7.6" r="2.2" fill="currentColor"/><circle cx="14.2" cy="7.6" r="2.2" fill="currentColor"/><circle cx="17.5" cy="10.4" r="2" fill="currentColor"/></svg>`;

let state = createDefaultSalaryState();
let loaded = false;
let loadPromise = null;
let showConfigFold = false;
let showGoalEdit = false;
let shareCardMode = null; // null | 'daily' | 'savings52'
let liveTimer = null;

function injectSalaryStyles() {
  injectWave1Styles();
  const id = 'momoyu-wave2-salary-styles';
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = `
.w1-shell .w1-scroll-body {
  padding-bottom: 18px;
}
.sl-fold-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-height: 36px;
  padding: 5px 10px;
  border-radius: 11px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  font-size: 11px;
  color: var(--cp-ink-2);
}
.sl-fold-btn {
  appearance: none;
  border: none;
  background: transparent;
  color: var(--cp-accent);
  font: inherit;
  font-size: 11px;
  font-weight: 750;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  padding: 2px 4px;
}
[data-momoyu-theme="dark"] .sl-fold-btn,
[data-momoyu-theme="midnight"] .sl-fold-btn,
[data-momoyu-theme="forest"] .sl-fold-btn {
  color: #f5a26b;
}
.sl-stage-card {
  border-radius: 18px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border-strong);
  padding: 13px 13px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 6px 18px rgba(62, 40, 18, 0.06);
}
.sl-mask-pill {
  appearance: none;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink);
  height: 26px;
  padding: 0 9px;
  border-radius: 999px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
  flex-shrink: 0;
}
.sl-mask-pill.active {
  background: #27201b;
  color: #faf6ef;
  border-color: #27201b;
}
.sl-hero-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.sl-big-num {
  font-size: 36px;
  font-weight: 900;
  line-height: 1.08;
  letter-spacing: -0.025em;
  color: #e46835;
  font-variant-numeric: tabular-nums;
  min-width: 0;
  white-space: nowrap;
}
[data-momoyu-theme="dark"] .sl-big-num,
[data-momoyu-theme="midnight"] .sl-big-num,
[data-momoyu-theme="forest"] .sl-big-num {
  color: #f5a26b;
}
.sl-cat-stage {
  position: relative;
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: var(--cp-soft);
  border: 1.5px solid var(--cp-border-strong);
  display: grid;
  place-items: center;
  flex-shrink: 0;
  cursor: pointer;
}
.sl-cat-cover-paws {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgba(29, 25, 22, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.sl-paw-shield {
  width: 14px;
  height: 11px;
  border-radius: 999px;
  background: #23252c;
  border: 1.5px solid #f5a26b;
  transform: rotate(-10deg);
}
.sl-paw-shield.right {
  transform: rotate(10deg);
}
.sl-prog-track {
  width: 100%;
  height: 7px;
  border-radius: 999px;
  background: var(--cp-soft);
  overflow: hidden;
}
.sl-prog-fill {
  height: 100%;
  border-radius: 999px;
  background: #e46835;
  transition: width 260ms ease;
}
.sl-humor-bar {
  padding: 7px 10px;
  border-radius: 10px;
  background: rgba(228, 104, 53, 0.09);
  color: var(--cp-ink);
  font-size: 11.5px;
  font-weight: 650;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}
[data-momoyu-theme="dark"] .sl-humor-bar,
[data-momoyu-theme="midnight"] .sl-humor-bar,
[data-momoyu-theme="forest"] .sl-humor-bar {
  background: rgba(228, 104, 53, 0.22);
  color: #f5a26b;
}
.sl-breed-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}
.sl-breed-pill {
  appearance: none;
  border: 1px solid var(--cp-border-strong);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  height: 28px;
  border-radius: 999px;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.sl-breed-pill.active {
  border-color: var(--cp-accent);
  background: var(--cp-card);
  color: var(--cp-accent);
}
[data-momoyu-theme="dark"] .sl-breed-pill.active,
[data-momoyu-theme="midnight"] .sl-breed-pill.active,
[data-momoyu-theme="forest"] .sl-breed-pill.active {
  color: #f5a26b;
}
.sl-w52-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}
.sl-w52-cell {
  position: relative;
  appearance: none;
  border: 1px dashed var(--cp-border-strong);
  background: var(--cp-card);
  color: var(--cp-ink);
  height: 46px;
  border-radius: 10px;
  padding: 4px 3px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  cursor: pointer;
  font: inherit;
  font-variant-numeric: tabular-nums;
  overflow: hidden;
  transition: border-color 140ms ease, background 140ms ease, transform 120ms ease;
}
.sl-w52-cell:active {
  transform: scale(0.96);
}
.sl-w52-cell.stamped {
  border-style: solid;
  border-color: rgba(201, 75, 30, 0.45);
  background: rgba(228, 104, 53, 0.11);
}
[data-momoyu-theme="dark"] .sl-w52-cell.stamped,
[data-momoyu-theme="midnight"] .sl-w52-cell.stamped,
[data-momoyu-theme="forest"] .sl-w52-cell.stamped {
  background: rgba(228, 104, 53, 0.22);
}
.sl-w52-w {
  font-size: 9.5px;
  font-weight: 700;
  color: var(--cp-ink-2);
}
.sl-w52-amt {
  font-size: 11.5px;
  font-weight: 800;
  color: var(--cp-ink);
  white-space: nowrap;
}
.sl-w52-seal {
  position: absolute;
  right: 2px;
  bottom: 1px;
  color: rgba(201, 75, 30, 0.72);
  transform: rotate(-16deg);
  pointer-events: none;
}
[data-momoyu-theme="dark"] .sl-w52-seal,
[data-momoyu-theme="midnight"] .sl-w52-seal,
[data-momoyu-theme="forest"] .sl-w52-seal {
  color: rgba(245, 162, 107, 0.85);
}
.sl-cmp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.sl-cmp-card {
  border-radius: 13px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 9px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.sl-cmp-card.recommended {
  border-color: rgba(44, 143, 93, 0.48);
  background: rgba(44, 143, 93, 0.08);
}
.sl-cmp-title {
  font-size: 11px;
  font-weight: 750;
  color: var(--cp-ink-2);
  white-space: nowrap;
}
.sl-cmp-val {
  font-size: 16px;
  font-weight: 900;
  color: var(--cp-ink);
  white-space: nowrap;
}
.sl-cmp-sub {
  font-size: 10.5px;
  color: var(--cp-ink-2);
  line-height: 1.4;
}
.sl-green-banner {
  border-radius: 11px;
  padding: 8px 10px;
  background: rgba(44, 143, 93, 0.13);
  border: 1px solid rgba(44, 143, 93, 0.32);
  color: #1f6f46;
  font-size: 11.5px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
[data-momoyu-theme="dark"] .sl-green-banner,
[data-momoyu-theme="midnight"] .sl-green-banner,
[data-momoyu-theme="forest"] .sl-green-banner {
  color: #7ee3ad;
  background: rgba(44, 143, 93, 0.2);
}
`;
  document.head.appendChild(style);
}

function clearPanelToast() {
  if (typeof document === 'undefined') return;
  const toastEl = document.getElementById('cp-toast');
  if (toastEl) {
    toastEl.textContent = '';
    toastEl.classList.add('hidden');
    toastEl.classList.remove('show', 'err', 'error');
  }
}

async function ensureLoaded(host) {
  if (loaded) return;
  if (!loadPromise) {
    loadPromise = host.storage
      .load(createDefaultSalaryState())
      .then((raw) => {
        state = normalizeSalaryState(raw);
        loaded = true;
      })
      .catch(() => {
        state = createDefaultSalaryState();
        loaded = true;
      });
  }
  await loadPromise;
}

function persist(host) {
  void host.storage.save(state);
}

function stopLiveTicker() {
  if (liveTimer !== null) {
    window.clearInterval(liveTimer);
    liveTimer = null;
  }
}

function renderShareCardView(container, host) {
  stopLiveTicker();
  const mode = shareCardMode === 'savings52' ? 'savings52' : 'daily';
  const catInfo = extractApprovedCatSrcFromHost(host, state.breed);

  container.innerHTML = `
    <div class="w1-shell">
      <div class="cp-row" style="justify-content:space-between;align-items:center;gap:6px;flex-shrink:0;">
        <button type="button" class="cp-btn cp-btn-ghost w1-nowrap" id="btn-sl-share-back" style="padding:5px 9px;">‹ 返回</button>
        <strong style="font-size:12.5px;white-space:nowrap;">${mode === 'daily' ? '3:4 摸鱼财报卡' : '3:4 存钱战报卡'}</strong>
        <span class="w1-trust-pill"><span class="w1-trust-dot"></span>已脱敏</span>
      </div>

      <div class="w1-scroll-body">
        <div class="w1-preview-wrap">
          <canvas id="sl-share-canvas" class="w1-preview-canvas" width="900" height="1200"></canvas>
          <div style="font-size:10.5px;color:var(--cp-ink-2);text-align:center;">
            900 × 1200 高清图 · 不含月薪基数 · 附离线真二维码
          </div>
        </div>

        <div class="sl-breed-bar" role="group" aria-label="切换卡片主推猫种">
          ${APPROVED_WAVE2_BREEDS.map(
            (b) =>
              `<button type="button" class="sl-breed-pill w1-nowrap ${state.breed === b.id ? 'active' : ''}" data-sl-breed="${b.id}">${escHtml(b.name)}</button>`,
          ).join('')}
        </div>
      </div>

      <div class="w1-act-bar">
        <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-export-png">保存高清 PNG</button>
        <button type="button" class="cp-btn w1-nowrap" id="btn-sl-next-quote">换猫猫批注</button>
      </div>
    </div>
  `;

  const redraw = () => {
    const cv = container.querySelector('#sl-share-canvas');
    if (!cv) return;
    const latestCat = extractApprovedCatSrcFromHost(host, state.breed);
    void renderSalaryShareCanvas(cv, state, {
      mode,
      breed: latestCat.breed,
      catImageSrc: latestCat.src,
    });
  };
  redraw();

  container.querySelector('#btn-sl-share-back')?.addEventListener('click', () => {
    clearPanelToast();
    shareCardMode = null;
    renderPlugin(container, host);
  });

  container.querySelectorAll('[data-sl-breed]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.breed = lockToApprovedBreed(btn.dataset.slBreed, 'calico');
      persist(host);
      renderShareCardView(container, host);
    });
  });

  container.querySelector('#btn-sl-next-quote')?.addEventListener('click', () => {
    if (mode === 'daily') state.dailyQuoteIdx = (state.dailyQuoteIdx + 1) % 4;
    else state.savingsQuoteIdx = (state.savingsQuoteIdx + 1) % 4;
    persist(host);
    redraw();
  });

  container.querySelector('#btn-sl-export-png')?.addEventListener('click', async () => {
    try {
      const latestCat = extractApprovedCatSrcFromHost(host, state.breed);
      const blob = await exportSalarySharePngBlob(state, {
        mode,
        breed: latestCat.breed,
        catImageSrc: latestCat.src,
      });
      const filename =
        mode === 'daily'
          ? `摸摸鱼-今日摸鱼财报-${todayStamp()}.png`
          : `摸摸鱼-52周存钱战报-${todayStamp()}.png`;
      const act = await exportPngWithHost(blob, filename, host, true);
      host.pet.playSound('bell');
      host.pet.showToast(act === 'copied' ? '高清财报已复制' : '高清财报已保存');
    } catch (err) {
      host.pet.showToast(`导出失败：${err?.message || err}`, true);
    }
  });
}

function renderPlugin(container, host) {
  injectSalaryStyles();

  if (shareCardMode) {
    renderShareCardView(container, host);
    return;
  }

  stopLiveTicker();
  const s = state;
  const daily = computeDailyEarnings(s);
  const savings = computeSavings52Summary(s);
  const lockedBreed = s.privacyMask ? 'black' : lockToApprovedBreed(s.breed, 'calico');

  let bodyHtml = '';
  let footerHtml = '';

  if (s.activeTab === 'daily') {
    const moneyText = s.privacyMask ? '¥ ***.**' : `¥ ${formatMoney(daily.earnedToday, 2)}`;
    const humorText = s.privacyMask
      ? '小黑猫已替你捂眼 · 老板路过完全看不见'
      : `每秒 +¥${daily.perSecond.toFixed(3)} · 今天已赚回 ${daily.coffeeCount} 杯冰美式`;
    const catPortrait = host.pet.renderCatPortrait(lockedBreed, 44, 'none');

    bodyHtml = `
      <div class="sl-fold-bar">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${
          s.monthlySalary === 12000 && s.startTime === '09:30' && s.endTime === '18:30'
            ? '默认示范口径 · 仅存本机'
            : '自定义口径 · 仅存本机'
        }</span>
        <button type="button" class="sl-fold-btn" id="btn-sl-toggle-cfg">${showConfigFold ? '收起口径 ▴' : '改薪资口径 ▾'}</button>
      </div>

      ${
        showConfigFold
          ? `<div class="cp-card" style="padding:9px;display:flex;flex-direction:column;gap:7px;">
              <div class="w1-grid-2">
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-salary">月薪（元）</label>
                  <input id="sl-in-salary" type="number" class="w1-input" min="1000" max="500000" step="500" value="${s.monthlySalary}" />
                </div>
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-days">月工作天数</label>
                  <input id="sl-in-days" type="number" class="w1-input" min="1" max="31" step="0.25" value="${s.workDaysPerMonth}" />
                </div>
              </div>
              <div class="w1-grid-2">
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-start">上班时间</label>
                  <input id="sl-in-start" type="time" class="w1-input" value="${escHtml(s.startTime)}" />
                </div>
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-in-end">下班时间</label>
                  <input id="sl-in-end" type="time" class="w1-input" value="${escHtml(s.endTime)}" />
                </div>
              </div>
            </div>`
          : ''
      }

      <div class="sl-stage-card">
        <div class="w1-row-between">
          <span style="font-size:12px;font-weight:700;color:var(--cp-ink-2);">今日带薪已入账</span>
          <button type="button" class="sl-mask-pill ${s.privacyMask ? 'active' : ''}" id="btn-sl-mask-top">
            ${s.privacyMask ? EYE_OPEN_SVG : EYE_HIDE_SVG}
            <span>${s.privacyMask ? '小猫捂眼中' : '小猫遮眼'}</span>
          </button>
        </div>

        <div class="sl-hero-row">
          <div class="sl-big-num" id="sl-live-earned">${escHtml(moneyText)}</div>
          <div class="sl-cat-stage" id="sl-cat-cycle" title="点点切换小黑/布偶/三花猫">
            ${catPortrait}
            ${
              s.privacyMask
                ? `<div class="sl-cat-cover-paws" aria-hidden="true"><span class="sl-paw-shield"></span><span class="sl-paw-shield right"></span></div>`
                : ''
            }
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:5px;">
          <div class="sl-prog-track">
            <div class="sl-prog-fill" id="sl-live-prog-fill" style="width:${daily.progressPct}%;"></div>
          </div>
          <div class="w1-row-between" style="font-size:10.5px;color:var(--cp-ink-2);font-variant-numeric:tabular-nums;">
            <span id="sl-live-prog-txt">上班进度 ${daily.progressPct}%</span>
            <span id="sl-live-remain">${escHtml(daily.statusLabel)}</span>
          </div>
        </div>

        <div class="sl-humor-bar" id="sl-live-humor">${escHtml(humorText)}</div>
      </div>

      <div class="sl-breed-bar" role="group" aria-label="选择招财猫掌柜">
        ${APPROVED_WAVE2_BREEDS.map(
          (b) =>
            `<button type="button" class="sl-breed-pill w1-nowrap ${s.breed === b.id ? 'active' : ''}" data-sl-main-breed="${b.id}">${escHtml(b.name)}</button>`,
        ).join('')}
      </div>
    `;

    footerHtml = `
      <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-open-daily-card">晒 3:4 摸鱼财报</button>
      <button type="button" class="cp-btn w1-nowrap" id="btn-sl-mask-bot">${s.privacyMask ? '睁眼恢复' : '遮眼隐藏'}</button>
    `;
  } else if (s.activeTab === 'savings52') {
    bodyHtml = `
      <div class="cp-card" style="padding:10px 11px;display:flex;flex-direction:column;gap:8px;">
        <div class="w1-row-between" style="font-variant-numeric:tabular-nums;">
          <strong style="font-size:13px;color:var(--cp-ink);">已攒 ¥${formatMoney(savings.savedAmount, 0)} <span style="font-weight:600;color:var(--cp-ink-2);font-size:11px;">/ 目标 ¥${formatMoney(savings.targetAmount, 0)}</span></strong>
          <span style="font-size:11px;font-weight:800;color:#e46835;">${savings.stampedCount}/52 周</span>
        </div>
        <div class="sl-prog-track" style="height:12px;">
          <div class="sl-prog-fill" style="width:${savings.progressPct}%;"></div>
        </div>
        <div class="w1-tabs cols-2">
          <button type="button" class="w1-tab ${s.savingsMode === 'fixed' ? 'active' : ''}" data-sl-smode="fixed">等额稳攒（¥${s.fixedWeeklyAmount}/周）</button>
          <button type="button" class="w1-tab ${s.savingsMode === 'step' ? 'active' : ''}" data-sl-smode="step">递增挑战（¥${s.stepBaseAmount}起）</button>
        </div>
        ${
          showGoalEdit
            ? `<div class="w1-row-between" style="padding-top:2px;">
                <label class="w1-field-label" for="sl-goal-num">${s.savingsMode === 'fixed' ? '每周固定金额（元）' : '第 1 周起步金额（元）'}</label>
                <input id="sl-goal-num" type="number" class="w1-input" style="width:104px;text-align:right;" min="${s.savingsMode === 'fixed' ? 10 : 5}" max="${s.savingsMode === 'fixed' ? 50000 : 1000}" step="${s.savingsMode === 'fixed' ? 50 : 5}" value="${s.savingsMode === 'fixed' ? s.fixedWeeklyAmount : s.stepBaseAmount}" />
              </div>`
            : ''
        }
      </div>

      <div class="sl-w52-grid" role="grid" aria-label="52周存钱手账格">
        ${savings.weeks
          .map(
            (w) => `
            <button type="button" class="sl-w52-cell ${w.stamped ? 'stamped' : ''}" data-sl-week="${w.week}" aria-pressed="${w.stamped}">
              <span class="sl-w52-w">${w.label}</span>
              <span class="sl-w52-amt">¥${w.amount}</span>
              ${w.stamped ? `<span class="sl-w52-seal">${PAW_SEAL_SVG}</span>` : ''}
            </button>`,
          )
          .join('')}
      </div>
    `;

    footerHtml = `
      <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-open-save-card">存 3:4 存钱进度卡</button>
      <button type="button" class="cp-btn w1-nowrap" id="btn-sl-goal-edit">${showGoalEdit ? '收起目标' : '一键改目标'}</button>
    `;
  } else {
    // 速算抽屉：房贷对比 | 年终奖个税
    const mort = computeMortgageComparison(s.mortgagePrincipalWan, s.mortgageYears, s.mortgageRatePct);
    const tax = computeYearEndBonusTax(s.annualTaxableIncome, s.yearEndBonus);

    bodyHtml = `
      <div class="w1-tabs cols-2">
        <button type="button" class="w1-tab ${s.calcMode === 'mortgage' ? 'active' : ''}" data-sl-cmode="mortgage">房贷对比</button>
        <button type="button" class="w1-tab ${s.calcMode === 'bonus' ? 'active' : ''}" data-sl-cmode="bonus">年终奖个税</button>
      </div>

      ${
        s.calcMode === 'mortgage'
          ? `<div class="cp-card" style="padding:10px;display:flex;flex-direction:column;gap:8px;">
              <div class="w1-grid-2">
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-m-wan">贷款总额（万）</label>
                  <input id="sl-m-wan" type="number" class="w1-input" min="1" max="5000" step="5" value="${s.mortgagePrincipalWan}" />
                </div>
                <div class="w1-field-row">
                  <label class="w1-field-label" for="sl-m-yr">年限（年）</label>
                  <input id="sl-m-yr" type="number" class="w1-input" min="1" max="40" step="1" value="${s.mortgageYears}" />
                </div>
              </div>
              <div class="w1-field-row">
                <label class="w1-field-label" for="sl-m-rate">年利率（%）</label>
                <input id="sl-m-rate" type="number" class="w1-input" min="0" max="15" step="0.05" value="${s.mortgageRatePct}" />
              </div>
            </div>

            <div class="sl-cmp-grid">
              <div class="sl-cmp-card">
                <span class="sl-cmp-title">等额本息（每月相同）</span>
                <span class="sl-cmp-val">¥${formatMoney(mort.equalInstallment.monthlyPayment, 0)}/月</span>
                <span class="sl-cmp-sub">总利息 ¥${formatMoney(mort.equalInstallment.totalInterest / 10000, 2)} 万</span>
                <span class="sl-cmp-sub">总还款 ¥${formatMoney(mort.equalInstallment.totalPayment / 10000, 2)} 万</span>
              </div>
              <div class="sl-cmp-card recommended">
                <span class="sl-cmp-title">等额本金（逐月递减）</span>
                <span class="sl-cmp-val">首月 ¥${formatMoney(mort.equalPrincipal.firstMonthPayment, 0)}</span>
                <span class="sl-cmp-sub">总利息 ¥${formatMoney(mort.equalPrincipal.totalInterest / 10000, 2)} 万</span>
                <span class="sl-cmp-sub">每月递减 ¥${formatMoney(mort.equalPrincipal.monthlyDrop, 1)}</span>
              </div>
            </div>

            <div class="sl-green-banner">
              等额本金总利息少付 ¥${formatMoney(mort.savedInterestWan, 2)} 万（约 ¥${formatMoney(mort.savedInterest, 0)}）
            </div>`
          : `<div class="cp-card" style="padding:10px;display:flex;flex-direction:column;gap:8px;">
              <div class="w1-field-row">
                <label class="w1-field-label" for="sl-t-base">年应纳税所得额（不含年终奖，元）</label>
                <input id="sl-t-base" type="number" class="w1-input" min="-200000" max="5000000" step="5000" value="${s.annualTaxableIncome}" />
              </div>
              <div class="w1-field-row">
                <label class="w1-field-label" for="sl-t-bonus">年终奖金额（税前，元）</label>
                <input id="sl-t-bonus" type="number" class="w1-input" min="0" max="2000000" step="2000" value="${s.yearEndBonus}" />
              </div>
            </div>

            <div class="sl-cmp-grid">
              <div class="sl-cmp-card ${tax.recommended === 'separate' ? 'recommended' : ''}">
                <span class="sl-cmp-title">单独计税（${tax.separate.ratePct}% 档）</span>
                <span class="sl-cmp-val">到手 ¥${formatMoney(tax.separate.net, 0)}</span>
                <span class="sl-cmp-sub">扣税 ¥${formatMoney(tax.separate.tax, 2)}</span>
              </div>
              <div class="sl-cmp-card ${tax.recommended === 'merged' ? 'recommended' : ''}">
                <span class="sl-cmp-title">并入综合所得</span>
                <span class="sl-cmp-val">到手 ¥${formatMoney(tax.merged.net, 0)}</span>
                <span class="sl-cmp-sub">扣税 ¥${formatMoney(tax.merged.tax, 2)}</span>
              </div>
            </div>

            <div class="sl-green-banner">
              ${
                tax.recommended === 'equal'
                  ? '两套方案税额一致，任选其一即可'
                  : `推荐方案：${tax.recommended === 'separate' ? '单独计税' : '并入综合所得'} · 省税 ¥${formatMoney(tax.saveTax, 2)}`
              }
            </div>
            ${
              tax.trapNote
                ? `<div style="font-size:11px;color:var(--cp-ink-2);padding:0 2px;">提示：${escHtml(tax.trapNote)}</div>`
                : ''
            }`
      }
    `;

    footerHtml = `
      <button type="button" class="cp-btn primary w1-nowrap" id="btn-sl-copy-calc">复制对比结论</button>
      <button type="button" class="cp-btn w1-nowrap" id="btn-sl-reset-calc">恢复示范数</button>
    `;
  }

  container.innerHTML = `
    <div class="w1-shell">
      <div class="cp-row" style="justify-content:space-between;align-items:center;gap:6px;flex-shrink:0;">
        <button type="button" class="cp-btn cp-btn-ghost w1-nowrap" id="btn-sl-back" style="padding:5px 9px;">‹ 百宝箱</button>
        <strong style="font-size:12.5px;white-space:nowrap;">工位算账小抽屉</strong>
        <span class="w1-trust-pill"><span class="w1-trust-dot"></span>0 上传</span>
      </div>

      <div class="w1-tabs" role="tablist" aria-label="切换工位算账功能" style="flex-shrink:0;">
        <button type="button" class="w1-tab ${s.activeTab === 'daily' ? 'active' : ''}" data-sl-tab="daily" role="tab" aria-selected="${s.activeTab === 'daily'}">今日摸鱼赚</button>
        <button type="button" class="w1-tab ${s.activeTab === 'savings52' ? 'active' : ''}" data-sl-tab="savings52" role="tab" aria-selected="${s.activeTab === 'savings52'}">52周存钱</button>
        <button type="button" class="w1-tab ${s.activeTab === 'calc' ? 'active' : ''}" data-sl-tab="calc" role="tab" aria-selected="${s.activeTab === 'calc'}">速算抽屉</button>
      </div>

      <div class="w1-scroll-body">
        ${bodyHtml}
      </div>

      <div class="w1-act-bar">
        ${footerHtml}
      </div>
    </div>
  `;

  // ─── Bindings ──────────────────────────────────────────────────────────────
  container.querySelector('#btn-sl-back')?.addEventListener('click', () => {
    stopLiveTicker();
    clearPanelToast();
    host.ui.goBackToToolbox();
  });

  container.querySelectorAll('[data-sl-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.slTab;
      if (next === state.activeTab) return;
      clearPanelToast();
      state.activeTab = next;
      persist(host);
      renderPlugin(container, host);
    });
  });

  if (s.activeTab === 'daily') {
    const toggleMask = () => {
      state.privacyMask = !state.privacyMask;
      persist(host);
      host.pet.playSound('boop');
      renderPlugin(container, host);
    };
    container.querySelector('#btn-sl-mask-top')?.addEventListener('click', toggleMask);
    container.querySelector('#btn-sl-mask-bot')?.addEventListener('click', toggleMask);

    container.querySelector('#btn-sl-toggle-cfg')?.addEventListener('click', () => {
      showConfigFold = !showConfigFold;
      renderPlugin(container, host);
    });

    const bindNum = (sel, key) => {
      container.querySelector(sel)?.addEventListener('change', (e) => {
        const next = normalizeSalaryState({ ...state, [key]: e.target.value });
        state = next;
        persist(host);
        renderPlugin(container, host);
      });
    };
    bindNum('#sl-in-salary', 'monthlySalary');
    bindNum('#sl-in-days', 'workDaysPerMonth');
    bindNum('#sl-in-start', 'startTime');
    bindNum('#sl-in-end', 'endTime');

    container.querySelector('#sl-cat-cycle')?.addEventListener('click', () => {
      const ids = APPROVED_WAVE2_BREEDS.map((b) => b.id);
      const nextIdx = (ids.indexOf(state.breed) + 1) % ids.length;
      state.breed = ids[nextIdx];
      persist(host);
      host.pet.playSound('boop');
      renderPlugin(container, host);
    });

    container.querySelectorAll('[data-sl-main-breed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.breed = lockToApprovedBreed(btn.dataset.slMainBreed, 'calico');
        persist(host);
        renderPlugin(container, host);
      });
    });

    container.querySelector('#btn-sl-open-daily-card')?.addEventListener('click', () => {
      clearPanelToast();
      shareCardMode = 'daily';
      renderPlugin(container, host);
    });

    // Live 1-second ticker updating DOM in place without re-rendering inputs
    liveTimer = window.setInterval(() => {
      if (!document.body.contains(container) || state.activeTab !== 'daily' || shareCardMode) {
        stopLiveTicker();
        return;
      }
      if (state.privacyMask) return;
      const d = computeDailyEarnings(state);
      const numEl = container.querySelector('#sl-live-earned');
      const fillEl = container.querySelector('#sl-live-prog-fill');
      const progTxt = container.querySelector('#sl-live-prog-txt');
      const remEl = container.querySelector('#sl-live-remain');
      const humEl = container.querySelector('#sl-live-humor');
      if (numEl) numEl.textContent = `¥ ${formatMoney(d.earnedToday, 2)}`;
      if (fillEl) fillEl.style.width = `${d.progressPct}%`;
      if (progTxt) progTxt.textContent = `上班进度 ${d.progressPct}%`;
      if (remEl) remEl.textContent = d.statusLabel;
      if (humEl) humEl.textContent = `每秒 +¥${d.perSecond.toFixed(3)} · 今天已赚回 ${d.coffeeCount} 杯冰美式`;
    }, 1000);
  } else if (s.activeTab === 'savings52') {
    container.querySelectorAll('[data-sl-smode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.savingsMode = btn.dataset.slSmode === 'step' ? 'step' : 'fixed';
        persist(host);
        renderPlugin(container, host);
      });
    });

    container.querySelector('#btn-sl-goal-edit')?.addEventListener('click', () => {
      showGoalEdit = !showGoalEdit;
      renderPlugin(container, host);
    });

    container.querySelector('#sl-goal-num')?.addEventListener('change', (e) => {
      const key = state.savingsMode === 'fixed' ? 'fixedWeeklyAmount' : 'stepBaseAmount';
      state = normalizeSalaryState({ ...state, [key]: e.target.value });
      persist(host);
      renderPlugin(container, host);
    });

    container.querySelectorAll('[data-sl-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const w = Number(btn.dataset.slWeek);
        const { nextState, added } = toggleSavingsWeek(state, w);
        state = nextState;
        persist(host);
        if (added) {
          host.pet.playSound('bell');
          host.pet.awardPoints(10, `52周存钱第 ${w} 周盖章`);
          void host.pet.showDesktopNotice(`52周存钱盖猫爪 +10 经验`, 2800);
          host.pet.showToast(`第 ${w} 周已盖猫爪 · 小猫 +10 经验`);
        } else {
          host.pet.playSound('boop');
          host.pet.showToast(`已取消第 ${w} 周印章`);
        }
        renderPlugin(container, host);
      });
    });

    container.querySelector('#btn-sl-open-save-card')?.addEventListener('click', () => {
      clearPanelToast();
      shareCardMode = 'savings52';
      renderPlugin(container, host);
    });
  } else {
    container.querySelectorAll('[data-sl-cmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearPanelToast();
        state.calcMode = btn.dataset.slCmode === 'bonus' ? 'bonus' : 'mortgage';
        persist(host);
        renderPlugin(container, host);
      });
    });

    const bindCalcInput = (sel, key) => {
      container.querySelector(sel)?.addEventListener('change', (e) => {
        state = normalizeSalaryState({ ...state, [key]: e.target.value });
        persist(host);
        renderPlugin(container, host);
      });
    };
    bindCalcInput('#sl-m-wan', 'mortgagePrincipalWan');
    bindCalcInput('#sl-m-yr', 'mortgageYears');
    bindCalcInput('#sl-m-rate', 'mortgageRatePct');
    bindCalcInput('#sl-t-base', 'annualTaxableIncome');
    bindCalcInput('#sl-t-bonus', 'yearEndBonus');

    container.querySelector('#btn-sl-copy-calc')?.addEventListener('click', async () => {
      let txt = '';
      if (state.calcMode === 'mortgage') {
        const m = computeMortgageComparison(state.mortgagePrincipalWan, state.mortgageYears, state.mortgageRatePct);
        txt = `贷款 ${state.mortgagePrincipalWan} 万（${m.years} 年 · ${m.annualRatePct}%）：等额本息月供 ¥${formatMoney(m.equalInstallment.monthlyPayment, 0)}，总利息 ¥${formatMoney(m.equalInstallment.totalInterest / 10000, 2)} 万；等额本金首月 ¥${formatMoney(m.equalPrincipal.firstMonthPayment, 0)}，总利息省 ¥${formatMoney(m.savedInterestWan, 2)} 万。`;
      } else {
        const t = computeYearEndBonusTax(state.annualTaxableIncome, state.yearEndBonus);
        txt = `年终奖 ¥${formatMoney(t.bonus, 0)}：单独计税到手 ¥${formatMoney(t.separate.net, 0)}（扣税 ¥${formatMoney(t.separate.tax, 2)}），并入综合所得到手 ¥${formatMoney(t.merged.net, 0)}（扣税 ¥${formatMoney(t.merged.tax, 2)}），推荐${t.recommended === 'separate' ? '单独计税' : t.recommended === 'merged' ? '并入综合所得' : '任选'}，省税 ¥${formatMoney(t.saveTax, 2)}。`;
      }
      try {
        await navigator.clipboard.writeText(txt);
        host.pet.showToast('对比结论已复制');
      } catch {
        host.pet.showToast('已完成精确对比');
      }
    });

    container.querySelector('#btn-sl-reset-calc')?.addEventListener('click', () => {
      const def = createDefaultSalaryState();
      state.mortgagePrincipalWan = def.mortgagePrincipalWan;
      state.mortgageYears = def.mortgageYears;
      state.mortgageRatePct = def.mortgageRatePct;
      state.annualTaxableIncome = def.annualTaxableIncome;
      state.yearEndBonus = def.yearEndBonus;
      persist(host);
      renderPlugin(container, host);
    });
  }
}

const workdayMoneyDrawerPlugin = {
  id: 'workday-money-drawer',
  version: '1.0.0',
  renderStatusStrip() {
    if (!loaded || state.privacyMask) return null;
    const d = computeDailyEarnings(state);
    return `今日带薪已入账 ¥${formatMoney(d.earnedToday, 2)} · 上班进度 ${d.progressPct}%`;
  },
  renderView(container, host) {
    void ensureLoaded(host).then(() => {
      renderPlugin(container, host);
    });
  },
  async onDisable() {
    stopLiveTicker();
  },
};

export default workdayMoneyDrawerPlugin;
