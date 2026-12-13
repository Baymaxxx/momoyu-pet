import catRagdollUrl from '../assets/atelier/cats/ragdoll.webp';
import catCalicoUrl from '../assets/atelier/cats/calico.webp';
import catBlackUrl from '../assets/atelier/cats/black.webp';
import catOrangeUrl from '../assets/atelier/cats/orange-tabby.webp';
import catTuxedoUrl from '../assets/atelier/cats/tuxedo.webp';
import catSiameseUrl from '../assets/atelier/cats/siamese.webp';
import catGoldenUrl from '../assets/atelier/cats/golden-chinchilla.webp';
import catSakuraUrl from '../assets/atelier/cats/sakura-mochi.webp';
import itemBackpackUrl from '../assets/atelier/items/backpack.webp';
import itemFocusTimerUrl from '../assets/atelier/items/focus-timer.webp';
import itemStampBoxUrl from '../assets/atelier/items/stamp-box.webp';
import itemLampUrl from '../assets/atelier/items/lamp.webp';
import itemCalendarUrl from '../assets/atelier/items/calendar.webp';
import itemWeatherUrl from '../assets/atelier/items/weather.webp';
import itemLunchWheelUrl from '../assets/atelier/items/lunch-wheel.webp';
import stampHeadphonesUrl from '../assets/atelier/stamps/headphones.webp';
import stampCoffeeUrl from '../assets/atelier/stamps/move_coffee.webp';
import stampGoldenUrl from '../assets/atelier/stamps/breed_golden_chinchilla.webp';
import stampCrownUrl from '../assets/atelier/stamps/crown.webp';
import stampSunglassesUrl from '../assets/atelier/stamps/sunglasses.webp';
import stampMatchaKbUrl from '../assets/atelier/stamps/kb_matcha.webp';
import stampFireworksUrl from '../assets/atelier/stamps/move_fireworks.webp';
import stampSakuraUrl from '../assets/atelier/stamps/breed_sakura_mochi.webp';
import stampGoldHonorUrl from '../assets/atelier/stamps/gold_stamp.webp';
import propFishUrl from '../assets/atelier/props/fish.webp';
import propCoffeeUrl from '../assets/atelier/props/coffee.webp';
import propPawUrl from '../assets/atelier/props/paw.webp';
import propEnvelopeUrl from '../assets/atelier/props/envelope.webp';
import stageTheaterDeskUrl from '../assets/atelier/stages/theater-desk.webp';

export const ATELIER_CAT_ART: Record<string, string> = {
  ragdoll: catRagdollUrl,
  calico: catCalicoUrl,
  black: catBlackUrl,
  'orange-tabby': catOrangeUrl,
  tuxedo: catTuxedoUrl,
  siamese: catSiameseUrl,
  'golden-chinchilla': catGoldenUrl,
  'sakura-mochi': catSakuraUrl,
};

export const ATELIER_TOOL_ART = {
  backpack: itemBackpackUrl,
  timer: itemFocusTimerUrl,
  stampBox: itemStampBoxUrl,
  lamp: itemLampUrl,
  calendar: itemCalendarUrl,
  weather: itemWeatherUrl,
  lunch: itemLunchWheelUrl,
};

export const ATELIER_STAMP_ART: Record<string, string> = {
  headphones: stampHeadphonesUrl,
  move_coffee: stampCoffeeUrl,
  breed_golden_chinchilla: stampGoldenUrl,
  crown: stampCrownUrl,
  sunglasses: stampSunglassesUrl,
  kb_matcha: stampMatchaKbUrl,
  move_fireworks: stampFireworksUrl,
  breed_sakura_mochi: stampSakuraUrl,
  gold_stamp: stampGoldHonorUrl,
};

export const ATELIER_PROP_ART = {
  fish: propFishUrl,
  coffee: propCoffeeUrl,
  paw: propPawUrl,
  envelope: propEnvelopeUrl,
};

export const ATELIER_STAGE_ART = {
  theaterDesk: stageTheaterDeskUrl,
};

