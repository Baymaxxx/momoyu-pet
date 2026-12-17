import type { AdoptBreedId } from './card';

export const DEFAULT_ADOPT_SRC = 'cat_test';
export const MAX_ADOPT_SRC_LEN = 48;

export const VIDEO_FELT_SRCS = new Set<string>([
  'xhs_felt_ep1',
  'vc_felt_ep1',
  'dy_felt_ep1',
]);

export const STICKER_REDPACKET_SRCS = new Set<string>([
  'wx_sticker_v2',
  'wx_redpacket_felt',
]);

export const BLACK_CAT_FEATURED_SRCS = new Set<string>([
  ...VIDEO_FELT_SRCS,
  ...STICKER_REDPACKET_SRCS,
]);

const VALID_BREEDS = new Set<string>(['ragdoll', 'calico', 'black']);

const BREED_SHORT_NAME: Record<AdoptBreedId, string> = {
  black: '黑米',
  ragdoll: '奶盖',
  calico: '花卷',
};

/**
 * 清洗落地页 URL 的 ?src= 归因参数：
 * 仅保留安全字符 [A-Za-z0-9._-]，长度截断至 <= 48 字符，无参数或清洗后为空时回退 cat_test。
 */
export function sanitizeAdoptSrc(raw: string | null | undefined): string {
  if (!raw) return DEFAULT_ADOPT_SRC;
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, '')
    .slice(0, MAX_ADOPT_SRC_LEN);
  return cleaned || DEFAULT_ADOPT_SRC;
}

/**
 * 计算初始选中品种：
 * - 存在合法 ?cat= 时优先尊重显式参数；
 * - 否则命中毛毡/表情/红包等黑米拉新渠道 ?src= 时默认选中主 C 黑米（black）；
 * - 其他情况保持默认奶盖（ragdoll）。
 */
export function resolveInitialBreedId(
  catParam: string | null | undefined,
  inboundSrc: string,
): AdoptBreedId {
  const normalizedCat = (catParam || '').trim().toLowerCase();
  if (VALID_BREEDS.has(normalizedCat)) {
    return normalizedCat as AdoptBreedId;
  }
  if (BLACK_CAT_FEATURED_SRCS.has(inboundSrc)) {
    return 'black';
  }
  return 'ragdoll';
}

/**
 * 特定拉新渠道的场景迎宾条文案（<=17字，纯爱猫情绪价值，0 工具词，随当前选中猫动态同步猫名）：
 * - 短片渠道：刷到同款拽猫？3 秒办证请XX回桌角
 * - 表情/红包渠道：领完同款拽猫？3 秒办证请XX回桌角
 */
export function getSrcWelcomeCopy(
  inboundSrc: string,
  breedId: AdoptBreedId = 'black',
): string | null {
  const shortName = BREED_SHORT_NAME[breedId] || '黑米';
  if (VIDEO_FELT_SRCS.has(inboundSrc)) {
    return `刷到同款拽猫？3 秒办证请${shortName}回桌角`;
  }
  if (STICKER_REDPACKET_SRCS.has(inboundSrc)) {
    return `领完同款拽猫？3 秒办证请${shortName}回桌角`;
  }
  return null;
}

export function buildAdoptHandoverUrl(opts: {
  breedId: AdoptBreedId;
  catName: string;
  src: string;
}): string {
  const params = new URLSearchParams({
    cat: opts.breedId,
    name: opts.catName,
    src: sanitizeAdoptSrc(opts.src),
  });
  return `https://momoyu.dianmm.site/?${params.toString()}`;
}

export function buildDesktopAdoptHref(opts: {
  breedId: AdoptBreedId;
  catName: string;
  src: string;
}): string {
  const safeSrc = sanitizeAdoptSrc(opts.src);
  return `../?cat=${encodeURIComponent(opts.breedId)}&name=${encodeURIComponent(opts.catName)}&src=${encodeURIComponent(safeSrc)}`;
}
