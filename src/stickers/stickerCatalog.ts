import sticker01Url from '../assets/stickers/ip-v2/01.webp';
import sticker02Url from '../assets/stickers/ip-v2/02.webp';
import sticker03Url from '../assets/stickers/ip-v2/03.webp';
import sticker04Url from '../assets/stickers/ip-v2/04.webp';
import sticker05Url from '../assets/stickers/ip-v2/05.webp';
import sticker06Url from '../assets/stickers/ip-v2/06.webp';
import sticker07Url from '../assets/stickers/ip-v2/07.webp';
import sticker08Url from '../assets/stickers/ip-v2/08.webp';
import sticker09Url from '../assets/stickers/ip-v2/09.webp';
import sticker10Url from '../assets/stickers/ip-v2/10.webp';
import sticker11Url from '../assets/stickers/ip-v2/11.webp';
import sticker12Url from '../assets/stickers/ip-v2/12.webp';
import sticker13Url from '../assets/stickers/ip-v2/13.webp';
import sticker14Url from '../assets/stickers/ip-v2/14.webp';
import sticker15Url from '../assets/stickers/ip-v2/15.webp';
import sticker16Url from '../assets/stickers/ip-v2/16.webp';
import sticker17Url from '../assets/stickers/ip-v2/17.webp';
import sticker18Url from '../assets/stickers/ip-v2/18.webp';
import sticker19Url from '../assets/stickers/ip-v2/19.webp';
import sticker20Url from '../assets/stickers/ip-v2/20.webp';
import sticker21Url from '../assets/stickers/ip-v2/21.webp';
import sticker22Url from '../assets/stickers/ip-v2/22.webp';
import sticker23Url from '../assets/stickers/ip-v2/23.webp';
import sticker24Url from '../assets/stickers/ip-v2/24.webp';
import {
  filterStickerMetaByCategory,
  getStickerMetaById,
  getStickerMetaByLabel,
  isSupportedStickerPackId,
  isValidStickerId,
  LEGACY_STICKER_PACK_IDS,
  resolveStickerMetaForPack,
  STICKER_META_LIST,
  STICKER_PACK_ID,
  type BuiltinStickerFilter,
  type StickerCharacter,
  type StickerMetaEntry,
  type StickerMotion,
} from './stickerMeta';

export {
  filterStickerMetaByCategory,
  getStickerMetaById,
  getStickerMetaByLabel,
  isSupportedStickerPackId,
  isValidStickerId,
  LEGACY_STICKER_PACK_IDS,
  resolveStickerMetaForPack,
  STICKER_META_LIST,
  STICKER_PACK_ID,
  type BuiltinStickerFilter,
  type StickerCharacter,
  type StickerMetaEntry,
  type StickerMotion,
};

export interface StickerCatalogEntry extends StickerMetaEntry {
  url: string;
}

const STICKER_URLS: Record<string, string> = {
  '01': sticker01Url,
  '02': sticker02Url,
  '03': sticker03Url,
  '04': sticker04Url,
  '05': sticker05Url,
  '06': sticker06Url,
  '07': sticker07Url,
  '08': sticker08Url,
  '09': sticker09Url,
  '10': sticker10Url,
  '11': sticker11Url,
  '12': sticker12Url,
  '13': sticker13Url,
  '14': sticker14Url,
  '15': sticker15Url,
  '16': sticker16Url,
  '17': sticker17Url,
  '18': sticker18Url,
  '19': sticker19Url,
  '20': sticker20Url,
  '21': sticker21Url,
  '22': sticker22Url,
  '23': sticker23Url,
  '24': sticker24Url,
};

export const STICKER_CATALOG: readonly StickerCatalogEntry[] = STICKER_META_LIST.map((meta) => ({
  ...meta,
  url: STICKER_URLS[meta.id] || '',
}));

const CATALOG_BY_ID = new Map<string, StickerCatalogEntry>(
  STICKER_CATALOG.map((item) => [item.id, item]),
);

export function getStickerById(id: string | null | undefined): StickerCatalogEntry | null {
  if (!id) return null;
  return CATALOG_BY_ID.get(String(id).trim()) ?? null;
}

export function getStickerUrlById(id: string | null | undefined): string {
  return getStickerById(id)?.url ?? '';
}

export function filterStickersByCategory(category: BuiltinStickerFilter): StickerCatalogEntry[] {
  return filterStickerMetaByCategory(category)
    .map((m) => CATALOG_BY_ID.get(m.id))
    .filter((entry): entry is StickerCatalogEntry => Boolean(entry));
}
