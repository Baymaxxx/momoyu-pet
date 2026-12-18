import type { DjBeatStyle, MusicStageMode, MusicStageState, PianoSongId } from './deskMusicStageBridge';

export interface PianoStep {
  /** Primary melody pitch or chord (semitone number, C4 = 60, A4 = 69). */
  notes: readonly number[];
  /** Optional warm left-hand bass accompaniment pitch. */
  bass?: number;
  /** Relative sustain multiplier (default 1.0). */
  sustain?: number;
}

export interface PianoSongMeta {
  id: PianoSongId;
  title: string;
  composer: string;
  mood: string;
  keyLabel: string;
  steps: readonly PianoStep[];
}

export interface DjStyleMeta {
  id: DjBeatStyle;
  title: string;
  subtitle: string;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
  bassNotes: readonly number[];
  scratchEvery: number;
}

export interface MusicTriggerResult {
  mode: MusicStageMode;
  intensity: number;
  stepIndex: number;
  totalSteps: number;
  label: string;
  isScratch: boolean;
}

export interface MusicStageEngineOptions {
  state?: Partial<MusicStageState>;
  onBeat?: (intensity: number, mode: MusicStageMode) => void;
  audioContextFactory?: () => AudioContext | null;
}

export interface MusicStageKeyboardAnchor {
  cx: number;
  cy: number;
  width: number;
  height: number;
  tiltRad: number;
}

interface FloatingNoteParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  symbol: string;
  color: string;
  swayPhase: number;
  trail: Array<{ x: number; y: number }>;
}

interface PressedKeyVisual {
  keyIndex: number;
  isBlack: boolean;
  pressedAt: number;
  strength: number;
}

const WHITE_SEMITONE_TO_INDEX: Readonly<Record<number, number>> = {
  0: 0,
  2: 1,
  4: 2,
  5: 3,
  7: 4,
  9: 5,
  11: 6,
};

const BLACK_SEMITONE_TO_SLOT: Readonly<Record<number, number>> = {
  1: 0,
  3: 1,
  6: 3,
  8: 4,
  10: 5,
};

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const PIANO_PARTICLE_COLORS = ['#f0a830', '#e88b5a', '#e36b7c', '#7ab896', '#6da8d6', '#d89b44'];
const NOTE_SYMBOLS = ['♪', '♫', '♩', '♬'];
const MAX_PARTICLES = 28;
const EQ_BAR_COUNT = 9;

function step(m: number | readonly number[], bass?: number, sustain?: number): PianoStep {
  return {
    notes: typeof m === 'number' ? [m] : m,
    bass,
    sustain,
  };
}

/**
 * 4 complete expressive classical & lyrical melodies (64-68 steps each)
 * with left-hand harmonic bass accompaniment on phrase anchors.
 */
