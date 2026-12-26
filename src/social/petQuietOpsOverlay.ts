import type { KuroCatEngine } from '../catEngine';
import {
  clampTouchQuote,
  evaluateTouchNoteTrigger,
  getCachedOpsMoodPack,
  getQuietCatMode,
  loadOpsMoodPack,
  loadTouchNoteGateState,
  recordWeeklyHeadPet,
  saveTouchNoteGateState,
  shouldTriggerCloudHeart,
} from './opsMoodPack';

export interface PetQuietOpsController {
  onHeadTouched: (opts?: { force?: boolean; quoteOverride?: string }) => boolean;
  onCloudPetDelta: (delta: number, opts?: { force?: boolean }) => boolean;
  clearActiveVisuals: () => void;
  destroy: () => void;
}

function resolveCatHeadAnchor(
  stageEl: HTMLElement,
  engine: KuroCatEngine | null,
): { headCenterX: number; headTopY: number; headRadius: number } {
  const rect = stageEl.getBoundingClientRect();
  const fallbackW = rect.width || window.innerWidth || 320;
  const fallbackH = rect.height || window.innerHeight || 280;
  try {
    const raw = engine as unknown as {
      getViewportTransform?: () => { offsetX: number; offsetY: number; uniformScale: number };
      spinePoint?: (t: number, breath: number) => { x: number; y: number };
    } | null;
    if (raw && typeof raw.getViewportTransform === 'function' && typeof raw.spinePoint === 'function') {
      const { offsetX, offsetY, uniformScale } = raw.getViewportTransform();
      const head = raw.spinePoint(0.24, 0);
      const scale = Number.isFinite(uniformScale) && uniformScale > 0 ? uniformScale : 1;
      const headCenterX = offsetX + head.x * scale;
      const headCenterY = offsetY + head.y * scale;
      const headRadius = 56 * scale;
      const headTopY = headCenterY - headRadius * 1.15;
      if (Number.isFinite(headCenterX) && Number.isFinite(headTopY)) {
        return { headCenterX, headTopY, headRadius };
      }
    }
  } catch {
    // fallback below
  }
  return {
    headCenterX: fallbackW * 0.5,
    headTopY: Math.max(46, fallbackH * 0.24),
    headRadius: Math.min(fallbackW, fallbackH) * 0.18,
  };
}

