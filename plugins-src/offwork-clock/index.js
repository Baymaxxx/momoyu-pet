/**
 * 摸摸鱼 Momoyu — 纯云端 Layer C 签名插件：下班倒计时 & 加班暖灯 (`offwork-clock` v1.1.0)
 *
 * 无需更新客户端，通过 Ed25519 签名包自动挂载到 `/plugins/offwork-clock/*`：
 * - 支持自定义上下班时段 + 任意自定义每月发薪日（1–31 号）+ 遇周末自动提前至周五开关
 * - 过了下班点自动切换为「深夜加班暖灯」模式，到点轻提醒收工
 * - 支持首页极简 1 行状态条（不领用 0 字节不进内存，收起即消失）
 */

const LAMP_IMG = '/plugins/offwork-clock/lamp.webp';

const DEFAULT_STATE = {
  startHour: 9,
  startMin: 30,
  endHour: 18,
  endMin: 30,
  payDay: 10,
  payAdvanceOnWeekend: true,
  nudgeEnabled: true,
  lastNudgeDate: '',
  lastCheerDate: '',
};

let state = { ...DEFAULT_STATE };
let loaded = false;
let loadPromise = null;

function pad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
}

function formatHms(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

function resolvePayDateForMonth(year, monthIdx, targetDay, advanceWeekend) {
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const clamped = Math.max(1, Math.min(targetDay, daysInMonth));
  const dt = new Date(year, monthIdx, clamped, 0, 0, 0, 0);
  let adjusted = false;
  if (advanceWeekend) {
    const dow = dt.getDay();
    if (dow === 6) {
      dt.setDate(dt.getDate() - 1);
      adjusted = true;
    } else if (dow === 0) {
      dt.setDate(dt.getDate() - 2);
      adjusted = true;
    }
  }
  return { date: dt, adjusted };
}

function computeStatus(now = new Date()) {
  const start = new Date(now);
  start.setHours(state.startHour, state.startMin, 0, 0);
  const end = new Date(now);
  end.setHours(state.endHour, state.endMin, 0, 0);
  if (end.getTime() <= start.getTime()) {
    end.setDate(end.getDate() + 1);
  }

  const nowMs = now.getTime();
  const startMs = start.getTime();
  const endMs = end.getTime();
  const dayOfWeek = now.getDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const isFriday = dayOfWeek === 5;

  // Next payday with optional weekend advance-to-Friday
  const targetDay = Math.max(1, Math.min(31, Math.round(Number(state.payDay) || 10)));
  const advanceWeekend = state.payAdvanceOnWeekend !== false;
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  let nextPay = resolvePayDateForMonth(now.getFullYear(), now.getMonth(), targetDay, advanceWeekend);
  let payDaysLeft = Math.round((nextPay.date.getTime() - todayStart.getTime()) / 86400000);
  if (payDaysLeft < 0) {
    nextPay = resolvePayDateForMonth(now.getFullYear(), now.getMonth() + 1, targetDay, advanceWeekend);
    payDaysLeft = Math.round((nextPay.date.getTime() - todayStart.getTime()) / 86400000);
  }
  const nextPayStr = `${nextPay.date.getMonth() + 1}月${nextPay.date.getDate()}日`;

  let phase = 'working';
  let leftSec = 0;
  let overtimeSec = 0;
  let pct = 0;

  if (isWeekend) {
    phase = 'weekend';
    pct = 100;
  } else if (nowMs < startMs) {
    phase = 'before';
    leftSec = Math.ceil((endMs - nowMs) / 1000);
    pct = 0;
  } else if (nowMs < endMs) {
    phase = 'working';
    leftSec = Math.ceil((endMs - nowMs) / 1000);
    pct = Math.max(1, Math.min(99, Math.round(((nowMs - startMs) / Math.max(1, endMs - startMs)) * 100)));
  } else {
    phase = 'overtime';
    overtimeSec = Math.floor((nowMs - endMs) / 1000);
    pct = 100;
  }

  const warmQuote =
    phase === 'weekend'
      ? '今天周末呀！合上工位电脑，和小猫一起晒太阳发呆吧。'
      : phase === 'overtime'
        ? overtimeSec >= 3600
          ? '加班暖灯一直为你亮着，喝口温水，能收工就早点回家休息呀。'
          : '已经过下班点啦，小猫点亮了黄铜台灯，整理收尾准备下班吧！'
        : isFriday
          ? '周五冲刺中！坚持到下班点，小猫陪你一起迎来周末。'
          : pct >= 75
            ? '胜利就在眼前啦，站起来伸个懒腰，很快就能合盖下班！'
            : '稳住节奏，不急不躁，小猫一直在键盘边陪你数着下班点。';

  return {
    phase,
    leftSec,
    overtimeSec,
    pct,
    payDaysLeft,
    nextPayStr,
    payAdjusted: nextPay.adjusted,
    targetDay,
    isFriday,
    isWeekend,
    warmQuote,
  };
}

async function ensureLoaded(host) {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    const saved = await host.storage.load(DEFAULT_STATE);
    if (saved && typeof saved === 'object') {
      state = { ...DEFAULT_STATE, ...saved };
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

const PRESETS = [
  { label: '9:00–18:00', sh: 9, sm: 0, eh: 18, em: 0 },
  { label: '9:30–18:30', sh: 9, sm: 30, eh: 18, em: 30 },
  { label: '10:00–19:00', sh: 10, sm: 0, eh: 19, em: 0 },
  { label: '10:00–20:00', sh: 10, sm: 0, eh: 20, em: 0 },
];

const PAY_PRESETS = [5, 10, 15, 25, 31];

const offworkClockPlugin = {
  id: 'offwork-clock',
  version: '1.1.0',

  renderStatusStrip(host) {
    void ensureLoaded(host);
    const st = computeStatus();
    const badge = st.phase === 'overtime' ? '加班暖灯' : st.phase === 'weekend' ? '周末愉快' : '下班倒计时';
    const mainTxt =
      st.phase === 'overtime'
        ? `已过点 +${formatHms(st.overtimeSec)}`
        : st.phase === 'weekend'
          ? '安心摸鱼休息中'
          : `${formatHms(st.leftSec)} · ${st.pct}%`;
    return `
      <div class="cp-plugin-strip" data-open-plugin="offwork-clock">
        <div class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge" style="display:inline-flex;align-items:center;gap:4px;">
            <img src="${LAMP_IMG}" alt="" width="14" height="14" style="width:14px;height:14px;object-fit:contain;" />
            ${badge}
          </span>
          <strong id="cp-offwork-strip-val" style="font-variant-numeric:tabular-nums;">${mainTxt}</strong>
        </div>
        <span class="cp-plugin-strip-cta">${st.payDaysLeft === 0 ? '今天发薪 ›' : `发薪 ${st.payDaysLeft}天 ›`}</span>
      </div>`;
  },

  bindStatusStrip(container, host) {
    container
      .querySelector('[data-open-plugin="offwork-clock"]')
      ?.addEventListener('click', () => host.ui.openPluginView('offwork-clock'));
  },

  onTick(host) {
    if (!loaded) {
      void ensureLoaded(host);
      return;
    }
    const st = computeStatus();
    const stripEl = document.getElementById('cp-offwork-strip-val');
    if (stripEl) {
      stripEl.textContent =
        st.phase === 'overtime'
          ? `已过点 +${formatHms(st.overtimeSec)}`
          : st.phase === 'weekend'
            ? '安心摸鱼休息中'
            : `${formatHms(st.leftSec)} · ${st.pct}%`;
    }
    const clockEl = document.getElementById('cp-offwork-big-clock');
    if (clockEl) {
      clockEl.textContent =
        st.phase === 'overtime'
          ? `+${formatHms(st.overtimeSec)}`
          : st.phase === 'weekend'
            ? '周末放松中'
            : formatHms(st.leftSec);
    }
    const barEl = document.getElementById('cp-offwork-progress-fill');
    if (barEl) {
      barEl.style.width = `${st.pct}%`;
    }

    if (state.nudgeEnabled && st.phase === 'overtime' && st.overtimeSec >= 0 && st.overtimeSec <= 90) {
      const tk = todayKey();
      if (state.lastNudgeDate !== tk) {
        state.lastNudgeDate = tk;
        void persist(host);
        host.pet.playSound('bell');
        void host.pet.showDesktopNotice('下班时间到啦！合上电脑去吹吹晚风，小猫替你亮着暖灯～', 6200);
      }
    }
  },

  renderView(container, host) {
    if (!loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:22px 12px;color:var(--cp-ink-2);">正在点亮黄铜台灯…</div>`;
      void ensureLoaded(host);
      return;
    }

    const st = computeStatus();
    const isOvertime = st.phase === 'overtime';
    const cardBg = isOvertime
      ? 'linear-gradient(155deg, rgba(242, 166, 72, 0.20), rgba(228, 104, 53, 0.08) 60%, var(--cp-card))'
      : 'linear-gradient(155deg, rgba(228, 104, 53, 0.10), var(--cp-card) 62%)';
    const bigVal = isOvertime
      ? `+${formatHms(st.overtimeSec)}`
      : st.phase === 'weekend'
        ? '周末放松中'
        : formatHms(st.leftSec);
    const payLabel =
      st.payDaysLeft === 0
        ? `今天就是发薪日！（${st.nextPayStr}）`
        : `距发薪还有 ${st.payDaysLeft} 天（${st.nextPayStr}${st.payAdjusted ? '·提前' : ''}）`;
    const endLabel = `${pad2(state.endHour)}:${pad2(state.endMin)}`;
    const cheeredToday = state.lastCheerDate === todayKey();

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-offwork-back">‹ 百宝箱</button>
        <span class="cp-stamp">${isOvertime ? '深夜暖灯已点亮' : `下班点 ${endLabel}`}</span>
      </div>

      <div class="cp-card" style="gap:9px;border:1.5px solid ${isOvertime ? 'rgba(232,146,56,0.58)' : 'rgba(228,104,53,0.34)'};background:${cardBg};">
        <div style="display:flex;align-items:center;gap:11px;">
          <img src="${LAMP_IMG}" alt="下班暖灯" width="68" height="68" draggable="false" style="width:68px;height:68px;object-fit:contain;flex-shrink:0;filter:drop-shadow(0 4px 10px rgba(212,118,42,${isOvertime ? '0.35' : '0.16'}));" />
          <div style="min-width:0;flex:1;">
            <span class="cp-breed-pill" style="background:var(--cp-accent-soft);color:var(--cp-accent);">${isOvertime ? '加班陪护灯 · 记得早退' : st.isFriday ? '周五下班冲刺' : '今日下班倒计时'}</span>
            <div id="cp-offwork-big-clock" style="font-size:24px;font-weight:850;letter-spacing:-0.02em;color:var(--cp-ink);font-variant-numeric:tabular-nums;margin-top:3px;">${bigVal}</div>
            <div style="font-size:11px;color:var(--cp-accent);font-weight:700;margin-top:1px;">${payLabel}</div>
          </div>
        </div>

        <div class="cp-mile-bar" style="height:7px;">
          <div class="cp-mile-fill" id="cp-offwork-progress-fill" style="width:${st.pct}%;"></div>
        </div>
        <div style="font-size:11px;color:var(--cp-ink-2);line-height:1.48;">${esc(st.warmQuote)}</div>

        <button type="button" class="cp-btn primary" id="btn-offwork-cheer" style="width:100%;">
          ${isOvertime ? '点一下提醒自己准备收工' : cheeredToday ? '今日已打气 · 再摇一次小闹钟' : '今日准点下班打气（互动值 +3）'}
        </button>
      </div>

      <div class="cp-card" style="gap:8px;">
        <div class="cp-sec-head" style="padding:0;"><span>上下班时段</span></div>
        <div class="cp-chips">
          ${PRESETS.map((p) => {
            const active = state.startHour === p.sh && state.startMin === p.sm && state.endHour === p.eh && state.endMin === p.em;
            return `<button type="button" class="cp-chip ${active ? 'active' : ''}" data-ow-preset="${p.sh}:${p.sm}:${p.eh}:${p.em}">${p.label}</button>`;
          }).join('')}
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:2px;">
          <span style="font-size:11.5px;font-weight:650;color:var(--cp-ink-2);">自定义下班点</span>
          <input type="time" id="inp-offwork-end" value="${endLabel}" style="border:1px solid var(--cp-border-strong);background:var(--cp-soft);color:var(--cp-ink);border-radius:9px;padding:3px 8px;font:inherit;font-size:12px;font-weight:700;" />
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px;">
          <span style="font-size:11.5px;font-weight:650;color:var(--cp-ink-2);">每月发薪日</span>
          <div style="display:inline-flex;align-items:center;gap:4px;">
            <button type="button" class="cp-btn" id="btn-ow-pay-dec" style="padding:2px 8px;min-width:24px;font-size:13px;" aria-label="减一天">−</button>
            <input type="number" id="inp-offwork-payday" min="1" max="31" value="${st.targetDay}" style="width:46px;text-align:center;border:1px solid var(--cp-border-strong);background:var(--cp-soft);color:var(--cp-ink);border-radius:8px;padding:3px 4px;font:inherit;font-size:12px;font-weight:700;" />
            <span style="font-size:11px;color:var(--cp-ink-2);">号</span>
            <button type="button" class="cp-btn" id="btn-ow-pay-inc" style="padding:2px 8px;min-width:24px;font-size:13px;" aria-label="加一天">+</button>
          </div>
        </div>
        <div class="cp-chips">
          ${PAY_PRESETS.map((d) => {
            const active = st.targetDay === d;
            return `<button type="button" class="cp-chip ${active ? 'active' : ''}" data-ow-pay="${d}">${d === 31 ? '月底' : `${d} 号`}</button>`;
          }).join('')}
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:2px;">
          <span style="font-size:11.5px;font-weight:650;color:var(--cp-ink-2);">发薪日遇周末提前至周五</span>
          <button type="button" class="cp-switch ${state.payAdvanceOnWeekend !== false ? 'on' : ''}" id="btn-ow-pay-adv" aria-label="遇周末提前"></button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:2px;">
          <span style="font-size:11.5px;font-weight:650;color:var(--cp-ink-2);">到点桌面轻提醒收工</span>
          <button type="button" class="cp-switch ${state.nudgeEnabled ? 'on' : ''}" id="btn-ow-nudge" aria-label="到点提醒"></button>
        </div>
      </div>
    `;

    container.querySelector('#btn-offwork-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelectorAll('[data-ow-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parts = (btn.getAttribute('data-ow-preset') || '').split(':').map(Number);
        if (parts.length === 4) {
          state.startHour = parts[0];
          state.startMin = parts[1];
          state.endHour = parts[2];
          state.endMin = parts[3];
          void persist(host);
          host.pet.playSound('boop');
          host.ui.requestRerender();
        }
      });
    });

    container.querySelector('#inp-offwork-end')?.addEventListener('change', (ev) => {
      const val = String(ev.target?.value || '');
      const [h, m] = val.split(':').map(Number);
      if (Number.isFinite(h) && Number.isFinite(m)) {
        state.endHour = Math.max(0, Math.min(23, h));
        state.endMin = Math.max(0, Math.min(59, m));
        void persist(host);
        host.ui.requestRerender();
      }
    });

    const applyPayDay = (raw) => {
      const n = Math.max(1, Math.min(31, Math.round(Number(raw) || 10)));
      state.payDay = n;
      void persist(host);
      host.pet.playSound('boop');
      host.ui.requestRerender();
    };

    container.querySelectorAll('[data-ow-pay]').forEach((btn) => {
      btn.addEventListener('click', () => applyPayDay(btn.getAttribute('data-ow-pay')));
    });
    container.querySelector('#btn-ow-pay-dec')?.addEventListener('click', () => {
      applyPayDay(st.targetDay <= 1 ? 31 : st.targetDay - 1);
    });
    container.querySelector('#btn-ow-pay-inc')?.addEventListener('click', () => {
      applyPayDay(st.targetDay >= 31 ? 1 : st.targetDay + 1);
    });
    container.querySelector('#inp-offwork-payday')?.addEventListener('change', (ev) => {
      applyPayDay(ev.target?.value);
    });

    container.querySelector('#btn-ow-pay-adv')?.addEventListener('click', () => {
      state.payAdvanceOnWeekend = state.payAdvanceOnWeekend === false;
      void persist(host);
      host.pet.playSound('boop');
      host.ui.requestRerender();
    });

    container.querySelector('#btn-ow-nudge')?.addEventListener('click', () => {
      state.nudgeEnabled = !state.nudgeEnabled;
      void persist(host);
      host.ui.requestRerender();
    });

    container.querySelector('#btn-offwork-cheer')?.addEventListener('click', () => {
      host.pet.playSound('bell');
      const tk = todayKey();
      const firstToday = state.lastCheerDate !== tk;
      if (firstToday) {
        state.lastCheerDate = tk;
        void persist(host);
        host.pet.awardPoints(3, '准点下班打卡');
      }
      const msg = isOvertime
        ? '小猫把黄铜暖灯拧亮了一格：辛苦啦，整理完立刻合盖回家！'
        : `距 ${endLabel} 下班还有 ${formatHms(st.leftSec)}，稳住节奏准点冲刺！`;
      host.pet.showToast(msg);
      void host.pet.showDesktopNotice(msg, 4600);
      host.ui.requestRerender();
    });
  },

  async onDisable() {
    // No desktop away-presence held; clean instant teardown
  },
};

export default offworkClockPlugin;
