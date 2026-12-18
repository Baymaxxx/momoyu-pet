import { emit, listen, type UnlistenFn } from '@tauri-apps/api/event';

export type MusicStageMode = 'piano' | 'dj';
export type PianoSongId = 'canon' | 'fur-elise' | 'mariage' | 'blue-porcelain';
export type DjBeatStyle = 'cyber' | 'disco' | 'lofi';

export interface MusicStageState {
  active: boolean;
  mode: MusicStageMode;
  songId: PianoSongId;
  djBeatStyle: DjBeatStyle;
  volume: number;
  updatedAt: number;
}

export const MUSIC_STAGE_EVENT = 'momoyu-music-stage-state';
export const MUSIC_STAGE_STORAGE_KEY = 'momoyu_music_stage_v1';

export const DEFAULT_MUSIC_STAGE_STATE: Readonly<MusicStageState> = Object.freeze({
  active: false,
  mode: 'piano',
  songId: 'canon',
  djBeatStyle: 'cyber',
  volume: 0.58,
  updatedAt: 0,
});

const SONGS: readonly unknown[] = ['canon', 'fur-elise', 'mariage', 'blue-porcelain'];
const STYLES: readonly unknown[] = ['cyber', 'disco', 'lofi'];
const getWin = (): (Window & { __TAURI_INTERNALS__?: unknown }) | null =>
  typeof window !== 'undefined' ? (window as Window & { __TAURI_INTERNALS__?: unknown }) : null;

function writeStore(st: MusicStageState): void {
  try {
    getWin()?.localStorage?.setItem(MUSIC_STAGE_STORAGE_KEY, JSON.stringify(st));
  } catch {}
}

export function normalizeMusicStageState(
  raw: unknown,
  fb: MusicStageState = DEFAULT_MUSIC_STAGE_STATE,
): MusicStageState {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    active: typeof s.active === 'boolean' ? s.active : fb.active,
    mode: s.mode === 'piano' || s.mode === 'dj' ? s.mode : fb.mode,
    songId: SONGS.indexOf(s.songId) >= 0 ? (s.songId as PianoSongId) : fb.songId,
    djBeatStyle: STYLES.indexOf(s.djBeatStyle) >= 0 ? (s.djBeatStyle as DjBeatStyle) : fb.djBeatStyle,
    volume: Number.isFinite(s.volume) ? Math.max(0, Math.min(1, s.volume as number)) : fb.volume,
    updatedAt: Number.isFinite(s.updatedAt) ? (s.updatedAt as number) : fb.updatedAt,
  };
}

export function loadMusicStageState(): MusicStageState {
  try {
    const raw = getWin()?.localStorage?.getItem(MUSIC_STAGE_STORAGE_KEY);
    return raw ? normalizeMusicStageState(JSON.parse(raw)) : { ...DEFAULT_MUSIC_STAGE_STATE };
  } catch {
    return { ...DEFAULT_MUSIC_STAGE_STATE };
  }
}

export async function publishMusicStageState(
  next: Partial<MusicStageState>,
): Promise<MusicStageState> {
  const merged = normalizeMusicStageState(
    { ...next, updatedAt: Number.isFinite(next.updatedAt) ? next.updatedAt : Date.now() },
    loadMusicStageState(),
  );
  writeStore(merged);
  const w = getWin();
  try {
    if (w && w.dispatchEvent && typeof CustomEvent === 'function') {
      w.dispatchEvent(new CustomEvent(MUSIC_STAGE_EVENT, { detail: merged }));
    }
  } catch {}
  if (w && '__TAURI_INTERNALS__' in w) {
    try { await emit(MUSIC_STAGE_EVENT, merged); } catch {}
  }
  return merged;
}

export function subscribeMusicStageState(cb: (state: MusicStageState) => void): () => void {
  let off = false;
  let unlisten: UnlistenFn | null = null;
  let lastSig = '';
  let lastAt = 0;

  const deliver = (st: MusicStageState) => {
    if (off) return;
    const sig = JSON.stringify(st);
    const now = Date.now();
    if (sig === lastSig && now - lastAt < 80) return;
    lastSig = sig;
    lastAt = now;
    cb(st);
  };

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === null || ev.key === MUSIC_STAGE_STORAGE_KEY) deliver(loadMusicStageState());
  };
  const onCustom = (ev: Event) => {
    const d = (ev as CustomEvent<Partial<MusicStageState>>).detail;
    deliver(d ? normalizeMusicStageState(d, loadMusicStageState()) : loadMusicStageState());
  };

  const w = getWin();
  if (w && w.addEventListener) {
    w.addEventListener('storage', onStorage);
    w.addEventListener(MUSIC_STAGE_EVENT, onCustom);
  }
  if (w && '__TAURI_INTERNALS__' in w) {
    void listen<Partial<MusicStageState>>(MUSIC_STAGE_EVENT, (ev) => {
      if (off) return;
      const st = normalizeMusicStageState(ev.payload, loadMusicStageState());
      writeStore(st);
      deliver(st);
    }).then((fn) => (off ? fn() : (unlisten = fn))).catch(() => {});
  }

  return () => {
    off = true;
    if (w && w.removeEventListener) {
      w.removeEventListener('storage', onStorage);
      w.removeEventListener(MUSIC_STAGE_EVENT, onCustom);
    }
    if (unlisten) {
      try { unlisten(); } catch {}
      unlisten = null;
    }
  };
}
