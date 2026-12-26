import { consumeStudioTab } from './ui/studioEntry';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  applySubwindowAlwaysOnTop,
  scheduleSubwindowAlwaysOnTop,
} from './windowZOrderFallback';
import { icon, type IconName } from './ui/icons';
import { initAppleTheme } from './appleTheme';
import { KuroCatEngine } from './catEngine';
import {
  computeStudioHeadWidth,
  DEFAULT_BUILTIN_CATS,
  getDefaultJawSquarenessForFaceShape,
  type CatEarShape,
  type CatEyeCatchlightStyle,
  type CatEyebrowStyle,
  type CatFaceShape,
  type CatMouthShape,
  type CatNoseShape,
  type CatPattern,
  type CatPupilShape,
  type CatSkinConfig,
} from './catSkins';
import { drawAccessories2D, renderAccessoryThumbSvg } from './wardrobeAccessories';
import { drawHeterochromiaEyeOverlay2D } from './wardrobeParts2d';
import {
  cloneWardrobeData,
  createEmptyLoadout,
  type AccessoryCatalogItem,
  type AccessoryLoadout,
  type WardrobeState,
} from './wardrobeTypes';
import {
  DEFAULT_OPS_MOOD_PACK,
  getCachedOpsMoodPack,
  loadOpsMoodPack,
  type OpsMoodPack,
  type SeasonalAccessoryItem,
} from './social/opsMoodPack';
import {
  CUSTOM_CAT_NAME_STORAGE_KEY,
  CUSTOM_CAT_THUMB_STORAGE_KEY,
} from './social/catIcons';
import {
  isRewardUnlocked,
  loadProgression,
  playWarmAtelierSound,
  saveProgression,
  type ProgressionState,
} from './social/progression';
import { copyOrDownloadPoster, drawRealQrCode } from './social/posterGenerator';
import {
  analyzeCatPhotoElement,
  CAT_WORK_TITLES,
  DEMO_CAT_PRESETS,
  packRecipeSpots,
  renderDemoCatPhotoDataUrl,
  unpackRecipeSpots,
  type CatPhotoAnalysisResult,
  type DemoCatPresetId,
  type PhotoStyleMode,
} from './catPhotoAnalyzer';
import { flushTelemetry, trackEvent } from './analytics/telemetry';
import { watchErrors } from './analytics/clientSignals';
import {
  initRolloutEngine,
  isFeatureRolledOut,
  subscribeRollout,
  syncRolloutPetId,
} from './rollout';
watchErrors('cat-studio');

type StudioPart = 'coat' | 'contour' | 'eyes' | 'face' | 'wear';
type CoatColorTarget = 'main' | 'secondary' | 'earInner';
type EyeColorTarget = 'left' | 'right';

const nativeStudio = '__TAURI_INTERNALS__' in window;
const PREVIEW_WARDROBE_KEY = 'momoyu_wardrobe_preview_v1';
const STUDIO_OPEN_EVENT = 'momoyu-cat-studio-opened';

type PreviewWardrobe = Partial<WardrobeState> & {
  skins?: CatSkinConfig[];
  collarColor?: string;
};

function readPreviewWardrobe(): PreviewWardrobe {
  const raw = localStorage.getItem(PREVIEW_WARDROBE_KEY);
  if (!raw) return {};
  const state = JSON.parse(raw);
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('本地预览数据格式有误');
  return state;
}

function savePreviewWardrobe({ skin, accessories, collarColor }: StudioDraft): void {
  // Merge at save time so the companion and the studio can share the preview safely.
  const state = readPreviewWardrobe();
  const others = (state.skins || []).filter((entry) => entry.id !== skin.id);
  const next: PreviewWardrobe = {
    ...state,
    skins: [...others, skin],
    activeAssetSkinId: skin.id,
    activeAccessories: accessories,
    skinAccessories: { ...state.skinAccessories, [skin.id]: accessories },
    collarColor,
  };
  localStorage.setItem(PREVIEW_WARDROBE_KEY, JSON.stringify(next));
}

interface StudioDraft {
  name: string;
  skin: CatSkinConfig;
  accessories: AccessoryLoadout;
  collarColor: string;
  tryCrown: boolean;
  trySunglasses: boolean;
  tryHeadphones: boolean;
}

const MORANDI_FUR_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: '暖羊皮白', hex: '#faf5ec' },
  { name: '奶油奶糕', hex: '#f5e6cf' },
  { name: '焦糖大橘', hex: '#e79a4e' },
  { name: '焦糖奶茶', hex: '#c88c5d' },
  { name: '金渐层琥珀', hex: '#e8b96b' },
  { name: '杏仁暖米', hex: '#e3cdb0' },
  { name: '樱花奶糕', hex: '#f4dce2' },
  { name: '烟粉肉垫', hex: '#e5aeb8' },
  { name: '暖可可褐', hex: '#6f5545' },
  { name: '雾松鼠棕', hex: '#9c7359' },
  { name: '银渐层雾灰', hex: '#bcc3cd' },
  { name: '蓝猫蓝灰', hex: '#7f8c9c' },
  { name: '芝麻炭灰', hex: '#524e4c' },
  { name: '暖胡桃黑', hex: '#2b2522' },
  { name: '抹茶奶雾', hex: '#94a98c' },
];

const GEM_EYE_SWATCHES: Array<{ name: string; hex: string }> = [
  { name: '冰海蓝', hex: '#4999f0' },
  { name: '浅湖蓝', hex: '#6ec4e8' },
  { name: '琥珀金', hex: '#e8a238' },
  { name: '蜂蜜橘', hex: '#e57e3a' },
  { name: '森林绿', hex: '#55ab57' },
  { name: '青柠绿', hex: '#88c94b' },
  { name: '琉璃青', hex: '#48b2a8' },
  { name: '暮光紫', hex: '#9b7ed4' },
  { name: '玫瑰粉', hex: '#e27ca0' },
  { name: '暖茶棕', hex: '#8b5d3b' },
  { name: '银月灰', hex: '#94a2b3' },
  { name: '暖栗黑', hex: '#38302c' },
];

