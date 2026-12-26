import type { CatSkinConfig } from '../catSkins';
import { BUILTIN_WEB_CATS } from '../builtinCats';
import type { AccessoryLoadout } from '../wardrobeTypes';

export type SquareBreedId = 'ragdoll' | 'calico' | 'black';

export const SQUARE_ALLOWED_BREEDS: readonly SquareBreedId[] = ['ragdoll', 'calico', 'black'] as const;

export const SQUARE_BREED_LABELS: Record<SquareBreedId, string> = {
  ragdoll: '布偶',
  calico: '三花',
  black: '小黑',
};

export interface SquareMoodPreset {
  id: string;
  label: string;
  bg: string;
  fg: string;
  darkBg: string;
  darkFg: string;
}

export const SQUARE_MOOD_PRESETS: readonly SquareMoodPreset[] = [
  { id: 'waiting_friday', label: '默默等周五', bg: '#fff1e6', fg: '#b84418', darkBg: 'rgba(255, 168, 112, 0.18)', darkFg: '#ffc299' },
  { id: 'no_burnout', label: '今日绝不内耗', bg: '#e9f8ef', fg: '#196743', darkBg: 'rgba(104, 211, 145, 0.18)', darkFg: '#9ae6b4' },
  { id: 'typing_hard', label: '努力搬砖中', bg: '#e8f5fc', fg: '#1d5d85', darkBg: 'rgba(114, 194, 240, 0.18)', darkFg: '#9cd8ff' },
  { id: 'need_pet', label: '求顺毛摸头', bg: '#fdeef2', fg: '#a83b5d', darkBg: 'rgba(244, 146, 166, 0.18)', darkFg: '#ffb3c4' },
  { id: 'cozy_fish', label: '带薪深呼吸', bg: '#fff8dd', fg: '#8a5c00', darkBg: 'rgba(255, 214, 102, 0.18)', darkFg: '#ffe082' },
  { id: 'coffee_saved', label: '冰美式续命中', bg: '#f5ede4', fg: '#6f4627', darkBg: 'rgba(210, 168, 130, 0.18)', darkFg: '#e6c3a5' },
  { id: 'almost_offwork', label: '倒数下班啦', bg: '#ffede8', fg: '#ba3f22', darkBg: 'rgba(255, 136, 106, 0.18)', darkFg: '#ffb19c' },
  { id: 'quiet_focus', label: '安静陪敲键盘', bg: '#f2eee8', fg: '#4d433b', darkBg: 'rgba(218, 206, 192, 0.16)', darkFg: '#e2d7ca' },
  { id: 'nap_time', label: '午后犯困打盹', bg: '#f1eefb', fg: '#564196', darkBg: 'rgba(176, 158, 242, 0.18)', darkFg: '#cec0ff' },
  { id: 'payday_wish', label: '期待发薪日', bg: '#fff3c7', fg: '#8a5200', darkBg: 'rgba(255, 207, 70, 0.18)', darkFg: '#ffdf78' },
  { id: 'rainy_desk', label: '听雨窝在桌角', bg: '#eaf4f7', fg: '#245a6e', darkBg: 'rgba(126, 200, 224, 0.18)', darkFg: '#a2dce8' },
  { id: 'weekend_loading', label: '周末进度条加载中', bg: '#eef8e6', fg: '#2e6622', darkBg: 'rgba(146, 216, 114, 0.18)', darkFg: '#b8e89e' },
] as const;

export const SQUARE_MOOD_MAP: ReadonlyMap<string, SquareMoodPreset> = new Map(
  SQUARE_MOOD_PRESETS.map((m) => [m.id, m]),
);

export const SQUARE_ALLOWED_ACCESSORY_IDS: ReadonlySet<string> = new Set([
  // Seasonal Layer A gifts
  'winter-scarf',
  'xmas-antlers',
  'monday-coffee',
  'friday-shades',
  // Builtin catalog
  'witch-hat',
  'beret',
  'sprout',
  'halo',
  'straw-hat',
  'fish-clip',
  'chef-hat',
  'santa-hat',
  'crown',
  'sunglasses',
  'round-glasses',
  'heart-blush',
  'red-bowtie',
  'bell-collar',
  'gold-chain',
  'scarf',
]);