export const PIANO_SONGS: Readonly<Record<PianoSongId, PianoSongMeta>> = {
  canon: {
    id: 'canon',
    title: '卡农',
    composer: '帕赫贝尔',
    mood: '清澈流淌',
    keyLabel: 'D 大调',
    steps: [
      // Section A: iconic descending lyrical theme (8)
      step(78, 50, 1.25), step(76, 45, 1.15), step(74, 47, 1.25), step(73, 42, 1.15),
      step(71, 43, 1.25), step(69, 50, 1.15), step(71, 43, 1.2), step(73, 45, 1.2),
      // Section B: crystalline arpeggio lift (16)
      step(74, 50), step(78), step(81, 45), step(79),
      step(78, 47), step(74), step(78, 42), step(76),
      step(74, 43), step(71), step(74, 50), step(81),
      step(79, 43), step(83), step(81, 45), step(79),
      // Section C: flowing cascade climax (32)
      step(78, 50, 0.9), step(74, undefined, 0.85), step(76, undefined, 0.85), step(78, undefined, 0.9),
      step(76, 45, 0.9), step(73, undefined, 0.85), step(74, undefined, 0.85), step(76, undefined, 0.9),
      step(74, 47, 0.9), step(71, undefined, 0.85), step(73, undefined, 0.85), step(74, undefined, 0.9),
      step(73, 42, 0.9), step(69, undefined, 0.85), step(71, undefined, 0.85), step(73, undefined, 0.9),
      step(71, 43, 0.9), step(74, undefined, 0.85), step(73, undefined, 0.85), step(71, undefined, 0.9),
      step(69, 50, 0.9), step(67, undefined, 0.85), step(66, undefined, 0.85), step(67, undefined, 0.9),
      step(71, 43, 0.9), step(74, undefined, 0.85), step(79, undefined, 0.9), step(78, undefined, 0.9),
      step(76, 45, 0.95), step(81, undefined, 0.9), step(79, undefined, 0.9), step(76, undefined, 0.95),
      // Section D: warm harmonic resolution (8)
      step(78, 50, 1.15), step(81), step(79, 43, 1.1), step(78),
      step(76, 45, 1.15), step(73), step(76, 45, 1.1), step([74, 66], 50, 1.45),
    ],
  },
  'fur-elise': {
    id: 'fur-elise',
    title: '致爱丽丝',
    composer: '贝多芬',
    mood: '灵动俏皮',
    keyLabel: 'a 小调',
    steps: [
      // Motif 1 (18)
      step(76, undefined, 0.82), step(75, undefined, 0.82), step(76, undefined, 0.82),
      step(75, undefined, 0.82), step(76, undefined, 0.85), step(71, undefined, 0.85),
      step(74, undefined, 0.85), step(72, undefined, 0.85), step(69, 45, 1.2),
      step(60, 52, 0.9), step(64, undefined, 0.9), step(69, undefined, 0.95),
      step(71, 40, 1.2), step(64, 52, 0.9), step(68, undefined, 0.9),
      step(71, undefined, 0.95), step(72, 45, 1.2), step(64, undefined, 0.9),
      // Motif 2 with cadence (17)
      step(76, undefined, 0.82), step(75, undefined, 0.82), step(76, undefined, 0.82),
      step(75, undefined, 0.82), step(76, undefined, 0.85), step(71, undefined, 0.85),
      step(74, undefined, 0.85), step(72, undefined, 0.85), step(69, 45, 1.2),
      step(60, 52, 0.9), step(64, undefined, 0.9), step(69, undefined, 0.95),
      step(71, 40, 1.2), step(64, 52, 0.9), step(72, undefined, 0.95),
      step(71, undefined, 0.95), step(69, 45, 1.3),
      // Section B bright C-major lift (18)
      step(71, undefined, 0.9), step(72, undefined, 0.9), step(74, undefined, 0.95),
      step(76, 48, 1.2), step(67, undefined, 0.85), step(77, undefined, 0.95),
      step(76, undefined, 0.9), step(74, 43, 1.15), step(65, undefined, 0.85),
      step(76, undefined, 0.95), step(74, undefined, 0.9), step(72, 45, 1.15),
      step(64, undefined, 0.85), step(74, undefined, 0.95), step(72, undefined, 0.9),
      step(71, 40, 1.15), step(64, undefined, 0.85), step(76, undefined, 0.95),
      // Return coda (12)
      step(76, undefined, 0.82), step(75, undefined, 0.82), step(76, undefined, 0.82),
      step(75, undefined, 0.82), step(76, undefined, 0.85), step(71, undefined, 0.85),
      step(74, undefined, 0.85), step(72, undefined, 0.85), step(69, 45, 1.25),
      step(60, 52, 0.95), step(64, undefined, 0.95), step([69, 64], 45, 1.45),
    ],
  },
  mariage: {
    id: 'mariage',
    title: '梦中的婚礼',
    composer: '理查德·克莱德曼',
    mood: '浪漫梦幻',
    keyLabel: 'g 小调',
    steps: [
      // Section A1 flowing arpeggios (20)
      step(74, 43, 1.05), step(79), step(81), step(82, 55, 1.2), step(81), step(79),
      step(81, 48, 1.15), step(82), step(81), step(79),
      step(77, 41, 1.15), step(79), step(77), step(75),
      step(74, 46, 1.15), step(75), step(74), step(72),
      step(70, 39, 1.2), step(74),
      // Section A2 lyrical swell (16)
      step(72, 48, 1.1), step(74), step(75), step(77, 41, 1.2), step(75), step(74),
      step(72, 38, 1.1), step(70), step(69), step(74),
      step(67, 43, 1.15), step(70), step(74), step(79), step(81), step(82, 55, 1.2),
      // Section B iconic repeated high cadence (24)
      step(82, 43, 0.9), step(81, undefined, 0.85), step(82, undefined, 0.9),
      step(81, undefined, 0.85), step(82, undefined, 1.0), step(74, undefined, 0.95),
      step(72, 48, 0.95), step(70, undefined, 0.9), step(72, undefined, 0.95), step(74, undefined, 1.05),
      step(81, 41, 0.9), step(79, undefined, 0.85), step(81, undefined, 0.9),
      step(79, undefined, 0.85), step(81, undefined, 1.0), step(72, undefined, 0.95),
      step(70, 46, 0.95), step(69, undefined, 0.9), step(70, undefined, 0.95), step(72, undefined, 1.05),
      step(79, 39, 1.05), step(77, undefined, 0.95), step(75, undefined, 0.95), step(74, 38, 1.2),
      // Section C tender resolution (8)
      step(72, 48, 1.05), step(75), step(74, 38, 1.1), step(66),
      step(67, 43, 1.1), step(70), step(74), step([79, 70], 43, 1.5),
    ],
  },
  'blue-porcelain': {
    id: 'blue-porcelain',
    title: '青花瓷',
    composer: '国风五声',
    mood: '温润烟雨',
    keyLabel: 'A 宫五声',
    steps: [
      // Verse 1 (16)
      step(76, 45, 1.05), step(76), step(73), step(71),
      step(73, 42, 1.1), step(71), step(69), step(71),
      step(73, 50, 1.1), step(76), step(78), step(76),
      step(73, 40, 1.15), step(71), step(69), step(71),
      // Verse 2 (16)
      step(76, 45, 1.05), step(76), step(73), step(71),
      step(73, 42, 1.1), step(76), step(78), step(76),
      step(73, 50, 1.1), step(71), step(69), step(71),
      step(73, 40, 1.15), step(71), step(69, 45, 1.25), step(69),
      // Chorus 1: sky-blue rain lyric (16)
      step(76, 45, 1.1), step(78), step(81, 45, 1.2), step(78),
      step(76, 40, 1.15), step(73), step(76), step(78),
      step(73, 42, 1.15), step(71), step(73), step(76),
      step(71, 50, 1.15), step(69), step(71), step(73),
      // Chorus 2: warm ending (16)
      step(76, 45, 1.1), step(78), step(81, 45, 1.25), step(78),
      step(76, 40, 1.15), step(73), step(71), step(69),
      step(71, 50, 1.1), step(73), step(76), step(73),
      step(71, 40, 1.15), step(69), step(69, 45, 1.15), step([73, 69], 45, 1.5),
    ],
  },
};

