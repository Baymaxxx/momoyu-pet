import { createZipBlob } from './zipStore.js';

/**
 * Direct browser/WebView file download (never hijacks PNGs into clipboard).
 */
export function triggerFileDownload(blob, filename) {
  const safeName = sanitizeFilename(filename);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 12000);
  return safeName;
}

/**
 * Explicitly copy a PNG (or convertible image) Blob to clipboard.
 */
export async function copyImageBlobToClipboard(blob) {
  if (!navigator.clipboard || typeof navigator.clipboard.write !== 'function' || typeof ClipboardItem === 'undefined') {
    return false;
  }
  let pngBlob = blob;
  if (blob.type !== 'image/png') {
    pngBlob = await convertBlobToPng(blob);
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
    return true;
  } catch {
    return false;
  }
}

async function convertBlobToPng(blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建绘图上下文');
    ctx.drawImage(bitmap, 0, 0);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((out) => (out ? resolve(out) : reject(new Error('PNG 转换失败'))), 'image/png');
    });
  } finally {
    bitmap.close();
  }
}

/**
 * Save 1 file directly, or pack 2+ files into a single instant ZIP archive to avoid
 * triggering 20 separate browser/WebView download prompts.
 */
export async function saveOutputs(entries, zipPrefix = 'momoyu-export') {
  if (!entries || entries.length === 0) return { mode: 'empty', filename: '' };
  if (entries.length === 1) {
    const one = entries[0];
    const blob = one.blob || new Blob([one.bytes], { type: one.mime || 'application/octet-stream' });
    const filename = triggerFileDownload(blob, one.filename);
    return { mode: 'single', filename };
  }
  const zipEntries = [];
  for (const item of entries) {
    const bytes =
      item.bytes instanceof Uint8Array
        ? item.bytes
        : new Uint8Array(await item.blob.arrayBuffer());
    zipEntries.push({ name: item.filename, data: bytes });
  }
  const zipBlob = createZipBlob(zipEntries);
  const now = new Date();
  const stamp = `${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const zipName = `${zipPrefix}-${stamp}.zip`;
  triggerFileDownload(zipBlob, zipName);
  return { mode: 'zip', filename: zipName, count: entries.length };
}

/**
 * Keep the companion panel pinned while native OS file picker is open so Focused(false)
 * does not auto-hide the panel mid-selection (works on v0.5.0+ with 0 Rust changes).
 */
export async function setPanelPinnedBestEffort(pinned) {
  try {
    const tauriInternals = typeof window !== 'undefined' ? window.__TAURI_INTERNALS__ : null;
    if (tauriInternals && typeof tauriInternals.invoke === 'function') {
      await tauriInternals.invoke('set_companion_pinned', { pinned: Boolean(pinned) });
    }
  } catch {
    // Browser preview or restricted context: ignore silently
  }
}

export function sanitizeFilename(name) {
  return String(name || 'output')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .trim() || 'output';
}

export function stripExtension(name) {
  const s = String(name || 'file');
  const idx = s.lastIndexOf('.');
  return idx > 0 ? s.slice(0, idx) : s;
}

export function formatFileSize(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function calcSavedPercent(beforeBytes, afterBytes) {
  if (!beforeBytes || beforeBytes <= 0) return 0;
  return Math.round(((beforeBytes - afterBytes) / beforeBytes) * 100);
}

export function escHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch
  ));
}

export function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
