/**
 * 离线可校验 6 位限定海边配饰兑换码生成器与校验器
 * - 零外部依赖、零网络请求，可直接在桌面端伴侣面板离线验证
 * - 触发规则：单局首次合成 7 阶「奶盖」或 8 阶「海边大猫皇」掉落
 */
import type { AccessoryKind, RedeemCodeInfo } from './types.ts';

/** 去除易混淆字符 0/O/1/I 的 32 进制安全字母表 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CHECK_SALT = 0x5a73;

export interface AccessorySpec {
  readonly id: AccessoryKind;
  readonly prefix: string;
  readonly name: string;
  readonly emoji: string;
}

export const SEASIDE_ACCESSORIES: readonly AccessorySpec[] = [
  { id: 'sunglasses', prefix: 'S', name: '海边小墨镜', emoji: '🕶️' },
  { id: 'shell-clip', prefix: 'B', name: '贝壳发卡', emoji: '🐚' },
  { id: 'mini-ring', prefix: 'R', name: '迷你泳圈', emoji: '🛟' },
] as const;

const PREFIX_MAP = new Map<string, AccessorySpec>(
  SEASIDE_ACCESSORIES.map((item) => [item.prefix, item]),
);

function charIndex(ch: string): number {
  return ALPHABET.indexOf(ch);
}

/** 根据前 4 位载荷计算 2 位防伪校验码 */
function computeCheckChars(payload4: string): string {
  let h1 = CHECK_SALT;
  let h2 = 0x31c9;
  for (let i = 0; i < payload4.length; i++) {
    const idx = charIndex(payload4[i]);
    h1 = ((h1 * 33) ^ (idx + 17 * (i + 1))) & 0xffff;
    h2 = ((h2 * 29) + (idx * 13 + 7 * (i + 3))) & 0xffff;
  }
  const c1 = ALPHABET[(h1 ^ (h1 >> 5)) & 31];
  const c2 = ALPHABET[(h2 ^ (h2 >> 5)) & 31];
  return c1 + c2;
}

export interface GenerateRedeemOptions {
  readonly triggerTier: number;
  readonly triggerTierName: string;
  readonly accessoryId?: AccessoryKind;
  readonly rng?: () => number;
}

/**
 * 生成 6 位可离线校验海边配饰兑换码
 * 结构：[1位配饰前缀 S/B/R] + [3位随机载荷] + [2位校验位]
 */
export function generateRedeemCode(options: GenerateRedeemOptions): RedeemCodeInfo {
  const rng = options.rng ?? Math.random;
  const spec =
    (options.accessoryId
      ? SEASIDE_ACCESSORIES.find((item) => item.id === options.accessoryId)
      : undefined) ||
    SEASIDE_ACCESSORIES[Math.floor(Math.max(0, Math.min(0.999999, rng())) * SEASIDE_ACCESSORIES.length)];

  let body = '';
  for (let i = 0; i < 3; i++) {
    const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * ALPHABET.length);
    body += ALPHABET[idx];
  }
  const payload4 = spec.prefix + body;
  const code = payload4 + computeCheckChars(payload4);

  return {
    code,
    accessoryId: spec.id,
    accessoryName: spec.name,
    accessoryEmoji: spec.emoji,
    triggerTier: options.triggerTier,
    triggerTierName: options.triggerTierName,
  };
}

export interface VerifyRedeemResult {
  readonly valid: boolean;
  readonly normalizedCode: string;
  readonly accessoryId?: AccessoryKind;
  readonly accessoryName?: string;
  readonly accessoryEmoji?: string;
  readonly reason?: string;
}

/** 离线校验 6 位海边配饰兑换码合法性 */
export function verifyRedeemCode(rawCode: string): VerifyRedeemResult {
  const normalized = String(rawCode || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');

  if (normalized.length !== 6) {
    return { valid: false, normalizedCode: normalized, reason: '兑换码长度须为 6 位' };
  }

  for (let i = 0; i < 6; i++) {
    if (charIndex(normalized[i]) < 0) {
      return { valid: false, normalizedCode: normalized, reason: '包含无效字符' };
    }
  }

  const spec = PREFIX_MAP.get(normalized[0]);
  if (!spec) {
    return { valid: false, normalizedCode: normalized, reason: '未知的海边配饰类别' };
  }

  const expectedCheck = computeCheckChars(normalized.slice(0, 4));
  if (normalized.slice(4) !== expectedCheck) {
    return { valid: false, normalizedCode: normalized, reason: '校验位不匹配' };
  }

  return {
    valid: true,
    normalizedCode: normalized,
    accessoryId: spec.id,
    accessoryName: spec.name,
    accessoryEmoji: spec.emoji,
  };
}