const PATTERNS: Array<{ id: CatPattern; label: string; svg: string }> = [
  {
    id: 'solid',
    label: '纯色软毛',
    svg: `<svg width="34" height="30" viewBox="0 0 34 30" fill="none"><path d="M8 12L7 4L13 8H21L27 4L26 12C27.5 18 24 25 17 25C10 25 6.5 18 8 12Z" fill="#E8D4B7" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  },
  {
    id: 'bicolor',
    label: '奶牛双色',
    svg: `<svg width="34" height="30" viewBox="0 0 34 30" fill="none"><path d="M8 12L7 4L13 8H21L27 4L26 12C27.5 18 24 25 17 25C10 25 6.5 18 8 12Z" fill="#FAF5EC" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7.5 4.8L13 8H17V15C13 15 10 13 8 12L7.5 4.8Z" fill="#766357"/><path d="M26.5 4.8L21 8H17V15C21 15 24 13 26 12L26.5 4.8Z" fill="#766357"/></svg>`,
  },
  {
    id: 'tuxedo',
    label: '燕尾礼服',
    svg: `<svg width="34" height="30" viewBox="0 0 34 30" fill="none"><path d="M8 12L7 4L13 8H21L27 4L26 12C27.5 18 24 25 17 25C10 25 6.5 18 8 12Z" fill="#3B3532" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><ellipse cx="17" cy="20.5" rx="6.5" ry="4.2" fill="#FAF5EC"/></svg>`,
  },
  {
    id: 'tabby',
    label: '虎斑条纹',
    svg: `<svg width="34" height="30" viewBox="0 0 34 30" fill="none"><path d="M8 12L7 4L13 8H21L27 4L26 12C27.5 18 24 25 17 25C10 25 6.5 18 8 12Z" fill="#E9A357" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 9V13M17 8.5V13.5M20 9V13M9.5 16H13M21 16H24.5" stroke="#A65E24" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'calico',
    label: '三花甜妹',
    svg: `<svg width="34" height="30" viewBox="0 0 34 30" fill="none"><path d="M8 12L7 4L13 8H21L27 4L26 12C27.5 18 24 25 17 25C10 25 6.5 18 8 12Z" fill="#FAF5EC" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7.5 4.8L13.5 8.2L15 14C11.5 14.5 9 13.5 8 12L7.5 4.8Z" fill="#E68B42"/><path d="M26.5 4.8L20.5 8.2L19 14C22.5 14.5 25 13.5 26 12L26.5 4.8Z" fill="#3C3532"/></svg>`,
  },
  {
    id: 'siamese',
    label: '重点暹罗',
    svg: `<svg width="34" height="30" viewBox="0 0 34 30" fill="none"><path d="M8 12L7 4L13 8H21L27 4L26 12C27.5 18 24 25 17 25C10 25 6.5 18 8 12Z" fill="#EFE2CE" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M7.5 5L12.5 8L8.3 11.5L7.5 5ZM26.5 5L21.5 8L25.7 11.5L26.5 5Z" fill="#5D483B"/><ellipse cx="17" cy="17.5" rx="5.5" ry="4" fill="#5D483B" fill-opacity="0.88"/></svg>`,
  },
  {
    id: 'shaded',
    label: '柔毛渐层',
    svg: `<svg width="34" height="30" viewBox="0 0 34 30" fill="none"><defs><linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#D7A154"/><stop offset="100%" stop-color="#FAF3E5"/></linearGradient></defs><path d="M8 12L7 4L13 8H21L27 4L26 12C27.5 18 24 25 17 25C10 25 6.5 18 8 12Z" fill="url(#sh)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  },
];

const FACE_SHAPES: Array<{ id: CatFaceShape; label: string; svg: string }> = [
  { id: 'round', label: '软糯圆脸', svg: `<svg width="30" height="24" viewBox="0 0 30 24" fill="none"><ellipse cx="15" cy="12" rx="10" ry="8.5" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.10"/></svg>` },
  { id: 'square', label: '奶方包子', svg: `<svg width="30" height="24" viewBox="0 0 30 24" fill="none"><rect x="5" y="4.5" width="20" height="15" rx="5.5" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.10"/></svg>` },
  { id: 'wide', label: '大饼宽脸', svg: `<svg width="30" height="24" viewBox="0 0 30 24" fill="none"><ellipse cx="15" cy="12.5" rx="12" ry="7.6" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.10"/></svg>` },
  { id: 'fox', label: '机灵狐狸', svg: `<svg width="30" height="24" viewBox="0 0 30 24" fill="none"><path d="M5 10C5 6 9 4.5 15 4.5C21 4.5 25 6 25 10C25 14.5 19.5 20 15 20.5C10.5 20 5 14.5 5 10Z" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.10"/></svg>` },
  { id: 'oval', label: '修长鹅蛋', svg: `<svg width="30" height="24" viewBox="0 0 30 24" fill="none"><ellipse cx="15" cy="12" rx="8.2" ry="9.5" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.10"/></svg>` },
  { id: 'yuumi', label: '蓬松绒颊', svg: `<svg width="30" height="24" viewBox="0 0 30 24" fill="none"><path d="M6 11C6 6.5 10 4.5 15 4.5C20 4.5 24 6.5 24 11C25.8 12.8 25.2 16 22.8 17.2C20.5 19.3 17.8 20 15 20C12.2 20 9.5 19.3 7.2 17.2C4.8 16 4.2 12.8 6 11Z" stroke="currentColor" stroke-width="1.6" fill="currentColor" fill-opacity="0.10"/></svg>` },
];

const EAR_SHAPES: Array<{ id: CatEarShape; label: string; svg: string }> = [
  { id: 'cat', label: '经典立耳', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><path d="M6 17L7 5L14 13H16L23 5L24 17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>` },
  { id: 'round', label: '小熊圆耳', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><circle cx="9" cy="10" r="4.2" stroke="currentColor" stroke-width="1.6"/><circle cx="21" cy="10" r="4.2" stroke="currentColor" stroke-width="1.6"/><path d="M12.5 13H17.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>` },
  { id: 'tall', label: '高挑长耳', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><path d="M7 18L8.5 2.5L14 14H16L21.5 2.5L23 18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>` },
  { id: 'small', label: '迷你豆耳', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><path d="M8 16L9.5 10L13.5 14H16.5L20.5 10L22 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>` },
  { id: 'wide', label: '宽大阔耳', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><path d="M4 16L4.5 6L13.5 13H16.5L25.5 6L26 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>` },
  { id: 'folded', label: '软萌折耳', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><path d="M5 14C6 8.5 10 8 13.5 11.5H16.5C20 8 24 8.5 25 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>` },
  { id: 'floppy', label: '耷拉垂耳', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><path d="M10 10C6.5 10.5 5 14.5 5.5 18M20 10C23.5 10.5 25 14.5 24.5 18M10 10H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>` },
  { id: 'none', label: '藏耳团子', svg: `<svg width="30" height="22" viewBox="0 0 30 22" fill="none"><path d="M7 15C9.5 11 20.5 11 23 15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>` },
];

const PUPIL_SHAPES: Array<{ id: CatPupilShape; label: string; svg: string }> = [
  { id: 'oval', label: '经典椭圆', svg: `<svg width="24" height="22" viewBox="0 0 24 22" fill="none"><circle cx="12" cy="11" r="8" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.12"/><ellipse cx="12" cy="11" rx="3.2" ry="5" fill="currentColor"/></svg>` },
  { id: 'round', label: '水润圆瞳', svg: `<svg width="24" height="22" viewBox="0 0 24 22" fill="none"><circle cx="12" cy="11" r="8" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.12"/><circle cx="12" cy="11" r="4.6" fill="currentColor"/></svg>` },
  { id: 'slit', label: '机灵竖瞳', svg: `<svg width="24" height="22" viewBox="0 0 24 22" fill="none"><circle cx="12" cy="11" r="8" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.12"/><ellipse cx="12" cy="11" rx="1.6" ry="5.8" fill="currentColor"/></svg>` },
  { id: 'dot', label: '豆豆眼', svg: `<svg width="24" height="22" viewBox="0 0 24 22" fill="none"><circle cx="12" cy="11" r="8" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.12"/><circle cx="12" cy="11" r="2.2" fill="currentColor"/></svg>` },
  { id: 'star', label: '星星眼', svg: `<svg width="24" height="22" viewBox="0 0 24 22" fill="none"><circle cx="12" cy="11" r="8" stroke="currentColor" stroke-width="1.5" fill="currentColor" fill-opacity="0.12"/><path d="M12 6.5L13.4 9.6L16.5 11L13.4 12.4L12 15.5L10.6 12.4L7.5 11L10.6 9.6L12 6.5Z" fill="currentColor"/></svg>` },
];

const CATCHLIGHTS: Array<{ id: CatEyeCatchlightStyle; label: string; svg: string }> = [
  { id: 'double', label: '双星闪', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><circle cx="12" cy="10" r="7" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.4"/><circle cx="9.6" cy="7.8" r="2" fill="#fff"/><circle cx="14.5" cy="12.2" r="1.1" fill="#fff"/></svg>` },
  { id: 'single', label: '单点光', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><circle cx="12" cy="10" r="7" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.4"/><circle cx="9.8" cy="7.8" r="2.1" fill="#fff"/></svg>` },
  { id: 'star', label: '星芒闪', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><circle cx="12" cy="10" r="7" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.4"/><path d="M10 5.8L10.9 8.1L13.2 9L10.9 9.9L10 12.2L9.1 9.9L6.8 9L9.1 8.1L10 5.8Z" fill="#fff"/></svg>` },
  { id: 'none', label: '柔雾感', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><circle cx="12" cy="10" r="7" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.4"/></svg>` },
];

const MOUTHS: Array<{ id: CatMouthShape; label: string; svg: string }> = [
  { id: 'w', label: '经典 ω', svg: `<svg width="28" height="18" viewBox="0 0 28 18" fill="none"><path d="M7 9C8.5 13 12 13 14 9.5C16 13 19.5 13 21 9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>` },
  { id: 'smile', label: '甜甜笑', svg: `<svg width="28" height="18" viewBox="0 0 28 18" fill="none"><path d="M8 8.5C10.5 13.5 17.5 13.5 20 8.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>` },
  { id: 'flat', label: '淡定一字', svg: `<svg width="28" height="18" viewBox="0 0 28 18" fill="none"><path d="M9 10H19" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>` },
  { id: 'blep', label: '调皮吐舌', svg: `<svg width="28" height="18" viewBox="0 0 28 18" fill="none"><path d="M8 8.5C9.8 11.2 12.5 11 14 9C15.5 11 18.2 11.2 20 8.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M11.6 10.6C11.6 14 16.4 14 16.4 10.6" fill="#E87A8E" stroke="currentColor" stroke-width="1.2"/></svg>` },
  { id: 'none', label: '安静抿嘴', svg: `<svg width="28" height="18" viewBox="0 0 28 18" fill="none"><circle cx="14" cy="10" r="1.4" fill="currentColor" fill-opacity="0.45"/></svg>` },
];

const EYEBROWS: Array<{ id: CatEyebrowStyle; label: string; svg: string }> = [
  { id: 'none', label: '清爽无眉', svg: `<svg width="28" height="16" viewBox="0 0 28 16" fill="none"><line x1="8" y1="8" x2="20" y2="8" stroke="currentColor" stroke-opacity="0.25" stroke-width="1.5" /></svg>` },
  { id: 'soft', label: '温柔弯眉', svg: `<svg width="28" height="16" viewBox="0 0 28 16" fill="none"><path d="M5 10C7 7.5 10 7.5 12 9.5M16 9.5C18 7.5 21 7.5 23 10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>` },
  { id: 'thick', label: '浓密小粗眉', svg: `<svg width="28" height="16" viewBox="0 0 28 16" fill="none"><path d="M5 9.5C7.2 7.2 10 7.2 12 9M16 9C18 7.2 20.8 7.2 23 9.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>` },
  { id: 'angry', label: '凶萌斜眉', svg: `<svg width="28" height="16" viewBox="0 0 28 16" fill="none"><path d="M5 7L12 10.5M23 7L16 10.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>` },
  { id: 'worried', label: '委屈八字', svg: `<svg width="28" height="16" viewBox="0 0 28 16" fill="none"><path d="M5 10.5L12 7M23 10.5L16 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>` },
];

const NOSES: Array<{ id: CatNoseShape; label: string; svg: string }> = [
  { id: 'cat', label: '小三角鼻', svg: `<svg width="24" height="18" viewBox="0 0 24 18" fill="none"><path d="M8.5 7H15.5L12 12L8.5 7Z" fill="currentColor"/></svg>` },
  { id: 'round', label: '圆钮扣鼻', svg: `<svg width="24" height="18" viewBox="0 0 24 18" fill="none"><ellipse cx="12" cy="9.5" rx="3.4" ry="2.5" fill="currentColor"/></svg>` },
  { id: 'small', label: '迷你豆鼻', svg: `<svg width="24" height="18" viewBox="0 0 24 18" fill="none"><circle cx="12" cy="9.5" r="2" fill="currentColor"/></svg>` },
  { id: 'wide', label: '宽萌猫鼻', svg: `<svg width="24" height="18" viewBox="0 0 24 18" fill="none"><rect x="7" y="7" width="10" height="4.8" rx="2.4" fill="currentColor"/></svg>` },
];

const HEAD_ACCESSORIES: Array<{ id: string | null; label: string; color?: string; accent?: string; reward?: 'crown'; svg: string }> = [
  { id: null, label: '不戴帽子', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><circle cx="12" cy="10" r="6.5" stroke="currentColor" stroke-width="1.4"/><path d="M8.5 13.5L15.5 6.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>` },
  { id: 'beret', label: '奶油贝雷帽', color: '#c8524c', accent: '#f5d27a', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M4.5 13.5C5 8 8.5 5.5 13 5.5C17.2 5.5 19.8 8 19.5 13.5H4.5Z" fill="#C8524C" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M12.5 5.5L13.2 3.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M4 13.8H20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>` },
  { id: 'sprout', label: '幸运小发芽', color: '#68be56', accent: '#b7e878', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M12 16V9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M12 10C12 6.5 9 4.5 5.5 5.5C6.2 8.8 9 10.5 12 10Z" fill="#68BE56" fill-opacity="0.26" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M12 10C12 6.5 15 4.5 18.5 5.5C17.8 8.8 15 10.5 12 10Z" fill="#68BE56" fill-opacity="0.26" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>` },
  { id: 'straw-hat', label: '海风草帽', color: '#e6c57a', accent: '#d9543e', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M7 12.5C7.3 8 9 5.5 12 5.5C15 5.5 16.7 8 17 12.5" fill="#E6C57A" fill-opacity="0.32" stroke="currentColor" stroke-width="1.5"/><path d="M3 13C6.5 14.2 17.5 14.2 21 13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M7.5 11.2H16.5" stroke="#D9543E" stroke-width="1.6"/></svg>` },
  { id: 'fish-clip', label: '小鱼发卡', color: '#58a8dc', accent: '#f7dc7d', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M4.5 10C6.8 6.8 10 5.8 13.5 6.8C15.2 7.3 16.3 8.2 17.2 9.4L19.8 7.4V12.6L17.2 10.6C16.3 11.8 15.2 12.7 13.5 13.2C10 14.2 6.8 13.2 4.5 10Z" fill="#58A8DC" fill-opacity="0.24" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><circle cx="8.6" cy="9.6" r="1" fill="currentColor"/></svg>` },
  { id: 'bucket-hat', label: '奶酪渔夫帽', color: '#edd49c', accent: '#c95e47', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M7.2 11.5L8.2 6H15.8L16.8 11.5" fill="#EDD49C" fill-opacity="0.35" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M4.5 14.5C6.5 12 17.5 12 19.5 14.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>` },
  { id: 'chef-hat', label: '小主厨高帽', color: '#f8f5ee', accent: '#dfd7c9', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M7.5 11.5C5.5 11.2 4.8 9 6.2 7.5C7.2 6.4 8.5 6.6 9.2 7C9.8 5 14.2 5 14.8 7C15.5 6.6 16.8 6.4 17.8 7.5C19.2 9 18.5 11.2 16.5 11.5V15.2H7.5V11.5Z" fill="#FAF6EF" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/></svg>` },
  { id: 'witch-hat', label: '星夜巫师帽', color: '#3b3054', accent: '#f0c756', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M7 13.5L12.5 3.5L16.8 13.5" fill="#3B3054" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3.5 14.5C8 13 16 13 20.5 14.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M8.5 11.5H15.5" stroke="#E4A332" stroke-width="1.6"/></svg>` },
  { id: '__crown__', label: '摸鱼金皇冠', reward: 'crown', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M4.5 14.8L3.8 7L8.8 10.6L12 5L15.2 10.6L20.2 7L19.5 14.8H4.5Z" fill="#F0B443" fill-opacity="0.34" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>` },
];

const FACE_ACCESSORIES: Array<{ id: string | null; label: string; reward?: 'sunglasses'; svg: string }> = [
  { id: null, label: '清爽素颜', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><circle cx="12" cy="10" r="6.5" stroke="currentColor" stroke-width="1.4"/></svg>` },
  { id: 'round-glasses', label: '金丝圆框镜', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><circle cx="7.8" cy="10.2" r="3.6" fill="#E6BE5A" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5"/><circle cx="16.2" cy="10.2" r="3.6" fill="#E6BE5A" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5"/><path d="M11.4 10.2H12.6" stroke="currentColor" stroke-width="1.5"/></svg>` },
  { id: 'pixel-shades', label: '像素黑墨镜', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><rect x="3.5" y="7.2" width="7.2" height="5.2" rx="1" fill="currentColor" fill-opacity="0.82"/><rect x="13.3" y="7.2" width="7.2" height="5.2" rx="1" fill="currentColor" fill-opacity="0.82"/><path d="M10.7 8.8H13.3" stroke="currentColor" stroke-width="1.6"/></svg>` },
  { id: 'heart-blush', label: '星光腮红贴', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><path d="M8.5 13C6 11.2 4.5 9.8 4.5 8.2C4.5 7 5.4 6.2 6.5 6.2C7.4 6.2 8 6.7 8.5 7.4C9 6.7 9.6 6.2 10.5 6.2C11.6 6.2 12.5 7 12.5 8.2C12.5 9.8 11 11.2 8.5 13Z" fill="#EC7298" fill-opacity="0.34" stroke="currentColor" stroke-width="1.35"/><path d="M17 6.8L17.9 9.1L20.2 10L17.9 10.9L17 13.2L16.1 10.9L13.8 10L16.1 9.1L17 6.8Z" fill="#F0B443" stroke="currentColor" stroke-width="1.1"/></svg>` },
  { id: '__sunglasses__', label: '琥珀小墨镜', reward: 'sunglasses', svg: `<svg width="24" height="20" viewBox="0 0 24 20" fill="none"><rect x="3.5" y="7" width="7.4" height="5.6" rx="2.2" fill="#E48835" fill-opacity="0.36" stroke="currentColor" stroke-width="1.5"/><rect x="13.1" y="7" width="7.4" height="5.6" rx="2.2" fill="#E48835" fill-opacity="0.36" stroke="currentColor" stroke-width="1.5"/><path d="M10.9 9.4H13.1" stroke="currentColor" stroke-width="1.5"/></svg>` },
];

const NECK_OPTIONS: Array<{ id: string; kind: 'none' | 'bowtie' | 'collar'; label: string; color?: string; accent?: string; svg: string }> = [
  { id: 'none', kind: 'none', label: '不佩戴', svg: `<svg width="22" height="18" viewBox="0 0 22 18" fill="none"><circle cx="11" cy="9" r="5.5" stroke="currentColor" stroke-width="1.4"/></svg>` },
  { id: 'red-bowtie', kind: 'bowtie', label: '丝绒蝴蝶结', color: '#cf4844', accent: '#f2ca68', svg: `<svg width="22" height="18" viewBox="0 0 22 18" fill="none"><path d="M4 5.5L10.2 9L4 12.5V5.5ZM18 5.5L11.8 9L18 12.5V5.5Z" fill="#CF4844" fill-opacity="0.3" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="11" cy="9" r="2" fill="#F2CA68" stroke="currentColor" stroke-width="1.3"/></svg>` },
  { id: 'red', kind: 'collar', label: '落日橘铃铛', color: '#e46835', svg: `<svg width="22" height="18" viewBox="0 0 22 18" fill="none"><path d="M4.5 7.5C7 10.2 15 10.2 17.5 7.5" stroke="#E46835" stroke-width="2.4" stroke-linecap="round"/><circle cx="11" cy="11.5" r="2.8" fill="#F0B443" stroke="currentColor" stroke-width="1.3"/></svg>` },
  { id: 'blue', kind: 'collar', label: '海盐蓝铃铛', color: '#4d92dc', svg: `<svg width="22" height="18" viewBox="0 0 22 18" fill="none"><path d="M4.5 7.5C7 10.2 15 10.2 17.5 7.5" stroke="#4D92DC" stroke-width="2.4" stroke-linecap="round"/><circle cx="11" cy="11.5" r="2.8" fill="#F0B443" stroke="currentColor" stroke-width="1.3"/></svg>` },
  { id: 'pink', kind: 'collar', label: '樱花粉铃铛', color: '#e37299', svg: `<svg width="22" height="18" viewBox="0 0 22 18" fill="none"><path d="M4.5 7.5C7 10.2 15 10.2 17.5 7.5" stroke="#E37299" stroke-width="2.4" stroke-linecap="round"/><circle cx="11" cy="11.5" r="2.8" fill="#F0B443" stroke="currentColor" stroke-width="1.3"/></svg>` },
  { id: 'green', kind: 'collar', label: '森林绿铃铛', color: '#3b9162', svg: `<svg width="22" height="18" viewBox="0 0 22 18" fill="none"><path d="M4.5 7.5C7 10.2 15 10.2 17.5 7.5" stroke="#3B9162" stroke-width="2.4" stroke-linecap="round"/><circle cx="11" cy="11.5" r="2.8" fill="#F0B443" stroke="currentColor" stroke-width="1.3"/></svg>` },
];

/** Curated Morandi combos for "手气摇一只" — guaranteed cozy & gorgeous every single roll! */
const CURATED_ROLL_COMBOS: Array<{
  title: string;
  pattern: CatPattern;
  furColor: string;
  furSecondaryColor?: string;
  maskColor?: string;
  stripeColor?: string;
  calicoPatchColor?: string;
  earInnerColor: string;
  eyeLeft: string;
  eyeRight: string;
}> = [
  { title: '海盐布偶', pattern: 'bicolor', furColor: '#faf5ec', furSecondaryColor: '#8d7b6e', earInnerColor: '#f1c7c9', eyeLeft: '#4999f0', eyeRight: '#4999f0' },
  { title: '异瞳奶糖', pattern: 'solid', furColor: '#faf5ec', earInnerColor: '#f3c6cc', eyeLeft: '#4999f0', eyeRight: '#e8a238' },
  { title: '焦糖大橘', pattern: 'tabby', furColor: '#eba053', stripeColor: '#c9762c', earInnerColor: '#f4c0b5', eyeLeft: '#64b04c', eyeRight: '#64b04c' },
  { title: '三花甜妹', pattern: 'calico', furColor: '#faf6ef', furSecondaryColor: '#36302d', calicoPatchColor: '#e68c44', earInnerColor: '#f2b8bc', eyeLeft: '#55ab57', eyeRight: '#e8a238' },
  { title: '挖煤暹罗', pattern: 'siamese', furColor: '#efe2ce', maskColor: '#5c463a', furSecondaryColor: '#5c463a', earInnerColor: '#d9b5a6', eyeLeft: '#4999f0', eyeRight: '#6ec4e8' },
  { title: '暖炭小黑', pattern: 'solid', furColor: '#2b2522', earInnerColor: '#765862', eyeLeft: '#88c94b', eyeRight: '#e8a238' },
  { title: '银雾渐层', pattern: 'shaded', furColor: '#bcc3cd', furSecondaryColor: '#f5f2ed', earInnerColor: '#ecc3ca', eyeLeft: '#48b2a8', eyeRight: '#48b2a8' },
  { title: '金渐层橘宝', pattern: 'shaded', furColor: '#e8b96b', furSecondaryColor: '#faf2df', earInnerColor: '#f3c5be', eyeLeft: '#55ab57', eyeRight: '#55ab57' },
  { title: '樱花奶糕', pattern: 'bicolor', furColor: '#f7e5ea', furSecondaryColor: '#e3a5b4', earInnerColor: '#f8ccd6', eyeLeft: '#6ec4e8', eyeRight: '#e27ca0' },
  { title: '燕尾绅士', pattern: 'tuxedo', furColor: '#332e2b', furSecondaryColor: '#faf5ec', earInnerColor: '#d89fa8', eyeLeft: '#e8a238', eyeRight: '#e8a238' },
  { title: '蓝灰起司', pattern: 'bicolor', furColor: '#818f9f', furSecondaryColor: '#f7f3eb', earInnerColor: '#e5bcc4', eyeLeft: '#e8a238', eyeRight: '#e8a238' },
  { title: '抹茶奶猫', pattern: 'tabby', furColor: '#c9d4be', stripeColor: '#7d9374', earInnerColor: '#eec6c2', eyeLeft: '#e57e3a', eyeRight: '#55ab57' },
];

let prog: ProgressionState = loadProgression();
let activePart: StudioPart = 'coat';
let opsMoodPack: OpsMoodPack = DEFAULT_OPS_MOOD_PACK;
let snapshotBeforeGift: AccessoryLoadout | null = null;
let tryingGiftItem: SeasonalAccessoryItem | null = null;
let coatColorTarget: CoatColorTarget = 'main';
let eyeColorTarget: EyeColorTarget = 'left';
let syncBothEyes = true;
let engine: KuroCatEngine | null = null;
let animPhase = 0;
let lastFrameTs = performance.now();
let initialDraft: StudioDraft;
let draft: StudioDraft;
let soundMuted = false;
let toastTimer: number | null = null;
let tapToggle = 0;

// Offline Real-Cat Photo Studio State
let photoSourceImg: HTMLImageElement | null = null;
let photoSourceObjectUrl: string | null = null;
let photoAnalysis: CatPhotoAnalysisResult | null = null;
let photoStyleMode: PhotoStyleMode = 'storybook';
let photoCropZoom = 1.0;
let photoCropOffsetY = 0;
let photoJobTitle = '首席呼噜官';
let photoDemoId: DemoCatPresetId | null = null;
let photoReanalyzeTimer: number | null = null;
let userEditedCatName = false;

// DOM Refs
const nameInput = document.getElementById('st-cat-name') as HTMLInputElement;
const pickerBody = document.getElementById('st-picker-body') as HTMLElement;
const tabsNav = document.getElementById('st-tabs') as HTMLElement;
const toastEl = document.getElementById('st-toast') as HTMLElement;
const summaryEl = document.getElementById('st-summary') as HTMLElement;
const tryonBanner = document.getElementById('st-tryon-banner') as HTMLElement;
const stageHint = document.getElementById('st-stage-hint') as HTMLElement;
const recipeBox = document.getElementById('st-recipe-box') as HTMLElement;
const recipeInput = document.getElementById('st-recipe-input') as HTMLInputElement;
const liveCanvas = document.getElementById('st-live-canvas') as HTMLCanvasElement;
const recipeBtn = document.getElementById('st-btn-recipe') as HTMLButtonElement;
const exportCardBtn = document.getElementById('st-btn-export-card') as HTMLButtonElement;
const photoBtn = document.getElementById('st-btn-photo') as HTMLButtonElement | null;
const photoBox = document.getElementById('st-photo-box') as HTMLElement | null;
const photoFileInput = document.getElementById('st-photo-file') as HTMLInputElement | null;
const photoDropzone = document.getElementById('st-photo-dropzone') as HTMLElement | null;
const photoEmptyEl = document.getElementById('st-photo-empty') as HTMLElement | null;
const photoPreviewRow = document.getElementById('st-photo-preview-row') as HTMLElement | null;
const photoCropCanvas = document.getElementById('st-photo-crop-canvas') as HTMLCanvasElement | null;
const photoCoatLabelEl = document.getElementById('st-photo-coat-label') as HTMLElement | null;
const photoJobLabelEl = document.getElementById('st-photo-job-label') as HTMLElement | null;
const photoSwatchesEl = document.getElementById('st-photo-swatches') as HTMLElement | null;
const photoNoteEl = document.getElementById('st-photo-note') as HTMLElement | null;
const photoControlsEl = document.getElementById('st-photo-controls') as HTMLElement | null;
const photoZoomInput = document.getElementById('st-photo-zoom') as HTMLInputElement | null;
const photoOffsetYInput = document.getElementById('st-photo-offset-y') as HTMLInputElement | null;

function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 2400);
}

function cloneDraft(d: StudioDraft): StudioDraft {
  return {
    name: d.name,
    skin: JSON.parse(JSON.stringify(d.skin)) as CatSkinConfig,
    accessories: JSON.parse(JSON.stringify(d.accessories)) as AccessoryLoadout,
    collarColor: d.collarColor,
    tryCrown: d.tryCrown,
    trySunglasses: d.trySunglasses,
    tryHeadphones: d.tryHeadphones,
  };
}

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shiftHex(hex: string, delta: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp(((n >> 16) & 255) + delta);
  const g = clamp(((n >> 8) & 255) + delta);
  const b = clamp((n & 255) + delta);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function applyDraftToStage(): void {
  if (!engine) return;
  const s = draft.skin;
  engine.setCatAppearance(s.id || 'momoyu-custom-cat-2d', s);
  engine.setCrownVisible(draft.tryCrown);
  engine.setSunglassesVisible(draft.trySunglasses);
  engine.setHeadphones(draft.tryHeadphones);
  const hasCollar = draft.collarColor !== 'none' && !draft.accessories.neck;
  const strapVal =
    draft.collarColor === 'red' ||
    draft.collarColor === 'blue' ||
    draft.collarColor === 'pink' ||
    draft.collarColor === 'green'
      ? draft.collarColor
      : 'red';
  engine.setNameTag({
    enabled: hasCollar,
    collarEnabled: hasCollar,
    name: prog.equipped.collarTagText.trim() || draft.name || '摸摸鱼',
    strap: strapVal,
    withBell: hasCollar,
  });
  engine.setMechanical65Theme(prog.equipped.keyboardTheme || 'white');
  updateSummaryAndTryon();
}

function getLockedTryonMessages(): string[] {
  const msgs: string[] = [];
  if (draft.tryHeadphones && !isRewardUnlocked(prog, 'headphones')) {
    msgs.push('降噪耳机（邀 1 位搭子免费解锁）');
  }
  if (draft.trySunglasses && !isRewardUnlocked(prog, 'sunglasses')) {
    msgs.push('琥珀墨镜（互动值满 30 分解锁）');
  }
  if (draft.tryCrown && !isRewardUnlocked(prog, 'crown')) {
    msgs.push('摸鱼金皇冠（邀 5 位搭子解锁）');
  }
  return msgs;
}

function updateSummaryAndTryon(): void {
  const locked = getLockedTryonMessages();
  stageHint.classList.toggle('hidden', locked.length > 0);
  if (locked.length > 0) {
    tryonBanner.textContent = `试戴 · ${locked[0]}`;
    tryonBanner.classList.remove('hidden');
  } else {
    tryonBanner.classList.add('hidden');
  }

  const patName = PATTERNS.find((p) => p.id === (draft.skin.pattern || 'solid'))?.label || '纯色软毛';
  const faceName = FACE_SHAPES.find((f) => f.id === (draft.skin.faceShape || 'round'))?.label || '软糯圆脸';
  const isHet = Boolean(
    draft.skin.rightEyeColorTop &&
      draft.skin.rightEyeColorTop.toLowerCase() !== draft.skin.eyeColorTop.toLowerCase(),
  );
  const parts = [patName, faceName];
  if (isHet) parts.push('异瞳');
  if (draft.skin.mouthShape === 'blep') parts.push('吐舌');
  const hat = HEAD_ACCESSORIES.find((h) => h.id === draft.accessories.headTop);
  if (hat && hat.id) parts.push(hat.label);
  else if (draft.tryCrown) parts.push('摸鱼金皇冠');
  summaryEl.textContent = parts.join(' · ');
}

function encodeCatRecipe(d: StudioDraft): string {
  const packedSpots = packRecipeSpots(d.skin.spots);
  const compactSkin: Record<string, unknown> = {
    furColor: d.skin.furColor,
    furSecondaryColor: d.skin.furSecondaryColor,
    pattern: d.skin.pattern,
    maskColor: d.skin.maskColor,
    stripeColor: d.skin.stripeColor,
    calicoPatchColor: d.skin.calicoPatchColor,
    earInnerColor: d.skin.earInnerColor,
    tailFluffy: d.skin.tailFluffy,
    tailStripes: d.skin.tailStripes,
    tailStyle: d.skin.tailStyle,
    eyeColorTop: d.skin.eyeColorTop,
    eyeColorBottom: d.skin.eyeColorBottom,
    rightEyeColorTop: d.skin.rightEyeColorTop,
    rightEyeColorBottom: d.skin.rightEyeColorBottom,
    pupilShape: d.skin.pupilShape,
    eyeCatchlight: d.skin.eyeCatchlight,
    eyeCatchlightStyle: d.skin.eyeCatchlightStyle,
    eyeEyeliner: d.skin.eyeEyeliner,
    eyeScale: d.skin.eyeScale,
    faceShape: d.skin.faceShape,
    earShape: d.skin.earShape,
    mouthShape: d.skin.mouthShape,
    eyebrowStyle: d.skin.eyebrowStyle,
    noseShape: d.skin.noseShape,
    whiskerLength: d.skin.whiskerLength,
    blushAlways: d.skin.blushAlways,
    blushScale: d.skin.blushScale,
    bodyChubbiness: d.skin.bodyChubbiness,
    headWidth: d.skin.headWidth,
    jawSquareness: d.skin.jawSquareness,
  };
  if (packedSpots.length > 0) {
    compactSkin.spots = packedSpots;
  }
  const compact = {
    v: 1,
    n: d.name,
    s: compactSkin,
    a: {
      headTop: d.accessories.headTop,
      headTopColor: d.accessories.headTopColor,
      headTopAccent: d.accessories.headTopAccent,
      face: d.accessories.face,
      neck: d.accessories.neck,
      neckColor: d.accessories.neckColor,
      neckAccent: d.accessories.neckAccent,
    },
    c: d.collarColor,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(compact));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `MOMOYU-CAT-${b64}`;
}

function decodeCatRecipe(raw: string): StudioDraft | null {
  const cleaned = raw.trim();
  const idx = cleaned.indexOf('MOMOYU-CAT-');
  if (idx < 0) return null;
  try {
    let b64 = cleaned.slice(idx + 'MOMOYU-CAT-'.length).replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const obj = JSON.parse(new TextDecoder().decode(bytes)) as {
      n?: string;
      s?: Partial<CatSkinConfig>;
      a?: Partial<AccessoryLoadout>;
      c?: string;
    };
    if (!obj || !obj.s || typeof obj.s.furColor !== 'string') return null;
    const next = cloneDraft(draft);
    if (typeof obj.n === 'string' && obj.n.trim()) next.name = obj.n.trim().slice(0, 12);
    const importedFaceShape = (obj.s.faceShape || 'round') as CatFaceShape;
    const importedHeadWidth =
      typeof obj.s.headWidth === 'number' && Number.isFinite(obj.s.headWidth)
        ? obj.s.headWidth
        : undefined;
    const importedJawSquareness =
      typeof obj.s.jawSquareness === 'number' && Number.isFinite(obj.s.jawSquareness)
        ? obj.s.jawSquareness
        : undefined;
    const importedSpots = unpackRecipeSpots(obj.s.spots);
    next.skin = {
      ...next.skin,
      ...obj.s,
      faceShape: importedFaceShape,
      headWidth: importedHeadWidth,
      jawSquareness: importedJawSquareness,
      spots: importedSpots,
      id: 'momoyu-custom-cat-2d',
      name: next.name,
      builtin: false,
    };
    next.accessories = {
      ...createEmptyLoadout(),
      ...(obj.a || {}),
    };
    next.collarColor = typeof obj.c === 'string' ? obj.c : 'none';
    return next;
  } catch {
    return null;
  }
}

function setSkinSecondaryColor(hex: string): void {
  draft.skin.furSecondaryColor = hex;
  draft.skin.stripeColor = hex;
  draft.skin.maskColor = hex;
  draft.skin.earOuterColor = draft.skin.pattern === 'siamese' ? hex : draft.skin.furColor;
  draft.skin.calicoPatchColor = draft.skin.pattern === 'calico' ? shiftHex(hex, 28) : hex;
}

function getCurrentCoatColor(): string {
  if (coatColorTarget === 'main') return draft.skin.furColor || '#faf5ec';
  if (coatColorTarget === 'secondary') {
    return (
      draft.skin.furSecondaryColor ||
      draft.skin.stripeColor ||
      draft.skin.maskColor ||
      '#8d7b6e'
    );
  }
  return draft.skin.earInnerColor || '#f2c6ca';
}

function applyCoatColor(hex: string): void {
  if (coatColorTarget === 'main') {
    draft.skin.furColor = hex;
    if (draft.skin.pattern !== 'siamese') draft.skin.earOuterColor = hex;
  } else if (coatColorTarget === 'secondary') {
    setSkinSecondaryColor(hex);
  } else {
    draft.skin.earInnerColor = hex;
    draft.skin.noseColor = shiftHex(hex, -28);
    draft.skin.blushColor = hex;
  }
  applyDraftToStage();
  syncSwatchSelection(hex);
}

function getCurrentEyeColor(): string {
  if (!syncBothEyes && eyeColorTarget === 'right') {
    return draft.skin.rightEyeColorTop || draft.skin.eyeColorTop || '#4999f0';
  }
  return draft.skin.eyeColorTop || '#4999f0';
}

function applyEyeColor(hex: string): void {
  const bottom = shiftHex(hex, 30);
  if (syncBothEyes) {
    draft.skin.eyeColorTop = hex;
    draft.skin.eyeColorBottom = bottom;
    draft.skin.rightEyeColorTop = hex;
    draft.skin.rightEyeColorBottom = bottom;
  } else if (eyeColorTarget === 'left') {
    draft.skin.eyeColorTop = hex;
    draft.skin.eyeColorBottom = bottom;
    if (!draft.skin.rightEyeColorTop) {
      draft.skin.rightEyeColorTop = hex;
      draft.skin.rightEyeColorBottom = bottom;
    }
  } else {
    draft.skin.rightEyeColorTop = hex;
    draft.skin.rightEyeColorBottom = bottom;
  }
  applyDraftToStage();
  syncSwatchSelection(hex);
}

function getChubbyKey(): 'slim' | 'standard' | 'round' | 'chonk' {
  const c = draft.skin.bodyChubbiness ?? 1;
  if (c <= 0.88) return 'slim';
  if (c <= 1.04) return 'standard';
  if (c <= 1.16) return 'round';
  return 'chonk';
}

function getTailKey(): 'classic' | 'plume' | 'striped' {
  if (draft.skin.tailStripes) return 'striped';
  if (draft.skin.tailFluffy || draft.skin.tailStyle === 'plume') return 'plume';
  return 'classic';
}

function getEyeSizeKey(): 'gentle' | 'lively' | 'big' {
  const s = draft.skin.eyeScale ?? 1;
  if (s <= 0.94) return 'gentle';
  if (s <= 1.07) return 'lively';
  return 'big';
}

function getWhiskerKey(): 'short' | 'mid' | 'long' {
  const w = draft.skin.whiskerLength ?? 1;
  if (w <= 0.78) return 'short';
  if (w <= 1.08) return 'mid';
  return 'long';
}

function getBlushKey(): 'subtle' | 'always' | 'sweet' {
  if (!draft.skin.blushAlways) return 'subtle';
  return (draft.skin.blushScale ?? 1) >= 1.2 ? 'sweet' : 'always';
}

function colorSample(hex: string): string {
  return `<svg aria-hidden="true" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="${hex}" stroke="var(--cp-border-strong)"/></svg>`;
}

function swatchGrid(kind: 'coat' | 'eye', colors: { name: string; hex: string }[]): string {
  return `<div class="st-swatches">
    ${colors.map(({ name, hex }) => `<button type="button" class="st-swatch" data-${kind}-hex="${hex}" aria-label="${name}" title="${name}">
      ${colorSample(hex)}<span class="st-swatch-mark">${icon('check', 10)}</span>
    </button>`).join('')}
    <label class="st-swatch-custom" title="自选颜色">
      <span class="st-custom-sample"></span>
      <input type="color" aria-label="自选颜色" id="st-${kind}-custom-color" />
    </label>
  </div>`;
}

// Keep the native color input mounted during continuous changes in the color panel.
function syncSwatchSelection(raw: string): void {
  const hex = /^#[0-9a-f]{6}$/i.test(raw) ? raw.toLowerCase() : '#faf5ec';
  const custom = pickerBody.querySelector<HTMLElement>('.st-swatch-custom');
  if (!custom) return;
  let found = false;
  pickerBody.querySelectorAll<HTMLButtonElement>('.st-swatch').forEach((button) => {
    const selected = hex === (button.dataset.coatHex || button.dataset.eyeHex);
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
    if (selected) found = true;
  });
  const input = custom.querySelector('input')!;
  if (input.value !== hex) input.value = hex;
  custom.classList.toggle('active', !found);
  custom.title = found ? '自选颜色' : '当前使用自选颜色，点击调整';
  input.setAttribute('aria-label', custom.title);
  custom.querySelector('.st-custom-sample')!.innerHTML = found ? icon('plus', 16)
    : colorSample(hex) + `<span class="st-swatch-mark">${icon('pencil', 10)}</span>`;
}

function renderPicker(): void {
  const changed = tabsNav.dataset.part !== activePart;
  const scroll = changed ? 0 : pickerBody.scrollTop;
  const focused = document.activeElement as HTMLElement | null;
  const keepFocus = !changed && focused && pickerBody.contains(focused);
  const data = keepFocus ? Object.entries(focused.dataset)[0] : undefined;
  tabsNav.dataset.part = activePart;
  renderPickerControls();
  pickerBody.scrollTop = scroll;
  pickerBody.querySelectorAll<HTMLButtonElement>('.st-tile, .st-pill, .st-gift-card').forEach((choice) => {
    choice.setAttribute('aria-pressed', String(choice.classList.contains('active')));
  });
  if (keepFocus) {
    const next = focused.id ? document.getElementById(focused.id) : data ?
      Array.from(pickerBody.querySelectorAll('button')).find((button) => button.dataset[data[0]] === data[1]) : null;
    next?.focus({ preventScroll: true });
  }
  if (changed && typeof pickerBody.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pickerBody.animate([{ opacity: .55, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 165, easing: 'ease-out' });
  }
}

function renderPickerControls(): void {
  tabsNav.querySelectorAll<HTMLButtonElement>('.st-tab').forEach((btn) => {
    const isAct = btn.dataset.part === activePart;
    btn.classList.toggle('active', isAct);
    btn.setAttribute('aria-pressed', String(isAct));
  });

  if (activePart === 'coat') {
    const curPattern = draft.skin.pattern || 'solid';
    const curColor = getCurrentCoatColor().toLowerCase();
    pickerBody.innerHTML = `
      <div class="st-group">
        <div class="st-group-head">
          <strong>花纹</strong>
        </div>
        <div class="st-card-grid-4">
          ${PATTERNS.map(
            (p) => `
            <button type="button" class="st-tile ${curPattern === p.id ? 'active' : ''}" data-pattern="${p.id}">
              ${p.svg}
              <span class="st-tile-label">${p.label}</span>
            </button>`,
          ).join('')}
        </div>
      </div>

      <div class="st-group">
        <div class="st-group-head">
          <strong>配色</strong>
        </div>
        <div class="st-seg-row">
          <button type="button" class="st-pill ${coatColorTarget === 'main' ? 'active' : ''}" data-coat-target="main">主毛色</button>
          <button type="button" class="st-pill ${coatColorTarget === 'secondary' ? 'active' : ''}" data-coat-target="secondary">花纹色</button>
          <button type="button" class="st-pill ${coatColorTarget === 'earInner' ? 'active' : ''}" data-coat-target="earInner">耳朵与肉垫</button>
        </div>
        ${swatchGrid('coat', MORANDI_FUR_SWATCHES)}
      </div>
    `;

    syncSwatchSelection(curColor);
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-pattern]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pat = btn.dataset.pattern as CatPattern;
        draft.skin.pattern = pat;
        if (pat !== 'solid' && !draft.skin.furSecondaryColor) {
          setSkinSecondaryColor('#8d7b6e');
        }
        if (pat === 'calico' && !draft.skin.calicoPatchColor) {
          draft.skin.calicoPatchColor = '#e68c44';
        }
        if (pat === 'siamese') {
          draft.skin.maskColor = draft.skin.furSecondaryColor || '#5c463a';
          draft.skin.earOuterColor = draft.skin.maskColor;
        } else {
          draft.skin.earOuterColor = draft.skin.furColor;
        }
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-coat-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        coatColorTarget = (btn.dataset.coatTarget as CoatColorTarget) || 'main';
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-coat-hex]').forEach((btn) => {
      btn.addEventListener('click', () => applyCoatColor(btn.dataset.coatHex || '#faf5ec'));
    });
    document.getElementById('st-coat-custom-color')?.addEventListener('input', (e) => {
      applyCoatColor((e.target as HTMLInputElement).value);
    });
    return;
  }

  if (activePart === 'contour') {
    const curFace = draft.skin.faceShape || 'round';
    const curEar = draft.skin.earShape || 'cat';
    const curChubby = getChubbyKey();
    const curTail = getTailKey();

    pickerBody.innerHTML = `
      <div class="st-group">
        <div class="st-group-head">
          <strong>脸型</strong>
        </div>
        <div class="st-card-grid-3">
          ${FACE_SHAPES.map(
            (f) => `
            <button type="button" class="st-tile ${curFace === f.id ? 'active' : ''}" data-face="${f.id}">
              ${f.svg}
              <span class="st-tile-label">${f.label}</span>
            </button>`,
          ).join('')}
        </div>
      </div>

      <div class="st-group">
        <div class="st-group-head">
          <strong>耳形</strong>
        </div>
        <div class="st-card-grid-4">
          ${EAR_SHAPES.map(
            (e) => `
            <button type="button" class="st-tile ${curEar === e.id ? 'active' : ''}" data-ear="${e.id}">
              ${e.svg}
              <span class="st-tile-label">${e.label}</span>
            </button>`,
          ).join('')}
        </div>
      </div>

      <div class="st-group">
        <div class="st-group-head">
          <strong>身材与尾巴</strong>
        </div>
        <div class="st-seg-row">
          ${(
            [
              ['slim', '纤细轻盈'],
              ['standard', '标准匀称'],
              ['round', '软糯圆润'],
              ['chonk', '敦实胖橘'],
            ] as const
          )
            .map(
              ([k, lbl]) =>
                `<button type="button" class="st-pill ${curChubby === k ? 'active' : ''}" data-chubby="${k}">${lbl}</button>`,
            )
            .join('')}
        </div>
        <div class="st-seg-row">
          ${(
            [
              ['classic', '经典长尾'],
              ['plume', '蓬松大尾'],
              ['striped', '条纹蓬尾'],
            ] as const
          )
            .map(
              ([k, lbl]) =>
                `<button type="button" class="st-pill ${curTail === k ? 'active' : ''}" data-tail="${k}">${lbl}</button>`,
            )
            .join('')}
        </div>
      </div>
    `;

    pickerBody.querySelectorAll<HTMLButtonElement>('[data-face]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextFace = (btn.dataset.face as CatFaceShape) || 'round';
        draft.skin.faceShape = nextFace;
        draft.skin.headWidth = computeStudioHeadWidth(nextFace, draft.skin.bodyChubbiness ?? 1.0);
        draft.skin.jawSquareness = getDefaultJawSquarenessForFaceShape(nextFace);
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-ear]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.skin.earShape = btn.dataset.ear as CatEarShape;
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-chubby]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.chubby;
        const nextChubby =
          k === 'slim' ? 0.84 : k === 'standard' ? 1.0 : k === 'round' ? 1.12 : 1.24;
        draft.skin.bodyChubbiness = nextChubby;
        draft.skin.headWidth = computeStudioHeadWidth(draft.skin.faceShape || 'round', nextChubby);
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-tail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.tail;
        draft.skin.tailFluffy = k !== 'classic';
        draft.skin.tailStyle = k === 'classic' ? 'classic' : 'plume';
        draft.skin.tailStripes = k === 'striped';
        applyDraftToStage();
        renderPicker();
      });
    });
    return;
  }

  if (activePart === 'eyes') {
    const curEyeHex = getCurrentEyeColor().toLowerCase();
    const curPupil = draft.skin.pupilShape || 'oval';
    const curCatch: CatEyeCatchlightStyle =
      draft.skin.eyeCatchlight === false ? 'none' : draft.skin.eyeCatchlightStyle || 'double';
    const curEyeSize = getEyeSizeKey();

    pickerBody.innerHTML = `
      <div class="st-group">
        <div class="st-toggle-row">
          <div>
            <strong>同步双眼瞳色</strong>
            <small>关闭后可分别设置左右眼</small>
          </div>
          <button type="button" class="st-switch ${syncBothEyes ? 'on' : ''}" id="st-sw-sync-eyes" role="switch" aria-label="同步双眼瞳色" aria-checked="${syncBothEyes}"></button>
        </div>
        ${
          !syncBothEyes
            ? `<div class="st-seg-row">
                 <button type="button" class="st-pill ${eyeColorTarget === 'left' ? 'active' : ''}" data-eye-side="left">左眼瞳色</button>
                 <button type="button" class="st-pill ${eyeColorTarget === 'right' ? 'active' : ''}" data-eye-side="right">右眼瞳色</button>
               </div>`
            : ''
        }
        ${swatchGrid('eye', GEM_EYE_SWATCHES)}
      </div>

      <div class="st-group">
        <div class="st-group-head">
          <strong>瞳孔</strong>
        </div>
        <div class="st-card-grid-5">
          ${PUPIL_SHAPES.map(
            (p) => `
            <button type="button" class="st-tile ${curPupil === p.id ? 'active' : ''}" data-pupil="${p.id}">
              ${p.svg}
              <span class="st-tile-label">${p.label}</span>
            </button>`,
          ).join('')}
        </div>
      </div>

      <div class="st-group">
        <div class="st-group-head">
          <strong>眼神高光</strong>
        </div>
        <div class="st-card-grid-4">
          ${CATCHLIGHTS.map(
            (c) => `
            <button type="button" class="st-tile ${curCatch === c.id ? 'active' : ''}" data-catch="${c.id}">
              ${c.svg}
              <span class="st-tile-label">${c.label}</span>
            </button>`,
          ).join('')}
        </div>
        <div class="st-toggle-row">
          <div class="st-seg-row">
            ${(
              [
                ['gentle', '温柔眼'],
                ['lively', '灵动眼'],
                ['big', '水灵大眼'],
              ] as const
            )
              .map(
                ([k, lbl]) =>
                  `<button type="button" class="st-pill ${curEyeSize === k ? 'active' : ''}" data-eye-size="${k}">${lbl}</button>`,
              )
              .join('')}
          </div>
          <div class="st-switch-pair">
            <span>眼线</span>
            <button type="button" class="st-switch ${draft.skin.eyeEyeliner !== false ? 'on' : ''}" id="st-sw-eyeliner" role="switch" aria-label="眼线" aria-checked="${draft.skin.eyeEyeliner !== false}"></button>
          </div>
        </div>
      </div>
    `;

    syncSwatchSelection(curEyeHex);
    document.getElementById('st-sw-sync-eyes')?.addEventListener('click', () => {
      syncBothEyes = !syncBothEyes;
      if (syncBothEyes) {
        draft.skin.rightEyeColorTop = draft.skin.eyeColorTop;
        draft.skin.rightEyeColorBottom = draft.skin.eyeColorBottom;
        applyDraftToStage();
      } else {
        eyeColorTarget = 'right';
      }
      renderPicker();
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-eye-side]').forEach((btn) => {
      btn.addEventListener('click', () => {
        eyeColorTarget = btn.dataset.eyeSide === 'right' ? 'right' : 'left';
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-eye-hex]').forEach((btn) => {
      btn.addEventListener('click', () => applyEyeColor(btn.dataset.eyeHex || '#4999f0'));
    });
    document.getElementById('st-eye-custom-color')?.addEventListener('input', (e) => {
      applyEyeColor((e.target as HTMLInputElement).value);
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-pupil]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.skin.pupilShape = btn.dataset.pupil as CatPupilShape;
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-catch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = btn.dataset.catch as CatEyeCatchlightStyle;
        draft.skin.eyeCatchlight = c !== 'none';
        draft.skin.eyeCatchlightStyle = c;
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-eye-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.eyeSize;
        draft.skin.eyeScale = k === 'gentle' ? 0.90 : k === 'big' ? 1.14 : 1.02;
        applyDraftToStage();
        renderPicker();
      });
    });
    document.getElementById('st-sw-eyeliner')?.addEventListener('click', () => {
      draft.skin.eyeEyeliner = draft.skin.eyeEyeliner === false;
      applyDraftToStage();
      renderPicker();
    });
    return;
  }

  if (activePart === 'face') {
    const curMouth = draft.skin.mouthShape || 'w';
    const curBrow = draft.skin.eyebrowStyle || 'none';
    const curNose = draft.skin.noseShape || 'cat';
    const curWhisker = getWhiskerKey();
    const curBlush = getBlushKey();

    pickerBody.innerHTML = `
      <div class="st-group">
        <div class="st-group-head">
          <strong>嘴型</strong>
        </div>
        <div class="st-card-grid-5">
          ${MOUTHS.map(
            (m) => `
            <button type="button" class="st-tile ${curMouth === m.id ? 'active' : ''}" data-mouth="${m.id}">
              ${m.svg}
              <span class="st-tile-label">${m.label}</span>
            </button>`,
          ).join('')}
        </div>
      </div>

      <div class="st-group">
        <div class="st-group-head">
          <strong>眉毛</strong>
        </div>
        <div class="st-card-grid-5">
          ${EYEBROWS.map(
            (b) => `
            <button type="button" class="st-tile ${curBrow === b.id ? 'active' : ''}" data-brow="${b.id}">
              ${b.svg}
              <span class="st-tile-label">${b.label}</span>
            </button>`,
          ).join('')}
        </div>
      </div>

      <div class="st-group">
        <div class="st-group-head">
          <strong>鼻型、胡须与腮红</strong>
        </div>
        <div class="st-card-grid-4">
          ${NOSES.map(
            (n) => `
            <button type="button" class="st-tile ${curNose === n.id ? 'active' : ''}" data-nose="${n.id}">
              ${n.svg}
              <span class="st-tile-label">${n.label}</span>
            </button>`,
          ).join('')}
        </div>
        <div class="st-seg-row">
          ${(
            [
              ['short', '清爽短须'],
              ['mid', '标准胡须'],
              ['long', '长须绅士'],
            ] as const
          )
            .map(
              ([k, lbl]) =>
                `<button type="button" class="st-pill ${curWhisker === k ? 'active' : ''}" data-whisker="${k}">${lbl}</button>`,
            )
            .join('')}
        </div>
        <div class="st-seg-row">
          ${(
            [
              ['subtle', '含蓄淡红'],
              ['always', '元气常驻腮红'],
              ['sweet', '甜妹大红晕'],
            ] as const
          )
            .map(
              ([k, lbl]) =>
                `<button type="button" class="st-pill ${curBlush === k ? 'active' : ''}" data-blush="${k}">${lbl}</button>`,
            )
            .join('')}
        </div>
      </div>
    `;

    pickerBody.querySelectorAll<HTMLButtonElement>('[data-mouth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.skin.mouthShape = btn.dataset.mouth as CatMouthShape;
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-brow]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.skin.eyebrowStyle = btn.dataset.brow as CatEyebrowStyle;
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-nose]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.skin.noseShape = btn.dataset.nose as CatNoseShape;
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-whisker]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.whisker;
        draft.skin.whiskerLength = k === 'short' ? 0.68 : k === 'long' ? 1.25 : 1.0;
        applyDraftToStage();
        renderPicker();
      });
    });
    pickerBody.querySelectorAll<HTMLButtonElement>('[data-blush]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.blush;
        draft.skin.blushAlways = k !== 'subtle';
        draft.skin.blushScale = k === 'sweet' ? 1.35 : 1.0;
        applyDraftToStage();
        renderPicker();
      });
    });
    return;
  }

  // Tab 5: Wearables (supports live try-on preview of locked Growth Reward items + Seasonal Gift Box!)
  const hasCrown = isRewardUnlocked(prog, 'crown');
  const hasSunglasses = isRewardUnlocked(prog, 'sunglasses');
  const hasHeadphones = isRewardUnlocked(prog, 'headphones');
  const seasonalGifts = (opsMoodPack?.seasonalAccessories || DEFAULT_OPS_MOOD_PACK.seasonalAccessories)
    .filter((item) => item.enabled && /^[A-Za-z0-9_-]+$/.test(item.id))
    .slice(0, 4);

  const isGiftActive = (item: SeasonalAccessoryItem): boolean => {
    if (item.slot === 'headTop') return !draft.tryCrown && draft.accessories.headTop === item.id;
    if (item.slot === 'face') return !draft.trySunglasses && draft.accessories.face === item.id;
    if (item.slot === 'neck') return draft.accessories.neck === item.id;
    if (item.slot === 'deskProp') return draft.accessories.deskProp === item.id;
    return false;
  };

  const giftLabel = (name: string) => name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const renderGiftThumb = (item: SeasonalAccessoryItem): string => {
    const pseudo: AccessoryCatalogItem = {
      id: item.id,
      slot: item.slot === 'deskProp' ? 'neck' : item.slot,
      name: item.name,
      author: '摸摸鱼',
      description: '',
      defaultColor: item.defaultColor && /^#[0-9a-f]{6}$/i.test(item.defaultColor) ? item.defaultColor : '#d94f38',
      defaultAccent: item.defaultAccent && /^#[0-9a-f]{6}$/i.test(item.defaultAccent) ? item.defaultAccent : '#faf0dc',
      recolorable: false,
      tags: [],
      adopts: 0,
      emoji: '',
    };
    return renderAccessoryThumbSvg(pseudo);
  };

  pickerBody.innerHTML = `
    <div class="st-group is-seasonal-gift" id="st-seasonal-gift-box">
      <div class="st-group-head">
        <strong class="st-gift-title">${icon('gift', 16)} 当季小礼盒</strong>

        <span class="st-gift-count">免费试戴</span>
      </div>
      <div class="st-gift-grid-4">
        ${seasonalGifts
          .map((item) => {
            const active = isGiftActive(item);
            return `
              <button type="button" class="st-gift-card ${active ? 'active' : ''}" data-seasonal-gift="${item.id}" data-seasonal-slot="${item.slot}">
                ${active ? `<span class="st-gift-badge">${icon('check', 14)}</span>` : ''}
                <span class="st-gift-thumb">${renderGiftThumb(item)}</span>
                <span class="st-gift-name">${giftLabel(item.name)}</span>
              </button>`;
          })
          .join('')}
      </div>
      ${
        tryingGiftItem
          ? `<div class="st-gift-trybar" id="st-gift-trybar">
              <span>正在试戴「${giftLabel(tryingGiftItem.name)}」</span>
              <button type="button" class="st-gift-restore-btn" id="btn-gift-restore">还原原搭配</button>
            </div>`
          : ''
      }
    </div>

    <div class="st-group">
      <div class="st-group-head">
        <strong>帽子与发饰</strong>
      </div>
      <div class="st-card-grid-3">
        ${HEAD_ACCESSORIES.map((item) => {
          const isCrownItem = item.id === '__crown__';
          const locked = isCrownItem && !hasCrown;
          const active = isCrownItem ? draft.tryCrown : !draft.tryCrown && draft.accessories.headTop === item.id;
          return `
            <button type="button" class="st-tile ${active ? 'active' : ''} ${locked ? 'locked' : ''}" data-wear-head="${item.id ?? ''}" ${locked ? 'title="邀 5 位搭子解锁，可试戴"' : ''}>
              ${locked ? `<span class="st-lock-tag">${icon('lock', 13)}</span>` : ''}
              ${item.svg}
              <span class="st-tile-label">${item.label}</span>
            </button>`;
        }).join('')}
      </div>
    </div>

    <div class="st-group">
      <div class="st-group-head">
        <strong>眼镜与贴纸</strong>
      </div>
      <div class="st-card-grid-3">
        ${FACE_ACCESSORIES.map((item) => {
          const isRewardGlass = item.id === '__sunglasses__';
          const locked = isRewardGlass && !hasSunglasses;
          const active = isRewardGlass
            ? draft.trySunglasses
            : !draft.trySunglasses && draft.accessories.face === item.id;
          return `
            <button type="button" class="st-tile ${active ? 'active' : ''} ${locked ? 'locked' : ''}" data-wear-face="${item.id ?? ''}" ${locked ? 'title="互动值满 30 分解锁，可试戴"' : ''}>
              ${locked ? `<span class="st-lock-tag">${icon('lock', 13)}</span>` : ''}
              ${item.svg}
              <span class="st-tile-label">${item.label}</span>
            </button>`;
        }).join('')}
      </div>
    </div>

    <div class="st-group">
      <div class="st-group-head">
        <strong>项圈与耳机</strong>
      </div>
      <div class="st-card-grid-3">
        ${NECK_OPTIONS.map((item) => {
          const active =
            item.kind === 'none'
              ? !draft.accessories.neck && draft.collarColor === 'none'
              : item.kind === 'bowtie'
                ? draft.accessories.neck === item.id
                : !draft.accessories.neck && draft.collarColor === item.id;
          return `
            <button type="button" class="st-tile ${active ? 'active' : ''}" data-wear-neck="${item.id}" data-neck-kind="${item.kind}">
              ${item.svg}
              <span class="st-tile-label">${item.label}</span>
            </button>`;
        }).join('')}
      </div>
      <div class="st-toggle-row">
        <div>
          <strong>降噪耳机</strong>${hasHeadphones ? '' : '<small>邀 1 人解锁，可以试戴</small>'}
        </div>
        <button type="button" class="st-switch ${draft.tryHeadphones ? 'on' : ''}" id="st-sw-headphones" role="switch" aria-label="降噪耳机" aria-checked="${draft.tryHeadphones}"></button>
      </div>
    </div>
  `;

  pickerBody.querySelectorAll<HTMLButtonElement>('[data-seasonal-gift]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.seasonalGift || '';
      const slot = btn.dataset.seasonalSlot as SeasonalAccessoryItem['slot'] | undefined;
      const item = seasonalGifts.find((g) => g.id === id);
      if (!item || !slot) return;
      if (!snapshotBeforeGift) {
        snapshotBeforeGift = cloneWardrobeData(draft.accessories);
      }
      const already = isGiftActive(item);
      if (slot === 'headTop') {
        draft.tryCrown = false;
        draft.accessories.headTop = already ? null : item.id;
        draft.accessories.headTopColor = already ? undefined : item.defaultColor;
        draft.accessories.headTopAccent = already ? undefined : item.defaultAccent;
      } else if (slot === 'face') {
        draft.trySunglasses = false;
        draft.accessories.face = already ? null : item.id;
      } else if (slot === 'neck') {
        draft.accessories.neck = already ? null : item.id;
        draft.accessories.neckColor = already ? undefined : item.defaultColor;
        draft.accessories.neckAccent = already ? undefined : item.defaultAccent;
        if (!already) draft.collarColor = 'none';
      } else if (slot === 'deskProp') {
        draft.accessories.deskProp = already ? null : item.id;
      }
      tryingGiftItem = already ? null : item;
      applyDraftToStage();
      renderPicker();
    });
  });

  document.getElementById('btn-gift-restore')?.addEventListener('click', () => {
    if (snapshotBeforeGift) {
      draft.accessories = cloneWardrobeData(snapshotBeforeGift);
    }
    draft.collarColor = initialDraft.collarColor;
    draft.tryCrown = initialDraft.tryCrown;
    draft.trySunglasses = initialDraft.trySunglasses;
    draft.tryHeadphones = initialDraft.tryHeadphones;
    tryingGiftItem = null;
    applyDraftToStage();
    renderPicker();
  });

  pickerBody.querySelectorAll<HTMLButtonElement>('[data-wear-head]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.wearHead || '';
      if (val === '__crown__') {
        draft.tryCrown = !draft.tryCrown;
        if (draft.tryCrown) draft.accessories.headTop = null;
      } else {
        draft.tryCrown = false;
        const meta = HEAD_ACCESSORIES.find((h) => h.id === (val || null));
        draft.accessories.headTop = val || null;
        draft.accessories.headTopColor = meta?.color;
        draft.accessories.headTopAccent = meta?.accent;
      }
      applyDraftToStage();
      renderPicker();
    });
  });

  pickerBody.querySelectorAll<HTMLButtonElement>('[data-wear-face]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.wearFace || '';
      if (val === '__sunglasses__') {
        draft.trySunglasses = !draft.trySunglasses;
        if (draft.trySunglasses) draft.accessories.face = null;
      } else {
        draft.trySunglasses = false;
        draft.accessories.face = val || null;
      }
      applyDraftToStage();
      renderPicker();
    });
  });

  pickerBody.querySelectorAll<HTMLButtonElement>('[data-wear-neck]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset.wearNeck || 'none';
      const kind = btn.dataset.neckKind;
      if (kind === 'bowtie') {
        const meta = NECK_OPTIONS.find((n) => n.id === val);
        draft.accessories.neck = val;
        draft.accessories.neckColor = meta?.color;
        draft.accessories.neckAccent = meta?.accent;
        draft.collarColor = 'none';
      } else if (kind === 'collar') {
        draft.accessories.neck = null;
        draft.collarColor = val;
      } else {
        draft.accessories.neck = null;
        draft.collarColor = 'none';
      }
      applyDraftToStage();
      renderPicker();
    });
  });

  document.getElementById('st-sw-headphones')?.addEventListener('click', () => {
    draft.tryHeadphones = !draft.tryHeadphones;
    applyDraftToStage();
    renderPicker();
  });
}

