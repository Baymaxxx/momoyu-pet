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

export function getBreedMeta(breedId?: string): CatPortraitMeta {
  const k = (breedId || 'ragdoll').trim().toLowerCase();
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
  pin: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><path d="M7.5 3.5H12.5L11.7 8.5L14.3 11.2V12.5H5.7V11.2L8.3 8.5L7.5 3.5Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 12.5V17" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  gear: `<svg width="14" height="14" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="2.6" stroke="currentColor" stroke-width="1.5"/><path d="M10 3.2V5M10 15V16.8M3.2 10H5M15 10H16.8M5.2 5.2L6.5 6.5M13.5 13.5L14.8 14.8M14.8 5.2L13.5 6.5M6.5 13.5L5.2 14.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`,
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

let svgUid = 1;
export function renderCatPortraitSvg(breedId: string | undefined, size = 44, collarColor = 'none'): string {
  const b = getBreedMeta(breedId);
  const uid = `cp_${svgUid++}`;
  const darkFur = b.id === 'black' || b.id === 'tuxedo';
  const stroke = darkFur ? '#14151a' : '#4a403a';
  const whisker = darkFur ? 'rgba(255,255,255,0.42)' : 'rgba(74,64,58,0.34)';
  const collarHex: Record<string, string> = {
    red: '#e46835',
    blue: '#3b8df5',
    pink: '#ec6294',
    green: '#2c8f5d',
  };
  const strap = collarHex[collarColor] || (collarColor.startsWith('#') ? collarColor : '');
  return `
  <svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <radialGradient id="g_${uid}" cx="50%" cy="38%" r="56%">
        <stop offset="0%" stop-color="${b.glow}" stop-opacity="0.54"/>
        <stop offset="100%" stop-color="${b.glow}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="f_${uid}" x1="0" y1="12" x2="0" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="${b.fur}"/>
        <stop offset="100%" stop-color="${darkFur ? '#191b20' : '#efe7dc'}"/>
      </linearGradient>
    </defs>
    <circle cx="32" cy="34" r="28" fill="url(#g_${uid})"/>
    <path d="M18 59 C19 49 23 44 32 44 C41 44 45 49 46 59" fill="url(#f_${uid})" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round"/>
    ${strap ? `<path d="M22.5 46.8 Q32 51.4 41.5 46.8" stroke="${strap}" stroke-width="3.2" stroke-linecap="round"/><circle cx="32" cy="50.8" r="2.5" fill="#f7cf52" stroke="#b98a1f" stroke-width="0.9"/>` : ''}
    <path d="M15 29 L13 11 L26 20 Z" fill="${b.patchL}" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M16.5 24.5 L15.5 14.8 L23.5 20.5 Z" fill="${b.earIn}" opacity="0.88"/>
    <path d="M49 29 L51 11 L38 20 Z" fill="${b.patchR}" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M47.5 24.5 L48.5 14.8 L40.5 20.5 Z" fill="${b.earIn}" opacity="0.88"/>
    <path d="M14 31 C13 21 21 17 32 17 C43 17 51 21 50 31 C52.2 33 51.6 36.2 49.3 37.5 C47.5 43.2 41 47 32 47 C23 47 16.5 43.2 14.7 37.5 C12.4 36.2 11.8 33 14 31 Z" fill="url(#f_${uid})" stroke="${stroke}" stroke-width="1.7"/>
    ${b.id === 'calico' ? `<path d="M15 26 C18 19 25 18 28 21 C26 27 21 30 15 30 Z" fill="#e88b43" opacity="0.92"/><path d="M49 26 C46 19 39 18 36 21 C38 27 43 30 49 30 Z" fill="#313238" opacity="0.92"/>` : ''}
    ${b.id === 'ragdoll' ? `<path d="M16 29 C18 22 25 21 28 26 C27 33 22 36 16 34 Z" fill="#8b7c71" opacity="0.72"/><path d="M48 29 C46 22 39 21 36 26 C37 33 42 36 48 34 Z" fill="#7c6d62" opacity="0.72"/>` : ''}
    ${b.mask ? `<ellipse cx="32" cy="34" rx="11" ry="8" fill="${b.mask}" opacity="0.85"/>` : ''}
    ${b.muzzle ? `<ellipse cx="32" cy="38.5" rx="9" ry="6.2" fill="${b.muzzle}"/>` : ''}
    <ellipse cx="20.5" cy="37" rx="3.1" ry="1.8" fill="#f58fa0" opacity="0.48"/>
    <ellipse cx="43.5" cy="37" rx="3.1" ry="1.8" fill="#f58fa0" opacity="0.48"/>
    <ellipse cx="24" cy="31.5" rx="4.4" ry="4.7" fill="${b.eye}"/><ellipse cx="24.4" cy="31.5" rx="2.3" ry="3.2" fill="#13161f"/><circle cx="22.8" cy="29.6" r="1.45" fill="#fff"/><circle cx="25.8" cy="33.1" r="0.65" fill="#fff" opacity="0.8"/>
    <ellipse cx="40" cy="31.5" rx="4.4" ry="4.7" fill="${b.eye}"/><ellipse cx="40.4" cy="31.5" rx="2.3" ry="3.2" fill="#13161f"/><circle cx="38.8" cy="29.6" r="1.45" fill="#fff"/><circle cx="41.8" cy="33.1" r="0.65" fill="#fff" opacity="0.8"/>
    <path d="M30.5 36.2 L33.5 36.2 L32 37.9 Z" fill="#f095a0"/>
    <path d="M29.2 39.2 Q30.8 40.8 32 39.1 Q33.2 40.8 34.8 39.2" stroke="${darkFur && !b.muzzle ? '#d8dce6' : '#4a403a'}" stroke-width="1.35" stroke-linecap="round" fill="none"/>
    <path d="M12 34 L18 35 M12.5 37.5 L18 37.2 M52 34 L46 35 M51.5 37.5 L46 37.2" stroke="${whisker}" stroke-width="1.15" stroke-linecap="round"/>
  </svg>`;
}