export interface CatPortraitMeta {
  id: string;
  name: string;
  vibe: string;
  fur: string;
  patchL: string;
  patchR: string;
  earIn: string;
  eye: string;
  glow: string;
  muzzle?: string;
  mask?: string;
  unlockRewardId?: 'breed_golden_chinchilla' | 'breed_sakura_mochi';
  unlockHint?: string;
}

export const ATELIER_CAT_CATALOG: CatPortraitMeta[] = [
  {
    id: 'ragdoll',
    name: '布偶猫',
    vibe: '冰蓝甜眸',
    fur: '#faf5ec',
    patchL: '#8a7b70',
    patchR: '#7b6c61',
    earIn: '#f3c6c6',
    eye: '#3b8df5',
    glow: 'rgba(84,166,255,0.42)',
  },
  {
    id: 'calico',
    name: '三花猫',
    vibe: '戏精甜妹',
    fur: '#fffdf9',
    patchL: '#e88b43',
    patchR: '#313238',
    earIn: '#f5b8ba',
    eye: '#4cb944',
    glow: 'rgba(244,162,89,0.45)',
  },
  {
    id: 'black',
    name: '小黑猫',
    vibe: '绿眼机灵',
    fur: '#23252c',
    patchL: '#23252c',
    patchR: '#23252c',
    earIn: '#6e525d',
    eye: '#a4ea3f',
    glow: 'rgba(155,224,62,0.34)',
  },
  {
    id: 'orange-tabby',
    name: '大橘猫',
    vibe: '干饭话痨',
    fur: '#f2a44c',
    patchL: '#dc7c28',
    patchR: '#dc7c28',
    earIn: '#f6c3b6',
    eye: '#68b438',
    glow: 'rgba(245,166,66,0.46)',
  },
  {
    id: 'tuxedo',
    name: '奶牛猫',
    vibe: '拆家喜剧',
    fur: '#262830',
    patchL: '#262830',
    patchR: '#262830',
    earIn: '#d89ca4',
    eye: '#66d458',
    glow: 'rgba(120,145,190,0.35)',
    muzzle: '#ffffff',
  },
  {
    id: 'siamese',
    name: '暹罗猫',
    vibe: '挖煤高冷',
    fur: '#f2e6d4',
    patchL: '#5f4b3e',
    patchR: '#5f4b3e',
    earIn: '#d8b4a6',
    eye: '#42a5f5',
    glow: 'rgba(130,178,240,0.40)',
    mask: '#544136',
  },
  {
    id: 'golden-chinchilla',
    name: '招财金渐层',
    vibe: '邀 3 人限定',
    fur: '#f5cf84',
    patchL: '#dca44a',
    patchR: '#dca44a',
    earIn: '#f7c5be',
    eye: '#4ca644',
    glow: 'rgba(240,180,67,0.48)',
    unlockRewardId: 'breed_golden_chinchilla',
    unlockHint: '累计邀请 3 位工位搭子免费解锁',
  },
  {
    id: 'sakura-mochi',
    name: '樱花奶糕猫',
    vibe: '360 分限定',
    fur: '#fdf0f3',
    patchL: '#e7a4b5',
    patchR: '#e7a4b5',
    earIn: '#ffdce5',
    eye: '#4aa8f5',
    glow: 'rgba(236,122,140,0.44)',
    unlockRewardId: 'breed_sakura_mochi',
    unlockHint: '累计互动值达到 360 分免费解锁',
  },
];

export const CUSTOM_CAT_THUMB_STORAGE_KEY = 'momoyu_custom_cat_thumb_v1';
export const CUSTOM_CAT_NAME_STORAGE_KEY = 'momoyu_custom_cat_name_v1';
export const CUSTOM_CAT_ID = 'momoyu-custom-cat-2d';

export function isCustomCatId(breedId?: string): boolean {
  const k = (breedId || '').trim().toLowerCase();
  return k === CUSTOM_CAT_ID || k.startsWith('momoyu-custom-cat') || k.startsWith('plaza-');
}

export function getCustomCatThumb(): string | null {
  try {
    const raw = localStorage.getItem(CUSTOM_CAT_THUMB_STORAGE_KEY);
    if (raw && raw.startsWith('data:image/')) return raw;
  } catch {}
  return null;
}

