/**
 * 猫爪压图工坊（cat-image-studio）纯离线图像处理引擎
 *
 * 特点：
 * - 100% 本地离线运行，支持浏览器 / WebView OffscreenCanvas Worker 与 Node Canvas 测试适配器
 * - 真 PNG 调色板量化压缩（upng-js MIT，类似 TinyPNG 减重 60~80%）
 * - 跨平台真 WebP 编码（Windows WebView2 走原生 0 开销，macOS WKWebView 自动切换 @jsquash/webp Apache-2.0 WASM）
 * - 二分质量搜索 + 渐进等比缩放实现精准体积目标（如 <= 200KB 政务/简历刚需）
 * - 逐张流式处理 + 及时关闭 ImageBitmap & 归零画布，严防 40 MiB WebView 内存溢出
 */
import UPNG from 'upng-js';
import webpEncFactory from '@jsquash/webp/codec/enc/webp_enc.js';
import { defaultOptions as WEBP_DEFAULT_OPTS } from '@jsquash/webp/meta.js';

export const MAX_SINGLE_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_IMAGE_PIXELS = 80_000_000; // 80 MP
export const MAX_STITCH_EDGE = 16384;
export const MAX_STITCH_PIXELS = 50_000_000;

export const COMPRESS_PRESETS = {
  balanced: {
    id: 'balanced',
    label: '均衡画质',
    jpegQuality: 0.78,
    webpQuality: 0.78,
    pngColors: 192,
    targetBytes: 0,
    maxEdge: 0,
  },
  target200k: {
    id: 'target200k',
    label: '200KB 过审',
    jpegQuality: 0.78,
    webpQuality: 0.78,
    pngColors: 128,
    // Lock safely inside 185~195 KB margin so strict 200KB (200,000 B) upload gates never reject
    targetBytes: 194 * 1024,
    maxEdge: 1800,
  },
  high: {
    id: 'high',
    label: '高保真',
    jpegQuality: 0.88,
    webpQuality: 0.88,
    pngColors: 256,
    targetBytes: 0,
    maxEdge: 0,
  },
  lite: {
    id: 'lite',
    label: '极轻瘦身',
    jpegQuality: 0.60,
    webpQuality: 0.60,
    pngColors: 64,
    targetBytes: 0,
    maxEdge: 1600,
  },
};

export const WATERMARK_PRESETS = [
  { id: 'onboard', label: '仅办理入职', text: '仅供办理入职使用，他用无效' },
  { id: 'rent', label: '仅租房使用', text: '仅供租房核验使用，他用无效' },
  { id: 'idcard', label: '个人证件防盗', text: '仅供办理业务使用，他用无效' },
  { id: 'expense', label: '报销专用', text: '仅供财务报销凭证使用，再次复印无效' },
];

let cachedWebpModule = null;
let cachedNativeWebpSupport = null;

function isWebpBytes(bytes) {
  return (
    bytes &&
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

export function detectImageMime(bytes, fallbackMime = '') {
  if (bytes && bytes.length >= 12) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (isWebpBytes(bytes)) {
      return 'image/webp';
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return 'image/gif';
    }
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
      return 'image/bmp';
    }
  }
  if (fallbackMime && fallbackMime.startsWith('image/')) {
    return fallbackMime.toLowerCase();
  }
  return '';
}

export function formatToMime(format, originalMime) {
  const f = String(format || 'keep').toLowerCase();
  if (f === 'jpeg' || f === 'jpg') return 'image/jpeg';
  if (f === 'webp') return 'image/webp';
  if (f === 'png') return 'image/png';
  if (originalMime === 'image/jpeg' || originalMime === 'image/jpg') return 'image/jpeg';
  if (originalMime === 'image/webp') return 'image/webp';
  return 'image/png';
}

export function mimeToExt(mime) {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/webp') return 'webp';
  return 'png';
}

export function validateImageBytes(bytes, name = 'image') {
  if (!bytes || bytes.byteLength === 0) {
    throw new Error(`「${name}」文件为空，无法处理`);
  }
  if (bytes.byteLength > MAX_SINGLE_IMAGE_BYTES) {
    throw new Error(`「${name}」超过 50 MB 单图安全上限，请先裁小后再试`);
  }
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const mime = detectImageMime(arr);
  if (!mime) {
    throw new Error(`「${name}」已损坏或不是支持的常见图片格式（支持 PNG / JPG / WebP）`);
  }
  return { arr, mime };
}

