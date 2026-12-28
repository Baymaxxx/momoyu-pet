import {
  Cat,
  Painter,
  ShakeDetector,
  drawEffects,
  effectBounds,
  hasEffect,
  measure,
  pets,
} from '../landing-v2/cursorDemo/purrsorEngine.js';
import type { PurrsorPet } from '../landing-v2/cursorDemo/purrsorData.js';
import { CURSOR_ANIMALS, type CursorAnimalMeta } from '../landing-v2/cursorDemo/catalog';

export interface LiveCursorController {
  setAnimal(id: string): void;
  getAnimalId(): string;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  triggerClip(clip: 'left' | 'right' | 'both' | 'roll' | 'purr' | 'meow' | 'spin' | 'sleep'): void;
  getAnimals(): readonly CursorAnimalMeta[];
  destroy(): void;
}

const measuredCache = new Map<string, Record<string, unknown>>();

function resolvePet(id: string): PurrsorPet {
  return pets.find((p) => p.id === id) ?? pets[0];
}

function ensureMeasured(pet: PurrsorPet): Record<string, unknown> | undefined {
  if (measuredCache.has(pet.id)) return measuredCache.get(pet.id);
  if (pet.id === 'black') return undefined;
  const tbl = measure(pet);
  measuredCache.set(pet.id, tbl);
  return tbl;
}

function fitCanvas(canvas: HTMLCanvasElement & { _k?: number }, w: number, h: number, k: number): void {
  const safeW = Math.max(2, Math.ceil(w));
  const safeH = Math.max(2, Math.ceil(h));
  if (canvas.width === safeW && canvas.height === safeH && canvas._k === k) return;
  canvas.width = safeW;
  canvas.height = safeH;
  canvas._k = k;
  canvas.style.width = `${safeW / k}px`;
  canvas.style.height = `${safeH / k}px`;
}

function placeCanvas(
  canvas: HTMLCanvasElement,
  anchor: [number, number],
  ox: number,
  oy: number,
  k: number,
): [number, number] {
  const left = Math.floor((anchor[0] + ox) * k);
  const top = Math.floor((anchor[1] + oy) * k);
  canvas.style.transform = `translate(${left / k}px, ${top / k}px)`;
  return [anchor[0] * k - left, anchor[1] * k - top];
}

