import focusTimerArtUrl from '../assets/atelier/items/focus-timer.webp';
import type { MomoyuPluginHost, MomoyuPluginModule } from './types';

interface FocusTimerState {
  loaded: boolean;
  mode: 'idle' | 'focus' | 'hydrate';
  endsAt: number;
  durationSec: number;
  todayDate: string;
  waterCups: number;
  completedPomodoros: number;
}

const TIMER_SVG = `<svg width="13" height="13" viewBox="0 0 20 20" fill="none" style="flex-shrink:0;"><circle cx="10" cy="11" r="6" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5"/><path d="M10 8V11L12.2 12.4M8 3.2H12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
const DROP_SVG = `<svg width="12" height="12" viewBox="0 0 20 20" fill="none" style="flex-shrink:0;"><path d="M10 2.6C10 2.6 4.5 9.1 4.5 12.6A5.5 5.5 0 0 0 15.5 12.6C15.5 9.1 10 2.6 10 2.6Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/></svg>`;

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatMMSS(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

const state: FocusTimerState = {
  loaded: false,
  mode: 'idle',
  endsAt: 0,
  durationSec: 25 * 60,
  todayDate: todayKey(),
  waterCups: 0,
  completedPomodoros: 0,
};

let loadPromise: Promise<void> | null = null;

async function ensureLoaded(host: MomoyuPluginHost): Promise<void> {
  if (state.loaded) return;
  if (!loadPromise) {
    loadPromise = (async () => {
      const saved = await host.storage.load<Partial<FocusTimerState>>({});
      const today = todayKey();
      if (saved && typeof saved === 'object') {
        state.mode = saved.mode === 'focus' || saved.mode === 'hydrate' ? saved.mode : 'idle';
        state.endsAt = typeof saved.endsAt === 'number' ? saved.endsAt : 0;
        state.durationSec = typeof saved.durationSec === 'number' ? saved.durationSec : 25 * 60;
        if (saved.todayDate === today) {
          state.waterCups = typeof saved.waterCups === 'number' ? saved.waterCups : 0;
          state.completedPomodoros = typeof saved.completedPomodoros === 'number' ? saved.completedPomodoros : 0;
        }
        state.todayDate = today;
      }
      if (state.mode !== 'idle' && state.endsAt <= Date.now()) {
        state.mode = 'idle';
        state.endsAt = 0;
      }
      state.loaded = true;
      host.ui.requestRerender();
    })();
  }
  await loadPromise;
}

async function persist(host: MomoyuPluginHost): Promise<void> {
  state.todayDate = todayKey();
  await host.storage.save({
    mode: state.mode,
    endsAt: state.endsAt,
    durationSec: state.durationSec,
    todayDate: state.todayDate,
    waterCups: state.waterCups,
    completedPomodoros: state.completedPomodoros,
  });
}

function remainingSec(): number {
  if (state.mode === 'idle') return 0;
  return Math.max(0, Math.ceil((state.endsAt - Date.now()) / 1000));
}

async function startMode(host: MomoyuPluginHost, mode: 'focus' | 'hydrate', mins: number): Promise<void> {
  state.mode = mode;
  state.durationSec = mins * 60;
  state.endsAt = Date.now() + state.durationSec * 1000;
  await persist(host);
  host.pet.playSound('bell');
  host.pet.showToast(
    mode === 'focus'
      ? `已开启 ${mins} 分钟番茄专注，小猫陪你一起敲键盘！`
      : `已开启 ${mins} 分钟久坐喝水提醒`,
  );
  host.ui.requestRerender();
}

async function stopTimer(host: MomoyuPluginHost): Promise<void> {
  state.mode = 'idle';
  state.endsAt = 0;
  await persist(host);
  host.pet.showToast('已结束当前计时');
  host.ui.requestRerender();
}

async function finishTimer(host: MomoyuPluginHost): Promise<void> {
  const finishedMode = state.mode;
  state.mode = 'idle';
  state.endsAt = 0;
  if (finishedMode === 'focus') {
    state.completedPomodoros += 1;
    host.pet.awardPoints(5, '完成番茄专注');
  }
  await persist(host);
  host.pet.playSound('unlock');
  const msg =
    finishedMode === 'focus'
      ? '🍅 25 分钟番茄专注达成！活动一下肩颈歇 5 分钟吧～'
      : '💧 久坐喝水时间到！起来接杯温水顺便远眺 20 秒～';
  host.pet.showToast(msg);
  void host.pet.showDesktopNotice(msg, 4800);
  host.ui.requestRerender();
}

const focusTimerPlugin: MomoyuPluginModule = {
  id: 'focus-timer',
  version: '1.0.0',

  renderStatusStrip(host) {
    void ensureLoaded(host);
    const rem = remainingSec();
    if (state.mode === 'idle' || rem <= 0) return null;
    const label = state.mode === 'focus' ? `${TIMER_SVG}<span>番茄专注</span>` : `${DROP_SVG}<span>喝水提醒</span>`;
    return `
      <div class="cp-plugin-strip" data-open-plugin="focus-timer">
        <div class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge" style="display:inline-flex;align-items:center;gap:4px;">${label}</span>
          <span class="cp-plugin-strip-clock" id="cp-focus-strip-clock">${formatMMSS(rem)}</span>
        </div>
        <span class="cp-plugin-strip-cta">详情 ›</span>
      </div>`;
  },

  bindStatusStrip(container, host) {
    container
      .querySelector<HTMLElement>('[data-open-plugin="focus-timer"]')
      ?.addEventListener('click', () => host.ui.openPluginView('focus-timer'));
  },

  onTick(host) {
    if (!state.loaded) {
      void ensureLoaded(host);
      return;
    }
    if (state.mode === 'idle') return;
    const rem = remainingSec();
    if (rem <= 0) {
      void finishTimer(host);
      return;
    }
    const fmt = formatMMSS(rem);
    const sEl = document.getElementById('cp-focus-strip-clock');
    if (sEl) sEl.textContent = fmt;
    const dEl = document.getElementById('cp-focus-detail-clock');
    if (dEl) dEl.textContent = fmt;
  },

  renderView(container, host) {
    if (!state.loaded) {
      container.innerHTML = `<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在唤醒番茄喝水钟…</div>`;
      void ensureLoaded(host);
      return;
    }
    const rem = remainingSec();
    const running = state.mode !== 'idle' && rem > 0;
    const cupTarget = 8;

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-focus-back">‹ 百宝箱</button>
        <span class="cp-stamp">今日番茄 ${state.completedPomodoros} · 喝水 ${state.waterCups}/${cupTarget}</span>
      </div>

      <div class="cp-card" style="align-items:center;text-align:center;gap:9px;padding:14px 14px 16px;">
        <img src="${focusTimerArtUrl}" alt="" width="56" height="56" draggable="false" style="width:56px;height:56px;object-fit:contain;filter:drop-shadow(0 3px 6px rgba(68,46,24,0.16));" />
        <span class="cp-breed-pill" style="${running ? 'background:var(--cp-accent-soft);color:var(--cp-accent);' : ''}">
          ${running ? (state.mode === 'focus' ? '番茄专注进行中' : '久坐喝水倒计时') : '工位轻陪伴 · 随时开敲'}
        </span>
        <strong id="cp-focus-detail-clock" style="font-size:32px;letter-spacing:0.04em;font-variant-numeric:tabular-nums;color:var(--cp-ink);">
          ${running ? formatMMSS(rem) : '25:00'}
        </strong>
        ${
          running
            ? `<button type="button" class="cp-btn" id="btn-focus-stop" style="width:100%;">结束当前计时</button>`
            : `<div class="cp-quick-2" style="width:100%;">
                 <button type="button" class="cp-btn primary" id="btn-focus-25">专注 25 分钟</button>
                 <button type="button" class="cp-btn" id="btn-hydrate-45">喝水 45 分钟</button>
               </div>`
        }
      </div>

      <div class="cp-card" style="gap:8px;">
        <div class="cp-sec-head" style="padding:0;">
          <span>今日饮水计杯 (${state.waterCups} / ${cupTarget} 杯)</span>
          <button type="button" class="cp-link-btn" id="btn-water-reset" style="font-size:10.5px;">清零</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${Array.from({ length: cupTarget }, (_, idx) => {
            const filled = idx < state.waterCups;
            return `<span class="cp-breed-pill" style="display:inline-flex;align-items:center;padding:3px 6px;${filled ? 'background:var(--cp-accent);color:#fff;' : 'opacity:0.42;'}">${DROP_SVG}</span>`;
          }).join('')}
        </div>
        <button type="button" class="cp-btn" id="btn-water-add" style="width:100%;">+ 刚喝了一杯水</button>
      </div>
    `;

    container.querySelector('#btn-focus-back')?.addEventListener('click', () => host.ui.goBackToToolbox());
    container.querySelector('#btn-focus-25')?.addEventListener('click', () => void startMode(host, 'focus', 25));
    container.querySelector('#btn-hydrate-45')?.addEventListener('click', () => void startMode(host, 'hydrate', 45));
    container.querySelector('#btn-focus-stop')?.addEventListener('click', () => void stopTimer(host));
    container.querySelector('#btn-water-add')?.addEventListener('click', async () => {
      state.waterCups = Math.min(16, state.waterCups + 1);
      await persist(host);
      host.pet.playSound('boop');
      host.pet.showToast(`今天第 ${state.waterCups} 杯水打卡成功！`);
      host.ui.requestRerender();
    });
    container.querySelector('#btn-water-reset')?.addEventListener('click', async () => {
      state.waterCups = 0;
      await persist(host);
      host.ui.requestRerender();
    });
  },

  async onDisable(host) {
    if (state.mode !== 'idle') {
      state.mode = 'idle';
      state.endsAt = 0;
      await persist(host);
    }
  },
};

export default focusTimerPlugin;
