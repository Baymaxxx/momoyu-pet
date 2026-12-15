import sticker01Url from '../assets/stickers/ip-v1/01.webp';
import sticker02Url from '../assets/stickers/ip-v1/02.webp';
import sticker03Url from '../assets/stickers/ip-v1/03.webp';
import sticker04Url from '../assets/stickers/ip-v1/04.webp';
import sticker05Url from '../assets/stickers/ip-v1/05.webp';
import sticker06Url from '../assets/stickers/ip-v1/06.webp';
import sticker07Url from '../assets/stickers/ip-v1/07.webp';
import sticker08Url from '../assets/stickers/ip-v1/08.webp';
import sticker09Url from '../assets/stickers/ip-v1/09.webp';
import sticker10Url from '../assets/stickers/ip-v1/10.webp';
import sticker11Url from '../assets/stickers/ip-v1/11.webp';
import sticker12Url from '../assets/stickers/ip-v1/12.webp';
import sticker13Url from '../assets/stickers/ip-v1/13.webp';
import sticker14Url from '../assets/stickers/ip-v1/14.webp';
import sticker15Url from '../assets/stickers/ip-v1/15.webp';
import sticker16Url from '../assets/stickers/ip-v1/16.webp';
import {
  filterStickerMetaByCategory,
  getStickerMetaById,
  getStickerMetaByLabel,
  isValidStickerId,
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
  isValidStickerId,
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
