/**
 * 海边贝壳盲盒配饰池加载层（支持内置静态清单 + Layer A HotContentPack.pluginData.shellLootPool 热插拔）。
 * 新配饰无需改代码，直接按 id / name / rarity / slot / anchor / imageUrl / badgeText 下发即生效。
 */

import manifestJson from '../assets/shell-loot/manifest.json';
import crownPngUrl from '../assets/shell-loot/seedream55_shell_crown.png';
import catBadgeCnPngUrl from '../assets/shell-loot/seedream55_cat_badge_cn.png';
import type { HotContentPack } from '../hotUpdateClient';

export type ShellLootRarity = 'common' | 'rare' | 'epic' | 'legendary';
export type ShellLootSlot = 'headTop' | 'face' | 'neck' | 'badge' | 'keycap' | 'frame';

export interface ShellLootAnchor {
  x: number;
  y: number;
  scale: number;
  rotationDeg?: number;
}

export interface ShellLootItem {
  id: string;
  name: string;
  subtitle: string;
  rarity: ShellLootRarity;
  slot: ShellLootSlot;
  anchor?: ShellLootAnchor;
  imageUrl?: string;
  badgeText?: string;
  accentHex: string;
}

export interface ShellLootManifest {
  version: string;
  updatedAt?: string;
  source?: string;
  items: ShellLootItem[];
}

export const SHELL_RARITY_META: Record<
  ShellLootRarity,
  { label: string; weight: number; color: string; softBg: string; border: string }
> = {
  common: {
    label: '普通',
    weight: 72,
    color: '#5C4A3D',
    softBg: '#F1ECE3',
    border: 'rgba(81, 62, 50, 0.22)',
  },
  rare: {
    label: '稀有',
    weight: 22,
    color: '#1E634A',
    softBg: '#E3F4ED',
    border: 'rgba(62, 139, 110, 0.42)',
  },
  epic: {
    label: '史诗',
    weight: 5.5,
    color: '#5C3384',
    softBg: '#F2EAF9',
    border: 'rgba(140, 92, 184, 0.46)',
  },
  legendary: {
    label: '传说',
    weight: 0.5,
    color: '#8A5A00',
    softBg: '#FDF4DD',
    border: '#D49B35',
  },
};

const VALID_RARITIES = new Set<ShellLootRarity>(['common', 'rare', 'epic', 'legendary']);
const VALID_SLOTS = new Set<ShellLootSlot>(['headTop', 'face', 'neck', 'badge', 'keycap', 'frame']);

const BUILTIN_IMAGE_MAP: Record<string, string> = {
  'seedream55_shell_crown.png': crownPngUrl,
  'seedream55_cat_badge_cn.png': catBadgeCnPngUrl,
};

export const BUILTIN_SEEDREAM_ASSETS = {
  shellCrown: crownPngUrl,
  catBadgeCn: catBadgeCnPngUrl,
} as const;

function resolveAssetImageUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (BUILTIN_IMAGE_MAP[trimmed]) return BUILTIN_IMAGE_MAP[trimmed];
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://127.0.0.1') ||
    trimmed.startsWith('http://localhost') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return trimmed;
  }
  return `/shell-loot/${trimmed.replace(/^\/+/, '')}`;
}

function sanitizeAnchor(raw: unknown): ShellLootAnchor | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const x = Number(obj.x ?? obj.offsetX ?? 0);
  const y = Number(obj.y ?? obj.offsetY ?? 0);
  const scale = Number(obj.scale);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(scale) || scale <= 0) {
    return undefined;
  }
  const rotationDeg = Number.isFinite(Number(obj.rotationDeg)) ? Number(obj.rotationDeg) : 0;
  return {
    x: Math.max(-2, Math.min(2, x)),
    y: Math.max(-2, Math.min(2, y)),
    scale: Math.max(0.2, Math.min(2.5, scale)),
    rotationDeg: Math.max(-180, Math.min(180, rotationDeg)),
  };
}

export function normalizeShellLootItem(raw: unknown): ShellLootItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!id || !/^[a-zA-Z0-9_-]{2,64}$/.test(id) || !name) return null;
  const rarity = (typeof obj.rarity === 'string' ? obj.rarity.trim() : '') as ShellLootRarity;
  if (!VALID_RARITIES.has(rarity)) return null;
  const slot = (typeof obj.slot === 'string' ? obj.slot.trim() : 'badge') as ShellLootSlot;
  const safeSlot: ShellLootSlot = VALID_SLOTS.has(slot) ? slot : 'badge';
  const subtitle =
    typeof obj.subtitle === 'string' && obj.subtitle.trim()
      ? obj.subtitle.trim().slice(0, 80)
      : `${SHELL_RARITY_META[rarity].label}海边配饰`;
  const accentHex =
    typeof obj.accentHex === 'string' && /^#[0-9a-fA-F]{6}$/.test(obj.accentHex.trim())
      ? obj.accentHex.trim()
      : SHELL_RARITY_META[rarity].color;
  const badgeText =
    typeof obj.badgeText === 'string' && obj.badgeText.trim()
      ? obj.badgeText.trim().slice(0, 16)
      : undefined;
  const imageUrl = resolveAssetImageUrl(typeof obj.imageUrl === 'string' ? obj.imageUrl : undefined);
  const anchor = sanitizeAnchor(obj.anchor);
  return {
    id,
    name: name.slice(0, 32),
    subtitle,
    rarity,
    slot: safeSlot,
    ...(anchor ? { anchor } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(badgeText ? { badgeText } : {}),
    accentHex,
  };
}

export const BUILTIN_SHELL_LOOT_POOL: ShellLootItem[] = (
  Array.isArray((manifestJson as { items?: unknown[] }).items)
    ? (manifestJson as { items: unknown[] }).items
    : []
)
  .map(normalizeShellLootItem)
  .filter((item): item is ShellLootItem => item !== null);

function extractRawItemsFromSource(source: unknown): unknown[] {
  if (!source) return [];
  if (Array.isArray(source)) return source;
  if (typeof source === 'object') {
    const obj = source as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items;
  }
  return [];
}

/**
 * 合并内置静态配饰池与 Layer A HotContentPack.pluginData.shellLootPool / 外部清单。
 * 同 id 按后者覆写，新 id 直接追加，实现 0 改代码热插拔扩池。
 */
export function resolveShellLootPool(
  hotContentPack?: HotContentPack | null,
  externalManifest?: ShellLootManifest | { items?: unknown[] } | unknown[] | null,
): ShellLootItem[] {
  const byId = new Map<string, ShellLootItem>();
  for (const item of BUILTIN_SHELL_LOOT_POOL) {
    byId.set(item.id, item);
  }
  const externalRaw = extractRawItemsFromSource(externalManifest);
  for (const raw of externalRaw) {
    const normalized = normalizeShellLootItem(raw);
    if (normalized) byId.set(normalized.id, normalized);
  }
  const hotPoolRaw = extractRawItemsFromSource(hotContentPack?.pluginData?.shellLootPool);
  for (const raw of hotPoolRaw) {
    const normalized = normalizeShellLootItem(raw);
    if (normalized) byId.set(normalized.id, normalized);
  }
  return Array.from(byId.values());
}

export function getShellLootItemById(id: string, pool: ShellLootItem[] = BUILTIN_SHELL_LOOT_POOL): ShellLootItem | undefined {
  return pool.find((item) => item.id === id);
}
