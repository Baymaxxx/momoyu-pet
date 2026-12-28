import { icon } from '../ui/icons';
import { getOfficialTrioAvatarUrl } from './officialTrioAvatars';
import itemBackpackUrl from '../assets/atelier/items/backpack.webp';
import itemFocusTimerUrl from '../assets/atelier/items/focus-timer.webp';
import itemStampBoxUrl from '../assets/atelier/items/stamp-box.webp';
import itemLampUrl from '../assets/atelier/items/lamp.webp';
import itemCalendarUrl from '../assets/atelier/items/calendar.webp';
import itemWeatherUrl from '../assets/atelier/items/weather.webp';
import itemLunchWheelUrl from '../assets/atelier/items/lunch-wheel.webp';
import stampHeadphonesUrl from '../assets/atelier/stamps/headphones.webp';
import stampCoffeeUrl from '../assets/atelier/stamps/move_coffee.webp';
import stampCrownUrl from '../assets/atelier/stamps/crown.webp';
import stampSunglassesUrl from '../assets/atelier/stamps/sunglasses.webp';
import stampMatchaKbUrl from '../assets/atelier/stamps/kb_matcha.webp';
import stampFireworksUrl from '../assets/atelier/stamps/move_fireworks.webp';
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
  breed_golden_chinchilla: itemStampBoxUrl,
  crown: stampCrownUrl,
  sunglasses: stampSunglassesUrl,
  kb_matcha: stampMatchaKbUrl,
  move_fireworks: stampFireworksUrl,
  breed_sakura_mochi: itemStampBoxUrl,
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
  unlockRewardId?: 'breed_golden_chinchilla' | 'breed_sakura_mochi';
  unlockHint?: string;
}

export const ATELIER_CAT_CATALOG: CatPortraitMeta[] = [
  {
    id: 'ragdoll',
    name: '布偶猫',
    vibe: '冰蓝甜眸',
  },
  {
    id: 'calico',
    name: '三花猫',
    vibe: '戏精甜妹',
  },
  {
    id: 'black',
    name: '小黑猫',
    vibe: '琥珀机灵',
  },
  {
    id: 'orange-tabby',
    name: '大橘猫',
    vibe: '干饭话痨',
  },
  {
    id: 'tuxedo',
    name: '奶牛猫',
    vibe: '拆家喜剧',
  },
  {
    id: 'siamese',
    name: '暹罗猫',
    vibe: '挖煤高冷',
  },
  {
    id: 'golden-chinchilla',
    name: '招财金渐层',
    vibe: '邀 3 人限定',
    unlockRewardId: 'breed_golden_chinchilla',
    unlockHint: '累计邀请 3 位工位搭子免费解锁',
  },
  {
    id: 'sakura-mochi',
    name: '樱花奶糕猫',
    vibe: '360 分限定',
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
  groupMemberId?: string;
}

function escapeAttrValue(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderCatPortraitSvg(
  breedId: string | undefined,
  size = 44,
  collarColor = 'none',
  opts: RenderCatPortraitOptions = {},
): string {
  const b = getBreedMeta(breedId);
  const isCustom = isCustomCatId(breedId);
  const customThumb = isCustom ? getCustomCatThumb() : null;
  const avatarUrl = customThumb || getOfficialTrioAvatarUrl(b.id);
  const isDarkCoat = !customThumb && (b.id === 'black' || b.id === 'tuxedo');
  const framing = opts.framing || 'head';
  const cls = [
    'cp-cat-portrait',
    isDarkCoat ? 'is-dark-coat' : '',
    'is-official-trio-avatar',
    isCustom ? 'is-custom' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const collar = /^(red|blue|pink|green|none|#[0-9a-f]{6})$/i.test(collarColor) ? collarColor : 'none';
  const bellDot = collar !== 'none' && size >= 28 ? '<span class="cp-cat-bell-dot"></span>' : '';
  const syncAttr = opts.syncMine ? ' data-sync-mine="1"' : '';
  const memberAttr =
    opts.groupMemberId !== undefined ? ` data-group-member-id="${escapeAttrValue(opts.groupMemberId)}"` : '';
  return `<span class="${cls}" data-trio-avatar="1"${memberAttr} data-avatar-renderer="official-trio" data-breed="${b.id}" data-size="${size}" data-collar="${collar}" data-framing="${framing}"${syncAttr} aria-hidden="true"><img class="cp-cat-portrait-img" src="${avatarUrl}" alt="" width="${size}" height="${size}" draggable="false" decoding="async" data-avatar-renderer="official-trio" data-breed="${b.id}" />${bellDot}</span>`;
}
