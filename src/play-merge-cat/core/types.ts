/**
 * 《合成大摸鱼》核心层纯类型定义（零 DOM 依赖，H5 与微信小游戏同源复用）
 */

export type CatSpeciesKey = 'black' | 'calico' | 'ragdoll';

export type SoundEffectName =
  | 'drop'
  | 'thock'
  | 'merge'
  | 'meow'
  | 'purr'
  | 'fanfare'
  | 'gameover';

export interface SoundAdapter {
  play(effect: SoundEffectName, intensity?: number): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
}

/** 贴图接口：兼容浏览器 HTMLImageElement 与微信小游戏 wx.createImage() 返回对象 */
export interface SpriteImageLike {
  readonly width: number;
  readonly height: number;
  readonly complete?: boolean;
}

export interface SpriteAtlas {
  black?: SpriteImageLike | null;
  calico?: SpriteImageLike | null;
  ragdoll?: SpriteImageLike | null;
}

/** 最小化 Canvas 2D 上下文接口，保证 core/ 不直接依赖 DOM Lib 类型 */
export interface Canvas2DContextLike {
  canvas?: { width: number; height: number };
  fillStyle: string | CanvasGradientLike;
  strokeStyle: string | CanvasGradientLike;
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  globalAlpha: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  save(): void;
  restore(): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void;
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number, counterclockwise?: boolean): void;
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean,
  ): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  setLineDash(segments: number[]): void;
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradientLike;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): CanvasGradientLike;
  drawImage(
    image: unknown,
    dx: number,
    dy: number,
    dw?: number,
    dh?: number,
  ): void;
  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  strokeText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): { width: number };
}

export interface CanvasGradientLike {
  addColorStop(offset: number, color: string): void;
}

export type TierVisualKind =
  | 'dried-fish'
  | 'yarn-ball'
  | 'keycap'
  | 'cardboard-box'
  | 'cat-black'
  | 'cat-calico'
  | 'cat-ragdoll'
  | 'seaside-emperor';

export interface TierSpec {
  readonly level: number; // 1..8
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly badge: string;
  readonly radius: number;
  readonly mass: number;
  readonly score: number;
  readonly kind: TierVisualKind;
  readonly species?: CatSpeciesKey;
  readonly bgFill: string;
  readonly bgHighlight: string;
  readonly ringColor: string;
  readonly outlineColor: string;
  readonly soundEffect: SoundEffectName;
  readonly bubbles: readonly string[];
}

export interface PhysicsBody {
  id: number;
  tier: number; // 1..8
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  angle: number;
  angularVelocity: number;
  scaleX: number;
  scaleY: number;
  scaleVelX: number;
  scaleVelY: number;
  age: number;
  spawnGrace: number;
  dangerTime: number;
  mergedFlag: boolean;
  flashTimer: number;
}

export interface MergeEvent {
  readonly newBodyId: number;
  readonly tier: number;
  readonly x: number;
  readonly y: number;
  readonly scoreGain: number;
  readonly combo: number;
  readonly firstUnlockRedeem: boolean;
}

export type ParticleKind = 'spark' | 'heart' | 'star' | 'ring' | 'bubble';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  strokeColor?: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  strokeColor: string;
  fontSize: number;
  life: number;
  maxLife: number;
}

export interface BubbleNotice {
  id: number;
  speaker: string;
  text: string;
  accentColor: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export type AccessoryKind = 'sunglasses' | 'shell-clip' | 'mini-ring';

export interface RedeemCodeInfo {
  readonly code: string;
  readonly accessoryId: AccessoryKind;
  readonly accessoryName: string;
  readonly accessoryEmoji: string;
  readonly triggerTier: number;
  readonly triggerTierName: string;
}

export interface RankInfo {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly stamp: string;
  readonly beatPercent: number;
  readonly accentColor: string;
}

export type GamePhase = 'playing' | 'gameover';

export interface GameSnapshot {
  readonly phase: GamePhase;
  readonly score: number;
  readonly bestScore: number;
  readonly maxTier: number;
  readonly maxTierName: string;
  readonly currentTier: number;
  readonly nextTier: number;
  readonly combo: number;
  readonly maxCombo: number;
  readonly mergeCount: number;
  readonly dropCount: number;
  readonly dangerRatio: number; // 0..1
  readonly redeemCode: RedeemCodeInfo | null;
  readonly rank: RankInfo;
  readonly unlockedTiers: readonly number[];
  readonly activeBubble: BubbleNotice | null;
}

export interface BoardDimensions {
  readonly width: number;
  readonly height: number;
  readonly wallLeft: number;
  readonly wallRight: number;
  readonly floorY: number;
  readonly dangerLineY: number;
  readonly dropY: number;
}
