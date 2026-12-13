/**
 * 摸摸鱼 Momoyu — 纯云端 Layer C 签名插件：暖纸桌历 & 节假倒计时 (`desk-calendar` v1.0.0)
 *
 * 无需重装客户端，按需从百宝箱领取：
 * - 奶油暖纸月历 + 中国法定节假日倒计时（2026–2027）
 * - 点击任意日期记一句工位日程便签（独立 KV 存档，不占默认界面）
 * - 启用时在首页展示极简单行条：今日日期 + 距下个假期天数
 */

const CAL_IMG = '/plugins/desk-calendar/calendar.webp';

const HOLIDAYS = [
  { date: '2026-01-01', name: '元旦', days: 3 },
  { date: '2026-02-17', name: '春节', days: 8 },
  { date: '2026-04-05', name: '清明节', days: 3 },
  { date: '2026-05-01', name: '劳动节', days: 5 },
  { date: '2026-06-19', name: '端午节', days: 3 },
  { date: '2026-09-25', name: '中秋节', days: 3 },
  { date: '2026-10-01', name: '国庆节', days: 7 },
  { date: '2027-01-01', name: '元旦', days: 3 },
  { date: '2027-02-06', name: '春节', days: 7 },
  { date: '2027-04-05', name: '清明节', days: 3 },
  { date: '2027-05-01', name: '劳动节', days: 5 },
  { date: '2027-06-09', name: '端午节', days: 3 },
  { date: '2027-09-15', name: '中秋节', days: 3 },
  { date: '2027-10-01', name: '国庆节', days: 7 },
];

const HOLIDAY_MAP = Object.fromEntries(HOLIDAYS.map((h) => [h.date, h.name]));
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

const DEFAULT_STATE = {
  notes: {},
};

let state = { notes: {} };
let loaded = false;
let loadPromise = null;

const nowInit = new Date();
let viewYear = nowInit.getFullYear();
let viewMonth = nowInit.getMonth();
let selectedKey = dateKey(nowInit);

function pad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function dateKey(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
}

function findNextHoliday(now = new Date()) {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
  for (const h of HOLIDAYS) {
    const [y, m, d] = h.date.split('-').map(Number);
    const ts = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    const diff = Math.round((ts - todayStart) / 86400000);
    if (diff >= 0) {
      return { ...h, diff };
    }
  }
  return { date: '2028-01-01', name: '元旦', days: 3, diff: 365 };
}

function daysToWeekend(now = new Date()) {
  const dow = now.getDay();
  if (dow === 0 || dow === 6) return 0;
  return 6 - dow;
}

async function ensureLoaded(host) {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const saved = await host.storage.load(DEFAULT_STATE);
    if (saved && typeof saved === 'object' && saved.notes && typeof saved.notes === 'object') {
      state = { notes: { ...saved.notes } };
    }
    loaded = true;
    host.ui.requestRerender();
  })().finally(() => {
    loadPromise = null;
  });
  return loadPromise;
}

async function persist(host) {
  await host.storage.save(state);
}

