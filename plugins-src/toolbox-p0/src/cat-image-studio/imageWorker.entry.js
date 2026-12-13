/**
 * 猫爪压图工坊（cat-image-studio）Web Worker 入口
 * 由 esbuild 打包为独立 classic IIFE 字符串内联到插件入口，
 * 保证在 Layer C OTA、MSIX Lazy Chunk、macOS WKWebView 与 Windows WebView2 100% 离线可用。
 */
import {
  batchCompressImages,
  composeIdCardA4,
  createBrowserCanvasAdapter,
  sliceImageGrid,
  stitchImages,
  watermarkSingleImage,
} from './imageEngine.js';

let cachedWasmBytes = null;

function createWorkerAdapter(wasmUrl, inlineWasmBytes) {
  return createBrowserCanvasAdapter({
    async getWebpWasmBytes() {
      if (inlineWasmBytes) {
        cachedWasmBytes = inlineWasmBytes;
      }
      if (cachedWasmBytes) return cachedWasmBytes;
      if (!wasmUrl) return null;
      const resp = await fetch(wasmUrl);
      if (!resp.ok) throw new Error(`离线 WebP 编码器加载失败 (${resp.status})`);
      cachedWasmBytes = await resp.arrayBuffer();
      return cachedWasmBytes;
    },
  });
}

self.onmessage = async (ev) => {
  const { id, op, payload } = ev.data || {};
  const postProgress = (progress) => {
    self.postMessage({ id, type: 'progress', progress });
  };
  try {
    const adapter = createWorkerAdapter(payload?.wasmUrl || '', payload?.wasmBytes || null);
    if (op === 'batchCompress') {
      const result = await batchCompressImages(payload.inputs, payload.options, adapter, postProgress);
      const transfer = result.results.map((r) => r.bytes.buffer);
      self.postMessage({ id, type: 'result', result }, transfer);
      return;
    }
    if (op === 'batchWatermark') {
      const inputs = payload.inputs || [];
      const results = [];
      const errors = [];
      for (let i = 0; i < inputs.length; i += 1) {
        postProgress({ done: i, total: inputs.length, currentName: inputs[i].name });
        try {
          const out = await watermarkSingleImage(inputs[i], payload.options, adapter);
          results.push(out);
        } catch (err) {
          errors.push({
            id: inputs[i].id || inputs[i].name,
            name: inputs[i].name || `第 ${i + 1} 张`,
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
      postProgress({ done: inputs.length, total: inputs.length, currentName: '' });
      const transfer = results.map((r) => r.bytes.buffer);
      self.postMessage({ id, type: 'result', result: { results, errors } }, transfer);
      return;
    }
    if (op === 'stitch') {
      const result = await stitchImages(payload.inputs, payload.options, adapter, postProgress);
      self.postMessage({ id, type: 'result', result }, [result.bytes.buffer]);
      return;
    }
    if (op === 'grid') {
      const result = await sliceImageGrid(payload.input, payload.options, adapter);
      const transfer = result.tiles.map((t) => t.bytes.buffer);
      self.postMessage({ id, type: 'result', result }, transfer);
      return;
    }
    if (op === 'idCardA4') {
      const result = await composeIdCardA4(payload.inputs, payload.options, adapter);
      self.postMessage({ id, type: 'result', result }, [result.bytes.buffer]);
      return;
    }
    throw new Error(`未知图像处理指令: ${op}`);
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
