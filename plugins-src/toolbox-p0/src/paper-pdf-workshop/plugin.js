/**
 * 摸摸鱼百宝箱 Layer C 插件：暖纸 PDF 小作坊（paper-pdf-workshop）
 * 对齐 docs/toolbox-p0-design-spec.md：
 * - 4 模式单栏暖纸：合PDF / 拆页 / 图转PDF / 转图·水印（严禁任何 PDF 转 Word 入口）
 * - 3 列暖纸缩略页网格（骨架渐进渲染 + HTML5 跨文档拖拽排序 + 悬停微钮 ← → ↻ ×）
 * - pdf-lib 全部运算走独立 Web Worker，pdf.js 渲染走独立 Worker，0 阻塞主猫动画
 * - 中文防盗水印通过透明高清晰 PNG 叠层实现，0 体积中文字体负担且保留原 PDF 文本可选
 * - 收起/返回/清空即时销毁 Worker 与缩略图任务并清零内存缓存
 */
import {
  PDF_WATERMARK_PRESETS,
  classifyPdfError,
  parsePageRangeExpression,
} from './pdfUiHelpers.js';
import {
  generateChineseWatermarkPng,
  renderPdfThumbnailsProgressive,
  renderPdfToImagesOffline,
} from './pdfRenderEngine.js';
import { detectImageMime, drawWatermarkOnContext } from '../cat-image-studio/imageUiHelpers.js';
import {
  escHtml,
  formatFileSize,
  saveOutputs,
  setPanelPinnedBestEffort,
  todayStamp,
  triggerFileDownload,
} from '../shared/download.js';
import { LazyWorkerClient } from '../shared/workerRunner.js';
import { LOCK_SVG_11, PDF_DROP_SVG, injectToolboxStyles } from '../shared/toolboxStyles.js';

const INLINED_PDF_WORKER_SOURCE =
  typeof __MOMOYU_PDF_WORKER_SRC__ !== 'undefined' ? __MOMOYU_PDF_WORKER_SRC__ : '';

const pdfWorker = new LazyWorkerClient(() => INLINED_PDF_WORKER_SOURCE, null);

const SOURCE_DOT_VARS = [
  'var(--cp-accent)',
  'var(--cp-green)',
  'var(--cp-gold)',
  'var(--cp-red)',
  'var(--cp-ink-2)',
];

let seqId = 0;
let activeThumbCancels = [];
let pdfNetListener = null;

function isPdfOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function unbindPdfNetListener() {
  if (pdfNetListener && typeof window !== 'undefined') {
    window.removeEventListener('online', pdfNetListener);
    window.removeEventListener('offline', pdfNetListener);
    pdfNetListener = null;
  }
}

function syncPdfTrustBadgeDom() {
  const txt = document.getElementById('tbx-pdf-trust-text');
  if (txt) {
    txt.textContent = isPdfOffline() ? '已断网 · 照常可用' : '纯本地 · 零上传';
  }
}

const ws = {
  mode: 'merge', // 'merge' | 'split' | 'img2pdf' | 'export'
  busy: false,
  progressText: '',
  progressPct: 0,
  errorBanner: '',
  // PDF workspace (shared by merge / split / export)
  docs: [], // Array<{ id, name, size, bytes: Uint8Array, pageCount, colorVar, thumbs: Map<number, string> }>
  pages: [], // Array<{ uid, docId, pageIndex, selected: boolean, rotateDelta: number }>
  mergeViewMode: 'pages', // 'pages' | 'files'
  mergeLayout: 'normal', // 'normal' | 'nup2' | 'nup4'
  splitRangeText: '',
  // Images-to-PDF workspace
  images: [], // Array<{ id, name, mime, size, bytes: Uint8Array, previewUrl: string }>
  imgPageMode: 'a4-portrait', // 'a4-portrait' | 'id-card-a4' | 'fit-image'
  // Export / Watermark mode
  exportTab: 'toImage', // 'toImage' | 'watermark'
  toImageMode: 'long', // 'long' | 'pages'
  toImageRange: '',
  wmPresetId: 'internal',
  wmText: PDF_WATERMARK_PRESETS[0].text,
  wmStyle: 'tiled', // 'tiled' | 'stamp'
  wmTone: 'gray', // 'gray' | 'red'
  wmAppendDate: false,
  dragSrcIndex: -1,
};

function cancelAllThumbs() {
  for (const cancel of activeThumbCancels) {
    try {
      cancel();
    } catch {
      // ignore
    }
  }
  activeThumbCancels = [];
}

function revokeImageUrls() {
  for (const img of ws.images) {
    if (img.previewUrl) {
      try {
        URL.revokeObjectURL(img.previewUrl);
      } catch {
        // ignore
      }
    }
  }
}

function clearPdfWorkspace(terminateWorker = false) {
  cancelAllThumbs();
  ws.docs = [];
  ws.pages = [];
  ws.splitRangeText = '';
  ws.toImageRange = '';
  ws.errorBanner = '';
  if (terminateWorker) pdfWorker.dispose();
}

function clearImagesWorkspace() {
  revokeImageUrls();
  ws.images = [];
  ws.errorBanner = '';
}

function clearAllWorkspaces(terminateWorker = false) {
  clearPdfWorkspace(terminateWorker);
  clearImagesWorkspace();
  ws.busy = false;
  ws.progressText = '';
  ws.progressPct = 0;
}

function rebuildPagesFromDocs() {
  const next = [];
  for (const doc of ws.docs) {
    for (let p = 0; p < doc.pageCount; p += 1) {
      next.push({
        uid: `${doc.id}-p${p}`,
        docId: doc.id,
        pageIndex: p,
        selected: true,
        rotateDelta: 0,
      });
    }
  }
  ws.pages = next;
}

function startThumbnailsForDoc(doc, host) {
  const handle = renderPdfThumbnailsProgressive(
    doc.bytes,
    { maxWidth: 280 },
    ({ pageIndex, dataUrl }) => {
      doc.thumbs.set(pageIndex, dataUrl);
      // Fast surgical DOM patch so progressive thumbnails never re-layout or flicker!
      const imgs = document.querySelectorAll(
        `[data-pdf-thumb="${doc.id}:${pageIndex}"]`,
      );
      imgs.forEach((slot) => {
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = `第 ${pageIndex + 1} 页`;
        const rot = Number(slot.getAttribute('data-rot') || 0);
        if (rot) img.style.transform = `rotate(${rot}deg)`;
        slot.replaceChildren(img);
      });
      if (ws.mode === 'export' && ws.exportTab === 'watermark' && pageIndex === 0 && ws.docs[0]?.id === doc.id) {
        const wmCanvas = document.getElementById('tbx-pdf-wm-preview');
        if (wmCanvas) void paintPdfWatermarkPreview(wmCanvas);
      }
    },
  );
  activeThumbCancels.push(handle.cancel);
  void handle.promise.then(() => {
    if (ws.mode === 'export' && ws.exportTab === 'watermark') {
      const wmCanvas = document.getElementById('tbx-pdf-wm-preview');
      if (wmCanvas) void paintPdfWatermarkPreview(wmCanvas);
    }
  });
}