export function getCustomCatSavedName(): string {
  try {
    const raw = (localStorage.getItem(CUSTOM_CAT_NAME_STORAGE_KEY) || '').trim();
    if (raw) return raw;
  } catch {}
  return '定制小猫';
}

export function getBreedMeta(breedId?: string): CatPortraitMeta {
  const k = (breedId || 'ragdoll').trim().toLowerCase();
  if (isCustomCatId(k)) {
    return {
      ...ATELIER_CAT_CATALOG[0],
      id: k,
      name: getCustomCatSavedName(),
      vibe: '专属捏脸',
    };
  }
  return ATELIER_CAT_CATALOG.find((x) => x.id === k) ?? ATELIER_CAT_CATALOG[0];
}

export const ATELIER_ICONS = {
  paw: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><circle cx="6.2" cy="7.4" r="1.7" fill="currentColor"/><circle cx="10" cy="5.6" r="1.7" fill="currentColor"/><circle cx="13.8" cy="7.4" r="1.7" fill="currentColor"/><path d="M6.3 13.2C6.3 10.9 8 9.4 10 9.4C12 9.4 13.7 10.9 13.7 13.2C13.7 14.8 12.2 15.8 10 15.8C7.8 15.8 6.3 14.8 6.3 13.2Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5"/></svg>`,
  cat: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M4.5 9.5L4 4.2L8 6.8H12L16 4.2L15.5 9.5C15.9 13.2 13.6 15.8 10 15.8C6.4 15.8 4.1 13.2 4.5 9.5Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/></svg>`,
  eye: `<svg width="15" height="15" viewBox="0 0 20 20" fill="none"><path d="M2.2 10C4 6.2 6.8 4.4 10 4.4C13.2 4.4 16 6.2 17.8 10C16 13.8 13.2 15.6 10 15.6C6.8 15.6 4 13.8 2.2 10Z" stroke="currentColor" stroke-width="1.6"/><circle cx="10" cy="10" r="2.7" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5"/></svg>`,
  bolt: `<svg width="15" height="15" viewBox="0 0 20 20" fill="none"><path d="M11.2 2.4L4.5 11.2H10L8.8 17.6L15.5 8.8H10L11.2 2.4Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"/></svg>`,
  fish: `<svg width="15" height="15" viewBox="0 0 20 20" fill="none"><path d="M3.2 10C5.3 6.7 8.4 5.5 11.8 6.3C13.4 6.7 14.7 7.6 15.6 8.8L17.8 7V13L15.6 11.2C14.7 12.4 13.4 13.3 11.8 13.7C8.4 14.5 5.3 13.3 3.2 10Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="7.4" cy="9.6" r="1" fill="currentColor"/></svg>`,
  coffee: `<svg width="15" height="15" viewBox="0 0 20 20" fill="none"><path d="M4.5 7.5H13.5V12.2C13.5 14.3 11.8 16 9.7 16H8.3C6.2 16 4.5 14.3 4.5 12.2V7.5Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.5"/><path d="M13.5 8.5H15C16.1 8.5 17 9.4 17 10.5C17 11.6 16.1 12.5 15 12.5H13.5" stroke="currentColor" stroke-width="1.5"/><path d="M7.2 4.5C7.2 5.4 7.8 5.8 7.8 6.4M10.4 4.2C10.4 5.1 11 5.5 11 6.1" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  spark: `<svg width="13" height="13" viewBox="0 0 20 20" fill="none"><path d="M10 2.5L11.8 8.2L17.5 10L11.8 11.8L10 17.5L8.2 11.8L2.5 10L8.2 8.2L10 2.5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  sound: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M4 8H7.2L11.4 4.5V15.5L7.2 12H4V8Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M14.2 7.2C15.4 8.4 15.4 11.6 14.2 12.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  mute: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M4 8H7.2L11.4 4.5V15.5L7.2 12H4V8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M14 8L17 12M17 8L14 12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  moon: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M15.4 12.9A6.4 6.4 0 0 1 7.1 4.6a6.4 6.4 0 1 0 8.3 8.3Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  bell: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M18 8a6 6 0 1 0-12 0c0 6-2.5 7.5-2.5 8.5h17C20.5 15.5 18 14 18 8Z" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M9.6 19.2a2.6 2.6 0 0 0 4.8 0" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  bellOff: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M9.6 4.5A6 6 0 0 1 18 10c0 2.3.5 4 1.1 5.2M6.4 8.2C6.1 9 6 9.8 6 10.6c0 4.3-2 5.4-2.5 6.4h12.2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.6 19.6a2.6 2.6 0 0 0 4.8 0" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M3.5 3.5 20.5 20.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  pin: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M7.5 3.5H12.5L11.7 8.5L14.3 11.2V12.5H5.7V11.2L8.3 8.5L7.5 3.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 12.5V17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  gear: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><path d="M10.3 2.4h3.4l.7 2.5a7.7 7.7 0 0 1 2 .8l2.2-1.3 2.4 2.4-1.3 2.2c.3.6.6 1.3.8 2l2.5.7v3.4l-2.5.7c-.2.7-.5 1.4-.8 2l1.3 2.2-2.4 2.4-2.2-1.3c-.6.3-1.3.6-2 .8l-.7 2.5h-3.4l-.7-2.5a7.7 7.7 0 0 1-2-.8l-2.2 1.3-2.4-2.4 1.3-2.2a7.7 7.7 0 0 1-.8-2L1 13.7v-3.4l2.5-.7c.2-.7.5-1.4.8-2L3 5.4 5.4 3l2.2 1.3c.6-.3 1.3-.6 2-.8l.7-2.5Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.1" fill="var(--cp-card, #FAF6EF)" stroke="currentColor" stroke-width="1.8"/></svg>`,
  gift: `<svg width="15" height="15" viewBox="0 0 20 20" fill="none"><rect x="3" y="8.2" width="14" height="8.6" rx="2.2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5"/><path d="M2.2 6.5C2.2 5.7 2.8 5.1 3.6 5.1H16.4C17.2 5.1 17.8 5.7 17.8 6.5V8.2H2.2V6.5Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5"/><path d="M10 5.1V16.8" stroke="currentColor" stroke-width="1.5"/><path d="M10 5.1C9.5 3.3 7.9 2.4 6.7 3.1C5.6 3.7 6.2 5.1 8.2 5.1H10ZM10 5.1C10.5 3.3 12.1 2.4 13.3 3.1C14.4 3.7 13.8 5.1 11.8 5.1H10Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
  replay: `<svg width="12" height="12" viewBox="0 0 20 20" fill="none"><path d="M4.2 9.8A5.8 5.8 0 1 1 5.9 14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M3.6 6.2V10.1H7.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  search: `<svg width="13" height="13" viewBox="0 0 20 20" fill="none"><circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.6"/><path d="M13.2 13.2L17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  dice: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><rect x="3.2" y="3.2" width="13.6" height="13.6" rx="3.2" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5"/><circle cx="7.4" cy="7.4" r="1.15" fill="currentColor"/><circle cx="12.6" cy="7.4" r="1.15" fill="currentColor"/><circle cx="10" cy="10" r="1.15" fill="currentColor"/><circle cx="7.4" cy="12.6" r="1.15" fill="currentColor"/><circle cx="12.6" cy="12.6" r="1.15" fill="currentColor"/></svg>`,
  close: `<svg width="13" height="13" viewBox="0 0 20 20" fill="none"><path d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`,
  glasses: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><rect x="2.2" y="7" width="6.5" height="5.5" rx="2" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5"/><rect x="11.3" y="7" width="6.5" height="5.5" rx="2" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5"/><path d="M8.7 9.5H11.3" stroke="currentColor" stroke-width="1.5"/></svg>`,
  headset: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M4 11V10A6 6 0 0 1 16 10V11" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><rect x="2.8" y="10.2" width="3" height="5" rx="1.4" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.4"/><rect x="14.2" y="10.2" width="3" height="5" rx="1.4" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.4"/></svg>`,
  crown: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M3.5 14.5L2.8 6.8L7.2 10L10 4.8L12.8 10L17.2 6.8L16.5 14.5H3.5Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>`,
  pencil: `<svg width="12" height="12" viewBox="0 0 20 20" fill="none"><path d="M13.6 3.6L16.4 6.4L7.2 15.6L3.6 16.4L4.4 12.8L13.6 3.6Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  timer: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="11" r="6" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5"/><path d="M10 8V11L12.2 12.4M8 3.2H12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  postcard: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><rect x="2.5" y="4.5" width="15" height="11" rx="2.5" fill="currentColor" fill-opacity="0.15" stroke="currentColor" stroke-width="1.5"/><path d="M4 6.8L10 10.8L16 6.8" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  lock: `<svg width="12" height="12" viewBox="0 0 20 20" fill="none"><rect x="4.5" y="9" width="11" height="8" rx="2.2" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5"/><path d="M7 9V6.8A3 3 0 0 1 13 6.8V9" stroke="currentColor" stroke-width="1.5"/></svg>`,
  stamp: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="14" height="14" rx="3" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.4 1.8"/><circle cx="10" cy="10" r="3" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="1.4"/></svg>`,
  toolbox: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><rect x="2.8" y="6.2" width="14.4" height="10.2" rx="2.6" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.5"/><path d="M7 6.2V4.8A1.8 1.8 0 0 1 8.8 3H11.2A1.8 1.8 0 0 1 13 4.8V6.2" stroke="currentColor" stroke-width="1.5"/><path d="M2.8 10.6H17.2M8.8 10.6V12.2H11.2V10.6" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  backpack: `<svg width="15" height="15" viewBox="0 0 20 20" fill="none"><path d="M5.2 8.2C5.2 5.9 7.1 4.4 10 4.4C12.9 4.4 14.8 5.9 14.8 8.2V15.4C14.8 16.3 14.1 17 13.2 17H6.8C5.9 17 5.2 16.3 5.2 15.4V8.2Z" fill="currentColor" fill-opacity="0.18" stroke="currentColor" stroke-width="1.5"/><path d="M7.6 4.5V3.6A2.4 2.4 0 0 1 12.4 3.6V4.5" stroke="currentColor" stroke-width="1.4"/><rect x="7.2" y="10.8" width="5.6" height="3.4" rx="1.2" stroke="currentColor" stroke-width="1.35"/></svg>`,
};

