import type { LazyWorkerClient } from './imageEngine.bundle';

export interface PdfWatermarkPreset {
  id: string;
  label: string;
  text: string;
}

export const PDF_WATERMARK_PRESETS: PdfWatermarkPreset[];
export function createToolboxPdfWorkerClient(): LazyWorkerClient;
export function classifyPdfError(err: unknown, name?: string): string;
export function parsePageRangeExpression(
  expr: string,
  totalPages: number,
  options?: Record<string, any>,
): { ok: boolean; indices: number[]; error?: string };
export function generateChineseWatermarkPng(options?: Record<string, any>): Promise<Uint8Array>;
export function renderPdfThumbnailsProgressive(
  pdfBytes: Uint8Array,
  opts?: { baseUrl?: string; maxWidth?: number },
  onThumb?: (thumb: { pageIndex: number; dataUrl: string; width: number; height: number }) => void,
): { cancel: () => void; done: Promise<void> };
export function formatFileSize(bytes: number): string;
export function saveOutputs(
  entries: Array<{ filename: string; mime?: string; bytes?: Uint8Array; blob?: Blob }>,
  zipPrefix?: string,
): Promise<{ mode: string; filename: string; count?: number }>;
export function todayStamp(): string;
export function triggerFileDownload(blob: Blob, filename: string): string;
