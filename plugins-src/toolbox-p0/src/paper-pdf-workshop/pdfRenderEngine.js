/**
 * 暖纸 PDF 小作坊 — 离线 PDF 渲染与缩略图引擎（基于 pdfjs-dist 4.10.38 legacy Apache-2.0）
 *
 * 特点：
 * - 懒加载同目录的 pdf.min.mjs 与 pdf.worker.min.mjs（0 外网请求、不打开 PDF 渲染不占内存）
 * - 支持多页 PDF 渐进缩略图渲染（逐页让出帧率 + 立即 page.cleanup() 释放显存）
 * - 支持 PDF 逐页转高清图片 与 一键拼成长图（含最大画布尺寸防爆保护）
 * - 生成高清晰透明中文斜角水印 PNG（无需 10MB 中文字体即可给任意 PDF 加中文防盗水印）
 */
import { drawWatermarkOnContext } from '../cat-image-studio/imageUiHelpers.js';

export const MAX_PDF_TO_IMAGE_PAGES = 50;
export const MAX_LONG_IMAGE_HEIGHT = 16000;
export const MAX_LONG_IMAGE_PIXELS = 42_000_000;

let pdfjsLibPromise = null;

async function loadPdfJs(baseUrl) {
  if (pdfjsLibPromise) return pdfjsLibPromise;
  pdfjsLibPromise = (async () => {
    const hasDirectPluginDir =
      typeof import.meta !== 'undefined' &&
      import.meta.url &&
      /\/plugins(?:-src)?\/paper-pdf-workshop\//.test(import.meta.url);
    const resolvedBase =
      baseUrl ||
      (hasDirectPluginDir
        ? new URL('./', import.meta.url).href
        : typeof window !== 'undefined' && window.location?.origin
          ? new URL('/plugins/paper-pdf-workshop/', window.location.origin).href
          : '/plugins/paper-pdf-workshop/');
    const libUrl = new URL('./pdf.min.mjs', resolvedBase).href;
    const workerUrl = new URL('./pdf.worker.min.mjs', resolvedBase).href;
    const cMapUrl = new URL('./cmaps/', resolvedBase).href;

    const pdfjs = await import(/* @vite-ignore */ libUrl);
    if (pdfjs.GlobalWorkerOptions) {
      try {
        const resp = await fetch(workerUrl);
        if (resp.ok) {
          const code = await resp.text();
          pdfjs.GlobalWorkerOptions.workerSrc = URL.createObjectURL(
            new Blob([code], { type: 'text/javascript' }),
          );
        } else {
          pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        }
      } catch {
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      }
    }
    return { pdfjs, cMapUrl };
  })().catch((err) => {
    pdfjsLibPromise = null;
    throw err;
  });
  return pdfjsLibPromise;
}

function yieldFrame() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('页面渲染导出图片失败'))),
      mime,
      quality,
    );
  });
}

/**
 * Generate a crisp transparent PNG containing diagonal tiled or centered Chinese watermark.
 */
export async function generateChineseWatermarkPng(options = {}) {
  const width = Number(options.width || 794);
  const height = Number(options.height || 1123);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建水印画布');
  ctx.clearRect(0, 0, width, height);
  drawWatermarkOnContext(ctx, width, height, {
    text: options.text || '仅用于办理 XX 业务，他用无效',
    style: options.style || 'tiled',
    tone: options.tone || 'gray',
    opacity: options.opacity ?? 0.24,
    angle: options.angle ?? -28,
    density: options.density || 'normal',
    appendDate: Boolean(options.appendDate),
    dateText: options.dateText || '',
  });
  const blob = await canvasToBlob(canvas, 'image/png', 1);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  canvas.width = 0;
  canvas.height = 0;
  return bytes;
}

/**
 * Progressively render small thumbnails (dataURL) for every page in a PDF without freezing UI.
 * Returns a cancel function so leaving the view stops rendering & destroys pdfjs worker state immediately.
 */
