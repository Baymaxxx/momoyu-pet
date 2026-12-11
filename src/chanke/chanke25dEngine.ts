import { emit } from '@tauri-apps/api/event';
import type { PetInteractionEvent, PetInteractionTarget } from '../petInteraction';

export type ChankeSkinId =
  | 'black'
  | 'orangeWhite'
  | 'siamese'
  | 'mackerel-tabby'
  | 'shorthair'
  | 'ragdoll'
  | 'calico'
  | 'tuxedo'
  | 'britishBlue';

export type ChankeKbThemeId = 'classicMilk' | 'retroCream' | 'midnightHacker';

export interface ChankeSkinMeta {
  id: ChankeSkinId;
  labelZh: string;
  emoji: string;
  eyeTheme: string;
  defaultKbTheme: ChankeKbThemeId;
}

export const CHANKE_SKINS: readonly ChankeSkinMeta[] = [
  { id: 'black', labelZh: '经典黑猫', emoji: '🐈‍⬛', eyeTheme: 'neonChartreuse', defaultKbTheme: 'classicMilk' },
  { id: 'orangeWhite', labelZh: '暖橘白猫', emoji: '🍊', eyeTheme: 'warmAmber', defaultKbTheme: 'classicMilk' },
  { id: 'siamese', labelZh: '挖煤暹罗', emoji: '🐾', eyeTheme: 'siameseBlue', defaultKbTheme: 'retroCream' },
  { id: 'mackerel-tabby', labelZh: '复古虎斑', emoji: '🐯', eyeTheme: 'softAmber', defaultKbTheme: 'retroCream' },
  { id: 'shorthair', labelZh: '美国短毛', emoji: '🩶', eyeTheme: 'referenceHazel', defaultKbTheme: 'classicMilk' },
  { id: 'ragdoll', labelZh: '软萌布偶', emoji: '💙', eyeTheme: 'siameseBlue', defaultKbTheme: 'classicMilk' },
  { id: 'calico', labelZh: '甜美三花', emoji: '🌸', eyeTheme: 'warmAmber', defaultKbTheme: 'retroCream' },
  { id: 'tuxedo', labelZh: '绅士奶牛', emoji: '🎩', eyeTheme: 'neonChartreuse', defaultKbTheme: 'midnightHacker' },
  { id: 'britishBlue', labelZh: '胖脸英短', emoji: '🫐', eyeTheme: 'warmAmber', defaultKbTheme: 'classicMilk' },
] as const;

export interface ChankePersistedConfig {
  enabled: boolean;
  skinId: ChankeSkinId;
  kbTheme: ChankeKbThemeId;
}

const STORAGE_KEY = 'momoyu_chanke25d_v1';
export const CHANKE_CONFIG_EVENT = 'momoyu-chanke-config';

export function loadChankeConfig(): ChankePersistedConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ChankePersistedConfig>;
      const validSkin = CHANKE_SKINS.some((s) => s.id === parsed.skinId)
        ? (parsed.skinId as ChankeSkinId)
        : 'black';
      const validKb: ChankeKbThemeId =
        parsed.kbTheme === 'retroCream' || parsed.kbTheme === 'midnightHacker'
          ? parsed.kbTheme
          : 'classicMilk';
      return {
        enabled: parsed.enabled !== false,
        skinId: validSkin,
        kbTheme: validKb,
      };
    }
  } catch {}
  return {
    enabled: true,
    skinId: 'black',
    kbTheme: 'classicMilk',
  };
}

export function saveChankeConfig(cfg: ChankePersistedConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {}
}

export async function broadcastChankeConfig(cfg: ChankePersistedConfig): Promise<void> {
  saveChankeConfig(cfg);
  try {
    await emit(CHANKE_CONFIG_EVENT, cfg);
  } catch {}
}

