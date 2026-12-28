/**
 * WeChat-desktop-style clipboard screenshot paste, crisp local compression (640px / <= 80 KB),
 * 100% legacy-safe clean wire text (`[图片]` / `[图片] <caption>`), local attachment persistence,
 * defensive historical base64 summary stripping, and theme-adapted lightbox preview.
 *
 * Protocol safety (P0-1 & P0-2):
 * - Neither `social_rpc` (`whisper`) nor `server/groupChat.cjs` has a dedicated media/image upload
 *   endpoint or client capability negotiation yet.
 * - Sending raw `data:image/...;base64,...` over `whisper.body` would flood un-upgraded clients
 *   (<= v0.6.7) with thousands of characters of visible base64 garbage.
 * - Therefore BOTH DM and Group Chat transmit strictly clean readable Chinese on wire:
 *   `[图片]` or `[图片] <caption (up to 160 chars in DM / 195 chars in Group)>` (zero base64),
 *   and persist the crisp 640px / <= 80 KB image locally bound to the created message ID.
 * - `formatChatImageSummary` defensively strips any inline `data:image/...` payload so sidebar
 *   previews and desktop cat bubbles can never leak base64 even on historical messages.
 */

export const CHAT_IMAGE_PREFIX = '[图片]';
export const DM_IMAGE_MAX_CAPTION_CHARS = 160;
export const DM_IMAGE_MAX_WIRE_CHARS = 180;
export const GROUP_WIRE_CHAR_LIMIT = 200;
export const GROUP_IMAGE_MAX_CAPTION_CHARS = GROUP_WIRE_CHAR_LIMIT - CHAT_IMAGE_PREFIX.length - 1; // 195

/** Crisp local image budget: up to 640px long edge, <= 80 KB binary (~110,000 base64 chars). */
export const LOCAL_IMAGE_MAX_EDGE = 640;
export const LOCAL_IMAGE_MAX_BYTES = 80 * 1024; // 80 KB
export const LOCAL_IMAGE_MAX_DATA_URL_CHARS = 110_000;
export const MAX_PASTE_RAW_BYTES = 16 * 1024 * 1024; // 16 MiB raw input safety cap
export const LOCAL_CHAT_IMAGES_STORAGE_KEY = 'momoyu_chat_local_images_v1';
const MAX_LOCAL_IMAGE_ENTRIES = 24;

export const DM_IMAGE_LOCAL_NOTICE =
  '图片已本机清晰呈现，并向搭子发送文字提醒（跨端原图直传待网关媒体接口升级后自动开启）';
export const GROUP_IMAGE_LOCAL_NOTICE =
  '图片已本机清晰呈现，并向群友发送文字提醒（跨端原图直传待网关媒体接口升级后自动开启）';

export interface PendingPastedImage {
  /** Crisp compressed local Data URL (<= 640px, <= 80 KB binary). */
  dataUrl: string;
  /** Backwards-compatible aliases pointing to crisp local Data URL. */
  wireDataUrl: string;
  previewDataUrl: string;
  width: number;
  height: number;
  /** Original file/blob size in bytes. */
  originalBytes: number;
  /** Compressed binary byte size. */
  compressedBytes: number;
  /** Alias for compressedBytes. */
  wireBytes: number;
  mime: 'image/webp' | 'image/jpeg' | 'image/png';
}

export interface DecodedChatImageMessage {
  dataUrl: string;
  caption: string;
  mime: 'image/webp' | 'image/jpeg' | 'image/png';
  approxBytes: number;
}

export type ImageCompressResult =
  | { ok: true; image: PendingPastedImage }
  | { ok: false; reason: 'unsupported' | 'too_large' | 'decode_failed' | 'over_budget'; message: string };

export interface CompressionLadderStep {
  maxEdge: number;
  quality: number;
  mime: 'image/webp' | 'image/jpeg';
}

/** Crisp 640px / <= 80 KB progressive ladder (WebP preferred, JPEG fallback). */
export const DEFAULT_COMPRESSION_LADDER: readonly CompressionLadderStep[] = [
  { maxEdge: 640, quality: 0.84, mime: 'image/webp' },
  { maxEdge: 640, quality: 0.74, mime: 'image/webp' },
  { maxEdge: 540, quality: 0.68, mime: 'image/webp' },
  { maxEdge: 440, quality: 0.62, mime: 'image/webp' },
  { maxEdge: 360, quality: 0.54, mime: 'image/webp' },
  { maxEdge: 280, quality: 0.46, mime: 'image/webp' },
  { maxEdge: 640, quality: 0.8, mime: 'image/jpeg' },
  { maxEdge: 540, quality: 0.72, mime: 'image/jpeg' },
  { maxEdge: 440, quality: 0.64, mime: 'image/jpeg' },
  { maxEdge: 360, quality: 0.56, mime: 'image/jpeg' },
  { maxEdge: 260, quality: 0.48, mime: 'image/jpeg' },
];

