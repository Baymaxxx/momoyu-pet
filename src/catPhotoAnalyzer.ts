import {
  computeStudioHeadWidth,
  getDefaultJawSquarenessForFaceShape,
  type CatFaceShape,
  type CatPattern,
  type CatSkinConfig,
  type CatSpot,
} from './catSkins.ts';

export type PhotoStyleMode = 'storybook' | 'faithful';
export type DemoCatPresetId = 'orange-chonk' | 'calico-lady' | 'tuxedo-hetero';

export interface PhotoCropAdjust {
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
}

export interface AnalyzeCatPixelsOptions {
  style?: PhotoStyleMode;
  baseName?: string;
}

export interface CatPhotoRegionSummary {
  hex: string;
  r: number;
  g: number;
  b: number;
  h: number;
  s: number;
  l: number;
  count: number;
}

export interface CatPhotoAnalysisResult {
  skin: CatSkinConfig;
  storybookSkin: CatSkinConfig;
  faithfulSkin: CatSkinConfig;
  style: PhotoStyleMode;
  pattern: CatPattern;
  coatLabel: string;
  jobTitle: string;
  suggestedName: string;
  confidence: 'high' | 'medium' | 'low';
  confidenceNote: string;
  heterochromia: boolean;
  eyeSummary: string;
  tags: string[];
  palettePreview: string[];
  regions: {
    crown: CatPhotoRegionSummary;
    forehead: CatPhotoRegionSummary;
    leftCheek: CatPhotoRegionSummary;
    rightCheek: CatPhotoRegionSummary;
    chinChest: CatPhotoRegionSummary;
  };
}

export interface DemoCatPresetMeta {
  id: DemoCatPresetId;
  name: string;
  subtitle: string;
  coatPreview: string;
  accentPreview: string;
}

export const DEMO_CAT_PRESETS: readonly DemoCatPresetMeta[] = [
  {
    id: 'orange-chonk',
    name: '橘白大胖',
    subtitle: '焦糖虎斑 · 圆胖脸',
    coatPreview: '#eba053',
    accentPreview: '#faf5ec',
  },
  {
    id: 'calico-lady',
    name: '三花小主',
    subtitle: '奶油三花 · 翡翠眼',
    coatPreview: '#faf5ec',
    accentPreview: '#e68c44',
  },
  {
    id: 'tuxedo-hetero',
    name: '异瞳奶牛',
    subtitle: '燕尾礼服 · 蓝金异瞳',
    coatPreview: '#2b2522',
    accentPreview: '#4999f0',
  },
];

export const CAT_WORK_TITLES: readonly string[] = [
  '键盘监工长',
  '首席呼噜官',
  '工位摸鱼督导',
  '午休氛围总监',
  '干饭日程官',
  '工位招财首席',
  '暖手宝质检员',
  '灵感捕捉专员',
  '准点下班督察',
  '茶水间巡检官',
];

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Hsl {
  h: number;
  s: number;
  l: number;
}

interface RegionAcc {
  sumR: number;
  sumG: number;
  sumB: number;
  sumL: number;
  sumS: number;
  count: number;
  pixels: number[]; // packed [r, g, b, l*1000]
}

interface EyeSampleResult {
  detected: boolean;
  rgb: Rgb;
  hsl: Hsl;
  topHex: string;
  bottomHex: string;
  label: string;
}

const VALID_SPOT_PARTS: Readonly<Record<string, CatSpot['part']>> = {
  head: 'head',
  body: 'body',
  leftArm: 'leftArm',
  rightArm: 'rightArm',
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function rgbToHex(r: number, g: number, b: number): string {
  const cr = clamp(Math.round(r), 0, 255);
  const cg = clamp(Math.round(g), 0, 255);
  const cb = clamp(Math.round(b), 0, 255);
  return `#${((1 << 24) | (cr << 16) | (cg << 8) | cb).toString(16).slice(1)}`;
}

function hexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return { r: 235, g: 222, b: 204 };
  const n = parseInt(m[1], 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function rgbToHsl(r: number, g: number, b: number): Hsl {
  const rn = clamp(r, 0, 255) / 255;
  const gn = clamp(g, 0, 255) / 255;
  const bn = clamp(b, 0, 255) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 1e-6) {
    return { h: 0, s: 0, l };
  }
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = (gn - bn) / d + (gn < bn ? 6 : 0);
  } else if (max === gn) {
    h = (bn - rn) / d + 2;
  } else {
    h = (rn - gn) / d + 4;
  }
  h *= 60;
  return { h: (h + 360) % 360, s, l };
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = clamp(s, 0, 1);
  const ln = clamp(l, 0, 1);
  if (sn < 1e-6) {
    const v = Math.round(ln * 255);
    return { r: v, g: v, b: v };
  }
  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;
  const hue2rgb = (t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: Math.round(hue2rgb(hn + 1 / 3) * 255),
    g: Math.round(hue2rgb(hn) * 255),
    b: Math.round(hue2rgb(hn - 1 / 3) * 255),
  };
}

function colorDist(a: Rgb, b: Rgb): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11) * 1.732;
}

function hueDistance(h1: number, h2: number): number {
  const d = Math.abs(h1 - h2) % 360;
  return d > 180 ? 360 - d : d;
}

function blendRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp(t, 0, 1);
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

function shiftHexLuminance(hex: string, deltaL: number): string {
  const rgb = hexToRgb(hex);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const out = hslToRgb(hsl.h, hsl.s, clamp(hsl.l + deltaL, 0.06, 0.97));
  return rgbToHex(out.r, out.g, out.b);
}

function shiftHexRgb(hex: string, delta: number): string {
  const rgb = hexToRgb(hex);
  return rgbToHex(rgb.r + delta, rgb.g + delta, rgb.b + delta);
}

function rgbChroma(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return (max - min) / 255;
}

/** Harmonizes a raw sampled coat color into warm storybook Morandi palette. */
function harmonizeStorybookFur(rgb: Rgb): string {
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const chroma = rgbChroma(rgb.r, rgb.g, rgb.b);
  // Very light / white fur -> warm cream parchment
  if (hsl.l >= 0.78 && chroma <= 0.18) {
    const warmWhite = blendRgb(rgb, { r: 250, g: 245, b: 236 }, 0.65);
    return rgbToHex(warmWhite.r, warmWhite.g, warmWhite.b);
  }
  // Very dark / black fur -> soft warm walnut charcoal (keeps silhouette gentle on desktop)
  if (hsl.l <= 0.19 && chroma <= 0.12) {
    const warmCharcoal = blendRgb(rgb, { r: 43, g: 37, b: 34 }, 0.58);
    return rgbToHex(warmCharcoal.r, warmCharcoal.g, warmCharcoal.b);
  }
  // General coat: soften extreme saturation and gently kiss with cream parchment warmth
  const nextS = hsl.s > 0.56 ? 0.56 + (hsl.s - 0.56) * 0.30 : hsl.s * 0.92;
  const nextL = clamp(hsl.l * 0.94 + 0.045, 0.14, 0.94);
  const softRgb = hslToRgb(hsl.h, clamp(nextS, 0, 0.72), nextL);
  const warmed = blendRgb(softRgb, { r: 248, g: 240, b: 226 }, 0.14);
  return rgbToHex(warmed.r, warmed.g, warmed.b);
}