export const SQUARE_ACCESSORY_LABELS: Readonly<Record<string, string>> = {
  'winter-scarf': '冬至暖围巾',
  'xmas-antlers': '圣诞小鹿角',
  'monday-coffee': '周一续命咖啡杯',
  'friday-shades': '周五摸鱼小墨镜',
  'witch-hat': '星夜小巫师帽',
  beret: '奶油贝雷帽',
  sprout: '幸运小发芽',
  halo: '天使光环',
  'straw-hat': '海风小草帽',
  'fish-clip': '招财小鱼发卡',
  'chef-hat': '小主厨高帽',
  'santa-hat': '圣诞绒绒帽',
  crown: '摸鱼小皇冠',
  sunglasses: '酷酷墨镜',
  'round-glasses': '金丝圆框眼镜',
  'heart-blush': '星光爱心腮红贴',
  'red-bowtie': '丝绒蝴蝶领结',
  'bell-collar': '焦糖颈铃',
  'gold-chain': '暴富小金链',
  scarf: '暖绒小围巾',
};

export interface SquareRecipeSkin {
  furColor?: string;
  furSecondaryColor?: string;
  outlineColor?: string;
  pattern?: CatSkinConfig['pattern'];
  maskColor?: string;
  bellyBibColor?: string;
  calicoPatchColor?: string;
  earOuterColor?: string;
  earInnerColor?: string;
  eyeColorTop?: string;
  eyeColorBottom?: string;
  rightEyeColorTop?: string;
  rightEyeColorBottom?: string;
  pupilColor?: string;
  pupilShape?: CatSkinConfig['pupilShape'];
  eyeCatchlight?: boolean;
  eyeCatchlightStyle?: CatSkinConfig['eyeCatchlightStyle'];
  faceShape?: CatSkinConfig['faceShape'];
  earShape?: CatSkinConfig['earShape'];
  noseShape?: CatSkinConfig['noseShape'];
  mouthShape?: CatSkinConfig['mouthShape'];
  blushAlways?: boolean;
  blushColor?: string;
  headWidth?: number;
  eyeScale?: number;
  bodyChubbiness?: number;
}

export interface SquareRecipeAccessories {
  headTop?: string | null;
  headTopColor?: string;
  headTopAccent?: string;
  face?: string | null;
  neck?: string | null;
  neckColor?: string;
  neckAccent?: string;
  deskProp?: string | null;
  headset?: boolean;
}

export interface SquareRecipe {
  skin?: SquareRecipeSkin;
  accessories?: SquareRecipeAccessories;
}

export interface SquareCatCard {
  id: string;
  displayName: string;
  breed: SquareBreedId;
  recipe: SquareRecipe;
  moodId: string;
  petCount: number;
  friendCode: string | null;
  isOfficial: boolean;
  createdAt: number;
}

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const RGBA_COLOR_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/;
const FRIEND_CODE_RE = /^[A-Z0-9-]{4,20}$/;

const ALLOWED_PATTERNS = new Set(['solid', 'bicolor', 'tuxedo', 'tabby', 'calico', 'siamese', 'shaded']);
const ALLOWED_FACE_SHAPES = new Set(['round', 'square', 'wide', 'fox', 'oval', 'yuumi']);
const ALLOWED_EAR_SHAPES = new Set(['cat', 'round', 'tall', 'small', 'wide', 'folded', 'floppy', 'none']);
const ALLOWED_PUPIL_SHAPES = new Set(['oval', 'round', 'slit', 'dot', 'star']);
const ALLOWED_NOSE_SHAPES = new Set(['cat', 'round', 'wide', 'small', 'none']);
const ALLOWED_MOUTH_SHAPES = new Set(['w', 'smile', 'flat', 'blep', 'none']);
const ALLOWED_CATCHLIGHT = new Set(['none', 'single', 'double', 'star']);

const SKIN_COLOR_KEYS: ReadonlyArray<keyof SquareRecipeSkin> = [
  'furColor',
  'furSecondaryColor',
  'outlineColor',
  'maskColor',
  'bellyBibColor',
  'calicoPatchColor',
  'earOuterColor',
  'earInnerColor',
  'eyeColorTop',
  'eyeColorBottom',
  'rightEyeColorTop',
  'rightEyeColorBottom',
  'pupilColor',
  'blushColor',
];