async function ingestPdfFiles(fileList, host) {
  const list = Array.from(fileList || []);
  if (list.length === 0) return;
  ws.errorBanner = '';

  // Single-document modes replace previous document cleanly
  const singleDocMode = ws.mode === 'split' || ws.mode === 'export';
  const filesToRead = singleDocMode ? [list[0]] : list;
  if (singleDocMode && ws.docs.length > 0) {
    clearPdfWorkspace(false);
  }

  let addedCount = 0;
  const errors = [];

  for (const file of filesToRead) {
    try {
      const ab = await file.arrayBuffer();
      const bytes = new Uint8Array(ab);
      const inspectBytes = bytes.slice();
      const info = await pdfWorker.run(
        'inspect',
        { bytes: inspectBytes, name: file.name || 'document.pdf' },
        { transfer: [inspectBytes.buffer] },
      );
      const docId = `pdf-${++seqId}`;
      const colorVar = SOURCE_DOT_VARS[ws.docs.length % SOURCE_DOT_VARS.length];
      const docRecord = {
        id: docId,
        name: file.name || `文档_${seqId}.pdf`,
        size: bytes.byteLength,
        bytes,
        pageCount: info.pageCount,
        colorVar,
        thumbs: new Map(),
      };
      ws.docs.push(docRecord);
      for (let p = 0; p < info.pageCount; p += 1) {
        ws.pages.push({
          uid: `${docId}-p${p}`,
          docId,
          pageIndex: p,
          selected: true,
          rotateDelta: 0,
        });
      }
      startThumbnailsForDoc(docRecord, host);
      addedCount += 1;
    } catch (err) {
      errors.push(classifyPdfError(err, file.name || '这份 PDF'));
    }
  }

  if (addedCount > 0) {
    host.pet.playSound('boop');
  }
  if (errors.length > 0) {
    ws.errorBanner = errors[0];
    host.pet.showToast(errors[0], true);
  }
  host.ui.requestRerender();
}

async function convertWebpToPngBytes(bytes) {
  const bm = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bm.width;
    canvas.height = bm.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bm, 0, 0);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('WebP 转换失败'))), 'image/png');
    });
    const out = new Uint8Array(await blob.arrayBuffer());
    canvas.width = 0;
    canvas.height = 0;
    return out;
  } finally {
    bm.close();
  }
}

async function ingestImageFiles(fileList, host) {
  const list = Array.from(fileList || []);
  if (list.length === 0) return;
  ws.errorBanner = '';
  let added = 0;
  const skipped = [];

  for (const file of list) {
    try {
      const ab = await file.arrayBuffer();
      const rawBytes = new Uint8Array(ab);
      const mime = detectImageMime(rawBytes, file.type);
      if (!mime) {
        skipped.push(file.name);
        continue;
      }
      const embedBytes = mime === 'image/webp' ? await convertWebpToPngBytes(rawBytes) : rawBytes;
      const embedMime = mime === 'image/webp' ? 'image/png' : mime;
      const previewUrl = URL.createObjectURL(new Blob([embedBytes], { type: embedMime }));
      ws.images.push({
        id: `pimg-${++seqId}`,
        name: file.name || `图片_${seqId}`,
        mime: embedMime,
        size: embedBytes.byteLength,
        bytes: embedBytes,
        previewUrl,
      });
      added += 1;
    } catch {
      skipped.push(file.name || '图片');
    }
  }
  if (added > 0) host.pet.playSound('boop');
  if (skipped.length > 0) {
    ws.errorBanner = `已跳过 ${skipped.length} 张不支持或已损坏的图片`;
  }
  host.ui.requestRerender();
}

function updateProgressInline() {
  const lbl = document.getElementById('tbx-pdf-busy-label');
  if (lbl && ws.progressText) lbl.textContent = ws.progressText;
  const bar = document.getElementById('tbx-pdf-busy-fill');
  if (bar) bar.style.width = `${ws.progressPct}%`;
}

async function runMergeExport(host) {
  const selectedPages = ws.pages.filter((p) => p.selected);
  if (ws.busy || selectedPages.length === 0) {
    if (selectedPages.length === 0) host.pet.showToast('请至少勾选 1 页再合并导出', true);
    return;
  }
  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 10;
  ws.progressText = '小猫正在装订 PDF…';
  host.ui.requestRerender();

  try {
    const usedDocIds = new Set(selectedPages.map((p) => p.docId));
    const docsPayload = ws.docs
      .filter((d) => usedDocIds.has(d.id))
      .map((d) => ({ id: d.id, name: d.name, bytes: d.bytes.slice() }));
    const transfer = docsPayload.map((d) => d.bytes.buffer);
    const pagePlan = selectedPages.map((p) => ({
      docId: p.docId,
      pageIndex: p.pageIndex,
      rotateDelta: p.rotateDelta,
    }));

    const isNUp = ws.mergeLayout === 'nup2' || ws.mergeLayout === 'nup4';
    const nUp = ws.mergeLayout === 'nup4' ? 4 : 2;
    const res = await pdfWorker.run(
      isNUp ? 'mergeNUp' : 'merge',
      isNUp ? { docs: docsPayload, pagePlan, nUp } : { docs: docsPayload, pagePlan },
      {
        transfer,
        onProgress(p) {
          const total = Math.max(1, p.total || 1);
          ws.progressPct = Math.round(((p.done || 0) / total) * 90);
          ws.progressText = isNUp
            ? `小猫正在排发票 ${nUp}合1（第 ${Math.min(total, (p.done || 0) + 1)}/${total} 份）…`
            : `小猫正在装订第 ${Math.min(total, (p.done || 0) + 1)}/${total} 份…`;
          updateProgressInline();
        },
      },
    );
    triggerFileDownload(new Blob([res.bytes], { type: res.mime }), res.filename);
    host.pet.playSound('unlock');
    host.pet.showToast(
      isNUp
        ? `发票 ${nUp}合1 报销单已生成（共 ${res.pageCount} 张 A4，自带虚线裁切线）`
        : `已导出合并 PDF（共 ${res.pageCount} 页 · ${formatFileSize(res.outputBytes)}）`,
    );
  } catch (err) {
    ws.errorBanner = err instanceof Error ? err.message : String(err);
    host.pet.showToast(ws.errorBanner, true);
  } finally {
    ws.busy = false;
    ws.progressText = '';
    ws.progressPct = 0;
    host.ui.requestRerender();
  }
}