/** Faithful photo tone: preserves original hue & brightness with gentle safety clamp for legibility. */
function cleanFaithfulFur(rgb: Rgb): string {
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  if (hsl.l < 0.08) {
    const lifted = hslToRgb(hsl.h, Math.min(hsl.s, 0.25), 0.10);
    return rgbToHex(lifted.r, lifted.g, lifted.b);
  }
  if (hsl.l > 0.96 && hsl.s < 0.10) {
    return '#f9f7f3';
  }
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

function createRegionAcc(): RegionAcc {
  return {
    sumR: 0,
    sumG: 0,
    sumB: 0,
    sumL: 0,
    sumS: 0,
    count: 0,
    pixels: [],
  };
}

function addRegionPixel(acc: RegionAcc, r: number, g: number, b: number, hsl: Hsl): void {
  acc.sumR += r;
  acc.sumG += g;
  acc.sumB += b;
  acc.sumL += hsl.l;
  acc.sumS += hsl.s;
  acc.count += 1;
  acc.pixels.push(r, g, b, Math.round(hsl.l * 1000));
}

/** Computes robust representative color of a region (dominant luminance cluster to suppress specular glare). */
function summarizeRegion(acc: RegionAcc, fallback: Rgb): CatPhotoRegionSummary {
  if (acc.count === 0) {
    const fh = rgbToHsl(fallback.r, fallback.g, fallback.b);
    return {
      hex: rgbToHex(fallback.r, fallback.g, fallback.b),
      r: fallback.r,
      g: fallback.g,
      b: fallback.b,
      h: fh.h,
      s: fh.s,
      l: fh.l,
      count: 0,
    };
  }
  // 8-bin luminance histogram to pick dominant tone cluster and resist isolated noise
  const binsR = [0, 0, 0, 0, 0, 0, 0, 0];
  const binsG = [0, 0, 0, 0, 0, 0, 0, 0];
  const binsB = [0, 0, 0, 0, 0, 0, 0, 0];
  const binsC = [0, 0, 0, 0, 0, 0, 0, 0];
  const total = acc.pixels.length;
  for (let i = 0; i < total; i += 4) {
    const r = acc.pixels[i];
    const g = acc.pixels[i + 1];
    const b = acc.pixels[i + 2];
    const lIdx = clamp(Math.floor((acc.pixels[i + 3] / 1000) * 8), 0, 7);
    binsR[lIdx] += r;
    binsG[lIdx] += g;
    binsB[lIdx] += b;
    binsC[lIdx] += 1;
  }
  let bestBin = 0;
  let bestWeight = -1;
  for (let k = 0; k < 8; k += 1) {
    const neighborWeight =
      binsC[k] + (k > 0 ? binsC[k - 1] * 0.45 : 0) + (k < 7 ? binsC[k + 1] * 0.45 : 0);
    if (neighborWeight > bestWeight) {
      bestWeight = neighborWeight;
      bestBin = k;
    }
  }
  let sumR = binsR[bestBin];
  let sumG = binsG[bestBin];
  let sumB = binsB[bestBin];
  let sumC = binsC[bestBin];
  if (bestBin > 0 && binsC[bestBin - 1] >= binsC[bestBin] * 0.35) {
    sumR += binsR[bestBin - 1];
    sumG += binsG[bestBin - 1];
    sumB += binsB[bestBin - 1];
    sumC += binsC[bestBin - 1];
  }
  if (bestBin < 7 && binsC[bestBin + 1] >= binsC[bestBin] * 0.35) {
    sumR += binsR[bestBin + 1];
    sumG += binsG[bestBin + 1];
    sumB += binsB[bestBin + 1];
    sumC += binsC[bestBin + 1];
  }
  const r = sumC > 0 ? sumR / sumC : acc.sumR / acc.count;
  const g = sumC > 0 ? sumG / sumC : acc.sumG / acc.count;
  const b = sumC > 0 ? sumB / sumC : acc.sumB / acc.count;
  const hsl = rgbToHsl(r, g, b);
  return {
    hex: rgbToHex(r, g, b),
    r,
    g,
    b,
    h: hsl.h,
    s: hsl.s,
    l: hsl.l,
    count: acc.count,
  };
}

function classifyEyeTone(rgb: Rgb, style: PhotoStyleMode): { topHex: string; bottomHex: string; label: string } {
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  let label = '琥珀金';
  let topHex = '#e8a238';

  if (hsl.h >= 175 && hsl.h <= 250 && hsl.s >= 0.24) {
    label = hsl.l > 0.58 ? '浅湖蓝' : '冰海蓝';
    topHex = style === 'storybook' ? (hsl.l > 0.58 ? '#5bb6e8' : '#4690e6') : rgbToHex(rgb.r, rgb.g, rgb.b);
  } else if (hsl.h > 85 && hsl.h < 175 && hsl.s >= 0.22) {
    label = hsl.h > 140 ? '琉璃青' : '翡翠绿';
    topHex = style === 'storybook' ? (hsl.h > 140 ? '#48b2a8' : '#55ab57') : rgbToHex(rgb.r, rgb.g, rgb.b);
  } else if (hsl.h >= 52 && hsl.h <= 85 && hsl.s >= 0.24) {
    label = '青柠绿';
    topHex = style === 'storybook' ? '#88c44a' : rgbToHex(rgb.r, rgb.g, rgb.b);
  } else if (hsl.h >= 15 && hsl.h < 52 && hsl.s >= 0.24) {
    label = hsl.l < 0.38 ? '暖茶棕' : hsl.h < 28 ? '蜂蜜橘' : '琥珀金';
    topHex =
      style === 'storybook'
        ? hsl.l < 0.38
          ? '#966238'
          : hsl.h < 28
            ? '#e58038'
            : '#e8a238'
        : rgbToHex(rgb.r, rgb.g, rgb.b);
  } else if (hsl.s < 0.24 && hsl.l >= 0.42) {
    label = '银月灰';
    topHex = style === 'storybook' ? '#8ea0b5' : rgbToHex(rgb.r, rgb.g, rgb.b);
  } else {
    label = '琥珀金';
    topHex = style === 'storybook' ? '#e8a238' : rgbToHex(rgb.r, rgb.g, rgb.b);
  }

  if (style === 'faithful') {
    const fHsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
    const boosted = hslToRgb(fHsl.h, clamp(fHsl.s * 1.12, 0.22, 0.92), clamp(fHsl.l, 0.28, 0.68));
    topHex = rgbToHex(boosted.r, boosted.g, boosted.b);
  }
  const bottomHex = shiftHexRgb(topHex, 36);
  return { topHex, bottomHex, label };
}

function sampleEyeBox(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  x0Frac: number,
  x1Frac: number,
  y0Frac: number,
  y1Frac: number,
  surroundingFur: Rgb,
  style: PhotoStyleMode,
): EyeSampleResult {
  const x0 = clamp(Math.floor(x0Frac * width), 0, width - 1);
  const x1 = clamp(Math.ceil(x1Frac * width), x0 + 1, width);
  const y0 = clamp(Math.floor(y0Frac * height), 0, height - 1);
  const y1 = clamp(Math.ceil(y1Frac * height), y0 + 1, height);

  const candidates: Array<{ score: number; r: number; g: number; b: number; s: number; l: number }> = [];
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const idx = (y * width + x) * 4;
      if (rgba[idx + 3] < 128) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const hsl = rgbToHsl(r, g, b);
      const chroma = rgbChroma(r, g, b);
      // Skip black pupil center, white fur/glare, and near-achromatic fur pixels
      if (hsl.l < 0.16 || hsl.l > 0.80 || chroma < 0.15) continue;
      const dist = colorDist({ r, g, b }, surroundingFur);
      // Require clear separation from surrounding fur so orange fur around eyelids never contaminates iris
      const surrHsl = rgbToHsl(surroundingFur.r, surroundingFur.g, surroundingFur.b);
      const surrIsWarmOrange = surrHsl.h >= 12 && surrHsl.h <= 52 && surrHsl.s >= 0.30;
      const isBlueOrGreen = hsl.h >= 72 && hsl.h <= 255 && hsl.s >= 0.28 && chroma >= 0.16;
      const isVividAmber =
        hsl.h >= 24 &&
        hsl.h < 72 &&
        hsl.s >= 0.45 &&
        chroma >= 0.26 &&
        hsl.l >= 0.34 &&
        hsl.l <= 0.74 &&
        (!surrIsWarmOrange || dist >= 36);
      if (!isBlueOrGreen && !isVividAmber && (dist < 44 || hsl.s < 0.32)) continue;
      if (dist < 28 && !isBlueOrGreen) continue;
      const score = chroma * 1.15 + hsl.s * 0.95 + (dist / 255) * 0.95 + (isBlueOrGreen ? 0.42 : 0);
      candidates.push({ score, r, g, b, s: hsl.s, l: hsl.l });
    }
  }

  const minPixels = Math.max(4, Math.floor((x1 - x0) * (y1 - y0) * 0.025));
  if (candidates.length < minPixels) {
    const fallbackRgb: Rgb = { r: 232, g: 162, b: 56 };
    const tone = classifyEyeTone(fallbackRgb, style);
    return {
      detected: false,
      rgb: fallbackRgb,
      hsl: rgbToHsl(fallbackRgb.r, fallbackRgb.g, fallbackRgb.b),
      topHex: tone.topHex,
      bottomHex: tone.bottomHex,
      label: tone.label,
    };
  }

  candidates.sort((a, b) => b.score - a.score);
  const take = Math.max(minPixels, Math.floor(candidates.length * 0.42));
  // Pick the dominant hue sector among top iris candidates so stray eyelid fur never averages into the iris
  const sectorScore = [0, 0, 0, 0, 0, 0];
  const sectorR = [0, 0, 0, 0, 0, 0];
  const sectorG = [0, 0, 0, 0, 0, 0];
  const sectorB = [0, 0, 0, 0, 0, 0];
  const sectorCnt = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < take; i += 1) {
    const c = candidates[i];
    const ch = rgbToHsl(c.r, c.g, c.b).h;
    const sec = clamp(Math.floor(ch / 60), 0, 5);
    sectorScore[sec] += c.score;
    sectorR[sec] += c.r;
    sectorG[sec] += c.g;
    sectorB[sec] += c.b;
    sectorCnt[sec] += 1;
  }
  let bestSec = 0;
  for (let sec = 1; sec < 6; sec += 1) {
    if (sectorScore[sec] > sectorScore[bestSec]) bestSec = sec;
  }
  const cnt = Math.max(1, sectorCnt[bestSec]);
  const avg: Rgb = { r: sectorR[bestSec] / cnt, g: sectorG[bestSec] / cnt, b: sectorB[bestSec] / cnt };
  const tone = classifyEyeTone(avg, style);
  return {
    detected: true,
    rgb: avg,
    hsl: rgbToHsl(avg.r, avg.g, avg.b),
    topHex: tone.topHex,
    bottomHex: tone.bottomHex,
    label: tone.label,
  };
}

function defaultEyeForPattern(pattern: CatPattern, furL: number): Rgb {
  if (pattern === 'siamese') return { r: 68, g: 146, b: 236 }; // ice blue
  if (pattern === 'calico') return { r: 85, g: 171, b: 87 }; // emerald
  if (pattern === 'tuxedo') return { r: 108, g: 184, b: 64 }; // lively green
  if (furL < 0.26) return { r: 186, g: 204, b: 64 }; // black cat golden-lime
  if (pattern === 'shaded' && furL > 0.65) return { r: 72, g: 178, b: 168 }; // teal
  return { r: 232, g: 162, b: 56 }; // warm amber
}