function isSafeColor(val: unknown): val is string {
  return typeof val === 'string' && (HEX_COLOR_RE.test(val.trim()) || RGBA_COLOR_RE.test(val.trim()));
}

export function isSquareBreed(value: unknown): value is SquareBreedId {
  return value === 'ragdoll' || value === 'calico' || value === 'black';
}

export function sanitizeSquareFriendCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed || !FRIEND_CODE_RE.test(trimmed)) return null;
  return trimmed;
}

/**
 * Strip all non-whitelisted fields, free text, and custom image fields (customParts2D / customSticker / dataUrl)
 * from any local skin + accessory loadout before publishing or rendering in Cat Square.
 */
export function sanitizeSquareRecipe(raw: unknown): SquareRecipe {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { skin: {}, accessories: {} };
  }
  const src = raw as Record<string, unknown>;
  const cleanSkin: SquareRecipeSkin = {};
  if (src.skin && typeof src.skin === 'object' && !Array.isArray(src.skin)) {
    const s = src.skin as Record<string, unknown>;
    for (const key of SKIN_COLOR_KEYS) {
      if (isSafeColor(s[key])) {
        (cleanSkin as Record<string, unknown>)[key] = (s[key] as string).trim();
      }
    }
    if (typeof s.pattern === 'string' && ALLOWED_PATTERNS.has(s.pattern)) {
      cleanSkin.pattern = s.pattern as CatSkinConfig['pattern'];
    }
    if (typeof s.faceShape === 'string' && ALLOWED_FACE_SHAPES.has(s.faceShape)) {
      cleanSkin.faceShape = s.faceShape as CatSkinConfig['faceShape'];
    }
    if (typeof s.earShape === 'string' && ALLOWED_EAR_SHAPES.has(s.earShape)) {
      cleanSkin.earShape = s.earShape as CatSkinConfig['earShape'];
    }
    if (typeof s.pupilShape === 'string' && ALLOWED_PUPIL_SHAPES.has(s.pupilShape)) {
      cleanSkin.pupilShape = s.pupilShape as CatSkinConfig['pupilShape'];
    }
    if (typeof s.noseShape === 'string' && ALLOWED_NOSE_SHAPES.has(s.noseShape)) {
      cleanSkin.noseShape = s.noseShape as CatSkinConfig['noseShape'];
    }
    if (typeof s.mouthShape === 'string' && ALLOWED_MOUTH_SHAPES.has(s.mouthShape)) {
      cleanSkin.mouthShape = s.mouthShape as CatSkinConfig['mouthShape'];
    }
    if (typeof s.eyeCatchlightStyle === 'string' && ALLOWED_CATCHLIGHT.has(s.eyeCatchlightStyle)) {
      cleanSkin.eyeCatchlightStyle = s.eyeCatchlightStyle as CatSkinConfig['eyeCatchlightStyle'];
    }
    if (typeof s.eyeCatchlight === 'boolean') cleanSkin.eyeCatchlight = s.eyeCatchlight;
    if (typeof s.blushAlways === 'boolean') cleanSkin.blushAlways = s.blushAlways;
    if (typeof s.headWidth === 'number' && Number.isFinite(s.headWidth)) {
      cleanSkin.headWidth = Math.max(0.78, Math.min(1.32, s.headWidth));
    }
    if (typeof s.eyeScale === 'number' && Number.isFinite(s.eyeScale)) {
      cleanSkin.eyeScale = Math.max(0.55, Math.min(1.45, s.eyeScale));
    }
    if (typeof s.bodyChubbiness === 'number' && Number.isFinite(s.bodyChubbiness)) {
      cleanSkin.bodyChubbiness = Math.max(0.8, Math.min(1.25, s.bodyChubbiness));
    }
  }

  const cleanAcc: SquareRecipeAccessories = {};
  if (src.accessories && typeof src.accessories === 'object' && !Array.isArray(src.accessories)) {
    const a = src.accessories as Record<string, unknown>;
    if (typeof a.headTop === 'string' && SQUARE_ALLOWED_ACCESSORY_IDS.has(a.headTop)) {
      cleanAcc.headTop = a.headTop;
    } else if (a.headTop === null) {
      cleanAcc.headTop = null;
    }
    if (isSafeColor(a.headTopColor)) cleanAcc.headTopColor = a.headTopColor.trim();
    if (isSafeColor(a.headTopAccent)) cleanAcc.headTopAccent = a.headTopAccent.trim();

    if (typeof a.face === 'string' && SQUARE_ALLOWED_ACCESSORY_IDS.has(a.face)) {
      cleanAcc.face = a.face;
    } else if (a.face === null) {
      cleanAcc.face = null;
    }
    if (typeof a.neck === 'string' && SQUARE_ALLOWED_ACCESSORY_IDS.has(a.neck)) {
      cleanAcc.neck = a.neck;
    } else if (a.neck === null) {
      cleanAcc.neck = null;
    }
    if (isSafeColor(a.neckColor)) cleanAcc.neckColor = a.neckColor.trim();
    if (isSafeColor(a.neckAccent)) cleanAcc.neckAccent = a.neckAccent.trim();

    if (typeof a.deskProp === 'string' && SQUARE_ALLOWED_ACCESSORY_IDS.has(a.deskProp)) {
      cleanAcc.deskProp = a.deskProp;
    } else if (a.deskProp === null) {
      cleanAcc.deskProp = null;
    }
    if (typeof a.headset === 'boolean') cleanAcc.headset = a.headset;
  }

  return { skin: cleanSkin, accessories: cleanAcc };
}

