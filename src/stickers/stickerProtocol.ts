import {
  getStickerMetaById,
  getStickerMetaByLabel,
  resolveStickerMetaForPack,
  STICKER_META_LIST,
  STICKER_PACK_ID,
  type StickerMetaEntry,
  type StickerMotion,
} from './stickerMeta';

export const STICKER_FALLBACK_PREFIX = '[表情] ';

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

export interface DecodedStickerMessage {
  v: 1;
  packId: string;
  id: string;
  label: string;
  motion: StickerMotion;
  fallbackText: string;
}

export interface EncodedStickerWireMessage {
  kind: 'whisper';
  body: string;
  fallbackText: string;
  jsonPayload: string;
  sticker: DecodedStickerMessage;
}

export interface EncodedStickerJsonMessage {
  kind: 'sticker';
  body: string;
  fallbackText: string;
  sticker: DecodedStickerMessage;
}

function encodeAsciiToZeroWidth(input: string): string {
  let out = ZW_FRAME;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i) & 0xff;
    out +=
      ZW_DIGITS[(code >> 6) & 3] +
      ZW_DIGITS[(code >> 4) & 3] +
      ZW_DIGITS[(code >> 2) & 3] +
      ZW_DIGITS[code & 3];
  }
  return out + ZW_FRAME;
}

function decodeZeroWidthToAscii(raw: string): string | null {
  const m = raw.match(ZW_MARKER_RE);
  if (!m) return null;
  const seq = m[1];
  if (seq.length === 0 || seq.length % 4 !== 0) return null;
  let out = '';
  for (let i = 0; i < seq.length; i += 4) {
    const d0 = ZW_MAP[seq[i]];
    const d1 = ZW_MAP[seq[i + 1]];
    const d2 = ZW_MAP[seq[i + 2]];
    const d3 = ZW_MAP[seq[i + 3]];
    if (d0 === undefined || d1 === undefined || d2 === undefined || d3 === undefined) {
      return null;
    }
    const code = (d0 << 6) | (d1 << 4) | (d2 << 2) | d3;
    out += String.fromCharCode(code);
  }
  return out;
}

export function stripStickerWireMarker(raw: string | null | undefined): string {
  return String(raw ?? '').replace(ZW_STRIP_RE, '').trim();
}

function resolveStickerEntry(stickerOrId: string | StickerMetaEntry): StickerMetaEntry {
  if (typeof stickerOrId === 'string') {
    const found = getStickerMetaById(stickerOrId);
    if (!found) {
      throw new Error(`Unknown sticker id: ${stickerOrId}`);
    }
    return found;
  }
  return stickerOrId;
}

export function encodeStickerJsonMessage(
  stickerOrId: string | StickerMetaEntry,
): EncodedStickerJsonMessage {
  const meta = resolveStickerEntry(stickerOrId);
  const fallbackText = `${STICKER_FALLBACK_PREFIX}${meta.label}`;
  const payload = {
    v: 1 as const,
    packId: meta.packId,
    id: meta.id,
    label: meta.label,
    motion: meta.motion,
    text: fallbackText,
  };
  return {
    kind: 'sticker',
    body: JSON.stringify(payload),
    fallbackText,
    sticker: {
      v: 1,
      packId: meta.packId,
      id: meta.id,
      label: meta.label,
      motion: meta.motion,
      fallbackText,
    },
  };
}

/**
 * Encodes a sticker over `kind: 'whisper'` so current production PG whitelists
 * and older Momoyu clients both accept and display clean readable Chinese
 * (`[表情] 摸鱼中勿扰`) without requiring any Rust or server changes.
 */
export function encodeStickerWireMessage(
  stickerOrId: string | StickerMetaEntry,
): EncodedStickerWireMessage {
  const meta = resolveStickerEntry(stickerOrId);
  const fallbackText = `${STICKER_FALLBACK_PREFIX}${meta.label}`;
  const markerPayload = meta.packId === STICKER_PACK_ID ? meta.id : `${meta.packId}|${meta.id}`;
  const body = `${fallbackText}${encodeAsciiToZeroWidth(markerPayload)}`;
  const jsonMsg = encodeStickerJsonMessage(meta);
  return {
    kind: 'whisper',
    body,
    fallbackText,
    jsonPayload: jsonMsg.body,
    sticker: jsonMsg.sticker,
  };
}