export function renderPdfThumbnailsProgressive(pdfBytes, opts = {}, onThumb = () => {}) {
  let cancelled = false;
  let activeTask = null;

  const donePromise = (async () => {
    const { pdfjs, cMapUrl } = await loadPdfJs(opts.baseUrl);
    if (cancelled) return;
    // Clone bytes so pdf.js worker transfer never detaches our stored document buffer!
    const dataCopy = new Uint8Array(pdfBytes);
    activeTask = pdfjs.getDocument({
      data: dataCopy,
      cMapUrl,
      cMapPacked: true,
      isEvalSupported: false,
      disableFontFace: false,
    });
    const pdfDoc = await activeTask.promise;
    try {
      const total = pdfDoc.numPages;
      const maxWidth = Number(opts.maxWidth || 168);
      for (let pageNum = 1; pageNum <= total; pageNum += 1) {
        if (cancelled) break;
        const page = await pdfDoc.getPage(pageNum);
        try {
          const baseVp = page.getViewport({ scale: 1 });
          const scale = Math.min(0.95, Math.max(0.22, maxWidth / Math.max(1, baseVp.width)));
          const vp = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (!cancelled) {
            const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
            onThumb({ pageIndex: pageNum - 1, dataUrl, width: canvas.width, height: canvas.height });
          }
          canvas.width = 0;
          canvas.height = 0;
        } finally {
          page.cleanup();
        }
        await yieldFrame();
      }
    } finally {
      await pdfDoc.destroy();
    }
  })().catch(() => {
    // Thumbnail failure is non-fatal (skeleton card with page number remains usable)
  });

  return {
    cancel() {
      cancelled = true;
      if (activeTask) {
        try {
          void activeTask.destroy();
        } catch {
          // ignore
        }
      }
    },
    promise: donePromise,
  };
}

/**
 * Render selected PDF pages offline to individual JPG/PNG images OR one stitched vertical long image.
 */