function inferEarInnerColor(furRgb: Rgb, style: PhotoStyleMode): string {
  const hsl = rgbToHsl(furRgb.r, furRgb.g, furRgb.b);
  if (hsl.l < 0.24) {
    return style === 'storybook' ? '#9e7a82' : '#7f626a';
  }
  if (hsl.h >= 15 && hsl.h <= 52 && hsl.s >= 0.30) {
    return style === 'storybook' ? '#f4c0b5' : '#eab1a6';
  }
  return style === 'storybook' ? '#f2bfc6' : '#e9aeb8';
}

function chooseCoatLabel(
  pattern: CatPattern,
  furRgb: Rgb,
  secondaryRgb: Rgb,
  heterochromia: boolean,
): { coatLabel: string; shortCoatTag: string; suggestedName: string } {
  const furHsl = rgbToHsl(furRgb.r, furRgb.g, furRgb.b);
  const secHsl = rgbToHsl(secondaryRgb.r, secondaryRgb.g, secondaryRgb.b);
  let base = '软糯小猫';
  let shortTag = '纯色软毛';
  let suggestedName = '糯米团子';

  if (pattern === 'calico') {
    base = '温暖三花';
    shortTag = '三花花色';
    suggestedName = '三花小主';
  } else if (pattern === 'siamese') {
    base = furHsl.l > 0.80 && secHsl.l > 0.38 ? '布偶重点色' : '挖煤暹罗';
    shortTag = base;
    suggestedName = base === '布偶重点色' ? '海盐布偶' : '焦糖暹罗';
  } else if (pattern === 'tuxedo') {
    base = '奶牛礼服';
    shortTag = '奶牛礼服';
    suggestedName = '奶牛小爵';
  } else if (pattern === 'tabby') {
    const isOrange = furHsl.h >= 14 && furHsl.h <= 52 && furHsl.s >= 0.30;
    const isSilver = furHsl.s < 0.22;
    base = isOrange ? '暖橘虎斑' : isSilver ? '银灰狸花' : '焦糖狸花';
    shortTag = base;
    suggestedName = isOrange ? '大橘团子' : isSilver ? '银雾狸花' : '小虎斑';
  } else if (pattern === 'bicolor') {
    const isOrangePatch = secHsl.h >= 14 && secHsl.h <= 52 && secHsl.s >= 0.28;
    const isBlueGray = secHsl.s < 0.24 && secHsl.l > 0.30 && secHsl.l < 0.72;
    base = isOrangePatch ? '橘白双色' : isBlueGray ? '蓝白双色' : '奶牛双色';
    shortTag = base;
    suggestedName = isOrangePatch ? '橘白大胖' : isBlueGray ? '蓝白起司' : '奥利奥';
  } else if (pattern === 'shaded') {
    const isGold = furHsl.h >= 22 && furHsl.h <= 56 && furHsl.s >= 0.24;
    base = isGold ? '招财金渐层' : '银雾渐层';
    shortTag = base;
    suggestedName = isGold ? '金渐层宝' : '银雾团子';
  } else {
    if (furHsl.l <= 0.25) {
      base = '暖炭小黑';
      shortTag = '纯黑亮毛';
      suggestedName = '煤球小黑';
    } else if (furHsl.l >= 0.78 && furHsl.s <= 0.25) {
      base = '雪白奶团';
      shortTag = '纯白软毛';
      suggestedName = '棉花糖';
    } else if (furHsl.h >= 14 && furHsl.h <= 52 && furHsl.s >= 0.30) {
      base = '软糯大橘';
      shortTag = '暖橘纯色';
      suggestedName = '橘子汽水';
    } else if (furHsl.s <= 0.24) {
      base = '蓝灰胖猫';
      shortTag = '英短蓝灰';
      suggestedName = '雾蓝小胖';
    } else {
      base = '奶油甜猫';
      shortTag = '奶油纯色';
      suggestedName = '焦糖布丁';
    }
  }

  return {
    coatLabel: heterochromia ? `${base} · 异瞳` : base,
    shortCoatTag: shortTag,
    suggestedName: heterochromia && pattern === 'tuxedo' ? '异瞳奶牛' : suggestedName,
  };
}

function chooseJobTitle(
  pattern: CatPattern,
  faceShape: CatFaceShape,
  heterochromia: boolean,
  furL: number,
): string {
  if (heterochromia) return '灵感捕捉专员';
  if (pattern === 'tuxedo') return '工位摸鱼督导';
  if (pattern === 'calico') return '午休氛围总监';
  if (pattern === 'siamese') return '暖手宝质检员';
  if (pattern === 'shaded') return '工位招财首席';
  if (pattern === 'tabby') return faceShape === 'wide' ? '干饭日程官' : '首席呼噜官';
  if (pattern === 'bicolor') return faceShape === 'wide' ? '键盘监工长' : '准点下班督察';
  if (furL <= 0.25) return '键盘监工长';
  if (faceShape === 'wide') return '干饭日程官';
  if (faceShape === 'fox') return '茶水间巡检官';
  return '首席呼噜官';
}

function buildSpotsFromPhoto(
  pattern: CatPattern,
  furRgb: Rgb,
  regions: {
    crown: CatPhotoRegionSummary;
    forehead: CatPhotoRegionSummary;
    leftCheek: CatPhotoRegionSummary;
    rightCheek: CatPhotoRegionSummary;
    chinChest: CatPhotoRegionSummary;
  },
  asymmetry: {
    leftForehead: CatPhotoRegionSummary;
    rightForehead: CatPhotoRegionSummary;
  },
  style: PhotoStyleMode,
): CatSpot[] {
  const spots: CatSpot[] = [];
  const toColor = (rgb: Rgb) => (style === 'storybook' ? harmonizeStorybookFur(rgb) : cleanFaithfulFur(rgb));

  // 1. Forehead asymmetric patch (left vs right brow/bangs)
  const fhLrDiff = colorDist(asymmetry.leftForehead, asymmetry.rightForehead);
  const leftFhDiffMain = colorDist(asymmetry.leftForehead, furRgb);
  const rightFhDiffMain = colorDist(asymmetry.rightForehead, furRgb);
  if (fhLrDiff >= 34 && (leftFhDiffMain >= 38 || rightFhDiffMain >= 38)) {
    const pickLeft = leftFhDiffMain >= rightFhDiffMain;
    const chosen = pickLeft ? asymmetry.leftForehead : asymmetry.rightForehead;
    spots.push({
      part: 'head',
      x: pickLeft ? -0.34 : 0.34,
      y: -0.46,
      rx: 15,
      ry: 11,
      rotation: pickLeft ? -0.22 : 0.22,
      color: toColor(chosen),
      opacity: 0.78,
    });
  } else if (
    pattern !== 'solid' &&
    pattern !== 'siamese' &&
    colorDist(regions.forehead, furRgb) >= 52 &&
    regions.forehead.l < 0.72
  ) {
    spots.push({
      part: 'head',
      x: 0.04,
      y: -0.52,
      rx: 13,
      ry: 9,
      rotation: 0.06,
      color: toColor(regions.forehead),
      opacity: 0.72,
    });
  }

  // 2. Cheek asymmetric patches
  const cheekLrDiff = colorDist(regions.leftCheek, regions.rightCheek);
  const leftCheekDiffMain = colorDist(regions.leftCheek, furRgb);
  const rightCheekDiffMain = colorDist(regions.rightCheek, furRgb);

  if (cheekLrDiff >= 34 && leftCheekDiffMain >= 40) {
    spots.push({
      part: 'head',
      x: -0.46,
      y: 0.12,
      rx: 13,
      ry: 10,
      rotation: -0.18,
      color: toColor(regions.leftCheek),
      opacity: 0.76,
    });
  }
  if (cheekLrDiff >= 34 && rightCheekDiffMain >= 40 && spots.length < 3) {
    spots.push({
      part: 'head',
      x: 0.46,
      y: 0.14,
      rx: 13,
      ry: 10,
      rotation: 0.18,
      color: toColor(regions.rightCheek),
      opacity: 0.76,
    });
  }

  // 3. Body side spot when calico / asymmetric bicolor has distinct patch color and room left
  if ((pattern === 'calico' || (pattern === 'bicolor' && cheekLrDiff >= 30)) && spots.length < 3) {
    const bodyPatchSrc =
      leftCheekDiffMain >= rightCheekDiffMain ? regions.leftCheek : regions.rightCheek;
    if (colorDist(bodyPatchSrc, furRgb) >= 36) {
      spots.push({
        part: 'body',
        x: leftCheekDiffMain >= rightCheekDiffMain ? -0.34 : 0.34,
        y: 0.44,
        rx: 16,
        ry: 13,
        rotation: leftCheekDiffMain >= rightCheekDiffMain ? -0.16 : 0.16,
        color: toColor(bodyPatchSrc),
        opacity: 0.74,
      });
    }
  }

  return spots.slice(0, 3);
}

/**
 * Pure offline pixel-matrix cat coat / eye / contour analyzer.
 * Safe in both browser (Safari 13+) and Node (--experimental-strip-types) without Canvas APIs.
 */