/**
 * Default browser / WebWorker OffscreenCanvas adapter.
 */
export function createBrowserCanvasAdapter(options = {}) {
  const getWebpWasmBytes = options.getWebpWasmBytes || null;

  async function initWebpWasm() {
    if (cachedWebpModule) return cachedWebpModule;
    let wasmBytes = null;
    if (typeof getWebpWasmBytes === 'function') {
      wasmBytes = await getWebpWasmBytes();
    }
    if (!wasmBytes) {
      throw new Error('当前环境缺少离线 WebP 编码模块');
    }
    const compiled = await WebAssembly.compile(wasmBytes);
    cachedWebpModule = await webpEncFactory({
      noInitialRun: true,
      instantiateWasm(imports, callback) {
        const instance = new WebAssembly.Instance(compiled, imports);
        callback(instance);
        return instance.exports;
      },
    });
    return cachedWebpModule;
  }

  function createSurface(width, height) {
    if (typeof OffscreenCanvas !== 'undefined') {
      return new OffscreenCanvas(width, height);
    }
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      return c;
    }
    throw new Error('当前环境不支持离屏画布渲染');
  }

  function releaseSurface(surface) {
    try {
      surface.width = 0;
      surface.height = 0;
    } catch {
      // ignore
    }
  }

  async function surfaceToBytes(surface, mime, quality) {
    if (typeof surface.convertToBlob === 'function') {
      const blob = await surface.convertToBlob({ type: mime, quality });
      return new Uint8Array(await blob.arrayBuffer());
    }
    return new Promise((resolve, reject) => {
      surface.toBlob(
        async (blob) => {
          if (!blob) {
            reject(new Error('画布导出图片失败'));
            return;
          }
          resolve(new Uint8Array(await blob.arrayBuffer()));
        },
        mime,
        quality,
      );
    });
  }

  async function probeNativeWebp() {
    if (cachedNativeWebpSupport !== null) return cachedNativeWebpSupport;
    const probe = createSurface(2, 2);
    try {
      const ctx = probe.getContext('2d');
      ctx.fillStyle = '#e46835';
      ctx.fillRect(0, 0, 2, 2);
      const bytes = await surfaceToBytes(probe, 'image/webp', 0.8);
      cachedNativeWebpSupport = isWebpBytes(bytes);
    } catch {
      cachedNativeWebpSupport = false;
    } finally {
      releaseSurface(probe);
    }
    return cachedNativeWebpSupport;
  }

  return {
    async decodeImage(bytes, mime) {
      const blob = new Blob([bytes], { type: mime || 'image/png' });
      if (typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(blob);
          return {
            width: bitmap.width,
            height: bitmap.height,
            drawTo(ctx, dx, dy, dw, dh, sx, sy, sw, sh) {
              if (sx !== undefined) {
                ctx.drawImage(bitmap, sx, sy, sw, sh, dx, dy, dw, dh);
              } else {
                ctx.drawImage(bitmap, dx, dy, dw, dh);
              }
            },
            close() {
              try {
                bitmap.close();
              } catch {
                // ignore
              }
            },
          };
        } catch {
          throw new Error('图片解码失败，文件可能已损坏或截断');
        }
      }
      throw new Error('当前环境不支持图片解码');
    },
    createSurface,
    releaseSurface,
    async encodeSurface(surface, mime, opts = {}) {
      const quality = Math.max(0.1, Math.min(1, Number(opts.quality ?? 0.8)));
      if (mime === 'image/png') {
        const ctx = surface.getContext('2d', { willReadFrequently: true });
        const imgData = ctx.getImageData(0, 0, surface.width, surface.height);
        const colors = Math.max(0, Math.min(256, Math.round(Number(opts.pngColors ?? 192))));
        // UPNG.encode expects ArrayBuffer of RGBA pixels; colors=0 means lossless
        const ab = UPNG.encode([imgData.data.buffer], surface.width, surface.height, colors);
        return new Uint8Array(ab);
      }
      if (mime === 'image/webp') {
        const nativeOk = await probeNativeWebp();
        if (nativeOk) {
          const bytes = await surfaceToBytes(surface, 'image/webp', quality);
          if (isWebpBytes(bytes)) return bytes;
        }
        // Fallback to @jsquash/webp WASM (critical for macOS WKWebView!)
        const ctx = surface.getContext('2d', { willReadFrequently: true });
        const imgData = ctx.getImageData(0, 0, surface.width, surface.height);
        const mod = await initWebpWasm();
        const res = mod.encode(imgData.data, surface.width, surface.height, {
          ...WEBP_DEFAULT_OPTS,
          quality: Math.round(quality * 100),
          low_memory: 1,
        });
        if (!res) throw new Error('WebP 编码失败');
        return new Uint8Array(res.buffer, res.byteOffset, res.byteLength).slice();
      }
      return surfaceToBytes(surface, 'image/jpeg', quality);
    },
  };
}