// Windows Virtual-Key code -> DOM KeyboardEvent.code mapping for KuroRenderer.mapKeyboardEventToCap
const VK_TO_DOM_CODE: Record<number, { code: string; key: string }> = {
  0x08: { code: 'Backspace', key: 'Backspace' },
  0x09: { code: 'Tab', key: 'Tab' },
  0x0d: { code: 'Enter', key: 'Enter' },
  0x10: { code: 'ShiftLeft', key: 'Shift' },
  0x11: { code: 'ControlLeft', key: 'Control' },
  0x12: { code: 'AltLeft', key: 'Alt' },
  0x14: { code: 'CapsLock', key: 'CapsLock' },
  0x1b: { code: 'Escape', key: 'Escape' },
  0x20: { code: 'Space', key: ' ' },
  0x25: { code: 'ArrowLeft', key: 'ArrowLeft' },
  0x26: { code: 'ArrowUp', key: 'ArrowUp' },
  0x27: { code: 'ArrowRight', key: 'ArrowRight' },
  0x28: { code: 'ArrowDown', key: 'ArrowDown' },
  0x2e: { code: 'Delete', key: 'Delete' },
  0x5b: { code: 'MetaLeft', key: 'Meta' },
  0x5c: { code: 'MetaRight', key: 'Meta' },
  0xa0: { code: 'ShiftLeft', key: 'Shift' },
  0xa1: { code: 'ShiftRight', key: 'Shift' },
  0xa2: { code: 'ControlLeft', key: 'Control' },
  0xa3: { code: 'ControlRight', key: 'Control' },
  0xa4: { code: 'AltLeft', key: 'Alt' },
  0xa5: { code: 'AltRight', key: 'Alt' },
  0xba: { code: 'Semicolon', key: ';' },
  0xbb: { code: 'Equal', key: '=' },
  0xbc: { code: 'Comma', key: ',' },
  0xbd: { code: 'Minus', key: '-' },
  0xbe: { code: 'Period', key: '.' },
  0xbf: { code: 'Slash', key: '/' },
  0xc0: { code: 'Backquote', key: '`' },
  0xdb: { code: 'BracketLeft', key: '[' },
  0xdc: { code: 'Backslash', key: '\\' },
  0xdd: { code: 'BracketRight', key: ']' },
  0xde: { code: 'Quote', key: "'" },
};

function vkToKeyboardEventLike(vk: number): { code: string; key: string } {
  if (VK_TO_DOM_CODE[vk]) return VK_TO_DOM_CODE[vk];
  if (vk >= 0x41 && vk <= 0x5a) {
    const ch = String.fromCharCode(vk);
    return { code: `Key${ch}`, key: ch };
  }
  if (vk >= 0x30 && vk <= 0x39) {
    const ch = String.fromCharCode(vk);
    return { code: `Digit${ch}`, key: ch };
  }
  if (vk >= 0x60 && vk <= 0x69) {
    const ch = String(vk - 0x60);
    return { code: `Digit${ch}`, key: ch };
  }
  return { code: '', key: '' };
}

interface KuroSpecGlobal {
  OFFICIAL_TEMPLATES?: Array<{ id: string; skin: Record<string, unknown> }>;
  resolveSkin: (skin: Record<string, unknown>) => Record<string, unknown>;
}

interface KuroRendererGlobal {
  RIG: { canvasWidth: number; canvasHeight: number };
  LEFT_PAW_REST: { x: number; y: number };
  RIGHT_PAW_REST: { x: number; y: number };
  createDefaultState: () => Record<string, any>;
  mapKeyboardEventToCap: (evt: { code: string; key: string }) => {
    id: string;
    xUnits: number;
    widthUnits: number;
    row: number;
    legend?: string;
  };
  triggerKeyTap: (state: Record<string, any>, skin: Record<string, unknown>, cap?: any) => void;
  triggerMouseClick: (state: Record<string, any>, skin: Record<string, unknown>, isRight?: boolean) => void;
  screenQuadPoint: (u: number, v: number) => { x: number; y: number };
  hitTestCat: (pos: { x: number; y: number }, skin: Record<string, unknown>, state: Record<string, any>) => string;
  updateTailHover?: (state: Record<string, any>, skin: Record<string, unknown>, pos: { x: number; y: number }) => void;
  stepPhysicsExtras: (state: Record<string, any>, skin: Record<string, unknown>, pose: string, dt: number) => void;
  preloadDecorations?: (decorations: unknown) => void;
  drawScene: (
    ctx: CanvasRenderingContext2D,
    skin: Record<string, unknown>,
    state: Record<string, any>,
    opts: { kbTheme: string; eyeTheme: string; whiteOutline?: boolean; eyeScale?: number },
  ) => void;
}