export function analyzeCatPixels(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options?: AnalyzeCatPixelsOptions,
): CatPhotoAnalysisResult {
  const style: PhotoStyleMode = options?.style === 'faithful' ? 'faithful' : 'storybook';
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));

  // 1. Estimate corner background color & uniformity
  let bgSumR = 0;
  let bgSumG = 0;
  let bgSumB = 0;
  let bgCount = 0;
  const bgSamples: number[] = [];
  for (let y = 0; y < h; y += 1) {
    const ny = (y + 0.5) / h;
    if (ny >= 0.14 && ny <= 0.86) continue;
    for (let x = 0; x < w; x += 1) {
      const nx = (x + 0.5) / w;
      if (nx >= 0.14 && nx <= 0.86) continue;
      const idx = (y * w + x) * 4;
      if (rgba[idx + 3] < 128) continue;
      bgSumR += rgba[idx];
      bgSumG += rgba[idx + 1];
      bgSumB += rgba[idx + 2];
      bgCount += 1;
      bgSamples.push(rgba[idx], rgba[idx + 1], rgba[idx + 2]);
    }
  }
  const bgRgb: Rgb =
    bgCount > 0 ? { r: bgSumR / bgCount, g: bgSumG / bgCount, b: bgSumB / bgCount } : { r: 245, g: 245, b: 245 };
  let bgVar = 0;
  if (bgCount > 0) {
    for (let i = 0; i < bgSamples.length; i += 3) {
      const d = colorDist({ r: bgSamples[i], g: bgSamples[i + 1], b: bgSamples[i + 2] }, bgRgb);
      bgVar += d * d;
    }
    bgVar = Math.sqrt(bgVar / bgCount);
  }
  const hasUniformBg = bgCount >= 8 && bgVar <= 28;

  // 2. Five-zone + muzzle + forehead-split sampling inside center ellipse
  const crownAcc = createRegionAcc();
  const foreheadAcc = createRegionAcc();
  const leftFhAcc = createRegionAcc();
  const rightFhAcc = createRegionAcc();
  const leftCheekAcc = createRegionAcc();
  const rightCheekAcc = createRegionAcc();
  const chinChestAcc = createRegionAcc();
  const muzzleAcc = createRegionAcc();
  const outerRingAcc = createRegionAcc();
  const allCatAcc = createRegionAcc();

  // Semantic buckets across the cat head (excluding eye iris hotspots)
  let whiteCount = 0;
  let whiteR = 0;
  let whiteG = 0;
  let whiteB = 0;

  let darkCount = 0;
  let darkR = 0;
  let darkG = 0;
  let darkB = 0;

  let orangeCount = 0;
  let orangeR = 0;
  let orangeG = 0;
  let orangeB = 0;

  let midColorCount = 0;
  let midColorR = 0;
  let midColorG = 0;
  let midColorB = 0;

  let validCatPixels = 0;
  let bgLeakPixels = 0;

  // Foreground shape moments for faceShape inference
  let fgCount = 0;
  let fgSumX = 0;
  let fgSumY = 0;
  let fgSumX2 = 0;
  let fgSumY2 = 0;
  let fgUpperCount = 0;
  let fgUpperSumX2 = 0;
  let fgLowerCount = 0;
  let fgLowerSumX2 = 0;
  let centerEllipTotal = 0;
  let centerEllipFg = 0;

  // Precompute pixel count for fallback when an entire cat is ultra-dark or ultra-bright
  let nonExtremeCount = 0;
  for (let y = 0; y < h; y += 2) {
    const ny = (y + 0.5) / h;
    for (let x = 0; x < w; x += 2) {
      const nx = (x + 0.5) / w;
      const dx = (nx - 0.5) / 0.36;
      const dy = (ny - 0.52) / 0.38;
      if (dx * dx + dy * dy > 1.0) continue;
      const idx = (y * w + x) * 4;
      if (rgba[idx + 3] < 128) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      if (!((r <= 3 && g <= 3 && b <= 3) || (r >= 253 && g >= 253 && b >= 253))) {
        nonExtremeCount += 1;
      }
    }
  }
  const allowFilterExtremes = nonExtremeCount >= Math.max(24, (w * h) * 0.025);

  for (let y = 0; y < h; y += 1) {
    const ny = (y + 0.5) / h;
    for (let x = 0; x < w; x += 1) {
      const nx = (x + 0.5) / w;
      const idx = (y * w + x) * 4;
      const a = rgba[idx + 3];
      if (a < 128) continue;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];

      const bgDiff = colorDist({ r, g, b }, bgRgb);
      // Sample main face silhouette (ny in [0.22..0.88]) excluding upright ear tips so aspect ratio measures true face width
      if (hasUniformBg && nx >= 0.08 && nx <= 0.92 && ny >= 0.22 && ny <= 0.88 && bgDiff > 28) {
        fgCount += 1;
        fgSumX += nx;
        fgSumY += ny;
        fgSumX2 += nx * nx;
        fgSumY2 += ny * ny;
        if (ny >= 0.30 && ny <= 0.52) {
          fgUpperCount += 1;
          fgUpperSumX2 += (nx - 0.5) * (nx - 0.5);
        } else if (ny >= 0.58 && ny <= 0.82) {
          fgLowerCount += 1;
          fgLowerSumX2 += (nx - 0.5) * (nx - 0.5);
        }
      }

      const dx = (nx - 0.5) / 0.36;
      const dy = (ny - 0.52) / 0.38;
      const ellipD = dx * dx + dy * dy;
      if (ellipD <= 0.65) {
        centerEllipTotal += 1;
        if (bgDiff > 28) centerEllipFg += 1;
      }
      if (ellipD > 1.0) continue;

      if (hasUniformBg && ellipD > 0.72 && bgDiff < 20) {
        bgLeakPixels += 1;
        continue;
      }

      if (allowFilterExtremes && ((r <= 3 && g <= 3 && b <= 3) || (r >= 253 && g >= 253 && b >= 253))) {
        continue;
      }

      const hsl = rgbToHsl(r, g, b);
      const chroma = rgbChroma(r, g, b);

      // Avoid letting vivid blue/green iris pixels inside eye boxes pollute fur color stats
      const inLeftEye = nx >= 0.29 && nx <= 0.43 && ny >= 0.39 && ny <= 0.52;
      const inRightEye = nx >= 0.57 && nx <= 0.71 && ny >= 0.39 && ny <= 0.52;
      const inEyeCore = inLeftEye || inRightEye;
      const isVividEyeHue = inEyeCore && hsl.h >= 70 && hsl.h <= 255 && hsl.s >= 0.30 && chroma >= 0.15;
      if (isVividEyeHue) continue;

      validCatPixels += 1;
      addRegionPixel(allCatAcc, r, g, b, hsl);

      if (nx >= 0.24 && nx <= 0.76 && ny >= 0.16 && ny <= 0.34) {
        addRegionPixel(crownAcc, r, g, b, hsl);
      }
      if (nx >= 0.32 && nx <= 0.68 && ny >= 0.27 && ny <= 0.43) {
        addRegionPixel(foreheadAcc, r, g, b, hsl);
        if (nx < 0.48) addRegionPixel(leftFhAcc, r, g, b, hsl);
        else if (nx > 0.52) addRegionPixel(rightFhAcc, r, g, b, hsl);
      }
      if (nx >= 0.16 && nx <= 0.38 && ny >= 0.44 && ny <= 0.68) {
        addRegionPixel(leftCheekAcc, r, g, b, hsl);
      }
      if (nx >= 0.62 && nx <= 0.84 && ny >= 0.44 && ny <= 0.68) {
        addRegionPixel(rightCheekAcc, r, g, b, hsl);
      }
      if (nx >= 0.30 && nx <= 0.70 && ny >= 0.66 && ny <= 0.88) {
        addRegionPixel(chinChestAcc, r, g, b, hsl);
      }
      if (nx >= 0.40 && nx <= 0.60 && ny >= 0.47 && ny <= 0.64) {
        addRegionPixel(muzzleAcc, r, g, b, hsl);
      }
      if (ellipD >= 0.42 && ellipD <= 0.88 && ny >= 0.36 && ny <= 0.78) {
        addRegionPixel(outerRingAcc, r, g, b, hsl);
      }

      // Skip eye core entirely when computing coat semantic buckets
      if (inEyeCore) continue;

      if ((hsl.l >= 0.76 && chroma <= 0.18) || (hsl.l >= 0.86 && chroma <= 0.24)) {
        whiteCount += 1;
        whiteR += r;
        whiteG += g;
        whiteB += b;
      } else if (hsl.l <= 0.30 || (hsl.l <= 0.36 && chroma <= 0.10)) {
        darkCount += 1;
        darkR += r;
        darkG += g;
        darkB += b;
      } else if (hsl.h >= 12 && hsl.h <= 54 && hsl.s >= 0.30 && chroma >= 0.18 && hsl.l >= 0.28 && hsl.l <= 0.80) {
        orangeCount += 1;
        orangeR += r;
        orangeG += g;
        orangeB += b;
      } else {
        midColorCount += 1;
        midColorR += r;
        midColorG += g;
        midColorB += b;
      }
    }
  }

  const fallbackAll: Rgb =
    allCatAcc.count > 0
      ? {
          r: allCatAcc.sumR / allCatAcc.count,
          g: allCatAcc.sumG / allCatAcc.count,
          b: allCatAcc.sumB / allCatAcc.count,
        }
      : { r: 235, g: 215, b: 190 };

  const crown = summarizeRegion(crownAcc, fallbackAll);
  const forehead = summarizeRegion(foreheadAcc, crown);
  const leftCheek = summarizeRegion(leftCheekAcc, fallbackAll);
  const rightCheek = summarizeRegion(rightCheekAcc, fallbackAll);
  const chinChest = summarizeRegion(chinChestAcc, fallbackAll);
  const muzzle = summarizeRegion(muzzleAcc, fallbackAll);
  const outerRing = summarizeRegion(outerRingAcc, fallbackAll);
  const leftForehead = summarizeRegion(leftFhAcc, forehead);
  const rightForehead = summarizeRegion(rightFhAcc, forehead);
  const allSummary = summarizeRegion(allCatAcc, fallbackAll);

  // 3. Forehead stripe gradient & transition detector (for tabby)
  const fx0 = clamp(Math.floor(w * 0.30), 0, w - 1);
  const fx1 = clamp(Math.ceil(w * 0.70), fx0 + 2, w);
  const fy0 = clamp(Math.floor(h * 0.25), 0, h - 1);
  const fy1 = clamp(Math.ceil(h * 0.44), fy0 + 2, h);

  let fhGradSum = 0;
  let fhGradCount = 0;
  let fhTransitions = 0;
  let fhRows = 0;
  const fhLumList: number[] = [];
  let fhDarkR = 0;
  let fhDarkG = 0;
  let fhDarkB = 0;
  let fhDarkCount = 0;
  let fhLightR = 0;
  let fhLightG = 0;
  let fhLightB = 0;
  let fhLightCount = 0;

  for (let y = fy0; y < fy1; y += 1) {
    let rowSum = 0;
    let rowCnt = 0;
    const rowL: number[] = [];
    for (let x = fx0; x < fx1; x += 1) {
      const idx = (y * w + x) * 4;
      const lum = (0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]) / 255;
      rowL.push(lum);
      fhLumList.push(lum);
      rowSum += lum;
      rowCnt += 1;
    }
    if (rowCnt < 4) continue;
    fhRows += 1;
    const rowMean = rowSum / rowCnt;
    let prevSign = 0;
    for (let i = 1; i < rowL.length; i += 1) {
      fhGradSum += Math.abs(rowL[i] - rowL[i - 1]);
      fhGradCount += 1;
      const diff = rowL[i] - rowMean;
      if (Math.abs(diff) >= 0.055) {
        const sign = diff > 0 ? 1 : -1;
        if (prevSign !== 0 && sign !== prevSign) {
          fhTransitions += 1;
        }
        prevSign = sign;
      }
    }
  }

  fhLumList.sort((a, b) => a - b);
  const p15 = fhLumList.length > 0 ? fhLumList[Math.floor(fhLumList.length * 0.15)] : 0.4;
  const p85 = fhLumList.length > 0 ? fhLumList[Math.floor(fhLumList.length * 0.85)] : 0.5;
  const fhContrast = p85 - p15;
  const fhMeanGrad = fhGradCount > 0 ? fhGradSum / fhGradCount : 0;
  const fhTransitionsPerRow = fhRows > 0 ? fhTransitions / fhRows : 0;

  const darkThresh = p15 + fhContrast * 0.30;
  const lightThresh = p85 - fhContrast * 0.30;
  for (let y = fy0; y < fy1; y += 1) {
    for (let x = fx0; x < fx1; x += 1) {
      const idx = (y * w + x) * 4;
      const lum = (0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2]) / 255;
      if (lum <= darkThresh) {
        fhDarkR += rgba[idx];
        fhDarkG += rgba[idx + 1];
        fhDarkB += rgba[idx + 2];
        fhDarkCount += 1;
      } else if (lum >= lightThresh) {
        fhLightR += rgba[idx];
        fhLightG += rgba[idx + 1];
        fhLightB += rgba[idx + 2];
        fhLightCount += 1;
      }
    }
  }

  // 4. Bucket ratios & pattern inference
  const bucketTotal = Math.max(1, whiteCount + darkCount + orangeCount + midColorCount);
  const whiteRatio = whiteCount / bucketTotal;
  const darkRatio = darkCount / bucketTotal;
  const orangeRatio = orangeCount / bucketTotal;

  const whiteRgb: Rgb =
    whiteCount > 0 ? { r: whiteR / whiteCount, g: whiteG / whiteCount, b: whiteB / whiteCount } : { r: 250, g: 245, b: 236 };
  const darkRgb: Rgb =
    darkCount > 0 ? { r: darkR / darkCount, g: darkG / darkCount, b: darkB / darkCount } : { r: 44, g: 38, b: 35 };
  const orangeRgb: Rgb =
    orangeCount > 0
      ? { r: orangeR / orangeCount, g: orangeG / orangeCount, b: orangeB / orangeCount }
      : { r: 234, g: 148, b: 70 };
  const midRgb: Rgb =
    midColorCount > 0
      ? { r: midColorR / midColorCount, g: midColorG / midColorCount, b: midColorB / midColorCount }
      : fallbackAll;

  const surroundL =
    (leftCheek.l * 0.34 + rightCheek.l * 0.34 + outerRing.l * 0.20 + chinChest.l * 0.12);
  const outerBrightL = Math.max(surroundL, (leftCheek.l + rightCheek.l + chinChest.l) / 3);
  const topL = (crown.l + forehead.l) / 2;
  const cheekLrDiff = colorDist(leftCheek, rightCheek);
  const isTabbySignal =
    fhContrast >= 0.13 &&
    fhTransitionsPerRow >= 2.2 &&
    fhMeanGrad >= 0.024 &&
    allSummary.l >= 0.22 &&
    allSummary.l <= 0.84;

  let pattern: CatPattern = 'solid';
  if (orangeRatio >= 0.10 && darkRatio >= 0.09 && whiteRatio >= 0.12) {
    pattern = 'calico';
  } else if (
    outerBrightL - muzzle.l >= 0.18 &&
    muzzle.l <= 0.48 &&
    outerBrightL >= 0.56 &&
    (leftCheek.l - muzzle.l >= 0.14 || rightCheek.l - muzzle.l >= 0.14)
  ) {
    pattern = 'siamese';
  } else if (
    crown.l <= 0.33 &&
    forehead.l <= 0.40 &&
    chinChest.l >= 0.66 &&
    chinChest.l - crown.l >= 0.34 &&
    darkRatio >= 0.24 &&
    whiteRatio >= 0.12
  ) {
    pattern = 'tuxedo';
  } else if (isTabbySignal) {
    pattern = 'tabby';
  } else if (
    (Math.abs(topL - chinChest.l) >= 0.24 && (whiteRatio >= 0.18 || darkRatio >= 0.18 || orangeRatio >= 0.18)) ||
    (cheekLrDiff >= 48 && whiteRatio >= 0.18)
  ) {
    pattern = 'bicolor';
  } else if (chinChest.l - crown.l >= 0.08 && chinChest.l - crown.l < 0.28 && allSummary.l >= 0.32) {
    pattern = 'shaded';
  } else {
    pattern = 'solid';
  }

  // 5. Infer main / secondary / pattern-specific raw colors
  let rawFur: Rgb = allSummary;
  let rawSecondary: Rgb = midRgb;
  let rawMask: Rgb | null = null;
  let rawStripe: Rgb | null = null;
  let rawCalicoDark: Rgb | null = null;
  let rawBellyBib: Rgb | null = null;

  if (pattern === 'calico') {
    rawFur = whiteRgb;
    rawMask = orangeRgb;
    rawCalicoDark = darkRgb;
    rawSecondary = darkRgb;
  } else if (pattern === 'siamese') {
    rawFur = outerRing.l >= chinChest.l ? outerRing : chinChest;
    rawMask = muzzle;
    rawSecondary = muzzle;
  } else if (pattern === 'tuxedo') {
    rawFur = darkCount > 0 ? darkRgb : crown;
    rawBellyBib = whiteCount > 0 ? whiteRgb : chinChest;
    rawSecondary = rawBellyBib;
  } else if (pattern === 'tabby') {
    if (fhLightCount > 0) {
      rawFur = { r: fhLightR / fhLightCount, g: fhLightG / fhLightCount, b: fhLightB / fhLightCount };
    } else if (orangeRatio >= 0.25) {
      rawFur = orangeRgb;
    } else {
      rawFur = allSummary;
    }
    if (fhDarkCount > 0) {
      rawStripe = { r: fhDarkR / fhDarkCount, g: fhDarkG / fhDarkCount, b: fhDarkB / fhDarkCount };
    } else {
      const fHsl = rgbToHsl(rawFur.r, rawFur.g, rawFur.b);
      rawStripe = hslToRgb(fHsl.h, clamp(fHsl.s + 0.10, 0, 0.85), clamp(fHsl.l - 0.22, 0.10, 0.55));
    }
    rawSecondary = rawStripe;
    if (chinChest.l - rgbToHsl(rawFur.r, rawFur.g, rawFur.b).l >= 0.14) {
      rawBellyBib = chinChest;
    }
  } else if (pattern === 'bicolor') {
    // 2D engine draws furColor as light base and maskColor as upper cap/domino mask
    const upperRgb = crown.l <= chinChest.l ? crown : chinChest;
    const lowerRgb = crown.l <= chinChest.l ? chinChest : crown;
    rawFur = whiteRatio >= 0.22 ? whiteRgb : lowerRgb;
    rawMask = orangeRatio >= 0.20 ? orangeRgb : darkRatio >= 0.22 ? darkRgb : upperRgb;
    rawSecondary = rawMask;
  } else if (pattern === 'shaded') {
    rawFur = crown.l < allSummary.l ? blendRgb(crown, allSummary, 0.45) : allSummary;
    rawSecondary = chinChest;
    rawBellyBib = chinChest;
  } else {
    rawFur = allSummary;
    rawSecondary = blendRgb(allSummary, crown, 0.5);
  }

  // 6. Eye iris extraction & heterochromia detection
  const leftEyeStory = sampleEyeBox(rgba, w, h, 0.28, 0.44, 0.38, 0.54, leftCheek, 'storybook');
  const rightEyeStory = sampleEyeBox(rgba, w, h, 0.56, 0.72, 0.38, 0.54, rightCheek, 'storybook');
  const leftEyeFaith = sampleEyeBox(rgba, w, h, 0.28, 0.44, 0.38, 0.54, leftCheek, 'faithful');
  const rightEyeFaith = sampleEyeBox(rgba, w, h, 0.56, 0.72, 0.38, 0.54, rightCheek, 'faithful');

  let heterochromia = false;
  let eyeDetected = leftEyeStory.detected || rightEyeStory.detected;
  let finalLeftStory = leftEyeStory;
  let finalRightStory = rightEyeStory;
  let finalLeftFaith = leftEyeFaith;
  let finalRightFaith = rightEyeFaith;

  if (leftEyeStory.detected && rightEyeStory.detected) {
    const hDiff = hueDistance(leftEyeStory.hsl.h, rightEyeStory.hsl.h);
    const strongBlueAmberSplit =
      ((leftEyeStory.hsl.h >= 170 && leftEyeStory.hsl.h <= 255 && rightEyeStory.hsl.h >= 18 && rightEyeStory.hsl.h <= 145) ||
        (rightEyeStory.hsl.h >= 170 && rightEyeStory.hsl.h <= 255 && leftEyeStory.hsl.h >= 18 && leftEyeStory.hsl.h <= 145));
    if (
      (hDiff >= 58 && leftEyeStory.hsl.s >= 0.26 && rightEyeStory.hsl.s >= 0.26) ||
      (strongBlueAmberSplit && leftEyeStory.hsl.s >= 0.22 && rightEyeStory.hsl.s >= 0.22)
    ) {
      heterochromia = true;
    } else {
      // Unify both eyes cleanly so uneven lighting does not cause false heterochromia
      const avgRgb: Rgb = {
        r: (leftEyeStory.rgb.r + rightEyeStory.rgb.r) / 2,
        g: (leftEyeStory.rgb.g + rightEyeStory.rgb.g) / 2,
        b: (leftEyeStory.rgb.b + rightEyeStory.rgb.b) / 2,
      };
      const st = classifyEyeTone(avgRgb, 'storybook');
      const ft = classifyEyeTone(avgRgb, 'faithful');
      finalLeftStory = { ...leftEyeStory, rgb: avgRgb, topHex: st.topHex, bottomHex: st.bottomHex, label: st.label };
      finalRightStory = { ...rightEyeStory, rgb: avgRgb, topHex: st.topHex, bottomHex: st.bottomHex, label: st.label };
      finalLeftFaith = { ...leftEyeFaith, rgb: avgRgb, topHex: ft.topHex, bottomHex: ft.bottomHex, label: ft.label };
      finalRightFaith = { ...rightEyeFaith, rgb: avgRgb, topHex: ft.topHex, bottomHex: ft.bottomHex, label: ft.label };
    }
  } else if (leftEyeStory.detected && !rightEyeStory.detected) {
    finalRightStory = finalLeftStory;
    finalRightFaith = finalLeftFaith;
  } else if (!leftEyeStory.detected && rightEyeStory.detected) {
    finalLeftStory = finalRightStory;
    finalLeftFaith = finalRightFaith;
  } else {
    const defRgb = defaultEyeForPattern(pattern, allSummary.l);
    const st = classifyEyeTone(defRgb, 'storybook');
    const ft = classifyEyeTone(defRgb, 'faithful');
    const defHsl = rgbToHsl(defRgb.r, defRgb.g, defRgb.b);
    finalLeftStory = { detected: false, rgb: defRgb, hsl: defHsl, topHex: st.topHex, bottomHex: st.bottomHex, label: st.label };
    finalRightStory = finalLeftStory;
    finalLeftFaith = { detected: false, rgb: defRgb, hsl: defHsl, topHex: ft.topHex, bottomHex: ft.bottomHex, label: ft.label };
    finalRightFaith = finalLeftFaith;
  }

  // 7. Face shape & bodyChubbiness from foreground aspect moments (strictly using computeStudioHeadWidth & getDefaultJawSquarenessForFaceShape!)
  let faceShape: CatFaceShape = 'round';
  let bodyChubbiness = 1.02;
  const centerFgCoverage = centerEllipTotal > 0 ? centerEllipFg / centerEllipTotal : 0;
  if (hasUniformBg && centerFgCoverage >= 0.72 && fgCount >= Math.max(48, w * h * 0.08)) {
    const meanX = fgSumX / fgCount;
    const meanY = fgSumY / fgCount;
    const varX = Math.max(1e-5, fgSumX2 / fgCount - meanX * meanX);
    const varY = Math.max(1e-5, fgSumY2 / fgCount - meanY * meanY);
    const aspectRatio = Math.sqrt(varX / varY);
    const upperSpread = fgUpperCount > 10 ? Math.sqrt(fgUpperSumX2 / fgUpperCount) : 0.22;
    const lowerSpread = fgLowerCount > 10 ? Math.sqrt(fgLowerSumX2 / fgLowerCount) : 0.22;
    const taperRatio = lowerSpread / Math.max(0.05, upperSpread);

    if (aspectRatio >= 1.18) {
      faceShape = 'wide';
      bodyChubbiness = round2(clamp(1.12 + (aspectRatio - 1.18) * 0.35, 1.12, 1.22));
    } else if (taperRatio <= 0.78 && aspectRatio <= 1.02) {
      faceShape = 'fox';
      bodyChubbiness = 0.92;
    } else if (aspectRatio <= 0.88) {
      faceShape = 'oval';
      bodyChubbiness = 0.90;
    } else {
      faceShape = 'round';
      bodyChubbiness = aspectRatio >= 1.08 ? 1.08 : 1.0;
    }
  } else if (pattern === 'tabby' && orangeRatio >= 0.35) {
    faceShape = 'round';
    bodyChubbiness = 1.08;
  } else if (pattern === 'siamese') {
    faceShape = 'fox';
    bodyChubbiness = 0.94;
  }

  const headWidth = computeStudioHeadWidth(faceShape, bodyChubbiness);
  const jawSquareness = getDefaultJawSquarenessForFaceShape(faceShape);

  // 8. Build Storybook & Faithful CatSkinConfig objects
  const coatInfo = chooseCoatLabel(pattern, rawFur, rawSecondary, heterochromia);
  const catTitle = (options?.baseName || '').trim().slice(0, 12) || coatInfo.suggestedName;

  const buildSkinForMode = (mode: PhotoStyleMode): CatSkinConfig => {
    const mapFur = (rgb: Rgb) => (mode === 'storybook' ? harmonizeStorybookFur(rgb) : cleanFaithfulFur(rgb));
    const furColor = mapFur(rawFur);
    const furSecondaryColor = mapFur(rawSecondary);
    const maskColor = rawMask ? mapFur(rawMask) : undefined;
    let stripeColor = rawStripe ? mapFur(rawStripe) : undefined;
    if (pattern === 'tabby' && stripeColor) {
      const fL = rgbToHsl(hexToRgb(furColor).r, hexToRgb(furColor).g, hexToRgb(furColor).b).l;
      const sL = rgbToHsl(hexToRgb(stripeColor).r, hexToRgb(stripeColor).g, hexToRgb(stripeColor).b).l;
      if (fL - sL < 0.14) {
        stripeColor = shiftHexLuminance(furColor, -0.22);
      }
    }
    const calicoPatchColor = rawCalicoDark ? mapFur(rawCalicoDark) : undefined;
    const bellyBibColor = rawBellyBib ? mapFur(rawBellyBib) : undefined;
    const earInnerColor = inferEarInnerColor(rawFur, mode);
    const earOuterColor =
      pattern === 'siamese' || pattern === 'bicolor'
        ? maskColor || furSecondaryColor
        : pattern === 'calico'
          ? calicoPatchColor || furSecondaryColor
          : furColor;

    const leftEye = mode === 'storybook' ? finalLeftStory : finalLeftFaith;
    const rightEye = mode === 'storybook' ? finalRightStory : finalRightFaith;
    const spots = buildSpotsFromPhoto(
      pattern,
      rawFur,
      { crown, forehead, leftCheek, rightCheek, chinChest },
      { leftForehead, rightForehead },
      mode,
    );

    const pawColor =
      pattern === 'tuxedo'
        ? bellyBibColor || '#faf6ef'
        : pattern === 'siamese'
          ? maskColor || '#4a382c'
          : pattern === 'bicolor'
            ? furColor
            : bellyBibColor || furColor;

    return {
      id: 'momoyu-custom-cat-2d',
      name: catTitle,
      builtin: false,
      furColor,
      furSecondaryColor,
      pattern,
      maskColor,
      bellyBibColor,
      stripeColor,
      calicoPatchColor,
      earOuterColor,
      earInnerColor,
      pawColor,
      armColor: pattern === 'siamese' ? shiftHexLuminance(maskColor || '#5a4638', 0.06) : furColor,
      tailColor:
        pattern === 'calico'
          ? calicoPatchColor || '#3c3634'
          : pattern === 'siamese'
            ? maskColor || '#4a382c'
            : furColor,
      tailTipColor:
        pattern === 'calico'
          ? maskColor || '#ea9446'
          : pattern === 'tuxedo'
            ? bellyBibColor || '#faf6ef'
            : stripeColor || earOuterColor,
      tailFluffy: pattern === 'shaded' || faceShape === 'wide',
      tailStripes: pattern === 'tabby',
      tailStyle: pattern === 'shaded' || pattern === 'bicolor' ? 'plume' : 'classic',
      eyeColorTop: leftEye.topHex,
      eyeColorBottom: leftEye.bottomHex,
      rightEyeColorTop: rightEye.topHex,
      rightEyeColorBottom: rightEye.bottomHex,
      pupilShape: 'oval',
      eyeCatchlight: true,
      eyeCatchlightStyle: 'double',
      eyeEyeliner: true,
      eyeScale: 1.04,
      faceShape,
      headWidth,
      jawSquareness,
      earShape: 'cat',
      noseShape: 'cat',
      noseColor: shiftHexRgb(earInnerColor, -24),
      mouthShape: 'w',
      eyebrowStyle: 'none',
      whiskerLength: 1.0,
      blushAlways: true,
      blushScale: 1.0,
      blushColor: earInnerColor,
      bodyChubbiness,
      spots,
    };
  };

  const storybookSkin = buildSkinForMode('storybook');
  const faithfulSkin = buildSkinForMode('faithful');
  const activeSkin = style === 'faithful' ? faithfulSkin : storybookSkin;

  // 9. Confidence & friendly storybook copy (zero engineering jargon)
  const bgLeakRatio = bgLeakPixels / Math.max(1, validCatPixels + bgLeakPixels);
  let confidence: 'high' | 'medium' | 'low' = 'high';
  let confidenceNote = '毛色和眼神都很清楚，主子已经准备好上桌打字啦';
  if (validCatPixels < 24 || bgLeakRatio > 0.45) {
    confidence = 'low';
    confidenceNote = '背景有点抢镜，放大一点把猫脸对准虚线框会更像哦';
  } else if (!eyeDetected) {
    confidence = 'medium';
    confidenceNote = '已提取主子毛色花纹，想换瞳色可去右侧「异瞳眼神」微调';
  }

  const eyeSummary = heterochromia
    ? `左${finalLeftStory.label} · 右${finalRightStory.label}异瞳`
    : `${finalLeftStory.label}双眸`;
  const faceTagMap: Record<CatFaceShape, string> = {
    round: '软糯圆脸',
    square: '奶方包子',
    wide: '宽脸大胖',
    fox: '机灵狐狸脸',
    oval: '修长鹅蛋脸',
    yuumi: '蓬松绒颊',
  };
  const tags: string[] = [coatInfo.shortCoatTag, heterochromia ? '仙气异瞳' : `${finalLeftStory.label}眼`, faceTagMap[faceShape]];
  if (activeSkin.spots && activeSkin.spots.length > 0) {
    tags.push('专属花斑');
  }

  const palettePreview: string[] = [activeSkin.furColor];
  const pushUniqueColor = (hex?: string) => {
    if (!hex) return;
    const low = hex.toLowerCase();
    if (!palettePreview.some((c) => c.toLowerCase() === low)) {
      palettePreview.push(hex);
    }
  };
  pushUniqueColor(activeSkin.maskColor || activeSkin.stripeColor || activeSkin.bellyBibColor || activeSkin.furSecondaryColor);
  pushUniqueColor(activeSkin.calicoPatchColor);
  pushUniqueColor(activeSkin.eyeColorTop);
  if (heterochromia) pushUniqueColor(activeSkin.rightEyeColorTop);

  const jobTitle = chooseJobTitle(pattern, faceShape, heterochromia, allSummary.l);

  return {
    skin: activeSkin,
    storybookSkin,
    faithfulSkin,
    style,
    pattern,
    coatLabel: coatInfo.coatLabel,
    jobTitle,
    suggestedName: coatInfo.suggestedName,
    confidence,
    confidenceNote,
    heterochromia,
    eyeSummary,
    tags: tags.slice(0, 4),
    palettePreview: palettePreview.slice(0, 4),
    regions: {
      crown,
      forehead,
      leftCheek,
      rightCheek,
      chinChest,
    },
  };
}