export function renderCatPortraitSvg(breedId: string | undefined, size = 44, collarColor = 'none'): string {
  const b = getBreedMeta(breedId);
  const customThumb = isCustomCatId(breedId) ? getCustomCatThumb() : null;
  const imgUrl = customThumb || ATELIER_CAT_ART[b.id] || ATELIER_CAT_ART.ragdoll;
  const isDarkCoat = !customThumb && (b.id === 'black' || b.id === 'tuxedo');
  const cls = [
    'cp-cat-portrait',
    isDarkCoat ? 'is-dark-coat' : '',
    customThumb ? 'is-custom' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const imgStyle = customThumb
    ? `width:${size}px;height:${size}px;object-fit:cover;border-radius:50%;display:block;pointer-events:none;user-select:none;`
    : `width:${size}px;height:${size}px;object-fit:contain;display:block;pointer-events:none;user-select:none;`;
  const collarHex: Record<string, string> = {
    red: '#e46835',
    blue: '#3b8df5',
    pink: '#ec6294',
    green: '#2c8f5d',
  };
  const strap = collarHex[collarColor] || (collarColor.startsWith('#') ? collarColor : '');
  const bellSize = Math.max(6, Math.min(9, Math.round(size * 0.19)));
  const bellDot =
    strap && size >= 28
      ? `<span class="cp-cat-bell-dot" style="position:absolute;bottom:1px;left:50%;transform:translateX(-50%);width:${bellSize}px;height:${bellSize}px;border-radius:50%;background:${strap};border:1.5px solid var(--cp-avatar-bell-rim, var(--cp-card, #faf6ef));box-shadow:0 1px 3px rgba(45,28,14,0.28);pointer-events:none;z-index:2;"></span>`
      : '';
  return `<span class="${cls}" data-breed="${b.id}" style="position:relative;display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;flex-shrink:0;vertical-align:middle;" aria-hidden="true"><img src="${imgUrl}" alt="" width="${size}" height="${size}" draggable="false" class="cp-cat-portrait-img" style="${imgStyle}"/>${bellDot}</span>`;
}