const DISPLAY_PREFIXES: Record<SquareBreedId, readonly string[]> = {
  ragdoll: ['布偶小团', '海盐布偶', '云朵布偶', '蓝莓布偶', '棉花布偶'],
  calico: ['三花甜妹', '奶糖三花', '桃桃三花', '栗子三花', '橘汽三花'],
  black: ['小黑工友', '煤球工友', '墨墨小黑', '夜宵小黑', '闪电小黑'],
};

export function generateSquareDisplayName(breed: SquareBreedId, seedNum: number): string {
  const list = DISPLAY_PREFIXES[breed] || DISPLAY_PREFIXES.ragdoll;
  const idx = Math.abs(Math.floor(seedNum)) % list.length;
  const code = String(Math.abs(Math.floor(seedNum)) % 10000).padStart(4, '0');
  return `${list[idx]} · #${code}`;
}

export function buildSkinConfigFromSquareCard(card: Pick<SquareCatCard, 'breed' | 'recipe' | 'displayName'>): CatSkinConfig {
  const base =
    BUILTIN_WEB_CATS.find((c) => c.id === card.breed) ||
    BUILTIN_WEB_CATS.find((c) => c.id === 'ragdoll') ||
    BUILTIN_WEB_CATS[0];
  const s = card.recipe?.skin || {};
  return {
    ...base,
    ...s,
    id: card.breed,
    name: card.displayName,
  };
}

export function buildLoadoutFromSquareCard(card: Pick<SquareCatCard, 'recipe'>): AccessoryLoadout {
  const a = card.recipe?.accessories || {};
  return {
    headTop: a.headTop ?? null,
    headTopColor: a.headTopColor,
    headTopAccent: a.headTopAccent,
    face: a.face ?? null,
    neck: a.neck ?? null,
    neckColor: a.neckColor,
    neckAccent: a.neckAccent,
    deskProp: a.deskProp ?? null,
    headset: Boolean(a.headset),
  };
}

export function summarizeSquareAccessories(recipe: SquareRecipe | undefined): string {
  const a = recipe?.accessories;
  if (!a) return '素颜圆脸小猫';
  const names: string[] = [];
  if (a.headTop && SQUARE_ACCESSORY_LABELS[a.headTop]) names.push(SQUARE_ACCESSORY_LABELS[a.headTop]);
  if (a.face && SQUARE_ACCESSORY_LABELS[a.face]) names.push(SQUARE_ACCESSORY_LABELS[a.face]);
  if (a.neck && SQUARE_ACCESSORY_LABELS[a.neck]) names.push(SQUARE_ACCESSORY_LABELS[a.neck]);
  if (a.deskProp && SQUARE_ACCESSORY_LABELS[a.deskProp]) names.push(SQUARE_ACCESSORY_LABELS[a.deskProp]);
  if (a.headset) names.push('工位降噪耳机');
  if (names.length === 0) return '素颜圆脸小猫';
  return `戴着：${names.slice(0, 2).join(' + ')}`;
}

