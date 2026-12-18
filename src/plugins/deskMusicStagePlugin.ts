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

const MUSIC_NOTE_SVG =
  '<svg width="14" height="14" viewBox="0 0 20 20" fill="none" style="flex-shrink:0;" aria-hidden="true"><path d="M8 14.5a2.3 2.3 0 1 1-1.3-2.1V5.2l8-1.7v7.9a2.3 2.3 0 1 1-1.3-2.1V5.6l-5.4 1.1v7.8Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>';

const STAGE_EMBLEM_SVG =
  '<svg width="40" height="40" viewBox="0 0 48 48" fill="none" style="flex-shrink:0;" aria-hidden="true"><rect x="6" y="13" width="36" height="23" rx="6" fill="var(--cp-soft)" stroke="var(--cp-ink)" stroke-width="2.2"/><path d="M13 13v23M20 13v23M28 13v23M35 13v23" stroke="var(--cp-border-strong)" stroke-width="1.5"/><rect x="10.8" y="13" width="4.4" height="13" rx="1.6" fill="var(--cp-ink)"/><rect x="17.8" y="13" width="4.4" height="13" rx="1.6" fill="var(--cp-ink)"/><rect x="25.8" y="13" width="4.4" height="13" rx="1.6" fill="var(--cp-ink)"/><rect x="32.8" y="13" width="4.4" height="13" rx="1.6" fill="var(--cp-ink)"/><circle cx="38" cy="9.5" r="3" fill="var(--cp-accent)"/><path d="M40.5 9.5V5.2l3.8-1" stroke="var(--cp-accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const DJ_EMBLEM_SVG =
  '<svg width="40" height="40" viewBox="0 0 48 48" fill="none" style="flex-shrink:0;" aria-hidden="true"><rect x="5" y="12" width="38" height="25" rx="7" fill="var(--cp-soft)" stroke="var(--cp-ink)" stroke-width="2.2"/><circle cx="15.5" cy="24.5" r="7.2" fill="var(--cp-card)" stroke="var(--cp-accent)" stroke-width="2.1"/><circle cx="15.5" cy="24.5" r="2.2" fill="var(--cp-accent)"/><circle cx="32.5" cy="24.5" r="7.2" fill="var(--cp-card)" stroke="var(--cp-ink)" stroke-width="2.1"/><circle cx="32.5" cy="24.5" r="2.2" fill="var(--cp-ink)"/><path d="M24 18v13M22 23h4" stroke="var(--cp-accent)" stroke-width="2" stroke-linecap="round"/></svg>';

const state: PluginRuntimeState = {
  loaded: false,
  ...DEFAULT_MUSIC_STAGE_STATE,
};

let loadPromise: Promise<void> | null = null;
let previewEngine: DeskMusicStageEngine | null = null;
let lastPreviewText = '点下方琴键试弹一拍，先听听音色～';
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