const SAFE_DATA_URL_RE = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/;
const INLINE_DATA_URL_STRIP_RE = /data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;

export function estimateDataUrlBinaryBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return 0;
  const b64 = dataUrl.slice(comma + 1);
  let pad = 0;
  if (b64.endsWith('==')) pad = 2;
  else if (b64.endsWith('=')) pad = 1;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}

export function formatByteSize(bytes: number): string {
  const safe = Math.max(0, Number(bytes) || 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  const kb = safe / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function computeScaledDimensions(
  srcWidth: number,
  srcHeight: number,
  maxEdge: number,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(srcWidth));
  const h = Math.max(1, Math.round(srcHeight));
  const cap = Math.max(16, Math.round(maxEdge));
  if (w <= cap && h <= cap) return { width: w, height: h };
  if (w >= h) {
    return { width: cap, height: Math.max(1, Math.round((h * cap) / w)) };
  }
  return { width: Math.max(1, Math.round((w * cap) / h)), height: cap };
}

export function isSafeChatImageDataUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  return SAFE_DATA_URL_RE.test(raw.trim());
}

/**
 * Encodes a 100% legacy-safe clean readable text wire message for DM image sends:
 * `[图片]` or `[图片] <caption>` with full 160-char caption support (zero silent truncation,
 * zero raw base64 on the wire).
 */
export function encodeDmImageWireText(
  caption = '',
  maxCaptionChars = DM_IMAGE_MAX_CAPTION_CHARS,
): { ok: true; body: string; caption: string } | { ok: false; message: string } {
  const cleanCaption = String(caption || '')
    .replace(/\r\n?/g, '\n')
    .replace(INLINE_DATA_URL_STRIP_RE, '')
    .trim();
  const captionLen = Array.from(cleanCaption).length;
  if (captionLen > maxCaptionChars) {
    return {
      ok: false,
      message: `图片配文最多 ${maxCaptionChars} 字，请精简后再发送`,
    };
  }
  const body = cleanCaption ? `${CHAT_IMAGE_PREFIX} ${cleanCaption}` : CHAT_IMAGE_PREFIX;
  return { ok: true, body, caption: cleanCaption };
}

/**
 * Encodes a clean readable group text wire message (<= 200 chars, zero base64 garbage).
 * Returns explicit error if caption exceeds 195 chars instead of silently truncating.
 */
export function encodeGroupImageWireText(
  caption = '',
  maxCaptionChars = GROUP_IMAGE_MAX_CAPTION_CHARS,
): { ok: true; body: string; caption: string } | { ok: false; message: string } {
  const cleanCaption = String(caption || '')
    .replace(/\r\n?/g, '\n')
    .replace(INLINE_DATA_URL_STRIP_RE, '')
    .trim();
  const captionLen = Array.from(cleanCaption).length;
  if (captionLen > maxCaptionChars) {
    return {
      ok: false,
      message: `群聊图片配文最多 ${maxCaptionChars} 字，请精简后再发送`,
    };
  }
  const body = cleanCaption ? `${CHAT_IMAGE_PREFIX} ${cleanCaption}` : CHAT_IMAGE_PREFIX;
  return { ok: true, body, caption: cleanCaption };
}

/**
 * Backwards-compatible helper producing safe readable group text (clipped only if explicitly called).
 */
export function encodeGroupImageFallbackText(caption = ''): string {
  const cleanCaption = String(caption || '')
    .replace(/\r\n?/g, '\n')
    .replace(INLINE_DATA_URL_STRIP_RE, '')
    .trim();
  if (!cleanCaption) return CHAT_IMAGE_PREFIX;
  const clipped = Array.from(cleanCaption).slice(0, GROUP_IMAGE_MAX_CAPTION_CHARS).join('');
  return `${CHAT_IMAGE_PREFIX} ${clipped}`;
}

/**
 * Defensive read-side decoder for any historical or sample inline image payload
 * (`[图片] <optional caption>\n<data:image/...;base64,...>`).
 * Returns null for normal text or malformed/unsafe URLs.
 */