function captureCatSquareThumbnail(): string | null {
  try {
    const out = document.createElement('canvas');
    out.width = 160;
    out.height = 160;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    const sw = liveCanvas.width;
    const sh = liveCanvas.height;
    if (sw < 16 || sh < 16) return null;
    // Close-up portrait crop centered tightly on the cat's head & ears so it matches watercolor avatars
    const cropSize = Math.min(sw, sh) * 0.44;
    const sx = Math.max(0, (sw - cropSize) * 0.46);
    const sy = Math.max(0, sh * 0.24);
    const grad = ctx.createRadialGradient(80, 68, 12, 80, 80, 82);
    grad.addColorStop(0, '#fdfaf4');
    grad.addColorStop(1, '#f3eadb');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(80, 80, 80, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(80, 80, 78, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(liveCanvas, sx, sy, cropSize, cropSize, 0, 0, 160, 160);
    ctx.restore();
    return out.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** Safari 13-15 safe rounded rectangle path using arcTo (never calls ctx.roundRect). */
function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCroppedCatPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom = 1.0,
  offsetY = 0,
): void {
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (sw <= 0 || sh <= 0) return;
  const safeZoom = Math.max(1, Math.min(2.4, zoom));
  const baseSide = Math.min(sw, sh);
  const cropSide = Math.max(8, baseSide / safeZoom);
  const cx = sw * 0.5;
  const cy = sh * 0.5 - offsetY * baseSide;
  const sx = Math.max(0, Math.min(sw - cropSide, cx - cropSide * 0.5));
  const sy = Math.max(0, Math.min(sh - cropSide, cy - cropSide * 0.5));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropSide, cropSide, dx, dy, dw, dh);
}

function drawPhotoCropPreview(): void {
  if (!photoCropCanvas || !photoSourceImg) return;
  const ctx = photoCropCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, photoCropCanvas.width, photoCropCanvas.height);
  drawCroppedCatPhoto(
    ctx,
    photoSourceImg,
    0,
    0,
    photoCropCanvas.width,
    photoCropCanvas.height,
    photoCropZoom,
    photoCropOffsetY,
  );
}

function syncExportButtonLabel(): void {
  if (!exportCardBtn) return;
  if (photoSourceImg) {
    exportCardBtn.innerHTML = icon('stamp', 16) + '存工牌';
    exportCardBtn.title = '保存真猫对照工牌';
  } else {
    exportCardBtn.innerHTML = icon('stamp', 16) + '存形象卡';
    exportCardBtn.title = '保存高清暖纸晒图形象卡 PNG';
  }
}

function setRecipeOpen(open: boolean): void {
  recipeBox.classList.toggle('hidden', !open);
  recipeBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    setPhotoDrawerOpen(false);
    recipeInput.focus();
  }
}