export function createPetQuietOpsController(
  stageEl: HTMLElement,
  getEngine: () => KuroCatEngine | null,
  onLayoutChange?: () => void,
): PetQuietOpsController {
  let lastHeartAt = 0;
  let activeNoteEl: HTMLElement | null = null;
  let activeNoteTimer: number | null = null;
  const activeHearts = new Set<HTMLElement>();

  // Preload Layer A ops mood pack silently (falls back to built-in default if offline)
  void loadOpsMoodPack();

  const clearActiveVisuals = (): void => {
    if (activeNoteTimer !== null) {
      window.clearTimeout(activeNoteTimer);
      activeNoteTimer = null;
    }
    if (activeNoteEl) {
      activeNoteEl.remove();
      activeNoteEl = null;
      onLayoutChange?.();
    }
    for (const h of activeHearts) {
      h.remove();
    }
    activeHearts.clear();
  };

  const onCloudPetDelta = (delta: number, opts?: { force?: boolean }): boolean => {
    const quietMode = getQuietCatMode();
    const nowMs = Date.now();
    const allowed = shouldTriggerCloudHeart({
      quietMode,
      delta,
      nowMs,
      lastTriggeredAt: lastHeartAt,
      force: opts?.force,
    });
    if (!allowed) return false;
    lastHeartAt = nowMs;

    const anchor = resolveCatHeadAnchor(stageEl, getEngine());
    const count = delta >= 2 ? 2 : 1;
    const baseX = Math.min(
      (stageEl.clientWidth || window.innerWidth || 320) - 24,
      anchor.headCenterX + anchor.headRadius * 0.62,
    );
    const baseY = Math.max(14, anchor.headTopY - 8);

    for (let i = 0; i < count; i++) {
      const heart = document.createElement('span');
      heart.className = `pet-cloud-heart${i === 1 ? ' is-second' : ''}`;
      heart.setAttribute('aria-hidden', 'true');
      heart.style.left = `${Math.round(baseX + i * 12)}px`;
      heart.style.top = `${Math.round(baseY - i * 8)}px`;
      heart.innerHTML =
        '<svg viewBox="0 0 16 16" width="13" height="13" fill="#ff8370" aria-hidden="true">' +
        '<path d="M8 13.7C7.7 13.7 7.4 13.6 7.2 13.4C4.2 10.9 2 8.9 2 6.2C2 4.1 3.6 2.5 5.6 2.5C6.7 2.5 7.5 3 8 3.8C8.5 3 9.3 2.5 10.4 2.5C12.4 2.5 14 4.1 14 6.2C14 8.9 11.8 10.9 8.8 13.4C8.6 13.6 8.3 13.7 8 13.7Z"/>' +
        '</svg>';
      stageEl.appendChild(heart);
      activeHearts.add(heart);
      window.setTimeout(() => {
        heart.remove();
        activeHearts.delete(heart);
      }, 1550 + i * 240);
    }
    return true;
  };

  const onHeadTouched = (opts?: { force?: boolean; quoteOverride?: string }): boolean => {
    recordWeeklyHeadPet();
    const quietMode = getQuietCatMode();
    if (quietMode) return false;

    const gateState = loadTouchNoteGateState();
    const decision = evaluateTouchNoteTrigger({
      quietMode,
      state: gateState,
      pack: getCachedOpsMoodPack(),
      forceShow: opts?.force,
    });
    if (!decision.show) return false;
    saveTouchNoteGateState(decision.nextState);

    const text = clampTouchQuote(opts?.quoteOverride || decision.quote || '');
    if (!text) return false;

    if (activeNoteTimer !== null) {
      window.clearTimeout(activeNoteTimer);
      activeNoteTimer = null;
    }
    if (activeNoteEl) {
      activeNoteEl.remove();
      activeNoteEl = null;
    }

    const note = document.createElement('div');
    note.id = 'momoyu-touch-note';
    note.className = 'pet-note pet-touch-note ui-motion';
    note.setAttribute('role', 'status');
    note.setAttribute('aria-live', 'polite');
    note.textContent = text;
    // Share the native headroom apron. Appending inside the stage would move
    // the note back down onto the ears whenever the OS expands the window.
    document.body.appendChild(note);
    activeNoteEl = note;
    onLayoutChange?.();

    // 220ms fade-in + 2600ms stay + 360ms fade-out = 3180ms total
    activeNoteTimer = window.setTimeout(() => {
      note.classList.add('is-leaving');
      activeNoteTimer = window.setTimeout(() => {
        if (activeNoteEl === note) activeNoteEl = null;
        note.remove();
        onLayoutChange?.();
        activeNoteTimer = null;
      }, 380);
    }, 2820);

    return true;
  };

  const onQuietChanged = (ev: Event): void => {
    const detail = (ev as CustomEvent<{ enabled?: boolean }>).detail;
    if (detail?.enabled || getQuietCatMode()) {
      clearActiveVisuals();
    }
  };

  const onStorage = (ev: StorageEvent): void => {
    if (ev.key === 'momoyu_quiet_cat_mode_v1' && ev.newValue === '1') {
      clearActiveVisuals();
    }
  };

  window.addEventListener('momoyu-quiet-mode-changed', onQuietChanged);
  window.addEventListener('storage', onStorage);

  // QA verification hook (never auto-runs in production default state)
  (window as unknown as Record<string, unknown>).__MOMOYU_PHASE2_TEST__ = {
    triggerCloudHeart: (delta = 2) => onCloudPetDelta(delta, { force: true }),
    triggerTouchNote: (quote?: string) => onHeadTouched({ force: true, quoteOverride: quote }),
    clear: () => clearActiveVisuals(),
    isQuietMode: () => getQuietCatMode(),
  };

  return {
    onHeadTouched,
    onCloudPetDelta,
    clearActiveVisuals,
    destroy: () => {
      clearActiveVisuals();
      window.removeEventListener('momoyu-quiet-mode-changed', onQuietChanged);
      window.removeEventListener('storage', onStorage);
    },
  };
}
