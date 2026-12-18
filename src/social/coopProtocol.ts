/**
 * 零改壳 / 零改后端结构化搭子互动协议（Layer B 纯前端透传）：
 * - 效仿已验证的 `src/stickers/stickerProtocol.ts`：统一通过 `kind: 'whisper'`
 *   承载「可读中文兜底文案 + 零宽帧 (\u2063...\u2063)」，确保现网 Postgres 白名单
 *   与旧版客户端 100% 原生放行、聊天记录干净可读，且与表情包零宽帧 (`stickerProtocol`)
 *   完全正交互不冲突。
 */

export const COOP_STACK_FALLBACK_PREFIX = '[双猫叠叠乐] ';
export const COOP_GIFT_FALLBACK_PREFIX = '[搭子礼盒] ';

const COOP_WIRE_TAG = 'coop1';
const ZW_FRAME = '\u2063';
const ZW_DIGITS = ['\u200b', '\u200c', '\u200d', '\u2060'] as const;
const ZW_MAP: Record<string, number> = {
  '\u200b': 0,
  '\u200c': 1,
  '\u200d': 2,
  '\u2060': 3,
};
const ZW_MARKER_RE = /\u2063([\u200b\u200c\u200d\u2060]+)\u2063/;
const ZW_STRIP_RE = /\u2063[\u200b\u200c\u200d\u2060]+\u2063/g;

export type CoopGiftRarity = 'common' | 'rare' | 'epic';
export type CoopGiftSlot = 'headTop' | 'face' | 'neck';

export interface CatStackCoopPayload {
  v: 1;
  t: 'cat_stack';
  mood?: string;
}

export interface GiftBoxCoopPayload {
  v: 1;
  t: 'gift_box';
  itemId: string;
  itemName: string;
  rarity: CoopGiftRarity;
  slot: CoopGiftSlot;
}

export type CoopMessagePayload = CatStackCoopPayload | GiftBoxCoopPayload;

export interface EncodedCoopWireMessage {
  kind: 'whisper';
  body: string;
  fallbackText: string;
  payload: CoopMessagePayload;
}

export interface DecodedCatStackMessage extends CatStackCoopPayload {
  fallbackText: string;
}

export interface DecodedGiftBoxMessage extends GiftBoxCoopPayload {
  fallbackText: string;
}

export type DecodedCoopMessage = DecodedCatStackMessage | DecodedGiftBoxMessage;

const RARITY_TO_CODE: Record<CoopGiftRarity, string> = {
  common: 'c',
  rare: 'r',
  epic: 'e',
};

const CODE_TO_RARITY: Record<string, CoopGiftRarity> = {
  c: 'common',
  r: 'rare',
  e: 'epic',
  common: 'common',
  rare: 'rare',
  epic: 'epic',
};

const SLOT_TO_CODE: Record<CoopGiftSlot, string> = {
  headTop: 'h',
  face: 'f',
  neck: 'n',
};

const CODE_TO_SLOT: Record<string, CoopGiftSlot> = {
  h: 'headTop',
  f: 'face',
  n: 'neck',
  headTop: 'headTop',
  face: 'face',
  neck: 'neck',
};

const SAFE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/i;

function encodeUtf8Bytes(input: string): number[] {
  if (typeof TextEncoder !== 'undefined') {
    const arr = new TextEncoder().encode(input);
    const out: number[] = [];
    for (let i = 0; i < arr.length; i += 1) out.push(arr[i]);
    return out;
  }
  const encoded = unescape(encodeURIComponent(input));
  const out: number[] = [];
  for (let i = 0; i < encoded.length; i += 1) {
    out.push(encoded.charCodeAt(i) & 0xff);
  }
  return out;
}

function decodeUtf8Bytes(bytes: number[]): string | null {
  try {
    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
    }
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) {
      bin += String.fromCharCode(bytes[i]);
    }
    return decodeURIComponent(escape(bin));
  } catch {
    return null;
  }
}

function encodeBytesToZeroWidth(bytes: number[]): string {
  let out = ZW_FRAME;
  for (let i = 0; i < bytes.length; i += 1) {
    const code = bytes[i] & 0xff;
    out +=
      ZW_DIGITS[(code >> 6) & 3] +
      ZW_DIGITS[(code >> 4) & 3] +
      ZW_DIGITS[(code >> 2) & 3] +
      ZW_DIGITS[code & 3];
  }
  return out + ZW_FRAME;
}

