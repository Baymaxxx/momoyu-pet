export interface ReceiptBackdropMeta {
  id: string;
  label: string;
  bg: string;
  swatch: string;
  isDark: boolean;
}

export interface ReceiptTemplateMeta {
  id: 'workday' | 'adoption' | 'commission' | 'memory';
  label: string;
  badge: string;
}

export interface ReceiptItem {
  name: string;
  valueText: string;
  amount: number;
  qty: number;
}

export interface ReceiptModel {
  templateId: 'workday' | 'adoption' | 'commission' | 'memory';
  backdropId: string;
  tilted: boolean;
  shopName: string;
  dateTime: string;
  serialNo: string;
  sumMode: 'mood' | 'currency' | 'status' | 'count';
  items: ReceiptItem[];
  totalLabel: string;
  totalCustomValue: string;
  stampText: string;
  footerNote: string;
  qrText: string;
  petPhotoUrl: string;
  petPhotoStyle: 'polaroid' | 'dither';
}

export interface ReceiptTotals {
  mode: string;
  items: Array<{ name: string; rightText: string; numericValue: number }>;
  totalLabel: string;
  totalDisplay: string;
  numericSum: number;
}

export const RECEIPT_BACKDROPS: ReceiptBackdropMeta[];
export const RECEIPT_TEMPLATES: ReceiptTemplateMeta[];
export function createTemplatePreset(templateId: ReceiptModel['templateId'], now?: Date): ReceiptModel;
export function computeReceiptTotals(receipt: ReceiptModel): ReceiptTotals;
export function formatReceiptDateTime(now?: Date): string;
export function formatReceiptSerial(now?: Date, seq?: number): string;
export function renderReceiptCanvas(
  canvas: HTMLCanvasElement,
  receipt: ReceiptModel,
  opts?: { scale?: 1 | 2; defaultCatImageSrc?: string },
): Promise<HTMLCanvasElement>;
export function exportReceiptPngBlob(
  receipt: ReceiptModel,
  opts?: { scale?: 1 | 2; defaultCatImageSrc?: string },
): Promise<Blob>;
export function triggerBlobDownload(blob: Blob, filename: string): void;
export function todayStamp(d?: Date): string;
