/**
 * 摸摸鱼第 1 波免费工具共享画布与导出工具集（零第三方依赖）
 * - 圆角路径、暖纸肌理、朱砂邮戳、锯齿热敏纸边缘
 * - 中文/英文混排自动换行与高度测算（支持行宽约束与行数截断）
 * - PNG Blob 导出、剪贴板复制/下载降级
 * - 零依赖标准 ZIP STORE 打包器（用于知识卡片批量一键打包下载）
 */

export const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "PingFang SC", "Microsoft YaHei UI", sans-serif';
export const FONT_SERIF =
  '"Songti SC", "STSong", "Noto Serif SC", "PingFang SC", Georgia, serif';
export const FONT_MONO =
  '"SF Mono", "Menlo", "Consolas", "PingFang SC", monospace';

export function escHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] || ch,
  );
}

export function pad2(n) {
  return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');
}

export function todayStamp(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function formatCnDate(d = new Date()) {
  const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()] || '';
  return `${d.getFullYear()}年${pad2(d.getMonth() + 1)}月${pad2(d.getDate())}日 ${week}`;
}

export function rrect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawPaperGrain(ctx, w, h, opts = {}) {
  const color = opts.color || 'rgba(128, 94, 62, 0.045)';
  const count = opts.count ?? 480;
  let seed = opts.seed ?? 20261213;
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const fx = seed % w;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const fy = seed % h;
    ctx.fillRect(fx, fy, 2, 2);
  }
  ctx.restore();
}

