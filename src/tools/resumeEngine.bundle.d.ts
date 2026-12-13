export interface ResumeState {
  schemaVersion: number;
  templateId: 'classic' | 'cream';
  printWhitePaper: boolean;
  compactLevel: number;
  showPhoto: boolean;
  photoDataUrl: string;
  basics: {
    name: string;
    role: string;
    phone: string;
    email: string;
    city: string;
    extra: string;
  };
  education: Array<{ id: string; school: string; degree: string; period: string; detail: string }>;
  experiences: Array<{ id: string; org: string; role: string; period: string; bullets: string[] }>;
  projects: Array<{ id: string; name: string; role: string; period: string; bullets: string[] }>;
  skills: string[];
}

export interface ResumeLayout {
  data: ResumeState;
  fillPct: number;
  overflows: boolean;
  pageWidthPt: number;
  pageHeightPt: number;
}

export const RESUME_TEMPLATES: Array<{ id: 'classic' | 'cream'; name: string; subtitle: string; paperBg: string }>;

export function createCampusResumePreset(): ResumeState;
export function createExperiencedResumePreset(): ResumeState;
export function normalizeResumeState(raw: unknown): ResumeState;
export function layoutResumeOnA4(state: ResumeState, overrideCompactLevel?: number | null): ResumeLayout;
export function computeAutoFitCompactLevel(state: ResumeState): number;
export function renderResumeA4Canvas(
  canvas: HTMLCanvasElement,
  state: ResumeState,
  opts?: { layout?: ResumeLayout; widthPx?: number; includeBackgroundAndRules?: boolean },
): Promise<ResumeLayout>;
export function exportResumeA4PdfBytes(state: ResumeState): Promise<Uint8Array>;
export function exportResumeA4PdfBlob(state: ResumeState): Promise<Blob>;
export function todayStamp(d?: Date): string;
