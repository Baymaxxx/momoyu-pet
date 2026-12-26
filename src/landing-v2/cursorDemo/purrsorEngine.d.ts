import type { PurrsorClip, PurrsorPet } from './purrsorData.js';

export interface PurrsorFrame {
  pose: number[];
  heading: number;
  pet: PurrsorPet;
  spinner: number | null;
}

export interface PurrsorBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export declare const clips: Record<string, PurrsorClip>;
export declare const pets: PurrsorPet[];
export declare const ranges: Record<string, unknown>;
export declare const restHeading: number;
export declare const dotRadius: number;
export declare const markReach: number;

export declare function pose(pet: PurrsorPet, clip: string, u: number): number[];
export declare function measure(pet: PurrsorPet): Record<string, unknown>;
export declare function dressed(pet: PurrsorPet, taste: Record<string, unknown>): PurrsorPet;
export declare function uniforms(
  frame: PurrsorFrame,
  density: number,
  origin: [number, number],
): Float32Array;
export declare function effectBounds(clip: string): [number, number, number, number];
export declare function hasEffect(clip: string, u: number): boolean;
export declare function drawEffects(
  c: CanvasRenderingContext2D,
  clip: string,
  u: number,
  frame: PurrsorFrame,
  options?: { area?: [number, number, number, number]; still?: boolean },
): void;
export declare function write(
  c: CanvasRenderingContext2D,
  word: string,
  height: number,
  width: number,
  color: string,
): void;
export declare function drawSkeleton(
  c: CanvasRenderingContext2D,
  frame: PurrsorFrame,
  density: number,
  origin: [number, number],
  lineScale?: number,
): void;

export declare class Cat {
  size: number;
  shrink: number;
  pointerWidth: number;
  yard: { min: [number, number]; max: [number, number] } | null;
  naps: boolean;
  calm: boolean;
  isLoading: boolean;
  isDragging: boolean;
  isHolding: boolean;
  isOverText: boolean;
  feel: { chase: number; stretch: number; turn: number };
  pointer: [number, number];
  anchor: [number, number];
  camp: [number, number];
  pressedAt: [number, number];
  body: { x: { x: number; v: number }; y: { x: number; v: number }; position: [number, number] };
  base: string;
  baseTime: number;
  action: string | null;
  actionTime: number;
  still: number;
  rest: number;

  constructor(at: [number, number], pet?: PurrsorPet);
  readonly pet: PurrsorPet;
  readonly scale: number;
  readonly position: [number, number];
  readonly heading: number;
  readonly clip: string;
  readonly progress: number;
  readonly isBusy: boolean;
  readonly isAsleep: boolean;
  readonly box: PurrsorBox;
  readonly frame: PurrsorFrame;

  dress(pet: PurrsorPet, table?: Record<string, unknown>): void;
  handle(
    event: 'press' | 'release' | 'scroll' | 'volume' | 'shake' | 'loading' | 'perform',
    detail?: unknown,
  ): void;
  start(clip: string, time?: number): void;
  takeCues(): Array<'meow' | 'purr'>;
  jump(at: [number, number]): void;
  step(elapsed: number, pointer: [number, number]): void;
}

export declare class ShakeDetector {
  moved(point: [number, number], time: number): 'gentle' | 'hard' | null;
}

export declare class Painter {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  constructor(canvas: HTMLCanvasElement);
  ready(): Promise<Painter>;
  draw(
    frame: PurrsorFrame,
    density: number,
    origin: [number, number],
    area?: [number, number, number, number],
  ): void;
}

export declare class Mark {
  shown(shape: 'dot' | 'target' | 'beam' | 'picture'): number;
  width(picture?: number): number;
  step(dt: number, towards: 'dot' | 'target' | 'beam' | 'picture'): boolean;
  draw(c: CanvasRenderingContext2D): void;
}

export declare class YarnBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  grabbed: boolean;
  constructor(x: number, y: number, radius?: number);
  contains(px: number, py: number, pad?: number): boolean;
  moveTo(px: number, py: number, dt: number): void;
  bat(fromX: number, fromY: number, strength?: number): void;
  step(dt: number, bounds: { left: number; top: number; right: number; bottom: number }): void;
  draw(c: CanvasRenderingContext2D): void;
}