async function runSplitExtract(host, separateAll = false) {
  const doc = ws.docs[0];
  if (ws.busy || !doc) return;
  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 15;
  ws.progressText = separateAll ? '小猫正在逐页拆出 PDF…' : '小猫正在提取选中页…';
  host.ui.requestRerender();

  try {
    if (separateAll) {
      const bytesCopy = doc.bytes.slice();
      const chunks = await pdfWorker.run(
        'splitChunks',
        { bytes: bytesCopy, name: doc.name, chunkSize: 1 },
        {
          transfer: [bytesCopy.buffer],
          onProgress(p) {
            const total = Math.max(1, p.total || 1);
            ws.progressPct = Math.round(((p.done || 0) / total) * 92);
            ws.progressText = `正在拆出第 ${Math.min(total, (p.done || 0) + 1)}/${total} 页…`;
            updateProgressInline();
          },
        },
      );
      const saved = await saveOutputs(
        chunks.map((c) => ({ filename: c.filename, mime: c.mime, bytes: c.bytes })),
        'momoyu-pdf-split',
      );
      host.pet.playSound('unlock');
      host.pet.showToast(
        saved.mode === 'zip'
          ? `已将 ${saved.count} 页分别拆出并打包（${saved.filename}）`
          : `已保存 ${saved.filename}`,
      );
    } else {
      const chosen = ws.pages.filter((p) => p.docId === doc.id && p.selected);
      if (chosen.length === 0) {
        throw new Error('请至少勾选 1 页再提取');
      }
      const rotations = {};
      for (const c of chosen) {
        if (c.rotateDelta) rotations[c.pageIndex] = c.rotateDelta;
      }
      const bytesCopy = doc.bytes.slice();
      const res = await pdfWorker.run(
        'splitExtract',
        {
          bytes: bytesCopy,
          name: doc.name,
          pageIndices: chosen.map((c) => c.pageIndex),
          rotations,
        },
        { transfer: [bytesCopy.buffer] },
      );
      triggerFileDownload(new Blob([res.bytes], { type: res.mime }), res.filename);
      host.pet.playSound('unlock');
      host.pet.showToast(`已提取 ${res.pageCount} 页并保存（${res.filename}）`);
    }
  } catch (err) {
    ws.errorBanner = err instanceof Error ? err.message : String(err);
    host.pet.showToast(ws.errorBanner, true);
  } finally {
    ws.busy = false;
    ws.progressText = '';
    ws.progressPct = 0;
    host.ui.requestRerender();
  }
}

async function runImagesToPdfExport(host) {
  if (ws.busy || ws.images.length === 0) return;
  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 15;
  ws.progressText = '小猫正在将图片装订成 PDF…';
  host.ui.requestRerender();

  try {
    const payloadImages = ws.images.map((img) => ({
      name: img.name,
      mime: img.mime,
      bytes: img.bytes.slice(),
    }));
    const transfer = payloadImages.map((x) => x.bytes.buffer);
    const res = await pdfWorker.run(
      'imagesToPdf',
      {
        images: payloadImages,
        options: { pageMode: ws.imgPageMode },
      },
      {
        transfer,
        onProgress(p) {
          const total = Math.max(1, p.total || 1);
          ws.progressPct = Math.round(((p.done || 0) / total) * 90);
          ws.progressText = `正在放入第 ${Math.min(total, (p.done || 0) + 1)}/${total} 张…`;
          updateProgressInline();
        },
      },
    );
    triggerFileDownload(new Blob([res.bytes], { type: res.mime }), res.filename);
    host.pet.playSound('unlock');
    host.pet.showToast(`已合成 PDF（共 ${res.pageCount} 页 · ${formatFileSize(res.outputBytes)}）`);
  } catch (err) {
    ws.errorBanner = err instanceof Error ? err.message : String(err);
    host.pet.showToast(ws.errorBanner, true);
  } finally {
    ws.busy = false;
    ws.progressText = '';
    ws.progressPct = 0;
    host.ui.requestRerender();
  }
}

async function runPdfToImageExport(host, modeOverride) {
  const doc = ws.docs[0];
  if (ws.busy || !doc) return;
  const exportMode = modeOverride || ws.toImageMode;
  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 8;
  ws.progressText = exportMode === 'long' ? '小猫正在拼高清长图…' : '小猫正在逐页转图片…';
  host.ui.requestRerender();

  try {
    let pageIndices = null;
    if (ws.toImageRange.trim()) {
      pageIndices = parsePageRangeExpression(ws.toImageRange, doc.pageCount);
    }
    const res = await renderPdfToImagesOffline(
      doc.bytes,
      doc.name,
      {
        mode: exportMode,
        pageIndices,
        scale: exportMode === 'long' ? 1.75 : 2.0,
        format: 'jpeg',
        quality: 0.88,
      },
      (p) => {
        const total = Math.max(1, p.total || 1);
        ws.progressPct = Math.round(((p.done || 0) / total) * 95);
        ws.progressText = `小猫正在渲染第 ${Math.min(total, (p.done || 0) + 1)}/${total} 页…`;
        updateProgressInline();
      },
    );
    const saved = await saveOutputs(res.outputs, 'momoyu-pdf-images');
    host.pet.playSound('unlock');
    host.pet.showToast(
      saved.mode === 'zip'
        ? `已打包保存 ${saved.count} 页图片（${saved.filename}）`
        : `已保存 ${saved.filename}`,
    );
  } catch (err) {
    ws.errorBanner = err instanceof Error ? err.message : String(err);
    host.pet.showToast(ws.errorBanner, true);
  } finally {
    ws.busy = false;
    ws.progressText = '';
    ws.progressPct = 0;
    host.ui.requestRerender();
  }
}

async function runPdfWatermarkExport(host) {
  const doc = ws.docs[0];
  if (ws.busy || !doc) return;
  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 15;
  ws.progressText = '小猫正在给每页盖防盗水印…';
  host.ui.requestRerender();

  try {
    const wmPngBytes = await generateChineseWatermarkPng({
      text: ws.wmText.trim() || PDF_WATERMARK_PRESETS[0].text,
      style: ws.wmStyle,
      tone: ws.wmTone,
      opacity: ws.wmStyle === 'stamp' ? 0.34 : 0.24,
      appendDate: ws.wmAppendDate,
      dateText: todayStamp(),
    });
    const docCopy = doc.bytes.slice();
    const res = await pdfWorker.run(
      'watermark',
      {
        bytes: docCopy,
        name: doc.name,
        watermarkPngBytes: wmPngBytes,
        options: { opacity: 1 },
      },
      {
        transfer: [docCopy.buffer, wmPngBytes.buffer],
        onProgress(p) {
          const total = Math.max(1, p.total || 1);
          ws.progressPct = Math.round(((p.done || 0) / total) * 92);
          ws.progressText = `正在处理第 ${Math.min(total, (p.done || 0) + 1)}/${total} 页…`;
          updateProgressInline();
        },
      },
    );
    triggerFileDownload(new Blob([res.bytes], { type: res.mime }), res.filename);
    host.pet.playSound('unlock');
    host.pet.showToast(`水印 PDF 已生成（共 ${res.pageCount} 页 · ${formatFileSize(res.outputBytes)}）`);
  } catch (err) {
    ws.errorBanner = err instanceof Error ? err.message : String(err);
    host.pet.showToast(ws.errorBanner, true);
  } finally {
    ws.busy = false;
    ws.progressText = '';
    ws.progressPct = 0;
    host.ui.requestRerender();
  }
}

