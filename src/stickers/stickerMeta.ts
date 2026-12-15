export const STICKER_PACK_ID = 'momoyu-ip-v1' as const;

export type StickerMotion = 'poke' | 'burn' | 'cozy' | 'bounce' | 'float' | 'shrug';
export type StickerCharacter = 'heimi' | 'huajuan' | 'naigai';
export type BuiltinStickerFilter = 'all' | StickerCharacter;

export interface StickerMetaEntry {
  id: string;
  packId: typeof STICKER_PACK_ID;
  character: StickerCharacter;
  characterLabel: string;
  label: string;
  motion: StickerMotion;
  categories: StickerCharacter[];
}

export const STICKER_META_LIST: readonly StickerMetaEntry[] = [
  {
    id: '01',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '收到 不想干',
    motion: 'shrug',
    categories: ['heimi'],
  },
  {
    id: '02',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '在改了在改了',
    motion: 'burn',
    categories: ['heimi'],
  },
  {
    id: '03',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '开个短会？',
    motion: 'shrug',
    categories: ['heimi'],
  },
  {
    id: '04',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '卡点下班！',
    motion: 'bounce',
    categories: ['heimi'],
  },
  {
    id: '05',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '摸鱼中勿扰',
    motion: 'float',
    categories: ['heimi'],
  },
  {
    id: '06',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '精神离职',
    motion: 'float',
    categories: ['heimi'],
  },
  {
    id: '07',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '戳戳搭子',
    motion: 'poke',
    categories: ['huajuan'],
  },
  {
    id: '08',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '干饭去不去',
    motion: 'bounce',
    categories: ['huajuan'],
  },
  {
    id: '09',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '快喝水！',
    motion: 'bounce',
    categories: ['huajuan'],
  },
  {
    id: '10',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '有瓜快说',
    motion: 'poke',
    categories: ['huajuan'],
  },
  {
    id: '11',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '今天不想卷',
    motion: 'shrug',
    categories: ['huajuan'],
  },
  {
    id: '12',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '贴贴～',
    motion: 'cozy',
    categories: ['huajuan'],
  },
  {
    id: '13',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '脑子烧了',
    motion: 'burn',
    categories: ['naigai'],
  },
  {
    id: '14',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '求抱抱',
    motion: 'cozy',
    categories: ['naigai'],
  },
  {
    id: '15',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '你最棒啦',
    motion: 'cozy',
    categories: ['naigai'],
  },
  {
    id: '16',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖（三猫合体）',
    label: '晚安好梦',
    motion: 'float',
    categories: ['heimi', 'huajuan', 'naigai'],
  },
] as const;

const META_BY_ID = new Map<string, StickerMetaEntry>(
  STICKER_META_LIST.map((item) => [item.id, item]),
);

const META_BY_LABEL = new Map<string, StickerMetaEntry>(
  STICKER_META_LIST.map((item) => [item.label.trim(), item]),
);

export function getStickerMetaById(id: string | null | undefined): StickerMetaEntry | null {
  if (!id) return null;
  const clean = String(id).trim();
  return META_BY_ID.get(clean) ?? null;
}

export function getStickerMetaByLabel(label: string | null | undefined): StickerMetaEntry | null {
  if (!label) return null;
  const clean = String(label).trim();
  return META_BY_LABEL.get(clean) ?? null;
}

export function isValidStickerId(id: string | null | undefined): boolean {
  return getStickerMetaById(id) !== null;
}

export function filterStickerMetaByCategory(category: BuiltinStickerFilter): StickerMetaEntry[] {
  if (category === 'all') return [...STICKER_META_LIST];
  return STICKER_META_LIST.filter((item) => item.categories.includes(category));
}
