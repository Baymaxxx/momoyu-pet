/**
 * 1000 击帮搭子拆礼盒（纯前端独立状态机）：
 * - 复用 `soloRewards.ts` 已有敲键累计 `totalKeys`（只读，绝不篡改隐藏贝壳盲盒状态）；
 * - 独立持久化在 `momoyu_partner_gift_box_v1`；
 * - 12 款治愈装扮礼物严格映射到 `ACCESSORY_CATALOG` 合法 `headTop`/`face`/`neck` ID，
 *   确保收到礼盒的搭子点「试戴」100% 能真实穿戴到桌面小猫身上。
 */

import {
  encodeCoopMessage,
  type CoopGiftRarity,
  type CoopGiftSlot,
  type EncodedCoopWireMessage,
} from './coopProtocol';
import { loadSoloRewards, SOLO_KEYS_PER_GIFT } from './soloRewards';

export const PARTNER_GIFT_STORAGE_KEY = 'momoyu_partner_gift_box_v1';
export const PARTNER_GIFT_KEYS_PER_TICKET = SOLO_KEYS_PER_GIFT; // 1000
const MAX_HISTORY_ITEMS = 40;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface PartnerGiftPoolItem {
  itemId: string;
  itemName: string;
  rarity: CoopGiftRarity;
  slot: CoopGiftSlot;
  blurb: string;
  defaultColor: string;
  defaultAccent: string;
}

export const PARTNER_GIFT_RARITY_LABELS: Readonly<Record<CoopGiftRarity, string>> = {
  common: '暖心款',
  rare: '精选款',
  epic: '珍藏款',
};

/**
 * 12 款高颜值治愈装扮礼物池（全部严格对应 `src/wardrobeAccessories.ts` 中
 * `ACCESSORY_CATALOG` 的合法 ID 与槽位，且 2D/3D 均完整支持实穿）。
 */
export const PARTNER_GIFT_POOL: readonly PartnerGiftPoolItem[] = [
  {
    itemId: 'sprout',
    itemName: '幸运小发芽',
    rarity: 'common',
    slot: 'headTop',
    blurb: '双片嫩绿小叶随敲键盘轻轻摇晃，给今天添一点好手气',
    defaultColor: '#66cc52',
    defaultAccent: '#b4f06c',
  },
  {
    itemId: 'fish-clip',
    itemName: '招财小鱼发卡',
    rarity: 'common',
    slot: 'headTop',
    blurb: '斜别在耳边的蓝金小鱼发夹，摸鱼也能顺风顺水',
    defaultColor: '#48b8e8',
    defaultAccent: '#ffe27a',
  },
  {
    itemId: 'bucket-hat',
    itemName: '软萌奶酪渔夫帽',
    rarity: 'common',
    slot: 'headTop',
    blurb: '软乎乎的针织渔夫帽，低调显脸圆',
    defaultColor: '#f0d89c',
    defaultAccent: '#c45b47',
  },
  {
    itemId: 'heart-blush',
    itemName: '星光爱心腮红贴',
    rarity: 'common',
    slot: 'face',
    blurb: '双颊点缀蜜桃小爱心和星星贴纸，甜度刚刚好',
    defaultColor: '#ff7fa8',
    defaultAccent: '#ffe27a',
  },
  {
    itemId: 'round-glasses',
    itemName: '学霸金丝圆框眼镜',
    rarity: 'common',
    slot: 'face',
    blurb: '细金丝圆框反光镜片，一秒切换认真赶工模式',
    defaultColor: '#e6be5a',
    defaultAccent: '#9fdcff',
  },
  {
    itemId: 'red-bowtie',
    itemName: '绅士丝绒蝴蝶领结',
    rarity: 'common',
    slot: 'neck',
    blurb: '暖红丝绒双翼蝴蝶结配小金扣，仪式感拉满',
    defaultColor: '#d93b48',
    defaultAccent: '#f5c842',
  },
  {
    itemId: 'beret',
    itemName: '法式奶油贝雷帽',
    rarity: 'rare',
    slot: 'headTop',
    blurb: '斜戴软糯画家贝雷帽，文艺工位小猫必备',
    defaultColor: '#c44552',
    defaultAccent: '#f5d27a',
  },
  {
    itemId: 'straw-hat',
    itemName: '夏日海风草帽',
    rarity: 'rare',
    slot: 'headTop',
    blurb: '宽檐海岛草帽配暖橘丝带，把假日戴在头顶',
    defaultColor: '#e9c87b',
    defaultAccent: '#d9483b',
  },
  {
    itemId: 'friday-shades',
    itemName: '周五摸鱼小墨镜',
    rarity: 'rare',
    slot: 'face',
    blurb: '琥珀茶色圆方框小墨镜，戴上就进入准点下班节奏',
    defaultColor: '#3b261b',
    defaultAccent: '#e4b857',
  },
  {
    itemId: 'winter-scarf',
    itemName: '冬至暖围巾',
    rarity: 'rare',
    slot: 'neck',
    blurb: '手织暖红杏橘格子小围巾，护住小猫暖烘烘的脖子',
    defaultColor: '#d94f38',
    defaultAccent: '#faf0dc',
  },
  {
    itemId: 'xmas-antlers',
    itemName: '圣诞小鹿角',
    rarity: 'epic',
    slot: 'headTop',
    blurb: '焦糖棕绒面小鹿角配冬青小红果，节日氛围拉满',
    defaultColor: '#8c5634',
    defaultAccent: '#4f9d5a',
  },
  {
    itemId: 'witch-hat',
    itemName: '星夜小巫师帽',
    rarity: 'epic',
    slot: 'headTop',
    blurb: '微弯尖顶星夜巫师帽与金色星带扣，施展早点下班魔法',
    defaultColor: '#2d214a',
    defaultAccent: '#f5c842',
  },
] as const;