/**
 * Browser-safe HTMLImageElement entry point (Safari 13-15 compatible: uses standard <canvas> only).
 */
export function analyzeCatPhotoElement(
  img: HTMLImageElement,
  crop?: PhotoCropAdjust,
  options?: AnalyzeCatPixelsOptions,
): CatPhotoAnalysisResult {
  const sampleSize = 128;
  const sw = img.naturalWidth || img.width || 128;
  const sh = img.naturalHeight || img.height || 128;
  const zoom = clamp(typeof crop?.zoom === 'number' && Number.isFinite(crop.zoom) ? crop.zoom : 1.0, 1.0, 2.4);
  const offsetX = clamp(typeof crop?.offsetX === 'number' && Number.isFinite(crop.offsetX) ? crop.offsetX : 0, -0.35, 0.35);
  const offsetY = clamp(typeof crop?.offsetY === 'number' && Number.isFinite(crop.offsetY) ? crop.offsetY : 0, -0.35, 0.35);

  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return analyzeCatPixels(new Uint8ClampedArray(sampleSize * sampleSize * 4), sampleSize, sampleSize, options);
  }

  const baseSide = Math.min(sw, sh);
  const cropSide = Math.max(8, baseSide / zoom);
  const cx = sw * 0.5 - offsetX * baseSide;
  const cy = sh * 0.5 - offsetY * baseSide;
  const sx = clamp(cx - cropSide * 0.5, 0, Math.max(0, sw - cropSide));
  const sy = clamp(cy - cropSide * 0.5, 0, Math.max(0, sh - cropSide));

  ctx.clearRect(0, 0, sampleSize, sampleSize);
  ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, sampleSize, sampleSize);
  const imageData = ctx.getImageData(0, 0, sampleSize, sampleSize);
  return analyzeCatPixels(imageData.data, sampleSize, sampleSize, options);
}

