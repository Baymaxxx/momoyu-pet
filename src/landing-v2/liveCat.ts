import { KuroCatEngine } from '../catEngine';
import { DEFAULT_BUILTIN_CATS } from '../catSkins';
export { catAudio } from '../audio';

export function setBreed(engine: KuroCatEngine, id: string) {
  engine.setCatAppearance(id, DEFAULT_BUILTIN_CATS.find(c => c.id === id) ?? null);
}

export function createCat(canvas: HTMLCanvasElement, mode: 'viewer' | 'cat') {
  const engine = new KuroCatEngine(canvas, { embedded: false });
  engine.setKeyboardConfig('65', mode, true);
  engine.setRenderScale(mode === 'viewer' ? 1.23 : 0.95);
  engine.showKeyBubbles = false;
  setBreed(engine, 'ragdoll');
  canvas.classList.add('live');
  return engine;
}
