/**
 * 供官网 /tools/ 与 /tools/receipt/ 复用的创意小票纯前端引擎入口
 */
export {
  RECEIPT_BACKDROPS,
  RECEIPT_TEMPLATES,
  computeReceiptTotals,
  createTemplatePreset,
  formatReceiptDateTime,
  formatReceiptSerial,
} from './warm-receipt-maker/receiptModel.js';
export {
  exportReceiptPngBlob,
  renderReceiptCanvas,
} from './warm-receipt-maker/receiptCanvas.js';
export { triggerBlobDownload, todayStamp } from './shared/canvasKit.js';
