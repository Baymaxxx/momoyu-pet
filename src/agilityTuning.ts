export interface CatAgilityTuning {
  slimFactor: number;
  eyeLiveliness: number;
  bodyAgility: number;
  catchlightAlways: boolean;
}

export const DEFAULT_AGILITY_TUNING: CatAgilityTuning = {
  slimFactor: 0.84,
  eyeLiveliness: 1.25,
  bodyAgility: 1.22,
  catchlightAlways: true,
};

export const LEGACY_AGILITY_TUNING: CatAgilityTuning = {
  slimFactor: 1.0,
  eyeLiveliness: 1.0,
  bodyAgility: 1.0,
  catchlightAlways: false,
};

export const AGILITY_STORAGE_KEY = 'momoyu_agility_v1';
export const AGILITY_EVENT_NAME = 'momoyu-agility-changed';

export function normalizeAgilityTuning(raw?: Partial<CatAgilityTuning> | null): CatAgilityTuning {
  return {
    slimFactor:
      typeof raw?.slimFactor === 'number' && Number.isFinite(raw.slimFactor)
        ? Math.max(0.72, Math.min(1.0, raw.slimFactor))
        : DEFAULT_AGILITY_TUNING.slimFactor,
    eyeLiveliness:
      typeof raw?.eyeLiveliness === 'number' && Number.isFinite(raw.eyeLiveliness)
        ? Math.max(0.75, Math.min(1.5, raw.eyeLiveliness))
        : DEFAULT_AGILITY_TUNING.eyeLiveliness,
    bodyAgility:
      typeof raw?.bodyAgility === 'number' && Number.isFinite(raw.bodyAgility)
        ? Math.max(0.75, Math.min(1.5, raw.bodyAgility))
        : DEFAULT_AGILITY_TUNING.bodyAgility,
    catchlightAlways:
      typeof raw?.catchlightAlways === 'boolean'
        ? raw.catchlightAlways
        : DEFAULT_AGILITY_TUNING.catchlightAlways,
  };
}

export function loadSavedAgilityTuning(): CatAgilityTuning {
  try {
    const raw = window.localStorage.getItem(AGILITY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AGILITY_TUNING };
    return normalizeAgilityTuning(JSON.parse(raw) as Partial<CatAgilityTuning>);
  } catch {
    return { ...DEFAULT_AGILITY_TUNING };
  }
}

export function saveAgilityTuning(tuning: CatAgilityTuning): CatAgilityTuning {
  const norm = normalizeAgilityTuning(tuning);
  try {
    window.localStorage.setItem(AGILITY_STORAGE_KEY, JSON.stringify(norm));
  } catch {
    // ignore storage errors
  }
  return norm;
}