function setPhotoDrawerOpen(open: boolean): void {
  if (!photoBox) return;
  const effectiveOpen = Boolean(open) && isFeatureRolledOut('photo_studio');
  photoBox.classList.toggle('hidden', !effectiveOpen);
  photoBtn?.setAttribute('aria-expanded', String(effectiveOpen));
  tabsNav.classList.toggle('st-covered', effectiveOpen);
  pickerBody.classList.toggle('st-covered', effectiveOpen);
  if (effectiveOpen) {
    setRecipeOpen(false);
  }
}

function syncPhotoStudioRolloutUi(): void {
  const enabled = isFeatureRolledOut('photo_studio');
  if (photoBtn) {
    photoBtn.classList.toggle('hidden', !enabled);
  }
  if (!enabled) {
    setPhotoDrawerOpen(false);
  }
}

function updatePhotoDrawerUi(): void {
  const hasPhoto = Boolean(photoSourceImg && photoAnalysis);
  photoEmptyEl?.classList.toggle('hidden', hasPhoto);
  photoPreviewRow?.classList.toggle('hidden', !hasPhoto);
  photoControlsEl?.classList.toggle('hidden', !hasPhoto);
  document.getElementById('st-photo-export-badge')?.classList.toggle('hidden', hasPhoto);
  if (photoDropzone) {
    photoDropzone.tabIndex = hasPhoto ? -1 : 0;
    if (hasPhoto) photoDropzone.removeAttribute('role');
    else photoDropzone.setAttribute('role', 'button');
  }
  syncExportButtonLabel();

  document.querySelectorAll<HTMLButtonElement>('[data-demo-cat]').forEach((btn) => {
    btn.classList.toggle('active', Boolean(photoDemoId && btn.dataset.demoCat === photoDemoId));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-photo-style]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.photoStyle === photoStyleMode);
  });

  if (!hasPhoto || !photoAnalysis) return;

  drawPhotoCropPreview();
  if (photoCoatLabelEl) photoCoatLabelEl.textContent = photoAnalysis.coatLabel;
  if (photoJobLabelEl) photoJobLabelEl.textContent = photoJobTitle;
  if (photoNoteEl) photoNoteEl.textContent = photoAnalysis.confidenceNote;
  if (photoSwatchesEl) {
    photoSwatchesEl.innerHTML = photoAnalysis.palettePreview
      .map((hex) => `<span class="st-photo-swatch-dot" title="${hex}">${colorSample(hex)}</span>`)
      .join('');
  }
}

