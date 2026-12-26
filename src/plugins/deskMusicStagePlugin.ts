import { icon } from '../ui/icons';
import type { MomoyuPluginHost, MomoyuPluginModule } from './types';
import {
  DEFAULT_MUSIC_STAGE_STATE,
  loadMusicStageState,
  normalizeMusicStageState,
  publishMusicStageState,
  type DjBeatStyle,
  type MusicStageMode,
  type MusicStageState,
  type PianoSongId,
} from './deskMusicStageBridge';
import {
  DJ_STYLES,
  DJ_STYLE_LIST,
  DeskMusicStageEngine,
  PIANO_SONGS,
  PIANO_SONG_LIST,
} from './deskMusicStageEngine';

interface PluginRuntimeState extends MusicStageState {
  loaded: boolean;
}

const MUSIC_STYLES = `
  .music-tool { display: grid; gap: 12px; }
  .music-tool .music-toggle { min-height: 38px; }
  .music-tool .music-modes { display: grid; grid-template-columns: 1fr 1fr; }
  .music-tool .music-modes button { display: flex; justify-content: center; align-items: center; gap: 6px; min-height: 30px; }
  .music-tool .music-list { display: grid; gap: 8px; }
  .music-tool .music-songs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .music-tool .music-choice {
    display: flex; align-items: center; justify-content: space-between; gap: 4px;
    border-radius: var(--ui-control); padding: 10px; background: var(--cp-card);
    text-align: left; box-shadow: var(--cp-rim);
  }
  .music-tool .music-choice:hover { background: var(--cp-soft-hover); }
  .music-tool .music-choice[aria-pressed="true"] { color: var(--cp-accent-text); background: var(--cp-accent-soft); }
  .music-tool .music-choice span { display: grid; min-width: 0; gap: 4px; }
  .music-tool small { color: var(--cp-ink-2); font-size: var(--ui-note); }
  .music-tool .music-choice small { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
  .music-tool .music-choice[aria-pressed="true"] small { color: inherit; }
  .music-tool .music-volume { display: grid; grid-template-columns: auto 1fr 36px; gap: 10px; align-items: center; }
  .music-tool .music-volume input { width: 100%; margin: 0; accent-color: var(--cp-accent); cursor: pointer; }
  .music-tool .music-volume output { font-size: var(--ui-note); text-align: right; color: var(--cp-accent-text); font-variant-numeric: tabular-nums; }
  .music-tool .music-pads { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
  .music-tool .music-pads button {
    padding: 14px 4px 8px; background: var(--cp-card); border-radius: var(--ui-control);
    box-shadow: var(--cp-rim), 0 2px 0 var(--cp-border); font-size: var(--ui-note);
  }
  .music-tool .music-pads button:hover { background: var(--cp-soft-hover); }
  .music-tool .music-pads button.is-hit { color: var(--cp-accent-fg); background: var(--cp-accent); }
`;

const state: PluginRuntimeState = {
  loaded: false,
  ...DEFAULT_MUSIC_STAGE_STATE,
};

let loadPromise: Promise<void> | null = null;
let previewEngine: DeskMusicStageEngine | null = null;
let lastPreviewText = '点击下方琴键试听';
let lastPreviewPadIndex = -1;

