/**
 * Zero-dependency UI-side helpers for cat-image-studio (keeps upng-js & @jsquash/webp
 * strictly inside the Web Worker bundle so nothing is double-bundled).
 */

export const WATERMARK_PRESETS = [
  { id: 'onboard', label: '仅办理入职', text: '仅供办理入职使用，他用无效' },
  { id: 'rent', label: '仅租房使用', text: '仅供租房核验使用，他用无效' },
  { id: 'idcard', label: '个人证件防盗', text: '仅供办理业务使用，他用无效' },
  { id: 'expense', label: '报销专用', text: '仅供财务报销凭证使用，再次复印无效' },
];

export function detectImageMime(bytes, fallbackMime = '') {
  if (bytes && bytes.length >= 12) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'image/gif';
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  }
  if (fallbackMime && fallbackMime.startsWith('image/')) return fallbackMime.toLowerCase();
  return '';
}

export function mimeToExt(mime) {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/webp') return 'webp';
  return 'png';
}

export function drawWatermarkOnContext(ctx, width, height, opts = {}) {
  const rawText = String(opts.text || WATERMARK_PRESETS[0].text).trim();
  if (!rawText) return;
  const fullText = opts.appendDate ? `${rawText} · ${opts.dateText || ''}`.trim() : rawText;
  const style = opts.style === 'stamp' ? 'stamp' : 'tiled';
  const tone = opts.tone || 'gray';
  const opacity = Math.max(0.08, Math.min(0.65, Number(opts.opacity ?? (style === 'stamp' ? 0.30 : 0.23))));
  const angleDeg = Number(opts.angle ?? -28);

  const colorMap = {
    gray: `rgba(55, 44, 36, ${opacity})`,
    light: `rgba(255, 250, 242, ${Math.min(0.70, opacity + 0.14)})`,
    red: `rgba(196, 60, 44, ${opacity})`,
  };
  const fillStyle = colorMap[tone] || colorMap.gray;
  const baseUnit = Math.max(13, Math.round(Math.min(width, height) * (style === 'stamp' ? 0.042 : 0.029)));
  const fontSize = Math.max(12, Math.min(48, baseUnit));

  ctx.save();
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei UI", sans-serif`;
  ctx.fillStyle = fillStyle;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (style === 'stamp') {
    ctx.translate(width / 2, height / 2);
    ctx.rotate((angleDeg * Math.PI) / 180);
    const metrics = ctx.measureText(fullText);
    const padX = Math.round(fontSize * 0.9);
    const padY = Math.round(fontSize * 0.55);
    const boxW = Math.min(width * 0.9, metrics.width + padX * 2);
    const boxH = fontSize + padY * 2;
    ctx.strokeStyle = fillStyle;
    ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.1));
    ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.fillText(fullText, 0, 1, boxW - padX);
  } else {
    const metrics = ctx.measureText(fullText);
    const densityFactor = opts.density === 'dense' ? 0.80 : opts.density === 'sparse' ? 1.32 : 0.98;
    const stepX = Math.max(fontSize * 4.4, Math.round((metrics.width + fontSize * 1.9) * densityFactor));
    const stepY = Math.max(fontSize * 2.9, Math.round(fontSize * 3.4 * densityFactor));
    const diag = Math.ceil(Math.hypot(width, height));

    ctx.translate(width / 2, height / 2);
    ctx.rotate((angleDeg * Math.PI) / 180);

    let row = 0;
    for (let y = -diag; y <= diag; y += stepY) {
      const rowOffset = row % 2 === 1 ? stepX * 0.5 : 0;
      for (let x = -diag - stepX; x <= diag + stepX; x += stepX) {
        ctx.fillText(fullText, x + rowOffset, y);
      }
      row += 1;
    }
  }
  ctx.restore();
}