function applyPhotoAnalysisToDraft(
  result: CatPhotoAnalysisResult,
  opts?: { autoName?: boolean; preferredName?: string; celebrate?: boolean },
): void {
  photoAnalysis = result;
  const targetSkin = photoStyleMode === 'faithful' ? result.faithfulSkin : result.storybookSkin;
  const nextFace = targetSkin.faceShape || 'round';
  const nextChubby = targetSkin.bodyChubbiness ?? 1.0;

  draft.skin = {
    ...draft.skin,
    ...JSON.parse(JSON.stringify(targetSkin)),
    faceShape: nextFace,
    bodyChubbiness: nextChubby,
    headWidth: computeStudioHeadWidth(nextFace, nextChubby),
    jawSquareness: getDefaultJawSquarenessForFaceShape(nextFace),
    id: 'momoyu-custom-cat-2d',
    builtin: false,
  };

  syncBothEyes = !result.heterochromia;
  if (!syncBothEyes) {
    eyeColorTarget = 'right';
  }

  if (opts?.autoName) {
    const candidateName = (opts.preferredName || result.suggestedName || '').trim().slice(0, 12);
    if (candidateName && (!userEditedCatName || Boolean(opts.preferredName))) {
      draft.name = candidateName;
      draft.skin.name = candidateName;
      nameInput.value = candidateName;
    }
  } else {
    draft.skin.name = draft.name;
  }

  photoJobTitle = result.jobTitle;
  updatePhotoDrawerUi();
  applyDraftToStage();
  renderPicker();
  if (opts?.celebrate) {
    engine?.triggerHappyDemo(1800);
    playWarmAtelierSound('boop', soundMuted);
  }
}

