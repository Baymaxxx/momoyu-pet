import { icon } from '../ui/icons';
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
  paw: icon('paw'),
  cat: icon('cat'),
  eye: icon('eye'),
  bolt: icon('bolt'),
  fish: icon('fish'),
  coffee: icon('coffee'),
  spark: icon('spark'),
  sound: icon('sound'),
  mute: icon('mute'),
  moon: icon('moon'),
  bell: icon('bell'),
  bellOff: icon('bellOff'),
  pin: icon('pin'),
  gear: icon('gear'),
  gift: icon('gift'),
  replay: icon('replay'),
  search: icon('search'),
  dice: icon('dice'),
  close: icon('close'),
  glasses: icon('glasses'),
  headset: icon('headset'),
  crown: icon('crown'),
  pencil: icon('pencil'),
  timer: icon('timer'),
  postcard: icon('postcard'),
  lock: icon('lock'),
  stamp: icon('stamp'),
  toolbox: icon('toolbox'),
  backpack: icon('backpack'),
};

export interface RenderCatPortraitOptions {
  syncMine?: boolean;
  framing?: 'head' | 'bust';
}

export function renderCatPortraitSvg(
  breedId: string | undefined,
  size = 44,
  collarColor = 'none',
  opts: RenderCatPortraitOptions = {},
): string {
  const b = getBreedMeta(breedId);
  const isCustom = isCustomCatId(breedId);
  const isDarkCoat = !isCustom && (b.id === 'black' || b.id === 'tuxedo');
  const framing = opts.framing || 'head';
  const cls = [
    'cp-cat-portrait',
    isDarkCoat ? 'is-dark-coat' : '',
    'is-live-avatar',
    isCustom ? 'is-custom' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const collar = /^(red|blue|pink|green|none|#[0-9a-f]{6})$/i.test(collarColor) ? collarColor : 'none';
  const bellDot = collar !== 'none' && size >= 28 ? '<span class="cp-cat-bell-dot"></span>' : '';
  const syncAttr = opts.syncMine ? ' data-sync-mine="1"' : '';
  return `<span class="${cls}" data-live-cat-avatar="1" data-breed="${b.id}" data-size="${size}" data-collar="${collar}" data-framing="${framing}"${syncAttr} aria-hidden="true"><canvas class="cp-live-cat-canvas" width="${size}" height="${size}" aria-hidden="true"></canvas>${bellDot}</span>`;
}