async function paintPdfWatermarkPreview(canvas) {
  if (!canvas || ws.docs.length === 0) return;
  const doc = ws.docs[0];
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const firstThumb = doc.thumbs.get(0);
  if (firstThumb) {
    await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxH = 126;
        const scale = Math.min(256 / img.width, maxH / img.height, 1.2);
        canvas.width = Math.max(80, Math.round(img.width * scale * 2));
        canvas.height = Math.max(100, Math.round(img.height * scale * 2));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        drawWatermarkOnContext(ctx, canvas.width, canvas.height, {
          text: ws.wmText.trim() || PDF_WATERMARK_PRESETS[0].text,
          style: ws.wmStyle,
          tone: ws.wmTone,
          appendDate: ws.wmAppendDate,
          dateText: todayStamp(),
        });
        resolve();
      };
      img.onerror = () => resolve();
      img.src = firstThumb;
    });
  } else {
    canvas.width = 126;
    canvas.height = 166;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 126, 166);
    ctx.fillStyle = '#e7dfd4';
    ctx.fillRect(14, 18, 68, 7);
    ctx.fillRect(14, 34, 96, 5);
    ctx.fillRect(14, 46, 86, 5);
    ctx.fillRect(14, 58, 92, 5);
    drawWatermarkOnContext(ctx, 126, 166, {
      text: ws.wmText.trim() || PDF_WATERMARK_PRESETS[0].text,
      style: ws.wmStyle,
      tone: ws.wmTone,
      appendDate: ws.wmAppendDate,
      dateText: todayStamp(),
    });
  }
}

function renderEmptyDropzone() {
  const cfg = {
    merge: {
      title: '把多份 PDF 拖给小猫，或点这里选文件',
      sub: '离线合并调序、删页与旋转，合同发票绝不上传云端',
    },
    split: {
      title: '拖入 1 份 PDF，点选页面快速拆出',
      sub: '支持可视化点选缩略页、奇偶页或输入页码范围提取',
    },
    img2pdf: {
      title: '把多张图片拖给小猫，一键合成 PDF',
      sub: '支持 JPG / PNG / WebP，适合报销发票与长截屏装订',
    },
    export: {
      title: '拖入 1 份 PDF，转长图或盖防盗水印',
      sub: '纯离线导出高清长图、逐页存图，或盖中文防盗水印',
    },
  }[ws.mode];

  return `
    <div class="tbx-dropzone" id="tbx-pdf-dropzone" role="button" tabindex="0">
      ${PDF_DROP_SVG}
      <div class="tbx-drop-title" id="tbx-pdf-drop-title">${cfg.title}</div>
      <div class="tbx-drop-sub">${cfg.sub}</div>
    </div>`;
}

function renderPdfThumbGrid(isSplitMode) {
  const docMap = new Map(ws.docs.map((d) => [d.id, d]));
  return `
    <div class="tbx-page-grid" id="tbx-pdf-grid">
      ${ws.pages
        .map((page, idx) => {
          const doc = docMap.get(page.docId);
          const thumb = doc?.thumbs.get(page.pageIndex);
          const rotStyle = page.rotateDelta ? `style="transform:rotate(${page.rotateDelta}deg);"` : '';
          return `
            <div class="tbx-page-card ${page.selected ? 'selected' : 'dimmed'}" draggable="${!isSplitMode}" data-page-idx="${idx}" data-page-uid="${page.uid}">
              <div class="tbx-page-thumb-wrap" data-page-toggle="${idx}">
                <div data-pdf-thumb="${page.docId}:${page.pageIndex}" data-rot="${page.rotateDelta}" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;">
                  ${
                    thumb
                      ? `<img src="${thumb}" alt="第 ${idx + 1} 页" ${rotStyle} />`
                      : `<div class="tbx-page-skel"><span>第 ${page.pageIndex + 1} 页</span></div>`
                  }
                </div>
                <span class="tbx-page-num">${idx + 1}</span>
                <span class="tbx-page-check">${page.selected ? '✓' : ''}</span>
              </div>
              <div class="tbx-page-foot">
                <span class="tbx-page-dot" style="background:${doc?.colorVar || 'var(--cp-accent)'};" title="${escHtml(doc?.name || '')}"></span>
                <div class="tbx-page-ctrls">
                  ${
                    !isSplitMode
                      ? `<button type="button" class="tbx-page-ctrl" data-page-move="${idx}:-1" title="左移">←</button>
                         <button type="button" class="tbx-page-ctrl" data-page-move="${idx}:1" title="右移">→</button>`
                      : ''
                  }
                  <button type="button" class="tbx-page-ctrl" data-page-rot="${idx}" title="旋转90度">↻</button>
                  ${
                    !isSplitMode
                      ? `<button type="button" class="tbx-page-ctrl" data-page-del="${idx}" title="删除此页">×</button>`
                      : ''
                  }
                </div>
              </div>
            </div>`;
        })
        .join('')}
    </div>`;
}

