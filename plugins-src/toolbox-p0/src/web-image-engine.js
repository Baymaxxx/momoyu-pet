/**
 * 摸摸鱼官网免安装压图工坊 & 桌面剪贴板一键压图共享纯前端图像引擎（MIT + Apache-2.0，零 GPL）
 */
import {
  WATERMARK_PRESETS,
  detectImageMime,
  drawWatermarkOnContext,
  mimeToExt,
} from './cat-image-studio/imageUiHelpers.js';
import {
  calcSavedPercent,
  copyImageBlobToClipboard,
  formatFileSize,
  saveOutputs,
  todayStamp,
  triggerFileDownload,
} from './shared/download.js';
import { LazyWorkerClient } from './shared/workerRunner.js';

const INLINED_IMAGE_WORKER_SRC =
  typeof __MOMOYU_IMAGE_WORKER_SRC__ !== 'undefined' ? __MOMOYU_IMAGE_WORKER_SRC__ : '';

export function createToolboxImageWorkerClient() {
  return new LazyWorkerClient(() => INLINED_IMAGE_WORKER_SRC, null);
}

export {
  WATERMARK_PRESETS,
  detectImageMime,
  drawWatermarkOnContext,
  mimeToExt,
  calcSavedPercent,
  copyImageBlobToClipboard,
  formatFileSize,
  saveOutputs,
  todayStamp,
  triggerFileDownload,
};