function getModeTitle(mode: MusicStageMode): string {
  return mode === 'piano' ? '古典钢琴厅' : '霓虹打碟台';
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
  lastPreviewText = '点下方琴键试弹一拍，先听听音色～';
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
      <div class="cp-plugin-strip" data-open-plugin="desk-music-stage" style="gap:8px;">
        <div class="cp-plugin-strip-main" style="min-width:0;flex:1;">
          <span class="cp-plugin-strip-badge" style="display:inline-flex;align-items:center;gap:4px;">
            ${MUSIC_NOTE_SVG}
            <span>摸鱼演奏台</span>
          </span>
          <span class="cp-plugin-strip-clock" style="font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${esc(getActiveSummary())}
          </span>
        </div>
        <button
          type="button"
          class="cp-link-btn"
          id="btn-music-strip-toggle"
          style="font-size:11px;padding:2px 8px;border-radius:999px;background:var(--cp-soft);color:var(--cp-ink);flex-shrink:0;"
        >暂停</button>
        <span class="cp-plugin-strip-cta">进入 ›</span>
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
        '<div class="cp-card" style="text-align:center;padding:24px 12px;color:var(--cp-ink-2);">正在布置桌面演奏台…</div>';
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

    const songCardsHtml = PIANO_SONG_LIST.map((item) => {
      const selected = item.id === state.songId;
      return `
        <button
          type="button"
          class="cp-music-song-btn"
          data-song-id="${esc(item.id)}"
          style="
            text-align:left;
            padding:9px 10px;
            border-radius:11px;
            border:1.5px solid ${selected ? 'var(--cp-accent)' : 'var(--cp-border)'};
            background:${selected ? 'var(--cp-accent-soft)' : 'var(--cp-soft)'};
            color:var(--cp-ink);
            cursor:pointer;
            display:flex;
            flex-direction:column;
            gap:3px;
            transition:transform 0.12s ease,border-color 0.12s ease;
          "
        >
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
            <strong style="font-size:12.5px;color:var(--cp-ink);">《${esc(item.title)}》</strong>
            ${
              selected
                ? '<span style="font-size:10px;padding:1px 6px;border-radius:999px;background:var(--cp-accent);color:var(--cp-accent-fg);font-weight:700;">当前</span>'
                : `<span style="font-size:10px;color:var(--cp-ink-3);">${esc(item.keyLabel)}</span>`
            }
          </div>
          <span style="font-size:10.5px;color:var(--cp-ink-2);">${esc(item.composer)} · ${esc(item.mood)}</span>
        </button>`;
    }).join('');

    const djCardsHtml = DJ_STYLE_LIST.map((item) => {
      const selected = item.id === state.djBeatStyle;
      return `
        <button
          type="button"
          class="cp-music-dj-btn"
          data-dj-style="${esc(item.id)}"
          style="
            text-align:left;
            padding:9px 11px;
            border-radius:11px;
            border:1.5px solid ${selected ? 'var(--cp-accent)' : 'var(--cp-border)'};
            background:${selected ? 'var(--cp-accent-soft)' : 'var(--cp-soft)'};
            color:var(--cp-ink);
            cursor:pointer;
            display:flex;
            align-items:center;
            justify-content:space-between;
            gap:8px;
          "
        >
          <div style="display:flex;flex-direction:column;gap:2px;">
            <strong style="font-size:12.5px;color:var(--cp-ink);">${esc(item.title)}</strong>
            <span style="font-size:10.5px;color:var(--cp-ink-2);">${esc(item.subtitle)}</span>
          </div>
          ${
            selected
              ? '<span style="font-size:10px;padding:2px 7px;border-radius:999px;background:var(--cp-accent);color:var(--cp-accent-fg);font-weight:700;flex-shrink:0;">已选</span>'
              : '<span style="font-size:10.5px;color:var(--cp-ink-3);flex-shrink:0;">切换</span>'
          }
        </button>`;
    }).join('');

    const previewPadsHtml = padLabels
      .map((label, idx) => {
        const hit = idx === lastPreviewPadIndex;
        return `
          <button
            type="button"
            class="cp-music-pad-btn"
            data-pad-idx="${idx}"
            style="
              flex:1;
              height:${isPiano ? '44px' : '38px'};
              border-radius:9px;
              border:1px solid ${hit ? 'var(--cp-accent)' : 'var(--cp-border-strong)'};
              background:${hit ? 'var(--cp-accent)' : isPiano ? 'var(--cp-card)' : 'var(--cp-soft)'};
              color:${hit ? 'var(--cp-accent-fg)' : 'var(--cp-ink)'};
              font-size:11px;
              font-weight:700;
              cursor:pointer;
              display:flex;
              align-items:flex-end;
              justify-content:center;
              padding-bottom:6px;
              box-shadow:var(--cp-rim);
            "
          >${esc(label)}</button>`;
      })
      .join('');

    container.innerHTML = `
      <div class="cp-room-bar">
        <button type="button" class="cp-back-btn" id="btn-music-back">‹ 百宝箱</button>
        <span class="cp-stamp">${state.active ? `亮灯中 · ${esc(getModeTitle(state.mode))}` : '桌面小舞台 · 待开启'}</span>
      </div>

      <div class="cp-card" style="gap:10px;padding:13px 13px 14px;">
        <div style="display:flex;align-items:center;gap:11px;">
          ${isPiano ? STAGE_EMBLEM_SVG : DJ_EMBLEM_SVG}
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;">
            <strong style="font-size:14px;color:var(--cp-ink);">摸鱼演奏台</strong>
            <span style="font-size:11px;color:var(--cp-ink-2);">
              ${isPiano ? '敲键盘顺滑接音，随便敲都能弹完一首好听名曲' : '小猫戴上墨镜耳机跟着每次敲击一起搓碟踩点'}
            </span>
          </div>
        </div>

        <button
          type="button"
          class="cp-btn ${state.active ? '' : 'primary'}"
          id="btn-music-master-toggle"
          aria-pressed="${state.active ? 'true' : 'false'}"
          style="width:100%;height:38px;font-weight:700;${
            state.active
              ? 'background:var(--cp-accent);color:var(--cp-accent-fg);border-color:var(--cp-accent);'
              : ''
          }"
        >
          ${state.active ? '正在演奏 · 点击收起桌面演奏台' : '开启桌面演奏台'}
        </button>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
          <button
            type="button"
            id="btn-mode-piano"
            style="
              padding:8px 6px;
              border-radius:10px;
              border:1.5px solid ${isPiano ? 'var(--cp-accent)' : 'var(--cp-border)'};
              background:${isPiano ? 'var(--cp-accent-soft)' : 'var(--cp-soft)'};
              color:${isPiano ? 'var(--cp-accent-text)' : 'var(--cp-ink-2)'};
              font-size:12px;
              font-weight:700;
              cursor:pointer;
            "
          >🎹 古典钢琴厅</button>
          <button
            type="button"
            id="btn-mode-dj"
            style="
              padding:8px 6px;
              border-radius:10px;
              border:1.5px solid ${!isPiano ? 'var(--cp-accent)' : 'var(--cp-border)'};
              background:${!isPiano ? 'var(--cp-accent-soft)' : 'var(--cp-soft)'};
              color:${!isPiano ? 'var(--cp-accent-text)' : 'var(--cp-ink-2)'};
              font-size:12px;
              font-weight:700;
              cursor:pointer;
            "
          >🎧 Party Time DJ 打碟</button>
        </div>
      </div>

      <div class="cp-card" style="gap:8px;padding:12px 13px;">
        <div class="cp-sec-head" style="padding:0;">
          <span>${isPiano ? '经典曲目 · 敲键盘顺滑接音' : '霓虹打碟台 · 氛围律动'}</span>
          <span style="font-size:10.5px;color:var(--cp-ink-3);">${isPiano ? '4 首精选' : '3 套氛围'}</span>
        </div>
        ${
          isPiano
            ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">${songCardsHtml}</div>`
            : `<div style="display:flex;flex-direction:column;gap:7px;">${djCardsHtml}</div>`
        }
      </div>

      <div class="cp-card" style="gap:9px;padding:12px 13px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span style="font-size:12px;font-weight:700;color:var(--cp-ink);">柔和演出音量</span>
          <span id="music-vol-label" style="font-size:11.5px;color:var(--cp-accent-text);font-variant-numeric:tabular-nums;font-weight:700;">${volPercent}%</span>
        </div>
        <input
          type="range"
          id="rng-music-volume"
          min="0"
          max="100"
          step="2"
          value="${volPercent}"
          style="width:100%;accent-color:var(--cp-accent);cursor:pointer;"
        />

        <div style="height:1px;background:var(--cp-border);margin:2px 0;"></div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <span style="font-size:12px;font-weight:700;color:var(--cp-ink);">试弹一拍</span>
          <span id="music-preview-status" style="font-size:10.5px;color:var(--cp-ink-2);font-variant-numeric:tabular-nums;">
            ${esc(lastPreviewText)}（${progress.stepIndex}/${progress.totalSteps}）
          </span>
        </div>
        <div style="display:flex;gap:6px;">
          ${previewPadsHtml}
        </div>
      </div>
    `;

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
          ? '已切回古典钢琴厅，点一下试弹一拍'
          : '已切至霓虹打碟台，点一下试听节拍';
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
          statusEl.textContent = `${lastPreviewText}（${res.stepIndex + 1}/${res.totalSteps}）`;
        }
        // Highlight tapped pad inline without tearing down range input focus
        for (let j = 0; j < padButtons.length; j += 1) {
          const other = padButtons[j];
          const active = j === padIdx;
          other.style.borderColor = active ? 'var(--cp-accent)' : 'var(--cp-border-strong)';
          other.style.background = active
            ? 'var(--cp-accent)'
            : isPiano
              ? 'var(--cp-card)'
              : 'var(--cp-soft)';
          other.style.color = active ? 'var(--cp-accent-fg)' : 'var(--cp-ink)';
        }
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