/**
 * Packs up to 6 CatSpot items with 2-decimal coordinates for backward-compatible recipe serialization.
 */
export function packRecipeSpots(spots?: CatSpot[] | null): CatSpot[] {
  if (!Array.isArray(spots) || spots.length === 0) return [];
  const out: CatSpot[] = [];
  for (let i = 0; i < spots.length && out.length < 6; i += 1) {
    const sp = spots[i];
    if (!sp || typeof sp !== 'object') continue;
    const part = typeof sp.part === 'string' ? VALID_SPOT_PARTS[sp.part] : undefined;
    if (!part) continue;
    if (typeof sp.color !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(sp.color.trim())) continue;
    const x = typeof sp.x === 'number' && Number.isFinite(sp.x) ? round2(clamp(sp.x, -1.2, 1.2)) : 0;
    const y = typeof sp.y === 'number' && Number.isFinite(sp.y) ? round2(clamp(sp.y, -1.2, 1.2)) : 0;
    const rx = typeof sp.rx === 'number' && Number.isFinite(sp.rx) ? round2(clamp(sp.rx, 2, 42)) : 10;
    const ry = typeof sp.ry === 'number' && Number.isFinite(sp.ry) ? round2(clamp(sp.ry, 2, 42)) : 10;
    const packed: CatSpot = {
      part,
      x,
      y,
      rx,
      ry,
      color: sp.color.trim(),
    };
    if (typeof sp.rotation === 'number' && Number.isFinite(sp.rotation) && Math.abs(sp.rotation) >= 0.005) {
      packed.rotation = round2(clamp(sp.rotation, -6.28, 6.28));
    }
    if (typeof sp.opacity === 'number' && Number.isFinite(sp.opacity)) {
      packed.opacity = round2(clamp(sp.opacity, 0.1, 1.0));
    }
    out.push(packed);
  }
  return out;
}

