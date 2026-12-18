import type { KuroCatEngine } from '../catEngine';
import { drawAccessories2D } from '../wardrobeAccessories';
import type { FxAccessoryAnchorTuple, FxAccessoryRenderRequest } from './types';

function resolveAnchorXY(
  tuple: FxAccessoryAnchorTuple,
  drawRect: { x: number; y: number; w: number; h: number },
  frameWidth: number,
  frameHeight: number,
): { x: number; y: number; rot: number; scale: number } {
  const [rawX, rawY, rot, scale] = tuple;
  const normX = rawX <= 1 && rawX >= 0 ? rawX : rawX / Math.max(1, frameWidth);
  const normY = rawY <= 1 && rawY >= 0 ? rawY : rawY / Math.max(1, frameHeight);
  return {
    x: drawRect.x + normX * drawRect.w,
    y: drawRect.y + normY * drawRect.h,
    rot: Number.isFinite(rot) ? rot : 0,
    scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
  };
}

/**
 * Bridges interpolated FxAtlasPlayer accessory bone anchors into the existing
 * wardrobeAccessories.drawAccessories2D() renderer with zero duplication.
 */
export function renderFxAtlasAccessories2D(
  req: FxAccessoryRenderRequest,
  timeSec: number,
): boolean {
  const { ctx, anchors, accessories, drawRect, pack } = req;
  if (!accessories.headTop && !accessories.face && !accessories.neck && !accessories.headset) {
    return false;
  }

  // drawAccessories2D defines spinePoint(0.24) as the head/eye center (face),
  // and draws headTop accessories above it. Bind headCenter to anchors.face first
  // instead of anchors.headTop so hats/antlers never float into empty air.
  const headTuple = anchors.face ?? anchors.headTop;
  const neckTuple = anchors.neck ?? headTuple;
  if (!headTuple || !neckTuple) return false;

  const headPos = resolveAnchorXY(headTuple, drawRect, pack.frameWidth, pack.frameHeight);
  const neckPos = resolveAnchorXY(neckTuple, drawRect, pack.frameWidth, pack.frameHeight);

  const effectiveLoadout = anchors.hideFace
    ? { ...accessories, face: null }
    : accessories;

  const scale = Math.max(0.45, Math.min(1.35, headPos.scale * (drawRect.w / 240)));

  const virtualHost = {
    getViewportTransform: () => ({ offsetX: 0, offsetY: 0, uniformScale: 1 }),
    spinePoint: (t: number) => {
      if (t <= 0.27) return { x: 0, y: 0 };
      if (t <= 0.35) return { x: (neckPos.x - headPos.x) * 0.45 / scale, y: (neckPos.y - headPos.y) * 0.45 / scale };
      if (t <= 0.45) return { x: (neckPos.x - headPos.x) / scale, y: (neckPos.y - headPos.y) / scale };
      return { x: (neckPos.x - headPos.x) * 1.25 / scale, y: (neckPos.y - headPos.y) * 1.25 / scale };
    },
    breathPhase: 0,
    sleepAmount: 0,
    headTilt: headPos.rot,
    faceTurnX: 0,
    squintAmount: 0,
    elapsed: timeSec,
    scruffAmount: 0,
    peekAmount: 0,
    peekTransform: { tx: 0, ty: 0, rot: 0, pivotX: 0, pivotY: 0 },
    customSkin: null,
  } as unknown as KuroCatEngine;

  ctx.save();
  ctx.translate(headPos.x, headPos.y);
  ctx.scale(scale, scale);
  drawAccessories2D(ctx, virtualHost, effectiveLoadout, timeSec, false, true);
  ctx.restore();
  return true;
}
