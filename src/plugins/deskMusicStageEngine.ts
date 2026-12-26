import type { DjBeatStyle, MusicStageMode, MusicStageState, PianoSongId } from './deskMusicStageBridge';
import type {
  CustomDeskDeckContext,
  CustomDeskDeckHook,
  CustomDeskDeckPawTarget,
} from '../catEngine';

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
  /** Normalized horizontal slot on deck (-0.5..+0.5) so notes spawn cleanly right above the struck key or platter */
  deckU: number;
  /** Normalized vertical slot on deck (-0.5..+0.5) */
  deckV: number;
  /** World-space upward/sideways drift accumulated since spawn */
  driftX: number;
  driftY: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  symbol: string;
  color: string;
  swayPhase: number;
  /** Gentle tilt angle in radians */
  tilt: number;
}

interface PressedKeyVisual {
  keyIndex: number;
  isBlack: boolean;
  age: number;
  strength: number;
}

interface PianoDeckGeometry {
  deckW: number;
  deckH: number;
  halfH: number;
  topHalfW: number;
  botHalfW: number;
  keyTopY: number;
  keyBotY: number;
  keyTopHalfW: number;
  keyBotHalfW: number;
}

interface DjDeckGeometry {
  deckW: number;
  deckH: number;
  halfH: number;
  topHalfW: number;
  botHalfW: number;
  platterCenterX: number;
  platterCenterY: number;
  platterRx: number;
  platterRy: number;
}

interface DjDeckPalette {
  primary: string;
  secondary: string;
  glow: string;
  shellTop: string;
  shellMid: string;
  shellBot: string;
  frontTop: string;
  frontBot: string;
  bevelRim: string;
  woodSides: boolean;
  labelRing: string;
}

interface PianoKeySlot {
  keyIndex: number;
  isBlack: boolean;
}

interface PianoPawCue {
  keyIndex: number;
  isBlack: boolean;
  leftSlot: PianoKeySlot;
  rightSlot: PianoKeySlot;
  side: 'left' | 'right';
  seq: number;
}

interface DjPawCue {
  side: 'left' | 'right';
  isScratch: boolean;
  stepIdx: number;
  seq: number;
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
const PIANO_PARTICLE_COLORS = ['#f6cf78', '#f2ad72', '#f08b9a', '#9fd4b6', '#8ec2ea', '#fae3a7'];
const NOTE_SYMBOLS = ['♪', '♫', '♩', '♬'];
const MAX_PARTICLES = 16;
const EQ_BAR_COUNT = 7;

const DJ_DECK_PALETTES: Readonly<Record<DjBeatStyle, DjDeckPalette>> = {
  cyber: {
    primary: '#3de0ff',
    secondary: '#ff56a8',
    glow: '#7f78ff',
    shellTop: '#2c2b3e',
    shellMid: '#1d1c2b',
    shellBot: '#13121d',
    frontTop: '#1e1d2c',
    frontBot: '#0f0f17',
    bevelRim: 'rgba(216, 226, 250, 0.28)',
    woodSides: false,
    labelRing: 'rgba(235, 246, 255, 0.42)',
  },
  disco: {
    primary: '#f5be4f',
    secondary: '#ff6b8b',
    glow: '#c978ff',
    shellTop: '#362942',
    shellMid: '#241b2e',
    shellBot: '#17111f',
    frontTop: '#23192d',
    frontBot: '#120d19',
    bevelRim: 'rgba(255, 232, 190, 0.28)',
    woodSides: false,
    labelRing: 'rgba(255, 244, 218, 0.45)',
  },
  lofi: {
    primary: '#7fd4ae',
    secondary: '#e8a962',
    glow: '#88a8e8',
    shellTop: '#292d34',
    shellMid: '#1d2026',
    shellBot: '#14171c',
    frontTop: '#302017',
    frontBot: '#1a110c',
    bevelRim: 'rgba(248, 228, 196, 0.26)',
    woodSides: true,
    labelRing: 'rgba(252, 242, 222, 0.42)',
  },
};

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
    secondaryColor: '#ff56a8',
    glowColor: '#7f78ff',
    bassNotes: [40, 40, 43, 45, 40, 47, 45, 43, 38, 38, 40, 43, 45, 43, 40, 38],
    scratchEvery: 6,
  },
  disco: {
    id: 'disco',
    title: '复古迪斯科',
    subtitle: '跳跃放克 + 亮晶节拍',
    primaryColor: '#f5be4f',
    secondaryColor: '#ff6b8b',
    glowColor: '#c978ff',
    bassNotes: [45, 57, 45, 55, 48, 60, 48, 57, 43, 55, 43, 53, 45, 57, 47, 59],
    scratchEvery: 8,
  },
  lofi: {
    id: 'lofi',
    title: '深夜 Lo-Fi',
    subtitle: '暖胶黑胶 + 慵懒电钢',
    primaryColor: '#7fd4ae',
    secondaryColor: '#e8a962',
    glowColor: '#88a8e8',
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

/** Safari 13-15 & minimal mock canvas safe 2.5D rounded trapezoid path (uses quadraticCurveTo when available). */
function trapezoidDeckPath(
  ctx: CanvasRenderingContext2D,
  topHalfW: number,
  botHalfW: number,
  topY: number,
  botY: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, Math.abs(botY - topY) * 0.45, topHalfW * 0.35, botHalfW * 0.35));
  const hasQuad = typeof ctx.quadraticCurveTo === 'function';
  ctx.beginPath();
  ctx.moveTo(-topHalfW + rad, topY);
  ctx.lineTo(topHalfW - rad, topY);
  if (hasQuad) {
    ctx.quadraticCurveTo(topHalfW, topY, topHalfW + 0.8, topY + rad);
  } else {
    ctx.lineTo(topHalfW + 0.8, topY + rad);
  }
  ctx.lineTo(botHalfW, botY - rad);
  if (hasQuad) {
    ctx.quadraticCurveTo(botHalfW, botY, botHalfW - rad, botY);
  } else {
    ctx.lineTo(botHalfW - rad, botY);
  }
  ctx.lineTo(-botHalfW + rad, botY);
  if (hasQuad) {
    ctx.quadraticCurveTo(-botHalfW, botY, -botHalfW, botY - rad);
  } else {
    ctx.lineTo(-botHalfW, botY - rad);
  }
  ctx.lineTo(-topHalfW - 0.8, topY + rad);
  if (hasQuad) {
    ctx.quadraticCurveTo(-topHalfW, topY, -topHalfW + rad, topY);
  } else {
    ctx.lineTo(-topHalfW + rad, topY);
  }
  ctx.closePath();
}

/** Draws a 4-vertex perspective quad cleanly in Safari 13-15 & mock canvases. */
function quadPath(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
}