export interface SentPartnerGiftRecord {
  id: string;
  targetName: string;
  targetId?: string;
  itemId: string;
  itemName: string;
  rarity: CoopGiftRarity;
  slot: CoopGiftSlot;
  at: number;
}

export interface ReceivedPartnerGiftRecord {
  id: string;
  senderName: string;
  senderId?: string;
  senderBreed?: string;
  itemId: string;
  itemName: string;
  rarity: CoopGiftRarity;
  slot: CoopGiftSlot;
  receivedAt: number;
  triedOn: boolean;
}

export interface PartnerGiftBoxState {
  version: 1;
  spentTickets: number;
  bonusTickets: number;
  sentHistory: SentPartnerGiftRecord[];
  receivedGifts: ReceivedPartnerGiftRecord[];
}

export interface PartnerGiftProgress {
  totalKeys: number;
  keysPerTicket: number;
  inCycleKeys: number;
  keysToNextTicket: number;
  cyclePct: number;
  earnedTickets: number;
  bonusTickets: number;
  spentTickets: number;
  availableTickets: number;
  sentCount: number;
  receivedCount: number;
}

export interface PartnerGiftStateOptions {
  storage?: StorageLike;
  bonusTickets?: number;
}

export interface SpendPartnerGiftOptions extends PartnerGiftStateOptions {
  targetId?: string;
  rng?: () => number;
  now?: number;
}

export interface SpendPartnerGiftResult {
  ok: boolean;
  reason?: 'no_ticket';
  gift: PartnerGiftPoolItem | null;
  record: SentPartnerGiftRecord | null;
  wireMessage: EncodedCoopWireMessage | null;
  progress: PartnerGiftProgress;
}

export interface ReceivedPartnerGiftInput {
  id?: string;
  senderName?: string;
  senderId?: string;
  senderBreed?: string;
  itemId: string;
  itemName?: string;
  rarity: CoopGiftRarity;
  slot: CoopGiftSlot;
  receivedAt?: number;
  triedOn?: boolean;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // ignore
  }
  try {
    const g = globalThis as unknown as { localStorage?: StorageLike };
    if (g.localStorage) return g.localStorage;
  } catch {
    // ignore
  }
  return null;
}