function renderMergeBody() {
  const selectedCount = ws.pages.filter((p) => p.selected).length;
  const totalPages = ws.pages.length;

  const fileListHtml = `
    <div class="tbx-list">
      ${ws.docs
        .map(
          (doc, idx) => `
          <div class="tbx-item-row">
            <span class="tbx-page-dot" style="background:${doc.colorVar};width:9px;height:9px;"></span>
            <div class="tbx-item-meta">
              <div class="tbx-item-name" title="${escHtml(doc.name)}">${escHtml(doc.name)}</div>
              <div class="tbx-item-sub"><span>共 ${doc.pageCount} 页</span><span>· ${formatFileSize(doc.size)}</span></div>
            </div>
            <button type="button" class="tbx-icon-mini" data-doc-move="${idx}:-1" title="上移">↑</button>
            <button type="button" class="tbx-icon-mini" data-doc-move="${idx}:1" title="下移">↓</button>
            <button type="button" class="tbx-icon-mini" data-doc-del="${doc.id}" title="移除">×</button>
          </div>`,
        )
        .join('')}
    </div>`;

  return `
    <div class="tbx-compact-bar" id="tbx-pdf-compact-drop">
      <button type="button" class="tbx-compact-add" id="btn-pdf-add-more">+ 添加 PDF（${ws.docs.length}份 · 共 ${totalPages} 页）</button>
      <button type="button" class="tbx-compact-clear" id="btn-pdf-clear">清空</button>
    </div>

    <div class="tbx-card">
      <div class="tbx-link-row">
        <span>${ws.mergeViewMode === 'pages' ? '拖拽或点微钮调顺序 · 点缩略页勾选保留' : '调整整份文档先后顺序'}</span>
        <button type="button" class="tbx-text-link" id="btn-pdf-toggle-view">${ws.mergeViewMode === 'pages' ? '按文件排序' : '按页细排'}</button>
      </div>
      ${ws.mergeViewMode === 'pages' ? renderPdfThumbGrid(false) : fileListHtml}
      <div class="tbx-link-row">
        <span>已选 ${selectedCount} / ${totalPages} 页</span>
        <div class="tbx-text-links">
          <button type="button" class="tbx-text-link" id="btn-pdf-sel-all">全选</button>
          <button type="button" class="tbx-text-link" id="btn-pdf-sel-inv">反选</button>
          <button type="button" class="tbx-text-link" id="btn-pdf-reset-ord">重置顺序</button>
        </div>
      </div>
      <div class="tbx-chips-row">
        ${[
          { id: 'normal', label: '逐页合并' },
          { id: 'nup2', label: '发票 2合1' },
          { id: 'nup4', label: '发票 4合1' },
        ]
          .map(
            (opt) =>
              `<button type="button" class="tbx-chip ${ws.mergeLayout === opt.id ? 'active' : ''}" data-merge-layout="${opt.id}">${opt.label}</button>`,
          )
          .join('')}
      </div>
      ${
        ws.mergeLayout !== 'normal'
          ? `<div class="tbx-hint-line">自动拼入标准 A4 报销单，中缝自带浅灰虚线裁切线。</div>`
          : ''
      }
    </div>

    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-pdf-merge-go" ${ws.busy || selectedCount === 0 ? 'disabled' : ''}>
        ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-pdf-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
        <span id="tbx-pdf-busy-label">${
          ws.busy
            ? escHtml(ws.progressText || '合并中…')
            : ws.mergeLayout === 'nup2'
              ? `导出发票 2合1 A4 (${selectedCount}页)`
              : ws.mergeLayout === 'nup4'
                ? `导出发票 4合1 A4 (${selectedCount}页)`
                : `合并并导出 PDF (${selectedCount}页)`
        }</span>
      </button>
    </div>`;
}

function renderSplitBody() {
  const doc = ws.docs[0];
  const selectedCount = ws.pages.filter((p) => p.selected).length;
  const totalPages = ws.pages.length;

  return `
    <div class="tbx-compact-bar" id="tbx-pdf-compact-drop">
      <button type="button" class="tbx-compact-add" id="btn-pdf-add-more" title="${escHtml(doc.name)}">
        <span style="flex-shrink:0;">换一份 PDF（</span><span class="tbx-ellipsis-name">${escHtml(doc.name)}</span><span style="flex-shrink:0;"> · ${doc.pageCount}页）</span>
      </button>
      <button type="button" class="tbx-compact-clear" id="btn-pdf-clear">清空</button>
    </div>

    <div class="tbx-card">
      <div class="tbx-chips-row">
        <button type="button" class="tbx-chip" data-split-quick="odd">奇数页</button>
        <button type="button" class="tbx-chip" data-split-quick="even">偶数页</button>
        <button type="button" class="tbx-chip" data-split-quick="first3">前 3 页</button>
        <button type="button" class="tbx-chip" data-split-quick="all">全选</button>
      </div>
      <div style="display:flex;gap:6px;align-items:center;">
        <input type="text" class="tbx-input" id="inp-pdf-split-range" value="${escHtml(ws.splitRangeText)}" placeholder="输入页码范围，如 1-3, 5" />
        <button type="button" class="cp-btn" id="btn-pdf-apply-range" style="flex-shrink:0;padding:6px 9px;">定位</button>
      </div>
      ${renderPdfThumbGrid(true)}
      <div class="tbx-hint-line">将提取 ${selectedCount} / ${totalPages} 页 · 点卡片切换保留或剔除</div>
    </div>

    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-pdf-split-extract" ${ws.busy || selectedCount === 0 ? 'disabled' : ''}>
        ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-pdf-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
        <span id="tbx-pdf-busy-label">${
          ws.busy
            ? escHtml(ws.progressText || '拆页中…')
            : `提取选中页 (${selectedCount}页)`
        }</span>
      </button>
      <button type="button" class="cp-btn" id="btn-pdf-split-each" ${ws.busy ? 'disabled' : ''}>每页单独拆出</button>
    </div>`;
}

function renderImg2PdfBody() {
  return `
    <div class="tbx-compact-bar" id="tbx-pdf-compact-drop">
      <button type="button" class="tbx-compact-add" id="btn-pdf-add-more">+ 再加图片（已选 ${ws.images.length} 张）</button>
      <button type="button" class="tbx-compact-clear" id="btn-pdf-clear">清空</button>
    </div>

    <div class="tbx-card">
      <div class="tbx-page-grid">
        ${ws.images
          .map(
            (img, idx) => `
            <div class="tbx-page-card selected" data-pimg-idx="${idx}">
              <div class="tbx-page-thumb-wrap">
                <img src="${img.previewUrl}" alt="${escHtml(img.name)}" />
                <span class="tbx-page-num">${idx + 1}</span>
              </div>
              <div class="tbx-page-foot">
                <span class="tbx-hint-line" style="font-size:9.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${formatFileSize(img.size)}</span>
                <div class="tbx-page-ctrls">
                  <button type="button" class="tbx-page-ctrl" data-pimg-move="${idx}:-1" title="前移">←</button>
                  <button type="button" class="tbx-page-ctrl" data-pimg-move="${idx}:1" title="后移">→</button>
                  <button type="button" class="tbx-page-ctrl" data-pimg-del="${img.id}" title="移除">×</button>
                </div>
              </div>
            </div>`,
          )
          .join('')}
      </div>
      <div class="tbx-chips-row">
        <button type="button" class="tbx-chip ${ws.imgPageMode === 'a4-portrait' ? 'active' : ''}" data-img2pdf-mode="a4-portrait">A4 居中留白</button>
        <button type="button" class="tbx-chip ${ws.imgPageMode === 'id-card-a4' ? 'active' : ''}" data-img2pdf-mode="id-card-a4">证件正反 A4</button>
        <button type="button" class="tbx-chip ${ws.imgPageMode === 'fit-image' ? 'active' : ''}" data-img2pdf-mode="fit-image">适应原图</button>
      </div>
    </div>

    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-pdf-from-images" ${ws.busy ? 'disabled' : ''}>
        ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-pdf-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
        <span id="tbx-pdf-busy-label">${
          ws.busy
            ? escHtml(ws.progressText || '合成中…')
            : `合成 1 份 PDF (${ws.images.length}张)`
        }</span>
      </button>
    </div>`;
}