function decodeZeroWidthToUtf8(raw: string): string | null {
  const m = raw.match(ZW_MARKER_RE);
  if (!m) return null;
  const seq = m[1];
  if (seq.length === 0 || seq.length % 4 !== 0) return null;
  const bytes: number[] = [];
  for (let i = 0; i < seq.length; i += 4) {
    const d0 = ZW_MAP[seq[i]];
    const d1 = ZW_MAP[seq[i + 1]];
    const d2 = ZW_MAP[seq[i + 2]];
    const d3 = ZW_MAP[seq[i + 3]];
    if (d0 === undefined || d1 === undefined || d2 === undefined || d3 === undefined) {
      return null;
    }
    bytes.push((d0 << 6) | (d1 << 4) | (d2 << 2) | d3);
  }
  return decodeUtf8Bytes(bytes);
}

function sanitizeText(raw: string | undefined, maxLen: number): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(ZW_STRIP_RE, '')
    .replace(/[\r\n\t|]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function stripCoopWireMarker(raw: string | null | undefined): string {
  return String(raw ?? '').replace(ZW_STRIP_RE, '').trim();
}

export function formatCoopFallbackText(payload: CoopMessagePayload): string {
  if (payload.t === 'cat_stack') {
    const mood = sanitizeText(payload.mood, 16);
    if (mood) {
      return `${COOP_STACK_FALLBACK_PREFIX}嗖地跳到你家小猫头顶一起敲键盘啦！（${mood}）`;
    }
    return `${COOP_STACK_FALLBACK_PREFIX}嗖地跳到你家小猫头顶一起敲键盘啦！`;
  }
  const cleanName = sanitizeText(payload.itemName, 20) || '惊喜小装扮';
  return `${COOP_GIFT_FALLBACK_PREFIX}攒满 1000 击帮你拆出了「${cleanName}」！`;
}

export function encodeCoopMessage(payload: CoopMessagePayload): EncodedCoopWireMessage {
  if (payload.t === 'cat_stack') {
    const mood = sanitizeText(payload.mood, 16);
    const normalized: CatStackCoopPayload = mood
      ? { v: 1, t: 'cat_stack', mood }
      : { v: 1, t: 'cat_stack' };
    const fallbackText = formatCoopFallbackText(normalized);
    const wire = mood ? `${COOP_WIRE_TAG}|cs|${mood}` : `${COOP_WIRE_TAG}|cs`;
    const body = `${fallbackText}${encodeBytesToZeroWidth(encodeUtf8Bytes(wire))}`;
    return {
      kind: 'whisper',
      body,
      fallbackText,
      payload: normalized,
    };
  }

  const itemId = String(payload.itemId || '').trim();
  if (!SAFE_ID_RE.test(itemId)) {
    throw new Error(`Invalid coop gift itemId: ${payload.itemId}`);
  }
  const rarity = CODE_TO_RARITY[payload.rarity];
  if (!rarity) {
    throw new Error(`Invalid coop gift rarity: ${String(payload.rarity)}`);
  }
  const slot = CODE_TO_SLOT[payload.slot];
  if (!slot) {
    throw new Error(`Invalid coop gift slot: ${String(payload.slot)}`);
  }
  const itemName = sanitizeText(payload.itemName, 20) || itemId;
  const normalized: GiftBoxCoopPayload = {
    v: 1,
    t: 'gift_box',
    itemId,
    itemName,
    rarity,
    slot,
  };
  const fallbackText = formatCoopFallbackText(normalized);
  // Keep wire compact ASCII so total body stays well within DB limits while preserving itemName in visible fallback
  const wire = `${COOP_WIRE_TAG}|gb|${itemId}|${RARITY_TO_CODE[rarity]}|${SLOT_TO_CODE[slot]}`;
  const body = `${fallbackText}${encodeBytesToZeroWidth(encodeUtf8Bytes(wire))}`;
  return {
    kind: 'whisper',
    body,
    fallbackText,
    payload: normalized,
  };
}

function extractGiftNameFromVisible(visible: string): string {
  const m = visible.match(/「([^」]{1,24})」/);
  return m && m[1] ? m[1].trim() : '';
}

function extractStackMoodFromVisible(visible: string): string {
  const m = visible.match(/（([^）]{1,16})）\s*$/);
  return m && m[1] ? m[1].trim() : '';
}

function decodeStructuredJson(raw: string): DecodedCoopMessage | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (parsed.v !== 1) return null;
    if (parsed.t === 'cat_stack') {
      const mood = typeof parsed.mood === 'string' ? sanitizeText(parsed.mood, 16) : '';
      const payload: CatStackCoopPayload = mood
        ? { v: 1, t: 'cat_stack', mood }
        : { v: 1, t: 'cat_stack' };
      return {
        ...payload,
        fallbackText: formatCoopFallbackText(payload),
      };
    }
    if (parsed.t === 'gift_box') {
      const itemId = typeof parsed.itemId === 'string' ? parsed.itemId.trim() : '';
      const rarity = typeof parsed.rarity === 'string' ? CODE_TO_RARITY[parsed.rarity] : undefined;
      const slot = typeof parsed.slot === 'string' ? CODE_TO_SLOT[parsed.slot] : undefined;
      if (!SAFE_ID_RE.test(itemId) || !rarity || !slot) return null;
      const itemName =
        typeof parsed.itemName === 'string' && sanitizeText(parsed.itemName, 20)
          ? sanitizeText(parsed.itemName, 20)
          : itemId;
      const payload: GiftBoxCoopPayload = {
        v: 1,
        t: 'gift_box',
        itemId,
        itemName,
        rarity,
        slot,
      };
      return {
        ...payload,
        fallbackText: formatCoopFallbackText(payload),
      };
    }
  } catch {
    // not valid JSON
  }
  return null;
}

