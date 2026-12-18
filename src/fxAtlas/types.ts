import type { CatSkinConfig } from '../catSkins';
import type { EquippedAccessories } from '../handover2d/handoverDuelState';

export type HandoverGagId = 'dustball' | 'box_shove' | 'pancake_drop';
export type HandoverGagPref = 'random' | HandoverGagId;

export type FxCategory = 'handover' | 'visit' | 'prop';
export type FxPackStyle = 'flat' | 'universal';
export type FxZLayer = 'behind-kb' | 'front-kb';

/**
 * Draw box coordinates in the 840x880 @2x reference stage (groundY = 628).
 * Scaled automatically at runtime to match 65% (420x440), 98-key (480x450),
 * or 108-key (540x456) logical stages.
 */
export interface FxDrawBox {
  w: number;
  h: number;
  cx: number;
  bottomY: number;
}

/** [x, y, rotationRad, scale] in pack frame pixel coordinates (or normalized if <= 1). */
export type FxAccessoryAnchorTuple = [number, number, number, number];

export interface FxAccessoryKeyframe {
  frame: number;
  headTop?: FxAccessoryAnchorTuple;
  face?: FxAccessoryAnchorTuple;
  neck?: FxAccessoryAnchorTuple;
  hideFace?: boolean;
}

export interface FxAccessoryAnchors {
  keyframes: FxAccessoryKeyframe[];
}

export interface FxInterpolatedAnchors {
  headTop: FxAccessoryAnchorTuple | null;
  face: FxAccessoryAnchorTuple | null;
  neck: FxAccessoryAnchorTuple | null;
  hideFace: boolean;
}

export interface FxPackEntry {
  packId: string;
  category: FxCategory;
  style: FxPackStyle;
  actors: string[];
  atlasFile: string;
  frameWidth: number;
  frameHeight: number;
  cols: number;
  rows: number;
  frameCount: number;
  fps: number;
  zLayer: FxZLayer;
  anchor: [number, number];
  drawBox: FxDrawBox;
  sfxFile: string | null;
  hitStopFrames?: number[];
  hitStopMs?: number;
  accessoryAnchors?: FxAccessoryAnchors;
  sha256?: string;
  bytes?: number;
  edgeSpillPct?: number;
}

export interface FxAudioEntry {
  file: string;
  bytes?: number;
  sha256?: string;
  durationSec?: number;
  lufs?: number;
  truePeakDb?: number;
}

export interface FxComedyGagAssetRef {
  file: string;
  sha256?: string;
  bytes?: number;
  width?: number;
  height?: number;
  cols?: number;
  rows?: number;
  frameCount?: number;
  fps?: number;
}

export interface FxCatalogV1 {
  schemaVersion: 1;
  generatedAt?: string;
  baseUrl?: string;
  cdnBaseUrl?: string;
  packCount?: number;
  audioCount?: number;
  packs: FxPackEntry[];
  audio?: FxAudioEntry[];
  comedyGags?: Record<string, unknown> | FxComedyGagAssetRef[];
}

export type FxDrawableImage = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

export interface FxPlayOptions {
  slotId?: string;
  pack: FxPackEntry;
  bitmap: FxDrawableImage;
  zLayerOverride?: FxZLayer;
  drawBoxOverride?: Partial<FxDrawBox>;
  flipX?: boolean;
  loop?: boolean;
  /** Play a fixed number of full loops (e.g. 3 loops for 8-frame Tier 1 clips) before completing. */
  loopCount?: number;
  /** Smoothly fade out opacity over the final N milliseconds before completing. */
  fadeOutMs?: number;
  playbackRate?: number;
  hitStopMs?: number;
  tintSkin?: CatSkinConfig | null;
  accessories?: EquippedAccessories | null;
  sfxMuted?: boolean;
  sfxVolume?: number;
  sfxCueFrame?: number;
  onFrame?: (frameIndex: number, progress01: number) => void;
  onComplete?: () => void;
}

export interface FxAccessoryRenderRequest {
  ctx: CanvasRenderingContext2D;
  anchors: FxInterpolatedAnchors;
  accessories: EquippedAccessories;
  drawRect: { x: number; y: number; w: number; h: number };
  pack: FxPackEntry;
  frameIndex: number;
}

export interface FxPlaybackSnapshot {
  slotId: string;
  packId: string;
  zLayer: FxZLayer;
  frameIndex: number;
  frameCount: number;
  progress01: number;
  isHitStopped: boolean;
  finished: boolean;
}