function reanalyzeCurrentPhoto(autoName = false, preferredName?: string, celebrate = false): void {
  if (!photoSourceImg) return;
  const res = analyzeCatPhotoElement(
    photoSourceImg,
    { zoom: photoCropZoom, offsetY: photoCropOffsetY },
    { style: photoStyleMode, baseName: preferredName || (userEditedCatName ? draft.name : undefined) },
  );
  applyPhotoAnalysisToDraft(res, { autoName, preferredName, celebrate });
}

function loadPhotoFromSrc(
  src: string,
  opts: { demoId?: DemoCatPresetId | null; preferredName?: string; objectUrl?: string | null },
): void {
  const img = new Image();
  img.onload = () => {
    if (photoSourceObjectUrl && photoSourceObjectUrl !== opts.objectUrl) {
      try {
        URL.revokeObjectURL(photoSourceObjectUrl);
      } catch {}
    }
    photoSourceObjectUrl = opts.objectUrl || null;
    photoSourceImg = img;
    photoDemoId = opts.demoId ?? null;
    photoCropZoom = 1.0;
    photoCropOffsetY = 0;
    if (photoZoomInput) photoZoomInput.value = '1';
    if (photoOffsetYInput) photoOffsetYInput.value = '0';
    reanalyzeCurrentPhoto(true, opts.preferredName, true);
    trackEvent('studio_photo_analyze', {
      demo: Boolean(opts.demoId),
      pattern: photoAnalysis?.pattern || 'solid',
      heterochromia: Boolean(photoAnalysis?.heterochromia),
    });

  };
  img.onerror = () => {
    if (opts.objectUrl) {
      try {
        URL.revokeObjectURL(opts.objectUrl);
      } catch {}
    }
    showToast('这张照片暂时打不开，换一张常见照片格式试试吧');
  };
  img.src = src;
}

function handleSelectedPhotoFile(file: File | null | undefined): void {
  if (!file) return;
  if (!file.type || file.type.indexOf('image/') !== 0) {
    showToast('请挑选一张猫咪图片照片哦');
    return;
  }
  const objectUrl = URL.createObjectURL(file);
  loadPhotoFromSrc(objectUrl, { demoId: null, objectUrl });
}

function loadDemoCatPreset(presetId: DemoCatPresetId): void {
  const meta = DEMO_CAT_PRESETS.find((item) => item.id === presetId);
  const dataUrl = renderDemoCatPhotoDataUrl(presetId, 240);
  if (!dataUrl) return;
  loadPhotoFromSrc(dataUrl, {
    demoId: presetId,
    preferredName: meta?.name,
    objectUrl: null,
  });
}

function buildWorkBadgePillTags(): string[] {
  if (photoAnalysis && photoAnalysis.tags.length > 0) {
    return photoAnalysis.tags.slice(0, 3);
  }
  const patName = PATTERNS.find((p) => p.id === (draft.skin.pattern || 'solid'))?.label || '纯色软毛';
  const faceName = FACE_SHAPES.find((f) => f.id === (draft.skin.faceShape || 'round'))?.label || '软糯圆脸';
  const isHet = Boolean(
    draft.skin.rightEyeColorTop &&
      draft.skin.rightEyeColorTop.toLowerCase() !== draft.skin.eyeColorTop.toLowerCase(),
  );
  return [patName, isHet ? '仙气异瞳' : '灵动双眸', faceName];
}