export function decodeCoopMessage(
  kind: string | null | undefined,
  body: string | null | undefined,
): DecodedCoopMessage | null {
  if (!body || typeof body !== 'string') return null;
  const trimmed = body.trim();
  if (!trimmed) return null;

  // 1. Optional direct JSON support (future transport compatibility)
  if (trimmed.startsWith('{')) {
    const jsonDecoded = decodeStructuredJson(trimmed);
    if (jsonDecoded) return jsonDecoded;
  }

  // Only decode whisper / text / direct coop kinds
  if (kind && kind !== 'whisper' && kind !== 'text' && kind !== 'cat_stack' && kind !== 'gift_box') {
    return null;
  }

  const visible = stripCoopWireMarker(trimmed);

  // 2. Primary zero-width frame decoder (`coop1|...`)
  const decodedMarker = decodeZeroWidthToUtf8(body);
  if (decodedMarker) {
    const parts = decodedMarker.split('|');
    if (parts[0] === COOP_WIRE_TAG) {
      if (parts[1] === 'cs') {
        const mood = sanitizeText(parts[2], 16) || extractStackMoodFromVisible(visible);
        const payload: CatStackCoopPayload = mood
          ? { v: 1, t: 'cat_stack', mood }
          : { v: 1, t: 'cat_stack' };
        return {
          ...payload,
          fallbackText: visible || formatCoopFallbackText(payload),
        };
      }
      if (parts[1] === 'gb' && parts.length >= 5) {
        const itemId = (parts[2] || '').trim();
        const rarity = CODE_TO_RARITY[parts[3] || ''];
        const slot = CODE_TO_SLOT[parts[4] || ''];
        if (SAFE_ID_RE.test(itemId) && rarity && slot) {
          const explicitName = sanitizeText(parts[5], 20);
          const itemName = explicitName || extractGiftNameFromVisible(visible) || itemId;
          const payload: GiftBoxCoopPayload = {
            v: 1,
            t: 'gift_box',
            itemId,
            itemName,
            rarity,
            slot,
          };
          return {
            ...payload,
            fallbackText: visible || formatCoopFallbackText(payload),
          };
        }
      }
    }
    return null;
  }

  // 3. Resilient readable fallback if transport strips zero-width chars for cat_stack
  if (visible.startsWith(COOP_STACK_FALLBACK_PREFIX.trim())) {
    const mood = extractStackMoodFromVisible(visible);
    const payload: CatStackCoopPayload = mood
      ? { v: 1, t: 'cat_stack', mood }
      : { v: 1, t: 'cat_stack' };
    return {
      ...payload,
      fallbackText: visible,
    };
  }

  return null;
}

export function isCoopWireMessage(
  kind: string | null | undefined,
  body: string | null | undefined,
): boolean {
  return decodeCoopMessage(kind, body) !== null;
}
