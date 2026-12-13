/**
 * 第 2 波品牌猫种硬锁工具（仲帅拍板一票否决红线）：
 * 全波次所有网页头像、百宝箱示例、900×1200 晒图卡、房间 45cm 比例猫与领猫横条
 * 严格仅允许使用【小黑猫 (black)、布偶猫 (ragdoll)、三花猫 (calico)】三款高颜值主推猫种。
 * 全面禁用大橘 (orange-tabby)、奶牛 (tuxedo)、暹罗 (siamese) 及其他非三推猫种。
 */

export const APPROVED_WAVE2_BREEDS = [
  { id: 'black', name: '小黑猫', shortName: '小黑', badge: '绿眼机灵' },
  { id: 'ragdoll', name: '布偶猫', shortName: '布偶', badge: '冰蓝甜眸' },
  { id: 'calico', name: '三花猫', shortName: '三花', badge: '暖橘奶油' },
];

export const APPROVED_BREED_IDS = new Set(['black', 'ragdoll', 'calico']);

export const FORBIDDEN_BREED_IDS = new Set([
  'orange-tabby',
  'tuxedo',
  'siamese',
  'orange',
  'cow',
]);

/**
 * 将任意猫种 ID 强锁定到三款主推猫种之一，绝不允许大橘/奶牛/暹罗流出
 */
export function lockToApprovedBreed(breedId, fallback = 'ragdoll') {
  const clean = String(breedId || '').trim().toLowerCase();
  if (APPROVED_BREED_IDS.has(clean)) return clean;
  const safeFallback = APPROVED_BREED_IDS.has(fallback) ? fallback : 'ragdoll';
  return safeFallback;
}

export function getApprovedBreedMeta(breedId, fallback = 'ragdoll') {
  const locked = lockToApprovedBreed(breedId, fallback);
  return APPROVED_WAVE2_BREEDS.find((b) => b.id === locked) || APPROVED_WAVE2_BREEDS[1];
}

/**
 * 从百宝箱宿主安全提取主推猫种图源（自动屏蔽大橘/奶牛/暹罗）
 */
export function extractApprovedCatSrcFromHost(host, preferredBreed) {
  const ctx = host?.pet?.getContext?.() || {};
  const locked = lockToApprovedBreed(preferredBreed || ctx.breed, 'ragdoll');
  try {
    const html = host?.pet?.renderCatPortrait?.(locked, 128, 'none') || '';
    const m = html.match(/src="([^"]+)"/);
    if (m && m[1]) return { breed: locked, src: m[1] };
  } catch {
    // ignore
  }
  return { breed: locked, src: '' };
}