async function exportIdentityCard(options?: { forceWorkBadge?: boolean }): Promise<void> {
  try {
    const w = 900;
    const h = 1200;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isWorkBadge = Boolean(photoSourceImg || options?.forceWorkBadge);
    const fullRecipe = encodeCatRecipe(draft);
    // Deterministic 8-char uppercase short feature signature (never expose raw Base64 prefix on print card)
    let fnv = 0x811c9dc5;
    for (let i = 0; i < fullRecipe.length; i += 1) {
      fnv ^= fullRecipe.charCodeAt(i);
      fnv = Math.imul(fnv, 0x01000193) >>> 0;
    }
    const shortTag = fnv.toString(16).toUpperCase().padStart(8, '0');
    const shortRecipePreview = `MOMOYU-CAT-${shortTag.slice(0, 4)}-${shortTag.slice(4)}  ·  扫码复刻`;

    // 1) Warm cream parchment background + subtle dot grid
    ctx.fillStyle = '#FAF6EF';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(138, 108, 76, 0.08)';
    for (let y = 36; y < h - 36; y += 28) {
      for (let x = 36; x < w - 36; x += 28) {
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Editorial frame (36px safe margin) using Safari 13-15 safe arcTo path
    ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
    ctx.lineWidth = 2.5;
    drawRoundedRectPath(ctx, 36, 36, w - 72, h - 72, 36);
    ctx.stroke();

    if (isWorkBadge) {
      // Inner subtle warm frame line for ID badge stationery feel
      ctx.strokeStyle = 'rgba(114, 86, 56, 0.12)';
      ctx.lineWidth = 1.4;
      drawRoundedRectPath(ctx, 48, 48, w - 96, h - 96, 28);
      ctx.stroke();

      // Top lanyard strap & die-cut badge slot hole
      ctx.save();
      ctx.fillStyle = '#E46835';
      drawRoundedRectPath(ctx, w / 2 - 22, 0, 44, 54, 8);
      ctx.fill();
      ctx.fillStyle = '#F5C47C';
      ctx.fillRect(w / 2 - 4, 0, 8, 52);

      // Lanyard slot cutout
      ctx.fillStyle = '#E7DEC9';
      drawRoundedRectPath(ctx, w / 2 - 64, 50, 128, 26, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(114, 86, 56, 0.36)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FAF6EF';
      drawRoundedRectPath(ctx, w / 2 - 54, 55, 108, 16, 8);
      ctx.fill();
      ctx.restore();

      // Header left caption
      ctx.textAlign = 'left';
      ctx.fillStyle = '#76695E';
      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText('摸摸鱼工位证件  ·  正式持证上桌', 72, 122);

      // Warm vermilion seal stamp: 主子上桌打工证 · 摸摸鱼
      ctx.save();
      ctx.translate(716, 114);
      ctx.rotate((-7 * Math.PI) / 180);
      ctx.fillStyle = 'rgba(201, 75, 30, 0.08)';
      drawRoundedRectPath(ctx, -124, -26, 248, 52, 13);
      ctx.fill();
      ctx.strokeStyle = 'rgba(201, 75, 30, 0.84)';
      ctx.lineWidth = 2.4;
      drawRoundedRectPath(ctx, -124, -26, 248, 52, 13);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(201, 75, 30, 0.42)';
      ctx.lineWidth = 1.2;
      drawRoundedRectPath(ctx, -118, -20, 236, 40, 9);
      ctx.stroke();
      ctx.fillStyle = '#C94B1E';
      ctx.font = '800 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('主子上桌打工证 · 摸摸鱼', 0, 7);
      ctx.restore();
    } else {
      // 2) Original Atelier Header (y: 76-126)
      ctx.textAlign = 'left';
      ctx.fillStyle = '#E46835';
      ctx.font = '700 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText('MOMOYU ATELIER · 桌面小猫档案', 72, 114);

      // Top-right tilted stamp (x:744, y:108, -8deg)
      ctx.save();
      ctx.translate(744, 108);
      ctx.rotate((-8 * Math.PI) / 180);
      ctx.strokeStyle = 'rgba(201, 75, 30, 0.78)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      drawRoundedRectPath(ctx, -72, -24, 144, 48, 12);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#C94B1E';
      ctx.font = '800 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('同款可复刻', 0, 7);
      ctx.restore();
    }

    // 3) Centered Live Cat Warm Atelier Stage (x:72, y:152, w:756, h:566, rx:34)
    const stageY = isWorkBadge ? 156 : 152;
    const stageH = isWorkBadge ? 556 : 576;
    ctx.save();
    drawRoundedRectPath(ctx, 72, stageY, 756, stageH, 34);
    ctx.clip();

    const stageGrad = ctx.createLinearGradient(72, stageY, 72, stageY + stageH);
    stageGrad.addColorStop(0, '#E9DBC6');
    stageGrad.addColorStop(0.68, '#DFCCA9');
    stageGrad.addColorStop(1, '#3D3028');
    ctx.fillStyle = stageGrad;
    ctx.fillRect(72, stageY, 756, stageH);

    // Soft warm sunlight studio backdrop halo so light-fur cats pop with rich figure-ground contrast
    const glow = ctx.createRadialGradient(w / 2, stageY + 252, 28, w / 2, stageY + 252, 300);
    glow.addColorStop(0, 'rgba(255, 250, 240, 0.74)');
    glow.addColorStop(0.55, 'rgba(247, 232, 206, 0.28)');
    glow.addColorStop(1, 'rgba(61, 48, 40, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(72, stageY, 756, stageH);

    // Warm walnut desk horizon ledge anchoring the keyboard visually
    ctx.fillStyle = '#332821';
    ctx.fillRect(72, stageY + stageH - 154, 756, 154);
    ctx.fillStyle = '#534135';
    ctx.fillRect(72, stageY + stageH - 154, 756, 5);

    // Draw zoomed live cat snapshot centered inside stage card with safe headroom for accessories
    const sw = liveCanvas.width;
    const sh = liveCanvas.height;
    const cropScale = 0.68;
    const cropW = Math.round(sw * cropScale);
    const cropH = Math.round(sh * cropScale);
    const cropX = Math.round((sw - cropW) / 2);
    const cropY = Math.round((sh - cropH) / 2) + Math.round(sh * 0.02);
    const drawH = isWorkBadge ? 528 : 548;
    const drawW = Math.min(732, drawH * (cropW / Math.max(1, cropH)));
    const catDrawX = isWorkBadge && photoSourceImg ? (w - drawW) / 2 - 42 : (w - drawW) / 2;
    ctx.drawImage(liveCanvas, cropX, cropY, cropW, cropH, catDrawX, stageY + 14, drawW, drawH);
    ctx.restore();

    ctx.strokeStyle = 'rgba(83, 65, 53, 0.28)';
    ctx.lineWidth = 2.2;
    drawRoundedRectPath(ctx, 72, stageY, 756, stageH, 34);
    ctx.stroke();

    // 3b) Tilted Mini Polaroid of real cat photo with translucent washi tape on bottom-right!
    if (isWorkBadge && photoSourceImg) {
      ctx.save();
      ctx.translate(716, stageY + stageH - 118);
      ctx.rotate((6.5 * Math.PI) / 180);

      // Soft drop shadow behind polaroid
      ctx.fillStyle = 'rgba(39, 32, 27, 0.24)';
      drawRoundedRectPath(ctx, -96, -108, 198, 232, 12);
      ctx.fill();

      // Polaroid paper frame
      ctx.fillStyle = '#FFFDF9';
      drawRoundedRectPath(ctx, -99, -114, 198, 232, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(114, 86, 56, 0.30)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Cropped real cat photo inside polaroid
      ctx.save();
      drawRoundedRectPath(ctx, -86, -101, 172, 168, 7);
      ctx.clip();
      drawCroppedCatPhoto(ctx, photoSourceImg, -86, -101, 172, 168, photoCropZoom, photoCropOffsetY);
      ctx.restore();

      ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
      ctx.lineWidth = 1.2;
      drawRoundedRectPath(ctx, -86, -101, 172, 168, 7);
      ctx.stroke();

      // Handwritten caption at bottom of polaroid
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6D5D50';
      ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText('自家本尊照', 0, 96);

      // Translucent warm washi tape strip taped across top edge
      ctx.save();
      ctx.translate(-2, -114);
      ctx.rotate((-5 * Math.PI) / 180);
      ctx.fillStyle = 'rgba(241, 196, 122, 0.76)';
      drawRoundedRectPath(ctx, -46, -14, 92, 28, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(196, 138, 62, 0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    // 4) Cat Name, Job Title Badge & Coat Pills (y: 748-868)
    const catNameText = draft.name || '我的专属小猫';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#27201B';
    ctx.font = '800 50px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(catNameText, 72, 796);

    if (isWorkBadge) {
      // Job title warm vermilion pill next to cat name
      const nameW = Math.min(430, ctx.measureText(catNameText).width);
      const pillText = `工位职务 · ${photoJobTitle}`;
      ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      const pillW = Math.min(310, ctx.measureText(pillText).width + 34);
      const pillX = Math.min(w - 72 - pillW, 72 + nameW + 18);
      const pillY = 758;
      ctx.fillStyle = '#FDECE4';
      drawRoundedRectPath(ctx, pillX, pillY, pillW, 42, 21);
      ctx.fill();
      ctx.strokeStyle = 'rgba(228, 104, 53, 0.56)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#B84417';
      ctx.textAlign = 'center';
      ctx.fillText(pillText, pillX + pillW / 2, pillY + 28, pillW - 20);

      // Coat / eye / contour pills row
      ctx.textAlign = 'left';
      const badgeTags = buildWorkBadgePillTags();
      let curTagX = 72;
      const tagY = 824;
      ctx.font = '700 19px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      for (let i = 0; i < badgeTags.length; i += 1) {
        const label = badgeTags[i];
        const tw = ctx.measureText(label).width + 28;
        if (curTagX + tw > w - 72) break;
        ctx.fillStyle = '#F2EBE0';
        drawRoundedRectPath(ctx, curTagX, tagY, tw, 36, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#574A40';
        ctx.fillText(label, curTagX + 14, tagY + 25);
        curTagX += tw + 10;
      }
    } else {
      const patName = PATTERNS.find((p) => p.id === (draft.skin.pattern || 'solid'))?.label || '纯色软毛';
      const faceName = FACE_SHAPES.find((f) => f.id === (draft.skin.faceShape || 'round'))?.label || '软糯圆脸';
      const isHet = Boolean(
        draft.skin.rightEyeColorTop &&
          draft.skin.rightEyeColorTop.toLowerCase() !== draft.skin.eyeColorTop.toLowerCase(),
      );
      const wearTag = draft.accessories.headTop
        ? '定制头饰'
        : draft.skin.mouthShape === 'blep'
          ? '俏皮吐舌'
          : '奶油暖纸风';
      const tagLine = [patName, faceName, isHet ? '异瞳眼神' : '灵动双眸', wearTag].join('  ·  ');
      ctx.fillStyle = '#76695E';
      ctx.font = '600 23px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillText(tagLine, 72, 850);
    }

    // 5) Stationery Tear-Off Recipe Ticket Strip (x:72, y:896, w:756, h:146, rx:24)
    const tx = 72;
    const ty = 896;
    const tw = 756;
    const th = 146;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRectPath(ctx, tx, ty, tw, th, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(114, 86, 56, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Left & right semicircular tear-off notches (10px radius)
    ctx.fillStyle = '#FAF6EF';
    ctx.beginPath();
    ctx.arc(tx, ty + th / 2, 10, -Math.PI / 2, Math.PI / 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tx + tw, ty + th / 2, 10, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.fill();
    ctx.restore();

    // Ticket left zone: label + concise readable recipe code pill + 1-line guide
    ctx.textAlign = 'left';
    ctx.fillStyle = '#B84417';
    ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(
      isWorkBadge ? '上桌打工同款码 · 扫码 1 秒领养同款' : '猫猫配方码 · 1 秒领养同款',
      tx + 28,
      ty + 36,
    );

    ctx.fillStyle = '#F2EBE0';
    drawRoundedRectPath(ctx, tx + 28, ty + 48, 558, 44, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(114, 86, 56, 0.20)';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.fillStyle = '#27201B';
    ctx.font = '700 20px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
    ctx.fillText(shortRecipePreview, tx + 42, ty + 77);

    ctx.fillStyle = '#76695E';
    ctx.font = '500 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('打开摸摸鱼 → 捏脸工坊 → 粘贴配方码，1 秒变同款', tx + 28, ty + 122);

    // Ticket right zone: 108x108 real offline scannable QR code encoding full MOMOYU-CAT-... string
    drawRealQrCode(ctx, tx + tw - 132, ty + 19, 108, fullRecipe);

    // 6) Bottom minimal sign-off (y: 1088-1134)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#76695E';
    ctx.font = '600 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(
      isWorkBadge ? '摸摸鱼 Momoyu · 把自家主子请上桌一起打工' : '摸摸鱼 Momoyu · 4.5MB 免费桌面小猫',
      72,
      1114,
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = '#B84417';
    ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText('momoyu.dianmm.site', w - 72, 1114);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return;
    const filenamePrefix = isWorkBadge ? 'momoyu-cat-work-badge' : 'momoyu-cat-card';
    const mode = await copyOrDownloadPoster(blob, `${filenamePrefix}-${Date.now()}.png`);
    playWarmAtelierSound('bell', soundMuted);
    trackEvent('studio_export_card', { mode, workBadge: isWorkBadge });

    showToast(
      isWorkBadge
        ? mode === 'copied'
          ? '3:4 主子上桌打工工牌已复制！快去晒给搭子看～'
          : '3:4 主子上桌打工工牌 PNG 已保存！快去晒图吧～'
        : mode === 'copied'
          ? '900×1200 暖纸配方卡已复制！点旁「猫猫配方码」可一键发评论区'
          : '900×1200 暖纸配方卡 PNG 已保存！点旁「猫猫配方码」可复制口令',
    );
  } catch (err) {
    showToast(`生成卡片失败：${String(err)}`);
  }
}

function rollCuratedCat(): void {
  const combo = pick(CURATED_ROLL_COMBOS);
  const face = pick(['round', 'square', 'wide', 'fox', 'yuumi', 'oval'] as CatFaceShape[]);
  const ear = pick(['cat', 'round', 'tall', 'folded', 'small'] as CatEarShape[]);
  const pupil = pick(['oval', 'round', 'slit', 'star'] as CatPupilShape[]);
  const mouth = pick(['w', 'smile', 'blep', 'w'] as CatMouthShape[]);
  const brow = pick(['none', 'none', 'soft', 'worried'] as CatEyebrowStyle[]);
  const chub = pick([0.92, 1.0, 1.12, 1.2]);
  const freeHats = HEAD_ACCESSORIES.filter((h) => !h.reward);
  const pickedHat = Math.random() < 0.65 ? pick(freeHats) : freeHats[0];
  const freeFaces = FACE_ACCESSORIES.filter((f) => !f.reward);
  const pickedFace = Math.random() < 0.35 ? pick(freeFaces) : freeFaces[0];

  draft.skin = {
    ...draft.skin,
    id: 'momoyu-custom-cat-2d',
    builtin: false,
    pattern: combo.pattern,
    furColor: combo.furColor,
    furSecondaryColor: combo.furSecondaryColor || combo.furColor,
    maskColor: combo.maskColor,
    stripeColor: combo.stripeColor || combo.furSecondaryColor,
    calicoPatchColor: combo.calicoPatchColor,
    earOuterColor: combo.pattern === 'siamese' ? combo.maskColor : combo.furColor,
    earInnerColor: combo.earInnerColor,
    eyeColorTop: combo.eyeLeft,
    eyeColorBottom: shiftHex(combo.eyeLeft, 30),
    rightEyeColorTop: combo.eyeRight,
    rightEyeColorBottom: shiftHex(combo.eyeRight, 30),
    eyeCatchlight: true,
    eyeCatchlightStyle: pick(['double', 'single', 'star'] as CatEyeCatchlightStyle[]),
    eyeEyeliner: true,
    eyeScale: pick([1.0, 1.08, 1.12]),
    pupilShape: pupil,
    faceShape: face,
    earShape: ear,
    mouthShape: mouth,
    eyebrowStyle: brow,
    noseShape: pick(['cat', 'round', 'small'] as CatNoseShape[]),
    blushAlways: Math.random() < 0.55,
    blushScale: 1.08,
    bodyChubbiness: chub,
    headWidth: computeStudioHeadWidth(face, chub),
    jawSquareness: getDefaultJawSquarenessForFaceShape(face),
    tailFluffy: Math.random() < 0.65,
    tailStyle: Math.random() < 0.65 ? 'plume' : 'classic',
    tailStripes: combo.pattern === 'tabby',
    spots: [],
  };
  syncBothEyes = combo.eyeLeft.toLowerCase() === combo.eyeRight.toLowerCase();
  draft.tryCrown = false;
  draft.trySunglasses = false;
  draft.accessories = {
    ...createEmptyLoadout(),
    headTop: pickedHat.id,
    headTopColor: pickedHat.color,
    headTopAccent: pickedHat.accent,
    face: pickedFace.id,
  };
  if (!nameInput.value.trim() || nameInput.value.trim() === '我的专属小猫') {
    draft.name = combo.title;
    nameInput.value = combo.title;
  }

  playWarmAtelierSound('boop', soundMuted);
  applyDraftToStage();
  engine?.triggerHappyDemo(1800);
  renderPicker();
  trackEvent('studio_random', { pattern: combo.pattern, heterochromia: !syncBothEyes });
  showToast(`随机搭配 · ${combo.title}`);
}

async function saveAndApplyToDesktop(): Promise<void> {
  const saveBtn = document.getElementById('st-btn-save') as HTMLButtonElement;
  if (saveBtn.disabled) return;
  saveBtn.disabled = true;
  saveBtn.textContent = nativeStudio ? '正在换上桌面…' : '正在保存预览…';
  const prevTry = { c: draft.tryCrown, s: draft.trySunglasses, h: draft.tryHeadphones };
  try {
    const cleanName = (nameInput.value || '').trim().slice(0, 12) || '我的专属小猫';
    draft.name = cleanName;
    draft.skin.name = cleanName;
    draft.skin.id = 'momoyu-custom-cat-2d';
    draft.skin.builtin = false;

    const lockedSkipped: string[] = [];
    const allowCrown = draft.tryCrown && isRewardUnlocked(prog, 'crown');
    const allowGlasses = draft.trySunglasses && isRewardUnlocked(prog, 'sunglasses');
    const allowHeadphones = draft.tryHeadphones && isRewardUnlocked(prog, 'headphones');
    if (draft.tryCrown && !allowCrown) lockedSkipped.push('摸鱼金皇冠');
    if (draft.trySunglasses && !allowGlasses) lockedSkipped.push('琥珀小墨镜');
    if (draft.tryHeadphones && !allowHeadphones) lockedSkipped.push('工位降噪耳机');

    // Temporarily reflect actual saved wearables before snapping thumbnail
    draft.tryCrown = allowCrown;
    draft.trySunglasses = allowGlasses;
    draft.tryHeadphones = allowHeadphones;
    applyDraftToStage();
    await new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r)));

    const thumb = captureCatSquareThumbnail();
    const payload = {
      id: 'momoyu-custom-cat',
      title: cleanName,
      preferredMode: '2d',
      dimensions: ['2d'],
      skin: draft.skin,
      accessories: draft.accessories,
    };

    if (nativeStudio) await invoke('import_wardrobe_skin', { payload });
    else savePreviewWardrobe(draft);
    prog.equipped.crown = allowCrown;
    prog.equipped.sunglasses = allowGlasses;
    prog.equipped.headphones = allowHeadphones;
    saveProgression(prog);
    try {
      if (thumb) localStorage.setItem(CUSTOM_CAT_THUMB_STORAGE_KEY, thumb);
      localStorage.setItem(CUSTOM_CAT_NAME_STORAGE_KEY, cleanName);
    } catch {}

    if (!nativeStudio) {
      initialDraft = cloneDraft(draft);
      snapshotBeforeGift = cloneWardrobeData(draft.accessories);
      tryingGiftItem = null;
      renderPicker();
      showToast(lockedSkipped.length ? '预览已保存，未解锁的配饰已收起' : '已保存到本地预览，未改动桌面猫');
      return;
    }

    // Update collar color & broadcast progression + social nickname
    try {
      const curSettings = await invoke<Record<string, unknown>>('get_settings');
      await invoke('update_settings', {
        patch: {
          ...curSettings,
          catBreed: 'momoyu-custom-cat-2d',
          collarColor: draft.collarColor || 'none',
        },
      });
    } catch {}

    void emit('momoyu-progression-updated', { at: Date.now() }).catch(() => {});
    void emit('momoyu-custom-cat-saved', { name: cleanName, id: 'momoyu-custom-cat-2d' }).catch(() => {});
    void invoke('social_rpc', { operation: 'profile', payload: { name: cleanName } }).catch(() => {});

    playWarmAtelierSound('unlock', soundMuted);
    trackEvent('studio_save', {
      pattern: draft.skin.pattern || 'solid',
      heterochromia: Boolean(
        draft.skin.rightEyeColorTop &&
          draft.skin.rightEyeColorTop.toLowerCase() !== draft.skin.eyeColorTop.toLowerCase(),
      ),
      hasHat: Boolean(draft.accessories.headTop || allowCrown),
      hasFaceAcc: Boolean(draft.accessories.face || allowGlasses),
    });

    await flushTelemetry();
    if (lockedSkipped.length > 0) {
      showToast(`已换上桌面！未解锁的「${lockedSkipped.join('、')}」已自动收起`);
      draft.tryCrown = prevTry.c;
      draft.trySunglasses = prevTry.s;
      draft.tryHeadphones = prevTry.h;
      window.setTimeout(() => void closeStudioWindow(), 1200);
    } else {
      showToast(`「${cleanName}」已换上桌面，快去看看吧！`);
      window.setTimeout(() => void closeStudioWindow(), 680);
    }
  } catch (err) {
    draft.tryCrown = prevTry.c;
    draft.trySunglasses = prevTry.s;
    draft.tryHeadphones = prevTry.h;
    applyDraftToStage();
    showToast(`保存失败：${String(err)}`);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = nativeStudio ? '保存并换上' : '保存本地预览';
  }
}

async function closeStudioWindow(): Promise<void> {
  if (!nativeStudio) {
    if (window.opener && !window.opener.closed) window.close();
    else window.location.assign('./menu.html?tab=cats');
    return;
  }
  try {
    await invoke('close_cat_studio_window');
  } catch {
    try {
      await getCurrentWindow().close();
    } catch {}
  }
}

async function boot(): Promise<void> {
  initAppleTheme();
  const studioParams = new URLSearchParams(window.location.search);
  const requestedTab = nativeStudio ? consumeStudioTab() : null;
  const qTabRaw = studioParams.get('tab') || requestedTab;
  if (qTabRaw && ['coat', 'contour', 'eyes', 'face', 'wear'].includes(qTabRaw)) {
    activePart = qTabRaw as StudioPart;
  }
  let shouldOpenPhotoDrawer = qTabRaw === 'photo';
  // A second open can arrive while loading the initial settings. Never reinitialize the draft.
  const switchEntryTab = (tab: unknown) => {
    if (tab !== 'coat' && tab !== 'wear') return;
    activePart = tab;
    shouldOpenPhotoDrawer = false;
    if (!engine) return;
    setRecipeOpen(false);
    setPhotoDrawerOpen(false);
    pickerBody.scrollTop = 0;
    renderPicker();
  };
  if (nativeStudio) {
    void listen(STUDIO_OPEN_EVENT, (ev) => {
      const requested = consumeStudioTab();
      switchEntryTab(ev.payload ?? requested);
    })
      .catch(() => showToast('未能连接面板，请在工坊内切换页签'));
  } else {
    document.getElementById('st-btn-save')!.textContent = '保存本地预览';
    window.addEventListener('message', (ev) => {
      if (ev.origin === location.origin && ev.data?.type === STUDIO_OPEN_EVENT) switchEntryTab(ev.data.tab);
    });
  }
  syncPhotoStudioRolloutUi();
  subscribeRollout(() => {
    syncPhotoStudioRolloutUi();
  });
  void initRolloutEngine();
  scheduleSubwindowAlwaysOnTop(() => false);
  window.addEventListener('focus', () => {
    scheduleSubwindowAlwaysOnTop(() => false);
  });
  window.addEventListener('blur', () => {
    applySubwindowAlwaysOnTop(false);
  });
  document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
    el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon as IconName, 16));
  });
  prog = loadProgression();

  // Load current settings, cats, and wardrobe from Rust backend
  let curBreed = 'ragdoll';
  let curCollar = 'none';
  let cats: CatSkinConfig[] = DEFAULT_BUILTIN_CATS;
  let wardrobe: Partial<WardrobeState> | null = null;
  let profileName = '';

  if (nativeStudio) {
    try {
      const s = await invoke<Record<string, unknown>>('get_settings');
      if (typeof s?.catBreed === 'string') curBreed = s.catBreed;
      if (typeof s?.collarColor === 'string') curCollar = s.collarColor;
      soundMuted = Boolean(s?.soundMuted);
    } catch {}
    try {
      const loadedCats = await invoke<CatSkinConfig[]>('get_cats');
      if (Array.isArray(loadedCats) && loadedCats.length > 0) cats = loadedCats;
    } catch {}
    try {
      wardrobe = await invoke<WardrobeState>('get_wardrobe_state');
    } catch {}
    try {
      const sum = await invoke<{ petId?: string; petName?: string }>('social_status');
      if (sum?.petName) profileName = sum.petName;
      if (sum?.petId) syncRolloutPetId(sum.petId);
    } catch {}
  } else {
    try {
      const preview = readPreviewWardrobe();
      const extra = [...(preview.skins || []), ...(preview.importedSkins || []).map((item) => item.skin)];
      cats = [...cats, ...extra.filter((s) => s?.id && s.furColor && s.eyeColorTop)];
      wardrobe = preview;
      curBreed = preview.activeAssetSkinId || curBreed;
      curCollar = preview.collarColor || curCollar;
    } catch {
      showToast('无法读取本地预览，先使用默认猫咪');
    }
  }
  const requestedBreed = studioParams.get('breed');
  if (requestedBreed && cats.some((c) => c.id === requestedBreed)) curBreed = requestedBreed;

  const baseCat =
    cats.find((c) => c.id === curBreed) ||
    cats.find((c) => c.id === 'momoyu-custom-cat-2d') ||
    DEFAULT_BUILTIN_CATS.find((c) => c.id === curBreed) ||
    DEFAULT_BUILTIN_CATS[0];

  const baseSkin: CatSkinConfig = {
    ...JSON.parse(JSON.stringify(baseCat)),
    id: 'momoyu-custom-cat-2d',
    builtin: false,
  };
  if (!baseSkin.rightEyeColorTop) {
    baseSkin.rightEyeColorTop = baseSkin.eyeColorTop;
    baseSkin.rightEyeColorBottom = baseSkin.eyeColorBottom;
  }
  syncBothEyes =
    !baseSkin.rightEyeColorTop ||
    baseSkin.rightEyeColorTop.toLowerCase() === baseSkin.eyeColorTop.toLowerCase();

  const savedCustomName = (() => {
    try {
      return (localStorage.getItem(CUSTOM_CAT_NAME_STORAGE_KEY) || '').trim();
    } catch {
      return '';
    }
  })();

  const cleanBaseName =
    savedCustomName && savedCustomName !== '摸摸鱼'
      ? savedCustomName
      : profileName && profileName !== '摸摸鱼'
        ? profileName
        : baseCat.name && baseCat.name !== '摸摸鱼'
          ? baseCat.name
          : '专属小猫';

  draft = {
    name: cleanBaseName,
    skin: baseSkin,
    accessories: {
      ...createEmptyLoadout(),
      ...(wardrobe?.skinAccessories?.[curBreed] ?? wardrobe?.activeAccessories ?? {}),
    },
    collarColor: curCollar,
    tryCrown: Boolean(prog.equipped.crown),
    trySunglasses: Boolean(prog.equipped.sunglasses),
    tryHeadphones: Boolean(prog.equipped.headphones),
  };
  initialDraft = cloneDraft(draft);
  snapshotBeforeGift = cloneWardrobeData(draft.accessories);
  opsMoodPack = getCachedOpsMoodPack();
  void loadOpsMoodPack().then((pack) => {
    opsMoodPack = pack;
    if (activePart === 'wear') renderPicker();
  });

  // Optional preview query params for QA verification (?tab=photo&demo=calico-lady / ?tab=wear&breed=ragdoll&gift=winter-scarf)
  const qDemo = studioParams.get('demo') as DemoCatPresetId | null;
  const qGift = studioParams.get('gift');
  if (qGift) {
    const giftItem = opsMoodPack.seasonalAccessories.find((g) => g.id === qGift);
    if (giftItem) {
      if (giftItem.slot === 'headTop') draft.accessories.headTop = giftItem.id;
      else if (giftItem.slot === 'face') draft.accessories.face = giftItem.id;
      else if (giftItem.slot === 'neck') draft.accessories.neck = giftItem.id;
      else if (giftItem.slot === 'deskProp') draft.accessories.deskProp = giftItem.id;
      tryingGiftItem = giftItem;
    }
  }
  nameInput.value = draft.name;

  // Boot embedded live 40FPS KuroCatEngine on the left stage
  engine = new KuroCatEngine(liveCanvas, { embedded: true, allowDeepSleepFreeze: false });
  engine.setFpsCap(40);
  engine.setRenderScale(0.95);
  engine.setMouseVisible(false);
  engine.setKeyboardConfig('65', 'cat', prog.equipped.keyboardTheme !== 'dark');
  engine.onAfterRender = () => {
    const ctx = liveCanvas.getContext('2d');
    if (!ctx || !engine) return;
    drawHeterochromiaEyeOverlay2D(ctx, engine, draft.skin, { inCatSpace: false });
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - lastFrameTs) / 1000));
    lastFrameTs = now;
    animPhase = (animPhase + dt) % 628;
    const hasAcc = Boolean(
      draft.accessories.headTop || draft.accessories.face || draft.accessories.neck || draft.accessories.deskProp,
    );
    if (hasAcc) {
      drawAccessories2D(ctx, engine, draft.accessories, animPhase, false, false);
    }
  };
  engine.start();
  applyDraftToStage();
  renderPicker();
  updatePhotoDrawerUi();
  syncPhotoStudioRolloutUi();
  if (shouldOpenPhotoDrawer && isFeatureRolledOut('photo_studio')) {
    setPhotoDrawerOpen(true);
    if (qDemo && DEMO_CAT_PRESETS.some((p) => p.id === qDemo)) {
      loadDemoCatPreset(qDemo);
    }
  }
  trackEvent('studio_open', { fromBreed: curBreed });

  // Interactive pet/boop directly on the live cat stage
  liveCanvas.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      liveCanvas.click();
    }
  });
  liveCanvas.addEventListener('click', () => {
    if (!engine) return;
    tapToggle = (tapToggle + 1) % 3;
    if (tapToggle === 0) {
      engine.triggerHappyDemo(2200);
      stageHint.textContent = '喵～舒服得眯起眼啦';
    } else if (tapToggle === 1) {
      engine.triggerBoopDemo();
      stageHint.textContent = '戳到小鼻头了，打个小喷嚏！';
    } else {
      engine.triggerChinScratchDemo(2400);
      stageHint.textContent = '呼噜呼噜～最喜欢挠下巴';
    }
    playWarmAtelierSound('boop', soundMuted);
  });

  // Tab switching
  tabsNav.querySelectorAll<HTMLButtonElement>('.st-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activePart = (btn.dataset.part as StudioPart) || 'coat';
      renderPicker();
    });
  });

  // Name editing
  nameInput.addEventListener('input', () => {
    userEditedCatName = true;
    draft.name = nameInput.value.trim().slice(0, 12) || '我的专属小猫';
    applyDraftToStage();
  });

  // Offline Real-Cat Photo Studio Drawer Events
  photoBtn?.addEventListener('click', () => {
    if (!isFeatureRolledOut('photo_studio')) return;
    const isHidden = Boolean(photoBox?.classList.contains('hidden'));
    setPhotoDrawerOpen(isHidden);
  });
  document.getElementById('st-photo-close')?.addEventListener('click', () => {
    setPhotoDrawerOpen(false);
  });
  photoDropzone?.addEventListener('click', (e) => {
    if (!isFeatureRolledOut('photo_studio')) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('#st-photo-job-btn') || target?.closest('#st-photo-reupload')) return;
    photoFileInput?.click();
  });
  photoDropzone?.addEventListener('keydown', (e) => {
    if (!isFeatureRolledOut('photo_studio') || e.target !== photoDropzone) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      photoFileInput?.click();
    }
  });
  document.getElementById('st-photo-reupload')?.addEventListener('click', (e) => {
    if (!isFeatureRolledOut('photo_studio')) return;
    e.stopPropagation();
    photoFileInput?.click();
  });
  photoFileInput?.addEventListener('change', () => {
    if (!isFeatureRolledOut('photo_studio')) {
      photoFileInput.value = '';
      return;
    }
    const file = photoFileInput.files && photoFileInput.files.length > 0 ? photoFileInput.files[0] : null;
    handleSelectedPhotoFile(file);
    photoFileInput.value = '';
  });
  photoDropzone?.addEventListener('dragover', (e) => {
    if (!isFeatureRolledOut('photo_studio')) return;
    e.preventDefault();
    photoDropzone.classList.add('is-dragover');
  });
  photoDropzone?.addEventListener('dragleave', () => {
    photoDropzone.classList.remove('is-dragover');
  });
  photoDropzone?.addEventListener('drop', (e) => {
    if (!isFeatureRolledOut('photo_studio')) return;
    e.preventDefault();
    photoDropzone.classList.remove('is-dragover');
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleSelectedPhotoFile(files[0]);
    }
  });
  document.querySelectorAll<HTMLButtonElement>('[data-demo-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isFeatureRolledOut('photo_studio')) return;
      const id = btn.dataset.demoCat as DemoCatPresetId | undefined;
      if (id) loadDemoCatPreset(id);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-photo-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.photoStyle === 'faithful' ? 'faithful' : 'storybook';
      photoStyleMode = mode;
      if (photoAnalysis) {
        applyPhotoAnalysisToDraft(photoAnalysis, { autoName: false, celebrate: false });
        showToast(mode === 'storybook' ? '已切换奶油绘本柔化调色' : '已切换原片高保真还原色');
      } else {
        updatePhotoDrawerUi();
      }
    });
  });
  document.getElementById('st-photo-job-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const curIdx = CAT_WORK_TITLES.indexOf(photoJobTitle);
    const nextIdx = (curIdx + 1) % CAT_WORK_TITLES.length;
    photoJobTitle = CAT_WORK_TITLES[nextIdx];
    if (photoJobLabelEl) photoJobLabelEl.textContent = photoJobTitle;
    playWarmAtelierSound('boop', soundMuted);
  });
  const schedulePhotoReanalyze = () => {
    drawPhotoCropPreview();
    if (photoReanalyzeTimer !== null) window.clearTimeout(photoReanalyzeTimer);
    photoReanalyzeTimer = window.setTimeout(() => {
      photoReanalyzeTimer = null;
      reanalyzeCurrentPhoto(false, undefined, false);
    }, 45);
  };
  photoZoomInput?.addEventListener('input', () => {
    const val = parseFloat(photoZoomInput.value);
    photoCropZoom = Number.isFinite(val) ? val : 1.0;
    schedulePhotoReanalyze();
  });
  photoOffsetYInput?.addEventListener('input', () => {
    const val = parseFloat(photoOffsetYInput.value);
    photoCropOffsetY = Number.isFinite(val) ? val : 0;
    schedulePhotoReanalyze();
  });
  document.getElementById('st-photo-export-badge')?.addEventListener('click', () => {
    void exportIdentityCard({ forceWorkBadge: true });
  });

  // Stage quick buttons
  document.getElementById('st-btn-random')?.addEventListener('click', rollCuratedCat);
  document.getElementById('st-btn-reset')?.addEventListener('click', () => {
    draft = cloneDraft(initialDraft);
    nameInput.value = draft.name;
    userEditedCatName = false;
    photoSourceImg = null;
    photoAnalysis = null;
    photoDemoId = null;
    if (photoSourceObjectUrl) {
      try {
        URL.revokeObjectURL(photoSourceObjectUrl);
      } catch {}
      photoSourceObjectUrl = null;
    }
    syncBothEyes =
      !draft.skin.rightEyeColorTop ||
      draft.skin.rightEyeColorTop.toLowerCase() === draft.skin.eyeColorTop.toLowerCase();
    updatePhotoDrawerUi();
    applyDraftToStage();
    renderPicker();
    showToast(nativeStudio ? '已还原打开时的样子' : '已还原预览');
  });
  document.getElementById('st-btn-export-card')?.addEventListener('click', () => void exportIdentityCard());

  // Recipe code drawer
  recipeBtn.addEventListener('click', () => setRecipeOpen(recipeBox.classList.contains('hidden')));
  document.getElementById('st-recipe-close')?.addEventListener('click', () => {
    setRecipeOpen(false);
  });
  document.getElementById('st-recipe-copy')?.addEventListener('click', async () => {
    const code = encodeCatRecipe(draft);
    try {
      await navigator.clipboard.writeText(code);
      playWarmAtelierSound('bell', soundMuted);
      showToast('配方码已复制，发给搭子就能用同款');
    } catch {
      recipeInput.value = code;
      recipeInput.select();
      showToast('已填入下方输入框，请手动复制');
    }
  });
  document.getElementById('st-recipe-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const parsed = decodeCatRecipe(recipeInput.value);
    if (!parsed) {
      showToast('配方码格式不对哦，请粘贴完整的 MOMOYU-CAT-... 配方码');
      return;
    }
    draft = parsed;
    nameInput.value = draft.name;
    syncBothEyes =
      !draft.skin.rightEyeColorTop ||
      draft.skin.rightEyeColorTop.toLowerCase() === draft.skin.eyeColorTop.toLowerCase();
    recipeInput.value = '';
    setRecipeOpen(false);
    playWarmAtelierSound('unlock', soundMuted);
    applyDraftToStage();
    engine?.triggerHappyDemo(2000);
    renderPicker();
    showToast(`已套用「${draft.name}」的猫猫配方！`);
  });

  // Footer & Close
  document.getElementById('st-btn-save')?.addEventListener('click', () => void saveAndApplyToDesktop());
  document.getElementById('st-btn-cancel')?.addEventListener('click', () => void closeStudioWindow());
  document.getElementById('st-btn-close')?.addEventListener('click', () => void closeStudioWindow());
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (photoBox && !photoBox.classList.contains('hidden')) {
        setPhotoDrawerOpen(false);
        photoBtn?.focus();
        return;
      }
      if (!recipeBox.classList.contains('hidden')) {
        setRecipeOpen(false);
        recipeBtn.focus();
        return;
      }
      void closeStudioWindow();
    }
  });
}

void boot();