function defaultPartnerGiftState(): PartnerGiftBoxState {
  return {
    version: 1,
    spentTickets: 0,
    bonusTickets: 0,
    sentHistory: [],
    receivedGifts: [],
  };
}

function sanitizeRarity(raw: unknown): CoopGiftRarity {
  if (raw === 'rare' || raw === 'epic') return raw;
  return 'common';
}

function sanitizeSlot(raw: unknown): CoopGiftSlot {
  if (raw === 'face' || raw === 'neck') return raw;
  return 'headTop';
}

export function getPartnerGiftPoolItem(itemId: string | null | undefined): PartnerGiftPoolItem | null {
  if (!itemId) return null;
  const key = String(itemId).trim();
  for (let i = 0; i < PARTNER_GIFT_POOL.length; i += 1) {
    if (PARTNER_GIFT_POOL[i].itemId === key) return PARTNER_GIFT_POOL[i];
  }
  return null;
}

export function loadPartnerGiftState(storage?: StorageLike): PartnerGiftBoxState {
  const store = storage ?? getDefaultStorage();
  const base = defaultPartnerGiftState();
  if (!store) return base;
  try {
    const raw = store.getItem(PARTNER_GIFT_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PartnerGiftBoxState>;
    if (!parsed || typeof parsed !== 'object') return base;
    const sentHistory: SentPartnerGiftRecord[] = Array.isArray(parsed.sentHistory)
      ? parsed.sentHistory
          .filter((r): r is SentPartnerGiftRecord => Boolean(r && typeof r.itemId === 'string'))
          .slice(0, MAX_HISTORY_ITEMS)
          .map((r) => ({
            id: typeof r.id === 'string' && r.id ? r.id : `sent_${r.itemId}_${Number(r.at) || 0}`,
            targetName: typeof r.targetName === 'string' && r.targetName ? r.targetName : '工位搭子',
            targetId: typeof r.targetId === 'string' ? r.targetId : undefined,
            itemId: r.itemId,
            itemName: typeof r.itemName === 'string' && r.itemName ? r.itemName : r.itemId,
            rarity: sanitizeRarity(r.rarity),
            slot: sanitizeSlot(r.slot),
            at: Number(r.at) || 0,
          }))
      : [];
    const receivedGifts: ReceivedPartnerGiftRecord[] = Array.isArray(parsed.receivedGifts)
      ? parsed.receivedGifts
          .filter((r): r is ReceivedPartnerGiftRecord => Boolean(r && typeof r.itemId === 'string'))
          .slice(0, MAX_HISTORY_ITEMS)
          .map((r) => ({
            id: typeof r.id === 'string' && r.id ? r.id : `recv_${r.itemId}_${Number(r.receivedAt) || 0}`,
            senderName: typeof r.senderName === 'string' && r.senderName ? r.senderName : '工位搭子',
            senderId: typeof r.senderId === 'string' ? r.senderId : undefined,
            senderBreed: typeof r.senderBreed === 'string' ? r.senderBreed : undefined,
            itemId: r.itemId,
            itemName: typeof r.itemName === 'string' && r.itemName ? r.itemName : r.itemId,
            rarity: sanitizeRarity(r.rarity),
            slot: sanitizeSlot(r.slot),
            receivedAt: Number(r.receivedAt) || 0,
            triedOn: Boolean(r.triedOn),
          }))
      : [];
    return {
      version: 1,
      spentTickets: Math.max(0, Math.floor(Number(parsed.spentTickets) || 0)),
      bonusTickets: Math.max(0, Math.floor(Number(parsed.bonusTickets) || 0)),
      sentHistory,
      receivedGifts,
    };
  } catch {
    return base;
  }
}

export function savePartnerGiftState(state: PartnerGiftBoxState, storage?: StorageLike): void {
  const store = storage ?? getDefaultStorage();
  if (!store) return;
  try {
    store.setItem(PARTNER_GIFT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function grantPartnerGiftBonusTickets(
  delta: number,
  storage?: StorageLike,
): PartnerGiftBoxState {
  const safe = Math.max(0, Math.floor(Number(delta) || 0));
  const state = loadPartnerGiftState(storage);
  if (safe > 0) {
    state.bonusTickets += safe;
    savePartnerGiftState(state, storage);
  }
  return state;
}

function resolveEffectiveTotalKeys(totalKeys?: number): number {
  if (typeof totalKeys === 'number' && Number.isFinite(totalKeys)) {
    return Math.max(0, Math.floor(totalKeys));
  }
  return Math.max(0, Math.floor(loadSoloRewards().totalKeys));
}

function computeProgress(
  totalKeys: number,
  state: PartnerGiftBoxState,
  extraBonusTickets = 0,
): PartnerGiftProgress {
  const safeKeys = Math.max(0, Math.floor(totalKeys));
  const earnedTickets = Math.floor(safeKeys / PARTNER_GIFT_KEYS_PER_TICKET);
  const bonusTickets = state.bonusTickets + Math.max(0, Math.floor(extraBonusTickets));
  const availableTickets = Math.max(0, earnedTickets + bonusTickets - state.spentTickets);
  const inCycleKeys = safeKeys % PARTNER_GIFT_KEYS_PER_TICKET;
  const keysToNextTicket = PARTNER_GIFT_KEYS_PER_TICKET - inCycleKeys;
  const cyclePct = Math.min(100, Math.round((inCycleKeys / PARTNER_GIFT_KEYS_PER_TICKET) * 100));
  return {
    totalKeys: safeKeys,
    keysPerTicket: PARTNER_GIFT_KEYS_PER_TICKET,
    inCycleKeys,
    keysToNextTicket,
    cyclePct,
    earnedTickets,
    bonusTickets,
    spentTickets: state.spentTickets,
    availableTickets,
    sentCount: state.sentHistory.length,
    receivedCount: state.receivedGifts.length,
  };
}

export function getPartnerGiftProgress(
  totalKeys?: number,
  opts: PartnerGiftStateOptions = {},
): PartnerGiftProgress {
  const state = loadPartnerGiftState(opts.storage);
  const resolvedKeys = resolveEffectiveTotalKeys(totalKeys);
  return computeProgress(resolvedKeys, state, opts.bonusTickets || 0);
}

function rollPartnerGiftItem(lastSentItemId: string | null, rng: () => number): PartnerGiftPoolItem {
  const r = Math.max(0, Math.min(0.999999, rng()));
  let rarity: CoopGiftRarity = 'common';
  if (r >= 0.88) rarity = 'epic';
  else if (r >= 0.56) rarity = 'rare';

  const tier = PARTNER_GIFT_POOL.filter((item) => item.rarity === rarity);
  const withoutLast = lastSentItemId ? tier.filter((item) => item.itemId !== lastSentItemId) : tier;
  const candidates = withoutLast.length > 0 ? withoutLast : tier.length > 0 ? tier : PARTNER_GIFT_POOL;
  const pickVal = Math.max(0, Math.min(0.999999, rng()));
  const idx = Math.floor(pickVal * candidates.length);
  return candidates[idx];
}

export function buildPartnerGiftWireMessage(gift: {
  itemId: string;
  itemName: string;
  rarity: CoopGiftRarity;
  slot: CoopGiftSlot;
}): EncodedCoopWireMessage {
  return encodeCoopMessage({
    v: 1,
    t: 'gift_box',
    itemId: gift.itemId,
    itemName: gift.itemName,
    rarity: gift.rarity,
    slot: gift.slot,
  });
}

export function spendTicketAndRollGift(
  totalKeys: number,
  targetName: string,
  opts: SpendPartnerGiftOptions = {},
): SpendPartnerGiftResult {
  const state = loadPartnerGiftState(opts.storage);
  const resolvedKeys = resolveEffectiveTotalKeys(totalKeys);
  const extraBonus = Math.max(0, Math.floor(opts.bonusTickets || 0));
  const before = computeProgress(resolvedKeys, state, extraBonus);

  if (before.availableTickets <= 0) {
    return {
      ok: false,
      reason: 'no_ticket',
      gift: null,
      record: null,
      wireMessage: null,
      progress: before,
    };
  }

  const rng = opts.rng ?? Math.random;
  const now = typeof opts.now === 'number' && Number.isFinite(opts.now) ? opts.now : Date.now();
  const lastItemId = state.sentHistory.length > 0 ? state.sentHistory[0].itemId : null;
  const gift = rollPartnerGiftItem(lastItemId, rng);
  const cleanTarget = (targetName || '工位搭子').trim().slice(0, 20) || '工位搭子';

  state.spentTickets += 1;
  const record: SentPartnerGiftRecord = {
    id: `pgs_${now.toString(36)}_${state.spentTickets}`,
    targetName: cleanTarget,
    targetId: opts.targetId,
    itemId: gift.itemId,
    itemName: gift.itemName,
    rarity: gift.rarity,
    slot: gift.slot,
    at: now,
  };
  state.sentHistory = [record, ...state.sentHistory].slice(0, MAX_HISTORY_ITEMS);
  savePartnerGiftState(state, opts.storage);

  const wireMessage = buildPartnerGiftWireMessage(gift);
  const after = computeProgress(resolvedKeys, state, extraBonus);
  return {
    ok: true,
    gift,
    record,
    wireMessage,
    progress: after,
  };
}

export function recordReceivedPartnerGift(
  gift: ReceivedPartnerGiftInput,
  opts: { storage?: StorageLike; now?: number } = {},
): ReceivedPartnerGiftRecord {
  const state = loadPartnerGiftState(opts.storage);
  const now = typeof opts.now === 'number' && Number.isFinite(opts.now) ? opts.now : Date.now();
  const poolHit = getPartnerGiftPoolItem(gift.itemId);
  const itemId = String(gift.itemId || '').trim();
  const itemName = (gift.itemName || poolHit?.itemName || itemId || '惊喜小装扮').trim().slice(0, 20);
  const rarity = sanitizeRarity(gift.rarity || poolHit?.rarity);
  const slot = sanitizeSlot(gift.slot || poolHit?.slot);
  const senderName = (gift.senderName || '工位搭子').trim().slice(0, 20) || '工位搭子';
  const recId =
    typeof gift.id === 'string' && gift.id.trim()
      ? gift.id.trim()
      : `pgr_${now.toString(36)}_${state.receivedGifts.length + 1}`;

  const record: ReceivedPartnerGiftRecord = {
    id: recId,
    senderName,
    senderId: gift.senderId,
    senderBreed: gift.senderBreed,
    itemId,
    itemName,
    rarity,
    slot,
    receivedAt: typeof gift.receivedAt === 'number' && Number.isFinite(gift.receivedAt) ? gift.receivedAt : now,
    triedOn: Boolean(gift.triedOn),
  };

  const deduped = state.receivedGifts.filter((r) => r.id !== recId);
  state.receivedGifts = [record, ...deduped].slice(0, MAX_HISTORY_ITEMS);
  savePartnerGiftState(state, opts.storage);
  return record;
}

export function markReceivedPartnerGiftTriedOn(
  recordId: string,
  opts: { storage?: StorageLike } = {},
): boolean {
  const state = loadPartnerGiftState(opts.storage);
  let changed = false;
  for (let i = 0; i < state.receivedGifts.length; i += 1) {
    if (state.receivedGifts[i].id === recordId) {
      state.receivedGifts[i] = { ...state.receivedGifts[i], triedOn: true };
      changed = true;
      break;
    }
  }
  if (changed) savePartnerGiftState(state, opts.storage);
  return changed;
}

export function listReceivedPartnerGifts(
  opts: { storage?: StorageLike } = {},
): ReceivedPartnerGiftRecord[] {
  const state = loadPartnerGiftState(opts.storage);
  return state.receivedGifts.slice();
}
