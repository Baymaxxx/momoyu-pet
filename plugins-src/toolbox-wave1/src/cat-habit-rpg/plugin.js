/**
 * 摸摸鱼百宝箱 Layer C 主推插件：小猫自律打卡本（cat-habit-rpg）
 * 严格对齐 wave1-free-tools-design-spec.md 第 1 节：
 * - 344×576 窄屏三视图（今日打卡 / 36个10天 / 桌角倒数）+ 76px 顶部小猫成长状态条
 * - 打卡盖朱红小猫爪印章并实时喂活桌面小猫（top:10px 轻气泡 + 互动分）
 * - 桌角轻专注计时（25 分钟）+ 桌角倒数钉选（礼让礼盒与接爪浮窗）
 * - 一键导出 900×1200「本周自律战报」暖纸 PNG（真二维码 + 零算术穿帮）
 */
import {
  TASK_PRESET_PACKS,
  computeDaysUntil,
  computeLevelInfo,
  computeStreakDays,
  computeWeeklySummary,
  computeYear36Matrix,
  createDefaultHabitState,
  formatDateKey,
  getDayLog,
  getTenDayCoordinate,
  getTenDayPeriodDates,
  isDayStamped,
  normalizeHabitState,
  recordFocusSession,
  toggleTaskCheck,
  toggleTenDayStamp,
} from './habitModel.js';
import { exportHabitReportPngBlob, renderHabitReportCanvas } from './habitReportCanvas.js';
import {
  escHtml,
  exportPngWithHost,
  extractCatImageSrcFromHost,
  pad2,
  todayStamp,
} from '../shared/canvasKit.js';
import { injectWave1Styles } from '../shared/wave1Styles.js';

const CORNER_PIN_STORAGE_KEY = 'momoyu_plugin_corner_pin_v1';