const deskCalendarPlugin = {
  id: 'desk-calendar',
  version: '1.0.0',

  renderStatusStrip(host) {
    void ensureLoaded(host);
    const now = new Date();
    const nextHol = findNextHoliday(now);
    const todayNote = state.notes[dateKey(now)] || '';
    const dateTxt = `${now.getMonth() + 1}月${now.getDate()}日 周${WEEKDAYS[now.getDay()]}`;
    const ctaTxt =
      nextHol.diff === 0 ? `${nextHol.name}快乐 ›` : `距${nextHol.name} ${nextHol.diff}天 ›`;
    return `
      <div class="cp-plugin-strip" data-open-plugin="desk-calendar">
        <div class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge" style="display:inline-flex;align-items:center;gap:4px;">
            <img src="${CAL_IMG}" alt="" width="14" height="14" style="width:14px;height:14px;object-fit:contain;" />
            暖纸桌历
          </span>
          <strong style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${todayNote ? `${dateTxt} · ${esc(todayNote.slice(0, 8))}` : dateTxt}</strong>
        </div>
        <span class="cp-plugin-strip-cta">${ctaTxt}</span>
      </div>`;
  },

  bindStatusStrip(container, host) {
    container
      .querySelector('[data-open-plugin="desk-calendar"]')
      ?.addEventListener('click', () => host.ui.openPluginView('desk-calendar'));
  },

  renderView(container, host) {
    if (!loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:22px 12px;color:var(--cp-ink-2);">正在翻开暖纸桌历…</div>`;
      void ensureLoaded(host);
      return;
    }

    const now = new Date();
    const todayK = dateKey(now);
    const nextHol = findNextHoliday(now);
    const wkLeft = daysToWeekend(now);

    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = firstDay.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push(`<div style="height:31px;"></div>`);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const k = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`;
      const dow = (startOffset + d - 1) % 7;
      const isWeekend = dow === 0 || dow === 6;
      const isToday = k === todayK;
      const isSelected = k === selectedKey;
      const holName = HOLIDAY_MAP[k] || '';
      const hasNote = Boolean(state.notes[k]);

      const bg = isToday
        ? 'var(--cp-accent)'
        : isSelected
          ? 'rgba(228,104,53,0.16)'
          : holName
            ? 'rgba(228,104,53,0.09)'
            : 'transparent';
      const fg = isToday
        ? '#fffdf9'
        : holName || isWeekend
          ? 'var(--cp-accent)'
          : 'var(--cp-ink)';
      const border = isSelected && !isToday ? '1.5px solid var(--cp-accent)' : '1px solid transparent';

      cells.push(`
        <button type="button" data-cal-day="${k}" style="position:relative;height:32px;border-radius:9px;border:${border};background:${bg};color:${fg};font:inherit;font-size:11.5px;font-weight:${isToday || isSelected ? '800' : '600'};cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0;line-height:1.05;">
          <span>${d}</span>
          ${holName ? `<span style="font-size:8px;opacity:0.92;">${esc(holName.slice(0, 2))}</span>` : hasNote ? `<span style="width:4px;height:4px;border-radius:50%;background:${isToday ? '#fff' : 'var(--cp-accent)'};margin-top:1px;"></span>` : ''}
        </button>`);
    }

    const selNote = state.notes[selectedKey] || '';
    const selHol = HOLIDAY_MAP[selectedKey] || '';

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-cal-back">‹ 百宝箱</button>
        <span class="cp-stamp">${now.getMonth() + 1}月${now.getDate()}日 周${WEEKDAYS[now.getDay()]}</span>
      </div>

      <div class="cp-card" style="gap:8px;border:1.5px solid rgba(228,104,53,0.28);background:linear-gradient(155deg, rgba(228,104,53,0.09), var(--cp-card) 60%);">
        <div style="display:flex;align-items:center;gap:10px;">
          <img src="${CAL_IMG}" alt="暖纸桌历" width="58" height="58" draggable="false" style="width:58px;height:58px;object-fit:contain;flex-shrink:0;" />
          <div style="min-width:0;flex:1;">
            <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent);">${nextHol.diff === 0 ? `今日 · ${esc(nextHol.name)}` : `下一小长假 · ${esc(nextHol.name)}`}</span>
            <div style="font-size:19px;font-weight:850;color:var(--cp-ink);margin-top:3px;">
              ${nextHol.diff === 0 ? `${esc(nextHol.name)}快乐！` : `还有 ${nextHol.diff} 天`}
            </div>
            <div style="font-size:10.5px;color:var(--cp-ink-2);margin-top:1px;">
              ${wkLeft === 0 ? '今天就是周末，安心和小猫晒太阳～' : `距周末还有 ${wkLeft} 天 · 假休约 ${nextHol.days} 天`}
            </div>
          </div>
        </div>
      </div>

      <div class="cp-card" style="gap:7px;padding:10px 11px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <button type="button" class="cp-btn" id="btn-cal-prev" style="padding:3px 9px;font-size:11px;">‹ 上月</button>
          <strong style="font-size:13px;color:var(--cp-ink);">${viewYear} 年 ${viewMonth + 1} 月</strong>
          <div style="display:inline-flex;gap:4px;">
            <button type="button" class="cp-btn" id="btn-cal-today" style="padding:3px 8px;font-size:10.5px;">今</button>
            <button type="button" class="cp-btn" id="btn-cal-next" style="padding:3px 9px;font-size:11px;">下月 ›</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;font-size:10px;color:var(--cp-ink-3);font-weight:700;padding:2px 0;">
          ${WEEKDAYS.map((w, idx) => `<span style="color:${idx === 0 || idx === 6 ? 'var(--cp-accent)' : 'var(--cp-ink-3)'};">${w}</span>`).join('')}
        </div>

        <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:3px;">
          ${cells.join('')}
        </div>
      </div>

      <div class="cp-card" style="gap:7px;">
        <div class="cp-sec-head" style="padding:0;">
          <span>工位小记 · ${esc(selectedKey)}${selHol ? `（${esc(selHol)}）` : ''}</span>
          ${selNote ? `<button type="button" class="cp-link-btn" id="btn-cal-clear-note" style="font-size:10.5px;">清空</button>` : ''}
        </div>
        <form id="form-cal-note" style="display:flex;gap:6px;">
          <input class="cp-input" id="inp-cal-note" value="${esc(selNote)}" placeholder="记一句当天待办或倒数事项（如：周会/纪念日）" maxlength="40" />
          <button type="submit" class="cp-send-btn" style="padding:0 12px;">存</button>
        </form>
      </div>
    `;

    container.querySelector('#btn-cal-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelector('#btn-cal-prev')?.addEventListener('click', () => {
      if (viewMonth === 0) {
        viewYear -= 1;
        viewMonth = 11;
      } else {
        viewMonth -= 1;
      }
      host.ui.requestRerender();
    });
    container.querySelector('#btn-cal-next')?.addEventListener('click', () => {
      if (viewMonth === 11) {
        viewYear += 1;
        viewMonth = 0;
      } else {
        viewMonth += 1;
      }
      host.ui.requestRerender();
    });
    container.querySelector('#btn-cal-today')?.addEventListener('click', () => {
      const t = new Date();
      viewYear = t.getFullYear();
      viewMonth = t.getMonth();
      selectedKey = dateKey(t);
      host.ui.requestRerender();
    });
    container.querySelectorAll('[data-cal-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedKey = btn.getAttribute('data-cal-day') || todayK;
        host.ui.requestRerender();
      });
    });
    container.querySelector('#btn-cal-clear-note')?.addEventListener('click', () => {
      delete state.notes[selectedKey];
      void persist(host);
      host.pet.showToast('已清空该日工位小记');
      host.ui.requestRerender();
    });
    container.querySelector('#form-cal-note')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const inp = container.querySelector('#inp-cal-note');
      const text = String(inp?.value || '').trim();
      if (text) {
        state.notes[selectedKey] = text;
        host.pet.showToast(`已记入 ${selectedKey} 暖纸小记 ✓`);
      } else {
        delete state.notes[selectedKey];
      }
      void persist(host);
      host.pet.playSound('boop');
      host.ui.requestRerender();
    });
  },

  async onDisable() {},
};

export default deskCalendarPlugin;
