export interface CopybookState {
  mode: 'tian' | 'mi' | 'poem' | 'english';
  content: string;
  repeatPerRow: boolean;
  gridColorId: 'green' | 'red' | 'gray';
  traceLevelId: 'light' | 'standard' | 'blank';
  densityId: 'large' | 'standard' | 'compact';
  poemPinyin: boolean;
  englishFontStyle: 'hengshui' | 'italic';
  englishPaletteId: 'classic' | 'gray';
  headerTitle: string;
  headerMeta: string;
  sampleIdx: number;
}

export interface CopybookLayout {
  state: CopybookState;
  marginMm: number;
  marginPt: number;
  pageWidthPt: number;
  pageHeightPt: number;
  pages: Array<{ pageIndex: number; mode: string; rows: unknown[] }>;
}

export const COPYBOOK_MARGIN_MM: number;
export const COPYBOOK_MODES: Array<{ id: CopybookState['mode']; label: string; desc: string }>;
export const GRID_COLOR_PRESETS: Array<{ id: CopybookState['gridColorId']; label: string; stroke: string; guide: string; swatch: string }>;
export const ENGLISH_LINE_PALETTES: Array<{ id: CopybookState['englishPaletteId']; label: string; swatch: string }>;
export const TRACE_OPACITY_LEVELS: Array<{ id: CopybookState['traceLevelId']; label: string; alpha: number; blankAfterFirst: boolean }>;
export const DENSITY_LEVELS: Array<{ id: CopybookState['densityId']; label: string; cols: number }>;
export const COPYBOOK_SAMPLES: Record<CopybookState['mode'], Array<{ id?: string; title: string; content: string }>>;

export function createDefaultCopybookState(mode?: CopybookState['mode']): CopybookState;
export function normalizeCopybookState(raw: unknown): CopybookState;
export function buildCopybookPages(state: CopybookState): CopybookLayout;
export function renderCopybookPageToCanvas(
  canvas: HTMLCanvasElement,
  layout: CopybookLayout,
  pageIndex: number,
  opts?: { includeGrid?: boolean; widthPx?: number },
): void;
export function exportCopybookA4PdfBytes(state: CopybookState): Promise<Uint8Array>;
export function exportCopybookA4PdfBlob(state: CopybookState): Promise<Blob>;
export function todayStamp(d?: Date): string;