export const PIANO_SONG_LIST: readonly PianoSongMeta[] = [
  PIANO_SONGS.canon,
  PIANO_SONGS['fur-elise'],
  PIANO_SONGS.mariage,
  PIANO_SONGS['blue-porcelain'],
];

export const DJ_STYLES: Readonly<Record<DjBeatStyle, DjStyleMeta>> = {
  cyber: {
    id: 'cyber',
    title: '霓虹夜店',
    subtitle: '电子贝斯 + 炫彩搓碟',
    primaryColor: '#3de0ff',
    secondaryColor: '#ff4fa3',
    glowColor: '#8d6cff',
    bassNotes: [40, 40, 43, 45, 40, 47, 45, 43, 38, 38, 40, 43, 45, 43, 40, 38],
    scratchEvery: 6,
  },
  disco: {
    id: 'disco',
    title: '复古迪斯科',
    subtitle: '跳跃放克 + 亮晶节拍',
    primaryColor: '#ffbe3d',
    secondaryColor: '#ff5d8f',
    glowColor: '#b96cff',
    bassNotes: [45, 57, 45, 55, 48, 60, 48, 57, 43, 55, 43, 53, 45, 57, 47, 59],
    scratchEvery: 8,
  },
  lofi: {
    id: 'lofi',
    title: '深夜 Lo-Fi',
    subtitle: '暖胶黑胶 + 慵懒电钢',
    primaryColor: '#7be0b4',
    secondaryColor: '#f3b267',
    glowColor: '#8ca9f0',
    bassNotes: [45, 52, 48, 55, 41, 48, 43, 50, 45, 52, 48, 55, 43, 50, 41, 48],
    scratchEvery: 10,
  },
};

export const DJ_STYLE_LIST: readonly DjStyleMeta[] = [
  DJ_STYLES.cyber,
  DJ_STYLES.disco,
  DJ_STYLES.lofi,
];

export function noteToFrequency(pitch: number): number {
  return 440 * Math.pow(2, (pitch - 69) / 12);
}

export function formatPitchLabel(pitch: number): string {
  const safe = Math.round(pitch);
  const idx = ((safe % 12) + 12) % 12;
  const octave = Math.floor(safe / 12) - 1;
  return `${NOTE_NAMES[idx]}${octave}`;
}

/** Safari 13-15 safe rounded rectangle path using arcTo (never calls ctx.roundRect). */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function mapPitchToKeyboardSlot(pitch: number): { keyIndex: number; isBlack: boolean } {
  // Map into a 2-octave keyboard spanning C4(60) .. B5(83)
  let p = Math.round(pitch);
  while (p < 60) p += 12;
  while (p > 83) p -= 12;
  const rel = p - 60;
  const octave = Math.floor(rel / 12);
  const semi = rel % 12;
  if (typeof WHITE_SEMITONE_TO_INDEX[semi] === 'number') {
    return { keyIndex: octave * 7 + WHITE_SEMITONE_TO_INDEX[semi], isBlack: false };
  }
  const slot = BLACK_SEMITONE_TO_SLOT[semi] ?? 0;
  return { keyIndex: octave * 7 + slot, isBlack: true };
}