export function drawDotGrid(ctx, w, h, opts = {}) {
  const spacing = opts.spacing ?? 28;
  const margin = opts.margin ?? 36;
  const radius = opts.radius ?? 1.3;
  ctx.save();
  ctx.fillStyle = opts.color || 'rgba(138, 108, 76, 0.08)';
  for (let y = margin; y < h - margin; y += spacing) {
    for (let x = margin; x < w - margin; x += spacing) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawPawPrint(ctx, cx, cy, scale = 1, color = '#E46835') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 6, 11, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [px, py] of [
    [-11, -5],
    [-4, -10],
    [4, -10],
    [11, -5],
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawRectStamp(ctx, cx, cy, text, opts = {}) {
  const angle = ((opts.deg ?? -8) * Math.PI) / 180;
  const color = opts.color || '#C94B1E';
  const fillBg = opts.fillBg || 'rgba(250, 246, 239, 0.72)';
  const fontSize = opts.fontSize || 19;
  const minW = opts.minWidth || 136;
  const h = opts.height || 46;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.font = `800 ${fontSize}px ${FONT_SANS}`;
  const tw = Math.ceil(ctx.measureText(text).width);
  const w = Math.max(minW, tw + 34);

  if (fillBg) {
    ctx.fillStyle = fillBg;
    rrect(ctx, -w / 2, -h / 2, w, h, 10);
    ctx.fill();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 4]);
  rrect(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.2;
  rrect(ctx, -w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 7);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

export function drawRoundPostmark(ctx, cx, cy, topText, midText, botText, opts = {}) {
  const radius = opts.radius || 58;
  const color = opts.color || 'rgba(201, 75, 30, 0.84)';
  const angle = ((opts.deg ?? 9) * Math.PI) / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(radius * 0.2)}px ${FONT_SANS}`;
  ctx.fillText(topText, 0, -radius * 0.42);
  ctx.font = `900 ${Math.round(radius * 0.34)}px ${FONT_SANS}`;
  ctx.fillText(midText, 0, 1);
  ctx.font = `700 ${Math.round(radius * 0.21)}px ${FONT_SANS}`;
  ctx.fillText(botText, 0, radius * 0.46);
  ctx.restore();
}

/**
 * 绘制上下带真实三角锯齿切口的热敏小票纸张路径
 */
export function buildSerratedPaperPath(ctx, x, y, w, h, toothW = 20, toothH = 10) {
  const count = Math.max(8, Math.floor(w / toothW));
  const actualToothW = w / count;
  ctx.beginPath();
  ctx.moveTo(x, y + toothH);
  // Top serrated edge
  for (let i = 0; i < count; i += 1) {
    const xMid = x + (i + 0.5) * actualToothW;
    const xEnd = x + (i + 1) * actualToothW;
    ctx.lineTo(xMid, y);
    ctx.lineTo(xEnd, y + toothH);
  }
  // Right edge
  ctx.lineTo(x + w, y + h - toothH);
  // Bottom serrated edge (right to left)
  for (let i = count - 1; i >= 0; i -= 1) {
    const xMid = x + (i + 0.5) * actualToothW;
    const xStart = x + i * actualToothW;
    ctx.lineTo(xMid, y + h);
    ctx.lineTo(xStart, y + h - toothH);
  }
  ctx.closePath();
}

/**
 * 文本按像素宽智能分行（兼容中英文、长 URL、显式换行，带省略号上限保护）
 */
export function wrapTextLines(ctx, text, maxWidth, maxLines = 999) {
  const raw = String(text ?? '');
  if (!raw.trim()) return [];
  const paragraphs = raw.split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    let current = '';
    const chars = Array.from(para);
    for (let i = 0; i < chars.length; i += 1) {
      const ch = chars[i];
      const next = current + ch;
      if (ctx.measureText(next).width <= maxWidth || current.length === 0) {
        current = next;
      } else {
        lines.push(current);
        current = ch === ' ' ? '' : ch;
        if (lines.length >= maxLines) break;
      }
    }
    if (lines.length < maxLines && current) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  if (lines.length > maxLines) {
    lines.length = maxLines;
  }
  if (lines.length === maxLines && maxLines < 999) {
    const totalChars = lines.join('').length;
    const origNoBreaks = raw.replace(/\r?\n/g, '').length;
    if (totalChars < origNoBreaks && lines[maxLines - 1]) {
      let last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

export function loadImageBestEffort(src) {
  if (!src || typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 从 host.pet.renderCatPortrait() 返回的 HTML 片段里提取当前小猫实绘水彩图 src（兼容自定义捏脸 data URL）
 */
export function extractCatImageSrcFromHost(host) {
  try {
    const ctx = host?.pet?.getContext?.();
    const html = host?.pet?.renderCatPortrait?.(ctx?.breed, 128, ctx?.collarColor || 'none') || '';
    const m = html.match(/src="([^"]+)"/);
    return m ? m[1] : '';
  } catch {
    return '';
  }
}

export function canvasToPngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('导出图片失败'));
      },
      'image/png',
    );
  });
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function exportPngWithHost(blob, filename, host, preferDownload = false) {
  if (!preferDownload && host?.pet?.copyOrDownloadBlob) {
    return host.pet.copyOrDownloadBlob(blob, filename);
  }
  triggerBlobDownload(blob, filename);
  return 'downloaded';
}

// ─── Zero-dependency Standard ZIP (STORE / method 0) Builder ─────────────────
// Used by 暖纸知识卡片排版器 for one-click multi-page batch export without browser popup blocking.
const CRC32_TABLE = new Uint32Array(256);
(() => {
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    CRC32_TABLE[i] = c >>> 0;
  }
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * 将多个文件打包为标准 UTF-8 无压缩 ZIP Uint8Array（兼容 macOS 归档实用工具 / Windows 资源管理器）
 * @param {Array<{ name: string, bytes: Uint8Array }>} entries
 * @returns {Uint8Array}
 */
export function buildStoreZip(entries) {
  const enc = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const data = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes);
    const crc = crc32(data);
    const len = data.byteLength;

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // method: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, len, true);
    lv.setUint32(22, len, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, len, true);
    cv.setUint32(24, len, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.byteLength + len;
  }

  const centralOffset = offset;
  let centralSize = 0;
  for (const part of centralParts) centralSize += part.byteLength;

  // End of central directory record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralOffset, true);
  ev.setUint16(20, 0, true);

  const total = centralOffset + centralSize + eocd.byteLength;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.byteLength;
  }
  out.set(eocd, pos);
  return out;
}