export function decodeStickerMessage(
  kind: string | null | undefined,
  body: string | null | undefined,
): DecodedStickerMessage | null {
  if (!body || typeof body !== 'string') return null;
  const trimmed = body.trim();
  if (!trimmed) return null;

  // 1. Structured JSON payload (supports `kind: 'sticker'` or future Layer A packs)
  if (kind === 'sticker' || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        v?: number;
        packId?: string;
        id?: string;
        label?: string;
        motion?: string;
        text?: string;
      };
      if (parsed && typeof parsed === 'object' && typeof parsed.id === 'string') {
        const packId = typeof parsed.packId === 'string' && parsed.packId ? parsed.packId : STICKER_PACK_ID;
        const meta = resolveStickerMetaForPack(packId, parsed.id);
        if (!meta) return null;
        const fallbackText =
          typeof parsed.text === 'string' && parsed.text.trim()
            ? parsed.text.trim()
            : `${STICKER_FALLBACK_PREFIX}${meta.label}`;
        return {
          v: 1,
          packId: meta.packId,
          id: meta.id,
          label: meta.label,
          motion: meta.motion,
          fallbackText,
        };
      }
    } catch {
      // fall through to text/marker parser
    }
  }

  // Only decode whisper / text / sticker kinds for readable fallback protocol
  if (kind && kind !== 'whisper' && kind !== 'text' && kind !== 'sticker') {
    return null;
  }

  // 2. Readable fallback with embedded zero-width pack/id marker
  const decodedMarker = decodeZeroWidthToAscii(body);
  if (decodedMarker) {
    const parts = decodedMarker.split('|');
    const packId = parts.length === 2 ? parts[0] : STICKER_PACK_ID;
    const id = parts.length === 2 ? parts[1] : parts[0];
    const meta = resolveStickerMetaForPack(packId, id);
    if (meta) {
      return {
        v: 1,
        packId: meta.packId,
        id: meta.id,
        label: meta.label,
        motion: meta.motion,
        fallbackText: `${STICKER_FALLBACK_PREFIX}${meta.label}`,
      };
    }
    return null;
  }

  // 3. Pure readable fallback `[表情] <label>` (resilient if transport stripped zero-width chars)
  const cleanVisible = stripStickerWireMarker(trimmed);
  if (cleanVisible.startsWith(STICKER_FALLBACK_PREFIX)) {
    const labelPart = cleanVisible.slice(STICKER_FALLBACK_PREFIX.length).trim();
    const meta = getStickerMetaByLabel(labelPart);
    if (meta) {
      return {
        v: 1,
        packId: meta.packId,
        id: meta.id,
        label: meta.label,
        motion: meta.motion,
        fallbackText: `${STICKER_FALLBACK_PREFIX}${meta.label}`,
      };
    }
  }

  return null;
}

/**
 * Returns clean human-readable fallback text for legacy views / unknown future stickers.
 */
export function getReadableStickerFallbackText(
  kind: string | null | undefined,
  body: string | null | undefined,
): string {
  if (!body) return '';
  const decoded = decodeStickerMessage(kind, body);
  if (decoded) return decoded.fallbackText;
  const trimmed = body.trim();
  if (kind === 'sticker' || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { text?: string; label?: string };
      if (typeof parsed?.text === 'string' && parsed.text.trim()) {
        return parsed.text.trim();
      }
      if (typeof parsed?.label === 'string' && parsed.label.trim()) {
        return `${STICKER_FALLBACK_PREFIX}${parsed.label.trim()}`;
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return stripStickerWireMarker(body);
}

const COACH_CONTEXTUAL_REPLIES: Record<string, string[]> = {
  '01': ['12', '22', '14'],
  '02': ['20', '19', '07'],
  '03': ['15', '22', '10'],
  '04': ['17', '21', '23'],
  '05': ['12', '11', '24'],
  '06': ['21', '23', '12'],
  '07': ['13', '19', '09'],
  '08': ['24', '12', '14'],
  '09': ['22', '12', '15'],
  '10': ['22', '14', '01'],
  '11': ['12', '15', '24'],
  '12': ['17', '21', '23'],
  '13': ['07', '20', '02'],
  '14': ['22', '12', '24'],
  '15': ['23', '12', '16'],
  '16': ['23', '15', '19'],
  '17': ['20', '19', '04'],
  '18': ['23', '06', '12'],
  '19': ['17', '20', '23'],
  '20': ['17', '05', '19'],
  '21': ['23', '22', '06'],
  '22': ['15', '12', '23'],
  '23': ['15', '21', '12'],
  '24': ['12', '06', '08'],
};

export function pickCoachReplySticker(
  sentStickerId?: string,
  rng: () => number = Math.random,
): StickerMetaEntry {
  const preferredIds = sentStickerId ? COACH_CONTEXTUAL_REPLIES[sentStickerId] : undefined;
  const pool =
    preferredIds && preferredIds.length > 0
      ? preferredIds
          .map((id) => getStickerMetaById(id))
          .filter((entry): entry is StickerMetaEntry => entry !== null && entry.id !== sentStickerId)
      : STICKER_META_LIST.filter((entry) => entry.id !== sentStickerId);
  const candidates = pool.length > 0 ? pool : [...STICKER_META_LIST];
  const raw = rng();
  const idx = Math.max(0, Math.min(candidates.length - 1, Math.floor(raw * candidates.length)));
  return candidates[idx];
}