export async function mountLiveCursorOverlay(opts: {
  initialAnimalId?: string;
  lang?: 'zh' | 'en';
  onAnimalChange?: (id: string) => void;
  onPauseChange?: (paused: boolean) => void;
} = {}): Promise<LiveCursorController | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const finePointer = window.matchMedia?.('(pointer: fine)').matches ?? true;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (!finePointer || reducedMotion) return null;

  const isEn = opts.lang === 'en';
  let activeId = opts.initialAnimalId || 'black';
  let paused = false;
  let destroyed = false;

  const layer = document.createElement('div');
  layer.className = 'seo-cursor-layer';
  layer.setAttribute('aria-hidden', 'true');

  const catCanvas = document.createElement('canvas');
  catCanvas.className = 'seo-cursor-canvas';
  const fxCanvas = document.createElement('canvas');
  fxCanvas.className = 'seo-cursor-canvas';
  layer.append(catCanvas, fxCanvas);
  document.body.appendChild(layer);

  let painter: Painter | null = null;
  try {
    painter = await new Painter(catCanvas).ready();
  } catch {
    layer.remove();
    return null;
  }
  if (destroyed) {
    layer.remove();
    return null;
  }

  const fxCtx = fxCanvas.getContext('2d');
  const startPt: [number, number] = [
    Math.max(80, window.innerWidth - 150),
    Math.max(120, window.innerHeight - 130),
  ];
  const initialPet = resolvePet(activeId);
  const cat = new Cat(startPt, initialPet);
  if (initialPet.id !== 'black') {
    cat.dress(initialPet, ensureMeasured(initialPet));
  }
  cat.size = 0.78;
  cat.naps = true;
  cat.yard = { min: [0, 0], max: [window.innerWidth, window.innerHeight] };

  const shakes = new ShakeDetector();
  let pointer: [number, number] = [startPt[0] - 28, startPt[1] - 12];

  // Subtle floating cursor toggle pill
  const pill = document.createElement('div');
  pill.className = 'seo-cursor-pill';
  pill.setAttribute('role', 'region');
  pill.setAttribute('aria-label', isEn ? 'Live cat cursor try-on' : '实时猫咪光标试戴');

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'seo-cursor-pill-btn';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'seo-cursor-pill-swap';
  nextBtn.setAttribute('aria-label', isEn ? 'Switch cursor cat' : '换一只光标小猫');
  nextBtn.textContent = isEn ? 'Next' : '换只猫';

  const EN_NAMES: Record<string, string> = {
    black: 'Heimi',
    calico: 'Huajuan',
    ragdoll: 'Naigai',
    orange: 'Marmalade',
    'brown-dog': 'Puppy',
    pug: 'Pug',
    dachshund: 'Dachshund',
    hamster: 'Hamster',
    bunny: 'Bunny',
  };

  function getAnimalLabel(id: string): string {
    if (isEn) return EN_NAMES[id] || 'Heimi';
    return CURSOR_ANIMALS.find((a) => a.id === id)?.name || '黑米';
  }

  function renderPill(): void {
    const label = getAnimalLabel(activeId);
    toggleBtn.setAttribute('aria-pressed', paused ? 'false' : 'true');
    toggleBtn.innerHTML = `
      <span class="seo-cursor-dot ${paused ? 'is-off' : ''}" aria-hidden="true"></span>
      <span>${
        paused
          ? isEn
            ? 'Resume Cat Cursor'
            : '开启光标小猫'
          : isEn
            ? `Live Cursor: ${label} · Pause`
            : `光标小猫：${label} · 暂停`
      }</span>
    `;
    nextBtn.hidden = paused;
  }

  function setPaused(next: boolean): void {
    paused = next;
    layer.style.display = paused ? 'none' : 'block';
    renderPill();
    opts.onPauseChange?.(paused);
  }

  function setAnimal(id: string): void {
    const pet = resolvePet(id);
    activeId = pet.id;
    cat.dress(pet, ensureMeasured(pet));
    cat.handle('volume');
    if (paused) setPaused(false);
    renderPill();
    opts.onAnimalChange?.(activeId);
  }

  toggleBtn.addEventListener('click', () => setPaused(!paused));
  nextBtn.addEventListener('click', () => {
    const idx = CURSOR_ANIMALS.findIndex((a) => a.id === activeId);
    const next = CURSOR_ANIMALS[(idx + 1) % CURSOR_ANIMALS.length];
    setAnimal(next.id);
  });

  pill.append(toggleBtn, nextBtn);
  document.body.appendChild(pill);
  renderPill();

  const onMove = (e: PointerEvent) => {
    pointer = [e.clientX, e.clientY];
    if (paused) return;
    const shake = shakes.moved(pointer, performance.now() / 1000);
    if (shake) {
      cat.handle('shake', shake === 'hard');
    }
  };
  const onDown = (e: PointerEvent) => {
    if (paused) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.seo-cursor-pill')) return;
    cat.handle('press', e.button === 2 ? 'right' : 'left');
  };
  const onUp = () => {
    if (paused) return;
    cat.handle('release');
  };
  const onWheel = () => {
    if (paused) return;
    cat.handle('scroll');
  };
  const onResize = () => {
    cat.yard = { min: [0, 0], max: [window.innerWidth, window.innerHeight] };
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onDown, { passive: true });
  window.addEventListener('pointerup', onUp, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });

  let rafId = 0;
  let prev = performance.now();
  const loop = (now: number) => {
    if (destroyed) return;
    rafId = window.requestAnimationFrame(loop);
    if (paused || document.hidden || !painter) {
      prev = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
    prev = now;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    cat.step(dt, pointer);
    cat.takeCues();

    const s = cat.scale;
    const g = cat.position;
    const box = cat.box;
    const cw = Math.ceil(box.width * s * dpr) + 4;
    const ch = Math.ceil(box.height * s * dpr) + 4;
    fitCanvas(catCanvas, cw, ch, dpr);
    const origin = placeCanvas(catCanvas, g, box.x * s, box.y * s, dpr);
    painter.draw(cat.frame, s * dpr, origin, [
      0,
      0,
      Math.min(cw, catCanvas.width),
      Math.min(ch, catCanvas.height),
    ]);

    const { clip, progress, frame } = cat;
    const showFx = hasEffect(clip, progress);
    fxCanvas.style.visibility = showFx ? 'visible' : 'hidden';
    if (showFx && fxCtx) {
      const [ex, ey, ew, eh] = effectBounds(clip);
      fitCanvas(fxCanvas, Math.ceil(ew * s * dpr) + 4, Math.ceil(eh * s * dpr) + 4, dpr);
      const fo = placeCanvas(fxCanvas, g, ex * s, ey * s, dpr);
      fxCtx.setTransform(1, 0, 0, 1, 0, 0);
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      fxCtx.setTransform(s * dpr, 0, 0, s * dpr, fo[0], fo[1]);
      drawEffects(fxCtx, clip, progress, frame, {
        area: [-g[0] / s, -g[1] / s, (window.innerWidth - g[0]) / s, (window.innerHeight - g[1]) / s],
      });
    }
  };
  rafId = window.requestAnimationFrame(loop);

  return {
    setAnimal,
    getAnimalId: () => activeId,
    setPaused,
    isPaused: () => paused,
    triggerClip(clip) {
      if (paused) setPaused(false);
      if (clip === 'left' || clip === 'right' || clip === 'both') {
        cat.handle('press', clip);
        window.setTimeout(() => cat.handle('release'), 180);
      } else if (clip === 'roll') {
        cat.handle('perform', 'roll');
      } else if (clip === 'purr') {
        cat.handle('shake', false);
      } else if (clip === 'spin') {
        cat.handle('shake', true);
      } else if (clip === 'meow') {
        cat.handle('volume');
      } else if (clip === 'sleep') {
        cat.start('sleep', 0);
      }
    },
    getAnimals: () => CURSOR_ANIMALS,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      layer.remove();
      pill.remove();
    },
  };
}