export async function renderPdfToImagesOffline(pdfBytes, name, options = {}, onProgress = () => {}) {
  const { pdfjs, cMapUrl } = await loadPdfJs(options.baseUrl);
  const dataCopy = new Uint8Array(pdfBytes);
  const loadingTask = pdfjs.getDocument({
    data: dataCopy,
    cMapUrl,
    cMapPacked: true,
    isEvalSupported: false,
  });

  let pdfDoc;
  try {
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    const raw = err instanceof Error ? `${err.name || ''} ${err.message || ''}` : String(err);
    if (/password|encrypt/i.test(raw)) {
      throw new Error(`「${name}」有密码保护，小猫暂时打不开它（请先解除密码后再试）`);
    }
    throw new Error(`「${name}」文件已损坏或无法渲染，小猫暂时打不开它`);
  }

  try {
    const total = pdfDoc.numPages;
    const pageIndices =
      Array.isArray(options.pageIndices) && options.pageIndices.length > 0
        ? options.pageIndices
        : Array.from({ length: total }, (_, i) => i);

    if (pageIndices.length > MAX_PDF_TO_IMAGE_PAGES) {
      throw new Error(
        `一次最多导出 ${MAX_PDF_TO_IMAGE_PAGES} 页图片（当前 ${pageIndices.length} 页），建议用页码范围分批导出`,
      );
    }

    const scale = Math.max(1, Math.min(3, Number(options.scale ?? 1.85)));
    const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
    const ext = mime === 'image/png' ? 'png' : 'jpg';
    const quality = Number(options.quality ?? 0.88);
    const baseName = String(name || 'document').replace(/\.pdf$/i, '') || 'document';
    const mode = options.mode === 'long' ? 'long' : 'pages';

    if (mode === 'pages') {
      const outputs = [];
      for (let i = 0; i < pageIndices.length; i += 1) {
        const pIdx = pageIndices[i];
        onProgress({ done: i, total: pageIndices.length });
        const page = await pdfDoc.getPage(pIdx + 1);
        try {
          const vp = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          const blob = await canvasToBlob(canvas, mime, quality);
          const bytes = new Uint8Array(await blob.arrayBuffer());
          outputs.push({
            filename: `${baseName}_第${String(pIdx + 1).padStart(2, '0')}页.${ext}`,
            mime,
            width: canvas.width,
            height: canvas.height,
            outputBytes: bytes.byteLength,
            bytes,
          });
          canvas.width = 0;
          canvas.height = 0;
        } finally {
          page.cleanup();
        }
        await yieldFrame();
      }
      onProgress({ done: pageIndices.length, total: pageIndices.length });
      return { mode: 'pages', outputs };
    }

    // Long vertical image mode: measure page heights first to clamp scale safely
    const gap = Math.max(0, Math.min(32, Number(options.gap ?? 12)));
    const dims = [];
    for (const pIdx of pageIndices) {
      const page = await pdfDoc.getPage(pIdx + 1);
      const vp = page.getViewport({ scale });
      dims.push({ width: Math.round(vp.width), height: Math.round(vp.height) });
      page.cleanup();
    }

    let maxW = Math.max(...dims.map((d) => d.width));
    let totalH = dims.reduce((sum, d) => sum + d.height, 0) + gap * Math.max(0, dims.length - 1);
    let clamp = 1;
    if (totalH > MAX_LONG_IMAGE_HEIGHT) clamp = Math.min(clamp, MAX_LONG_IMAGE_HEIGHT / totalH);
    if (maxW * totalH * clamp * clamp > MAX_LONG_IMAGE_PIXELS) {
      clamp = Math.min(clamp, Math.sqrt(MAX_LONG_IMAGE_PIXELS / (maxW * totalH)));
    }
    const finalScale = scale * clamp;
    const canvasW = Math.max(1, Math.round(maxW * clamp));
    const finalGap = Math.round(gap * clamp);
    const scaledHeights = dims.map((d) => Math.max(1, Math.round(d.height * clamp)));
    const canvasH = scaledHeights.reduce((s, h) => s + h, 0) + finalGap * Math.max(0, dims.length - 1);

    const master = document.createElement('canvas');
    master.width = canvasW;
    master.height = canvasH;
    const mctx = master.getContext('2d');
    mctx.fillStyle = '#faf6ef';
    mctx.fillRect(0, 0, canvasW, canvasH);

    let y = 0;
    for (let i = 0; i < pageIndices.length; i += 1) {
      const pIdx = pageIndices[i];
      onProgress({ done: i, total: pageIndices.length });
      const page = await pdfDoc.getPage(pIdx + 1);
      try {
        const vp = page.getViewport({ scale: finalScale });
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = Math.max(1, Math.round(vp.width));
        pageCanvas.height = Math.max(1, Math.round(vp.height));
        const pctx = pageCanvas.getContext('2d');
        pctx.fillStyle = '#ffffff';
        pctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        await page.render({ canvasContext: pctx, viewport: vp }).promise;
        const dx = Math.floor((canvasW - pageCanvas.width) / 2);
        mctx.drawImage(pageCanvas, dx, y);
        y += pageCanvas.height + finalGap;
        pageCanvas.width = 0;
        pageCanvas.height = 0;
      } finally {
        page.cleanup();
      }
      await yieldFrame();
    }

    onProgress({ done: pageIndices.length, total: pageIndices.length });
    const blob = await canvasToBlob(master, mime, quality);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const outW = master.width;
    const outH = master.height;
    master.width = 0;
    master.height = 0;

    return {
      mode: 'long',
      downscaled: clamp < 0.999,
      outputs: [
        {
          filename: `${baseName}_长图_${pageIndices.length}页.${ext}`,
          mime,
          width: outW,
          height: outH,
          outputBytes: bytes.byteLength,
          bytes,
        },
      ],
    };
  } finally {
    await pdfDoc.destroy();
  }
}