export function decodeChatImageMessage(body: string | null | undefined): DecodedChatImageMessage | null {
  if (typeof body !== 'string' || !body.startsWith(CHAT_IMAGE_PREFIX)) return null;
  const nlIdx = body.lastIndexOf('\n');
  if (nlIdx < CHAT_IMAGE_PREFIX.length) return null;
  const head = body.slice(0, nlIdx).trim();
  const tail = body.slice(nlIdx + 1).trim();
  const m = tail.match(SAFE_DATA_URL_RE);
  if (!m) return null;
  const mime = m[1] as 'image/webp' | 'image/jpeg' | 'image/png';
  const caption = head.slice(CHAT_IMAGE_PREFIX.length).trim();
  return {
    dataUrl: tail,
    caption,
    mime,
    approxBytes: estimateDataUrlBinaryBytes(tail),
  };
}

/**
 * Human-readable single-line summary for sidebar previews, desktop cat bubbles,
 * and notifications. Defensively strips ANY inline base64 image data so raw base64
 * can never leak into UI summaries even on historical or malformed messages.
 */
export function formatChatImageSummary(body: string | null | undefined): string {
  const raw = String(body ?? '');
  if (!raw) return '';
  const decoded = decodeChatImageMessage(raw);
  if (decoded) {
    return decoded.caption ? `${CHAT_IMAGE_PREFIX} ${decoded.caption}` : CHAT_IMAGE_PREFIX;
  }
  if (/data:image\//i.test(raw)) {
    const stripped = raw
      .replace(INLINE_DATA_URL_STRIP_RE, '')
      .replace(/data:image\/[^\s]*/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!stripped) return CHAT_IMAGE_PREFIX;
    return stripped.startsWith(CHAT_IMAGE_PREFIX) ? stripped : `${CHAT_IMAGE_PREFIX} ${stripped}`;
  }
  return raw;
}

/**
 * Pure progressive encoder runner (testable in Node without DOM canvas).
 * Targets crisp 640px / <= 80 KB binary (`LOCAL_IMAGE_MAX_DATA_URL_CHARS`).
 */
export function runProgressiveCompression(
  srcWidth: number,
  srcHeight: number,
  encodeFrame: (width: number, height: number, mime: 'image/webp' | 'image/jpeg', quality: number) => string | null,
  opts: {
    maxDataUrlChars?: number;
    maxBinaryBytes?: number;
    ladder?: readonly CompressionLadderStep[];
    originalBytes?: number;
  } = {},
): ImageCompressResult {
  const maxChars = opts.maxDataUrlChars ?? LOCAL_IMAGE_MAX_DATA_URL_CHARS;
  const maxBytes = opts.maxBinaryBytes ?? LOCAL_IMAGE_MAX_BYTES;
  const ladder = opts.ladder ?? DEFAULT_COMPRESSION_LADDER;
  const originalBytes = Math.max(0, Number(opts.originalBytes) || 0);

  if (srcWidth <= 0 || srcHeight <= 0) {
    return { ok: false, reason: 'decode_failed', message: '无法读取剪贴板图片尺寸，请重新截图再试' };
  }

  let bestOverBudget: string | null = null;
  for (const step of ladder) {
    const { width, height } = computeScaledDimensions(srcWidth, srcHeight, step.maxEdge);
    const out = encodeFrame(width, height, step.mime, step.quality);
    if (!out || !isSafeChatImageDataUrl(out)) continue;
    // Skip browsers that silently ignore image/webp and emit huge image/png
    if (step.mime === 'image/webp' && !out.startsWith('data:image/webp;')) {
      continue;
    }
    const binBytes = estimateDataUrlBinaryBytes(out);
    if (out.length <= maxChars && binBytes <= maxBytes) {
      const mimeMatch = out.match(SAFE_DATA_URL_RE);
      const mime = (mimeMatch?.[1] ?? step.mime) as 'image/webp' | 'image/jpeg' | 'image/png';
      return {
        ok: true,
        image: {
          dataUrl: out,
          wireDataUrl: out,
          previewDataUrl: out,
          width: Math.round(srcWidth),
          height: Math.round(srcHeight),
          originalBytes,
          compressedBytes: binBytes,
          wireBytes: binBytes,
          mime,
        },
      };
    }
    if (!bestOverBudget || out.length < bestOverBudget.length) {
      bestOverBudget = out;
    }
  }

  return {
    ok: false,
    reason: 'over_budget',
    message: bestOverBudget
      ? `图片压缩后仍超出安全上限（${formatByteSize(estimateDataUrlBinaryBytes(bestOverBudget))}），请裁剪区域后再试`
      : '未能处理该图片，请重试或换一张截图',
  };
}

