/**
 * 摸摸鱼百宝箱 Layer C 插件：猫爪压图工坊（cat-image-studio）
 * 对齐 docs/toolbox-p0-design-spec.md：
 * - 4 模式单栏暖纸：压图 / 转格式 / 拼长图（含九宫格） / 加水印
 * - 100% 离线 Web Worker 处理，零上传，不阻塞桌面主猫动画
 * - 严格 320px 窄单栏适配，明暗双主题全量 --cp-* 变量，单屏仅 1 枚主橙按钮
 * - 收起/返回/清空即时 terminate Worker 并释放全部 ObjectURL 与缓存字节
 */
import {
  WATERMARK_PRESETS,
  detectImageMime,
  drawWatermarkOnContext,
  mimeToExt,
} from './imageUiHelpers.js';
import {
  calcSavedPercent,
  copyImageBlobToClipboard,
  escHtml,
  formatFileSize,
  saveOutputs,
  setPanelPinnedBestEffort,
  todayStamp,
  triggerFileDownload,
} from '../shared/download.js';
import { LazyWorkerClient } from '../shared/workerRunner.js';
import { LOCK_SVG_11, PAW_DROP_SVG, injectToolboxStyles } from '../shared/toolboxStyles.js';

// Replaced at build time by scripts/build-plugins.mjs with minified classic IIFE worker source
const INLINED_WORKER_SOURCE = typeof __MOMOYU_IMAGE_WORKER_SRC__ !== 'undefined'
  ? __MOMOYU_IMAGE_WORKER_SRC__
  : '';

function resolveWasmUrl() {
  try {
    if (
      typeof import.meta !== 'undefined' &&
      import.meta.url &&
      /\/plugins(?:-src)?\/cat-image-studio\//.test(import.meta.url)
    ) {
      return new URL('./webp_enc.wasm', import.meta.url).href;
    }
    if (typeof window !== 'undefined' && window.location?.origin) {
      return new URL('/plugins/cat-image-studio/webp_enc.wasm', window.location.origin).href;
    }
  } catch {
    // ignore
  }
  return '/plugins/cat-image-studio/webp_enc.wasm';
}

const workerClient = new LazyWorkerClient(() => INLINED_WORKER_SOURCE, null);

let seqId = 0;

/**
 * In-memory workspace state (explicitly cleared on leave / disable for 0 RAM leak).
 */
const ws = {
  mode: 'compress', // 'compress' | 'convert' | 'stitch' | 'watermark'
  files: [], // Array<{ id, name, mime, size, bytes: Uint8Array, previewUrl: string, width: number, height: number }>
  busy: false,
  progressText: '',
  progressPct: 0,
  errorBanner: '',
  // Mode 1: compress
  compressPreset: 'balanced', // 'balanced' | 'target200k' | 'high' | 'lite'
  // Mode 2: convert
  convertFormat: 'webp', // 'webp' | 'jpeg' | 'png'
  // Mode 3: stitch & grid & ID card A4
  stitchLayout: 'vertical', // 'vertical' | 'horizontal' | 'grid9' | 'idcardA4'
  stitchSpacing: 'none', // 'none' | 'warm'
  idCardWithWatermark: true,
  idCardLimit200k: false,
  // Mode 4: watermark
  wmPresetId: 'onboard',
  wmText: WATERMARK_PRESETS[0].text,
  wmStyle: 'tiled', // 'tiled' | 'stamp'
  wmTone: 'gray', // 'gray' | 'light'
  wmAppendDate: false,
  // Output results
  compressSummary: null, // { results, errors, totalOriginal, totalOutput, savedBytes, savedPercent, missedTargetNames }
  convertSummary: null,
  lastStitchOutput: null, // { filename, mime, width, height, outputBytes, bytes, downscaled }
  lastGridOutput: null, // { grid, cellSize, tiles }
  lastWatermarkOutputs: null, // { results, errors }
};

let pasteListenerBound = null;
let netListenerBound = null;

function isCurrentlyOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function unbindNetListener() {
  if (netListenerBound && typeof window !== 'undefined') {
    window.removeEventListener('online', netListenerBound);
    window.removeEventListener('offline', netListenerBound);
    netListenerBound = null;
  }
}

function syncTrustBadgeDom() {
  const txt = document.getElementById('tbx-img-trust-text');
  if (txt) {
    txt.textContent = isCurrentlyOffline() ? '已断网 · 照常可用' : '纯本地 · 零上传';
  }
}

function revokeAllPreviews() {
  for (const f of ws.files) {
    if (f.previewUrl) {
      try {
        URL.revokeObjectURL(f.previewUrl);
      } catch {
        // ignore
      }
    }
  }
}

function clearResults() {
  ws.compressSummary = null;
  ws.convertSummary = null;
  ws.lastStitchOutput = null;
  ws.lastGridOutput = null;
  ws.lastWatermarkOutputs = null;
  ws.errorBanner = '';
}

function clearWorkspace(terminateWorker = false) {
  revokeAllPreviews();
  ws.files = [];
  clearResults();
  ws.busy = false;
  ws.progressText = '';
  ws.progressPct = 0;
  if (terminateWorker) {
    workerClient.dispose();
  }
}

function unbindPasteListener() {
  if (pasteListenerBound && typeof window !== 'undefined') {
    window.removeEventListener('paste', pasteListenerBound);
    pasteListenerBound = null;
  }
}

async function readImageDims(blob) {
  try {
    if (typeof createImageBitmap === 'function') {
      const bm = await createImageBitmap(blob);
      const dims = { width: bm.width, height: bm.height };
      bm.close();
      return dims;
    }
  } catch {
    // ignore
  }
  return { width: 0, height: 0 };
}