function drawDecodedToSurface(adapter, decoded, width, height, fillBg = null) {
  const surface = adapter.createSurface(width, height);
  const ctx = surface.getContext('2d', { willReadFrequently: true });
  if (fillBg) {
    ctx.fillStyle = fillBg;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }
  ctx.imageSmoothingEnabled = true;
  if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
  decoded.drawTo(ctx, 0, 0, width, height);
  return { surface, ctx };
}

function computeTargetDimensions(origW, origH, maxEdge, scale = 1) {
  let w = Math.max(1, Math.round(origW * scale));
  let h = Math.max(1, Math.round(origH * scale));
  if (maxEdge > 0 && Math.max(w, h) > maxEdge) {
    const ratio = maxEdge / Math.max(w, h);
    w = Math.max(1, Math.round(w * ratio));
    h = Math.max(1, Math.round(h * ratio));
  }
  return { width: w, height: h };
}

/**
 * Compress / convert a single image with optional exact target-byte solver (e.g. <= 200KB).
 */
export async function compressSingleImage(input, options = {}, adapter) {
  const name = input.name || 'image.png';
  const { arr, mime: detectedMime } = validateImageBytes(input.bytes, name);
  const preset = COMPRESS_PRESETS[options.preset] || COMPRESS_PRESETS.balanced;
  const targetMime = formatToMime(options.format || 'keep', detectedMime);
  const fillBg = targetMime === 'image/jpeg' ? (options.matteColor || '#ffffff') : null;
  const targetBytes = Number(options.targetBytes ?? preset.targetBytes ?? 0);
  const maxEdge = Number(options.maxEdge ?? preset.maxEdge ?? 0);
  const keepSmallerOriginal =
    options.keepSmallerOriginal !== false &&
    targetMime === detectedMime &&
    targetBytes <= 0 &&
    maxEdge <= 0;

  const decoded = await adapter.decodeImage(arr, detectedMime);
  try {
    if (decoded.width * decoded.height > MAX_IMAGE_PIXELS) {
      throw new Error(`「${name}」像素过高（${decoded.width}×${decoded.height}），超过安全上限`);
    }

    const baseDims = computeTargetDimensions(decoded.width, decoded.height, maxEdge, 1);
    let bestBytes = null;
    let bestWidth = baseDims.width;
    let bestHeight = baseDims.height;
    let reachedTarget = true;

    if (targetBytes > 0) {
      // Binary search quality (for JPG/WebP) or quantized palette steps (for PNG),
      // then progressively downscale if still over targetBytes.
      reachedTarget = false;
      const scales = [1, 0.85, 0.72, 0.58, 0.45, 0.34];
      outer: for (const scale of scales) {
        const dims = computeTargetDimensions(decoded.width, decoded.height, maxEdge, scale);
        const { surface } = drawDecodedToSurface(adapter, decoded, dims.width, dims.height, fillBg);
        try {
          if (targetMime === 'image/png') {
            const paletteSteps = [192, 128, 64, 32, 16];
            for (const cnum of paletteSteps) {
              const cand = await adapter.encodeSurface(surface, 'image/png', { pngColors: cnum });
              if (!bestBytes || cand.byteLength < bestBytes.byteLength) {
                bestBytes = cand;
                bestWidth = dims.width;
                bestHeight = dims.height;
              }
              if (cand.byteLength <= targetBytes) {
                bestBytes = cand;
                bestWidth = dims.width;
                bestHeight = dims.height;
                reachedTarget = true;
                break outer;
              }
            }
          } else {
            // Binary search quality in [0.22, 0.90] so text stays crisp at the highest fitting quality
            let lo = 0.22;
            let hi = 0.90;
            let passCand = null;
            for (let step = 0; step < 6; step += 1) {
              const mid = (lo + hi) / 2;
              const cand = await adapter.encodeSurface(surface, targetMime, { quality: mid });
              if (!bestBytes || cand.byteLength < bestBytes.byteLength) {
                bestBytes = cand;
                bestWidth = dims.width;
                bestHeight = dims.height;
              }
              if (cand.byteLength <= targetBytes) {
                passCand = cand;
                lo = mid;
              } else {
                hi = mid;
              }
            }
            if (passCand) {
              bestBytes = passCand;
              bestWidth = dims.width;
              bestHeight = dims.height;
              reachedTarget = true;
              break outer;
            }
          }
        } finally {
          adapter.releaseSurface(surface);
        }
      }
    } else {
      const { surface } = drawDecodedToSurface(adapter, decoded, baseDims.width, baseDims.height, fillBg);
      try {
        const quality =
          targetMime === 'image/webp'
            ? Number(options.quality ?? preset.webpQuality)
            : Number(options.quality ?? preset.jpegQuality);
        const pngColors = Number(options.pngColors ?? preset.pngColors);
        bestBytes = await adapter.encodeSurface(surface, targetMime, { quality, pngColors });
      } finally {
        adapter.releaseSurface(surface);
      }
    }

    let keptOriginal = false;
    if (keepSmallerOriginal && bestBytes && bestBytes.byteLength >= arr.byteLength) {
      bestBytes = arr.slice();
      bestWidth = decoded.width;
      bestHeight = decoded.height;
      keptOriginal = true;
    }

    const baseName = name.replace(/\.[^.]+$/, '') || 'image';
    const ext = mimeToExt(targetMime);
    const outFilename = `${baseName}${targetMime !== detectedMime ? '' : '_compressed'}.${ext}`;

    return {
      id: input.id || name,
      originalName: name,
      filename: outFilename,
      originalMime: detectedMime,
      mime: targetMime,
      originalBytes: arr.byteLength,
      outputBytes: bestBytes.byteLength,
      width: bestWidth,
      height: bestHeight,
      keptOriginal,
      reachedTarget,
      targetBytes,
      bytes: bestBytes,
    };
  } finally {
    decoded.close();
  }
}

