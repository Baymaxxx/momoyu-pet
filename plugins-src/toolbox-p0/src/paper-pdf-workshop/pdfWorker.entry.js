/**
 * 暖纸 PDF 小作坊（paper-pdf-workshop）Web Worker 入口
 * 把 pdf-lib 全部合并、拆页、图片转 PDF 与水印叠层放到独立后台线程执行，
 * 确保 10 份多页 PDF 合并也不会阻塞桌面主猫渲染与面板交互。
 */
import {
  applyWatermarkToPdf,
  imagesToPdf,
  inspectPdf,
  mergeAndReorderPdfs,
  mergeInvoicesNUp,
  splitPdfExtract,
  splitPdfIntoChunks,
} from './pdfEngine.js';

self.onmessage = async (ev) => {
  const { id, op, payload } = ev.data || {};
  const postProgress = (progress) => {
    self.postMessage({ id, type: 'progress', progress });
  };
  try {
    if (op === 'inspect') {
      const result = await inspectPdf(payload.bytes, payload.name);
      self.postMessage({ id, type: 'result', result });
      return;
    }
    if (op === 'merge') {
      const result = await mergeAndReorderPdfs(payload.docs, payload.pagePlan, postProgress);
      self.postMessage({ id, type: 'result', result }, [result.bytes.buffer]);
      return;
    }
    if (op === 'mergeNUp') {
      const result = await mergeInvoicesNUp(
        payload.docs,
        payload.pagePlan,
        payload.nUp,
        postProgress,
      );
      self.postMessage({ id, type: 'result', result }, [result.bytes.buffer]);
      return;
    }
    if (op === 'splitExtract') {
      const result = await splitPdfExtract(
        payload.bytes,
        payload.name,
        payload.pageIndices,
        payload.rotations || {},
      );
      self.postMessage({ id, type: 'result', result }, [result.bytes.buffer]);
      return;
    }
    if (op === 'splitChunks') {
      const results = await splitPdfIntoChunks(
        payload.bytes,
        payload.name,
        payload.chunkSize,
        postProgress,
      );
      const transfer = results.map((r) => r.bytes.buffer);
      self.postMessage({ id, type: 'result', result: results }, transfer);
      return;
    }
    if (op === 'imagesToPdf') {
      const result = await imagesToPdf(payload.images, payload.options, postProgress);
      self.postMessage({ id, type: 'result', result }, [result.bytes.buffer]);
      return;
    }
    if (op === 'watermark') {
      const result = await applyWatermarkToPdf(
        payload.bytes,
        payload.name,
        payload.watermarkPngBytes,
        payload.options,
        postProgress,
      );
      self.postMessage({ id, type: 'result', result }, [result.bytes.buffer]);
      return;
    }
    throw new Error(`未知 PDF 操作指令: ${op}`);
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