async function ingestFiles(fileList, host) {
  const arr = Array.from(fileList || []);
  if (arr.length === 0) return;
  ws.errorBanner = '';
  let added = 0;
  const skipped = [];

  for (const file of arr) {
    try {
      const ab = await file.arrayBuffer();
      const bytes = new Uint8Array(ab);
      if (bytes.byteLength === 0) {
        skipped.push(`${file.name}（文件为空）`);
        continue;
      }
      if (bytes.byteLength > 50 * 1024 * 1024) {
        skipped.push(`${file.name}（超过 50 MB）`);
        continue;
      }
      const mime = detectImageMime(bytes, file.type);
      if (!mime) {
        skipped.push(`${file.name}（不支持的格式）`);
        continue;
      }
      const blob = new Blob([bytes], { type: mime });
      const dims = await readImageDims(blob);
      if (dims.width === 0 || dims.height === 0) {
        skipped.push(`${file.name}（图片已损坏）`);
        continue;
      }
      const previewUrl = URL.createObjectURL(blob);
      ws.files.push({
        id: `img-${++seqId}`,
        name: file.name || `图片_${seqId}.${mimeToExt(mime)}`,
        mime,
        size: bytes.byteLength,
        bytes,
        previewUrl,
        width: dims.width,
        height: dims.height,
      });
      added += 1;
    } catch {
      skipped.push(`${file.name || '未知文件'}（读取失败）`);
    }
  }

  if (added > 0) {
    clearResults();
    host.pet.playSound('boop');
    if (ws.mode === 'compress') {
      // Trigger immediate offline preview compression for snappy zero-wait UX when <= 12 files
      host.ui.requestRerender();
      if (ws.files.length <= 12) {
        void runCompressOrConvert(host, 'compress', false);
        return;
      }
    }
  }
  if (skipped.length > 0) {
    ws.errorBanner = `已跳过 ${skipped.length} 个异常文件：${skipped.slice(0, 2).join('、')}${skipped.length > 2 ? ' 等' : ''}`;
  }
  host.ui.requestRerender();
}

function buildWorkerInputs() {
  return ws.files.map((f) => ({
    id: f.id,
    name: f.name,
    bytes: f.bytes.slice(), // keep original bytes intact in ws.files so user can switch presets freely!
  }));
}

