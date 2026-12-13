export interface LazyWorkerClient {
  readonly isAlive: boolean;
  run<T = any>(
    op: string,
    payload: Record<string, any>,
    options?: { transfer?: Transferable[]; onProgress?: (p: any) => void },
  ): Promise<T>;
  dispose(): void;
}

export interface WatermarkPreset {
  id: string;
  label: string;
  text: string;
}

export const WATERMARK_PRESETS: WatermarkPreset[];
export function createToolboxImageWorkerClient(): LazyWorkerClient;
export function detectImageMime(bytes: Uint8Array, fallbackMime?: string): string;
export function drawWatermarkOnContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts?: Record<string, any>,
): void;
export function mimeToExt(mime: string): string;
export function calcSavedPercent(beforeBytes: number, afterBytes: number): number;
export function copyImageBlobToClipboard(blob: Blob): Promise<boolean>;
export function formatFileSize(bytes: number): string;
export function saveOutputs(
  entries: Array<{ filename: string; mime?: string; bytes?: Uint8Array; blob?: Blob }>,
  zipPrefix?: string,
): Promise<{ mode: string; filename: string; count?: number }>;
export function todayStamp(): string;
export function triggerFileDownload(blob: Blob, filename: string): string;