/** Draws an ellipse path using native ctx.ellipse when present, falling back to smooth polygon vertices for minimal test mocks. */
function ellipsePath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startAngle = 0,
  endAngle = Math.PI * 2,
  closed = true,
): void {
  ctx.beginPath();
  if (typeof ctx.ellipse === 'function') {
    ctx.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), 0, startAngle, endAngle);
  } else {
    const steps = 24;
    const span = endAngle - startAngle;
    for (let i = 0; i <= steps; i += 1) {
      const a = startAngle + (span * i) / steps;
      const px = cx + Math.cos(a) * rx;
      const py = cy + Math.sin(a) * ry;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  if (closed) ctx.closePath();
}

function drawQuadCurve(
  ctx: CanvasRenderingContext2D,
  cpx: number,
  cpy: number,
  x: number,
  y: number,
): void {
  if (typeof ctx.quadraticCurveTo === 'function') {
    ctx.quadraticCurveTo(cpx, cpy, x, y);
  } else {
    ctx.lineTo(x, y);
  }
}

function defaultDeskWidthScale(kbHeight: number): (localY: number) => number {
  const safeH = Math.max(32, kbHeight);
  return (localY: number) => 0.995 + (0.08 * localY) / safeH;
}

function computePianoGeometry(
  kbWidth: number,
  kbHeight: number,
  deskWidthScale: (localY: number) => number,
): PianoDeckGeometry {
  const deckW = kbWidth * 1.08;
  const deckH = Math.max(kbHeight * 1.06, 78);
  const halfH = deckH * 0.5;
  const topHalfW = (deckW * deskWidthScale(-halfH)) * 0.5;
  const botHalfW = (deckW * deskWidthScale(halfH)) * 0.5;
  const keyTopY = -halfH + 10.5;
  const keyBotY = halfH - 4.5;
  const vTop = (keyTopY + halfH) / deckH;
  const vBot = (keyBotY + halfH) / deckH;
  const cheekPad = 7.5;
  const keyTopHalfW = topHalfW + (botHalfW - topHalfW) * vTop - cheekPad;
  const keyBotHalfW = topHalfW + (botHalfW - topHalfW) * vBot - cheekPad;
  return {
    deckW,
    deckH,
    halfH,
    topHalfW,
    botHalfW,
    keyTopY,
    keyBotY,
    keyTopHalfW,
    keyBotHalfW,
  };
}

function computeDjGeometry(
  kbWidth: number,
  kbHeight: number,
  deskWidthScale: (localY: number) => number,
): DjDeckGeometry {
  const deckW = kbWidth * 1.14;
  const deckH = Math.max(kbHeight * 1.12, 82);
  const halfH = deckH * 0.5;
  const topHalfW = (deckW * deskWidthScale(-halfH)) * 0.5;
  const botHalfW = (deckW * deskWidthScale(halfH)) * 0.5;
  const platterCenterX = deckW * 0.315;
  const platterCenterY = -deckH * 0.02;
  // Perspective-foreshortened vinyl platters (strictly elliptical ry / rx = 0.60, never flat circles!)
  const maxRxByHeight = (halfH - 6.5) / 0.6;
  const platterRx = Math.max(24, Math.min(deckW * 0.152, maxRxByHeight));
  const platterRy = platterRx * 0.6;
  return {
    deckW,
    deckH,
    halfH,
    topHalfW,
    botHalfW,
    platterCenterX,
    platterCenterY,
    platterRx,
    platterRy,
  };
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

/**
 * Projects any piano key slot cleanly onto the requested paw's half of the 14-white-key bed
 * so left and right arms NEVER cross the centerline or collide on the same key.
 * - Left hand: white keys 1..5 (u in [0.107..0.393]), black keys {0,1,3,4,5} (u in [0.071..0.429])
 * - Right hand: white keys 8..12 (u in [0.607..0.893]), black keys {7,8,10,11,12} (u in [0.571..0.929])
 */
function projectPianoSlotToHandSide(
  slot: PianoKeySlot,
  side: 'left' | 'right',
): PianoKeySlot {
  let k = slot.keyIndex;
  if (side === 'left') {
    if (slot.isBlack) {
      if (k >= 7) k -= 7;
      if (k === 2 || k === 6) k = Math.max(1, k - 1);
      if (k < 0) k = 1;
      if (k > 5) k = 5;
      return { keyIndex: k, isBlack: true };
    }
    if (k >= 7) k -= 7;
    if (k >= 6) k = 5;
    if (k < 1) k = 1;
    return { keyIndex: k, isBlack: false };
  }
  if (slot.isBlack) {
    if (k < 7) k += 7;
    if (k === 9 || k === 13) k = Math.min(12, k - 1);
    if (k < 7) k = 7;
    if (k > 12) k = 12;
    return { keyIndex: k, isBlack: true };
  }
  if (k < 7) k += 7;
  if (k <= 7) k = 8;
  if (k > 12) k = 12;
  return { keyIndex: k, isBlack: false };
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
  private eqBars: number[] = Array.from({ length: EQ_BAR_COUNT }, () => 0.14);
  private eqPeaks: number[] = Array.from({ length: EQ_BAR_COUNT }, () => 0.2);
  private padFlashes: [number, number, number, number] = [0, 0, 0, 0];
  private leftDeckAngle = 0;
  private rightDeckAngle = 0;
  private deckSpinBoost = 0;
  private scratchFlash = 0;
  private lastScratchSide: 'left' | 'right' = 'left';
  private crossfaderPos = 0;
  private crossfaderTarget = 0;
  private beatPulse = 0;
  private lastPianoCue: PianoPawCue | null = null;
  private lastPianoSide: 'left' | 'right' = 'right';
  private lastDjCue: DjPawCue | null = null;
  private cueSeq = 0;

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
      this.lastPianoCue = null;
      this.lastDjCue = null;
      this.padFlashes = [0, 0, 0, 0];
      this.scratchFlash = 0;
      this.beatPulse = 0;
    }
    if (!this.state.active) {
      this.pressedKeys = [];
      this.particles = [];
      this.lastPianoCue = null;
      this.lastDjCue = null;
      this.padFlashes = [0, 0, 0, 0];
      this.scratchFlash = 0;
      this.beatPulse = 0;
    }
  }

  public resetSong(): void {
    this.songCursor = 0;
    this.djStep = 0;
    this.lastNoteLabel = '';
    this.lastPianoCue = null;
    this.lastDjCue = null;
  }

  public needsAnimationFrame(): boolean {
    if (!this.state.active) return false;
    if (this.state.mode === 'dj') return true;
    return (
      this.pressedKeys.length > 0 ||
      this.particles.length > 0 ||
      this.beatPulse > 0.015
    );
  }

  public getSurfaceBounds(
    kbWidth: number,
    kbHeight: number,
  ): { halfW: number; minY: number; maxY: number } {
    if (this.state.mode === 'dj') {
      const deckW = kbWidth * 1.14;
      const deckH = Math.max(kbHeight * 1.12, 82);
      return {
        halfW: deckW * 0.5 - 8,
        minY: -deckH * 0.5 + 8,
        maxY: deckH * 0.5 - 6,
      };
    }
    const deckW = kbWidth * 1.08;
    const deckH = Math.max(kbHeight * 1.06, 78);
    return {
      halfW: deckW * 0.5 - 8,
      minY: -deckH * 0.5 + 8,
      maxY: deckH * 0.5 - 6,
    };
  }

  public resolvePawTarget(
    deck: Omit<CustomDeskDeckContext, 'ctx'>,
    input: { vk: number; repeat: boolean; defaultSide: 'left' | 'right' },
  ): CustomDeskDeckPawTarget | null {
    if (!this.state.active) return null;

    if (this.state.mode === 'piano') {
      const geom = computePianoGeometry(deck.kbWidth, deck.kbHeight, deck.deskWidthScale);
      const side: 'left' | 'right' = input.defaultSide === 'right' ? 'right' : 'left';
      const fallbackRaw: PianoKeySlot = {
        keyIndex: Math.abs(input.vk) % 14,
        isBlack: false,
      };
      const slot: PianoKeySlot = this.lastPianoCue
        ? side === 'left'
          ? this.lastPianoCue.leftSlot
          : this.lastPianoCue.rightSlot
        : projectPianoSlotToHandSide(fallbackRaw, side);

      // Sync visual key press highlight with the exact key the paw lands on
      this.depressPianoKey(slot.keyIndex, slot.isBlack, 0.95);

      const rawU = slot.isBlack ? (slot.keyIndex + 1) / 14 : (slot.keyIndex + 0.5) / 14;
      const u =
        side === 'left'
          ? Math.max(0.07, Math.min(0.45, rawU))
          : Math.max(0.55, Math.min(0.93, rawU));
      const v = slot.isBlack ? 0.34 : 0.7;
      const localY = geom.keyTopY + v * (geom.keyBotY - geom.keyTopY);
      const halfWAtV = geom.keyTopHalfW + (geom.keyBotHalfW - geom.keyTopHalfW) * v;
      const projectedX = (u - 0.5) * 2 * halfWAtV;
      const localX =
        side === 'left' ? Math.min(-12, projectedX) : Math.max(12, projectedX);
      return {
        side,
        localX,
        localY,
        impactSquash: slot.isBlack ? 0.74 : 0.88,
      };
    }

    const geom = computeDjGeometry(deck.kbWidth, deck.kbHeight, deck.deskWidthScale);
    const cue: DjPawCue = this.lastDjCue || {
      side: input.defaultSide,
      isScratch: false,
      stepIdx: this.djStep,
      seq: this.cueSeq,
    };
    const sign = cue.side === 'left' ? -1 : 1;
    const platterX = sign * geom.platterCenterX;
    const platterY = geom.platterCenterY;

    if (cue.isScratch) {
      const scratchDir = cue.seq % 2 === 0 ? 1 : -1;
      const swing = scratchDir * 13;
      return {
        side: cue.side,
        localX: platterX - sign * geom.platterRx * 0.2 + swing,
        localY: platterY + geom.platterRy * 0.32 - Math.abs(swing) * 0.12,
        impactSquash: 1.02,
      };
    }

    const phi = cue.stepIdx * 0.92;
    return {
      side: cue.side,
      localX: platterX - sign * geom.platterRx * 0.24 + Math.cos(phi) * 5.5,
      localY: platterY + geom.platterRy * 0.34 + Math.sin(phi) * 3.5,
      impactSquash: 0.84,
    };
  }

  /** Returns a zero-coupling 2.5D CustomDeskDeckHook for KuroCatEngine Layer 1 + Layer 4.95 integration. */
  public createDeckHook(): CustomDeskDeckHook {
    return {
      drawDeck: (deck) => this.drawDeckStage(deck),
      drawForeground: (deck) => this.drawDeckForeground(deck),
      hideSidePeripherals: true,
      suppressKeyBubbles: true,
      preferFrontPawsOnly: true,
      needsAnimationFrame: () => this.needsAnimationFrame(),
      resolvePawTarget: (deck, input) => this.resolvePawTarget(deck, input),
      getSurfaceBounds: (kbWidth, kbHeight) => this.getSurfaceBounds(kbWidth, kbHeight),
    };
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

  private spawnParticles(
    deckU: number,
    deckV: number,
    colors: readonly string[],
    count: number,
  ): void {
    for (let i = 0; i < count; i += 1) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const jitterU = (Math.random() - 0.5) * 0.08;
      const jitterV = (Math.random() - 0.5) * 0.05;
      this.particles.push({
        deckU: Math.max(-0.44, Math.min(0.44, deckU + jitterU)),
        deckV: Math.max(-0.46, Math.min(0.32, deckV + jitterV)),
        driftX: (Math.random() - 0.5) * 4,
        driftY: -(12 + Math.random() * 6),
        vx: (Math.random() - 0.5) * 18,
        vy: -(48 + Math.random() * 24),
        age: 0,
        life: 0.92 + Math.random() * 0.42,
        size: 12.5 + Math.random() * 4.2,
        symbol: NOTE_SYMBOLS[Math.floor(Math.random() * NOTE_SYMBOLS.length)],
        color: colors[Math.floor(Math.random() * colors.length)],
        swayPhase: Math.random() * Math.PI * 2,
        tilt: (Math.random() - 0.5) * 0.24,
      });
    }
  }

  private depressPianoKey(keyIndex: number, isBlack: boolean, strength: number): void {
    for (let i = 0; i < this.pressedKeys.length; i += 1) {
      const pk = this.pressedKeys[i];
      if (pk.keyIndex === keyIndex && pk.isBlack === isBlack) {
        pk.age = 0;
        pk.strength = Math.max(pk.strength, strength);
        return;
      }
    }
    this.pressedKeys.push({
      keyIndex,
      isBlack,
      age: 0,
      strength,
    });
    while (this.pressedKeys.length > 10) {
      this.pressedKeys.shift();
    }
  }

  /**
   * Triggered on every key press (or panel preview button click).
   * Smoothly advances one step in the active classical piece or DJ groove.
   */
  public triggerKey(opts: { muted?: boolean; previewKeyIndex?: number } = {}): MusicTriggerResult {
    const muted = Boolean(opts.muted);
    const gain = this.getEffectiveGain(muted);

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
      const leftSource =
        typeof stepData.bass === 'number'
          ? mapPitchToKeyboardSlot(stepData.bass)
          : mapped;
      const leftSlot = projectPianoSlotToHandSide(leftSource, 'left');
      const rightSlot = projectPianoSlotToHandSide(mapped, 'right');

      // Highlight the main melody slot and (when bass/chord exists) the left-hand accompaniment slot
      this.depressPianoKey(rightSlot.keyIndex, rightSlot.isBlack, 1);
      if (typeof stepData.bass === 'number') {
        this.depressPianoKey(leftSlot.keyIndex, leftSlot.isBlack, 0.88);
      } else if (stepData.notes.length > 1) {
        const mapped2 = mapPitchToKeyboardSlot(stepData.notes[1]);
        const harmonySlot = projectPianoSlotToHandSide(mapped2, 'left');
        this.depressPianoKey(harmonySlot.keyIndex, harmonySlot.isBlack, 0.86);
      }

      const side: 'left' | 'right' = mapped.keyIndex < 7 ? 'left' : 'right';
      this.lastPianoSide = side;
      this.cueSeq += 1;
      this.lastPianoCue = {
        keyIndex: mapped.keyIndex,
        isBlack: mapped.isBlack,
        leftSlot,
        rightSlot,
        side,
        seq: this.cueSeq,
      };

      const keyU = mapped.isBlack
        ? (mapped.keyIndex + 1) / 14 - 0.5
        : (mapped.keyIndex + 0.5) / 14 - 0.5;
      const keyV = mapped.isBlack ? -0.22 : 0.02;
      this.spawnParticles(keyU * 0.88, keyV, PIANO_PARTICLE_COLORS, stepData.notes.length > 1 ? 2 : 1);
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
    const isHiHat = stepIdx % 2 === 1;
    const isScratch = this.djStep > 0 && this.djStep % style.scratchEvery === 0;
    const bassPitch = style.bassNotes[stepIdx % style.bassNotes.length];

    if (gain > 0) {
      const ctx = this.ensureAudioContext();
      if (ctx) {
        if (isKick) this.playDjKick(ctx, gain, style.id !== 'lofi');
        if (isSnare) this.playDjSnare(ctx, gain, style.id === 'lofi');
        this.playDjHiHat(ctx, gain, isHiHat);
        this.playDjBass(ctx, bassPitch, gain, style.id);
        if (isScratch) this.playVinylScratch(ctx, gain);
      }
    }

    const side: 'left' | 'right' = stepIdx % 2 === 0 ? 'left' : 'right';
    this.cueSeq += 1;
    this.lastDjCue = {
      side,
      isScratch,
      stepIdx,
      seq: this.cueSeq,
    };

    this.deckSpinBoost = Math.min(9.5, this.deckSpinBoost + (isScratch ? 4.4 : 2.6));
    if (isScratch) {
      this.scratchFlash = 1.0;
      this.lastScratchSide = side;
    }
    if (isKick) this.padFlashes[0] = 1.0;
    if (isSnare) this.padFlashes[1] = 1.0;
    if (isHiHat) this.padFlashes[2] = 0.85;
    if (isScratch) this.padFlashes[3] = 1.0;

    // Crossfader glides musically between left/right platters (snaps hard on scratch!)
    this.crossfaderTarget = isScratch
      ? side === 'left'
        ? -0.82
        : 0.82
      : (side === 'left' ? -0.45 : 0.45) + Math.sin(stepIdx * 0.8) * 0.16;

    for (let i = 0; i < EQ_BAR_COUNT; i += 1) {
      const centerWeight = 1 - Math.abs(i - (EQ_BAR_COUNT - 1) / 2) / (EQ_BAR_COUNT * 0.65);
      const bump = (isKick ? 0.78 : isSnare ? 0.68 : 0.46) * (0.45 + centerWeight * 0.65);
      const nextVal = Math.min(1, Math.max(this.eqBars[i], bump * (0.76 + Math.random() * 0.34)));
      this.eqBars[i] = nextVal;
      if (nextVal > this.eqPeaks[i]) this.eqPeaks[i] = nextVal;
    }

    const djColors = [style.primaryColor, style.secondaryColor, '#fff0b3', style.glowColor];
    const originU = side === 'left' ? -0.28 : 0.28;
    this.spawnParticles(originU, -0.06, djColors, isScratch ? 2 : 1);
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

  private advanceVisuals(nowSec: number): number {
    if (this.lastDrawSec > 0 && Math.abs(nowSec - this.lastDrawSec) < 0.0005) {
      return 0;
    }
    const dt =
      this.lastDrawSec > 0
        ? Math.max(0.001, Math.min(0.06, nowSec - this.lastDrawSec))
        : 0.016;
    this.lastDrawSec = nowSec;

    this.beatPulse = Math.max(0, this.beatPulse - dt * 2.5);
    this.scratchFlash = Math.max(0, this.scratchFlash - dt * 3.0);

    for (let i = 0; i < 4; i += 1) {
      this.padFlashes[i] = Math.max(0, this.padFlashes[i] - dt * 3.4);
    }
    const faderFollow = 1 - Math.exp(-10 * dt);
    this.crossfaderPos += (this.crossfaderTarget - this.crossfaderPos) * faderFollow;

    if (this.state.mode === 'dj') {
      const baseSpeed = 1.15;
      this.deckSpinBoost = Math.max(0, this.deckSpinBoost - dt * 5.0);
      const omega = baseSpeed + this.deckSpinBoost;
      const leftDir = this.scratchFlash > 0.42 && this.lastScratchSide === 'left' ? -1.8 : 1;
      const rightDir = this.scratchFlash > 0.42 && this.lastScratchSide === 'right' ? 1.8 : -0.92;
      this.leftDeckAngle += omega * leftDir * dt;
      this.rightDeckAngle += omega * rightDir * dt;

      for (let i = 0; i < EQ_BAR_COUNT; i += 1) {
        const idleWave = 0.1 + 0.065 * Math.sin(nowSec * 3.6 + i * 0.82);
        this.eqBars[i] = Math.max(idleWave, this.eqBars[i] - dt * 1.95);
        this.eqPeaks[i] = Math.max(this.eqBars[i], this.eqPeaks[i] - dt * 0.72);
      }
    }

    // Advance floating musical note particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.driftX += (p.vx + Math.sin(p.age * 4.6 + p.swayPhase) * 14) * dt;
      p.driftY += p.vy * dt;
      p.vy *= Math.pow(0.985, dt * 60);
    }

    // Decay pressed piano keys smoothly (clock-origin independent)
    for (let i = this.pressedKeys.length - 1; i >= 0; i -= 1) {
      const k = this.pressedKeys[i];
      k.age += dt;
      if (k.age > 0.42) {
        this.pressedKeys.splice(i, 1);
      } else {
        k.strength = Math.max(0, 1 - k.age / 0.42);
      }
    }

    return dt;
  }

  /**
   * Renders the 2.5D Piano Concert keybed or Party Time DJ dual-turntable console at Layer 1
   * (strictly beneath the cat body & front paws in KuroCatEngine).
   */
  public drawDeckStage(deck: CustomDeskDeckContext): void {
    if (!this.state.active || deck.logicalW <= 0 || deck.logicalH <= 0) return;
    this.advanceVisuals(deck.nowSec);

    if (this.state.mode === 'piano') {
      this.drawPianoDeck25D(deck);
    } else {
      this.drawDjDeck25D(deck);
    }
  }

  /**
   * Renders delicate outlined floating musical notes at Layer 4.95 (above cat paws, clear on light & dark wallpapers).
   */
  public drawDeckForeground(deck: CustomDeskDeckContext): void {
    if (!this.state.active || this.particles.length === 0) return;
    this.advanceVisuals(deck.nowSec);
    this.drawFloatingParticles(deck);
  }

  /**
   * Legacy single-pass overlay wrapper kept 100% compatible with existing tests and standalone previews;
   * delegates directly to the new 2.5D deck + foreground pipeline.
   */
  public drawOverlay(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    nowSec: number,
    anchor?: MusicStageKeyboardAnchor | null,
  ): void {
    if (!this.state.active || w <= 0 || h <= 0) return;
    const validAnchor =
      anchor &&
      Number.isFinite(anchor.cx) &&
      Number.isFinite(anchor.cy) &&
      anchor.width > 40 &&
      anchor.height > 20;
    const kbWidth = validAnchor ? anchor.width : Math.min(w * 0.65, 266);
    const kbHeight = validAnchor ? anchor.height : Math.min(h * 0.17, 74);
    const cx = validAnchor ? anchor.cx : w * 0.5;
    const cy = validAnchor ? anchor.cy : h * 0.802;
    const tiltRad = validAnchor ? anchor.tiltRad : (3.2 * Math.PI) / 180;
    const scaleFn = defaultDeskWidthScale(kbHeight);
    const halfH = kbHeight * 0.5;
    const cos = Math.cos(tiltRad);
    const sin = Math.sin(tiltRad);

    const deckCtx: CustomDeskDeckContext = {
      ctx,
      logicalW: w,
      logicalH: h,
      nowSec,
      dt: 0.016,
      cx,
      cy,
      kbWidth,
      kbHeight,
      tiltRad,
      topHalfW: (kbWidth * scaleFn(-halfH)) * 0.5,
      botHalfW: (kbWidth * scaleFn(halfH)) * 0.5,
      halfH,
      deskWidthScale: scaleFn,
      kbBounce: 0,
      deskHopY: 0,
      privacyClose: 0,
      chromaKeyBg: false,
      isMacDesktop: false,
      localToWorld: (lx: number, ly: number) => ({
        x: cx + lx * cos - ly * sin,
        y: cy + lx * sin + ly * cos,
      }),
    };

    this.drawDeckStage(deckCtx);
    this.drawDeckForeground(deckCtx);
  }

  /**
   * Classical Piano Concert Hall: 2.5D perspective walnut upright/grand keybed with 3D ivory white keys,
   * 3D ebony black keys, brass trim, crimson keybed felt, cheek blocks & storybook ink contour.
   */
  private drawPianoDeck25D(deck: CustomDeskDeckContext): void {
    const { ctx } = deck;
    const geom = computePianoGeometry(deck.kbWidth, deck.kbHeight, deck.deskWidthScale);
    const { topHalfW, botHalfW, halfH, keyTopY, keyBotY, keyTopHalfW, keyBotHalfW } = geom;

    ctx.save();
    ctx.translate(deck.cx, deck.cy);
    ctx.rotate(deck.tiltRad);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1) Warm grounded contact shadow (layered soft ellipses, strictly 0 shadowBlur)
    if (!deck.chromaKeyBg) {
      ctx.fillStyle = 'rgba(42, 24, 12, 0.11)';
      ellipsePath(ctx, 0, halfH + 8.5, botHalfW * 1.07, 13.5);
      ctx.fill();

      ctx.fillStyle = 'rgba(26, 14, 7, 0.21)';
      ellipsePath(ctx, 0, halfH + 6.8, botHalfW * 0.99, 7.6);
      ctx.fill();
    }

    // 2) Front 6.5px deep walnut 3D base skirt (gives authentic furniture depth & crisp contrast on dark wallpapers)
    const baseGrad = ctx.createLinearGradient(0, halfH - 2, 0, halfH + 6.5);
    baseGrad.addColorStop(0.0, '#362318');
    baseGrad.addColorStop(0.55, '#24160f');
    baseGrad.addColorStop(1.0, '#170e09');
    ctx.fillStyle = baseGrad;
    trapezoidDeckPath(ctx, topHalfW, botHalfW, -halfH + 4.0, halfH + 6.5, 6.8);
    ctx.fill();
    ctx.strokeStyle = '#22150e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Hairline bottom warm rim light so dark wood never dissolves into pure black wallpapers
    ctx.strokeStyle = 'rgba(255, 224, 186, 0.16)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-botHalfW + 8, halfH + 5.7);
    ctx.lineTo(botHalfW - 8, halfH + 5.7);
    ctx.stroke();

    // 3) Upper walnut cabinet top deck
    const shellGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
    shellGrad.addColorStop(0.0, '#5f422f');
    shellGrad.addColorStop(0.45, '#442d1f');
    shellGrad.addColorStop(1.0, '#2e1d13');
    ctx.fillStyle = shellGrad;
    trapezoidDeckPath(ctx, topHalfW, botHalfW, -halfH, halfH, 6.5);
    ctx.fill();

    // Subtle warm grain highlights on rear walnut shelf
    ctx.strokeStyle = 'rgba(255, 228, 192, 0.08)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-topHalfW + 10, -halfH + 2.4);
    ctx.lineTo(topHalfW - 10, -halfH + 2.4);
    ctx.stroke();

    // Fine warm-gold bevel highlight along top & slanted flanks (crisp edge separation on dark desktops)
    ctx.strokeStyle = 'rgba(255, 228, 190, 0.30)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-botHalfW + 3, halfH - 5);
    ctx.lineTo(-topHalfW + 1.5, -halfH + 5);
    drawQuadCurve(ctx, -topHalfW + 1.5, -halfH + 1, -topHalfW + 7, -halfH + 1);
    ctx.lineTo(topHalfW - 7, -halfH + 1);
    drawQuadCurve(ctx, topHalfW - 1.5, -halfH + 1, topHalfW - 1.5, -halfH + 5);
    ctx.lineTo(botHalfW - 3, halfH - 5);
    ctx.stroke();

    // Storybook deep ink contour around walnut shell
    trapezoidDeckPath(ctx, topHalfW, botHalfW, -halfH, halfH, 6.5);
    ctx.strokeStyle = '#22150e';
    ctx.lineWidth = 1.55;
    ctx.stroke();

    // 4) Rear champagne-brass trim bar + miniature embossed piano emblem plate (uses Safari-safe roundedRectPath/arcTo)
    const brassY = -halfH + 3.4;
    const brassGrad = ctx.createLinearGradient(-topHalfW + 12, brassY, topHalfW - 12, brassY);
    brassGrad.addColorStop(0.0, '#be934c');
    brassGrad.addColorStop(0.28, '#f0d28b');
    brassGrad.addColorStop(0.5, '#e6c37a');
    brassGrad.addColorStop(0.75, '#f4d996');
    brassGrad.addColorStop(1.0, '#b58742');
    ctx.fillStyle = brassGrad;
    roundedRectPath(ctx, -topHalfW + 11, brassY, (topHalfW - 11) * 2, 2.0, 1.0);
    ctx.fill();

    // Tiny centered golden nameplate plaque on top rail
    ctx.fillStyle = '#efd28d';
    roundedRectPath(ctx, -12, brassY - 0.5, 24, 3.0, 1.3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 24, 12, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // 5) Perspective walnut cheek blocks (left & right 7px end caps flanking the keybed)
    const drawCheekBlock = (side: -1 | 1) => {
      const outerTopX = side * (topHalfW - 1.4);
      const outerBotX = side * (botHalfW - 1.4);
      const innerTopX = side * (keyTopHalfW + 0.8);
      const innerBotX = side * (keyBotHalfW + 0.8);
      const cg = ctx.createLinearGradient(0, keyTopY - 2, 0, keyBotY + 2);
      cg.addColorStop(0.0, '#6c4b36');
      cg.addColorStop(0.55, '#4b3222');
      cg.addColorStop(1.0, '#332015');
      ctx.fillStyle = cg;
      quadPath(
        ctx,
        outerTopX,
        keyTopY - 2.4,
        innerTopX,
        keyTopY - 2.4,
        innerBotX,
        keyBotY + 1.4,
        outerBotX,
        keyBotY + 1.4,
      );
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 228, 190, 0.22)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(innerTopX, keyTopY - 2.0);
      ctx.lineTo(innerBotX, keyBotY + 1.0);
      ctx.stroke();
    };
    drawCheekBlock(-1);
    drawCheekBlock(1);

    // 6) Recessed dark keybed well + signature crimson keybed felt strip
    ctx.fillStyle = '#1b110b';
    quadPath(
      ctx,
      -keyTopHalfW - 0.8,
      keyTopY - 2.2,
      keyTopHalfW + 0.8,
      keyTopY - 2.2,
      keyBotHalfW + 0.8,
      keyBotY + 1.4,
      -keyBotHalfW - 0.8,
      keyBotY + 1.4,
    );
    ctx.fill();

    const feltGrad = ctx.createLinearGradient(0, keyTopY - 2.8, 0, keyTopY + 0.5);
    feltGrad.addColorStop(0.0, '#a33143');
    feltGrad.addColorStop(0.55, '#8b2938');
    feltGrad.addColorStop(1.0, '#621925');
    ctx.fillStyle = feltGrad;
    quadPath(
      ctx,
      -keyTopHalfW - 0.4,
      keyTopY - 2.6,
      keyTopHalfW + 0.4,
      keyTopY - 2.6,
      keyTopHalfW + 0.6,
      keyTopY + 0.4,
      -keyTopHalfW - 0.6,
      keyTopY + 0.4,
    );
    ctx.fill();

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

    const keySpanY = keyBotY - keyTopY;
    const xAtUV = (u: number, v: number): number => {
      const halfW = keyTopHalfW + (keyBotHalfW - keyTopHalfW) * v;
      return (u - 0.5) * 2 * halfW;
    };

    // 7) 14 true perspective 3D ivory white keys (each a 4-vertex perspective trapezoid + 4.5px front key lip!)
    const whiteCount = 14;
    const whitePresses: number[] = [];
    for (let i = 0; i < whiteCount; i += 1) {
      whitePresses.push(getPress(i, false));
    }

    for (let i = 0; i < whiteCount; i += 1) {
      const press = whitePresses[i];
      const u0 = i / whiteCount;
      const u1 = (i + 1) / whiteCount;
      const insetU = 0.0022;
      const ku0 = u0 + insetU;
      const ku1 = u1 - insetU;

      // Key physically sinks +2.6px on press and compresses front lip from 4.5px down to 1.8px
      const dip = press * 2.6;
      const lipH = 4.5 - press * 2.7;
      const yTop = keyTopY + press * 0.7;
      const yFaceBot = keyBotY - lipH;
      const yLipBot = keyBotY;

      const vTop = (yTop - keyTopY) / keySpanY;
      const vFaceBot = (yFaceBot - keyTopY) / keySpanY;
      const vLipBot = (yLipBot - keyTopY) / keySpanY;

      const tx0 = xAtUV(ku0, vTop);
      const tx1 = xAtUV(ku1, vTop);
      const fx0 = xAtUV(ku0, vFaceBot);
      const fx1 = xAtUV(ku1, vFaceBot);
      const lx0 = xAtUV(ku0, vLipBot);
      const lx1 = xAtUV(ku1, vLipBot);

      // 7a) Front 3D ivory key lip thickness
      const lipGrad = ctx.createLinearGradient(0, yFaceBot, 0, yLipBot);
      if (press > 0.08) {
        lipGrad.addColorStop(0.0, '#e3c37f');
        lipGrad.addColorStop(1.0, '#be964c');
      } else {
        lipGrad.addColorStop(0.0, '#dcd0bc');
        lipGrad.addColorStop(1.0, '#bda98f');
      }
      ctx.fillStyle = lipGrad;
      quadPath(ctx, fx0, yFaceBot, fx1, yFaceBot, lx1, yLipBot, lx0, yLipBot);
      ctx.fill();

      // 7b) Top ivory porcelain key surface (warm ivory -> gentle champagne-cream gold wash when struck)
      const faceGrad = ctx.createLinearGradient(0, yTop + dip, 0, yFaceBot);
      if (press > 0.06) {
        faceGrad.addColorStop(0.0, '#fff7dc');
        faceGrad.addColorStop(0.58, '#f9e3a4');
        faceGrad.addColorStop(1.0, '#f0cc78');
      } else {
        faceGrad.addColorStop(0.0, '#fffdf7');
        faceGrad.addColorStop(0.72, '#f7efe2');
        faceGrad.addColorStop(1.0, '#e9dcc9');
      }
      ctx.fillStyle = faceGrad;
      quadPath(ctx, tx0, yTop + dip * 0.35, tx1, yTop + dip * 0.35, fx1, yFaceBot, fx0, yFaceBot);
      ctx.fill();

      // Subtle ambient occlusion strip right under the crimson felt rail
      ctx.fillStyle = 'rgba(66, 28, 22, 0.13)';
      const aoY = yTop + dip * 0.35 + 3.0;
      const vAo = (aoY - keyTopY) / keySpanY;
      quadPath(
        ctx,
        tx0,
        yTop + dip * 0.35,
        tx1,
        yTop + dip * 0.35,
        xAtUV(ku1, vAo),
        aoY,
        xAtUV(ku0, vAo),
        aoY,
      );
      ctx.fill();

      // Subtle neighboring-key wall shadow cast onto depressed key flanks (authentic 3D key depression)
      if (press > 0.12) {
        ctx.strokeStyle = `rgba(110, 74, 34, ${(press * 0.36).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        if (i > 0 && whitePresses[i - 1] < press - 0.1) {
          ctx.beginPath();
          ctx.moveTo(tx0 + 0.7, yTop + dip * 0.35);
          ctx.lineTo(fx0 + 0.7, yFaceBot);
          ctx.stroke();
        }
        if (i < whiteCount - 1 && whitePresses[i + 1] < press - 0.1) {
          ctx.beginPath();
          ctx.moveTo(tx1 - 0.7, yTop + dip * 0.35);
          ctx.lineTo(fx1 - 0.7, yFaceBot);
          ctx.stroke();
        }
        // Soft warm champagne sheen bar near strike zone (replaces flat yellow circle)
        const sheenY0 = yFaceBot - keySpanY * 0.28;
        const sheenY1 = yFaceBot - 2.0;
        const vS0 = (sheenY0 - keyTopY) / keySpanY;
        const vS1 = (sheenY1 - keyTopY) / keySpanY;
        ctx.fillStyle = `rgba(255, 240, 186, ${(press * 0.32).toFixed(3)})`;
        quadPath(
          ctx,
          xAtUV(ku0 + 0.008, vS0),
          sheenY0,
          xAtUV(ku1 - 0.008, vS0),
          sheenY0,
          xAtUV(ku1 - 0.008, vS1),
          sheenY1,
          xAtUV(ku0 + 0.008, vS1),
          sheenY1,
        );
        ctx.fill();
      }

      // Crisp 0.9px warm dark-espresso seam outline
      quadPath(ctx, tx0, yTop + dip * 0.35, tx1, yTop + dip * 0.35, lx1, yLipBot, lx0, yLipBot);
      ctx.strokeStyle = press > 0.12 ? 'rgba(156, 108, 42, 0.72)' : 'rgba(56, 38, 26, 0.44)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Fine horizontal highlight crease between top surface & front key lip
      ctx.strokeStyle = press > 0.12 ? 'rgba(255, 244, 206, 0.55)' : 'rgba(255, 253, 248, 0.72)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(fx0 + 0.6, yFaceBot);
      ctx.lineTo(fx1 - 0.6, yFaceBot);
      ctx.stroke();
    }

    // 8) 10 true perspective 3D ebony black keys (tapered perspective + cast shadow + 4px front bevel + satin sheen)
    const blackOffsets = [0, 1, 3, 4, 5];
    const blackHalfSpanU = 0.29 / whiteCount;
    const blackLenFrac = 0.56;

    for (let oct = 0; oct < 2; oct += 1) {
      for (let b = 0; b < blackOffsets.length; b += 1) {
        const slot = oct * 7 + blackOffsets[b];
        const press = getPress(slot, true);
        const uCenter = (slot + 1) / whiteCount;
        const dip = press * 2.2;
        const bevelH = 4.0 - press * 1.9;

        const yTop = keyTopY + 0.4 + dip * 0.4;
        const yBot = keyTopY + keySpanY * blackLenFrac + dip * 0.65;
        const yFaceBot = yBot - bevelH;

        const vTop = (yTop - keyTopY) / keySpanY;
        const vFaceBot = (yFaceBot - keyTopY) / keySpanY;
        const vBot = (yBot - keyTopY) / keySpanY;

        const baseTopL = xAtUV(uCenter - blackHalfSpanU, vTop);
        const baseTopR = xAtUV(uCenter + blackHalfSpanU, vTop);
        const baseBotL = xAtUV(uCenter - blackHalfSpanU * 1.08, vBot);
        const baseBotR = xAtUV(uCenter + blackHalfSpanU * 1.08, vBot);

        // 8a) Thin directional shadow cast onto white keys below-right
        const shDx = 2.1 - press * 1.1;
        const shDy = 2.6 - press * 1.5;
        ctx.fillStyle = `rgba(32, 20, 12, ${(0.24 - press * 0.1).toFixed(3)})`;
        quadPath(
          ctx,
          baseTopL + shDx,
          yTop + shDy,
          baseTopR + shDx,
          yTop + shDy,
          baseBotR + shDx,
          yBot + shDy,
          baseBotL + shDx,
          yBot + shDy,
        );
        ctx.fill();

        // 8b) 3D beveled ebony body & 4px angled front face
        const bodyGrad = ctx.createLinearGradient(0, yTop, 0, yBot);
        if (press > 0.08) {
          bodyGrad.addColorStop(0.0, '#7c5326');
          bodyGrad.addColorStop(0.65, '#4d3115');
          bodyGrad.addColorStop(1.0, '#301d0c');
        } else {
          bodyGrad.addColorStop(0.0, '#2a2421');
          bodyGrad.addColorStop(0.7, '#1b1614');
          bodyGrad.addColorStop(1.0, '#0e0b0a');
        }
        ctx.fillStyle = bodyGrad;
        quadPath(ctx, baseTopL, yTop, baseTopR, yTop, baseBotR, yBot, baseBotL, yBot);
        ctx.fill();

        // 8c) Narrower raised ebony top plane
        const topInset = 1.05;
        const faceTopL = baseTopL + topInset * 0.7;
        const faceTopR = baseTopR - topInset * 0.7;
        const faceBotL = xAtUV(uCenter - blackHalfSpanU * 0.88, vFaceBot);
        const faceBotR = xAtUV(uCenter + blackHalfSpanU * 0.88, vFaceBot);

        const topGrad = ctx.createLinearGradient(0, yTop, 0, yFaceBot);
        if (press > 0.08) {
          topGrad.addColorStop(0.0, '#c08b47');
          topGrad.addColorStop(0.55, '#91612a');
          topGrad.addColorStop(1.0, '#66401a');
        } else {
          topGrad.addColorStop(0.0, '#4a403a');
          topGrad.addColorStop(0.6, '#2a2420');
          topGrad.addColorStop(1.0, '#1c1715');
        }
        ctx.fillStyle = topGrad;
        quadPath(ctx, faceTopL, yTop + 0.5, faceTopR, yTop + 0.5, faceBotR, yFaceBot, faceBotL, yFaceBot);
        ctx.fill();

        // 8d) Delicate satin top highlight ribbon along ebony crown
        ctx.fillStyle = press > 0.08 ? 'rgba(255, 240, 198, 0.46)' : 'rgba(255, 248, 236, 0.22)';
        const hlBotY = yTop + (yFaceBot - yTop) * 0.42;
        const vHl = (hlBotY - keyTopY) / keySpanY;
        quadPath(
          ctx,
          faceTopL + 0.9,
          yTop + 1.4,
          faceTopR - 0.9,
          yTop + 1.4,
          xAtUV(uCenter + blackHalfSpanU * 0.56, vHl),
          hlBotY,
          xAtUV(uCenter - blackHalfSpanU * 0.56, vHl),
          hlBotY,
        );
        ctx.fill();

        // Crisp dark ink edge around black key
        quadPath(ctx, baseTopL, yTop, baseTopR, yTop, baseBotR, yBot, baseBotL, yBot);
        ctx.strokeStyle = '#120d0b';
        ctx.lineWidth = 0.95;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * Party Time DJ Turntable Console: 2.5D perspective brushed-titanium trapezoid deck + dual elliptical vinyl
   * platters (ry / rx = 0.60, never circular!) with strobe dots, anisotropic sheen, outer S-tonearms & precision center mixer.
   */
  private drawDjDeck25D(deck: CustomDeskDeckContext): void {
    const { ctx, nowSec } = deck;
    const palette = DJ_DECK_PALETTES[this.state.djBeatStyle] || DJ_DECK_PALETTES.cyber;
    const geom = computeDjGeometry(deck.kbWidth, deck.kbHeight, deck.deskWidthScale);
    const { topHalfW, botHalfW, halfH, platterCenterX, platterCenterY, platterRx, platterRy } = geom;

    ctx.save();
    ctx.translate(deck.cx, deck.cy);
    ctx.rotate(deck.tiltRad);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1) Grounded shadow + restrained underglow reflection (0 shadowBlur!)
    if (!deck.chromaKeyBg) {
      ctx.fillStyle = 'rgba(10, 10, 18, 0.24)';
      ellipsePath(ctx, 0, halfH + 8.5, botHalfW * 1.06, 13.5);
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = 0.1 + this.beatPulse * 0.14;
      ctx.fillStyle = this.scratchFlash > 0.18 ? palette.secondary : palette.glow;
      ellipsePath(ctx, 0, halfH + 7.5, botHalfW * 0.96, 8.2);
      ctx.fill();
      ctx.restore();
    }

    // 2) Front 7px brushed dark-titanium 3D base skirt
    const frontGrad = ctx.createLinearGradient(0, halfH - 2, 0, halfH + 7.0);
    frontGrad.addColorStop(0.0, palette.frontTop);
    frontGrad.addColorStop(1.0, palette.frontBot);
    ctx.fillStyle = frontGrad;
    trapezoidDeckPath(ctx, topHalfW, botHalfW, -halfH + 4.5, halfH + 7.0, 7.2);
    ctx.fill();
    ctx.strokeStyle = '#111018';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle metallic front-skirt headphone jacks & status LED dots
    ctx.fillStyle = 'rgba(216, 226, 248, 0.24)';
    ctx.beginPath();
    ctx.arc(-botHalfW * 0.52, halfH + 3.4, 1.5, 0, Math.PI * 2);
    ctx.arc(-botHalfW * 0.46, halfH + 3.4, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.primary;
    ctx.beginPath();
    ctx.arc(botHalfW * 0.48, halfH + 3.4, 1.35, 0, Math.PI * 2);
    ctx.fill();

    // Hairline bottom cool-silver edge bounce for dark wallpaper separation
    ctx.strokeStyle = 'rgba(208, 220, 248, 0.16)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-botHalfW + 9, halfH + 6.2);
    ctx.lineTo(botHalfW - 9, halfH + 6.2);
    ctx.stroke();

    // 3) 2.5D brushed-titanium trapezoid deck top plate
    const shellGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
    shellGrad.addColorStop(0.0, palette.shellTop);
    shellGrad.addColorStop(0.52, palette.shellMid);
    shellGrad.addColorStop(1.0, palette.shellBot);
    ctx.fillStyle = shellGrad;
    trapezoidDeckPath(ctx, topHalfW, botHalfW, -halfH, halfH, 6.8);
    ctx.fill();

    // Lo-Fi signature warm walnut side rails on left & right flanks
    if (palette.woodSides) {
      for (const s of [-1, 1] as const) {
        const wg = ctx.createLinearGradient(0, -halfH, 0, halfH);
        wg.addColorStop(0.0, '#6a4731');
        wg.addColorStop(0.55, '#4b3120');
        wg.addColorStop(1.0, '#322015');
        ctx.fillStyle = wg;
        quadPath(
          ctx,
          s * (topHalfW - 1.5),
          -halfH + 3.0,
          s * (topHalfW - 7.0),
          -halfH + 3.0,
          s * (botHalfW - 7.0),
          halfH - 2.6,
          s * (botHalfW - 1.5),
          halfH - 2.6,
        );
        ctx.fill();
      }
    }

    // Fine cool-silver chamfer bevel highlight around top & sides (crisp industrial edge!)
    ctx.strokeStyle = palette.bevelRim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-botHalfW + 3, halfH - 5.5);
    ctx.lineTo(-topHalfW + 1.5, -halfH + 5.5);
    drawQuadCurve(ctx, -topHalfW + 1.5, -halfH + 1.1, -topHalfW + 7.5, -halfH + 1.1);
    ctx.lineTo(topHalfW - 7.5, -halfH + 1.1);
    drawQuadCurve(ctx, topHalfW - 1.5, -halfH + 1.1, topHalfW - 1.5, -halfH + 5.5);
    ctx.lineTo(botHalfW - 3, halfH - 5.5);
    ctx.stroke();

    // Deep storybook ink border
    trapezoidDeckPath(ctx, topHalfW, botHalfW, -halfH, halfH, 6.8);
    ctx.strokeStyle = '#111018';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle top rear accent light bar pulsing gently on beat
    const barGrad = ctx.createLinearGradient(-topHalfW * 0.42, 0, topHalfW * 0.42, 0);
    barGrad.addColorStop(0.0, palette.primary);
    barGrad.addColorStop(0.5, palette.glow);
    barGrad.addColorStop(1.0, palette.secondary);
    ctx.save();
    ctx.globalAlpha = 0.58 + this.beatPulse * 0.36;
    ctx.fillStyle = barGrad;
    roundedRectPath(ctx, -topHalfW * 0.32, -halfH + 3.0, topHalfW * 0.64, 1.8, 0.9);
    ctx.fill();
    ctx.restore();

    // 4) Dual perspective elliptical vinyl platters (strictly ry / rx = 0.60!)
    const drawEllipticalPlatter = (side: 'left' | 'right', px: number, angle: number, accent: string) => {
      const sign = side === 'left' ? -1 : 1;
      const isScratched = this.scratchFlash > 0.08 && this.lastScratchSide === side;

      ctx.save();
      ctx.translate(px, platterCenterY);

      // 4a) Recessed machined well
      ctx.fillStyle = '#09090f';
      ellipsePath(ctx, 0, 1.4, platterRx + 3.2, platterRy + 2.4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(216, 226, 248, 0.20)';
      ctx.lineWidth = 0.95;
      ctx.stroke();

      // 4b) 3px extruded aluminum platter rim thickness + rotating silver strobe timing dots
      const rimGrad = ctx.createLinearGradient(-platterRx, 0, platterRx, 0);
      rimGrad.addColorStop(0.0, '#495062');
      rimGrad.addColorStop(0.25, '#9ea8be');
      rimGrad.addColorStop(0.5, '#687187');
      rimGrad.addColorStop(0.75, '#aeb8ce');
      rimGrad.addColorStop(1.0, '#3c4252');
      ctx.fillStyle = rimGrad;
      ellipsePath(ctx, 0, 3.0, platterRx + 0.9, platterRy + 0.65);
      ctx.fill();
      ctx.strokeStyle = '#14151f';
      ctx.lineWidth = 1.05;
      ctx.stroke();

      // Rotating Technics-style strobe silver dots along the visible front half of the aluminum rim
      const strobeCount = 14;
      ctx.fillStyle = 'rgba(236, 244, 255, 0.68)';
      for (let i = 0; i < strobeCount; i += 1) {
        const a = ((angle * 0.55 + (i * Math.PI * 2) / strobeCount) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        if (a > 0.14 && a < Math.PI - 0.14) {
          const sx = Math.cos(a) * (platterRx + 0.3);
          const sy = Math.sin(a) * (platterRy + 0.2) + 2.2;
          ctx.beginPath();
          ctx.arc(sx, sy, 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4c) Deep obsidian vinyl disc surface
      const vinylGrad = ctx.createLinearGradient(-platterRx, -platterRy, platterRx, platterRy);
      vinylGrad.addColorStop(0.0, '#1c1c27');
      vinylGrad.addColorStop(0.5, '#101017');
      vinylGrad.addColorStop(1.0, '#09090e');
      ctx.fillStyle = vinylGrad;
      ellipsePath(ctx, 0, 0, platterRx, platterRy);
      ctx.fill();
      ctx.strokeStyle = isScratched ? accent : 'rgba(205, 216, 240, 0.28)';
      ctx.lineWidth = isScratched ? 1.55 : 0.9;
      ctx.stroke();

      // 4d) 5 concentric elliptical vinyl micro-grooves
      ctx.strokeStyle = 'rgba(222, 232, 252, 0.11)';
      ctx.lineWidth = 0.72;
      const grooves = [0.46, 0.57, 0.68, 0.79, 0.89];
      for (let g = 0; g < grooves.length; g += 1) {
        const ratio = grooves[g];
        ellipsePath(ctx, 0, 0, platterRx * ratio, platterRy * ratio);
        ctx.stroke();
      }

      // 4e) Dual-fan anisotropic vinyl sheen ("butterfly" specular reflection swaying subtly with rotation)
      const sheenAngle = -0.68 + Math.sin(angle * 0.75) * 0.16;
      const drawSheenWedge = (baseA: number, spread: number, alpha: number) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#e8f0ff';
        ctx.beginPath();
        const rIn = 0.36;
        const rOut = 0.94;
        const steps = 6;
        for (let i = 0; i <= steps; i += 1) {
          const a = baseA - spread + (2 * spread * i) / steps;
          const x = Math.cos(a) * platterRx * rOut;
          const y = Math.sin(a) * platterRy * rOut;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = steps; i >= 0; i -= 1) {
          const a = baseA - spread + (2 * spread * i) / steps;
          ctx.lineTo(Math.cos(a) * platterRx * rIn, Math.sin(a) * platterRy * rIn);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };
      drawSheenWedge(sheenAngle, 0.34, 0.12);
      drawSheenWedge(sheenAngle + Math.PI, 0.34, 0.12);
      drawSheenWedge(sheenAngle, 0.12, 0.15);
      drawSheenWedge(sheenAngle + Math.PI, 0.12, 0.15);

      // 4f) Rotating theme-colored Cue marker strip + indicator dot
      const cueCos = Math.cos(angle);
      const cueSin = Math.sin(angle);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cueCos * platterRx * 0.44, cueSin * platterRy * 0.44);
      ctx.lineTo(cueCos * platterRx * 0.88, cueSin * platterRy * 0.88);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cueCos * platterRx * 0.72, cueSin * platterRy * 0.72, 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Subtle layered scratch flash arc along active platter rim (0 shadowBlur)
      if (isScratched) {
        ctx.save();
        ctx.globalAlpha = this.scratchFlash * 0.35;
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4.2;
        ellipsePath(ctx, 0, 0, platterRx + 1.2, platterRy + 0.8, angle - 0.7, angle + 0.7, false);
        ctx.stroke();

        ctx.globalAlpha = this.scratchFlash * 0.92;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.45;
        ellipsePath(ctx, 0, 0, platterRx + 1.2, platterRy + 0.8, angle - 0.55, angle + 0.55, false);
        ctx.stroke();
        ctx.restore();
      }

      // 4g) Center elliptical record paper label + decorative micro print + brushed metal spindle pin
      const labelRx = platterRx * 0.33;
      const labelRy = platterRy * 0.33;
      const labelGrad = ctx.createLinearGradient(-labelRx, -labelRy, labelRx, labelRy);
      labelGrad.addColorStop(0.0, accent);
      labelGrad.addColorStop(1.0, palette.glow);
      ctx.fillStyle = labelGrad;
      ellipsePath(ctx, 0, 0, labelRx, labelRy);
      ctx.fill();

      ctx.strokeStyle = palette.labelRing;
      ctx.lineWidth = 0.85;
      ellipsePath(ctx, 0, 0, labelRx * 0.72, labelRy * 0.72);
      ctx.stroke();

      // Tiny rotating track-title bar on record label
      ctx.strokeStyle = 'rgba(18, 16, 26, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle + 1.2) * labelRx * 0.38, Math.sin(angle + 1.2) * labelRy * 0.38);
      ctx.lineTo(Math.cos(angle + 2.1) * labelRx * 0.38, Math.sin(angle + 2.1) * labelRy * 0.38);
      ctx.stroke();

      // Metallic center spindle pin & top specular dot
      ctx.fillStyle = '#181822';
      ellipsePath(ctx, 0, 0, Math.max(2.6, platterRx * 0.095), Math.max(1.7, platterRy * 0.095));
      ctx.fill();
      ctx.fillStyle = '#e8effc';
      ctx.beginPath();
      ctx.arc(0, -0.4, 1.35, 0, Math.PI * 2);
      ctx.fill();

      // 4h) Outer-upper-corner mini S-shaped brushed-silver tonearm (strictly away from inner-bottom cat paw zone!)
      const gimbalX = sign * (platterRx * 0.8);
      const gimbalY = -platterRy * 0.9;
      const jitter = Math.sin(nowSec * 14 + (side === 'left' ? 0 : 1.7)) * this.beatPulse * 0.9;
      const elbowX = sign * (platterRx * 0.88);
      const elbowY = -platterRy * 0.32;
      const headX = sign * (platterRx * 0.68) + jitter * 0.4;
      const headY = -platterRy * 0.08 + jitter * 0.5;

      // Gimbal metallic ring base
      ctx.fillStyle = '#363b4c';
      ctx.strokeStyle = '#aeb8cc';
      ctx.lineWidth = 1.1;
      ellipsePath(ctx, gimbalX, gimbalY, 5.2, 3.4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d6e0f2';
      ellipsePath(ctx, gimbalX, gimbalY - 0.5, 2.3, 1.5);
      ctx.fill();

      // S-curved tonearm dark shadow + brushed silver tube
      ctx.strokeStyle = 'rgba(10, 10, 16, 0.65)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(gimbalX, gimbalY);
      drawQuadCurve(ctx, elbowX + sign * 3.0, elbowY - 3.5, elbowX, elbowY);
      drawQuadCurve(ctx, elbowX - sign * 2.5, headY - 1.5, headX, headY);
      ctx.stroke();

      ctx.strokeStyle = '#d3dcef';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(gimbalX, gimbalY);
      drawQuadCurve(ctx, elbowX + sign * 3.0, elbowY - 3.5, elbowX, elbowY);
      drawQuadCurve(ctx, elbowX - sign * 2.5, headY - 1.5, headX, headY);
      ctx.stroke();

      // Headshell cartridge & tiny glowing stylus LED
      ctx.save();
      ctx.translate(headX, headY);
      ctx.rotate(sign * 0.55);
      ctx.fillStyle = '#20222f';
      ctx.strokeStyle = '#9eaac2';
      ctx.lineWidth = 0.85;
      roundedRectPath(ctx, -2.2, -3.6, 4.4, 6.8, 1.3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, 2.1, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
    };

    drawEllipticalPlatter('left', -platterCenterX, this.leftDeckAngle, palette.primary);
    drawEllipticalPlatter('right', platterCenterX, this.rightDeckAngle, palette.secondary);

    // 5) Central 2.5D Precision Mixer Section
    const mixerHalfW = Math.max(36, platterCenterX - platterRx - 5.5);
    const mixerW = mixerHalfW * 2;
    const mixerTop = -halfH + 7.2;
    const mixerBot = halfH - 5.2;
    const mixerH = mixerBot - mixerTop;

    // Recessed mixer bay plate
    ctx.fillStyle = 'rgba(8, 9, 15, 0.54)';
    roundedRectPath(ctx, -mixerHalfW, mixerTop, mixerW, mixerH, 4.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(206, 218, 245, 0.16)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // 5a) 2x2 precision rotary EQ knobs (2 on left column, 2 on right column of upper mixer)
    const knobColX = mixerHalfW * 0.72;
    const knobRowY0 = mixerTop + mixerH * 0.17;
    const knobRowY1 = mixerTop + mixerH * 0.39;
    const knobR = Math.max(3.4, Math.min(4.6, mixerW * 0.048));
    const drawKnob = (kx: number, ky: number, phase: number, ringColor: string) => {
      // Metallic knob base shadow
      ctx.fillStyle = '#0d0e16';
      ctx.beginPath();
      ctx.arc(kx, ky + 1.0, knobR + 0.8, 0, Math.PI * 2);
      ctx.fill();

      // Brushed metal skirt
      ctx.fillStyle = '#4e5568';
      ctx.beginPath();
      ctx.arc(kx, ky, knobR + 0.4, 0, Math.PI * 2);
      ctx.fill();

      // Matte charcoal cap
      ctx.fillStyle = '#242636';
      ctx.beginPath();
      ctx.arc(kx, ky - 0.3, knobR * 0.82, 0, Math.PI * 2);
      ctx.fill();

      // Tiny colored indicator tick
      const a = -Math.PI * 0.5 + Math.sin(phase) * 0.95;
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(kx, ky - 0.3);
      ctx.lineTo(kx + Math.cos(a) * knobR * 0.76, ky - 0.3 + Math.sin(a) * knobR * 0.76);
      ctx.stroke();
    };
    drawKnob(-knobColX, knobRowY0, this.djStep * 0.35 + 0.4, palette.primary);
    drawKnob(-knobColX, knobRowY1, this.djStep * 0.25 - 0.5, palette.primary);
    drawKnob(knobColX, knobRowY0, -this.djStep * 0.35 - 0.3, palette.secondary);
    drawKnob(knobColX, knobRowY1, -this.djStep * 0.25 + 0.6, palette.secondary);

    // 5b) Recessed dark-glass segmented stereo level meter (with crisp white peak-hold caps!)
    const meterW = Math.max(28, mixerW * 0.48);
    const meterH = Math.max(22, mixerH * 0.44);
    const meterX = -meterW * 0.5;
    const meterY = mixerTop + 3.5;

    ctx.fillStyle = '#080910';
    roundedRectPath(ctx, meterX, meterY, meterW, meterH, 3.0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 214, 245, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    const segRows = 6;
    const barGapX = 1.8;
    const padInner = 3.0;
    const usableW = meterW - padInner * 2;
    const usableH = meterH - padInner * 2;
    const barW = Math.max(1.8, (usableW - barGapX * (EQ_BAR_COUNT - 1)) / EQ_BAR_COUNT);
    const segGapY = 1.1;
    const segH = Math.max(1.5, (usableH - segGapY * (segRows - 1)) / segRows);

    for (let i = 0; i < EQ_BAR_COUNT; i += 1) {
      const bx = meterX + padInner + i * (barW + barGapX);
      const level = this.eqBars[i];
      const litRows = Math.max(1, Math.round(level * segRows));

      for (let r = 0; r < segRows; r += 1) {
        const sy = meterY + meterH - padInner - (r + 1) * segH - r * segGapY;
        const isLit = r < litRows;
        if (isLit) {
          ctx.fillStyle = r < 2 ? palette.primary : r < 4 ? palette.glow : palette.secondary;
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
        }
        ctx.fillRect(bx, sy, barW, segH);
      }

      // Crisp white peak-hold cap
      const peakFrac = Math.max(0.12, Math.min(1, this.eqPeaks[i]));
      const peakY = meterY + meterH - padInner - peakFrac * usableH;
      ctx.fillStyle = '#f8fbff';
      ctx.fillRect(bx, Math.max(meterY + 1.5, peakY - 1.2), barW, 1.4);
    }

    // Diagonal glass sheen reflection across dark meter window
    ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
    quadPath(
      ctx,
      meterX + 1.5,
      meterY + 1.5,
      meterX + meterW * 0.56,
      meterY + 1.5,
      meterX + meterW * 0.26,
      meterY + meterH - 1.5,
      meterX + 1.5,
      meterY + meterH - 1.5,
    );
    ctx.fill();

    // 5c) Dual mini vertical channel faders flanking the lower-middle mixer
    const faderTrackY = meterY + meterH * 0.72;
    const faderTrackH = Math.max(14, mixerH * 0.34);
    const drawChannelFader = (fx: number, normPos: number) => {
      ctx.fillStyle = '#090a10';
      roundedRectPath(ctx, fx - 1.3, faderTrackY, 2.6, faderTrackH, 1.2);
      ctx.fill();

      const knobY = faderTrackY + (1 - Math.max(0.12, Math.min(0.88, normPos))) * faderTrackH;
      ctx.fillStyle = '#cad4e8';
      roundedRectPath(ctx, fx - 3.6, knobY - 2.0, 7.2, 4.0, 1.1);
      ctx.fill();
      ctx.strokeStyle = '#151620';
      ctx.lineWidth = 0.75;
      ctx.stroke();
      ctx.fillStyle = '#1d1f2b';
      ctx.fillRect(fx - 2.5, knobY - 0.35, 5.0, 0.7);
    };
    drawChannelFader(-knobColX, 0.42 + this.eqBars[1] * 0.45);
    drawChannelFader(knobColX, 0.42 + this.eqBars[EQ_BAR_COUNT - 2] * 0.45);

    // 5d) 2x2 backlit tactile performance pads (Kick / Snare / Hi-Hat / Scratch)
    const padAreaY = meterY + meterH + 3.2;
    const padAreaW = meterW;
    const padGap = 2.4;
    const padW = (padAreaW - padGap) * 0.5;
    const padH = Math.max(5.2, Math.min(7.2, mixerH * 0.11));
    const padColors = [palette.primary, palette.secondary, palette.glow, '#ffe082'];

    for (let idx = 0; idx < 4; idx += 1) {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = -padAreaW * 0.5 + col * (padW + padGap);
      const py = padAreaY + row * (padH + 2.0);
      const flash = this.padFlashes[idx];

      // Dark tactile rubber base
      ctx.fillStyle = '#191a26';
      roundedRectPath(ctx, px, py, padW, padH, 1.8);
      ctx.fill();

      // Backlit translucent glow layer
      ctx.save();
      ctx.globalAlpha = 0.24 + flash * 0.72;
      ctx.fillStyle = padColors[idx];
      roundedRectPath(ctx, px + 0.6, py + 0.6, padW - 1.2, padH - 1.2, 1.4);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = flash > 0.2 ? '#ffffff' : padColors[idx];
      ctx.lineWidth = flash > 0.2 ? 0.95 : 0.65;
      roundedRectPath(ctx, px, py, padW, padH, 1.8);
      ctx.stroke();
    }

    // 5e) Bottom metallic rail + 3D brushed-silver Crossfader sliding with the groove
    const railW = Math.min(mixerW * 0.78, meterW * 1.45);
    const railY = mixerBot - 5.6;

    // Tiny white scale tick marks above rail
    ctx.strokeStyle = 'rgba(216, 226, 248, 0.28)';
    ctx.lineWidth = 0.75;
    for (let t = -2; t <= 2; t += 1) {
      const tx = (t / 2) * (railW * 0.44);
      ctx.beginPath();
      ctx.moveTo(tx, railY - 2.6);
      ctx.lineTo(tx, railY - 0.8);
      ctx.stroke();
    }

    // Recessed crossfader channel track
    ctx.fillStyle = '#07080e';
    roundedRectPath(ctx, -railW * 0.5, railY, railW, 2.8, 1.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(195, 208, 238, 0.22)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // 3D brushed-silver crossfader cap
    const cfX = this.crossfaderPos * (railW * 0.36);
    const cfGrad = ctx.createLinearGradient(cfX - 5.5, railY - 3.2, cfX + 5.5, railY + 5.8);
    cfGrad.addColorStop(0.0, '#eef3fc');
    cfGrad.addColorStop(0.5, '#b2bdd2');
    cfGrad.addColorStop(1.0, '#6c768c');
    ctx.fillStyle = cfGrad;
    roundedRectPath(ctx, cfX - 5.2, railY - 3.0, 10.4, 8.6, 2.0);
    ctx.fill();
    ctx.strokeStyle = '#12131d';
    ctx.lineWidth = 1.0;
    ctx.stroke();

    // Center grip line on crossfader cap
    ctx.fillStyle = this.scratchFlash > 0.2 ? palette.secondary : '#1a1c28';
    ctx.fillRect(cfX - 0.7, railY - 1.8, 1.4, 6.2);

    ctx.restore();
  }

  /**
   * Layer 4.95 foreground musical notes rising gracefully above the struck piano key / vinyl platter & paws.
   * Outlined with translucent deep ink so notes stay razor-sharp on both pure-white and pure-black wallpapers.
   */
  private drawFloatingParticles(deck: CustomDeskDeckContext): void {
    const { ctx } = deck;
    if (this.particles.length === 0) return;

    const geomW = this.state.mode === 'dj' ? deck.kbWidth * 1.14 : deck.kbWidth * 1.08;
    const geomH =
      this.state.mode === 'dj'
        ? Math.max(deck.kbHeight * 1.12, 82)
        : Math.max(deck.kbHeight * 1.06, 78);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i];
      const t = Math.max(0, Math.min(1, p.age / p.life));
      const fadeIn = t < 0.16 ? t / 0.16 : 1;
      const fadeOut = t > 0.45 ? Math.max(0, 1 - (t - 0.45) / 0.55) : 1;
      const alpha = fadeIn * fadeOut;
      if (alpha <= 0.01) continue;

      const worldOrigin = deck.localToWorld(p.deckU * geomW, p.deckV * geomH);
      const px = worldOrigin.x + p.driftX;
      const py = worldOrigin.y + p.driftY;
      const popScale = t < 0.18 ? 0.72 + (t / 0.18) * 0.34 : 1.06 - t * 0.14;
      const fontSize = Math.max(10, Math.round(p.size * popScale));

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.tilt + Math.sin(p.age * 4.2 + p.swayPhase) * 0.08);
      ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;

      // Translucent deep-ink outline ensures clarity against both light & dark wallpapers (0 shadowBlur)
      if (typeof ctx.strokeText === 'function') {
        ctx.globalAlpha = alpha * 0.62;
        ctx.strokeStyle = this.state.mode === 'piano' ? 'rgba(34, 21, 14, 0.82)' : 'rgba(14, 13, 24, 0.85)';
        ctx.lineWidth = 3.0;
        ctx.strokeText(p.symbol, 0, 0);
      }

      ctx.globalAlpha = alpha * 0.94;
      ctx.fillStyle = p.color;
      ctx.fillText(p.symbol, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  public dispose(): void {
    this.disposed = true;
    this.pressedKeys = [];
    this.particles = [];
    this.lastPianoCue = null;
    this.lastDjCue = null;
    this.padFlashes = [0, 0, 0, 0];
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
