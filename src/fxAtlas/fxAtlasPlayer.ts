import type { CatSkinConfig } from '../catSkins';
import type { EquippedAccessories } from '../handover2d/handoverDuelState';
import { getSharedFxAssetCache, type FxAssetCache } from './fxAssetCache';
import type {
  FxAccessoryAnchorTuple,
  FxAccessoryAnchors,
  FxAccessoryRenderRequest,
  FxDrawableImage,
  FxInterpolatedAnchors,
  FxPackEntry,
  FxPlayOptions,
  FxPlaybackSnapshot,
  FxZLayer,
} from './types';

export const REF_STAGE_W_2X = 840;
export const REF_STAGE_H_2X = 880;
export const DEFAULT_HIT_STOP_MS = 70;

interface ActiveFxSlot {
  slotId: string;
  pack: FxPackEntry;
  sourceBitmap: FxDrawableImage;
  tintedCanvas: HTMLCanvasElement | null;
  zLayer: FxZLayer;
  drawBox: { w: number; h: number; cx: number; bottomY: number };
  flipX: boolean;
  loop: boolean;
  loopCount: number;
  loopsCompleted: number;
  fadeOutMs: number;
  playbackRate: number;
  hitStopMs: number;
  hitStopRemainingMs: number;
  hitStoppedFrames: Set<number>;
  accessories: EquippedAccessories | null;
  startedAtMs: number;
  lastStepMs: number;
  elapsedAnimMs: number;
  currentFrame: number;
  finished: boolean;
  sfxMuted: boolean;
  sfxVolume: number;
  sfxCueFrame: number;
  sfxTriggered: boolean;
  onFrame?: (frameIndex: number, progress01: number) => void;
  onComplete?: () => void;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpTuple(
  a: FxAccessoryAnchorTuple | undefined,
  b: FxAccessoryAnchorTuple | undefined,
  t: number,
): FxAccessoryAnchorTuple | null {
  if (!a && !b) return null;
  if (!a) return [...b!] as FxAccessoryAnchorTuple;
  if (!b) return [...a] as FxAccessoryAnchorTuple;
  return [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
    lerp(a[3], b[3], t),
  ];
}

/**
 * Linearly interpolates accessory anchor keyframes (headTop / face / neck)
 * for the given floating-point frame index.
 */
export function interpolateAccessoryAnchors(
  anchors: FxAccessoryAnchors | undefined,
  frameFloat: number,
): FxInterpolatedAnchors | null {
  const kfs = anchors?.keyframes;
  if (!kfs || kfs.length === 0) return null;

  const sorted = kfs.length <= 1 ? kfs : [...kfs].sort((a, b) => a.frame - b.frame);
  if (frameFloat <= sorted[0].frame) {
    const first = sorted[0];
    return {
      headTop: first.headTop ? ([...first.headTop] as FxAccessoryAnchorTuple) : null,
      face: first.face ? ([...first.face] as FxAccessoryAnchorTuple) : null,
      neck: first.neck ? ([...first.neck] as FxAccessoryAnchorTuple) : null,
      hideFace: Boolean(first.hideFace),
    };
  }
  const last = sorted[sorted.length - 1];
  if (frameFloat >= last.frame) {
    return {
      headTop: last.headTop ? ([...last.headTop] as FxAccessoryAnchorTuple) : null,
      face: last.face ? ([...last.face] as FxAccessoryAnchorTuple) : null,
      neck: last.neck ? ([...last.neck] as FxAccessoryAnchorTuple) : null,
      hideFace: Boolean(last.hideFace),
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (frameFloat >= k0.frame && frameFloat <= k1.frame) {
      const span = Math.max(0.0001, k1.frame - k0.frame);
      const t = (frameFloat - k0.frame) / span;
      return {
        headTop: lerpTuple(k0.headTop, k1.headTop, t),
        face: lerpTuple(k0.face, k1.face, t),
        neck: lerpTuple(k0.neck, k1.neck, t),
        hideFace: Boolean(k0.hideFace || (t > 0.5 && k1.hideFace)),
      };
    }
  }
  return null;
}

/**
 * Computes destination rectangle in logical canvas coordinates from the
 * 840x880 @2x reference drawBox, scaling cleanly for 65% / 98 / 108 stages.
 */
export function computeStageDrawRect(
  drawBox: { w: number; h: number; cx: number; bottomY: number },
  logicalW: number,
  logicalH: number,
): { x: number; y: number; w: number; h: number } {
  const refLogicalW = REF_STAGE_W_2X / 2; // 420
  const refLogicalH = REF_STAGE_H_2X / 2; // 440
  const scaleX = logicalW / refLogicalW;
  const scaleY = logicalH / refLogicalH;
  const uniform = Math.min(scaleX, scaleY);

  const w = (drawBox.w / 2) * uniform;
  const h = (drawBox.h / 2) * uniform;
  // Center X tracks stage center offset gracefully on wider 98/108 keyboards
  const cxOffsetFromCenter = drawBox.cx / 2 - refLogicalW / 2;
  const cx = logicalW / 2 + cxOffsetFromCenter * uniform;
  const bottomY = (drawBox.bottomY / 2) * scaleY;

  return {
    x: cx - w * 0.5,
    y: bottomY - h,
    w,
    h,
  };
}

/**
 * Tier 2 compatibility: tints a white-base transparent atlas on an offscreen
 * canvas using multiply blending + destination-in alpha mask preservation.
 */
export function tintWhiteBaseAtlas(
  source: FxDrawableImage,
  skin: CatSkinConfig,
  canvasFactory?: (w: number, h: number) => HTMLCanvasElement,
): HTMLCanvasElement | null {
  const w = (source as { width?: number }).width ?? 0;
  const h = (source as { height?: number }).height ?? 0;
  if (w <= 0 || h <= 0) return null;

  let canvas: HTMLCanvasElement | null = null;
  if (canvasFactory) {
    canvas = canvasFactory(w, h);
  } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
  }
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const furColor = skin.furColor || '#f2a452';
  const maskColor = skin.maskColor || skin.stripeColor || skin.furSecondaryColor || '';

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(source as CanvasImageSource, 0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = furColor;
  ctx.fillRect(0, 0, w, h);
  if (maskColor && maskColor !== furColor) {
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = maskColor;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  // Preserve exact original alpha channel (zero dark fringes)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(source as CanvasImageSource, 0, 0, w, h);
  ctx.restore();

  return canvas;
}

export interface FxAtlasPlayerOptions {
  cache?: FxAssetCache;
  nowImpl?: () => number;
  onAccessoryRender?: (req: FxAccessoryRenderRequest) => void;
  onPlayAudio?: (sfxFile: string, volume: number) => void;
  canvasFactory?: (w: number, h: number) => HTMLCanvasElement;
}

export class FxAtlasPlayer {
  private readonly cache: FxAssetCache;
  private readonly nowImpl: () => number;
  private readonly canvasFactory?: (w: number, h: number) => HTMLCanvasElement;
  public onAccessoryRender?: (req: FxAccessoryRenderRequest) => void;
  public onPlayAudio?: (sfxFile: string, volume: number) => void;

  private slots = new Map<string, ActiveFxSlot>();
  private activeAudios = new Set<HTMLAudioElement>();

  constructor(opts: FxAtlasPlayerOptions = {}) {
    this.cache = opts.cache ?? getSharedFxAssetCache();
    this.nowImpl = opts.nowImpl ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.onAccessoryRender = opts.onAccessoryRender;
    this.onPlayAudio = opts.onPlayAudio;
    this.canvasFactory = opts.canvasFactory;
  }

  public play(opts: FxPlayOptions): string {
    const slotId = opts.slotId || opts.pack.category || 'default';
    const now = this.nowImpl();
    const pack = opts.pack;

    let tintedCanvas: HTMLCanvasElement | null = null;
    if (opts.tintSkin && pack.packId.includes('white-base')) {
      tintedCanvas = tintWhiteBaseAtlas(opts.bitmap, opts.tintSkin, this.canvasFactory);
    }

    const slot: ActiveFxSlot = {
      slotId,
      pack,
      sourceBitmap: opts.bitmap,
      tintedCanvas,
      zLayer: opts.zLayerOverride ?? pack.zLayer ?? 'front-kb',
      drawBox: {
        w: opts.drawBoxOverride?.w ?? pack.drawBox.w,
        h: opts.drawBoxOverride?.h ?? pack.drawBox.h,
        cx: opts.drawBoxOverride?.cx ?? pack.drawBox.cx,
        bottomY: opts.drawBoxOverride?.bottomY ?? pack.drawBox.bottomY,
      },
      flipX: Boolean(opts.flipX),
      loop: Boolean(opts.loop),
      loopCount: Math.max(1, Math.round(opts.loopCount ?? 1)),
      loopsCompleted: 0,
      fadeOutMs: Math.max(0, opts.fadeOutMs ?? 0),
      playbackRate: Math.max(0.1, opts.playbackRate ?? 1.0),
      hitStopMs: opts.hitStopMs ?? pack.hitStopMs ?? DEFAULT_HIT_STOP_MS,
      hitStopRemainingMs: 0,
      hitStoppedFrames: new Set<number>(),
      accessories: opts.accessories ?? null,
      startedAtMs: now,
      lastStepMs: now,
      elapsedAnimMs: 0,
      currentFrame: 0,
      finished: false,
      sfxMuted: Boolean(opts.sfxMuted),
      sfxVolume: Math.max(0, Math.min(1, opts.sfxVolume ?? 0.62)),
      sfxCueFrame: opts.sfxCueFrame ?? 0,
      sfxTriggered: false,
      onFrame: opts.onFrame,
      onComplete: opts.onComplete,
    };

    this.slots.set(slotId, slot);

    if (slot.sfxCueFrame === 0) {
      this.triggerSlotSfx(slot);
    }
    return slotId;
  }

  public stop(slotId?: string): void {
    if (slotId) {
      const slot = this.slots.get(slotId);
      if (slot) {
        this.slots.delete(slotId);
        this.cache.scheduleReleaseAfterPlay(slot.pack.packId);
      }
      return;
    }
    for (const slot of this.slots.values()) {
      this.cache.scheduleReleaseAfterPlay(slot.pack.packId);
    }
    this.slots.clear();
    this.stopAllAudio();
  }

  public hasActiveSlot(slotId?: string): boolean {
    if (slotId) {
      const slot = this.slots.get(slotId);
      return Boolean(slot && !slot.finished);
    }
    for (const slot of this.slots.values()) {
      if (!slot.finished) return true;
    }
    return false;
  }

  public hasActiveLayer(layer: FxZLayer): boolean {
    for (const slot of this.slots.values()) {
      if (!slot.finished && slot.zLayer === layer) return true;
    }
    return false;
  }

  public getActiveSlots(): FxPlaybackSnapshot[] {
    const out: FxPlaybackSnapshot[] = [];
    for (const slotId of this.slots.keys()) {
      const snap = this.getSnapshot(slotId);
      if (snap && !snap.finished) out.push(snap);
    }
    return out;
  }

  public getSnapshot(slotId: string): FxPlaybackSnapshot | null {
    const slot = this.slots.get(slotId);
    if (!slot) return null;
    const total = Math.max(1, slot.pack.frameCount);
    return {
      slotId: slot.slotId,
      packId: slot.pack.packId,
      zLayer: slot.zLayer,
      frameIndex: slot.currentFrame,
      frameCount: total,
      progress01: Math.max(0, Math.min(1, slot.currentFrame / Math.max(1, total - 1))),
      isHitStopped: slot.hitStopRemainingMs > 0,
      finished: slot.finished,
    };
  }

  /**
   * Advances all active slots by delta time, honoring hitStopFrames freeze windows.
   */
  public step(nowMs = this.nowImpl()): void {
    const completedSlots: ActiveFxSlot[] = [];

    for (const slot of this.slots.values()) {
      if (slot.finished) continue;
      const rawDt = Math.max(0, Math.min(120, nowMs - slot.lastStepMs));
      slot.lastStepMs = nowMs;

      if (slot.hitStopRemainingMs > 0) {
        slot.hitStopRemainingMs = Math.max(0, slot.hitStopRemainingMs - rawDt);
        continue;
      }

      slot.elapsedAnimMs += rawDt * slot.playbackRate;
      const fps = Math.max(1, slot.pack.fps || 12);
      const totalFrames = Math.max(1, slot.pack.frameCount);
      const frameFloat = (slot.elapsedAnimMs / 1000) * fps;
      let nextFrame = Math.floor(frameFloat);

      if (nextFrame >= totalFrames) {
        if (slot.loop) {
          nextFrame = nextFrame % totalFrames;
          slot.hitStoppedFrames.clear();
        } else if (slot.loopsCompleted + 1 < slot.loopCount) {
          slot.loopsCompleted += 1;
          slot.elapsedAnimMs = slot.elapsedAnimMs - (totalFrames / fps) * 1000;
          if (slot.elapsedAnimMs < 0) slot.elapsedAnimMs = 0;
          nextFrame = Math.min(totalFrames - 1, Math.floor((slot.elapsedAnimMs / 1000) * fps));
          slot.hitStoppedFrames.clear();
        } else {
          slot.currentFrame = totalFrames - 1;
          slot.finished = true;
          completedSlots.push(slot);
          continue;
        }
      }

      if (nextFrame !== slot.currentFrame) {
        slot.currentFrame = nextFrame;
        if (
          !slot.sfxTriggered &&
          nextFrame >= slot.sfxCueFrame
        ) {
          this.triggerSlotSfx(slot);
        }
        if (
          slot.pack.hitStopFrames &&
          slot.pack.hitStopFrames.includes(nextFrame) &&
          !slot.hitStoppedFrames.has(nextFrame)
        ) {
          slot.hitStoppedFrames.add(nextFrame);
          slot.hitStopRemainingMs = slot.hitStopMs;
        }
      }

      const progress01 = Math.max(0, Math.min(1, slot.currentFrame / Math.max(1, totalFrames - 1)));
      slot.onFrame?.(slot.currentFrame, progress01);
    }

    for (const done of completedSlots) {
      this.slots.delete(done.slotId);
      this.cache.scheduleReleaseAfterPlay(done.pack.packId);
      done.onComplete?.();
    }
  }

  /**
   * Renders all active slots belonging to the requested keyboard z-layer
   * ('behind-kb' = Layer 0.5 before keyboard, 'front-kb' = Layer 4.5 after keyboard/host cat).
   */
  public renderLayer(
    ctx: CanvasRenderingContext2D,
    layer: FxZLayer,
    logicalW: number,
    logicalH: number,
  ): number {
    let drawn = 0;
    for (const slot of this.slots.values()) {
      if (slot.finished || slot.zLayer !== layer) continue;

      const { pack } = slot;
      const cols = Math.max(1, pack.cols);
      const frame = Math.max(0, Math.min(pack.frameCount - 1, slot.currentFrame));
      const col = frame % cols;
      const row = Math.floor(frame / cols);
      const sx = col * pack.frameWidth;
      const sy = row * pack.frameHeight;

      const dest = computeStageDrawRect(slot.drawBox, logicalW, logicalH);
      const img = (slot.tintedCanvas ?? slot.sourceBitmap) as CanvasImageSource;
      const imgW = (img as { width?: number }).width ?? 1;
      if (imgW <= 0) {
        slot.finished = true;
        continue;
      }

      ctx.save();
      if (!slot.loop && slot.fadeOutMs > 0) {
        const fps = Math.max(1, pack.fps || 12);
        const loopDurMs = (pack.frameCount / fps) * 1000;
        const totalDurMs = loopDurMs * slot.loopCount;
        const totalElapsedMs = slot.loopsCompleted * loopDurMs + slot.elapsedAnimMs;
        const remainingMs = totalDurMs - totalElapsedMs;
        if (remainingMs < slot.fadeOutMs) {
          ctx.globalAlpha = Math.max(0, Math.min(1, remainingMs / slot.fadeOutMs));
        }
      }
      try {
        if (slot.flipX) {
          ctx.translate(dest.x + dest.w * 0.5, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(
            img,
            sx,
            sy,
            pack.frameWidth,
            pack.frameHeight,
            -dest.w * 0.5,
            dest.y,
            dest.w,
            dest.h,
          );
        } else {
          ctx.drawImage(
            img,
            sx,
            sy,
            pack.frameWidth,
            pack.frameHeight,
            dest.x,
            dest.y,
            dest.w,
            dest.h,
          );
        }
      } catch {
        slot.finished = true;
        ctx.restore();
        continue;
      }
      ctx.restore();

      // Bone-interpolated wardrobeAccessories overlay
      if (slot.accessories && pack.accessoryAnchors && this.onAccessoryRender) {
        const anchors = interpolateAccessoryAnchors(pack.accessoryAnchors, frame);
        if (anchors) {
          this.onAccessoryRender({
            ctx,
            anchors,
            accessories: slot.accessories,
            drawRect: dest,
            pack,
            frameIndex: frame,
          });
        }
      }

      drawn += 1;
    }
    return drawn;
  }

  public stopAllAudio(): void {
    for (const audio of this.activeAudios) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    this.activeAudios.clear();
  }

  private triggerSlotSfx(slot: ActiveFxSlot): void {
    slot.sfxTriggered = true;
    if (slot.sfxMuted || !slot.pack.sfxFile) return;

    if (this.onPlayAudio) {
      this.onPlayAudio(slot.pack.sfxFile, slot.sfxVolume);
      return;
    }

    void this.playSfxViaCache(slot.pack.sfxFile, slot.sfxVolume);
  }

  public async playSfxViaCache(sfxFile: string, volume = 0.62): Promise<boolean> {
    if (!sfxFile) return false;
    try {
      const res = await this.cache.loadAudio(sfxFile, { timeoutMs: 800 });
      if (!res.ok || !res.blobUrl || typeof Audio === 'undefined') return false;
      const audio = new Audio(res.blobUrl);
      audio.volume = Math.max(0, Math.min(1, volume));
      this.activeAudios.add(audio);
      const cleanup = () => {
        this.activeAudios.delete(audio);
      };
      audio.addEventListener('ended', cleanup, { once: true });
      audio.addEventListener('error', cleanup, { once: true });
      await audio.play();
      return true;
    } catch {
      return false;
    }
  }
}
