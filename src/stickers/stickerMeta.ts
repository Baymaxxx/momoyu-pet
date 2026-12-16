export const STICKER_PACK_ID = 'momoyu-ip-v2' as const;
export const LEGACY_STICKER_PACK_IDS = ['momoyu-ip-v1'] as const;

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
    label: '灵魂已跑',
    motion: 'float',
    categories: ['heimi'],
  },
  {
    id: '02',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '已读不回',
    motion: 'shrug',
    categories: ['heimi'],
  },
  {
    id: '03',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '在改了！',
    motion: 'burn',
    categories: ['heimi'],
  },
  {
    id: '04',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '瞳孔地震',
    motion: 'bounce',
    categories: ['heimi'],
  },
  {
    id: '05',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '别cue我',
    motion: 'shrug',
    categories: ['heimi'],
  },
  {
    id: '06',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '下班瞬移',
    motion: 'bounce',
    categories: ['heimi'],
  },
  {
    id: '07',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '就这？',
    motion: 'shrug',
    categories: ['heimi'],
  },
  {
    id: '08',
    packId: STICKER_PACK_ID,
    character: 'heimi',
    characterLabel: '黑米',
    label: '收到不想干',
    motion: 'shrug',
    categories: ['heimi'],
  },
  {
    id: '09',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '原地炸毛',
    motion: 'burn',
    categories: ['naigai'],
  },
  {
    id: '10',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '大脑过载',
    motion: 'burn',
    categories: ['naigai'],
  },
  {
    id: '11',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '婉拒了哈',
    motion: 'shrug',
    categories: ['naigai'],
  },
  {
    id: '12',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '优雅摸鱼',
    motion: 'cozy',
    categories: ['naigai'],
  },
  {
    id: '13',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '谁问你了',
    motion: 'poke',
    categories: ['naigai'],
  },
  {
    id: '14',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '本喵累了',
    motion: 'float',
    categories: ['naigai'],
  },
  {
    id: '15',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '点赞但高冷',
    motion: 'cozy',
    categories: ['naigai'],
  },
  {
    id: '16',
    packId: STICKER_PACK_ID,
    character: 'naigai',
    characterLabel: '奶盖',
    label: '加钱就行',
    motion: 'bounce',
    categories: ['naigai'],
  },
  {
    id: '17',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '前排吃瓜',
    motion: 'poke',
    categories: ['huajuan'],
  },
  {
    id: '18',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '踹飞闹钟',
    motion: 'bounce',
    categories: ['huajuan'],
  },
  {
    id: '19',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '搓爪搞事',
    motion: 'poke',
    categories: ['huajuan'],
  },
  {
    id: '20',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '暗中观察',
    motion: 'poke',
    categories: ['huajuan'],
  },
  {
    id: '21',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '干饭第一',
    motion: 'bounce',
    categories: ['huajuan'],
  },
  {
    id: '22',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '快去喝水',
    motion: 'bounce',
    categories: ['huajuan'],
  },
  {
    id: '23',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '好耶！',
    motion: 'bounce',
    categories: ['huajuan'],
  },
  {
    id: '24',
    packId: STICKER_PACK_ID,
    character: 'huajuan',
    characterLabel: '花卷',
    label: '明天再说',
    motion: 'float',
    categories: ['huajuan'],
  },
] as const;

const LEGACY_V1_LABEL_TO_ID: Record<string, string> = {
  '收到 不想干': '01',
  '在改了在改了': '02',
  '开个短会？': '03',
  '卡点下班！': '04',
  '摸鱼中勿扰': '05',
  '精神离职': '06',
  '戳戳搭子': '07',
  '干饭去不去': '08',
  '快喝水！': '09',
  '有瓜快说': '10',
  '今天不想卷': '11',
  '贴贴～': '12',
  '脑子烧了': '13',
  '求抱抱': '14',
  '你最棒啦': '15',
  '晚安好梦': '16',
};

const LEGACY_V1_MAX_ID = 16;

const META_BY_ID = new Map<string, StickerMetaEntry>(
  STICKER_META_LIST.map((item) => [item.id, item]),
);

const META_BY_LABEL = new Map<string, StickerMetaEntry>(
  STICKER_META_LIST.map((item) => [item.label.trim(), item]),
);

export function isSupportedStickerPackId(packId: string | null | undefined): boolean {
  if (!packId) return false;
  const clean = String(packId).trim();
  return clean === STICKER_PACK_ID || (LEGACY_STICKER_PACK_IDS as readonly string[]).includes(clean);
}

export function resolveStickerMetaForPack(
  packId: string | null | undefined,
  id: string | null | undefined,
): StickerMetaEntry | null {
  if (!packId || !id) return null;
  const cleanPack = String(packId).trim();
  const cleanId = String(id).trim();
  if (cleanPack === STICKER_PACK_ID) {
    return META_BY_ID.get(cleanId) ?? null;
  }
  if ((LEGACY_STICKER_PACK_IDS as readonly string[]).includes(cleanPack)) {
    const num = Number(cleanId);
    if (!Number.isInteger(num) || num < 1 || num > LEGACY_V1_MAX_ID) return null;
    const padded = String(num).padStart(2, '0');
    return META_BY_ID.get(padded) ?? null;
  }
  return null;
}

export function getStickerMetaById(id: string | null | undefined): StickerMetaEntry | null {
  if (!id) return null;
  const clean = String(id).trim();
  return META_BY_ID.get(clean) ?? null;
}

export function getStickerMetaByLabel(label: string | null | undefined): StickerMetaEntry | null {
  if (!label) return null;
  const clean = String(label).trim();
  const direct = META_BY_LABEL.get(clean);
  if (direct) return direct;
  const legacyId = LEGACY_V1_LABEL_TO_ID[clean];
  return legacyId ? (META_BY_ID.get(legacyId) ?? null) : null;
}

export function isValidStickerId(id: string | null | undefined): boolean {
  return getStickerMetaById(id) !== null;
}

export function filterStickerMetaByCategory(category: BuiltinStickerFilter): StickerMetaEntry[] {
  if (category === 'all') return [...STICKER_META_LIST];
  return STICKER_META_LIST.filter((item) => item.categories.includes(category));
}