const SQUARE_EAR_TAG_LABELS: Readonly<Record<string, string>> = {
  folded: '折耳',
  floppy: '垂耳',
  round: '圆耳',
  tall: '高尖耳',
  wide: '宽猫耳',
  small: '小巧耳',
};

const SQUARE_FACE_TAG_LABELS: Readonly<Record<string, string>> = {
  round: '圆脸',
  wide: '大圆脸',
  fox: '狐狸脸',
  square: '方腮脸',
  oval: '鹅蛋脸',
  yuumi: '奶萌脸',
};

const SQUARE_PATTERN_TAG_LABELS: Readonly<Record<string, string>> = {
  tabby: '虎斑',
  tuxedo: '奶牛纹',
  siamese: '暹罗纹',
  shaded: '渐层',
  bicolor: '双色毛',
};

function hasHeterochromia(skin: SquareRecipeSkin | undefined): boolean {
  if (!skin) return false;
  const leftTop = (skin.eyeColorTop || '').trim().toLowerCase();
  const rightTop = (skin.rightEyeColorTop || '').trim().toLowerCase();
  if (rightTop && rightTop !== leftTop) return true;
  const leftBot = (skin.eyeColorBottom || '').trim().toLowerCase();
  const rightBot = (skin.rightEyeColorBottom || '').trim().toLowerCase();
  if (rightBot && rightBot !== leftBot) return true;
  return false;
}

/**
 * Extracts up to `maxTags` (default 3) concise Chinese visual look highlight pills
 * from a square cat card (accessories, ear/face shape, heterochromia, blush, etc.)
 * so users immediately see what wearable traits they get when clicking "穿同款".
 */
export function extractSquareLookTags(
  card: Pick<SquareCatCard, 'breed' | 'recipe'>,
  maxTags = 3,
): string[] {
  const limit = Math.max(1, Math.min(6, Math.floor(maxTags)));
  const tags: string[] = [];
  const pushTag = (label: string | undefined) => {
    const clean = typeof label === 'string' ? label.trim() : '';
    if (!clean) return;
    if (tags.indexOf(clean) >= 0) return;
    if (tags.length < limit) tags.push(clean);
  };

  const acc = card?.recipe?.accessories;
  const skin = card?.recipe?.skin;

  if (acc) {
    if (acc.headTop && SQUARE_ACCESSORY_LABELS[acc.headTop]) pushTag(SQUARE_ACCESSORY_LABELS[acc.headTop]);
    if (acc.face && SQUARE_ACCESSORY_LABELS[acc.face]) pushTag(SQUARE_ACCESSORY_LABELS[acc.face]);
    if (acc.neck && SQUARE_ACCESSORY_LABELS[acc.neck]) pushTag(SQUARE_ACCESSORY_LABELS[acc.neck]);
    if (acc.deskProp && SQUARE_ACCESSORY_LABELS[acc.deskProp]) pushTag(SQUARE_ACCESSORY_LABELS[acc.deskProp]);
    if (acc.headset) pushTag('工位降噪耳机');
  }

  if (skin) {
    if (hasHeterochromia(skin)) pushTag('异瞳');
    if (skin.earShape && SQUARE_EAR_TAG_LABELS[skin.earShape]) pushTag(SQUARE_EAR_TAG_LABELS[skin.earShape]);
    if (skin.faceShape && SQUARE_FACE_TAG_LABELS[skin.faceShape]) pushTag(SQUARE_FACE_TAG_LABELS[skin.faceShape]);
    if (skin.blushAlways) pushTag('腮红');
    if (skin.pupilShape === 'star') pushTag('星星瞳');
    else if (skin.pupilShape === 'slit') pushTag('竖瞳');
    else if (skin.pupilShape === 'round') pushTag('圆瞳');
    if (skin.eyeCatchlightStyle === 'star') pushTag('星光眼');
    else if (skin.eyeCatchlightStyle === 'double') pushTag('双高光眼');
    if (skin.mouthShape === 'blep') pushTag('吐舌');
    else if (skin.mouthShape === 'smile') pushTag('微笑嘴');
    if (skin.pattern && SQUARE_PATTERN_TAG_LABELS[skin.pattern]) {
      pushTag(SQUARE_PATTERN_TAG_LABELS[skin.pattern]);
    }
  }

  if (tags.length === 0) {
    const breedLabel = card?.breed && SQUARE_BREED_LABELS[card.breed] ? SQUARE_BREED_LABELS[card.breed] : '小猫';
    pushTag(`${breedLabel}素颜`);
  }

  return tags;
}