const HOURGLASS_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12M6 21h12M7 3v4.2c0 2.1 2.2 3.7 5 4.8 2.8-1.1 5-2.7 5-4.8V3M7 21v-4.2c0-2.1 2.2-3.7 5-4.8 2.8 1.1 5 2.7 5 4.8V21"/></svg>`;
const PAW_STAMP_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><ellipse cx="12" cy="15.5" rx="5.2" ry="4" fill="currentColor"/><circle cx="6.8" cy="10.2" r="2.1" fill="currentColor"/><circle cx="10.4" cy="7.6" r="2.2" fill="currentColor"/><circle cx="14.2" cy="7.6" r="2.2" fill="currentColor"/><circle cx="17.5" cy="10.4" r="2" fill="currentColor"/></svg>`;
const FISH_STAMP_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12c2.8-4 7-5.2 11-3.2l4-2.8v12l-4-2.8c-4 2-8.2.8-11-3.2Z"/><circle cx="9.2" cy="11.2" r="1.1" fill="currentColor" stroke="none"/></svg>`;
const COFFEE_STAMP_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9Z"/><path d="M16 10.5h1.8a2.5 2.5 0 0 1 0 5H16"/><path d="M8.5 5.5V4M12.5 5.5V4"/></svg>`;
const MOON_STAMP_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/></svg>`;

function getStampSvg(type) {
  if (type === 'fish') return FISH_STAMP_SVG;
  if (type === 'coffee') return COFFEE_STAMP_SVG;
  if (type === 'moon') return MOON_STAMP_SVG;
  return PAW_STAMP_SVG;
}

let state = createDefaultHabitState();
let loaded = false;
let loadPromise = null;

// Ephemeral UI state
let activeTab = 'today'; // 'today' | 'ten36' | 'countdown' | 'report'
let selectedPeriod = getTenDayCoordinate().period;
let showAddTaskForm = false;
let showAddCdForm = false;
let focusTaskTitle = '';
let focusEndAt = 0; // timestamp ms; 0 = idle
let focusTotalMin = 25;

function injectHabitLocalStyles() {
  injectWave1Styles();
  const id = 'momoyu-habit-rpg-styles';
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.textContent = `
.hb-hero {
  height: 76px;
  border-radius: 18px;
  background: var(--cp-soft);
  border: 1px solid var(--cp-border);
  padding: 10px 11px;
  display: flex;
  align-items: center;
  gap: 10px;
}
.hb-avatar-box {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--cp-card);
  border: 1.5px solid var(--cp-border-strong);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.hb-lv-badge {
  position: absolute;
  right: -3px;
  bottom: -2px;
  padding: 1px 5px;
  border-radius: 999px;
  background: #e46835;
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 800;
  line-height: 1.3;
  box-shadow: 0 2px 5px rgba(180, 68, 23, 0.28);
}
.hb-hero-mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hb-rank-title {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--cp-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hb-exp-track {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: rgba(114, 86, 56, 0.14);
  overflow: hidden;
}
.hb-exp-fill {
  height: 100%;
  border-radius: 999px;
  background: #e46835;
  transition: width 240ms cubic-bezier(0.22, 1, 0.36, 1);
}
.hb-hero-sub {
  font-size: 10.5px;
  font-weight: 650;
  color: var(--cp-ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hb-report-pill {
  appearance: none;
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--cp-card);
  border: 1px solid rgba(228, 104, 53, 0.36);
  color: #b84417;
  font: inherit;
  font-size: 11.5px;
  font-weight: 750;
  cursor: pointer;
  flex-shrink: 0;
  white-space: nowrap;
}
[data-momoyu-theme="dark"] .hb-report-pill,
[data-momoyu-theme="midnight"] .hb-report-pill,
[data-momoyu-theme="forest"] .hb-report-pill {
  color: #ffa275;
}
.hb-task-card {
  min-height: 52px;
  border-radius: 14px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 8px 10px;
  display: flex;
  align-items: center;
  gap: 9px;
  transition: border-color 160ms ease, background 160ms ease;
}
.hb-task-card.done {
  border-color: rgba(201, 75, 30, 0.32);
  background: rgba(228, 104, 53, 0.06);
}
.hb-stamp-slot {
  appearance: none;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1.5px dashed var(--cp-border-strong);
  background: var(--cp-soft);
  color: transparent;
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
  transition: transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1), border-color 140ms ease, background 140ms ease;
}
.hb-task-card.done .hb-stamp-slot {
  border-style: solid;
  border-color: #c94b1e;
  background: rgba(201, 75, 30, 0.14);
  color: #c94b1e;
  transform: rotate(-10deg) scale(1.04);
}
.hb-task-body {
  flex: 1;
  min-width: 0;
}
.hb-task-name {
  font-size: 13px;
  font-weight: 650;
  color: var(--cp-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hb-task-card.done .hb-task-name {
  text-decoration: line-through;
  opacity: 0.7;
}
.hb-task-exp {
  font-size: 11px;
  font-weight: 650;
  color: #b84417;
  margin-top: 1px;
}
[data-momoyu-theme="dark"] .hb-task-exp,
[data-momoyu-theme="midnight"] .hb-task-exp,
[data-momoyu-theme="forest"] .hb-task-exp {
  color: #ffa275;
}
.hb-focus-icon-btn {
  appearance: none;
  width: 28px;
  height: 28px;
  border-radius: 9px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  display: grid;
  place-items: center;
  cursor: pointer;
  flex-shrink: 0;
  padding: 0;
}
.hb-focus-icon-btn:hover {
  border-color: rgba(228, 104, 53, 0.45);
  color: #b84417;
}
.hb-add-dashed {
  appearance: none;
  width: 100%;
  height: 40px;
  border-radius: 13px;
  border: 1.5px dashed var(--cp-border-strong);
  background: transparent;
  color: var(--cp-ink-2);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.hb-add-dashed:hover {
  border-color: rgba(228, 104, 53, 0.45);
  color: var(--cp-ink);
}
.hb-focus-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 13px;
  background: rgba(228, 104, 53, 0.10);
  border: 1px solid rgba(228, 104, 53, 0.34);
}
.hb-ten-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 6px;
}
.hb-ten-slot {
  appearance: none;
  height: 54px;
  border-radius: 12px;
  border: 1px solid var(--cp-border);
  background: var(--cp-soft);
  color: var(--cp-ink-2);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  padding: 2px;
}
.hb-ten-slot.is-today {
  border: 1.5px dashed #e46835;
}
.hb-ten-slot.stamped {
  background: var(--cp-card);
  border: 1.5px solid rgba(201, 75, 30, 0.36);
  color: #c94b1e;
}
.hb-ten-slot.stamped.green {
  border-color: rgba(44, 143, 93, 0.38);
  color: #2c8f5d;
}
.hb-year-matrix {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 4px;
}
.hb-ym-cell {
  appearance: none;
  height: 16px;
  border-radius: 4px;
  border: 1px solid transparent;
  background: #efe7dc;
  cursor: pointer;
  padding: 0;
}
[data-momoyu-theme="dark"] .hb-ym-cell,
[data-momoyu-theme="midnight"] .hb-ym-cell,
[data-momoyu-theme="forest"] .hb-ym-cell {
  background: rgba(255, 228, 198, 0.10);
}
.hb-ym-cell.lv1 { background: #f5ceb8; }
.hb-ym-cell.lv2 { background: #ed9b73; }
.hb-ym-cell.lv3 { background: #e46835; }
.hb-ym-cell.selected {
  border-color: var(--cp-ink);
  box-shadow: 0 0 0 1px var(--cp-ink);
}
.hb-cd-hero {
  min-height: 84px;
  border-radius: 16px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 12px 14px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.hb-cd-days {
  font-size: 34px;
  font-weight: 900;
  color: #e46835;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.hb-cd-sub-card {
  min-height: 52px;
  border-radius: 13px;
  background: var(--cp-card);
  border: 1px solid var(--cp-border);
  padding: 8px 11px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
`;
  document.head.appendChild(style);
}

async function ensureLoaded(host) {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const raw = await host.storage.load(null);
    state = normalizeHabitState(raw);
    loaded = true;
    syncCornerPin();
    host.ui.requestRerender();
  })().finally(() => {
    loadPromise = null;
  });
  return loadPromise;
}

async function persist(host) {
  await host.storage.save(state);
  syncCornerPin();
}

function getPinnedCountdown() {
  return state.countdowns.find((c) => c.pinned) || state.countdowns[0] || null;
}

function syncCornerPin() {
  try {
    if (!state.pinToCorner) {
      window.localStorage.removeItem(CORNER_PIN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('momoyu-corner-pin-local', { detail: null }));
      return;
    }
    const cd = getPinnedCountdown();
    if (!cd) {
      window.localStorage.removeItem(CORNER_PIN_STORAGE_KEY);
      return;
    }
    const days = computeDaysUntil(cd.targetDate);
    const shortTitle = cd.title.slice(0, 6);
    const text =
      days > 0
        ? `距${shortTitle}还有 ${days} 天`
        : days === 0
          ? `今天就是${shortTitle}`
          : `${shortTitle}已过 ${Math.abs(days)} 天`;
    const payload = { pluginId: 'cat-habit-rpg', text: text.slice(0, 14), updatedAt: Date.now() };
    window.localStorage.setItem(CORNER_PIN_STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(new CustomEvent('momoyu-corner-pin-local', { detail: payload }));
  } catch {
    // ignore
  }
}

function formatFocusRemaining() {
  if (!focusEndAt) return '';
  const leftSec = Math.max(0, Math.ceil((focusEndAt - Date.now()) / 1000));
  const m = Math.floor(leftSec / 60);
  const s = leftSec % 60;
  return `${pad2(m)}:${pad2(s)}`;
}

function dismissCompanionToast() {
  try {
    document.getElementById('cp-toast')?.classList.add('hidden');
  } catch {
    // ignore
  }
}

const catHabitRpgPlugin = {
  id: 'cat-habit-rpg',
  version: '1.0.0',

  renderStatusStrip(host) {
    void ensureLoaded(host);
    const streak = computeStreakDays(state);
    const todayLog = getDayLog(state, formatDateKey());
    if (focusEndAt > Date.now()) {
      return `
        <div class="cp-plugin-strip" data-open-plugin="cat-habit-rpg">
          <div class="cp-plugin-strip-main">
            <span class="cp-plugin-strip-badge">自律专注</span>
            <strong id="cp-habit-strip-val" style="font-variant-numeric:tabular-nums;">${formatFocusRemaining()} · ${escHtml(focusTaskTitle.slice(0, 8))}</strong>
          </div>
          <span class="cp-plugin-strip-cta">打开 ›</span>
        </div>`;
    }
    if (todayLog.doneIds.length > 0 || streak > 0) {
      return `
        <div class="cp-plugin-strip" data-open-plugin="cat-habit-rpg">
          <div class="cp-plugin-strip-main">
            <span class="cp-plugin-strip-badge">自律打卡</span>
            <strong id="cp-habit-strip-val">今日 ${todayLog.doneIds.length}/${state.tasks.length} · 连签 ${streak} 天</strong>
          </div>
          <span class="cp-plugin-strip-cta">去盖章 ›</span>
        </div>`;
    }
    return null;
  },

  bindStatusStrip(container, host) {
    container
      .querySelector('[data-open-plugin="cat-habit-rpg"]')
      ?.addEventListener('click', () => host.ui.openPluginView('cat-habit-rpg'));
  },

  onTick(host) {
    if (!loaded) {
      void ensureLoaded(host);
      return;
    }
    if (!focusEndAt) return;
    const now = Date.now();
    if (now >= focusEndAt) {
      const doneMin = focusTotalMin;
      const doneTitle = focusTaskTitle || '桌角轻专注';
      focusEndAt = 0;
      focusTaskTitle = '';
      const res = recordFocusSession(state, doneMin);
      state = res.state;
      void persist(host);
      host.pet.playSound('unlock');
      host.pet.awardPoints(5, '自律专注完成');
      host.pet.showToast(`专注 ${doneMin} 分钟完成！小猫 +${res.deltaExp} 经验`);
      void host.pet.showDesktopNotice(`专注搞定「${doneTitle.slice(0, 8)}」+${res.deltaExp} 经验`, 2800);
      host.ui.requestRerender();
      return;
    }
    const rem = formatFocusRemaining();
    const stripEl = document.getElementById('cp-habit-strip-val');
    if (stripEl) stripEl.textContent = `${rem} · ${focusTaskTitle.slice(0, 8)}`;
    const clockEl = document.getElementById('hb-focus-clock');
    if (clockEl) clockEl.textContent = rem;
  },

  renderView(container, host) {
    injectHabitLocalStyles();
    if (!loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在摊开小猫自律打卡本…</div>`;
      void ensureLoaded(host);
      return;
    }

    const now = new Date();
    const todayKey = formatDateKey(now);
    const todayLog = getDayLog(state, todayKey);
    const lv = computeLevelInfo(state.totalExp);
    const streak = computeStreakDays(state, now);
    const petCtx = host.pet.getContext();
    const portraitHtml = host.pet.renderCatPortrait(petCtx.breed, 40, petCtx.collarColor);

    if (activeTab === 'report') {
      this._renderReportView(container, host, petCtx);
      return;
    }

    const focusRunning = focusEndAt > Date.now();
    let bodyHtml = '';

    if (activeTab === 'today') {
      const taskCards = state.tasks
        .map((t) => {
          const done = todayLog.doneIds.includes(t.id);
          return `
            <div class="hb-task-card ${done ? 'done' : ''}">
              <button type="button" class="hb-stamp-slot" data-hb-toggle="${escHtml(t.id)}" aria-label="打卡 ${escHtml(t.title)}" aria-pressed="${done}">
                ${done ? PAW_STAMP_SVG : ''}
              </button>
              <div class="hb-task-body">
                <div class="hb-task-name">${escHtml(t.title)}</div>
                <div class="hb-task-exp">+${t.exp} 经验${done ? ' · 已盖章' : ''}</div>
              </div>
              <button type="button" class="hb-focus-icon-btn" data-hb-focus="${escHtml(t.id)}" title="开始 25 分钟轻专注" aria-label="开始 25 分钟专注">
                ${HOURGLASS_SVG}
              </button>
              ${
                state.tasks.length > 1
                  ? `<button type="button" class="w1-icon-del" data-hb-del-task="${escHtml(t.id)}" title="移除此条" aria-label="移除此条">×</button>`
                  : ''
              }
            </div>`;
        })
        .join('');

      bodyHtml = `
        ${
          focusRunning
            ? `<div class="hb-focus-bar">
                <div style="min-width:0;">
                  <div style="font-size:11px;font-weight:700;color:#b84417;">桌角轻专注中 · ${escHtml(focusTaskTitle.slice(0, 10))}</div>
                  <div id="hb-focus-clock" style="font-size:18px;font-weight:850;font-variant-numeric:tabular-nums;color:var(--cp-ink);">${formatFocusRemaining()}</div>
                </div>
                <div style="display:flex;gap:5px;">
                  <button type="button" class="cp-btn primary" id="btn-hb-focus-finish" style="padding:4px 10px;font-size:11px;">提前完成</button>
                  <button type="button" class="cp-btn" id="btn-hb-focus-stop" style="padding:4px 8px;font-size:11px;">结束</button>
                </div>
              </div>`
            : ''
        }
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${taskCards}
        </div>
        ${
          showAddTaskForm
            ? `<div class="cp-card" style="gap:7px;">
                <div class="w1-field-label">
                  <span>添一条今日小目标</span>
                  <button type="button" class="w1-icon-del" id="btn-hb-close-add" aria-label="收起">×</button>
                </div>
                <input type="text" class="w1-input" id="inp-hb-task-title" maxlength="16" placeholder="例如：读完 20 页书、散步 30 分钟" />
                <div class="w1-row-between">
                  <span style="font-size:11px;color:var(--cp-ink-2);font-weight:650;">完成奖励</span>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="cp-chip active" data-hb-new-exp="15">+15 经验</button>
                    <button type="button" class="cp-chip" data-hb-new-exp="25">+25 经验</button>
                  </div>
                </div>
                <button type="button" class="cp-btn primary" id="btn-hb-save-task" style="width:100%;">加入今日打卡</button>
                <div style="border-top:1px solid var(--cp-border);padding-top:7px;display:flex;flex-direction:column;gap:5px;">
                  <span style="font-size:10.5px;color:var(--cp-ink-2);font-weight:650;">或一键套用快捷场景预设：</span>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    ${TASK_PRESET_PACKS.map(
                      (p) => `<button type="button" class="cp-chip" data-hb-pack="${p.id}">${escHtml(p.label)}</button>`,
                    ).join('')}
                  </div>
                </div>
              </div>`
            : `<button type="button" class="hb-add-dashed" id="btn-hb-open-add">+ 添一条今日小目标</button>`
        }
      `;
    } else if (activeTab === 'ten36') {
      const year = now.getFullYear();
      const periodDates = getTenDayPeriodDates(year, selectedPeriod);
      const stampedCount = periodDates.filter((d) => isDayStamped(state, d.dateKey)).length;
      const matrix = computeYear36Matrix(state, year);
      const periodGoal = state.periodGoals[String(selectedPeriod)] || '';
      const tilts = [-6, 4, -3, 5, -5, 3, -4, 6, -5, 4];

      bodyHtml = `
        <div class="cp-card" style="gap:9px;">
          <div class="w1-row-between">
            <strong style="font-size:12.5px;color:var(--cp-ink);">第 ${selectedPeriod} 个 10 天 · 本期已盖 ${stampedCount} / 10 枚</strong>
            <div style="display:flex;gap:4px;">
              <button type="button" class="cp-btn" id="btn-hb-prev-p" style="padding:2px 8px;font-size:12px;" aria-label="上一期">‹</button>
              <button type="button" class="cp-btn" id="btn-hb-next-p" style="padding:2px 8px;font-size:12px;" aria-label="下一期">›</button>
            </div>
          </div>

          <input type="text" class="w1-input" id="inp-hb-period-goal" maxlength="20" value="${escHtml(periodGoal)}" placeholder="给第 ${selectedPeriod} 个 10 天写句主题，如：早睡不熬夜" />

          <div class="hb-ten-grid">
            ${periodDates
              .map((d, idx) => {
                const stamped = isDayStamped(state, d.dateKey);
                const log = state.dailyLogs[d.dateKey];
                const stType = log?.stampType || ['paw', 'fish', 'coffee', 'moon'][idx % 4];
                const isToday = d.dateKey === todayKey;
                const isGreen = idx % 3 === 2;
                return `
                  <button type="button" class="hb-ten-slot ${stamped ? 'stamped' : ''} ${isGreen ? 'green' : ''} ${isToday ? 'is-today' : ''}" data-hb-ten-date="${d.dateKey}" data-hb-ten-idx="${idx}" title="${d.dateKey} 点击盖章">
                    ${
                      stamped
                        ? `<span style="display:inline-flex;transform:rotate(${tilts[idx]}deg);">${getStampSvg(stType)}</span>`
                        : `<span style="font-size:11.5px;font-weight:800;">${d.dayNum}</span>`
                    }
                    <span style="font-size:9.5px;opacity:0.78;">${d.shortLabel}</span>
                  </button>`;
              })
              .join('')}
          </div>
          <div style="font-size:10.5px;color:var(--cp-ink-2);">点任意方格即可手工压盖一枚小猫暖纸印章</div>
        </div>

        <div class="cp-card" style="gap:7px;">
          <div class="w1-row-between">
            <span style="font-size:11.5px;font-weight:750;color:var(--cp-ink);">${year} 全年 36 期热力长卷</span>
            <span style="font-size:10.5px;color:var(--cp-ink-2);">点色块回看对应期</span>
          </div>
          <div class="hb-year-matrix">
            ${matrix
              .map(
                (m) => `
                <button type="button" class="hb-ym-cell ${m.level ? `lv${m.level}` : ''} ${m.period === selectedPeriod ? 'selected' : ''}" data-hb-jump-p="${m.period}" title="第 ${m.period} 个 10 天：已盖 ${m.count}/10 枚" aria-label="第 ${m.period} 个 10 天"></button>`,
              )
              .join('')}
          </div>
        </div>
      `;
    } else {
      // 视图 C：桌角倒数
      const primaryCd = getPinnedCountdown();
      const restCds = state.countdowns.filter((c) => c.id !== primaryCd?.id).slice(0, 3);
      const primaryDays = primaryCd ? computeDaysUntil(primaryCd.targetDate, now) : 0;

      bodyHtml = `
        ${
          primaryCd
            ? `<div class="hb-cd-hero">
                <div style="min-width:0;flex:1;">
                  <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent);">置顶主目标</span>
                  <div style="font-size:14px;font-weight:800;color:var(--cp-ink);margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(primaryCd.title)}</div>
                  <div style="font-size:11px;color:var(--cp-ink-2);margin-top:2px;">目标日 ${escHtml(primaryCd.targetDate)}</div>
                </div>
                <div style="text-align:right;flex-shrink:0;">
                  <div class="hb-cd-days">${primaryDays >= 0 ? primaryDays : Math.abs(primaryDays)}<span style="font-size:14px;font-weight:750;margin-left:2px;">天</span></div>
                  <div style="font-size:10.5px;color:var(--cp-ink-2);margin-top:2px;">${primaryDays > 0 ? '剩余冲刺' : primaryDays === 0 ? '就是今天' : '已过去'}</div>
                </div>
              </div>`
            : ''
        }

        <div class="cp-card" style="gap:7px;">
          <div class="w1-row-between">
            <div>
              <div style="font-size:12px;font-weight:750;color:var(--cp-ink);">钉在桌角陪伴</div>
              <div style="font-size:10.5px;color:var(--cp-ink-2);margin-top:1px;">在桌面小猫头顶轻显 1 行倒数，遇礼盒自动让位</div>
            </div>
            <button type="button" class="cp-switch ${state.pinToCorner ? 'on' : ''}" id="btn-hb-pin-corner" aria-label="钉在桌角陪伴"></button>
          </div>
        </div>

        ${
          restCds.length > 0
            ? `<div style="display:flex;flex-direction:column;gap:6px;">
                ${restCds
                  .map((c) => {
                    const days = computeDaysUntil(c.targetDate, now);
                    return `
                      <div class="hb-cd-sub-card">
                        <div style="min-width:0;flex:1;">
                          <div style="font-size:12.5px;font-weight:700;color:var(--cp-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(c.title)}</div>
                          <div style="font-size:10.5px;color:var(--cp-ink-2);">${escHtml(c.targetDate)}</div>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                          <strong style="font-size:15px;font-weight:850;color:#b84417;font-variant-numeric:tabular-nums;">${days >= 0 ? `${days} 天` : `过 ${Math.abs(days)} 天`}</strong>
                          <button type="button" class="cp-chip" data-hb-pin-cd="${escHtml(c.id)}" style="padding:2px 7px;font-size:10.5px;">置顶</button>
                          <button type="button" class="w1-icon-del" data-hb-del-cd="${escHtml(c.id)}" aria-label="删除">×</button>
                        </div>
                      </div>`;
                  })
                  .join('')}
              </div>`
            : ''
        }

        ${
          showAddCdForm
            ? `<div class="cp-card" style="gap:7px;">
                <div class="w1-field-label">
                  <span>新增重要倒数日</span>
                  <button type="button" class="w1-icon-del" id="btn-hb-close-cd" aria-label="收起">×</button>
                </div>
                <input type="text" class="w1-input" id="inp-hb-cd-title" maxlength="16" placeholder="例如：省考笔试、作品集截稿、发薪日" />
                <input type="date" class="w1-input" id="inp-hb-cd-date" value="${formatDateKey(new Date(Date.now() + 30 * 86400000))}" />
                <button type="button" class="cp-btn primary" id="btn-hb-save-cd" style="width:100%;">保存倒数日</button>
              </div>`
            : `<button type="button" class="hb-add-dashed" id="btn-hb-open-cd">+ 新增一个桌角倒数日</button>`
        }
      `;
    }

    container.innerHTML = `
      <div class="w1-root">
        <div class="cp-room-bar">
          <button type="button" class="cp-back-btn" id="btn-hb-back">‹ 百宝箱</button>
          <span class="w1-trust-pill"><span class="w1-trust-dot"></span>纯本地 · 零上传</span>
        </div>

        <div class="hb-hero">
          <div class="hb-avatar-box">
            ${portraitHtml}
            <span class="hb-lv-badge">Lv.${lv.level}</span>
          </div>
          <div class="hb-hero-mid">
            <div class="hb-rank-title">Lv.${lv.level} ${escHtml(lv.title)}</div>
            <div class="hb-exp-track">
              <div class="hb-exp-fill" style="width:${lv.progressPct}%;"></div>
            </div>
            <div class="hb-hero-sub">今日 +${todayLog.exp} 经验 · 连签 ${streak} 天</div>
          </div>
          <button type="button" class="hb-report-pill" id="btn-hb-open-report">周报卡</button>
        </div>

        <div class="w1-tabs" role="tablist">
          <button type="button" class="w1-tab ${activeTab === 'today' ? 'active' : ''}" data-hb-tab="today" role="tab" aria-selected="${activeTab === 'today'}">今日打卡</button>
          <button type="button" class="w1-tab ${activeTab === 'ten36' ? 'active' : ''}" data-hb-tab="ten36" role="tab" aria-selected="${activeTab === 'ten36'}">36个10天</button>
          <button type="button" class="w1-tab ${activeTab === 'countdown' ? 'active' : ''}" data-hb-tab="countdown" role="tab" aria-selected="${activeTab === 'countdown'}">桌角倒数</button>
        </div>

        ${bodyHtml}
      </div>
    `;

    this._bindMainEvents(container, host);
  },

  _renderReportView(container, host, petCtx) {
    const summary = computeWeeklySummary(state);
    container.innerHTML = `
      <div class="w1-shell">
        <div class="cp-room-bar" style="flex-shrink:0;">
          <button type="button" class="cp-back-btn w1-nowrap" id="btn-hb-report-back">‹ 返回打卡本</button>
          <span class="w1-trust-pill"><span class="w1-trust-dot"></span>本周自律战报</span>
        </div>
        <div class="w1-scroll-body">
          <div class="w1-preview-wrap">
            <canvas id="hb-report-preview" class="w1-preview-canvas" width="900" height="1200" style="max-width:210px;"></canvas>
            <div style="font-size:11px;color:var(--cp-ink-2);text-align:center;">
              900 × 1200 竖版暖纸战报 · 数据自动汇总零穿帮
            </div>
          </div>
        </div>
        <div class="w1-act-bar">
          <button type="button" class="cp-btn primary" id="btn-hb-save-png">保存 3:4 战报卡</button>
          <button type="button" class="cp-btn" id="btn-hb-copy-png">复制图片</button>
        </div>
      </div>
    `;

    const canvas = container.querySelector('#hb-report-preview');
    const catImageSrc = extractCatImageSrcFromHost(host);
    if (canvas) {
      void renderHabitReportCanvas(canvas, summary, {
        catImageSrc,
        petName: petCtx.petName || '摸摸鱼',
        qrUrl: 'https://lingjidan.cn',
      });
    }

    container.querySelector('#btn-hb-report-back')?.addEventListener('click', () => {
      dismissCompanionToast();
      activeTab = 'today';
      host.ui.requestRerender();
    });

    const doExport = async (preferDownload) => {
      try {
        const blob = await exportHabitReportPngBlob(summary, {
          catImageSrc,
          petName: petCtx.petName || '摸摸鱼',
          qrUrl: 'https://lingjidan.cn',
        });
        const mode = await exportPngWithHost(
          blob,
          `摸摸鱼本周自律战报-${todayStamp()}.png`,
          host,
          preferDownload,
        );
        host.pet.playSound('bell');
        host.pet.showToast(mode === 'copied' ? '战报卡已复制，直接粘贴发朋友圈/小红书' : '本周自律战报已保存');
      } catch (err) {
        host.pet.showToast(`导出失败：${err instanceof Error ? err.message : String(err)}`, true);
      }
    };

    container.querySelector('#btn-hb-save-png')?.addEventListener('click', () => void doExport(true));
    container.querySelector('#btn-hb-copy-png')?.addEventListener('click', () => void doExport(false));
  },

  _bindMainEvents(container, host) {
    container.querySelector('#btn-hb-back')?.addEventListener('click', () => {
      dismissCompanionToast();
      host.ui.goBackToToolbox();
    });
    container.querySelector('#btn-hb-open-report')?.addEventListener('click', () => {
      dismissCompanionToast();
      activeTab = 'report';
      host.ui.requestRerender();
    });

    container.querySelectorAll('[data-hb-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dismissCompanionToast();
        activeTab = btn.getAttribute('data-hb-tab') || 'today';
        host.ui.requestRerender();
      });
    });

    // Today tab actions
    let newExpChoice = 15;
    container.querySelectorAll('[data-hb-new-exp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        newExpChoice = Number(btn.getAttribute('data-hb-new-exp')) || 15;
        container.querySelectorAll('[data-hb-new-exp]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    container.querySelectorAll('[data-hb-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const taskId = btn.getAttribute('data-hb-toggle');
        if (!taskId) return;
        const prevLv = computeLevelInfo(state.totalExp).level;
        const res = toggleTaskCheck(state, taskId);
        state = res.state;
        void persist(host);
        if (res.checked) {
          const nextLv = computeLevelInfo(state.totalExp).level;
          host.pet.playSound(nextLv > prevLv ? 'unlock' : 'bell');
          host.pet.awardPoints(2, '自律打卡盖章');
          const notice =
            nextLv > prevLv
              ? `升级到 Lv.${nextLv}！啃掉小鱼干 +${res.deltaExp} 经验`
              : `啃掉小鱼干 +${res.deltaExp} 经验`;
          void host.pet.showDesktopNotice(notice, 2200);
          host.pet.showToast(notice);
        } else {
          host.pet.playSound('boop');
        }
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll('[data-hb-focus]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const taskId = btn.getAttribute('data-hb-focus');
        const task = state.tasks.find((t) => t.id === taskId);
        focusTaskTitle = task?.title || '桌角轻专注';
        focusTotalMin = 25;
        focusEndAt = Date.now() + focusTotalMin * 60 * 1000;
        host.pet.playSound('boop');
        void host.pet.showDesktopNotice(`开启 25 分钟轻专注，小猫陪你`, 2400);
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-hb-focus-finish')?.addEventListener('click', () => {
      const elapsedMin = Math.max(
        1,
        Math.round((focusTotalMin * 60 * 1000 - Math.max(0, focusEndAt - Date.now())) / 60000),
      );
      focusEndAt = 0;
      const res = recordFocusSession(state, elapsedMin);
      state = res.state;
      void persist(host);
      host.pet.playSound('unlock');
      host.pet.awardPoints(3, '完成桌角专注');
      void host.pet.showDesktopNotice(`专注 ${elapsedMin} 分钟！小猫 +${res.deltaExp} 经验`, 2400);
      host.ui.requestRerender();
    });

    container.querySelector('#btn-hb-focus-stop')?.addEventListener('click', () => {
      focusEndAt = 0;
      focusTaskTitle = '';
      host.ui.requestRerender();
    });

    container.querySelectorAll('[data-hb-del-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const taskId = btn.getAttribute('data-hb-del-task');
        if (!taskId || state.tasks.length <= 1) return;
        state = { ...state, tasks: state.tasks.filter((t) => t.id !== taskId) };
        void persist(host);
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-hb-open-add')?.addEventListener('click', () => {
      showAddTaskForm = true;
      host.ui.requestRerender();
    });
    container.querySelector('#btn-hb-close-add')?.addEventListener('click', () => {
      showAddTaskForm = false;
      host.ui.requestRerender();
    });
    container.querySelector('#btn-hb-save-task')?.addEventListener('click', () => {
      const inp = container.querySelector('#inp-hb-task-title');
      const title = String(inp?.value || '').trim().slice(0, 16);
      if (!title) {
        host.pet.showToast('请先写一句今日小目标', true);
        return;
      }
      const id = `t-${Date.now().toString(36)}`;
      const stamps = ['paw', 'fish', 'coffee', 'moon'];
      state = {
        ...state,
        tasks: [...state.tasks, { id, title, exp: newExpChoice, stampType: stamps[state.tasks.length % 4] }],
      };
      showAddTaskForm = false;
      void persist(host);
      host.pet.playSound('boop');
      host.ui.requestRerender();
    });

    container.querySelectorAll('[data-hb-pack]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const packId = btn.getAttribute('data-hb-pack');
        const pack = TASK_PRESET_PACKS.find((p) => p.id === packId);
        if (!pack) return;
        state = {
          ...state,
          tasks: pack.tasks.map((t, idx) => ({
            id: `p-${pack.id}-${idx + 1}`,
            title: t.title,
            exp: t.exp,
            stampType: t.stampType,
          })),
        };
        showAddTaskForm = false;
        void persist(host);
        host.pet.playSound('bell');
        host.pet.showToast(`已切换「${pack.label}」3 条示范目标`);
        host.ui.requestRerender();
      });
    });

    // 36x10 tab actions
    container.querySelector('#btn-hb-prev-p')?.addEventListener('click', () => {
      selectedPeriod = selectedPeriod <= 1 ? 36 : selectedPeriod - 1;
      host.ui.requestRerender();
    });
    container.querySelector('#btn-hb-next-p')?.addEventListener('click', () => {
      selectedPeriod = selectedPeriod >= 36 ? 1 : selectedPeriod + 1;
      host.ui.requestRerender();
    });
    container.querySelector('#inp-hb-period-goal')?.addEventListener('change', (ev) => {
      const val = String(ev.target?.value || '').trim().slice(0, 20);
      state = {
        ...state,
        periodGoals: { ...state.periodGoals, [String(selectedPeriod)]: val },
      };
      void persist(host);
    });
    container.querySelectorAll('[data-hb-ten-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dk = btn.getAttribute('data-hb-ten-date');
        const idx = Number(btn.getAttribute('data-hb-ten-idx') || '0');
        if (!dk) return;
        const res = toggleTenDayStamp(state, dk, idx);
        if (res.lockedByTasks) {
          host.pet.showToast('这一天已完成今日任务打卡，如需修改请回「今日打卡」');
          return;
        }
        state = res.state;
        void persist(host);
        if (res.stamped) {
          host.pet.playSound('bell');
          void host.pet.showDesktopNotice(`10 天集章盖好啦 +${res.deltaExp} 经验`, 2000);
        } else {
          host.pet.playSound('boop');
        }
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll('[data-hb-jump-p]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPeriod = Number(btn.getAttribute('data-hb-jump-p') || '1');
        host.ui.requestRerender();
      });
    });

    // Countdown tab actions
    container.querySelector('#btn-hb-pin-corner')?.addEventListener('click', () => {
      state = { ...state, pinToCorner: !state.pinToCorner };
      void persist(host);
      host.pet.playSound('boop');
      host.pet.showToast(state.pinToCorner ? '已钉在桌面小猫头顶，遇礼盒自动让位' : '已取消桌角陪伴胶囊');
      host.ui.requestRerender();
    });
    container.querySelectorAll('[data-hb-pin-cd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-hb-pin-cd');
        state = {
          ...state,
          countdowns: state.countdowns.map((c) => ({ ...c, pinned: c.id === id })),
        };
        void persist(host);
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });
    container.querySelectorAll('[data-hb-del-cd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-hb-del-cd');
        if (state.countdowns.length <= 1) return;
        const next = state.countdowns.filter((c) => c.id !== id);
        if (!next.some((c) => c.pinned) && next[0]) next[0].pinned = true;
        state = { ...state, countdowns: next };
        void persist(host);
        host.ui.requestRerender();
      });
    });
    container.querySelector('#btn-hb-open-cd')?.addEventListener('click', () => {
      showAddCdForm = true;
      host.ui.requestRerender();
    });
    container.querySelector('#btn-hb-close-cd')?.addEventListener('click', () => {
      showAddCdForm = false;
      host.ui.requestRerender();
    });
    container.querySelector('#btn-hb-save-cd')?.addEventListener('click', () => {
      const title = String(container.querySelector('#inp-hb-cd-title')?.value || '').trim().slice(0, 16);
      const dateVal = String(container.querySelector('#inp-hb-cd-date')?.value || '').trim();
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
        host.pet.showToast('请填好目标名称与日期', true);
        return;
      }
      state = {
        ...state,
        countdowns: [
          ...state.countdowns.slice(0, 5),
          { id: `cd-${Date.now().toString(36)}`, title, targetDate: dateVal, pinned: false },
        ],
      };
      showAddCdForm = false;
      void persist(host);
      host.pet.playSound('bell');
      host.ui.requestRerender();
    });
  },

  async onDisable() {
    focusEndAt = 0;
    try {
      window.localStorage.removeItem(CORNER_PIN_STORAGE_KEY);
      window.dispatchEvent(new CustomEvent('momoyu-corner-pin-local', { detail: null }));
    } catch {
      // ignore
    }
  },
};

export default catHabitRpgPlugin;