export function unpackRecipeSpots(raw: unknown): CatSpot[] {
  if (!Array.isArray(raw)) return [];
  return packRecipeSpots(raw as CatSpot[]);
}

// ============================================================================
// Offline Built-in Demo Cat Photo Synthesizer (100% local, zero network!)
// Used both for 1-click user trial inside Cat Studio & deterministic Node tests
// ============================================================================

function fillEllipsePixels(
  buf: Uint8ClampedArray,
  size: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rgb: Rgb,
  alpha = 1.0,
): void {
  const x0 = clamp(Math.floor((cx - rx) * size), 0, size - 1);
  const x1 = clamp(Math.ceil((cx + rx) * size), 0, size - 1);
  const y0 = clamp(Math.floor((cy - ry) * size), 0, size - 1);
  const y1 = clamp(Math.ceil((cy + ry) * size), 0, size - 1);
  for (let y = y0; y <= y1; y += 1) {
    const ny = (y + 0.5) / size;
    const dy = (ny - cy) / ry;
    for (let x = x0; x <= x1; x += 1) {
      const nx = (x + 0.5) / size;
      const dx = (nx - cx) / rx;
      const d = dx * dx + dy * dy;
      if (d > 1.0) continue;
      const soft = d > 0.82 ? clamp((1.0 - d) / 0.18, 0, 1) * alpha : alpha;
      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(buf[idx] * (1 - soft) + rgb.r * soft);
      buf[idx + 1] = Math.round(buf[idx + 1] * (1 - soft) + rgb.g * soft);
      buf[idx + 2] = Math.round(buf[idx + 2] * (1 - soft) + rgb.b * soft);
      buf[idx + 3] = 255;
    }
  }
}