function esc(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getPreviewEngine(): DeskMusicStageEngine {
  if (!previewEngine) {
    previewEngine = new DeskMusicStageEngine({ state });
  } else {
    previewEngine.updateState(state);
  }
  return previewEngine;
}

function toPersistedState(): MusicStageState {
  return {
    active: state.active,
    mode: state.mode,
    songId: state.songId,
    djBeatStyle: state.djBeatStyle,
    volume: state.volume,
    updatedAt: state.updatedAt,
  };
}

async function ensureLoaded(host: MomoyuPluginHost): Promise<void> {
  if (state.loaded) return;
  if (!loadPromise) {
    loadPromise = (async () => {
      const bridgeSaved = loadMusicStageState();
      const kvSaved = await host.storage.load<Partial<MusicStageState> | null>(null);
      const base =
        kvSaved && typeof kvSaved === 'object'
          ? normalizeMusicStageState(kvSaved, bridgeSaved)
          : bridgeSaved;
      state.active = base.active;
      state.mode = base.mode;
      state.songId = base.songId;
      state.djBeatStyle = base.djBeatStyle;
      state.volume = base.volume;
      state.updatedAt = base.updatedAt;
      state.loaded = true;
      if (previewEngine) previewEngine.updateState(state);
      host.ui.requestRerender();
    })();
  }
  await loadPromise;
}

async function saveAndSync(host: MomoyuPluginHost): Promise<void> {
  state.updatedAt = Date.now();
  const payload = toPersistedState();
  if (previewEngine) previewEngine.updateState(payload);
  await host.storage.save(payload);
  await publishMusicStageState(payload);
}

function getActiveSummary(): string {
  if (state.mode === 'piano') {
    const song = PIANO_SONGS[state.songId] || PIANO_SONGS.canon;
    return `古典钢琴厅 · 《${song.title}》`;
  }
  const style = DJ_STYLES[state.djBeatStyle] || DJ_STYLES.cyber;
  return `霓虹打碟台 · ${style.title}`;
}

const PIANO_PAD_LABELS = ['一拍', '二拍', '三拍', '四拍', '尾韵'];
const DJ_PAD_LABELS = ['重拍', '律动', '军鼓', '节拍', '搓碟'];

export function resetDeskMusicStagePluginForTest(): void {
  state.loaded = false;
  state.active = DEFAULT_MUSIC_STAGE_STATE.active;
  state.mode = DEFAULT_MUSIC_STAGE_STATE.mode;
  state.songId = DEFAULT_MUSIC_STAGE_STATE.songId;
  state.djBeatStyle = DEFAULT_MUSIC_STAGE_STATE.djBeatStyle;
  state.volume = DEFAULT_MUSIC_STAGE_STATE.volume;
  state.updatedAt = DEFAULT_MUSIC_STAGE_STATE.updatedAt;
  loadPromise = null;
  lastPreviewText = '点击下方琴键试听';
  lastPreviewPadIndex = -1;
  if (previewEngine) {
    previewEngine.dispose();
    previewEngine = null;
  }
}

const deskMusicStagePlugin: MomoyuPluginModule = {
  id: 'desk-music-stage',
  version: '1.0.0',

  renderStatusStrip(host) {
    void ensureLoaded(host);
    if (!state.active) return null;
    return `
      <div class="cp-plugin-strip">
        <button type="button" class="cp-plugin-strip-main" data-open-plugin="desk-music-stage">
          <span class="cp-plugin-strip-badge">${icon('music', 14)} 摸鱼演奏台</span>
          <span class="cp-plugin-strip-text">${esc(getActiveSummary())}</span>
        </button>
        <button type="button" class="cp-link-btn" id="btn-music-strip-toggle">暂停</button>
      </div>`;
  },

  bindStatusStrip(container, host) {
    const toggleBtn = container.querySelector<HTMLButtonElement>('#btn-music-strip-toggle');
    if (toggleBtn) {
      toggleBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.active = !state.active;
        void saveAndSync(host).then(() => {
          host.pet.showToast(
            state.active ? '桌面演奏台已重新亮灯～' : '已轻声暂停桌面演奏台',
          );
          host.ui.requestRerender();
        });
      });
    }
    container
      .querySelector<HTMLElement>('[data-open-plugin="desk-music-stage"]')
      ?.addEventListener('click', () => host.ui.openPluginView('desk-music-stage'));
  },

  renderView(container, host) {
    if (!state.loaded) {
      container.innerHTML =
        '<p class="cp-center-note" role="status">正在准备演奏台…</p>';
      void ensureLoaded(host);
      return;
    }

    const volPercent = Math.round(state.volume * 100);
    const isPiano = state.mode === 'piano';
    const song = PIANO_SONGS[state.songId] || PIANO_SONGS.canon;
    const progress = previewEngine
      ? previewEngine.getProgress()
      : { stepIndex: 0, totalSteps: isPiano ? song.steps.length : 16, lastNoteLabel: '' };
    const padLabels = isPiano ? PIANO_PAD_LABELS : DJ_PAD_LABELS;

    const choices = isPiano
      ? PIANO_SONG_LIST.map(item => {
          const selected = item.id === state.songId;
          return `<button type="button" class="music-choice cp-music-song-btn"
              data-song-id="${esc(item.id)}" aria-pressed="${selected}" title="${esc(item.keyLabel)} · ${esc(item.mood)}">
            <span><strong>《${esc(item.title)}》</strong><small>${esc(item.composer)}</small></span>
            ${selected ? icon('check', 16) : ''}
          </button>`;
        })
      : DJ_STYLE_LIST.map(item => {
          const selected = item.id === state.djBeatStyle;
          return `<button type="button" class="music-choice cp-music-dj-btn"
              data-dj-style="${esc(item.id)}" aria-pressed="${selected}">
            <span><strong>${esc(item.title)}</strong><small>${esc(item.subtitle)}</small></span>
            ${selected ? icon('check', 16) : ''}
          </button>`;
        });

    const muted = host.pet.getContext().soundMuted;
    container.innerHTML = `
      <style>${MUSIC_STYLES}</style>
      <section class="music-tool">
        <header class="cp-page-head">
          <h1>摸鱼演奏台</h1>
          <button type="button" class="cp-back-btn" id="btn-music-back">${icon('back', 16)}百宝箱</button>
        </header>
        <button type="button" class="cp-btn primary music-toggle" id="btn-music-master-toggle" aria-pressed="${state.active}">
          ${icon('music', 16)}${state.active ? '暂停桌面演奏台' : '开启桌面演奏台'}
        </button>
        <div class="cp-mini-seg music-modes" role="group" aria-label="演奏模式">
          <button type="button" class="${isPiano ? 'active' : ''}" id="btn-mode-piano" aria-pressed="${isPiano}">
            ${icon('keyboard', 16)}古典钢琴厅
          </button>
          <button type="button" class="${isPiano ? '' : 'active'}" id="btn-mode-dj" aria-pressed="${!isPiano}" title="Party Time DJ 打碟">
            ${icon('headset', 16)}DJ 打碟
          </button>
        </div>
        <div class="music-list${isPiano ? ' music-songs' : ''}" role="group" aria-label="${isPiano ? '选择曲目' : '选择节拍'}">
          ${choices.join('')}
        </div>
        <div class="music-volume">
          <label for="rng-music-volume">${icon(muted ? 'mute' : 'sound', 16)} 音量</label>
          <input type="range" id="rng-music-volume" min="0" max="100" step="2" value="${volPercent}">
          <output id="music-vol-label" for="rng-music-volume">${volPercent}%</output>
        </div>
        <div class="cp-page-head">
          <h2>试弹一拍</h2>
          <small id="music-preview-status" role="status">
            ${muted ? '桌面已静音' : esc(lastPreviewText)}
            ${lastPreviewPadIndex >= 0 && !muted ? `(${progress.stepIndex}/${progress.totalSteps})` : ''}
          </small>
        </div>
        <div class="music-pads" role="group" aria-label="试听">
          ${padLabels.map((label, idx) =>
            `<button type="button" class="cp-music-pad-btn${idx === lastPreviewPadIndex ? ' is-hit' : ''}" data-pad-idx="${idx}">${esc(label)}</button>`,
          ).join('')}
        </div>
      </section>`;

    container.querySelector('#btn-music-back')?.addEventListener('click', () => {
      host.ui.goBackToToolbox();
    });

    container.querySelector('#btn-music-master-toggle')?.addEventListener('click', () => {
      state.active = !state.active;
      void saveAndSync(host).then(() => {
        host.pet.playSound(state.active ? 'bell' : 'boop');
        host.pet.showToast(
          state.active
            ? state.mode === 'piano'
              ? '古典钢琴厅已亮灯，敲键盘就能顺滑接音啦～'
              : 'Party Time DJ 打碟台已亮灯，跟着节拍敲键盘吧！'
            : '已轻声收起桌面演奏台',
        );
        host.ui.requestRerender();
      });
    });

    const switchMode = (nextMode: MusicStageMode) => {
      if (state.mode === nextMode) return;
      state.mode = nextMode;
      lastPreviewPadIndex = -1;
      lastPreviewText =
        nextMode === 'piano'
          ? '点击下方琴键试听'
          : '点击下方鼓垫试听';
      void saveAndSync(host).then(() => {
        host.ui.requestRerender();
      });
    };

    container.querySelector('#btn-mode-piano')?.addEventListener('click', () => switchMode('piano'));
    container.querySelector('#btn-mode-dj')?.addEventListener('click', () => switchMode('dj'));

    const songButtons = container.querySelectorAll<HTMLButtonElement>('.cp-music-song-btn');
    for (let i = 0; i < songButtons.length; i += 1) {
      const btn = songButtons[i];
      btn.addEventListener('click', () => {
        const songId = btn.dataset.songId as PianoSongId | undefined;
        if (!songId || !PIANO_SONGS[songId]) return;
        state.songId = songId;
        getPreviewEngine().resetSong();
        lastPreviewPadIndex = -1;
        lastPreviewText = `已换曲《${PIANO_SONGS[songId].title}》`;
        void saveAndSync(host).then(() => {
          host.ui.requestRerender();
        });
      });
    }

    const djButtons = container.querySelectorAll<HTMLButtonElement>('.cp-music-dj-btn');
    for (let i = 0; i < djButtons.length; i += 1) {
      const btn = djButtons[i];
      btn.addEventListener('click', () => {
        const styleId = btn.dataset.djStyle as DjBeatStyle | undefined;
        if (!styleId || !DJ_STYLES[styleId]) return;
        state.djBeatStyle = styleId;
        getPreviewEngine().resetSong();
        lastPreviewPadIndex = -1;
        lastPreviewText = `已换氛围 · ${DJ_STYLES[styleId].title}`;
        void saveAndSync(host).then(() => {
          host.ui.requestRerender();
        });
      });
    }

    const volRange = container.querySelector<HTMLInputElement>('#rng-music-volume');
    const volLabel = container.querySelector<HTMLElement>('#music-vol-label');
    if (volRange) {
      volRange.addEventListener('input', () => {
        const pct = Math.max(0, Math.min(100, Number.parseInt(volRange.value, 10) || 0));
        state.volume = pct / 100;
        if (volLabel) volLabel.textContent = `${pct}%`;
        if (previewEngine) previewEngine.updateState({ volume: state.volume });
      });
      volRange.addEventListener('change', () => {
        void saveAndSync(host);
      });
    }

    const padButtons = container.querySelectorAll<HTMLButtonElement>('.cp-music-pad-btn');
    for (let i = 0; i < padButtons.length; i += 1) {
      const pad = padButtons[i];
      pad.addEventListener('click', () => {
        const padIdx = Number.parseInt(pad.dataset.padIdx || '0', 10) || 0;
        const engine = getPreviewEngine();
        const muted = host.pet.getContext().soundMuted === true;
        const res = engine.triggerKey({ muted, previewKeyIndex: padIdx });
        lastPreviewPadIndex = padIdx;
        lastPreviewText =
          res.mode === 'piano'
            ? `弹响 ${res.label}`
            : `${res.label}`;
        const statusEl = container.querySelector<HTMLElement>('#music-preview-status');
        if (statusEl) {
          statusEl.textContent = muted ? '桌面已静音' : `${lastPreviewText}（${res.stepIndex + 1}/${res.totalSteps}）`;
        }
        padButtons.forEach((button, index) => button.classList.toggle('is-hit', index === padIdx));
      });
    }
  },

  async onDisable(host) {
    state.active = false;
    state.updatedAt = Date.now();
    if (previewEngine) {
      previewEngine.dispose();
      previewEngine = null;
    }
    const payload = toPersistedState();
    await host.storage.save(payload);
    await publishMusicStageState(payload);
  },
};

export default deskMusicStagePlugin;