/**
 * Extracts the first image Blob/File from a ClipboardEvent's clipboardData.
 */
export function extractClipboardImageFile(clipboardData: DataTransfer | null | undefined): File | null {
  if (!clipboardData) return null;
  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i += 1) {
      const item = clipboardData.items[i];
      if (item && item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) return file;
      }
    }
  }
  if (clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i += 1) {
      const file = clipboardData.files[i];
      if (file && file.type.startsWith('image/')) return file;
    }
  }
  return null;
}

function loadImageElementFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image decode failed'));
    };
    img.src = url;
  });
}

/**
 * Browser-side clipboard image compressor producing a crisp local Data URL
 * (up to 640px, <= 80 KB binary) suitable for clear inline display and lightbox preview.
 */
export async function compressClipboardImageBlob(
  blob: Blob,
  opts: { maxDataUrlChars?: number; maxBinaryBytes?: number } = {},
): Promise<ImageCompressResult> {
  if (!blob || (blob.type && !blob.type.startsWith('image/'))) {
    return { ok: false, reason: 'unsupported', message: '剪贴板内容不是支持的图片格式' };
  }
  if (blob.size > MAX_PASTE_RAW_BYTES) {
    return {
      ok: false,
      reason: 'too_large',
      message: `原始图片过大（${formatByteSize(blob.size)}），请截小一点再粘贴`,
    };
  }
  try {
    const img = await loadImageElementFromBlob(blob);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW <= 0 || srcH <= 0) {
      return { ok: false, reason: 'decode_failed', message: '无法读取图片像素，请重新截图再试' };
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, reason: 'decode_failed', message: '当前环境不支持图片压缩' };
    }

    const encodeFrame = (
      width: number,
      height: number,
      mime: 'image/webp' | 'image/jpeg',
      quality: number,
    ): string | null => {
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      if (mime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.drawImage(img, 0, 0, width, height);
      try {
        return canvas.toDataURL(mime, quality);
      } catch {
        return null;
      }
    };

    return runProgressiveCompression(srcW, srcH, encodeFrame, {
      maxDataUrlChars: opts.maxDataUrlChars ?? LOCAL_IMAGE_MAX_DATA_URL_CHARS,
      maxBinaryBytes: opts.maxBinaryBytes ?? LOCAL_IMAGE_MAX_BYTES,
      originalBytes: blob.size,
    });
  } catch {
    return { ok: false, reason: 'decode_failed', message: '无法解析剪贴板图片，请重新截图再试' };
  }
}

/* ---------- Bounded Persistent Local Image Attachment Store ---------- */

export interface StoredLocalChatImage {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  updatedAt: number;
}

const memoryHiResByWireUrl = new Map<string, string>();

export function rememberHiResPreview(wireDataUrl: string, previewDataUrl: string): void {
  if (!wireDataUrl || !previewDataUrl || wireDataUrl === previewDataUrl) return;
  memoryHiResByWireUrl.set(wireDataUrl, previewDataUrl);
  if (memoryHiResByWireUrl.size > 32) {
    const firstKey = memoryHiResByWireUrl.keys().next().value;
    if (firstKey) memoryHiResByWireUrl.delete(firstKey);
  }
}

export function resolveHiResPreview(wireDataUrl: string): string {
  return memoryHiResByWireUrl.get(wireDataUrl) || wireDataUrl;
}

