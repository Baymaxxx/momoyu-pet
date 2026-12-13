export interface CardThemeMeta {
  id: 'cream' | 'obsidian' | 'bamboo' | 'terracotta';
  label: string;
  bg: string;
  soft: string;
  ink: string;
  ink2: string;
  accent: string;
  accentText: string;
  markBg: string;
  rule: string;
  dotColor: string;
  swatch: string;
  isDark: boolean;
}

export interface CardOptions {
  themeId: CardThemeMeta['id'];
  coverLayout: 'editorial' | 'minimal';
  includeCover: boolean;
  kicker: string;
  author: string;
  tagsText: string;
  showMomoyuBadge: boolean;
  scale?: 1 | 2;
}

export interface ParsedKnowledgeCard {
  kind: 'cover' | 'body';
  pageLabel: string;
  sectionNo?: string;
  titleRuns: Array<{ text: string; highlight: boolean }>;
  titlePlain: string;
  subtitleRuns?: Array<{ text: string; highlight: boolean }>;
  subtitlePlain?: string;
  kicker?: string;
  tags?: string[];
  blocks?: Array<{
    type: 'paragraph' | 'bullet' | 'quote' | 'subheading';
    marker?: string;
    ordered?: boolean;
    runs: Array<{ text: string; highlight: boolean }>;
  }>;
  charCount: number;
  isDense: boolean;
  pageIndex: number;
  totalPages: number;
}

export const CARD_THEMES: CardThemeMeta[];
export const DEFAULT_CARD_OPTIONS: CardOptions;
export const DEFAULT_DEMO_NOTE: string;
export function parseNoteToCards(rawText: string, options?: Partial<CardOptions>): ParsedKnowledgeCard[];
export function autoSplitDenseNote(rawText: string, maxChars?: number): string;
export function renderKnowledgeCardCanvas(
  canvas: HTMLCanvasElement,
  card: ParsedKnowledgeCard,
  options?: Partial<CardOptions>,
): HTMLCanvasElement;
export function exportSingleCardPngBlob(
  card: ParsedKnowledgeCard,
  options?: Partial<CardOptions>,
): Promise<Blob>;
export function exportAllCardsZipBlob(
  cards: ParsedKnowledgeCard[],
  options?: Partial<CardOptions>,
  onProgress?: (done: number, total: number) => void,
): Promise<{ zipBlob: Blob; fileCount: number; entries: Array<{ name: string; bytes: Uint8Array }> }>;
export function triggerBlobDownload(blob: Blob, filename: string): void;
export function todayStamp(d?: Date): string;