function renderExportOrWatermarkBody() {
  const doc = ws.docs[0];
  const isWm = ws.exportTab === 'watermark';

  return `
    <div class="tbx-compact-bar" id="tbx-pdf-compact-drop">
      <button type="button" class="tbx-compact-add" id="btn-pdf-add-more" title="${escHtml(doc.name)}">
        <span style="flex-shrink:0;">换一份 PDF（</span><span class="tbx-ellipsis-name">${escHtml(doc.name)}</span><span style="flex-shrink:0;"> · ${doc.pageCount}页）</span>
      </button>
      <button type="button" class="tbx-compact-clear" id="btn-pdf-clear">清空</button>
    </div>

    <div class="tbx-subtoggle">
      <button type="button" class="${!isWm ? 'active' : ''}" data-exp-tab="toImage">PDF 转长图</button>
      <button type="button" class="${isWm ? 'active' : ''}" data-exp-tab="watermark">PDF 加防盗水印</button>
    </div>

    ${
      !isWm
        ? `
        <div class="tbx-card">
          <div class="tbx-hint-line">共 ${doc.pageCount} 页 · 可留空导出全部，或指定页码（如 1-5）</div>
          <input type="text" class="tbx-input" id="inp-pdf-img-range" value="${escHtml(ws.toImageRange)}" placeholder="全部页（选填，例如 1-5, 8）" />
          <div class="tbx-chips-row">
            <button type="button" class="tbx-chip ${ws.toImageMode === 'long' ? 'active' : ''}" data-toimg-mode="long">高清拼接长图</button>
            <button type="button" class="tbx-chip ${ws.toImageMode === 'pages' ? 'active' : ''}" data-toimg-mode="pages">逐页存图片</button>
          </div>
        </div>
        <div class="tbx-actions-row">
          <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-pdf-to-img-main" ${ws.busy ? 'disabled' : ''}>
            ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-pdf-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
            <span id="tbx-pdf-busy-label">${
              ws.busy
                ? escHtml(ws.progressText || '渲染中…')
                : ws.toImageMode === 'long'
                  ? '导出长图'
                  : '逐页打包图片'
            }</span>
          </button>
          <button type="button" class="cp-btn" id="btn-pdf-to-img-alt" ${ws.busy ? 'disabled' : ''}>
            ${ws.toImageMode === 'long' ? '逐页打包' : '导出长图'}
          </button>
        </div>`
        : `
        <div class="tbx-card">
          <div class="tbx-wm-preview-wrap">
            <canvas id="tbx-pdf-wm-preview"></canvas>
          </div>
          <div class="tbx-chips-row">
            ${PDF_WATERMARK_PRESETS.slice(0, 3)
              .map(
                (p) =>
                  `<button type="button" class="tbx-chip ${ws.wmPresetId === p.id ? 'active' : ''}" data-pdf-wm-preset="${p.id}">${p.label}</button>`,
              )
              .join('')}
          </div>
          <input type="text" class="tbx-input" id="inp-pdf-wm-text" maxlength="48" value="${escHtml(ws.wmText)}" placeholder="输入 PDF 防盗水印文字" />
          <div class="tbx-chips-row">
            <button type="button" class="tbx-chip ${ws.wmStyle === 'tiled' ? 'active' : ''}" data-pdf-wm-style="tiled">轻斜铺</button>
            <button type="button" class="tbx-chip ${ws.wmStyle === 'stamp' ? 'active' : ''}" data-pdf-wm-style="stamp">居中印章</button>
            <span class="tbx-chip-sep" aria-hidden="true"></span>
            <button type="button" class="tbx-chip ${ws.wmTone === 'gray' ? 'active' : ''}" data-pdf-wm-tone="gray">浅灰</button>
            <button type="button" class="tbx-chip ${ws.wmTone === 'red' ? 'active' : ''}" data-pdf-wm-tone="red">朱红</button>
            <span class="tbx-chip-sep" aria-hidden="true"></span>
            <button type="button" class="tbx-chip ${ws.wmAppendDate ? 'active' : ''}" id="btn-pdf-wm-date">带日期</button>
          </div>
        </div>
        <div class="tbx-actions-row">
          <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-pdf-wm-go" ${ws.busy ? 'disabled' : ''}>
            ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-pdf-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
            <span id="tbx-pdf-busy-label">${ws.busy ? escHtml(ws.progressText || '处理中…') : '生成水印 PDF'}</span>
          </button>
        </div>`
    }`;
}

function bindPdfDropzone(el, host, isImageMode) {
  if (!el) return;
  el.addEventListener('dragenter', (ev) => {
    ev.preventDefault();
    el.classList.add('dragover');
    const title = el.querySelector('#tbx-pdf-drop-title');
    if (title) title.textContent = '松手交给小猫处理';
  });
  el.addEventListener('dragover', (ev) => {
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
    el.classList.add('dragover');
  });
  el.addEventListener('dragleave', (ev) => {
    if (ev.currentTarget === ev.target || !el.contains(ev.relatedTarget)) {
      el.classList.remove('dragover');
    }
  });
  el.addEventListener('drop', (ev) => {
    ev.preventDefault();
    el.classList.remove('dragover');
    const files = ev.dataTransfer?.files;
    if (!files || files.length === 0) return;
    if (isImageMode) {
      void ingestImageFiles(files, host);
    } else {
      void ingestPdfFiles(files, host);
    }
  });
}