function fillTrianglePixels(
  buf: Uint8ClampedArray,
  size: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  rgb: Rgb,
): void {
  const minX = clamp(Math.floor(Math.min(x1, x2, x3) * size), 0, size - 1);
  const maxX = clamp(Math.ceil(Math.max(x1, x2, x3) * size), 0, size - 1);
  const minY = clamp(Math.floor(Math.min(y1, y2, y3) * size), 0, size - 1);
  const maxY = clamp(Math.ceil(Math.max(y1, y2, y3) * size), 0, size - 1);
  const area = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
  if (Math.abs(area) < 1e-6) return;
  for (let y = minY; y <= maxY; y += 1) {
    const py = (y + 0.5) / size;
    for (let x = minX; x <= maxX; x += 1) {
      const px = (x + 0.5) / size;
      const w1 = ((x2 - px) * (y3 - py) - (x3 - px) * (y2 - py)) / area;
      const w2 = ((x3 - px) * (y1 - py) - (x1 - px) * (y3 - py)) / area;
      const w3 = 1 - w1 - w2;
      if (w1 >= 0 && w2 >= 0 && w3 >= 0) {
        const idx = (y * size + x) * 4;
        buf[idx] = rgb.r;
        buf[idx + 1] = rgb.g;
        buf[idx + 2] = rgb.b;
        buf[idx + 3] = 255;
      }
    }
  }
}

function drawSyntheticEye(
  buf: Uint8ClampedArray,
  size: number,
  cx: number,
  cy: number,
  iris: Rgb,
): void {
  fillEllipsePixels(buf, size, cx, cy, 0.056, 0.052, { r: 42, g: 36, b: 34 }, 0.9);
  fillEllipsePixels(buf, size, cx, cy, 0.048, 0.045, iris, 1.0);
  fillEllipsePixels(buf, size, cx, cy, 0.017, 0.032, { r: 18, g: 18, b: 20 }, 1.0);
  fillEllipsePixels(buf, size, cx - 0.016, cy - 0.014, 0.011, 0.011, { r: 255, g: 255, b: 255 }, 0.95);
}

/**
 * Generates an offline synthetic cat portrait pixel buffer (100% deterministic, works in Node & browser).
 */
export function buildDemoCatPixels(
  presetId: DemoCatPresetId,
  size = 128,
): { rgba: Uint8ClampedArray; width: number; height: number } {
  const s = clamp(Math.floor(size), 48, 320);
  const buf = new Uint8ClampedArray(s * s * 4);

  // Soft warm sunlit studio background
  const bg: Rgb =
    presetId === 'tuxedo-hetero'
      ? { r: 206, g: 224, b: 236 }
      : presetId === 'calico-lady'
        ? { r: 206, g: 222, b: 214 }
        : { r: 220, g: 232, b: 214 };
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = bg.r;
    buf[i + 1] = bg.g;
    buf[i + 2] = bg.b;
    buf[i + 3] = 255;
  }

  if (presetId === 'orange-chonk') {
    const orange: Rgb = { r: 234, g: 156, b: 78 };
    const stripe: Rgb = { r: 162, g: 86, b: 30 };
    const cream: Rgb = { r: 251, g: 245, b: 235 };
    // Ears
    fillTrianglePixels(buf, s, 0.18, 0.42, 0.23, 0.14, 0.42, 0.28, orange);
    fillTrianglePixels(buf, s, 0.82, 0.42, 0.77, 0.14, 0.58, 0.28, orange);
    fillTrianglePixels(buf, s, 0.23, 0.36, 0.25, 0.20, 0.36, 0.29, { r: 240, g: 186, b: 178 });
    fillTrianglePixels(buf, s, 0.77, 0.36, 0.75, 0.20, 0.64, 0.29, { r: 240, g: 186, b: 178 });
    // Wide chonky head
    fillEllipsePixels(buf, s, 0.50, 0.55, 0.42, 0.27, orange, 1.0);
    // White chin/chest bib
    fillEllipsePixels(buf, s, 0.50, 0.72, 0.24, 0.11, cream, 0.96);
    // Iconic tabby forehead stripes
    for (const sx of [0.37, 0.43, 0.50, 0.57, 0.63]) {
      fillEllipsePixels(buf, s, sx, 0.34, 0.018, 0.078, stripe, 0.92);
    }
    // Warm amber eyes
    drawSyntheticEye(buf, s, 0.36, 0.46, { r: 224, g: 152, b: 44 });
    drawSyntheticEye(buf, s, 0.64, 0.46, { r: 224, g: 152, b: 44 });
    // Cute pink nose
    fillEllipsePixels(buf, s, 0.50, 0.57, 0.032, 0.022, { r: 228, g: 132, b: 140 }, 1.0);
  } else if (presetId === 'calico-lady') {
    const white: Rgb = { r: 250, g: 246, b: 238 };
    const orange: Rgb = { r: 232, g: 136, b: 62 };
    const dark: Rgb = { r: 46, g: 40, b: 37 };
    // Ears (one orange, one dark charcoal)
    fillTrianglePixels(buf, s, 0.20, 0.40, 0.25, 0.13, 0.43, 0.27, orange);
    fillTrianglePixels(buf, s, 0.80, 0.40, 0.75, 0.13, 0.57, 0.27, dark);
    fillTrianglePixels(buf, s, 0.25, 0.35, 0.27, 0.19, 0.37, 0.28, { r: 242, g: 188, b: 196 });
    fillTrianglePixels(buf, s, 0.75, 0.35, 0.73, 0.19, 0.63, 0.28, { r: 242, g: 188, b: 196 });
    // Round white base head
    fillEllipsePixels(buf, s, 0.50, 0.53, 0.34, 0.33, white, 1.0);
    // Asymmetric orange patch on left forehead & cheek
    fillEllipsePixels(buf, s, 0.32, 0.35, 0.16, 0.14, orange, 0.98);
    fillEllipsePixels(buf, s, 0.26, 0.54, 0.11, 0.12, orange, 0.92);
    // Asymmetric charcoal patch on right forehead & cheek
    fillEllipsePixels(buf, s, 0.68, 0.36, 0.16, 0.14, dark, 0.98);
    fillEllipsePixels(buf, s, 0.73, 0.55, 0.11, 0.12, dark, 0.92);
    // Emerald green eyes
    drawSyntheticEye(buf, s, 0.36, 0.46, { r: 78, g: 174, b: 86 });
    drawSyntheticEye(buf, s, 0.64, 0.46, { r: 78, g: 174, b: 86 });
    fillEllipsePixels(buf, s, 0.50, 0.57, 0.028, 0.020, { r: 234, g: 138, b: 152 }, 1.0);
  } else {
    // tuxedo-hetero
    const black: Rgb = { r: 34, g: 31, b: 34 };
    const white: Rgb = { r: 250, g: 248, b: 242 };
    // Ears
    fillTrianglePixels(buf, s, 0.20, 0.40, 0.25, 0.13, 0.43, 0.27, black);
    fillTrianglePixels(buf, s, 0.80, 0.40, 0.75, 0.13, 0.57, 0.27, black);
    fillTrianglePixels(buf, s, 0.25, 0.35, 0.27, 0.19, 0.37, 0.28, { r: 188, g: 146, b: 154 });
    fillTrianglePixels(buf, s, 0.75, 0.35, 0.73, 0.19, 0.63, 0.28, { r: 188, g: 146, b: 154 });
    // Sleek head
    fillEllipsePixels(buf, s, 0.50, 0.52, 0.34, 0.34, black, 1.0);
    // Tuxedo crisp white lower muzzle & chest bib
    fillEllipsePixels(buf, s, 0.50, 0.73, 0.24, 0.16, white, 1.0);
    fillEllipsePixels(buf, s, 0.50, 0.62, 0.14, 0.09, white, 0.96);
    // Asymmetric tiny cheek beauty spot
    fillEllipsePixels(buf, s, 0.30, 0.60, 0.07, 0.06, white, 0.86);
    // Heterochromia: Left ice blue, Right amber gold!
    drawSyntheticEye(buf, s, 0.36, 0.46, { r: 62, g: 154, b: 242 });
    drawSyntheticEye(buf, s, 0.64, 0.46, { r: 236, g: 168, b: 42 });
    fillEllipsePixels(buf, s, 0.50, 0.58, 0.028, 0.020, { r: 232, g: 144, b: 156 }, 1.0);
  }

  return { rgba: buf, width: s, height: s };
}

/**
 * Browser helper: renders one of the 3 built-in offline demo cat photos into a PNG data URL.
 */
export function renderDemoCatPhotoDataUrl(presetId: DemoCatPresetId, size = 240): string {
  const built = buildDemoCatPixels(presetId, size);
  const canvas = document.createElement('canvas');
  canvas.width = built.width;
  canvas.height = built.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const imgData = ctx.createImageData(built.width, built.height);
  imgData.data.set(built.rgba);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}