/**
 * Batch compress/convert images sequentially so RAM stays tiny even for 20+ large photos.
 */
export async function batchCompressImages(inputs, options = {}, adapter, onProgress = () => {}) {
  const results = [];
  const errors = [];
  const total = inputs.length;
  let totalOriginal = 0;
  let totalOutput = 0;

  for (let i = 0; i < total; i += 1) {
    const item = inputs[i];
    onProgress({ done: i, total, currentName: item.name });
    try {
      const res = await compressSingleImage(item, options, adapter);
      results.push(res);
      totalOriginal += res.originalBytes;
      totalOutput += res.outputBytes;
    } catch (err) {
      errors.push({
        id: item.id || item.name,
        name: item.name || `第 ${i + 1} 张`,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  onProgress({ done: total, total, currentName: '' });
  return {
    results,
    errors,
    totalOriginal,
    totalOutput,
    savedBytes: Math.max(0, totalOriginal - totalOutput),
    savedPercent: totalOriginal > 0 ? Math.round(((totalOriginal - totalOutput) / totalOriginal) * 100) : 0,
  };
}

/**
 * Draw diagonal tiled or centered anti-theft watermark on an image surface.
 */
export function drawWatermarkOnContext(ctx, width, height, opts = {}) {
  const rawText = String(opts.text || '仅用于办理 XX 业务，他用无效').trim();
  if (!rawText) return;
  const fullText = opts.appendDate ? `${rawText} · ${opts.dateText || ''}`.trim() : rawText;
  const style = opts.style === 'stamp' ? 'stamp' : 'tiled';
  const tone = opts.tone || 'gray';
  // Compliant anti-obscuring watermark: 22%~25% soft alpha + generous line spacing so ID numbers & faces remain legible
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

export async function watermarkSingleImage(input, options = {}, adapter) {
  const name = input.name || 'image.png';
  const { arr, mime: detectedMime } = validateImageBytes(input.bytes, name);
  const targetMime = formatToMime(options.format || 'keep', detectedMime);
  const fillBg = targetMime === 'image/jpeg' ? '#ffffff' : null;
  const decoded = await adapter.decodeImage(arr, detectedMime);
  try {
    const dims = computeTargetDimensions(decoded.width, decoded.height, Number(options.maxEdge || 0), 1);
    const { surface, ctx } = drawDecodedToSurface(adapter, decoded, dims.width, dims.height, fillBg);
    try {
      drawWatermarkOnContext(ctx, dims.width, dims.height, options);
      const outBytes = await adapter.encodeSurface(surface, targetMime, {
        quality: Number(options.quality ?? 0.88),
        pngColors: Number(options.pngColors ?? 256),
      });
      const baseName = name.replace(/\.[^.]+$/, '') || 'image';
      const ext = mimeToExt(targetMime);
      return {
        id: input.id || name,
        originalName: name,
        filename: `${baseName}_watermark.${ext}`,
        mime: targetMime,
        originalBytes: arr.byteLength,
        outputBytes: outBytes.byteLength,
        width: dims.width,
        height: dims.height,
        bytes: outBytes,
      };
    } finally {
      adapter.releaseSurface(surface);
    }
  } finally {
    decoded.close();
  }
}

/**
 * Stitch multiple images into one vertical or horizontal long image.
 */
export async function stitchImages(inputs, options = {}, adapter, onProgress = () => {}) {
  if (!inputs || inputs.length < 2) {
    throw new Error('请至少放入 2 张图片后再拼接长图');
  }
  const direction = options.direction === 'horizontal' ? 'horizontal' : 'vertical';
  const gap = Math.max(0, Math.min(64, Math.round(Number(options.gap ?? 0))));
  const padding = Math.max(0, Math.min(64, Math.round(Number(options.padding ?? 0))));
  const bg = options.background || '#faf6ef';
  const targetMime = formatToMime(options.format || 'jpeg', 'image/jpeg');

  // Decode metadata sequentially first, keeping only decoded handles or re-decoding cleanly
  const decodedList = [];
  try {
    for (let i = 0; i < inputs.length; i += 1) {
      onProgress({ done: i, total: inputs.length, stage: 'decode' });
      const { arr, mime } = validateImageBytes(inputs[i].bytes, inputs[i].name);
      const dec = await adapter.decodeImage(arr, mime);
      decodedList.push(dec);
    }

    let canvasW = 0;
    let canvasH = 0;
    let drawRects = [];

    if (direction === 'vertical') {
      const refW = Math.min(2048, Math.max(...decodedList.map((d) => d.width)));
      let y = padding;
      for (let i = 0; i < decodedList.length; i += 1) {
        const d = decodedList[i];
        const h = Math.max(1, Math.round((d.height * refW) / d.width));
        drawRects.push({ x: padding, y, w: refW, h });
        y += h + (i < decodedList.length - 1 ? gap : 0);
      }
      canvasW = refW + padding * 2;
      canvasH = y + padding;
    } else {
      const refH = Math.min(2048, Math.max(...decodedList.map((d) => d.height)));
      let x = padding;
      for (let i = 0; i < decodedList.length; i += 1) {
        const d = decodedList[i];
        const w = Math.max(1, Math.round((d.width * refH) / d.height));
        drawRects.push({ x, y: padding, w, h: refH });
        x += w + (i < decodedList.length - 1 ? gap : 0);
      }
      canvasW = x + padding;
      canvasH = refH + padding * 2;
    }

    // Enforce safe canvas limits to prevent WebView OOM / blank 0-byte canvas
    let clampRatio = 1;
    if (canvasW > MAX_STITCH_EDGE) clampRatio = Math.min(clampRatio, MAX_STITCH_EDGE / canvasW);
    if (canvasH > MAX_STITCH_EDGE) clampRatio = Math.min(clampRatio, MAX_STITCH_EDGE / canvasH);
    if (canvasW * canvasH * clampRatio * clampRatio > MAX_STITCH_PIXELS) {
      clampRatio = Math.min(clampRatio, Math.sqrt(MAX_STITCH_PIXELS / (canvasW * canvasH)));
    }
    const downscaled = clampRatio < 0.999;
    if (downscaled) {
      canvasW = Math.max(1, Math.round(canvasW * clampRatio));
      canvasH = Math.max(1, Math.round(canvasH * clampRatio));
      drawRects = drawRects.map((r) => ({
        x: Math.round(r.x * clampRatio),
        y: Math.round(r.y * clampRatio),
        w: Math.max(1, Math.round(r.w * clampRatio)),
        h: Math.max(1, Math.round(r.h * clampRatio)),
      }));
    }

    const surface = adapter.createSurface(canvasW, canvasH);
    try {
      const ctx = surface.getContext('2d');
      if (bg !== 'transparent' || targetMime === 'image/jpeg') {
        ctx.fillStyle = bg === 'transparent' ? '#ffffff' : bg;
        ctx.fillRect(0, 0, canvasW, canvasH);
      }
      ctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
      for (let i = 0; i < decodedList.length; i += 1) {
        const r = drawRects[i];
        decodedList[i].drawTo(ctx, r.x, r.y, r.w, r.h);
      }
      onProgress({ done: inputs.length, total: inputs.length, stage: 'encode' });
      const outBytes = await adapter.encodeSurface(surface, targetMime, {
        quality: Number(options.quality ?? 0.86),
        pngColors: Number(options.pngColors ?? 256),
      });
      const ext = mimeToExt(targetMime);
      return {
        filename: `momoyu-stitch-${direction}.${ext}`,
        mime: targetMime,
        width: canvasW,
        height: canvasH,
        outputBytes: outBytes.byteLength,
        downscaled,
        bytes: outBytes,
      };
    } finally {
      adapter.releaseSurface(surface);
    }
  } finally {
    for (const d of decodedList) d.close();
  }
}

/**
 * Slice a single image into a 3×3 (9-grid) or 2×2 (4-grid) square set.
 */
export async function sliceImageGrid(input, options = {}, adapter) {
  const name = input.name || 'photo.jpg';
  const { arr, mime: detectedMime } = validateImageBytes(input.bytes, name);
  const grid = options.grid === 2 ? 2 : 3;
  const fit = options.fit === 'contain' ? 'contain' : 'cover';
  const targetMime = formatToMime(options.format || 'jpeg', detectedMime);
  const bg = options.background || '#faf6ef';
  const decoded = await adapter.decodeImage(arr, detectedMime);
  try {
    const squareSize =
      fit === 'cover'
        ? Math.min(decoded.width, decoded.height)
        : Math.max(decoded.width, decoded.height);
    const cappedSquare = Math.min(3000, Math.max(grid * 64, squareSize));
    const cellSize = Math.floor(cappedSquare / grid);
    const totalSquare = cellSize * grid;

    // First compose normalized square source
    const master = adapter.createSurface(totalSquare, totalSquare);
    try {
      const mctx = master.getContext('2d');
      mctx.fillStyle = bg;
      mctx.fillRect(0, 0, totalSquare, totalSquare);
      mctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in mctx) mctx.imageSmoothingQuality = 'high';

      if (fit === 'cover') {
        const s = Math.min(decoded.width, decoded.height);
        const sx = Math.floor((decoded.width - s) / 2);
        const sy = Math.floor((decoded.height - s) / 2);
        decoded.drawTo(mctx, 0, 0, totalSquare, totalSquare, sx, sy, s, s);
      } else {
        const scale = Math.min(totalSquare / decoded.width, totalSquare / decoded.height);
        const dw = Math.round(decoded.width * scale);
        const dh = Math.round(decoded.height * scale);
        const dx = Math.floor((totalSquare - dw) / 2);
        const dy = Math.floor((totalSquare - dh) / 2);
        decoded.drawTo(mctx, dx, dy, dw, dh);
      }

      const tiles = [];
      const baseName = name.replace(/\.[^.]+$/, '') || 'grid';
      const ext = mimeToExt(targetMime);
      let idx = 0;

      for (let r = 0; r < grid; r += 1) {
        for (let c = 0; c < grid; c += 1) {
          idx += 1;
          const cell = adapter.createSurface(cellSize, cellSize);
          try {
            const cctx = cell.getContext('2d');
            cctx.drawImage(
              master,
              c * cellSize,
              r * cellSize,
              cellSize,
              cellSize,
              0,
              0,
              cellSize,
              cellSize,
            );
            const bytes = await adapter.encodeSurface(cell, targetMime, {
              quality: Number(options.quality ?? 0.90),
              pngColors: 256,
            });
            tiles.push({
              index: idx,
              row: r,
              col: c,
              filename: `${baseName}_${String(idx).padStart(2, '0')}.${ext}`,
              mime: targetMime,
              width: cellSize,
              height: cellSize,
              outputBytes: bytes.byteLength,
              bytes,
            });
          } finally {
            adapter.releaseSurface(cell);
          }
        }
      }
      return { grid, cellSize, tiles };
    } finally {
      adapter.releaseSurface(master);
    }
  } finally {
    decoded.close();
  }
}

/**
 * Compose 1–2 ID card photos vertically centered onto a standard A4 white sheet (1240×1754),
 * optionally applying a compliant non-obscuring watermark and/or <= 200KB compression.
 */
export async function composeIdCardA4(inputs, options = {}, adapter) {
  if (!inputs || inputs.length === 0) {
    throw new Error('请先放入证件正面和反面照片');
  }
  const picks = inputs.slice(0, 2);
  const decodedList = [];
  try {
    for (const item of picks) {
      const { arr, mime } = validateImageBytes(item.bytes, item.name);
      decodedList.push(await adapter.decodeImage(arr, mime));
    }

    const a4W = 1240;
    const a4H = 1754;
    const surface = adapter.createSurface(a4W, a4H);
    try {
      const ctx = surface.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, a4W, a4H);
      ctx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

      // Standard PRC ID card aspect ratio (~85.6mm × 54mm = 1.585), scaled nicely on A4 with generous print margin
      const slotMaxW = Math.round(a4W * 0.66); // ~818px
      const slotMaxH = Math.round(a4H * 0.34); // ~596px
      const centersY = decodedList.length === 1 ? [a4H * 0.5] : [a4H * 0.30, a4H * 0.70];

      for (let i = 0; i < decodedList.length; i += 1) {
        const d = decodedList[i];
        const scale = Math.min(slotMaxW / d.width, slotMaxH / d.height);
        const dw = Math.max(1, Math.round(d.width * scale));
        const dh = Math.max(1, Math.round(d.height * scale));
        const dx = Math.round((a4W - dw) / 2);
        const dy = Math.round(centersY[i] - dh / 2);
        d.drawTo(ctx, dx, dy, dw, dh);
      }

      if (options.withWatermark) {
        drawWatermarkOnContext(ctx, a4W, a4H, {
          text: options.watermarkText || WATERMARK_PRESETS[0].text,
          style: options.watermarkStyle || 'tiled',
          tone: options.watermarkTone || 'gray',
          opacity: 0.23,
          appendDate: Boolean(options.appendDate),
          dateText: options.dateText || '',
        });
      }

      const targetMime = formatToMime(options.format || 'jpeg', 'image/jpeg');
      let outBytes = await adapter.encodeSurface(surface, targetMime, {
        quality: Number(options.quality ?? 0.86),
        pngColors: 256,
      });

      if (options.limit200k && outBytes.byteLength > 194 * 1024) {
        // Binary search quality down to fit strict 200KB upload gate
        let lo = 0.28;
        let hi = 0.85;
        let best = outBytes;
        for (let step = 0; step < 6; step += 1) {
          const mid = (lo + hi) / 2;
          const cand = await adapter.encodeSurface(surface, 'image/jpeg', { quality: mid });
          if (cand.byteLength <= 194 * 1024) {
            best = cand;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        outBytes = best;
      }

      const ext = mimeToExt(targetMime);
      return {
        filename: `momoyu-证件正反A4.${ext}`,
        mime: targetMime,
        width: a4W,
        height: a4H,
        outputBytes: outBytes.byteLength,
        downscaled: false,
        bytes: outBytes,
      };
    } finally {
      adapter.releaseSurface(surface);
    }
  } finally {
    for (const d of decodedList) d.close();
  }
}