const paperPdfWorkshopPlugin = {
  id: 'paper-pdf-workshop',
  version: '1.0.0',

  renderView(container, host) {
    injectToolboxStyles();
    unbindPdfNetListener();
    pdfNetListener = () => {
      if (!document.body.contains(container)) {
        unbindPdfNetListener();
        return;
      }
      syncPdfTrustBadgeDom();
    };
    window.addEventListener('online', pdfNetListener);
    window.addEventListener('offline', pdfNetListener);
    const isImgMode = ws.mode === 'img2pdf';
    const hasContent = isImgMode ? ws.images.length > 0 : ws.docs.length > 0;

    let bodyHtml = '';
    if (!hasContent) {
      bodyHtml = renderEmptyDropzone();
    } else if (ws.mode === 'merge') {
      bodyHtml = renderMergeBody();
    } else if (ws.mode === 'split') {
      bodyHtml = renderSplitBody();
    } else if (ws.mode === 'img2pdf') {
      bodyHtml = renderImg2PdfBody();
    } else {
      bodyHtml = renderExportOrWatermarkBody();
    }

    const fileAccept = isImgMode
      ? 'image/png,image/jpeg,image/webp'
      : 'application/pdf,.pdf';
    const allowMultiple = ws.mode === 'merge' || ws.mode === 'img2pdf';

    container.innerHTML = `
      <div class="tbx-root" data-plugin-view="paper-pdf-workshop">
        <div class="cp-room-bar">
          <button type="button" class="cp-back-btn" id="btn-pdf-back">‹ 百宝箱</button>
          <button type="button" class="tbx-trust-badge" id="btn-pdf-trust" title="所有文档与图片仅在你的电脑本地处理，断网也能用，绝不上传服务器">
            ${LOCK_SVG_11}<span id="tbx-pdf-trust-text">${isPdfOffline() ? '已断网 · 照常可用' : '纯本地 · 零上传'}</span>
          </button>
        </div>

        <div class="tbx-mode-bar" role="tablist">
          ${[
            { id: 'merge', label: '合PDF' },
            { id: 'split', label: '拆页' },
            { id: 'img2pdf', label: '图转PDF' },
            { id: 'export', label: '转图/水印' },
          ]
            .map(
              (m) =>
                `<button type="button" role="tab" aria-selected="${ws.mode === m.id}" class="tbx-mode-btn ${ws.mode === m.id ? 'active' : ''}" data-pdf-mode="${m.id}">${m.label}</button>`,
            )
            .join('')}
        </div>

        ${ws.errorBanner ? `<div class="tbx-notice-err">${escHtml(ws.errorBanner)}</div>` : ''}
        ${bodyHtml}
        <input type="file" id="inp-pdf-file" accept="${fileAccept}" ${allowMultiple ? 'multiple' : ''} style="display:none;" />
      </div>`;

    const fileInput = container.querySelector('#inp-pdf-file');
    const openPicker = () => {
      void setPanelPinnedBestEffort(true);
      fileInput?.click();
    };
    fileInput?.addEventListener('change', (ev) => {
      const files = ev.target?.files;
      if (files && files.length > 0) {
        if (isImgMode) void ingestImageFiles(files, host);
        else void ingestPdfFiles(files, host);
      }
      if (ev.target) ev.target.value = '';
    });

    container.querySelector('#btn-pdf-back')?.addEventListener('click', () => {
      unbindPdfNetListener();
      clearAllWorkspaces(true);
      void setPanelPinnedBestEffort(false);
      host.ui.goBackToToolbox();
    });

    container.querySelector('#btn-pdf-trust')?.addEventListener('click', () => {
      host.pet.showToast('所有 PDF 文档仅在你的电脑本地处理，断网也能用，绝不上传服务器');
    });

    container.querySelectorAll('[data-pdf-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-pdf-mode');
        if (!next || next === ws.mode) return;
        ws.mode = next;
        ws.errorBanner = '';
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });

    const dropEl = container.querySelector('#tbx-pdf-dropzone');
    if (dropEl) {
      dropEl.addEventListener('click', openPicker);
      dropEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openPicker();
        }
      });
      bindPdfDropzone(dropEl, host, isImgMode);
    }

    const compactDrop = container.querySelector('#tbx-pdf-compact-drop');
    if (compactDrop) bindPdfDropzone(compactDrop, host, isImgMode);

    container.querySelector('#btn-pdf-add-more')?.addEventListener('click', openPicker);
    container.querySelector('#btn-pdf-clear')?.addEventListener('click', () => {
      if (isImgMode) clearImagesWorkspace();
      else clearPdfWorkspace(true);
      host.ui.requestRerender();
    });

    // Thumbnail grid interactive bindings (toggle / move / rotate / delete / HTML5 Drag & Drop)
    container.querySelectorAll('[data-page-toggle]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-page-toggle'));
        if (ws.pages[idx]) {
          ws.pages[idx].selected = !ws.pages[idx].selected;
          host.ui.requestRerender();
        }
      });
    });

    container.querySelectorAll('[data-page-move]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const [iStr, dStr] = (btn.getAttribute('data-page-move') || '').split(':');
        const idx = Number(iStr);
        const target = idx + Number(dStr);
        if (idx >= 0 && target >= 0 && target < ws.pages.length) {
          const tmp = ws.pages[idx];
          ws.pages[idx] = ws.pages[target];
          ws.pages[target] = tmp;
          host.ui.requestRerender();
        }
      });
    });

    container.querySelectorAll('[data-page-rot]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const idx = Number(btn.getAttribute('data-page-rot'));
        if (ws.pages[idx]) {
          ws.pages[idx].rotateDelta = (ws.pages[idx].rotateDelta + 90) % 360;
          host.ui.requestRerender();
        }
      });
    });

    container.querySelectorAll('[data-page-del]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const idx = Number(btn.getAttribute('data-page-del'));
        if (idx >= 0 && idx < ws.pages.length) {
          ws.pages.splice(idx, 1);
          host.ui.requestRerender();
        }
      });
    });

    if (ws.mode === 'merge') {
      container.querySelectorAll('.tbx-page-card[draggable="true"]').forEach((card) => {
        card.addEventListener('dragstart', (ev) => {
          ws.dragSrcIndex = Number(card.getAttribute('data-page-idx'));
          if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'move';
            ev.dataTransfer.setData('text/plain', String(ws.dragSrcIndex));
          }
        });
        card.addEventListener('dragover', (ev) => {
          ev.preventDefault();
          card.classList.add('drag-over');
        });
        card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
        card.addEventListener('drop', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          card.classList.remove('drag-over');
          const destIdx = Number(card.getAttribute('data-page-idx'));
          if (
            ws.dragSrcIndex >= 0 &&
            destIdx >= 0 &&
            ws.dragSrcIndex !== destIdx &&
            ws.dragSrcIndex < ws.pages.length &&
            destIdx < ws.pages.length
          ) {
            const [moved] = ws.pages.splice(ws.dragSrcIndex, 1);
            ws.pages.splice(destIdx, 0, moved);
            ws.dragSrcIndex = -1;
            host.pet.playSound('boop');
            host.ui.requestRerender();
          }
        });
      });

      container.querySelector('#btn-pdf-toggle-view')?.addEventListener('click', () => {
        ws.mergeViewMode = ws.mergeViewMode === 'pages' ? 'files' : 'pages';
        host.ui.requestRerender();
      });

      container.querySelectorAll('[data-doc-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [iStr, dStr] = (btn.getAttribute('data-doc-move') || '').split(':');
          const idx = Number(iStr);
          const target = idx + Number(dStr);
          if (idx >= 0 && target >= 0 && target < ws.docs.length) {
            const tmp = ws.docs[idx];
            ws.docs[idx] = ws.docs[target];
            ws.docs[target] = tmp;
            rebuildPagesFromDocs();
            host.ui.requestRerender();
          }
        });
      });

      container.querySelectorAll('[data-doc-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-doc-del');
          ws.docs = ws.docs.filter((d) => d.id !== id);
          ws.pages = ws.pages.filter((p) => p.docId !== id);
          if (ws.docs.length === 0) clearPdfWorkspace(true);
          host.ui.requestRerender();
        });
      });

      container.querySelector('#btn-pdf-sel-all')?.addEventListener('click', () => {
        ws.pages.forEach((p) => {
          p.selected = true;
        });
        host.ui.requestRerender();
      });
      container.querySelector('#btn-pdf-sel-inv')?.addEventListener('click', () => {
        ws.pages.forEach((p) => {
          p.selected = !p.selected;
        });
        host.ui.requestRerender();
      });
      container.querySelector('#btn-pdf-reset-ord')?.addEventListener('click', () => {
        rebuildPagesFromDocs();
        host.ui.requestRerender();
      });
      container.querySelectorAll('[data-merge-layout]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ws.mergeLayout = btn.getAttribute('data-merge-layout') || 'normal';
          host.pet.playSound('boop');
          host.ui.requestRerender();
        });
      });
      container.querySelector('#btn-pdf-merge-go')?.addEventListener('click', () => {
        void runMergeExport(host);
      });
    }

    // Split mode bindings
    if (ws.mode === 'split' && ws.docs.length > 0) {
      container.querySelectorAll('[data-split-quick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const kind = btn.getAttribute('data-split-quick');
          ws.pages.forEach((p, idx) => {
            if (kind === 'odd') p.selected = idx % 2 === 0;
            else if (kind === 'even') p.selected = idx % 2 === 1;
            else if (kind === 'first3') p.selected = idx < 3;
            else p.selected = true;
          });
          host.pet.playSound('boop');
          host.ui.requestRerender();
        });
      });

      const rangeInput = container.querySelector('#inp-pdf-split-range');
      rangeInput?.addEventListener('input', (ev) => {
        ws.splitRangeText = String(ev.target?.value || '');
      });
      container.querySelector('#btn-pdf-apply-range')?.addEventListener('click', () => {
        try {
          const indices = parsePageRangeExpression(ws.splitRangeText, ws.pages.length);
          const set = new Set(indices);
          ws.pages.forEach((p, idx) => {
            p.selected = set.has(idx);
          });
          ws.errorBanner = '';
          host.pet.playSound('boop');
          host.ui.requestRerender();
        } catch (err) {
          ws.errorBanner = err instanceof Error ? err.message : String(err);
          host.ui.requestRerender();
        }
      });

      container.querySelector('#btn-pdf-split-extract')?.addEventListener('click', () => {
        void runSplitExtract(host, false);
      });
      container.querySelector('#btn-pdf-split-each')?.addEventListener('click', () => {
        void runSplitExtract(host, true);
      });
    }

    // Images-to-PDF bindings
    if (ws.mode === 'img2pdf' && ws.images.length > 0) {
      container.querySelectorAll('[data-pimg-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const [iStr, dStr] = (btn.getAttribute('data-pimg-move') || '').split(':');
          const idx = Number(iStr);
          const target = idx + Number(dStr);
          if (idx >= 0 && target >= 0 && target < ws.images.length) {
            const tmp = ws.images[idx];
            ws.images[idx] = ws.images[target];
            ws.images[target] = tmp;
            host.ui.requestRerender();
          }
        });
      });
      container.querySelectorAll('[data-pimg-del]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-pimg-del');
          const idx = ws.images.findIndex((x) => x.id === id);
          if (idx >= 0) {
            const [rem] = ws.images.splice(idx, 1);
            if (rem.previewUrl) URL.revokeObjectURL(rem.previewUrl);
            host.ui.requestRerender();
          }
        });
      });
      container.querySelectorAll('[data-img2pdf-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ws.imgPageMode = btn.getAttribute('data-img2pdf-mode') || 'a4-portrait';
          host.ui.requestRerender();
        });
      });
      container.querySelector('#btn-pdf-from-images')?.addEventListener('click', () => {
        void runImagesToPdfExport(host);
      });
    }

    // Export / Watermark mode bindings
    if (ws.mode === 'export' && ws.docs.length > 0) {
      container.querySelectorAll('[data-exp-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ws.exportTab = btn.getAttribute('data-exp-tab') || 'toImage';
          ws.errorBanner = '';
          host.ui.requestRerender();
        });
      });

      container.querySelector('#inp-pdf-img-range')?.addEventListener('input', (ev) => {
        ws.toImageRange = String(ev.target?.value || '');
      });
      container.querySelectorAll('[data-toimg-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ws.toImageMode = btn.getAttribute('data-toimg-mode') || 'long';
          host.ui.requestRerender();
        });
      });
      container.querySelector('#btn-pdf-to-img-main')?.addEventListener('click', () => {
        void runPdfToImageExport(host, ws.toImageMode);
      });
      container.querySelector('#btn-pdf-to-img-alt')?.addEventListener('click', () => {
        void runPdfToImageExport(host, ws.toImageMode === 'long' ? 'pages' : 'long');
      });

      const wmCanvas = container.querySelector('#tbx-pdf-wm-preview');
      container.querySelectorAll('[data-pdf-wm-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-pdf-wm-preset');
          const found = PDF_WATERMARK_PRESETS.find((p) => p.id === id);
          if (!found) return;
          ws.wmPresetId = found.id;
          ws.wmText = found.text;
          host.pet.playSound('boop');
          host.ui.requestRerender();
        });
      });
      container.querySelector('#inp-pdf-wm-text')?.addEventListener('input', (ev) => {
        ws.wmText = String(ev.target?.value || '');
        ws.wmPresetId = '';
        if (wmCanvas) void paintPdfWatermarkPreview(wmCanvas);
      });
      container.querySelectorAll('[data-pdf-wm-style]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ws.wmStyle = btn.getAttribute('data-pdf-wm-style') || 'tiled';
          host.ui.requestRerender();
        });
      });
      container.querySelectorAll('[data-pdf-wm-tone]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ws.wmTone = btn.getAttribute('data-pdf-wm-tone') || 'gray';
          host.ui.requestRerender();
        });
      });
      container.querySelector('#btn-pdf-wm-date')?.addEventListener('click', () => {
        ws.wmAppendDate = !ws.wmAppendDate;
        host.ui.requestRerender();
      });
      container.querySelector('#btn-pdf-wm-go')?.addEventListener('click', () => {
        void runPdfWatermarkExport(host);
      });

      if (ws.exportTab === 'watermark' && wmCanvas) {
        void paintPdfWatermarkPreview(wmCanvas);
      }
    }
  },

  async onDropFiles(fileList, actionId, host) {
    if (!fileList || fileList.length === 0) return;
    clearAllWorkspaces(false);
    if (actionId === 'split') {
      ws.mode = 'split';
      await ingestPdfFiles(fileList, host);
    } else if (actionId === 'merge') {
      ws.mode = 'merge';
      ws.mergeLayout = 'normal';
      await ingestPdfFiles(fileList, host);
    } else {
      ws.mode = 'merge';
      ws.mergeLayout = 'nup4';
      await ingestPdfFiles(fileList, host);
    }
  },

  async onDisable() {
    unbindPdfNetListener();
    clearAllWorkspaces(true);
    void setPanelPinnedBestEffort(false);
  },
};

export default paperPdfWorkshopPlugin;