/**
 * 12 Official Showcase Cats (4 ragdoll + 4 calico + 4 black), strictly alternating
 * ragdoll -> calico -> black x 4 rounds, covering all 12 whitelisted moods.
 */
const BASE_TS = 1765641600000; // 2025-12-14 anchor
export const OFFICIAL_SQUARE_CATS: readonly SquareCatCard[] = [
  {
    id: 'official-01',
    displayName: '海盐布偶 · #01',
    breed: 'ragdoll',
    recipe: {
      skin: {
        furColor: '#f6f0e6',
        maskColor: '#9a897d',
        eyeColorTop: '#244b8f',
        eyeColorBottom: '#92d6ff',
        eyeCatchlightStyle: 'double',
      },
      accessories: { neck: 'winter-scarf' },
    },
    moodId: 'waiting_friday',
    petCount: 128,
    friendCode: 'MMY-0101',
    isOfficial: true,
    createdAt: BASE_TS + 12000,
  },
  {
    id: 'official-02',
    displayName: '奶糖三花 · #02',
    breed: 'calico',
    recipe: {
      skin: {
        furColor: '#fcfaf5',
        maskColor: '#ea9446',
        calicoPatchColor: '#4a3c35',
        eyeColorTop: '#b86b14',
        eyeColorBottom: '#ffd369',
        pupilShape: 'round',
      },
      accessories: { face: 'friday-shades' },
    },
    moodId: 'almost_offwork',
    petCount: 114,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 11000,
  },
  {
    id: 'official-03',
    displayName: '煤球工友 · #03',
    breed: 'black',
    recipe: {
      skin: {
        furColor: '#1d1a18',
        earInnerColor: '#f2b8c0',
        eyeColorTop: '#d89b1c',
        eyeColorBottom: '#ffe46b',
        eyeCatchlightStyle: 'double',
      },
      accessories: { deskProp: 'monday-coffee' },
    },
    moodId: 'coffee_saved',
    petCount: 109,
    friendCode: 'MMY-0303',
    isOfficial: true,
    createdAt: BASE_TS + 10000,
  },
  {
    id: 'official-04',
    displayName: '云朵布偶 · #04',
    breed: 'ragdoll',
    recipe: {
      skin: {
        furColor: '#faf4ea',
        maskColor: '#a69386',
        eyeColorTop: '#2f6ea8',
        eyeColorBottom: '#a6e3ff',
        eyeCatchlightStyle: 'star',
        headWidth: 1.06,
      },
      accessories: { headTop: 'xmas-antlers' },
    },
    moodId: 'need_pet',
    petCount: 96,
    friendCode: 'MMY-0404',
    isOfficial: true,
    createdAt: BASE_TS + 9000,
  },
  {
    id: 'official-05',
    displayName: '橘子汽水三花 · #05',
    breed: 'calico',
    recipe: {
      skin: {
        furColor: '#faf5ec',
        maskColor: '#ee9b48',
        calicoPatchColor: '#3f3834',
        faceShape: 'round',
        eyeColorTop: '#3e7f3a',
        eyeColorBottom: '#b8e878',
      },
      accessories: { headTop: 'sprout' },
    },
    moodId: 'no_burnout',
    petCount: 92,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 8000,
  },
  {
    id: 'official-06',
    displayName: '墨墨总监 · #06',
    breed: 'black',
    recipe: {
      skin: {
        furColor: '#242326',
        eyeColorTop: '#d4b838',
        eyeColorBottom: '#fff08a',
        pupilShape: 'slit',
      },
      accessories: { face: 'round-glasses', neck: 'bell-collar' },
    },
    moodId: 'typing_hard',
    petCount: 88,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 7000,
  },
  {
    id: 'official-07',
    displayName: '蓝莓布偶 · #07',
    breed: 'ragdoll',
    recipe: {
      skin: {
        furColor: '#f6f0e6',
        earShape: 'folded',
        eyeColorTop: '#245ab8',
        eyeColorBottom: '#96dcff',
        rightEyeColorTop: '#c27a1a',
        rightEyeColorBottom: '#ffd966',
      },
      accessories: { headTop: 'beret', headTopColor: '#e4d2b4', headTopAccent: '#e46835' },
    },
    moodId: 'cozy_fish',
    petCount: 83,
    friendCode: 'MMY-0707',
    isOfficial: true,
    createdAt: BASE_TS + 6000,
  },
  {
    id: 'official-08',
    displayName: '桃桃三花 · #08',
    breed: 'calico',
    recipe: {
      skin: {
        furColor: '#fdf8f0',
        blushAlways: true,
        blushColor: '#f79ab0',
        eyeColorTop: '#c47122',
        eyeColorBottom: '#ffc86e',
      },
      accessories: { face: 'heart-blush' },
    },
    moodId: 'payday_wish',
    petCount: 79,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 5000,
  },
  {
    id: 'official-09',
    displayName: '夜宵小黑 · #09',
    breed: 'black',
    recipe: {
      skin: {
        furColor: '#1a1816',
        earShape: 'cat',
        eyeColorTop: '#8cc830',
        eyeColorBottom: '#dcf668',
        eyeCatchlightStyle: 'double',
      },
      accessories: { neck: 'red-bowtie' },
    },
    moodId: 'quiet_focus',
    petCount: 74,
    friendCode: 'MMY-0909',
    isOfficial: true,
    createdAt: BASE_TS + 4000,
  },
  {
    id: 'official-10',
    displayName: '棉花布偶 · #10',
    breed: 'ragdoll',
    recipe: {
      skin: {
        furColor: '#f6f0e6',
        earShape: 'round',
        eyeColorTop: '#3276b8',
        eyeColorBottom: '#a8e4ff',
      },
      accessories: { headTop: 'fish-clip' },
    },
    moodId: 'nap_time',
    petCount: 68,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 3000,
  },
  {
    id: 'official-11',
    displayName: '栗子三花 · #11',
    breed: 'calico',
    recipe: {
      skin: {
        furColor: '#f5ead8',
        eyeColorTop: '#7a5230',
        eyeColorBottom: '#d8a674',
        mouthShape: 'smile',
      },
      accessories: { headTop: 'straw-hat' },
    },
    moodId: 'rainy_desk',
    petCount: 64,
    friendCode: 'MMY-1111',
    isOfficial: true,
    createdAt: BASE_TS + 2000,
  },
  {
    id: 'official-12',
    displayName: '闪电小黑 · #12',
    breed: 'black',
    recipe: {
      skin: {
        furColor: '#1b1817',
        earShape: 'wide',
        eyeColorTop: '#d49418',
        eyeColorBottom: '#ffe066',
        eyeCatchlightStyle: 'star',
      },
      accessories: { headset: true },
    },
    moodId: 'weekend_loading',
    petCount: 61,
    friendCode: null,
    isOfficial: true,
    createdAt: BASE_TS + 1000,
  },
];

export function sortAndFilterSquareCats(
  cats: readonly SquareCatCard[],
  opts: { sort?: 'popular' | 'latest'; breed?: 'all' | SquareBreedId } = {},
): SquareCatCard[] {
  const breed = opts.breed && opts.breed !== 'all' ? opts.breed : 'all';
  const sort = opts.sort === 'latest' ? 'latest' : 'popular';
  const filtered = cats.filter((c) => breed === 'all' || c.breed === breed);
  return filtered.slice().sort((a, b) => {
    if (sort === 'latest') {
      if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
      return b.petCount - a.petCount;
    }
    if (b.petCount !== a.petCount) return b.petCount - a.petCount;
    return b.createdAt - a.createdAt;
  });
}

export function encodeRecipeQueryParam(recipe: SquareRecipe): string {
  const clean = sanitizeSquareRecipe(recipe);
  const json = JSON.stringify(clean);
  try {
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  } catch {
    return '';
  }
}

export function decodeRecipeQueryParam(encoded: string | null | undefined): SquareRecipe | null {
  if (!encoded || typeof encoded !== 'string' || encoded.length > 2048) return null;
  try {
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return sanitizeSquareRecipe(parsed);
  } catch {
    return null;
  }
}