function loadLocalImageMap(): Record<string, StoredLocalChatImage> {
  try {
    const raw = window.localStorage.getItem(LOCAL_CHAT_IMAGES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, StoredLocalChatImage>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

function saveLocalImageMap(map: Record<string, StoredLocalChatImage>): void {
  const entries = Object.entries(map)
    .filter(([, v]) => v && typeof v.dataUrl === 'string' && isSafeChatImageDataUrl(v.dataUrl))
    .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .slice(0, MAX_LOCAL_IMAGE_ENTRIES);
  const trimmed = Object.fromEntries(entries);
  try {
    window.localStorage.setItem(LOCAL_CHAT_IMAGES_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // If quota exceeded, keep only the newest 6 images
    try {
      window.localStorage.setItem(
        LOCAL_CHAT_IMAGES_STORAGE_KEY,
        JSON.stringify(Object.fromEntries(entries.slice(0, 6))),
      );
    } catch {
      // ignore storage quota errors
    }
  }
}

export function saveLocalChatImageAttachment(
  msgKey: string,
  image: Pick<PendingPastedImage, 'width' | 'height'> & {
    dataUrl?: string;
    previewDataUrl?: string;
    wireDataUrl?: string;
    compressedBytes?: number;
    wireBytes?: number;
  },
): void {
  if (!msgKey) return;
  const preferredUrl = image.dataUrl || image.previewDataUrl || image.wireDataUrl || '';
  if (!isSafeChatImageDataUrl(preferredUrl)) return;
  const bytes = image.compressedBytes ?? image.wireBytes ?? estimateDataUrlBinaryBytes(preferredUrl);
  const map = loadLocalImageMap();
  map[msgKey] = {
    dataUrl: preferredUrl,
    width: image.width,
    height: image.height,
    bytes,
    updatedAt: Date.now(),
  };
  saveLocalImageMap(map);
}

export function getLocalChatImageAttachment(msgKey: string): StoredLocalChatImage | null {
  if (!msgKey) return null;
  const map = loadLocalImageMap();
  const entry = map[msgKey];
  if (!entry || !isSafeChatImageDataUrl(entry.dataUrl)) return null;
  return entry;
}

/* ---------- Shared Composer Preview Strip HTML & Lightbox ---------- */

function escHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderPendingImagePreviewHtml(
  pending: PendingPastedImage | null,
  scopeId: string,
): string {
  if (!pending) return '';
  const dimText = `${pending.width}×${pending.height}`;
  const sizeText = formatByteSize(pending.compressedBytes ?? pending.wireBytes);
  const src = pending.dataUrl || pending.previewDataUrl || pending.wireDataUrl;
  return `
    <div class="cp-paste-preview" data-paste-preview="${escHtml(scopeId)}" role="region" aria-label="待发送图片预览">
      <img class="cp-paste-preview-thumb" src="${escHtml(src)}" alt="待发送截图" draggable="false" />
      <div class="cp-paste-preview-meta">
        <strong>剪贴板图片已就绪</strong>
        <small>${escHtml(dimText)} · 压缩后 ${escHtml(sizeText)}</small>
      </div>
      <button type="button" class="cp-paste-preview-remove" data-paste-remove="${escHtml(scopeId)}" aria-label="移除待发送图片">移除</button>
    </div>
  `;
}

let activeLightboxEl: HTMLElement | null = null;
let activeLightboxKeyHandler: ((ev: KeyboardEvent) => void) | null = null;

export function closeChatImageLightbox(): void {
  if (activeLightboxKeyHandler) {
    document.removeEventListener('keydown', activeLightboxKeyHandler, true);
    activeLightboxKeyHandler = null;
  }
  if (activeLightboxEl) {
    activeLightboxEl.remove();
    activeLightboxEl = null;
  }
}

export function openChatImageLightbox(
  src: string,
  opts: { caption?: string; metaText?: string } = {},
): void {
  if (!isSafeChatImageDataUrl(src)) return;
  closeChatImageLightbox();
  const host = document.getElementById('companion-shell') || document.body;
  const backdrop = document.createElement('div');
  backdrop.className = 'cp-img-lightbox-backdrop';
  backdrop.id = 'cp-img-lightbox';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', '查看大图');

  const captionHtml = opts.caption
    ? `<span class="cp-img-lightbox-caption">${escHtml(opts.caption)}</span>`
    : '';
  const metaHtml = opts.metaText
    ? `<span class="cp-img-lightbox-meta">${escHtml(opts.metaText)}</span>`
    : '';

  backdrop.innerHTML = `
    <div class="cp-img-lightbox-card">
      <div class="cp-img-lightbox-bar">
        <span class="cp-img-lightbox-title">图片预览</span>
        <button type="button" class="cp-img-lightbox-close" id="btn-img-lightbox-close" aria-label="关闭大图预览">关闭</button>
      </div>
      <div class="cp-img-lightbox-stage">
        <img class="cp-img-lightbox-img" src="${escHtml(src)}" alt="${escHtml(opts.caption || '聊天图片')}" draggable="false" />
      </div>
      ${captionHtml || metaHtml ? `<div class="cp-img-lightbox-foot">${captionHtml}${metaHtml}</div>` : ''}
    </div>
  `;

  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) closeChatImageLightbox();
  });
  backdrop.querySelector('#btn-img-lightbox-close')?.addEventListener('click', () => {
    closeChatImageLightbox();
  });

  activeLightboxKeyHandler = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      closeChatImageLightbox();
    }
  };
  document.addEventListener('keydown', activeLightboxKeyHandler, true);

  host.appendChild(backdrop);
  activeLightboxEl = backdrop;
  backdrop.querySelector<HTMLButtonElement>('#btn-img-lightbox-close')?.focus();
}