declare global {
  interface Window {
    KuroSpec?: KuroSpecGlobal;
    KuroRenderer?: KuroRendererGlobal;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class Chanke25DEngine implements PetInteractionTarget {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly spec: KuroSpecGlobal;
  private readonly renderer: KuroRendererGlobal;
  private readonly resolvedSkins = new Map<string, Record<string, unknown>>();
  private readonly heldCaps = new Map<number, any>();
  private readonly springVel: Record<string, number> = {};

  private config: ChankePersistedConfig;
  private activeSkin: Record<string, unknown> | null = null;
  private activeEyeTheme = 'neonChartreuse';
  private state: Record<string, any>;
  private rafId: number | null = null;
  private running = false;
  private displaySleeping = false;
  private privacyActive = false;
  private dragging = false;
  private lastFrameMs = performance.now();

  private lastActivity = performance.now();
  private lastKeyTime = -10000;
  private lastMouseClickTime = -10000;
  private nextBlinkTime = 2.4;
  private nextEarTwitch = 3.2;

  private petHead = 0;
  private petBody = 0;
  private huntEnergy = 0;
  private shakeEnergy = 0;
  private pointerActive = false;
  private yaw = 0;
  private pitch = 0;
  private gazeX = 0;
  private gazeY = 0;
  private prevGlobalNx: number | null = null;
  private prevGlobalNy: number | null = null;
  private prevGlobalAt = 0;
  private prevCursorRelX: number | null = null;
  private prevCursorRelY: number | null = null;
  private prevCursorAt = 0;
  private prevRelX: number | null = null;
  private prevRelY: number | null = null;
  private moodHappyUntil = 0;
  private moodHuntUntil = 0;
  private moodSleepUntil = 0;
  private onPurrCallback?: (intensity: number) => void;
  private purrWasActive = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialConfig: ChankePersistedConfig,
    onPurr?: (intensity: number) => void,
  ) {
    if (!window.KuroSpec || !window.KuroRenderer) {
      throw new Error('KuroSpec/KuroRenderer not loaded');
    }
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.spec = window.KuroSpec;
    this.renderer = window.KuroRenderer;
    this.config = initialConfig;
    this.onPurrCallback = onPurr;
    this.state = this.renderer.createDefaultState();

    this.loadBuiltinTemplates();
    this.applyConfig(initialConfig);
    void this.loadCuratedSkinsJson();
    this.resize();
  }

  private loadBuiltinTemplates(): void {
    const templates = this.spec.OFFICIAL_TEMPLATES || [];
    for (const tpl of templates) {
      if (tpl && tpl.id && tpl.skin) {
        const resolved = this.spec.resolveSkin(tpl.skin);
        this.renderer.preloadDecorations?.(resolved.decorations);
        this.resolvedSkins.set(tpl.id, resolved);
      }
    }
  }

  private async loadCuratedSkinsJson(): Promise<void> {
    try {
      const resp = await fetch('/chanke/skins.json');
      if (!resp.ok) return;
      const list = (await resp.json()) as Array<{ id: string; skin: Record<string, unknown> }>;
      for (const entry of list) {
        if (!entry || !entry.id || !entry.skin) continue;
        // Skip bitmap-dependent douni skin to stay 100% crisp vector
        if (entry.id === 'xiao-douni') continue;
        const resolved = this.spec.resolveSkin(entry.skin);
        this.renderer.preloadDecorations?.(resolved.decorations);
        this.resolvedSkins.set(entry.id, resolved);
      }
      this.selectSkin(this.config.skinId, this.config.kbTheme);
    } catch {}
  }

  public getConfig(): ChankePersistedConfig {
    return { ...this.config };
  }

  public applyConfig(cfg: ChankePersistedConfig): void {
    this.config = { ...cfg };
    this.selectSkin(cfg.skinId, cfg.kbTheme);
  }

  public selectSkin(skinId: ChankeSkinId, kbTheme?: ChankeKbThemeId): void {
    const meta = CHANKE_SKINS.find((s) => s.id === skinId) || CHANKE_SKINS[0];
    this.config.skinId = meta.id;
    this.config.kbTheme = kbTheme || this.config.kbTheme || meta.defaultKbTheme;
    this.activeEyeTheme = meta.eyeTheme;
    const resolved =
      this.resolvedSkins.get(meta.id) ||
      this.resolvedSkins.get('black') ||
      this.resolvedSkins.values().next().value ||
      null;
    this.activeSkin = resolved;
  }

  public resize(): void {
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 2));
    const logicalW = this.renderer.RIG?.canvasWidth || 360;
    const logicalH = this.renderer.RIG?.canvasHeight || 320;
    this.canvas.width = Math.round(logicalW * dpr);
    this.canvas.height = Math.round(logicalH * dpr);
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.canvas.classList.remove('hidden');
    const loop = (now: number) => {
      if (!this.running) return;
      this.tick(now);
      this.rafId = window.requestAnimationFrame(loop);
    };
    this.rafId = window.requestAnimationFrame(loop);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.canvas.classList.add('hidden');
    if (this.purrWasActive) {
      this.purrWasActive = false;
      this.onPurrCallback?.(0);
    }
  }

  public setDisplaySleeping(sleeping: boolean): void {
    this.displaySleeping = sleeping;
  }

  public setPrivacyMode(active: boolean): void {
    this.privacyActive = active;
    if (active) {
      this.heldCaps.clear();
      this.state.leftPawActive = false;
      this.state.rightPawActive = false;
      this.state.keyGlow = {};
    }
  }

  public onKeyDown(vk: number, repeat = false): void {
    if (this.privacyActive || !this.activeSkin) return;
    const now = performance.now();
    this.lastActivity = now;
    this.lastKeyTime = now;
    this.moodSleepUntil = 0;
    const evt = vkToKeyboardEventLike(vk);
    const cap = this.renderer.mapKeyboardEventToCap(evt);
    this.heldCaps.set(vk, cap);
    if (!repeat) {
      this.renderer.triggerKeyTap(this.state, this.activeSkin, cap);
    }
  }

  public onKeyUp(vk: number): void {
    this.heldCaps.delete(vk);
  }

  public onGlobalMouseMove(nx: number, ny: number): void {
    if (this.privacyActive) return;
    const now = performance.now();
    const mappedX = clamp((nx - 0.5) * 2.1, -1, 1);
    const mappedY = clamp((ny - 0.5) * 1.9, -1, 1);
    this.pointerActive = true;
    this.yaw = mappedX;
    this.pitch = mappedY * 0.85;
    this.gazeX = mappedX;
    this.gazeY = mappedY;

    if (this.prevGlobalNx !== null && this.prevGlobalNy !== null && now - this.prevGlobalAt < 130) {
      const dtSec = Math.max(0.008, (now - this.prevGlobalAt) / 1000);
      const distNorm = Math.hypot(nx - this.prevGlobalNx, ny - this.prevGlobalNy);
      const normSpeed = distNorm / dtSec;
      // Fast cursor shake triggers round boba-eye hunting mode!
      if (normSpeed > 1.85) {
        const boost = (normSpeed - 1.5) * 0.24;
        this.huntEnergy = clamp(this.huntEnergy + boost, 0, 1);
        this.shakeEnergy = clamp(this.shakeEnergy + boost, 0, 1);
        this.lastActivity = now;
      }
      if (normSpeed > 0.9) {
        const dx = (nx - this.prevGlobalNx) * 900;
        this.state.tailFlickXVel = (this.state.tailFlickXVel || 0) + clamp(dx * 0.7, -38, 38);
        this.state.tailAgility = Math.min(1, (this.state.tailAgility || 0) + 0.05);
      }
    }
    this.prevGlobalNx = nx;
    this.prevGlobalNy = ny;
    this.prevGlobalAt = now;
  }

  public onMouseDown(button: string): void {
    if (this.privacyActive || !this.activeSkin) return;
    const now = performance.now();
    this.lastActivity = now;
    this.lastMouseClickTime = now;
    this.moodSleepUntil = 0;
    this.renderer.triggerMouseClick(this.state, this.activeSkin, button === 'right');
  }

  public onWindowCursor(
    relX: number,
    relY: number,
    overCat: boolean,
    driveGazeFallback = false,
  ): void {
    if (this.privacyActive || !this.activeSkin) return;
    const now = performance.now();

    if (driveGazeFallback && Number.isFinite(relX) && Number.isFinite(relY)) {
      const dx = relX - 0.5;
      const dy = relY - 0.42;
      const mappedX = clamp(Math.tanh(dx / 2.2), -1, 1);
      const mappedY = clamp(Math.tanh(dy / 1.9), -1, 1);
      this.pointerActive = true;
      this.yaw = mappedX;
      this.pitch = mappedY * 0.85;
      this.gazeX = mappedX;
      this.gazeY = mappedY;

      if (
        this.prevCursorRelX !== null &&
        this.prevCursorRelY !== null &&
        now - this.prevCursorAt < 180
      ) {
        const dtSec = Math.max(0.012, (now - this.prevCursorAt) / 1000);
        const distRel = Math.hypot(relX - this.prevCursorRelX, relY - this.prevCursorRelY);
        if (distRel > 0.04) {
          this.lastActivity = now;
        }
        const relSpeed = distRel / dtSec;
        // Fast cursor shake triggers round boba-eye hunting mode even before Input Monitoring is granted!
        if (relSpeed > 4.0) {
          const boost = Math.min(0.45, (relSpeed - 3.4) * 0.085);
          this.huntEnergy = clamp(this.huntEnergy + boost, 0, 1);
          this.shakeEnergy = clamp(this.shakeEnergy + boost, 0, 1);
          this.lastActivity = now;
        }
        if (relSpeed > 2.2) {
          const flick = clamp((relX - this.prevCursorRelX) * 48, -32, 32);
          this.state.tailFlickXVel = (this.state.tailFlickXVel || 0) + flick;
          this.state.tailAgility = Math.min(1, (this.state.tailAgility || 0) + 0.04);
        }
      }
      this.prevCursorRelX = relX;
      this.prevCursorRelY = relY;
      this.prevCursorAt = now;
    }

    const logicalW = this.renderer.RIG?.canvasWidth || 360;
    const logicalH = this.renderer.RIG?.canvasHeight || 320;
    // Map full window relX/relY into the centered 360x320 chanke canvas space
    const pos = {
      x: clamp(relX * logicalW, 0, logicalW),
      y: clamp(((relY - 0.1) / 0.9) * logicalH, 0, logicalH),
    };
    if (overCat && relX >= 0 && relX <= 1 && relY >= 0 && relY <= 1) {
      const moved =
        this.prevRelX !== null && this.prevRelY !== null
          ? Math.hypot(relX - this.prevRelX, relY - this.prevRelY)
          : 0;
      const hit = this.renderer.hitTestCat(pos, this.activeSkin, this.state);
      if (moved > 0.008) {
        if (hit === 'head') {
          this.petHead = Math.min(1, this.petHead + 0.18);
          this.lastActivity = now;
        } else if (hit === 'body') {
          this.petBody = Math.min(1, this.petBody + 0.12);
          this.lastActivity = now;
        }
      }
      this.renderer.updateTailHover?.(this.state, this.activeSkin, pos);
      this.prevRelX = relX;
      this.prevRelY = relY;
    } else {
      this.prevRelX = null;
      this.prevRelY = null;
    }
  }

  public onCanvasClick(clientX: number, clientY: number): 'head' | 'body' | 'key' | 'mouse' | 'boop' {
    if (this.privacyActive || !this.activeSkin) return 'boop';
    const now = performance.now();
    this.lastActivity = now;
    this.moodSleepUntil = 0;

    const rect = this.canvas.getBoundingClientRect();
    const logicalW = this.renderer.RIG?.canvasWidth || 360;
    const logicalH = this.renderer.RIG?.canvasHeight || 320;
    const x = rect.width > 2 ? clamp(((clientX - rect.left) / rect.width) * logicalW, 0, logicalW) : logicalW * 0.5;
    const y = rect.height > 2 ? clamp(((clientY - rect.top) / rect.height) * logicalH, 0, logicalH) : logicalH * 0.5;

    const hit = this.renderer.hitTestCat({ x, y }, this.activeSkin, this.state);
    if (hit === 'head') {
      this.petHead = 1.0;
      this.moodHappyUntil = now + 1800;
      this.state.earTwitch = (Math.random() < 0.5 ? -1 : 1) * 1.4;
      return 'head';
    }
    if (hit === 'body') {
      this.petBody = 1.0;
      this.moodHappyUntil = now + 1400;
      this.state.tailAgility = Math.min(1, (this.state.tailAgility || 0) + 0.4);
      return 'body';
    }
    if (y >= 214 && x < 78) {
      this.lastMouseClickTime = now;
      this.renderer.triggerMouseClick(this.state, this.activeSkin, false);
      return 'mouse';
    }
    if (y >= 214 && x >= 78) {
      const col = clamp(Math.floor(((x - 84) / 252) * 10), 0, 9);
      const row = clamp(Math.floor(((y - 220) / 86) * 3), 0, 2);
      const rows = [
        ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
        ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Enter'],
        ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'Space', 'Space', 'KeyB', 'KeyN', 'KeyM', 'Backspace'],
      ];
      const code = rows[row][col] || 'Space';
      const key = code.startsWith('Key') ? code.slice(3) : code === 'Space' ? ' ' : code;
      const cap = this.renderer.mapKeyboardEventToCap({ code, key });
      this.lastKeyTime = now;
      this.renderer.triggerKeyTap(this.state, this.activeSkin, cap);
      return 'key';
    }
    this.huntEnergy = Math.max(this.huntEnergy, 0.78);
    this.state.earTwitch = -1.6;
    return 'boop';
  }

  // PetInteractionTarget implementation (drives both local & cross-desktop friend interactions!)
  public triggerHappyDemo(duration = 3200): void {
    const now = performance.now();
    this.lastActivity = now;
    this.moodSleepUntil = 0;
    this.moodHappyUntil = now + (duration > 40 ? duration : duration * 1000);
    this.petHead = 1.0;
    if (this.activeSkin) {
      this.renderer.triggerKeyTap(this.state, this.activeSkin);
    }
  }

  public triggerChinScratchDemo(duration = 3400): void {
    const now = performance.now();
    this.lastActivity = now;
    this.moodSleepUntil = 0;
    this.moodHappyUntil = now + (duration > 40 ? duration : duration * 1000);
    this.petHead = 1.0;
    this.petBody = 0.85;
    if (this.activeSkin) {
      this.renderer.triggerKeyTap(this.state, this.activeSkin);
      this.renderer.triggerMouseClick(this.state, this.activeSkin, false);
    }
  }

  public triggerCrossDemo(): void {
    const now = performance.now();
    this.lastActivity = now;
    this.huntEnergy = 1.0;
    this.shakeEnergy = 1.0;
    this.moodHuntUntil = now + 2400;
  }

  public triggerBoopDemo(): void {
    const now = performance.now();
    this.lastActivity = now;
    this.huntEnergy = 0.9;
    this.state.earTwitch = 1.8;
    this.moodHuntUntil = now + 1800;
  }

  public triggerDizzyDemo(duration = 3200): void {
    this.triggerCrossDemo();
    this.moodHuntUntil = performance.now() + (duration > 40 ? duration : duration * 1000);
  }

  public triggerSleepDemo(): void {
    this.moodSleepUntil = performance.now() + 8000;
  }

  public triggerCuriousDemo(): void {
    const now = performance.now();
    this.lastActivity = now;
    this.huntEnergy = 1.0;
    this.moodHuntUntil = now + 2600;
    this.yaw = 0;
    this.pitch = -0.18;
  }

  public triggerWakeDemo(): void {
    this.moodSleepUntil = 0;
    this.lastActivity = performance.now();
    this.state.earTwitch = -1.6;
  }

  public callCatByName(): void {
    const now = performance.now();
    this.lastActivity = now;
    this.moodSleepUntil = 0;
    this.pointerActive = true;
    this.yaw = 0;
    this.pitch = -0.15;
    this.gazeX = 0;
    this.gazeY = -0.15;
    this.state.earTwitch = 1.6;
  }

  public applyRemotePet(zone: 'head' | 'chin'): void {
    if (zone === 'chin') this.triggerChinScratchDemo(3000);
    else this.triggerHappyDemo(3000);
  }

  public applyRemoteTap(): void {
    this.triggerBoopDemo();
  }

  public setDragging(dragging: boolean, velX = 0): void {
    this.dragging = dragging;
    if (dragging) {
      this.lastActivity = performance.now();
      this.moodSleepUntil = 0;
      this.state.dragSwingTarget = clamp(-velX * 0.25, -0.95, 0.95);
    } else {
      this.state.dragSwingTarget = 0;
      this.state.dragSwingYTarget = 0;
    }
  }

  public updateDragVelocity(velX: number, velY: number): void {
    if (!this.dragging) return;
    const vx = clamp(-velX * 0.32, -0.95, 0.95);
    const vy = clamp(-velY * 0.26, -0.78, 0.78);
    this.state.dragSwingTarget = clamp((this.state.dragSwingTarget || 0) * 0.6 + vx * 0.65, -0.95, 0.95);
    this.state.dragSwingYTarget = clamp((this.state.dragSwingYTarget || 0) * 0.6 + vy * 0.65, -0.78, 0.78);
  }

  public playFriendInteraction(kind: string): void {
    const now = performance.now();
    this.lastActivity = now;
    this.moodSleepUntil = 0;
    if (kind === 'offer') {
      // Brief surprised boba eyes, then happy petting purr!
      this.huntEnergy = 1.0;
      this.moodHuntUntil = now + 550;
      this.moodHappyUntil = now + 3800;
      window.setTimeout(() => {
        this.petHead = 1.0;
        this.state.tailAgility = 1.0;
      }, 450);
    } else if (kind === 'highfive') {
      this.triggerChinScratchDemo(3400);
    } else {
      this.callCatByName();
      this.triggerHappyDemo(3200);
    }
  }

  public handlePetEvent(ev: PetInteractionEvent): void {
    if (ev.kind === 'drag') {
      this.setDragging(ev.active, ev.vx || 0);
    } else if (ev.kind === 'callName') {
      this.callCatByName();
    } else if (ev.kind === 'pet') {
      this.applyRemotePet(ev.zone);
    }
  }

  private stepSpring(key: string, target: number, dt: number, stiffness: number, damping: number): void {
    let v = this.springVel[key] || 0;
    let x = typeof this.state[key] === 'number' ? this.state[key] : 0;
    const h = dt / 2;
    for (let i = 0; i < 2; i++) {
      v += (stiffness * (target - x) - damping * v) * h;
      x += v * h;
    }
    this.springVel[key] = v;
    this.state[key] = x;
  }

  private tick(nowMs: number): void {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    if (!this.activeSkin || this.displaySleeping || document.hidden) return;

    const st = this.state;
    st.time += dt;

    this.petHead = Math.max(0, this.petHead - dt * 0.52);
    this.petBody = Math.max(0, this.petBody - dt * 0.52);
    this.huntEnergy = Math.max(0, this.huntEnergy - dt * 0.72);
    this.shakeEnergy = Math.max(0, this.shakeEnergy - dt * 0.78);

    if (nowMs < this.moodHappyUntil) {
      this.petHead = Math.max(this.petHead, 0.92);
    }
    if (nowMs < this.moodHuntUntil) {
      this.huntEnergy = Math.max(this.huntEnergy, 1.0);
    }

    const heldList = Array.from(this.heldCaps.values());
    for (const cap of heldList) {
      st.keyGlow[cap.id] = 1.0;
    }
    for (const gk of Object.keys(st.keyGlow)) {
      if (!heldList.some((c) => c.id === gk)) {
        st.keyGlow[gk] = Math.max(0, st.keyGlow[gk] - dt * 3.8);
        if (st.keyGlow[gk] <= 0.01) delete st.keyGlow[gk];
      }
    }

    st.tailPhase += dt * (this.huntEnergy > 0.25 ? 5.6 : 2.8);
    if (st.time >= this.nextEarTwitch) {
      st.earTwitch = (Math.random() < 0.5 ? -1 : 1) * 1.6;
      this.nextEarTwitch = st.time + 2.4 + Math.random() * 4.2;
    }

    const idleSec = (nowMs - this.lastActivity) / 1000;
    const isSleeping =
      this.privacyActive ||
      nowMs < this.moodSleepUntil ||
      (!this.dragging && heldList.length === 0 && idleSec > 28);

    if (!isSleeping && this.petHead < 0.35) {
      if (st.time >= this.nextBlinkTime) {
        const el = st.time - this.nextBlinkTime;
        if (el < 0.08) st.blinkProgress = el / 0.08;
        else if (el < 0.17) st.blinkProgress = 1 - (el - 0.08) / 0.09;
        else {
          st.blinkProgress = 0;
          this.nextBlinkTime = st.time + 2.6 + Math.random() * 2.4;
        }
      }
    } else {
      st.blinkProgress += (0 - st.blinkProgress) * Math.min(1, dt * 10);
    }

    let tYaw = this.pointerActive ? this.yaw : Math.sin(st.time * 0.72) * 0.14;
    let tPitch = this.pointerActive ? this.pitch : 0;
    let tHunt = 0;
    let tPetH = 0;
    let tPetB = 0;
    let tSleep = 0;
    let tEarFold = 0;
    let tHind = 0;
    let tSquash = 1;
    let tHeadY = 0;
    let effectivePose = 'idle';
    st.tailTypingTarget = 0;

    if (this.privacyActive) {
      effectivePose = 'sleep';
      tSleep = 1;
      tYaw = 0;
      tPitch = 0.28;
      tHeadY = 4;
      tEarFold = 0.38;
      st.leftPawActive = false;
      st.rightPawActive = false;
    } else if (this.dragging) {
      effectivePose = 'drag';
      tYaw = 0;
      tPitch = 0;
      st.leftPawActive = false;
      st.rightPawActive = false;
    } else {
      const recentKey = heldList.length > 0 || nowMs - this.lastKeyTime < 220;
      const recentMouse = nowMs - this.lastMouseClickTime < 340;
      if (recentKey) {
        effectivePose = 'typing';
        tPitch = Math.max(tPitch, 0.22);
        tSquash = 0.97;
      }
      if (!recentKey && !recentMouse) {
        st.leftPawActive = false;
        st.rightPawActive = false;
      } else if (recentMouse && !recentKey) {
        st.rightPawActive = false;
      }
      if (heldList.length >= 3) {
        const c3 = heldList[2];
        st.hindFoot = this.renderer.screenQuadPoint(
          1 - (c3.xUnits + c3.widthUnits * 0.5),
          1 - (c3.row + 0.5) / 5,
        );
        tHind = 1;
      }
      if (heldList.length >= 4) {
        const c4 = heldList[3];
        st.tailTipGoal = this.renderer.screenQuadPoint(
          1 - (c4.xUnits + c4.widthUnits * 0.5),
          1 - (c4.row + 0.5) / 5,
        );
        st.tailTypingTarget = 1;
      }
      if (this.petHead > 0.08) {
        tPetH = this.petHead;
        tEarFold = Math.max(tEarFold, this.petHead * 0.78);
        tSquash = Math.min(tSquash, 1 - this.petHead * 0.05);
        tHeadY = Math.max(tHeadY, this.petHead * 3);
      }
      if (this.petBody > 0.08) {
        tPetB = this.petBody;
        tEarFold = Math.max(tEarFold, this.petBody * 0.45);
        tSquash = Math.min(tSquash, 1 - this.petBody * 0.04);
      }
      if (this.huntEnergy > 0.12 && this.petHead < 0.25) {
        tHunt = this.huntEnergy;
        tSquash = Math.min(tSquash, 1 - this.huntEnergy * 0.1);
        tHeadY = Math.max(tHeadY, this.huntEnergy * 7);
        tEarFold = Math.max(tEarFold, this.huntEnergy * 0.45);
      }
      if (isSleeping) {
        effectivePose = 'sleep';
        tSleep = nowMs < this.moodSleepUntil ? 1 : Math.min(1, (idleSec - 28) / 3.0);
        tPitch = 0.35 * tSleep;
        tHeadY = 6 * tSleep;
        tEarFold = 0.32 * tSleep;
      }
    }

    // Subtle purr audio feedback while petting head
    const wantPurr = !this.privacyActive && tPetH > 0.25;
    if (wantPurr) {
      this.purrWasActive = true;
      this.onPurrCallback?.(Math.min(0.75, tPetH * 0.7));
    } else if (this.purrWasActive) {
      this.purrWasActive = false;
      this.onPurrCallback?.(0);
    }

    // Natural real-time hunt eyes: normal expressive eyes at rest, round boba eyes when shaking mouse!
    st.huntLocked = false;
    st.shakeHunt = this.shakeEnergy;

    const k = Math.min(1, dt * 9);
    const lerp = (a: number, b: number) => a + (b - a) * k;
    st.huntIntensity = lerp(st.huntIntensity, tHunt);
    const hunt = clamp(st.huntIntensity, 0, 1);
    const headK = 88 + hunt * 75;
    const headC = 14.5 + hunt * 4.5;

    this.stepSpring('headYaw', clamp(tYaw, -1, 1), dt, headK, headC);
    this.stepSpring('headPitch', clamp(tPitch, -1, 1), dt, headK, headC);
    this.stepSpring('bodyTilt', tYaw * 0.04, dt, 90, 14);
    this.stepSpring(
      'headTilt',
      st.bodyTilt * 0.45 + st.headYaw * (0.11 + hunt * 0.05) - st.headYaw * st.headPitch * 0.04,
      dt,
      130,
      16,
    );
    this.stepSpring('eyeGazeX', (this.pointerActive ? this.gazeX : tYaw) * 0.88, dt, 210 + hunt * 80, 21);
    this.stepSpring('eyeGazeY', (this.pointerActive ? this.gazeY : tPitch) * 0.85, dt, 210 + hunt * 80, 21);

    st.petHead = lerp(st.petHead, tPetH);
    st.petBody = lerp(st.petBody, tPetB);
    st.sleepiness = lerp(st.sleepiness, tSleep);
    st.earFold = lerp(st.earFold, tEarFold);
    st.earTwitch = lerp(st.earTwitch, 0);
    st.bodySquash = lerp(st.bodySquash, tSquash);
    st.headOffsetY = lerp(st.headOffsetY, tHeadY);
    st.hindFootActive = lerp(st.hindFootActive, tHind);

    this.renderer.stepPhysicsExtras(st, this.activeSkin, effectivePose, dt);

    if (!st.leftPawActive) {
      st.leftPaw.x = lerp(st.leftPaw.x, this.renderer.LEFT_PAW_REST.x);
      st.leftPaw.y = lerp(st.leftPaw.y, this.renderer.LEFT_PAW_REST.y);
    }
    if (!st.rightPawActive) {
      st.rightPaw.x = lerp(st.rightPaw.x, this.renderer.RIGHT_PAW_REST.x);
      st.rightPaw.y = lerp(st.rightPaw.y, this.renderer.RIGHT_PAW_REST.y);
    }

    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.renderer.drawScene(this.ctx, this.activeSkin, st, {
      kbTheme: this.config.kbTheme,
      eyeTheme: this.activeEyeTheme,
      whiteOutline: true,
      eyeScale: 1.12,
    });
  }
}