function defaultAudioContextFactory(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Ctor = w.AudioContext || w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export class DeskMusicStageEngine {
  private state: MusicStageState;
  private onBeatCb: ((intensity: number, mode: MusicStageMode) => void) | null;
  private audioFactory: () => AudioContext | null;
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private disposed = false;

  private songCursor = 0;
  private djStep = 0;
  private lastNoteLabel = '';
  private lastDrawSec = 0;

  // Visual animation states
  private pressedKeys: PressedKeyVisual[] = [];
  private particles: FloatingNoteParticle[] = [];
  private eqBars: number[] = Array.from({ length: EQ_BAR_COUNT }, () => 0.12);
  private eqPeaks: number[] = Array.from({ length: EQ_BAR_COUNT }, () => 0.16);
  private leftDeckAngle = 0;
  private rightDeckAngle = 0;
  private deckSpinBoost = 0;
  private scratchFlash = 0;
  private beatPulse = 0;

  constructor(options: MusicStageEngineOptions = {}) {
    this.state = {
      active: Boolean(options.state?.active),
      mode: options.state?.mode === 'dj' ? 'dj' : 'piano',
      songId:
        options.state?.songId && PIANO_SONGS[options.state.songId]
          ? options.state.songId
          : 'canon',
      djBeatStyle:
        options.state?.djBeatStyle && DJ_STYLES[options.state.djBeatStyle]
          ? options.state.djBeatStyle
          : 'cyber',
      volume:
        typeof options.state?.volume === 'number' && Number.isFinite(options.state.volume)
          ? Math.max(0, Math.min(1, options.state.volume))
          : 0.58,
      updatedAt: options.state?.updatedAt ?? 0,
    };
    this.onBeatCb = options.onBeat || null;
    this.audioFactory = options.audioContextFactory || defaultAudioContextFactory;
  }

  public setOnBeat(cb: ((intensity: number, mode: MusicStageMode) => void) | null): void {
    this.onBeatCb = cb;
  }

  public getState(): MusicStageState {
    return { ...this.state };
  }

  public getProgress(): { stepIndex: number; totalSteps: number; lastNoteLabel: string } {
    if (this.state.mode === 'piano') {
      const song = PIANO_SONGS[this.state.songId] || PIANO_SONGS.canon;
      return {
        stepIndex: this.songCursor % song.steps.length,
        totalSteps: song.steps.length,
        lastNoteLabel: this.lastNoteLabel,
      };
    }
    return {
      stepIndex: this.djStep % 16,
      totalSteps: 16,
      lastNoteLabel: this.lastNoteLabel,
    };
  }

  public updateState(patch: Partial<MusicStageState>): void {
    const prevSong = this.state.songId;
    const prevMode = this.state.mode;
    if (typeof patch.active === 'boolean') this.state.active = patch.active;
    if (patch.mode === 'piano' || patch.mode === 'dj') this.state.mode = patch.mode;
    if (patch.songId && PIANO_SONGS[patch.songId]) this.state.songId = patch.songId;
    if (patch.djBeatStyle && DJ_STYLES[patch.djBeatStyle]) this.state.djBeatStyle = patch.djBeatStyle;
    if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
      this.state.volume = Math.max(0, Math.min(1, patch.volume));
    }
    if (typeof patch.updatedAt === 'number') this.state.updatedAt = patch.updatedAt;

    if (prevSong !== this.state.songId) {
      this.songCursor = 0;
    }
    if (prevMode !== this.state.mode) {
      this.pressedKeys = [];
      this.particles = [];
    }
    if (!this.state.active) {
      this.pressedKeys = [];
      this.particles = [];
    }
  }

  public resetSong(): void {
    this.songCursor = 0;
    this.djStep = 0;
    this.lastNoteLabel = '';
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.disposed) return null;
    if (!this.ctx || (this.ctx.state as string) === 'closed') {
      this.ctx = this.audioFactory();
      this.noiseBuffer = null;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        void this.ctx.resume().catch(() => {});
      } catch {}
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    if (this.noiseBuffer) return this.noiseBuffer;
    if (typeof ctx.createBuffer !== 'function') return null;
    try {
      const length = Math.max(1024, Math.floor(ctx.sampleRate * 0.25));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Deterministic lightweight LCG noise so tests stay reproducible
      let seed = 0x51a7f32d;
      for (let i = 0; i < length; i += 1) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = (seed / 0xffffffff) * 2 - 1;
      }
      this.noiseBuffer = buffer;
      return buffer;
    } catch {
      return null;
    }
  }

  private getEffectiveGain(muted: boolean): number {
    if (muted || this.state.volume <= 0.005) return 0;
    // Gentle soft-loudness ceiling so typing stays pleasant over long sessions
    return Math.min(0.32, this.state.volume * 0.3);
  }

  private playPianoVoice(
    ctx: AudioContext,
    pitch: number,
    gainScale: number,
    sustainMul: number,
    startOffset = 0,
  ): void {
    const now = ctx.currentTime + startOffset;
    const freq = noteToFrequency(pitch);
    const duration = Math.max(0.45, Math.min(1.65, 1.1 * sustainMul));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const brightCut = Math.min(4800, Math.max(1200, freq * 5.8));
    const warmCut = Math.min(1850, Math.max(520, freq * 2.2));
    filter.frequency.setValueAtTime(brightCut, now);
    filter.frequency.exponentialRampToValueAtTime(warmCut, now + 0.19);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.001, gainScale), now + 0.008);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0008, gainScale * 0.42), now + 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.55);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 3, now);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.11, now);
    g3.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.25);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    osc3.connect(g3);
    g3.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);

    const cleanup = () => {
      try { osc1.disconnect(); } catch {}
      try { osc2.disconnect(); } catch {}
      try { osc3.disconnect(); } catch {}
      try { g2.disconnect(); } catch {}
      try { g3.disconnect(); } catch {}
      try { filter.disconnect(); } catch {}
      try { env.disconnect(); } catch {}
    };

    let endedCount = 0;
    const onVoiceEnd = () => {
      endedCount += 1;
      if (endedCount >= 3) cleanup();
    };
    osc1.onended = onVoiceEnd;
    osc2.onended = onVoiceEnd;
    osc3.onended = onVoiceEnd;

    const stopAt = now + duration + 0.03;
    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  }

  private playDjKick(ctx: AudioContext, gain: number, punchy: boolean): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(punchy ? 156 : 122, now);
    osc.frequency.exponentialRampToValueAtTime(punchy ? 44 : 48, now + 0.095);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.001, gain * 1.18), now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    osc.connect(env);
    env.connect(ctx.destination);
    osc.onended = () => {
      try { osc.disconnect(); } catch {}
      try { env.disconnect(); } catch {}
    };
    osc.start(now);
    osc.stop(now + 0.21);
  }

  private playDjSnare(ctx: AudioContext, gain: number, lofi: boolean): void {
    const now = ctx.currentTime;
    const noise = this.getNoiseBuffer(ctx);
    if (noise && typeof ctx.createBufferSource === 'function') {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(lofi ? 1550 : 2400, now);
      bp.Q.setValueAtTime(1.1, now);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(Math.max(0.001, gain * 0.62), now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      src.connect(bp);
      bp.connect(env);
      env.connect(ctx.destination);
      src.onended = () => {
        try { src.disconnect(); } catch {}
        try { bp.disconnect(); } catch {}
        try { env.disconnect(); } catch {}
      };
      src.start(now);
      src.stop(now + 0.15);
    }

    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(lofi ? 175 : 210, now);
    body.frequency.exponentialRampToValueAtTime(110, now + 0.075);
    bodyEnv.gain.setValueAtTime(Math.max(0.001, gain * 0.48), now);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    body.connect(bodyEnv);
    bodyEnv.connect(ctx.destination);
    body.onended = () => {
      try { body.disconnect(); } catch {}
      try { bodyEnv.disconnect(); } catch {}
    };
    body.start(now);
    body.stop(now + 0.11);
  }

  private playDjHiHat(ctx: AudioContext, gain: number, open: boolean): void {
    const noise = this.getNoiseBuffer(ctx);
    if (!noise || typeof ctx.createBufferSource !== 'function') return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6400, now);
    const env = ctx.createGain();
    const len = open ? 0.085 : 0.042;
    env.gain.setValueAtTime(Math.max(0.001, gain * 0.28), now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + len);

    src.connect(hp);
    hp.connect(env);
    env.connect(ctx.destination);
    src.onended = () => {
      try { src.disconnect(); } catch {}
      try { hp.disconnect(); } catch {}
      try { env.disconnect(); } catch {}
    };
    src.start(now);
    src.stop(now + len + 0.01);
  }

  private playDjBass(ctx: AudioContext, pitch: number, gain: number, style: DjBeatStyle): void {
    const now = ctx.currentTime;
    const freq = noteToFrequency(pitch);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = style === 'cyber' ? 'sawtooth' : style === 'disco' ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(style === 'cyber' ? 4.2 : 1.8, now);
    const startCut = style === 'lofi' ? 920 : 1450;
    filter.frequency.setValueAtTime(startCut, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.21);

    const dur = style === 'lofi' ? 0.34 : 0.24;
    const peak = Math.max(0.001, gain * (style === 'cyber' ? 0.42 : 0.36));
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(filter);
    filter.connect(env);
    env.connect(ctx.destination);
    osc.onended = () => {
      try { osc.disconnect(); } catch {}
      try { filter.disconnect(); } catch {}
      try { env.disconnect(); } catch {}
    };
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playVinylScratch(ctx: AudioContext, gain: number): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.13);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.185);

    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + 0.08);
    bp.frequency.exponentialRampToValueAtTime(950, now + 0.19);
    bp.Q.setValueAtTime(3.2, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.001, gain * 0.36), now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

    osc.connect(bp);
    bp.connect(env);
    env.connect(ctx.destination);
    osc.onended = () => {
      try { osc.disconnect(); } catch {}
      try { bp.disconnect(); } catch {}
      try { env.disconnect(); } catch {}
    };
    osc.start(now);
    osc.stop(now + 0.22);
  }

  private spawnParticles(originXFrac: number, colors: readonly string[], count: number): void {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const jitter = (Math.random() - 0.5) * 0.08;
      this.particles.push({
        x: Math.max(0.12, Math.min(0.88, originXFrac + jitter)),
        y: 0.78,
        vx: (Math.random() - 0.5) * 0.08,
        vy: -(0.16 + Math.random() * 0.12),
        age: 0,
        life: 0.95 + Math.random() * 0.55,
        size: 13 + Math.random() * 6,
        symbol: NOTE_SYMBOLS[Math.floor(Math.random() * NOTE_SYMBOLS.length)],
        color: colors[Math.floor(Math.random() * colors.length)],
        swayPhase: Math.random() * Math.PI * 2,
        trail: [],
      });
    }
  }

  /**
   * Triggered on every key press (or panel preview button click).
   * Smoothly advances one step in the active classical piece or DJ groove.
   */
  public triggerKey(opts: { muted?: boolean; previewKeyIndex?: number } = {}): MusicTriggerResult {
    const muted = Boolean(opts.muted);
    const gain = this.getEffectiveGain(muted);
    const nowSec = typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000;

    if (this.state.mode === 'piano') {
      const song = PIANO_SONGS[this.state.songId] || PIANO_SONGS.canon;
      const idx = this.songCursor % song.steps.length;
      const stepData = song.steps[idx];
      this.songCursor = (idx + 1) % song.steps.length;

      if (gain > 0) {
        const ctx = this.ensureAudioContext();
        if (ctx) {
          const perNoteGain = gain / Math.sqrt(Math.max(1, stepData.notes.length));
          const sustain = stepData.sustain ?? 1.0;
          stepData.notes.forEach((pitch, noteIdx) => {
            this.playPianoVoice(ctx, pitch, perNoteGain, sustain, noteIdx * 0.014);
          });
          if (typeof stepData.bass === 'number') {
            this.playPianoVoice(ctx, stepData.bass, gain * 0.36, Math.max(1.2, sustain * 1.15), 0);
          }
        }
      }

      const mainPitch = stepData.notes[0];
      const mapped = mapPitchToKeyboardSlot(mainPitch);
      this.pressedKeys.push({
        keyIndex: mapped.keyIndex,
        isBlack: mapped.isBlack,
        pressedAt: nowSec,
        strength: 1,
      });
      if (this.pressedKeys.length > 10) {
        this.pressedKeys.shift();
      }
      const xFrac = 0.2 + (mapped.keyIndex / 13) * 0.6;
      this.spawnParticles(xFrac, PIANO_PARTICLE_COLORS, stepData.notes.length > 1 ? 2 : 1);
      this.beatPulse = Math.min(1, this.beatPulse + 0.55);
      this.lastNoteLabel = formatPitchLabel(mainPitch);

      const intensity = typeof stepData.bass === 'number' ? 0.78 : 0.54;
      if (this.onBeatCb) this.onBeatCb(intensity, 'piano');

      return {
        mode: 'piano',
        intensity,
        stepIndex: idx,
        totalSteps: song.steps.length,
        label: this.lastNoteLabel,
        isScratch: false,
      };
    }

    // Party Time DJ mode
    const style = DJ_STYLES[this.state.djBeatStyle] || DJ_STYLES.cyber;
    const stepIdx = this.djStep % 16;
    this.djStep += 1;

    const isKick = stepIdx % 4 === 0 || (style.id === 'disco' && stepIdx % 4 === 2);
    const isSnare = stepIdx % 4 === 2;
    const isScratch = this.djStep > 0 && this.djStep % style.scratchEvery === 0;
    const bassPitch = style.bassNotes[stepIdx % style.bassNotes.length];

    if (gain > 0) {
      const ctx = this.ensureAudioContext();
      if (ctx) {
        if (isKick) this.playDjKick(ctx, gain, style.id !== 'lofi');
        if (isSnare) this.playDjSnare(ctx, gain, style.id === 'lofi');
        this.playDjHiHat(ctx, gain, stepIdx % 2 === 1);
        this.playDjBass(ctx, bassPitch, gain, style.id);
        if (isScratch) this.playVinylScratch(ctx, gain);
      }
    }

    this.deckSpinBoost = Math.min(9.5, this.deckSpinBoost + (isScratch ? 4.4 : 2.6));
    if (isScratch) {
      this.scratchFlash = 1.0;
    }
    for (let i = 0; i < EQ_BAR_COUNT; i += 1) {
      const centerWeight = 1 - Math.abs(i - (EQ_BAR_COUNT - 1) / 2) / (EQ_BAR_COUNT * 0.65);
      const bump = (isKick ? 0.75 : isSnare ? 0.65 : 0.45) * (0.45 + centerWeight * 0.65);
      const nextVal = Math.min(1, Math.max(this.eqBars[i], bump * (0.75 + Math.random() * 0.35)));
      this.eqBars[i] = nextVal;
      if (nextVal > this.eqPeaks[i]) this.eqPeaks[i] = nextVal;
    }

    const djColors = [style.primaryColor, style.secondaryColor, style.glowColor, '#fff099'];
    const originX = stepIdx % 2 === 0 ? 0.32 : 0.68;
    this.spawnParticles(originX, djColors, isScratch ? 3 : 2);
    this.beatPulse = Math.min(1, this.beatPulse + (isKick || isScratch ? 0.9 : 0.62));
    this.lastNoteLabel = isScratch ? '搓碟 Scratch!' : isKick ? 'Kick · Bass' : isSnare ? 'Snare · Groove' : 'Hi-Hat';

    const intensity = isScratch ? 1.0 : isKick ? 0.88 : 0.68;
    if (this.onBeatCb) this.onBeatCb(intensity, 'dj');

    return {
      mode: 'dj',
      intensity,
      stepIndex: stepIdx,
      totalSteps: 16,
      label: this.lastNoteLabel,
      isScratch,
    };
  }

  /**
   * Renders the refined 2D Piano Concert keyboard or Party Time DJ dual-turntable overlay
   * directly onto the desktop pet canvas in logical coordinates (w × h).
   */
  public drawOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    nowSec: number,
    anchor?: MusicStageKeyboardAnchor | null,
  ): void {
    if (!this.state.active || w <= 0 || h <= 0) return;

    const dt = this.lastDrawSec > 0
      ? Math.max(0.001, Math.min(0.06, nowSec - this.lastDrawSec))
      : 0.016;
    this.lastDrawSec = nowSec;

    this.beatPulse = Math.max(0, this.beatPulse - dt * 2.4);
    this.scratchFlash = Math.max(0, this.scratchFlash - dt * 3.1);

    // Advance floating musical particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > 6) p.trail.shift();
      p.x += (p.vx + Math.sin(p.age * 5.2 + p.swayPhase) * 0.035) * dt;
      p.y += p.vy * dt;
      p.vy *= 0.992;
    }

    // Expire old pressed keys
    for (let i = this.pressedKeys.length - 1; i >= 0; i -= 1) {
      const k = this.pressedKeys[i];
      const elapsed = nowSec - k.pressedAt;
      if (elapsed > 0.42) {
        this.pressedKeys.splice(i, 1);
      } else {
        k.strength = Math.max(0, 1 - elapsed / 0.42);
      }
    }

    if (this.state.mode === 'piano') {
      this.drawPianoStage(ctx, w, h, nowSec, anchor);
    } else {
      this.drawDjStage(ctx, w, h, nowSec, dt, anchor);
    }

    this.drawFloatingParticles(ctx, w, h);
  }

  private drawPianoStage(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    _nowSec: number,
    anchor?: MusicStageKeyboardAnchor | null,
  ): void {
    const validAnchor =
      anchor &&
      Number.isFinite(anchor.cx) &&
      Number.isFinite(anchor.cy) &&
      anchor.width > 40 &&
      anchor.height > 20;
    const kbW = validAnchor ? anchor.width * 1.11 : Math.min(w * 0.72, 308);
    const kbH = validAnchor ? Math.max(anchor.height * 1.16, 62) : Math.min(h * 0.165, 72);
    const cx = validAnchor ? anchor.cx : w * 0.51;
    const cy = validAnchor ? anchor.cy + 1 : h * 0.805;
    const tiltRad = validAnchor ? anchor.tiltRad : (2.4 * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);

    // Warm walnut piano frame + subtle ambient shadow
    ctx.save();
    ctx.fillStyle = 'rgba(42, 28, 18, 0.24)';
    roundedRectPath(ctx, -kbW / 2 - 4, -kbH / 2 + 4, kbW + 8, kbH + 6, 11);
    ctx.fill();

    const frameGrad = ctx.createLinearGradient(0, -kbH / 2 - 5, 0, kbH / 2 + 4);
    frameGrad.addColorStop(0, '#4f3828');
    frameGrad.addColorStop(0.5, '#3b291d');
    frameGrad.addColorStop(1, '#2a1c14');
    ctx.fillStyle = frameGrad;
    roundedRectPath(ctx, -kbW / 2 - 6, -kbH / 2 - 6, kbW + 12, kbH + 11, 10);
    ctx.fill();

    // Fine warm brass accent line along top edge
    ctx.fillStyle = '#e5b869';
    ctx.fillRect(-kbW / 2 + 4, -kbH / 2 - 3.5, kbW - 8, 2.2);
    ctx.restore();

    const whiteCount = 14;
    const keyGap = 1.4;
    const whiteW = (kbW - keyGap * (whiteCount - 1)) / whiteCount;
    const whiteH = kbH - 3;

    const getPress = (index: number, isBlack: boolean): number => {
      let best = 0;
      for (let i = 0; i < this.pressedKeys.length; i += 1) {
        const k = this.pressedKeys[i];
        if (k.keyIndex === index && k.isBlack === isBlack && k.strength > best) {
          best = k.strength;
        }
      }
      return best;
    };

    // Draw 14 ivory white keys
    for (let i = 0; i < whiteCount; i += 1) {
      const press = getPress(i, false);
      const kx = -kbW / 2 + i * (whiteW + keyGap);
      const ky = -kbH / 2 + 1 + press * 2.8;
      const kh = whiteH - press * 1.4;

      const wg = ctx.createLinearGradient(kx, ky, kx, ky + kh);
      if (press > 0.08) {
        wg.addColorStop(0, '#fff4cf');
        wg.addColorStop(0.65, '#ffd77b');
        wg.addColorStop(1, '#f0b650');
      } else {
        wg.addColorStop(0, '#fffdf8');
        wg.addColorStop(0.84, '#f5eee2');
        wg.addColorStop(1, '#ded2c0');
      }
      ctx.fillStyle = wg;
      roundedRectPath(ctx, kx, ky, whiteW, kh, 3.2);
      ctx.fill();

      ctx.strokeStyle = press > 0.08 ? 'rgba(217, 148, 38, 0.85)' : 'rgba(92, 68, 48, 0.25)';
      ctx.lineWidth = press > 0.08 ? 1.2 : 0.8;
      ctx.stroke();

      if (press > 0.08) {
        ctx.save();
        ctx.fillStyle = `rgba(255, 212, 108, ${(press * 0.45).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(kx + whiteW * 0.5, ky + kh * 0.72, whiteW * 0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Draw ebony black keys (slots 0,1,3,4,5 in each octave)
    const blackOffsets = [0, 1, 3, 4, 5];
    const blackW = whiteW * 0.64;
    const blackH = whiteH * 0.58;
    for (let oct = 0; oct < 2; oct += 1) {
      for (let b = 0; b < blackOffsets.length; b += 1) {
        const slot = oct * 7 + blackOffsets[b];
        const press = getPress(slot, true);
        const bx = -kbW / 2 + (slot + 1) * (whiteW + keyGap) - keyGap * 0.5 - blackW * 0.5;
        const by = -kbH / 2 + 1 + press * 2.2;

        const bg = ctx.createLinearGradient(bx, by, bx, by + blackH);
        if (press > 0.08) {
          bg.addColorStop(0, '#7c5c30');
          bg.addColorStop(0.55, '#c98e32');
          bg.addColorStop(1, '#f4c668');
        } else {
          bg.addColorStop(0, '#443a34');
          bg.addColorStop(0.75, '#251f1c');
          bg.addColorStop(1, '#181311');
        }
        ctx.fillStyle = bg;
        roundedRectPath(ctx, bx, by, blackW, blackH, 2.4);
        ctx.fill();

        // Top ebony gloss
        ctx.fillStyle = press > 0.08 ? 'rgba(255, 236, 178, 0.55)' : 'rgba(255, 255, 255, 0.18)';
        roundedRectPath(ctx, bx + 1.5, by + 1.5, blackW - 3, blackH * 0.28, 1.4);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawDjStage(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    nowSec: number,
    dt: number,
    anchor?: MusicStageKeyboardAnchor | null,
  ): void {
    const style = DJ_STYLES[this.state.djBeatStyle] || DJ_STYLES.cyber;
    const baseSpeed = 1.15;
    this.deckSpinBoost = Math.max(0, this.deckSpinBoost - dt * 5.2);
    const omega = baseSpeed + this.deckSpinBoost;
    const scratchDir = this.scratchFlash > 0.45 ? -1.7 : 1;
    this.leftDeckAngle += omega * scratchDir * dt;
    this.rightDeckAngle -= omega * 0.92 * dt;

    for (let i = 0; i < EQ_BAR_COUNT; i += 1) {
      const idleWave = 0.1 + 0.06 * Math.sin(nowSec * 3.8 + i * 0.7);
      this.eqBars[i] = Math.max(idleWave, this.eqBars[i] - dt * 1.9);
      this.eqPeaks[i] = Math.max(this.eqBars[i], this.eqPeaks[i] - dt * 0.75);
    }

    const validAnchor =
      anchor &&
      Number.isFinite(anchor.cx) &&
      Number.isFinite(anchor.cy) &&
      anchor.width > 40 &&
      anchor.height > 20;
    const deckW = validAnchor ? anchor.width * 1.15 : Math.min(w * 0.76, 326);
    const deckH = validAnchor ? Math.max(anchor.height * 1.24, 76) : Math.min(h * 0.19, 84);
    const cx = validAnchor ? anchor.cx : w * 0.51;
    const cy = validAnchor ? anchor.cy + 1 : h * 0.805;
    const tiltRad = validAnchor ? anchor.tiltRad : (2.2 * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);

    // Console glow aura
    ctx.save();
    ctx.globalAlpha = 0.22 + this.beatPulse * 0.26;
    ctx.fillStyle = style.glowColor;
    roundedRectPath(ctx, -deckW / 2 - 6, -deckH / 2 - 4, deckW + 12, deckH + 10, 15);
    ctx.fill();
    ctx.restore();

    // Matte dark DJ controller deck
    const deckGrad = ctx.createLinearGradient(0, -deckH / 2, 0, deckH / 2);
    deckGrad.addColorStop(0, '#272436');
    deckGrad.addColorStop(0.55, '#191726');
    deckGrad.addColorStop(1, '#11101a');
    ctx.fillStyle = deckGrad;
    roundedRectPath(ctx, -deckW / 2, -deckH / 2, deckW, deckH, 12);
    ctx.fill();

    ctx.strokeStyle = this.scratchFlash > 0.15 ? style.secondaryColor : style.primaryColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Dual vinyl turntables (left & right)
    const platterR = Math.min(deckH * 0.42, deckW * 0.165);
    const drawPlatter = (px: number, angle: number, accent: string) => {
      ctx.save();
      ctx.translate(px, 0);

      // Outer neon ring
      ctx.beginPath();
      ctx.arc(0, 0, platterR + 2.4, 0, Math.PI * 2);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.1;
      ctx.stroke();

      // Vinyl disc
      ctx.beginPath();
      ctx.arc(0, 0, platterR, 0, Math.PI * 2);
      ctx.fillStyle = '#0e0e14';
      ctx.fill();

      // Concentric vinyl grooves
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 0.85;
      for (let g = 0.48; g <= 0.86; g += 0.18) {
        ctx.beginPath();
        ctx.arc(0, 0, platterR * g, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Rotating sheen arcs
      ctx.rotate(angle);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, platterR * 0.72, -0.45, 0.55);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, platterR * 0.52, Math.PI - 0.35, Math.PI + 0.45);
      ctx.stroke();

      // Center record label
      ctx.beginPath();
      ctx.arc(0, 0, platterR * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, platterR * 0.09, 0, Math.PI * 2);
      ctx.fillStyle = '#151520';
      ctx.fill();

      ctx.restore();
    };

    const platterOffset = deckW * 0.325;
    drawPlatter(-platterOffset, this.leftDeckAngle, style.primaryColor);
    drawPlatter(platterOffset, this.rightDeckAngle, style.secondaryColor);

    // Center live EQ spectrum bars
    const eqW = deckW * 0.34;
    const eqH = deckH * 0.62;
    const barGap = 2.6;
    const barW = (eqW - barGap * (EQ_BAR_COUNT - 1)) / EQ_BAR_COUNT;
    const eqLeft = -eqW / 2;
    const eqBottom = eqH * 0.5;

    for (let i = 0; i < EQ_BAR_COUNT; i += 1) {
      const level = this.eqBars[i];
      const bh = Math.max(3, level * eqH);
      const bx = eqLeft + i * (barW + barGap);
      const by = eqBottom - bh;

      const bg = ctx.createLinearGradient(bx, eqBottom, bx, eqBottom - eqH);
      bg.addColorStop(0, style.primaryColor);
      bg.addColorStop(0.55, style.glowColor);
      bg.addColorStop(1, style.secondaryColor);
      ctx.fillStyle = bg;
      roundedRectPath(ctx, bx, by, barW, bh, 2);
      ctx.fill();

      // Peak floating cap
      const peakY = eqBottom - Math.max(4, this.eqPeaks[i] * eqH) - 2.4;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, peakY, barW, 1.8);
    }

    // Center crossfader slider at bottom
    const faderW = eqW * 0.68;
    const faderY = deckH * 0.36;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    roundedRectPath(ctx, -faderW / 2, faderY, faderW, 3, 1.5);
    ctx.fill();
    const faderX = Math.sin(nowSec * 2.5 + this.djStep * 0.7) * (faderW * 0.34);
    ctx.fillStyle = style.primaryColor;
    roundedRectPath(ctx, faderX - 5, faderY - 3, 10, 9, 2.5);
    ctx.fill();

    ctx.restore();
  }

  private drawFloatingParticles(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
  ): void {
    if (this.particles.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      const t = Math.max(0, Math.min(1, p.age / p.life));
      const alpha = t < 0.15 ? t / 0.15 : Math.max(0, 1 - (t - 0.15) / 0.85);
      const px = p.x * w;
      const py = p.y * h;

      // Soft glowing tail trail
      if (p.trail.length >= 2) {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = alpha * 0.32;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x * w, p.trail[0].y * h);
        for (let k = 1; k < p.trail.length; k += 1) {
          ctx.lineTo(p.trail[k].x * w, p.trail[k].y * h);
        }
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();
      }

      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.font = `700 ${Math.round(p.size)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(p.symbol, px, py);
    }
    ctx.restore();
  }

  public dispose(): void {
    this.disposed = true;
    this.pressedKeys = [];
    this.particles = [];
    this.noiseBuffer = null;
    this.onBeatCb = null;
    this.eqBars = Array.from({ length: EQ_BAR_COUNT }, () => 0);
    this.eqPeaks = Array.from({ length: EQ_BAR_COUNT }, () => 0);
    const activeCtx = this.ctx;
    this.ctx = null;
    if (activeCtx && (activeCtx.state as string) !== 'closed') {
      try {
        void activeCtx.close().catch(() => {});
      } catch {}
    }
  }
}

export function createDeskMusicStageEngine(
  options?: MusicStageEngineOptions,
): DeskMusicStageEngine {
  return new DeskMusicStageEngine(options);
}
