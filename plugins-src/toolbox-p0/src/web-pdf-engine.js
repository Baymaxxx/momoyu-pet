/**
 * 摸摸鱼官网免安装暖纸 PDF 小作坊共享纯前端 PDF 引擎（MIT + Apache-2.0，零 GPL）
 */
import {
  PDF_WATERMARK_PRESETS,
  classifyPdfError,
  parsePageRangeExpression,
} from './paper-pdf-workshop/pdfUiHelpers.js';
import {
  generateChineseWatermarkPng,
  renderPdfThumbnailsProgressive,
} from './paper-pdf-workshop/pdfRenderEngine.js';
import {
  formatFileSize,
  saveOutputs,
  todayStamp,
  triggerFileDownload,
} from './shared/download.js';
import { LazyWorkerClient } from './shared/workerRunner.js';

const INLINED_PDF_WORKER_SRC =
  typeof __MOMOYU_PDF_WORKER_SRC__ !== 'undefined' ? __MOMOYU_PDF_WORKER_SRC__ : '';

export function createToolboxPdfWorkerClient() {
  return new LazyWorkerClient(() => INLINED_PDF_WORKER_SRC, null);
}

export {
  PDF_WATERMARK_PRESETS,
  classifyPdfError,
  parsePageRangeExpression,
  generateChineseWatermarkPng,
  renderPdfThumbnailsProgressive,
  formatFileSize,
  saveOutputs,
  todayStamp,
  triggerFileDownload,
};
