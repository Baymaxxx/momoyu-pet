import { icon } from '../ui/icons';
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

// The view owns these styles so replacing the workspace also removes them.
const FOCUS_STYLES = `
  .focus-tool { display: grid; gap: 18px; }
  .focus-tool .focus-countdown { text-align: center; align-items: center; padding: 20px 14px 14px; }
  .focus-tool .focus-countdown img { object-fit: contain; }
  .focus-tool .focus-clock { font-size: var(--ui-title); font-variant-numeric: tabular-nums; }
  .focus-tool .focus-clock.is-running { color: var(--cp-accent-text); }
  .focus-tool .focus-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; width: 100%; }
  .focus-tool .focus-actions button { min-height: 38px; padding: 6px; }
  .focus-tool .focus-actions button:only-child { grid-column: 1 / -1; }
  .focus-tool .focus-water { display: grid; gap: 10px; }
  .focus-tool .focus-cups { display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; }
  .focus-tool .focus-cups span { display: grid; place-items: center; height: 32px; border-radius: var(--ui-control); color: var(--cp-ink-2); background: var(--cp-soft); }
  .focus-tool .focus-cups .is-full { color: var(--cp-accent-text); background: var(--cp-accent-soft); }
  .focus-tool .focus-cups .is-full svg { fill: currentColor; }
  .focus-tool small { color: var(--cp-ink-2); }
`;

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
      ? '已专注 25 分钟，活动一下肩颈吧。'
      : '喝水时间到了，起身倒杯水，远眺 20 秒。';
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
    const focusing = state.mode === 'focus';
    return `
      <button type="button" class="cp-plugin-strip" data-open-plugin="focus-timer">
        <span class="cp-plugin-strip-main">
          <span class="cp-plugin-strip-badge">${icon(focusing ? 'timer' : 'drop', 14)} ${focusing ? '番茄专注' : '喝水提醒'}</span>
          <span class="cp-plugin-strip-clock" id="cp-focus-strip-clock">${formatMMSS(rem)}</span>
        </span>
        <span class="cp-plugin-strip-cta">详情${icon('next', 14)}</span>
      </button>`;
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
      container.innerHTML = `<p class="cp-center-note" role="status">正在读取计时…</p>`;
      void ensureLoaded(host);
      return;
    }
    const rem = remainingSec();
    const running = state.mode !== 'idle' && rem > 0;
    const cupTarget = 8;

    container.innerHTML = `
      <style>${FOCUS_STYLES}</style>
      <section class="focus-tool">
        <header class="cp-page-head">
          <h1>番茄喝水钟</h1>
          <button type="button" class="cp-back-btn" id="btn-focus-back">${icon('back', 16)}百宝箱</button>
        </header>
        <section class="cp-card focus-countdown">
          <img src="${focusTimerArtUrl}" alt="" width="64" height="64" draggable="false">
          <strong class="focus-clock${running ? ' is-running' : ''}">
            ${state.mode === 'hydrate' ? '喝水提醒' : '番茄专注'}
            <span id="cp-focus-detail-clock" role="timer">${running ? formatMMSS(rem) : '25:00'}</span>
          </strong>
          <small>今天已完成 ${state.completedPomodoros} 次专注</small>
          <div class="focus-actions">
            ${running
              ? '<button type="button" class="cp-btn primary" id="btn-focus-stop">结束计时</button>'
              : `<button type="button" class="cp-btn primary" id="btn-focus-25">开始专注</button>
                 <button type="button" class="cp-btn" id="btn-hydrate-45">45 分钟后喝水</button>`}
          </div>
        </section>
        <section class="focus-water">
          <div class="cp-page-head">
            <h2>今日饮水　${state.waterCups} / ${cupTarget} 杯</h2>
            <button type="button" class="cp-link-btn" id="btn-water-reset" ${state.waterCups ? '' : 'disabled'}>清零</button>
          </div>
          <div class="focus-cups" aria-hidden="true">
            ${Array.from({ length: cupTarget }, (_, i) =>
              `<span class="${i < state.waterCups ? 'is-full' : ''}">${icon('drop', 16)}</span>`,
            ).join('')}
          </div>
          <button type="button" class="cp-btn" id="btn-water-add" ${state.waterCups >= 16 ? 'disabled' : ''}>
            ${icon('plus', 16)}记一杯水
          </button>
        </section>
      </section>`;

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