async function runCompressOrConvert(host, mode, autoSave = false) {
  if (ws.busy || ws.files.length === 0) return;
  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 5;
  ws.progressText = mode === 'convert' ? '小猫正在转换格式…' : '小猫正用爪子压第 1 张…';
  host.ui.requestRerender();

  try {
    const inputs = buildWorkerInputs();
    const transfer = inputs.map((x) => x.bytes.buffer);
    const options =
      mode === 'convert'
        ? {
            preset: 'high',
            format: ws.convertFormat,
            keepSmallerOriginal: false,
            matteColor: '#ffffff',
          }
        : {
            preset: ws.compressPreset,
            format: 'keep',
          };

    const summary = await workerClient.run(
      'batchCompress',
      { inputs, options, wasmUrl: resolveWasmUrl() },
      {
        transfer,
        onProgress(p) {
          const done = Math.min(p.total || 1, (p.done || 0) + 1);
          const total = Math.max(1, p.total || 1);
          ws.progressPct = Math.round(((p.done || 0) / total) * 100);
          ws.progressText =
            mode === 'convert'
              ? `小猫正在转第 ${done}/${total} 张…`
              : `小猫正用爪子压第 ${done}/${total} 张…`;
          updateProgressInline();
        },
      },
    );

    const missedTarget = (summary.results || []).filter(
      (r) => r.targetBytes > 0 && !r.reachedTarget,
    );
    const enriched = { ...summary, missedTarget };

    if (mode === 'convert') {
      ws.convertSummary = enriched;
    } else {
      ws.compressSummary = enriched;
    }

    if (summary.errors && summary.errors.length > 0) {
      ws.errorBanner = summary.errors.map((e) => e.message).slice(0, 2).join('；');
    }

    if (autoSave && summary.results.length > 0) {
      const saved = await saveOutputs(
        summary.results.map((r) => ({ filename: r.filename, mime: r.mime, bytes: r.bytes })),
        mode === 'convert' ? `momoyu-${ws.convertFormat}` : 'momoyu-compressed',
      );
      host.pet.playSound('unlock');
      host.pet.showToast(
        saved.mode === 'zip'
          ? `已打包保存 ${saved.count} 张图片（${saved.filename}）`
          : `已保存 ${saved.filename}`,
      );
    } else if (summary.results.length > 0) {
      host.pet.playSound('unlock');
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

async function runStitchOrGrid(host, copyInstead = false) {
  if (ws.busy || ws.files.length === 0) return;
  if (ws.stitchLayout !== 'grid9' && ws.stitchLayout !== 'idcardA4' && ws.files.length < 2) {
    host.pet.showToast('请至少放入 2 张图片后再拼接长图', true);
    return;
  }

  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 15;
  ws.progressText =
    ws.stitchLayout === 'grid9'
      ? '小猫正在切分九宫格…'
      : ws.stitchLayout === 'idcardA4'
        ? '小猫正在排版证件正反 A4…'
        : '小猫正在拼接长图…';
  host.ui.requestRerender();

  try {
    if (ws.stitchLayout === 'idcardA4') {
      const inputs = buildWorkerInputs().slice(0, 2);
      const transfer = inputs.map((x) => x.bytes.buffer);
      const res = await workerClient.run(
        'idCardA4',
        {
          inputs,
          options: {
            withWatermark: ws.idCardWithWatermark,
            watermarkText: ws.wmText.trim() || WATERMARK_PRESETS[0].text,
            watermarkStyle: ws.wmStyle,
            watermarkTone: ws.wmTone,
            appendDate: ws.wmAppendDate,
            dateText: todayStamp(),
            limit200k: ws.idCardLimit200k,
          },
          wasmUrl: resolveWasmUrl(),
        },
        { transfer },
      );
      ws.lastStitchOutput = res;
      const blob = new Blob([res.bytes], { type: res.mime });
      if (copyInstead) {
        const copied = await copyImageBlobToClipboard(blob);
        host.pet.playSound('unlock');
        host.pet.showToast(copied ? '证件正反 A4 已复制到剪贴板！' : `已保存 ${res.filename}`);
        if (!copied) triggerFileDownload(blob, res.filename);
      } else {
        triggerFileDownload(blob, res.filename);
        host.pet.playSound('unlock');
        host.pet.showToast(`证件正反 A4 已保存（${formatFileSize(res.outputBytes)}）`);
      }
    } else if (ws.stitchLayout === 'grid9') {
      const first = ws.files[0];
      const input = { id: first.id, name: first.name, bytes: first.bytes.slice() };
      const res = await workerClient.run(
        'grid',
        {
          input,
          options: { grid: 3, fit: 'cover', format: 'jpeg', background: '#faf6ef' },
          wasmUrl: resolveWasmUrl(),
        },
        { transfer: [input.bytes.buffer] },
      );
      ws.lastGridOutput = res;
      const saved = await saveOutputs(
        res.tiles.map((t) => ({ filename: t.filename, mime: t.mime, bytes: t.bytes })),
        'momoyu-grid9',
      );
      host.pet.playSound('unlock');
      host.pet.showToast(`九宫格 9 张已打包保存（${saved.filename}）`);
    } else {
      const inputs = buildWorkerInputs();
      const transfer = inputs.map((x) => x.bytes.buffer);
      const res = await workerClient.run(
        'stitch',
        {
          inputs,
          options: {
            direction: ws.stitchLayout === 'horizontal' ? 'horizontal' : 'vertical',
            gap: ws.stitchSpacing === 'warm' ? 14 : 0,
            padding: ws.stitchSpacing === 'warm' ? 14 : 0,
            background: '#faf6ef',
            format: 'jpeg',
          },
          wasmUrl: resolveWasmUrl(),
        },
        {
          transfer,
          onProgress(p) {
            ws.progressPct = Math.min(95, Math.round((((p.done || 0) + 1) / ((p.total || 1) + 1)) * 100));
            updateProgressInline();
          },
        },
      );
      ws.lastStitchOutput = res;
      const blob = new Blob([res.bytes], { type: res.mime });
      if (copyInstead) {
        const copied = await copyImageBlobToClipboard(blob);
        host.pet.playSound('unlock');
        if (copied) {
          host.pet.showToast('成品图已复制到剪贴板，直接粘贴发送！');
        } else {
          triggerFileDownload(blob, res.filename);
          host.pet.showToast(`已直接保存 ${res.filename}`);
        }
      } else {
        triggerFileDownload(blob, res.filename);
        host.pet.playSound('unlock');
        host.pet.showToast(
          res.downscaled
            ? `长图已导出（已自动优化尺寸保证清晰不卡顿）`
            : `长图已保存（${formatFileSize(res.outputBytes)}）`,
        );
      }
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

async function runWatermarkExport(host, copyInstead = false) {
  if (ws.busy || ws.files.length === 0) return;
  ws.busy = true;
  ws.errorBanner = '';
  ws.progressPct = 10;
  ws.progressText = '小猫正在盖防盗水印…';
  host.ui.requestRerender();

  try {
    const inputs = buildWorkerInputs();
    const transfer = inputs.map((x) => x.bytes.buffer);
    const res = await workerClient.run(
      'batchWatermark',
      {
        inputs,
        options: {
          text: ws.wmText.trim() || WATERMARK_PRESETS[0].text,
          style: ws.wmStyle,
          tone: ws.wmTone,
          appendDate: ws.wmAppendDate,
          dateText: todayStamp(),
          format: 'keep',
        },
        wasmUrl: resolveWasmUrl(),
      },
      {
        transfer,
        onProgress(p) {
          const done = Math.min(p.total || 1, (p.done || 0) + 1);
          const total = Math.max(1, p.total || 1);
          ws.progressPct = Math.round(((p.done || 0) / total) * 100);
          ws.progressText = `小猫正在盖第 ${done}/${total} 张水印…`;
          updateProgressInline();
        },
      },
    );
    ws.lastWatermarkOutputs = res;
    if (res.results.length > 0) {
      if (copyInstead && res.results.length === 1) {
        const one = res.results[0];
        const blob = new Blob([one.bytes], { type: one.mime });
        const copied = await copyImageBlobToClipboard(blob);
        host.pet.playSound('unlock');
        if (copied) {
          host.pet.showToast('防盗水印图已复制到剪贴板！');
        } else {
          triggerFileDownload(blob, one.filename);
          host.pet.showToast(`已保存 ${one.filename}`);
        }
      } else {
        const saved = await saveOutputs(
          res.results.map((r) => ({ filename: r.filename, mime: r.mime, bytes: r.bytes })),
          'momoyu-watermark',
        );
        host.pet.playSound('unlock');
        host.pet.showToast(
          saved.mode === 'zip'
            ? `已打包保存 ${saved.count} 张防盗图（${saved.filename}）`
            : `已保存防盗水印图（${saved.filename}）`,
        );
      }
    }
    if (res.errors.length > 0) {
      ws.errorBanner = res.errors.map((e) => e.message).slice(0, 2).join('；');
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

function updateProgressInline() {
  const txt = document.getElementById('tbx-img-busy-label');
  if (txt && ws.progressText) txt.textContent = ws.progressText;
  const bar = document.getElementById('tbx-img-busy-fill');
  if (bar) bar.style.width = `${ws.progressPct}%`;
}

async function paintLiveStitchPreview(canvas) {
  if (!canvas || ws.files.length === 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (ws.stitchLayout === 'idcardA4') {
    const picks = ws.files.slice(0, 2);
    const bitmaps = [];
    try {
      for (const f of picks) {
        bitmaps.push(await createImageBitmap(new Blob([f.bytes], { type: f.mime })));
      }
      const pw = 118;
      const ph = 166;
      canvas.width = pw;
      canvas.height = ph;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pw, ph);
      const slotW = Math.round(pw * 0.68);
      const slotH = Math.round(ph * 0.34);
      const ys = bitmaps.length === 1 ? [ph * 0.5] : [ph * 0.30, ph * 0.70];
      for (let i = 0; i < bitmaps.length; i += 1) {
        const b = bitmaps[i];
        const s = Math.min(slotW / b.width, slotH / b.height);
        const dw = Math.max(10, Math.round(b.width * s));
        const dh = Math.max(10, Math.round(b.height * s));
        ctx.drawImage(b, Math.round((pw - dw) / 2), Math.round(ys[i] - dh / 2), dw, dh);
      }
      if (ws.idCardWithWatermark) {
        drawWatermarkOnContext(ctx, pw, ph, {
          text: ws.wmText.trim() || WATERMARK_PRESETS[0].text,
          style: ws.wmStyle,
          tone: ws.wmTone,
          opacity: 0.24,
        });
      }
    } finally {
      for (const b of bitmaps) b.close();
    }
    return;
  }

  if (ws.stitchLayout === 'grid9') {
    const first = ws.files[0];
    const blob = new Blob([first.bytes], { type: first.mime });
    const bm = await createImageBitmap(blob);
    try {
      const size = 166;
      canvas.width = size;
      canvas.height = size;
      ctx.fillStyle = '#faf6ef';
      ctx.fillRect(0, 0, size, size);
      const s = Math.min(bm.width, bm.height);
      const sx = Math.floor((bm.width - s) / 2);
      const sy = Math.floor((bm.height - s) / 2);
      ctx.drawImage(bm, sx, sy, s, s, 0, 0, size, size);
      // Draw warm paper 3x3 cut lines
      ctx.strokeStyle = 'rgba(250, 246, 239, 0.92)';
      ctx.lineWidth = 2.5;
      for (let i = 1; i < 3; i += 1) {
        const pos = Math.round((size * i) / 3);
        ctx.beginPath();
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, size);
        ctx.moveTo(0, pos);
        ctx.lineTo(size, pos);
        ctx.stroke();
      }
    } finally {
      bm.close();
    }
    return;
  }

  const bitmaps = [];
  try {
    for (const f of ws.files.slice(0, 8)) {
      const bm = await createImageBitmap(new Blob([f.bytes], { type: f.mime }));
      bitmaps.push(bm);
    }
    if (bitmaps.length === 0) return;
    const gap = ws.stitchSpacing === 'warm' ? 5 : 0;
    const pad = ws.stitchSpacing === 'warm' ? 5 : 0;
    if (ws.stitchLayout === 'vertical') {
      const previewW = 140;
      const heights = bitmaps.map((b) => Math.max(16, Math.round((b.height * previewW) / b.width)));
      let totalH = heights.reduce((a, b) => a + b, 0) + gap * Math.max(0, bitmaps.length - 1) + pad * 2;
      const scale = totalH > 168 ? 168 / totalH : 1;
      canvas.width = Math.max(40, Math.round((previewW + pad * 2) * scale));
      canvas.height = Math.max(40, Math.round(totalH * scale));
      ctx.fillStyle = '#faf6ef';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      let y = Math.round(pad * scale);
      const dw = Math.max(10, Math.round(previewW * scale));
      const dx = Math.round(pad * scale);
      for (let i = 0; i < bitmaps.length; i += 1) {
        const dh = Math.max(8, Math.round(heights[i] * scale));
        ctx.drawImage(bitmaps[i], dx, y, dw, dh);
        y += dh + Math.round(gap * scale);
      }
    } else {
      const previewH = 110;
      const widths = bitmaps.map((b) => Math.max(16, Math.round((b.width * previewH) / b.height)));
      let totalW = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, bitmaps.length - 1) + pad * 2;
      const scale = totalW > 286 ? 286 / totalW : 1;
      canvas.width = Math.max(60, Math.round(totalW * scale));
      canvas.height = Math.max(40, Math.round((previewH + pad * 2) * scale));
      ctx.fillStyle = '#faf6ef';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      let x = Math.round(pad * scale);
      const dh = Math.max(10, Math.round(previewH * scale));
      const dy = Math.round(pad * scale);
      for (let i = 0; i < bitmaps.length; i += 1) {
        const dw = Math.max(8, Math.round(widths[i] * scale));
        ctx.drawImage(bitmaps[i], x, dy, dw, dh);
        x += dw + Math.round(gap * scale);
      }
    }
  } finally {
    for (const b of bitmaps) b.close();
  }
}

async function paintLiveWatermarkPreview(canvas) {
  if (!canvas || ws.files.length === 0) return;
  const first = ws.files[0];
  const bm = await createImageBitmap(new Blob([first.bytes], { type: first.mime }));
  try {
    const maxW = 286;
    const maxH = 164;
    const scale = Math.min(maxW / bm.width, maxH / bm.height, 1);
    const w = Math.max(60, Math.round(bm.width * scale));
    const h = Math.max(60, Math.round(bm.height * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(bm, 0, 0, w, h);
    drawWatermarkOnContext(ctx, w, h, {
      text: ws.wmText.trim() || WATERMARK_PRESETS[0].text,
      style: ws.wmStyle,
      tone: ws.wmTone,
      appendDate: ws.wmAppendDate,
      dateText: todayStamp(),
    });
  } finally {
    bm.close();
  }
}

function renderEmptyDropzone() {
  const modeSub = {
    compress: '支持 PNG / JPG / WebP · 批量拖入，原图绝不外传',
    convert: '离线互转 WebP / JPG / PNG · 支持透明底自动补暖白',
    stitch: '拖入多张截图拼长图，或放 1 张美图一键切九宫格',
    watermark: '证件、合同本地加防盗斜角水印，原图绝不离开电脑',
  }[ws.mode];

  return `
    <div class="tbx-dropzone" id="tbx-img-dropzone" role="button" tabindex="0">
      ${PAW_DROP_SVG}
      <div class="tbx-drop-title" id="tbx-img-drop-title">把图片拖给小猫，或点这里选图</div>
      <div class="tbx-drop-sub">${modeSub}</div>
    </div>`;
}

function renderCompactBar() {
  return `
    <div class="tbx-compact-bar" id="tbx-img-compact-drop">
      <button type="button" class="tbx-compact-add" id="btn-img-add-more">+ 再加几张（已选 ${ws.files.length} 张）</button>
      <button type="button" class="tbx-compact-clear" id="btn-img-clear">清空</button>
    </div>`;
}

function renderCompressBody() {
  const summary = ws.compressSummary;
  const resultById = new Map((summary?.results || []).map((r) => [r.id, r]));

  const listHtml = ws.files
    .map((f) => {
      const res = resultById.get(f.id);
      const pct = res ? calcSavedPercent(res.originalBytes, res.outputBytes) : null;
      const rightTag = res
        ? pct > 0
          ? `<span class="tbx-tag-green">-${pct}%</span>`
          : `<span class="tbx-tag-soft">已是最小</span>`
        : `<span class="tbx-tag-soft">待压缩</span>`;
      const sizeText = res
        ? `${formatFileSize(res.originalBytes)} → ${formatFileSize(res.outputBytes)}`
        : `${formatFileSize(f.size)} · ${f.width}×${f.height}`;
      return `
        <div class="tbx-item-row">
          <img class="tbx-thumb-36" src="${f.previewUrl}" alt="" />
          <div class="tbx-item-meta">
            <div class="tbx-item-name" title="${escHtml(f.name)}">${escHtml(f.name)}</div>
            <div class="tbx-item-sub"><span>${sizeText}</span>${rightTag}</div>
          </div>
          ${
            res
              ? `<button type="button" class="tbx-icon-mini" data-img-save-one="${f.id}" title="保存这张">↓</button>`
              : ''
          }
          <button type="button" class="tbx-icon-mini" data-img-remove="${f.id}" title="移除">×</button>
        </div>`;
    })
    .join('');

  let resultBannerHtml = '';
  if (summary && summary.results.length > 0) {
    const fillPct = Math.max(6, Math.min(100, summary.savedPercent));
    const allHit200k =
      ws.compressPreset === 'target200k' && (!summary.missedTarget || summary.missedTarget.length === 0);
    const summaryLeftText = allHit200k
      ? summary.results.length >= 2
        ? `均 ≤ 200KB ✓ · 共省 ${summary.savedPercent}% (${formatFileSize(summary.totalOriginal)} → ${formatFileSize(summary.totalOutput)})`
        : `200KB 过审 ✓ · ${formatFileSize(summary.totalOriginal)} → ${formatFileSize(summary.totalOutput)}`
      : `共瘦身 ${summary.savedPercent}% · ${formatFileSize(summary.totalOriginal)} → ${formatFileSize(summary.totalOutput)}`;
    resultBannerHtml = `
      <div class="tbx-result-banner">
        <div class="tbx-result-top">
          <span>${summaryLeftText}</span>
          <span class="tbx-tag-green">立省 ${formatFileSize(summary.savedBytes)}</span>
        </div>
        <div class="tbx-result-bar"><div class="tbx-result-fill" style="width:${fillPct}%;"></div></div>
      </div>`;
    if (summary.missedTarget && summary.missedTarget.length > 0) {
      const firstMiss = summary.missedTarget[0];
      resultBannerHtml += `
        <div class="tbx-notice-warn">
          已尽力压至 ${formatFileSize(firstMiss.outputBytes)}（保留文字清晰），可切换「极轻瘦身」再压。
        </div>`;
    }
  }

  const single = ws.files.length === 1;
  const hasReady = Boolean(summary && summary.results.length > 0);

  return `
    <div class="tbx-card">
      <div class="tbx-list">${listHtml}</div>
      <div class="tbx-chips-row">
        ${[
          { id: 'balanced', label: '均衡画质' },
          { id: 'target200k', label: '200KB 过审' },
          { id: 'high', label: '高保真' },
          { id: 'lite', label: '极轻瘦身' },
        ]
          .map(
            (p) =>
              `<button type="button" class="tbx-chip ${ws.compressPreset === p.id ? 'active' : ''}" data-comp-preset="${p.id}">${p.label}</button>`,
          )
          .join('')}
      </div>
    </div>
    ${resultBannerHtml}
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-compress-main" ${ws.busy ? 'disabled' : ''}>
        ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
        <span id="tbx-img-busy-label">${
          ws.busy
            ? escHtml(ws.progressText || '处理中…')
            : hasReady
              ? single
                ? '保存图片'
                : `打包保存全部 (${summary.results.length}张)`
              : `开始压缩 (${ws.files.length}张)`
        }</span>
      </button>
      ${
        single
          ? `<button type="button" class="cp-btn" id="btn-img-copy-first" ${ws.busy ? 'disabled' : ''}>复制</button>`
          : `<button type="button" class="cp-btn" id="btn-img-rerun" ${ws.busy ? 'disabled' : ''}>重压</button>`
      }
    </div>`;
}

function renderConvertBody() {
  const summary = ws.convertSummary;
  const resultById = new Map((summary?.results || []).map((r) => [r.id, r]));
  const targetLabel = ws.convertFormat.toUpperCase().replace('JPEG', 'JPG');

  const listHtml = ws.files
    .map((f) => {
      const origFmt = mimeToExt(f.mime).toUpperCase();
      const res = resultById.get(f.id);
      const sizeStr = res
        ? `${formatFileSize(res.originalBytes)} → ${formatFileSize(res.outputBytes)}`
        : formatFileSize(f.size);
      return `
        <div class="tbx-item-row">
          <img class="tbx-thumb-36" src="${f.previewUrl}" alt="" />
          <div class="tbx-item-meta">
            <div class="tbx-item-name" title="${escHtml(f.name)}">${escHtml(f.name)}</div>
            <div class="tbx-item-sub">
              <span class="tbx-tag-soft">${origFmt}</span>
              <span>→</span>
              <span class="tbx-tag-green">${targetLabel}</span>
              <span>${sizeStr}</span>
            </div>
          </div>
          <button type="button" class="tbx-icon-mini" data-img-remove="${f.id}" title="移除">×</button>
        </div>`;
    })
    .join('');

  const single = ws.files.length === 1;
  return `
    <div class="tbx-card">
      <div class="tbx-list">${listHtml}</div>
      <div class="tbx-chips-row">
        ${[
          { id: 'webp', label: 'WebP 推荐' },
          { id: 'jpeg', label: 'JPG 通用' },
          { id: 'png', label: 'PNG 透明' },
        ]
          .map(
            (fmt) =>
              `<button type="button" class="tbx-chip ${ws.convertFormat === fmt.id ? 'active' : ''}" data-conv-fmt="${fmt.id}">${fmt.label}</button>`,
          )
          .join('')}
      </div>
      ${
        ws.convertFormat === 'jpeg'
          ? `<div class="tbx-hint-line">透明背景图转为 JPG 时，会自动用干净纯白铺底。</div>`
          : ''
      }
    </div>
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-convert-main" ${ws.busy ? 'disabled' : ''}>
        ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
        <span id="tbx-img-busy-label">${
          ws.busy
            ? escHtml(ws.progressText || '转换中…')
            : `一键转换并保存 (${ws.files.length}张)`
        }</span>
      </button>
      ${
        single
          ? `<button type="button" class="cp-btn" id="btn-img-copy-convert" ${ws.busy ? 'disabled' : ''}>复制</button>`
          : ''
      }
    </div>`;
}

function renderStitchBody() {
  const isGrid = ws.stitchLayout === 'grid9';
  const isIdA4 = ws.stitchLayout === 'idcardA4';
  const orderStrip = ws.files
    .map(
      (f, idx) => `
      <div class="tbx-order-chip">
        <img src="${f.previewUrl}" alt="" />
        <div class="tbx-order-acts">
          <button type="button" data-stitch-move="${idx}:-1" title="前移">←</button>
          <button type="button" data-stitch-move="${idx}:1" title="后移">→</button>
          <button type="button" data-img-remove="${f.id}" title="移除">×</button>
        </div>
      </div>`,
    )
    .join('');

  return `
    <div class="tbx-card">
      <div class="tbx-preview-box">
        <canvas class="tbx-preview-canvas" id="tbx-stitch-preview"></canvas>
      </div>
      ${ws.files.length > 1 && !isGrid ? `<div class="tbx-order-strip">${orderStrip}</div>` : ''}
      <div class="tbx-chips-row">
        ${[
          { id: 'vertical', label: '竖向长图' },
          { id: 'horizontal', label: '横向拼接' },
          { id: 'grid9', label: '九宫格' },
          { id: 'idcardA4', label: '证件正反A4' },
        ]
          .map(
            (l) =>
              `<button type="button" class="tbx-chip ${ws.stitchLayout === l.id ? 'active' : ''}" data-stitch-layout="${l.id}">${l.label}</button>`,
          )
          .join('')}
      </div>
      ${
        isIdA4
          ? `<div class="tbx-chips-row">
              <button type="button" class="tbx-chip ${ws.idCardWithWatermark ? 'active' : ''}" id="btn-idcard-wm">顺手套不遮字水印</button>
              <button type="button" class="tbx-chip ${ws.idCardLimit200k ? 'active' : ''}" id="btn-idcard-200k">顺手压进 200KB</button>
            </div>`
          : !isGrid
            ? `<div class="tbx-chips-row">
                <button type="button" class="tbx-chip ${ws.stitchSpacing === 'none' ? 'active' : ''}" data-stitch-gap="none">无间距</button>
                <button type="button" class="tbx-chip ${ws.stitchSpacing === 'warm' ? 'active' : ''}" data-stitch-gap="warm">暖白留白</button>
              </div>`
            : `<div class="tbx-hint-line">默认取首张居中切为 3×3 共 9 张正方形美图，一键打包保存。</div>`
      }
    </div>
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-stitch-export" ${ws.busy ? 'disabled' : ''}>
        ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
        <span id="tbx-img-busy-label">${
          ws.busy
            ? escHtml(ws.progressText || '处理中…')
            : isGrid
              ? '导出九宫格 (9张)'
              : isIdA4
                ? '导出证件正反 A4'
                : '导出成品图'
        }</span>
      </button>
      ${
        !isGrid
          ? `<button type="button" class="cp-btn" id="btn-img-stitch-copy" ${ws.busy ? 'disabled' : ''}>复制图片</button>`
          : ''
      }
    </div>`;
}

function renderWatermarkBody() {
  const single = ws.files.length === 1;
  return `
    <div class="tbx-card">
      <div class="tbx-wm-preview-wrap">
        <canvas id="tbx-wm-preview"></canvas>
      </div>
      <div class="tbx-chips-row">
        ${WATERMARK_PRESETS.slice(0, 3)
          .map(
            (p) =>
              `<button type="button" class="tbx-chip ${ws.wmPresetId === p.id ? 'active' : ''}" data-wm-preset="${p.id}">${p.label}</button>`,
          )
          .join('')}
      </div>
      <input type="text" class="tbx-input" id="inp-img-wm-text" maxlength="48" value="${escHtml(ws.wmText)}" placeholder="输入自定义防盗水印文案" />
      <div class="tbx-chips-row">
        <button type="button" class="tbx-chip ${ws.wmStyle === 'tiled' ? 'active' : ''}" data-wm-style="tiled">轻斜铺</button>
        <button type="button" class="tbx-chip ${ws.wmStyle === 'stamp' ? 'active' : ''}" data-wm-style="stamp">居中印章</button>
        <span class="tbx-chip-sep" aria-hidden="true"></span>
        <button type="button" class="tbx-chip ${ws.wmTone === 'gray' ? 'active' : ''}" data-wm-tone="gray">浅灰</button>
        <button type="button" class="tbx-chip ${ws.wmTone === 'light' ? 'active' : ''}" data-wm-tone="light">暖白</button>
        <span class="tbx-chip-sep" aria-hidden="true"></span>
        <button type="button" class="tbx-chip ${ws.wmAppendDate ? 'active' : ''}" id="btn-wm-date">带日期</button>
      </div>
    </div>
    <div class="tbx-actions-row">
      <button type="button" class="cp-btn primary tbx-btn-grow tbx-progress-wrap" id="btn-img-wm-save" ${ws.busy ? 'disabled' : ''}>
        ${ws.busy ? `<span class="tbx-progress-fill" id="tbx-img-busy-fill" style="width:${ws.progressPct}%;"></span>` : ''}
        <span id="tbx-img-busy-label">${
          ws.busy
            ? escHtml(ws.progressText || '处理中…')
            : single
              ? '保存防盗图'
              : `保存防盗图 (${ws.files.length}张)`
        }</span>
      </button>
      ${
        single
          ? `<button type="button" class="cp-btn" id="btn-img-wm-copy" ${ws.busy ? 'disabled' : ''}>复制图片</button>`
          : ''
      }
    </div>`;
}

function bindDragDrop(el, host) {
  if (!el) return;
  el.addEventListener('dragenter', (ev) => {
    ev.preventDefault();
    el.classList.add('dragover');
    const title = el.querySelector('#tbx-img-drop-title');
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
      const title = el.querySelector('#tbx-img-drop-title');
      if (title) title.textContent = '把图片拖给小猫，或点这里选图';
    }
  });
  el.addEventListener('drop', (ev) => {
    ev.preventDefault();
    el.classList.remove('dragover');
    const title = el.querySelector('#tbx-img-drop-title');
    if (title) title.textContent = '把图片拖给小猫，或点这里选图';
    if (ev.dataTransfer?.files?.length) {
      void ingestFiles(ev.dataTransfer.files, host);
    }
  });
}

const catImageStudioPlugin = {
  id: 'cat-image-studio',
  version: '1.0.0',

  renderView(container, host) {
    injectToolboxStyles();
    unbindPasteListener();
    unbindNetListener();
    netListenerBound = () => {
      if (!document.body.contains(container)) {
        unbindNetListener();
        return;
      }
      syncTrustBadgeDom();
    };
    window.addEventListener('online', netListenerBound);
    window.addEventListener('offline', netListenerBound);
    pasteListenerBound = (ev) => {
      if (!document.body.contains(container)) {
        unbindPasteListener();
        return;
      }
      const items = ev.clipboardData?.files;
      if (items && items.length > 0) {
        const imgs = Array.from(items).filter((f) => f.type.startsWith('image/'));
        if (imgs.length > 0) {
          ev.preventDefault();
          void ingestFiles(imgs, host);
        }
      }
    };
    window.addEventListener('paste', pasteListenerBound);

    const hasFiles = ws.files.length > 0;
    let bodyHtml = '';
    if (!hasFiles) {
      bodyHtml = renderEmptyDropzone();
    } else if (ws.mode === 'compress') {
      bodyHtml = renderCompactBar() + renderCompressBody();
    } else if (ws.mode === 'convert') {
      bodyHtml = renderCompactBar() + renderConvertBody();
    } else if (ws.mode === 'stitch') {
      bodyHtml = renderCompactBar() + renderStitchBody();
    } else {
      bodyHtml = renderCompactBar() + renderWatermarkBody();
    }

    container.innerHTML = `
      <div class="tbx-root" data-plugin-view="cat-image-studio">
        <div class="cp-room-bar">
          <button type="button" class="cp-back-btn" id="btn-img-back">‹ 百宝箱</button>
          <button type="button" class="tbx-trust-badge" id="btn-img-trust" title="所有图片仅在你的电脑本地处理，断网也能用，绝不上传服务器">
            ${LOCK_SVG_11}<span id="tbx-img-trust-text">${isCurrentlyOffline() ? '已断网 · 照常可用' : '纯本地 · 零上传'}</span>
          </button>
        </div>

        <div class="tbx-mode-bar" role="tablist">
          ${[
            { id: 'compress', label: '压图' },
            { id: 'convert', label: '转格式' },
            { id: 'stitch', label: '拼长图' },
            { id: 'watermark', label: '加水印' },
          ]
            .map(
              (m) =>
                `<button type="button" role="tab" aria-selected="${ws.mode === m.id}" class="tbx-mode-btn ${ws.mode === m.id ? 'active' : ''}" data-img-mode="${m.id}">${m.label}</button>`,
            )
            .join('')}
        </div>

        ${ws.errorBanner ? `<div class="tbx-notice-err">${escHtml(ws.errorBanner)}</div>` : ''}
        ${bodyHtml}
        <input type="file" id="inp-img-file" accept="image/png,image/jpeg,image/webp,image/bmp,image/gif" multiple style="display:none;" />
      </div>`;

    const fileInput = container.querySelector('#inp-img-file');
    const openPicker = () => {
      void setPanelPinnedBestEffort(true);
      fileInput?.click();
    };
    fileInput?.addEventListener('change', (ev) => {
      const files = ev.target?.files;
      if (files && files.length > 0) {
        void ingestFiles(files, host);
      }
      if (ev.target) ev.target.value = '';
    });

    container.querySelector('#btn-img-back')?.addEventListener('click', () => {
      unbindPasteListener();
      unbindNetListener();
      clearWorkspace(true);
      void setPanelPinnedBestEffort(false);
      host.ui.goBackToToolbox();
    });

    container.querySelector('#btn-img-trust')?.addEventListener('click', () => {
      host.pet.showToast('所有图片仅在你的电脑本地处理，断网也能用，绝不上传服务器');
    });

    container.querySelectorAll('[data-img-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-img-mode');
        if (!next || next === ws.mode) return;
        ws.mode = next;
        ws.errorBanner = '';
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });

    const dropEl = container.querySelector('#tbx-img-dropzone');
    if (dropEl) {
      dropEl.addEventListener('click', openPicker);
      dropEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          openPicker();
        }
      });
      bindDragDrop(dropEl, host);
    }

    const compactDrop = container.querySelector('#tbx-img-compact-drop');
    if (compactDrop) bindDragDrop(compactDrop, host);

    container.querySelector('#btn-img-add-more')?.addEventListener('click', openPicker);
    container.querySelector('#btn-img-clear')?.addEventListener('click', () => {
      clearWorkspace(true);
      host.ui.requestRerender();
    });

    container.querySelectorAll('[data-img-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-img-remove');
        const idx = ws.files.findIndex((f) => f.id === id);
        if (idx >= 0) {
          const [removed] = ws.files.splice(idx, 1);
          if (removed.previewUrl) URL.revokeObjectURL(removed.previewUrl);
          clearResults();
          if (ws.files.length === 0) workerClient.dispose();
          host.ui.requestRerender();
        }
      });
    });

    container.querySelectorAll('[data-img-save-one]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-img-save-one');
        const hit = ws.compressSummary?.results?.find((r) => r.id === id);
        if (!hit) return;
        triggerFileDownload(new Blob([hit.bytes], { type: hit.mime }), hit.filename);
        host.pet.playSound('unlock');
        host.pet.showToast(`已保存 ${hit.filename}`);
      });
    });

    // Compress mode bindings
    container.querySelectorAll('[data-comp-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-comp-preset');
        if (!next) return;
        ws.compressPreset = next;
        ws.compressSummary = null;
        host.pet.playSound('boop');
        void runCompressOrConvert(host, 'compress', false);
      });
    });

    container.querySelector('#btn-img-compress-main')?.addEventListener('click', async () => {
      if (ws.compressSummary && ws.compressSummary.results.length > 0) {
        const saved = await saveOutputs(
          ws.compressSummary.results.map((r) => ({ filename: r.filename, mime: r.mime, bytes: r.bytes })),
          'momoyu-compressed',
        );
        host.pet.playSound('unlock');
        host.pet.showToast(
          saved.mode === 'zip'
            ? `已打包保存 ${saved.count} 张图片（${saved.filename}）`
            : `已保存 ${saved.filename}`,
        );
      } else {
        void runCompressOrConvert(host, 'compress', true);
      }
    });

    container.querySelector('#btn-img-rerun')?.addEventListener('click', () => {
      ws.compressSummary = null;
      void runCompressOrConvert(host, 'compress', false);
    });

    container.querySelector('#btn-img-copy-first')?.addEventListener('click', async () => {
      if (!ws.compressSummary?.results?.length) {
        await runCompressOrConvert(host, 'compress', false);
      }
      const first = ws.compressSummary?.results?.[0];
      if (!first) return;
      const ok = await copyImageBlobToClipboard(new Blob([first.bytes], { type: first.mime }));
      host.pet.playSound('unlock');
      host.pet.showToast(ok ? '已复制到剪贴板，直接粘贴发送！' : '已为你触发直接保存', !ok);
      if (!ok) triggerFileDownload(new Blob([first.bytes], { type: first.mime }), first.filename);
    });

    // Convert mode bindings
    container.querySelectorAll('[data-conv-fmt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ws.convertFormat = btn.getAttribute('data-conv-fmt') || 'webp';
        ws.convertSummary = null;
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-img-convert-main')?.addEventListener('click', () => {
      void runCompressOrConvert(host, 'convert', true);
    });

    container.querySelector('#btn-img-copy-convert')?.addEventListener('click', async () => {
      await runCompressOrConvert(host, 'convert', false);
      const first = ws.convertSummary?.results?.[0];
      if (!first) return;
      const ok = await copyImageBlobToClipboard(new Blob([first.bytes], { type: first.mime }));
      host.pet.playSound('unlock');
      host.pet.showToast(ok ? '转换结果已复制到剪贴板！' : '当前格式已改为直接保存');
      if (!ok) triggerFileDownload(new Blob([first.bytes], { type: first.mime }), first.filename);
    });

    // Stitch & grid mode bindings
    container.querySelectorAll('[data-stitch-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ws.stitchLayout = btn.getAttribute('data-stitch-layout') || 'vertical';
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll('[data-stitch-gap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ws.stitchSpacing = btn.getAttribute('data-stitch-gap') || 'none';
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-idcard-wm')?.addEventListener('click', () => {
      ws.idCardWithWatermark = !ws.idCardWithWatermark;
      host.ui.requestRerender();
    });
    container.querySelector('#btn-idcard-200k')?.addEventListener('click', () => {
      ws.idCardLimit200k = !ws.idCardLimit200k;
      host.ui.requestRerender();
    });

    container.querySelectorAll('[data-stitch-move]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [idxStr, deltaStr] = (btn.getAttribute('data-stitch-move') || '').split(':');
        const idx = Number(idxStr);
        const target = idx + Number(deltaStr);
        if (idx >= 0 && target >= 0 && target < ws.files.length) {
          const tmp = ws.files[idx];
          ws.files[idx] = ws.files[target];
          ws.files[target] = tmp;
          host.ui.requestRerender();
        }
      });
    });

    container.querySelector('#btn-img-stitch-export')?.addEventListener('click', () => {
      void runStitchOrGrid(host, false);
    });
    container.querySelector('#btn-img-stitch-copy')?.addEventListener('click', () => {
      void runStitchOrGrid(host, true);
    });

    // Watermark mode bindings
    const wmCanvas = container.querySelector('#tbx-wm-preview');
    container.querySelectorAll('[data-wm-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-wm-preset');
        const found = WATERMARK_PRESETS.find((p) => p.id === id);
        if (!found) return;
        ws.wmPresetId = found.id;
        ws.wmText = found.text;
        host.pet.playSound('boop');
        host.ui.requestRerender();
      });
    });

    container.querySelector('#inp-img-wm-text')?.addEventListener('input', (ev) => {
      ws.wmText = String(ev.target?.value || '');
      ws.wmPresetId = '';
      if (wmCanvas) void paintLiveWatermarkPreview(wmCanvas);
    });

    container.querySelectorAll('[data-wm-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ws.wmStyle = btn.getAttribute('data-wm-style') || 'tiled';
        host.ui.requestRerender();
      });
    });

    container.querySelectorAll('[data-wm-tone]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ws.wmTone = btn.getAttribute('data-wm-tone') || 'gray';
        host.ui.requestRerender();
      });
    });

    container.querySelector('#btn-wm-date')?.addEventListener('click', () => {
      ws.wmAppendDate = !ws.wmAppendDate;
      host.ui.requestRerender();
    });

    container.querySelector('#btn-img-wm-save')?.addEventListener('click', () => {
      void runWatermarkExport(host, false);
    });
    container.querySelector('#btn-img-wm-copy')?.addEventListener('click', () => {
      void runWatermarkExport(host, true);
    });

    // Paint live WYSIWYG previews asynchronously so UI stays crisp at 60 FPS
    if (hasFiles && ws.mode === 'stitch') {
      const stitchCanvas = container.querySelector('#tbx-stitch-preview');
      if (stitchCanvas) void paintLiveStitchPreview(stitchCanvas);
    }
    if (hasFiles && ws.mode === 'watermark' && wmCanvas) {
      void paintLiveWatermarkPreview(wmCanvas);
    }
  },

  async onDropFiles(fileList, actionId, host) {
    if (!fileList || fileList.length === 0) return;
    if (actionId === 'watermark') {
      ws.mode = 'watermark';
    } else if (actionId === 'idcardA4') {
      ws.mode = 'stitch';
      ws.stitchLayout = 'idcardA4';
    } else {
      ws.mode = 'compress';
      ws.compressPreset = 'target200k';
    }
    clearWorkspace(false);
    await ingestFiles(fileList, host);
    if (actionId === 'target200k' && ws.files.length > 0) {
      await runCompressOrConvert(host, 'compress', false);
    }
  },

  async onDisable() {
    unbindPasteListener();
    unbindNetListener();
    clearWorkspace(true);
    void setPanelPinnedBestEffort(false);
  },
};

export default catImageStudioPlugin;
