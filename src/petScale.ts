// Pet scale UI slider maps 0%–100% linearly to native 0.20–0.60
const PET_SCALE_MIN = 0.2;
const PET_SCALE_MAX = 0.6;
export function scaleToSliderPct(scale: number): number {
  const clamped = Math.max(PET_SCALE_MIN, Math.min(PET_SCALE_MAX, scale));
  return Math.round(((clamped - PET_SCALE_MIN) / (PET_SCALE_MAX - PET_SCALE_MIN)) * 100);
}
export function sliderPctToScale(pct: number): number {
  const clamped = Math.max(0, Math.min(100, pct));
  return Number((PET_SCALE_MIN + (clamped / 100) * (PET_SCALE_MAX - PET_SCALE_MIN)).toFixed(3));
}

export const DEFAULT_PET_SCALE = sliderPctToScale(60);
