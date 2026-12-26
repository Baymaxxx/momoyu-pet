import type { KuroCatEngine } from './catEngine';
import type { AccessoryCatalogItem, AccessoryLoadout, AccessoryTabSlot, AccessoryTransform } from './wardrobeTypes';

function traceRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export const DEFAULT_ACCESSORY_TRANSFORM: Readonly<AccessoryTransform> = { x: 0, y: 0, scale: 1 };

export function getSlotTransform(loadout: AccessoryLoadout, slot: AccessoryTabSlot): AccessoryTransform {
  const raw = loadout.transforms?.[slot];
  if (!raw) return { x: 0, y: 0, scale: 1 };
  return {
    x: Number.isFinite(raw.x) ? Math.max(-1, Math.min(1, raw.x)) : 0,
    y: Number.isFinite(raw.y) ? Math.max(-1, Math.min(1, raw.y)) : 0,
    scale: Number.isFinite(raw.scale) ? Math.max(0.5, Math.min(1.8, raw.scale)) : 1,
  };
}

export function isDefaultTransform(t: AccessoryTransform): boolean {
  return Math.abs(t.x) < 0.005 && Math.abs(t.y) < 0.005 && Math.abs(t.scale - 1) < 0.005;
}

export function shouldUseNative2DHeadset(loadout: AccessoryLoadout, hasCustom2DParts = false): boolean {
  if (!loadout.headset) return false;
  if (loadout.customSlotAccessories?.headset?.dataUrl) return false;
  if (hasCustom2DParts) return false;
  return isDefaultTransform(getSlotTransform(loadout, 'headset'));
}

export const ACCESSORY_CATALOG: AccessoryCatalogItem[] = [
  // --- Seasonal Layer A Gift Accessories (4) ---
  {
    id: 'xmas-antlers',
    slot: 'headTop',
    dimensions: ['2d', '3d'],
    name: '圣诞小鹿角',
    author: '摸摸鱼当季小礼盒',
    description: '暖焦糖棕小绒鹿角发箍 + 嫩绿冬青叶与朱红小红果，轻巧架在双耳内侧。',
    defaultColor: '#8c5634',
    defaultAccent: '#4f9d5a',
    recolorable: false,
    tags: ['节气', '礼盒', '头饰'],
    adopts: 1620,
    emoji: '',
  },
  {
    id: 'friday-shades',
    slot: 'face',
    dimensions: ['2d', '3d'],
    name: '周五摸鱼小墨镜',
    author: '摸摸鱼当季小礼盒',
    description: '暖复古圆方框琥珀茶色太阳镜 + 45° 奶油斜高光与微金鼻梁桥。',
    defaultColor: '#3b261b',
    defaultAccent: '#e4b857',
    recolorable: false,
    tags: ['节气', '礼盒', '眼镜'],
    adopts: 1840,
    emoji: '',
  },
  {
    id: 'winter-scarf',
    slot: 'neck',
    dimensions: ['2d', '3d'],
    name: '冬至暖围巾',
    author: '摸摸鱼当季小礼盒',
    description: '软糯手织暖红杏橘双色格子小围巾 + 左侧自然垂落小流苏尾。',
    defaultColor: '#d94f38',
    defaultAccent: '#faf0dc',
    recolorable: false,
    tags: ['节气', '礼盒', '围巾'],
    adopts: 2150,
    emoji: '',
  },
  // --- HeadTop Hats & Clips (9) ---
  {
    id: 'witch-hat',
    slot: 'headTop',
    name: '星夜小巫师帽',
    author: '星夜造物局',
    description: '微弯尖顶宽檐巫师帽 + 金色星带扣，支持自定义帽身与星带配色。',
    defaultColor: '#2d214a',
    defaultAccent: '#f5c842',
    recolorable: true,
    tags: ['帽子', '魔法', '3D立体'],
    adopts: 3420,
    emoji: '🧙',
  },
  {
    id: 'beret',
    slot: 'headTop',
    name: '法式奶油贝雷帽',
    author: '橘座画猫师',
    description: '斜戴软糯画家贝雷帽，配小啾啾与金色星星徽章，文艺范十足。',
    defaultColor: '#c44552',
    defaultAccent: '#f5d27a',
    recolorable: true,
    tags: ['帽子', '文艺', '日常'],
    adopts: 2980,
    emoji: '🎨',
  },
  {
    id: 'sprout',
    slot: 'headTop',
    name: '幸运小发芽',
    author: '谦一官方工坊',
    description: '双片立体嫩绿小叶子，随呼吸与敲键盘轻柔弹性晃动，元气拉满！',
    defaultColor: '#66cc52',
    defaultAccent: '#b4f06c',
    recolorable: true,
    tags: ['头饰', '动态', '可爱'],
    adopts: 4120,
    emoji: '🌱',
  },
  {
    id: 'halo',
    slot: 'headTop',
    dimensions: ['3d'],
    name: '浮空天使光环',
    author: '星夜造物局',
    description: '柔和悬浮在双耳上方的发光金色光环，带缓慢呼吸悬浮动效。',
    defaultColor: '#ffe066',
    defaultAccent: '#fff6c2',
    recolorable: true,
    tags: ['光环', '动态', '天使'],
    adopts: 3150,
    emoji: '😇',
  },
  {
    id: 'straw-hat',
    slot: 'headTop',
    name: '夏日海风草帽',
    author: '橘座画猫师',
    description: '经典宽檐太阳草帽配红色丝带蝴蝶结，海岛度假氛围瞬间拉满。',
    defaultColor: '#e9c87b',
    defaultAccent: '#d9483b',
    recolorable: true,
    tags: ['草帽', '夏日', '百搭'],
    adopts: 3680,
    emoji: '👒',
  },
  {
    id: 'fish-clip',
    slot: 'headTop',
    dimensions: ['2d'],
    name: '招财小鱼发卡',
    author: '阿狸铲屎官',
    description: '斜别在右耳旁的立体蓝金小鱼干发夹，不遮耳朵细节又超俏皮。',
    defaultColor: '#48b8e8',
    defaultAccent: '#ffe27a',
    recolorable: true,
    tags: ['发卡', '小鱼', '百搭'],
    adopts: 2190,
    emoji: '🐟',
  },
  {
    id: 'chef-hat',
    slot: 'headTop',
    name: '小主厨高帽',
    author: '灶台小猫',
    description: '蓬松云朵褶皱大厨高帽，搭配暹罗猫或橘猫简直是后厨干饭王。',
    defaultColor: '#f8f9fc',
    defaultAccent: '#e2e6f0',
    recolorable: true,
    tags: ['帽子', '趣味', '整活'],
    adopts: 1840,
    emoji: '👨‍🍳',
  },
  {
    id: 'bucket-hat',
    slot: 'headTop',
    name: '软萌奶酪渔夫帽',
    author: '奶油泡芙',
    description: '斜檐针织渔夫帽 + 撞色装饰边，低调又显脸圆。',
    defaultColor: '#f0d89c',
    defaultAccent: '#c45b47',
    recolorable: true,
    tags: ['帽子', '日常', '温暖'],
    adopts: 1920,
    emoji: '🧢',
  },

  // --- Face Accessories (4) ---
  {
    id: 'pixel-shades',
    slot: 'face',
    name: '大佬像素黑超墨镜',
    author: '摸鱼研究院',
    description: '经典 Deal With It 阶梯像素墨镜 + 斜向白高光，一秒化身键盘酷哥。',
    defaultColor: '#111218',
    defaultAccent: '#ffffff',
    recolorable: false,
    tags: ['墨镜', '像素', '整活'],
    adopts: 5490,
    emoji: '🕶️',
  },
  {
    id: 'round-glasses',
    slot: 'face',
    name: '学霸金丝圆框眼镜',
    author: '橘座画猫师',
    description: '纤细金丝圆框 + 半透反光镜片，程序员和论文党必备知性气质。',
    defaultColor: '#e6be5a',
    defaultAccent: '#9fdcff',
    recolorable: false,
    tags: ['眼镜', '文艺', '知性'],
    adopts: 3890,
    emoji: '👓',
  },
  {
    id: 'heart-blush',
    slot: 'face',
    dimensions: ['2d'],
    name: '星光爱心腮红贴',
    author: '星夜造物局',
    description: '双颊点缀可爱小桃心与星星贴纸，甜度超标。',
    defaultColor: '#ff7fa8',
    defaultAccent: '#ffe27a',
    recolorable: false,
    tags: ['脸贴', '甜美', '腮红'],
    adopts: 2310,
    emoji: '💖',
  },

  // --- Neck Accessories (2) ---
  {
    id: 'red-bowtie',
    slot: 'neck',
    name: '绅士丝绒蝴蝶领结',
    author: '星夜造物局',
    description: '立体双翼蝴蝶结配金属中心扣，自由换色适配各种毛色。',
    defaultColor: '#d93b48',
    defaultAccent: '#f5c842',
    recolorable: true,
    tags: ['领结', '优雅', '百搭'],
    adopts: 3260,
    emoji: '🎀',
  },
];

export function getAccessoryMeta(id: string | null | undefined): AccessoryCatalogItem | null {
  if (!id) return null;
  return ACCESSORY_CATALOG.find((x) => x.id === id) || null;
}

export function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// =========================================================================
// 2D Canvas Vector & Sticker Overlay (for 2D Plaza Cards & 2D Studio Mode!)
// =========================================================================

const MAX_STICKER_IMG_CACHE = 24;
const stickerImgCache = new Map<string, HTMLImageElement>();
const stickerImgCallbacks = new Map<string, Set<() => void>>();

function getCachedImage(dataUrl: string, onReady?: () => void): HTMLImageElement | null {
  let img = stickerImgCache.get(dataUrl);
  if (img) {
    // Refresh LRU order
    stickerImgCache.delete(dataUrl);
    stickerImgCache.set(dataUrl, img);
  } else {
    if (stickerImgCache.size >= MAX_STICKER_IMG_CACHE) {
      const oldestKey = stickerImgCache.keys().next().value;
      if (oldestKey !== undefined) {
        stickerImgCache.delete(oldestKey);
        stickerImgCallbacks.delete(oldestKey);
      }
    }
    img = new Image();
    img.onload = () => {
      const cbs = stickerImgCallbacks.get(dataUrl);
      if (cbs) {
        stickerImgCallbacks.delete(dataUrl);
        for (const cb of cbs) cb();
      }
    };
    img.onerror = () => {
      stickerImgCallbacks.delete(dataUrl);
    };
    img.src = dataUrl;
    stickerImgCache.set(dataUrl, img);
  }
  if (img.complete && img.naturalWidth > 0) return img;
  if (onReady && !img.complete) {
    let set = stickerImgCallbacks.get(dataUrl);
    if (!set) {
      set = new Set();
      stickerImgCallbacks.set(dataUrl, set);
    }
    set.add(onReady);
  }
  return null;
}

function drawCustomImage2D(
  ctx: CanvasRenderingContext2D,
  dataUrl: string,
  cx: number,
  cy: number,
  baseHeight: number,
  onReady?: () => void,
): void {
  const img = getCachedImage(dataUrl, onReady);
  if (!img) return;
  const aspect = img.naturalWidth > 0 && img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1;
  const h = baseHeight;
  const w = h * aspect;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

function drawHeadset2D(ctx: CanvasRenderingContext2D, t: number): void {
  ctx.save();
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.0);
  const ledCol = pulse > 0.5 ? '#d4f044' : '#52f7d4';
  // Headband arch
  ctx.strokeStyle = '#363e4f';
  ctx.lineWidth = 8.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -10, 56, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.strokeStyle = '#5c667a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -12, 56, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  // Ear cups
  for (const s of [-1, 1] as const) {
    ctx.save();
    ctx.translate(s * 56, -2);
    ctx.fillStyle = '#242934';
    ctx.strokeStyle = '#12151e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    traceRoundRectPath(ctx, -8, -19, 16, 38, 7);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = ledCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    traceRoundRectPath(ctx, -5, -13, 10, 26, 5);
    ctx.stroke();
    ctx.restore();
  }
  // Mic boom on left
  ctx.strokeStyle = '#232836';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-54, 14);
  ctx.quadraticCurveTo(-48, 28, -28, 24);
  ctx.stroke();
  ctx.fillStyle = '#52f7d4';
  ctx.beginPath();
  ctx.arc(-26, 24, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawAccessories2D(
  ctx: CanvasRenderingContext2D,
  engine: KuroCatEngine,
  loadout: AccessoryLoadout,
  timeSec: number,
  hasCustom2DParts = false,
  inCatSpace = false,
): void {
  const raw = engine as unknown as {
    getViewportTransform: () => { offsetX: number; offsetY: number; uniformScale: number };
    spinePoint: (t: number, breath: number) => { x: number; y: number };
    breathPhase: number;
    sleepAmount: number;
    headTilt: number;
    faceTurnX: number;
    squintAmount?: number;
    elapsed?: number;
    scruffAmount?: number;
    peekAmount: number;
    peekTransform: { tx: number; ty: number; rot: number; pivotX: number; pivotY: number };
    wakeAction?: () => void;
    customSkin?: {
      contour?: {
        headWidth?: number;
        bodyChubbiness?: number;
        jawSquareness?: number;
        faceShape?: string;
      };
    } | null;
  };

  if (typeof raw.getViewportTransform !== 'function' || typeof raw.spinePoint !== 'function') return;
  const { offsetX, offsetY, uniformScale } = raw.getViewportTransform();
  const breath = Math.sin(raw.breathPhase || 0) * (1 + (raw.sleepAmount || 0) * 0.65);
  const squint = raw.squintAmount || 0;
  const purrShift = squint > 0.4 ? Math.sin((raw.elapsed || 0) * 22) * 0.45 * squint : 0;

  const head = raw.spinePoint(0.24, breath);
  const neck = raw.spinePoint(0.405, breath);
  const neckUpper = raw.spinePoint(0.30, breath);
  const neckLower = raw.spinePoint(0.54, breath);
  const spineTilt = Math.atan2(neckUpper.x - neckLower.x, Math.max(1, neckLower.y - neckUpper.y));
  const tilt = raw.headTilt || 0;
  const neckAngle = spineTilt * 0.72 + tilt * 0.28;
  const turnX = (raw.faceTurnX || 0) * 0.6;
  const peekP = Math.max(0, Math.min(1, raw.peekAmount || 0));

  // Match exact live neck half-width from catEngine's BODY_SLICES & contour deformation
  const scruffSlim = Math.min(1, raw.scruffAmount || 0) * 0.14;
  let neckMult = 1 - scruffSlim * 0.45;
  const contour = raw.customSkin?.contour;
  let headTopCrownOffsetY = 0;
  let headWidthScale2d = 1;
  if (contour) {
    const hwScale = contour.headWidth ?? 1;
    const chubby = contour.bodyChubbiness ?? 1;
    const jawSq = contour.jawSquareness ?? 0;
    const isFox = contour.faceShape === 'fox';
    const isWide = contour.faceShape === 'wide';
    const isOval = contour.faceShape === 'oval';
    const isYuumi = contour.faceShape === 'yuumi';
    headWidthScale2d = hwScale;
    headTopCrownOffsetY = jawSq * 2.2 + (isWide ? 5.5 : 0) - (isOval ? 5.0 : 0);
    neckMult =
      (hwScale * 0.48 + chubby * 0.52) *
      (1 + jawSq * 0.09) *
      (isYuumi ? 1.02 : isFox ? 0.9 : isWide ? 1.05 : 1.0) *
      (1 - scruffSlim * 0.45);
  }
  const neckHw = clampNum(52.5 * neckMult, 40, 72);
  const neckTurnX = clampNum((raw.faceTurnX || 0) * 0.28, -11, 11);

  ctx.save();
  if (!inCatSpace) {
    ctx.translate(offsetX, offsetY);
    ctx.scale(uniformScale, uniformScale);

    if (peekP > 0.004 && raw.peekTransform) {
      const { tx, ty, rot, pivotX, pivotY } = raw.peekTransform;
      ctx.translate(pivotX + tx, pivotY + ty);
      ctx.rotate(rot);
      ctx.translate(-pivotX, -pivotY);
    }
  }

  const wake2d = typeof raw.wakeAction === 'function' ? () => raw.wakeAction?.() : undefined;

  // 1) Neckwear (snugly hugs the live neck crease, plus per-slot X/Y/scale transform!)
  const customNeck = loadout.customSlotAccessories?.neck;
  const communityNeckSpec = loadout.communitySlotAccessories?.neck?.spec;
  const communityNeckUrl =
    communityNeckSpec?.mode === 'sticker_2d'
      ? communityNeckSpec.sticker?.dataUrl || communityNeckSpec.sticker?.url || ''
      : '';
  if ((customNeck?.dataUrl || communityNeckUrl || loadout.neck) && peekP < 0.35) {
    const nt = getSlotTransform(loadout, 'neck');
    ctx.save();
    ctx.translate(neck.x + purrShift + nt.x * 46, neck.y - nt.y * 42);
    ctx.rotate(neckAngle);
    ctx.scale(nt.scale, nt.scale);
    if (customNeck?.dataUrl) {
      drawCustomImage2D(ctx, customNeck.dataUrl, neckTurnX * 0.4, 4, 54, wake2d);
    } else if (communityNeckUrl) {
      const sMult = communityNeckSpec?.sticker?.scale ?? 1;
      const ox = (communityNeckSpec?.sticker?.offsetX ?? 0) * 60;
      const oy = -(communityNeckSpec?.sticker?.offsetY ?? 0) * 60;
      drawCustomImage2D(ctx, communityNeckUrl, neckTurnX * 0.4 + ox, 4 + oy, 54 * sMult, wake2d);
    } else if (loadout.neck) {
      const meta = getAccessoryMeta(loadout.neck);
      const col = loadout.neckColor || meta?.defaultColor || '#d93b48';
      const acc = loadout.neckAccent || meta?.defaultAccent || '#f5c842';
      drawNeck2D(ctx, loadout.neck, col, acc, neckHw, neckTurnX);
    }
    ctx.restore();
  }

  // 2) Head-mounted accessories (headset + face + headTop + legacy customSticker)
  ctx.save();
  ctx.translate(head.x + purrShift + turnX * 0.35, head.y);
  ctx.rotate(tilt);

  const customHeadset = loadout.customSlotAccessories?.headset;
  if (customHeadset?.dataUrl) {
    const ht = getSlotTransform(loadout, 'headset');
    ctx.save();
    ctx.translate(ht.x * 54, -18 - ht.y * 54);
    ctx.scale(ht.scale, ht.scale);
    drawCustomImage2D(ctx, customHeadset.dataUrl, 0, 0, 96, wake2d);
    ctx.restore();
  } else if (loadout.headset && !shouldUseNative2DHeadset(loadout, hasCustom2DParts)) {
    const ht = getSlotTransform(loadout, 'headset');
    ctx.save();
    ctx.translate(ht.x * 54, -ht.y * 54);
    ctx.scale(ht.scale, ht.scale);
    drawHeadset2D(ctx, timeSec);
    ctx.restore();
  }

  const customFace = loadout.customSlotAccessories?.face;
  const communityFaceSpec = loadout.communitySlotAccessories?.face?.spec;
  const communityFaceUrl =
    communityFaceSpec?.mode === 'sticker_2d'
      ? communityFaceSpec.sticker?.dataUrl || communityFaceSpec.sticker?.url || ''
      : '';
  if (customFace?.dataUrl) {
    const ft = getSlotTransform(loadout, 'face');
    ctx.save();
    ctx.translate(turnX * 0.5 + ft.x * 48, -ft.y * 44);
    ctx.scale(ft.scale, ft.scale);
    drawCustomImage2D(ctx, customFace.dataUrl, 0, 2, 46, wake2d);
    ctx.restore();
  } else if (communityFaceUrl) {
    const ft = getSlotTransform(loadout, 'face');
    const sMult = communityFaceSpec?.sticker?.scale ?? 1;
    const ox = (communityFaceSpec?.sticker?.offsetX ?? 0) * 60;
    const oy = -(communityFaceSpec?.sticker?.offsetY ?? 0) * 60;
    ctx.save();
    ctx.translate(turnX * 0.5 + ft.x * 48, -ft.y * 44);
    ctx.scale(ft.scale, ft.scale);
    drawCustomImage2D(ctx, communityFaceUrl, ox, 2 + oy, 46 * sMult, wake2d);
    ctx.restore();
  } else if (loadout.face) {
    const ft = getSlotTransform(loadout, 'face');
    const faceWidthScale = 1 + (headWidthScale2d - 1) * 0.35;
    ctx.save();
    ctx.translate(turnX * 0.5 + ft.x * 48, -ft.y * 44);
    ctx.scale(ft.scale * faceWidthScale, ft.scale);
    drawFace2D(ctx, loadout.face, 0);
    ctx.restore();
  }

  const customHeadTop = loadout.customSlotAccessories?.headTop;
  const communityHeadSpec = loadout.communitySlotAccessories?.headTop?.spec;
  const communityHeadUrl =
    communityHeadSpec?.mode === 'sticker_2d'
      ? communityHeadSpec.sticker?.dataUrl || communityHeadSpec.sticker?.url || ''
      : '';
  if (customHeadTop?.dataUrl) {
    const ht = getSlotTransform(loadout, 'headTop');
    ctx.save();
    ctx.translate(ht.x * 56, -54 + headTopCrownOffsetY - ht.y * 56);
    ctx.scale(ht.scale, ht.scale);
    drawCustomImage2D(ctx, customHeadTop.dataUrl, 0, 0, 68, wake2d);
    ctx.restore();
  } else if (communityHeadUrl) {
    const ht = getSlotTransform(loadout, 'headTop');
    const sMult = communityHeadSpec?.sticker?.scale ?? 1;
    const ox = (communityHeadSpec?.sticker?.offsetX ?? 0) * 60;
    const oy = -(communityHeadSpec?.sticker?.offsetY ?? 0) * 60;
    ctx.save();
    ctx.translate(ht.x * 56, -54 + headTopCrownOffsetY - ht.y * 56);
    ctx.scale(ht.scale, ht.scale);
    drawCustomImage2D(ctx, communityHeadUrl, ox, oy, 68 * sMult, wake2d);
    ctx.restore();
  } else if (loadout.headTop) {
    const ht = getSlotTransform(loadout, 'headTop');
    const meta = getAccessoryMeta(loadout.headTop);
    const col = loadout.headTopColor || meta?.defaultColor || '#2d214a';
    const acc = loadout.headTopAccent || meta?.defaultAccent || '#f5c842';
    ctx.save();
    ctx.translate(ht.x * 56, -48 + headTopCrownOffsetY - ht.y * 56);
    ctx.scale(ht.scale, ht.scale);
    ctx.translate(0, 48);
    drawHeadTop2D(ctx, loadout.headTop, col, acc, timeSec);
    ctx.restore();
  }

  if (loadout.customSticker?.dataUrl) {
    const img = getCachedImage(loadout.customSticker.dataUrl, wake2d);
    if (img) {
      const st = loadout.customSticker;
      const px = st.x * 115;
      const py = -st.y * 110;
      const h = st.scale * 135;
      const w = h * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((st.rotationDeg * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  ctx.restore();

  // 3) Desk-side seasonal prop (e.g. monday-coffee) — rests grounded on desk at right front beside keyboard, well below tail tip
  if (loadout.deskProp && peekP < 0.35) {
    ctx.save();
    ctx.translate(head.x + 114 + purrShift * 0.2, neck.y + 122);
    ctx.scale(1.22, 1.22);
    drawDeskProp2D(ctx, loadout.deskProp, timeSec);
    ctx.restore();
  }

  ctx.restore();
}

function drawHeadTop2D(
  ctx: CanvasRenderingContext2D,
  id: string,
  col: string,
  acc: string,
  t: number,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (id === 'witch-hat') {
    ctx.translate(0, -48);
    ctx.rotate(-0.08);
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
    ctx.lineWidth = 2;
    // Brim
    ctx.beginPath();
    ctx.ellipse(0, 2, 54, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Cone
    ctx.beginPath();
    ctx.moveTo(-27, 0);
    ctx.quadraticCurveTo(-8, -42, 16, -64);
    ctx.quadraticCurveTo(22, -32, 27, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Band & Buckle
    ctx.fillStyle = acc;
    ctx.fillRect(-24, -10, 48, 8);
    ctx.strokeStyle = '#ffe58f';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-7, -11, 14, 10);
  } else if (id === 'beret') {
    ctx.translate(6, -50);
    ctx.rotate(0.16);
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -17);
    ctx.lineTo(4, -26);
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.arc(-18, 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'sprout') {
    ctx.translate(0, -48);
    ctx.rotate(Math.sin(t * 2.8) * 0.1);
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.quadraticCurveTo(3, -12, 0, -24);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(-13, -24, 13, 6.5, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.ellipse(13, -24, 13, 6.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'halo') {
    ctx.translate(0, -68 + Math.sin(t * 2.5) * 3.5);
    ctx.strokeStyle = col;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 8.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = acc;
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (id === 'straw-hat') {
    ctx.translate(0, -48);
    ctx.rotate(-0.04);
    ctx.fillStyle = col;
    ctx.strokeStyle = '#9c7834';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 3, 56, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 1, 29, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = acc;
    ctx.fillRect(-29, -6, 58, 7);
  } else if (id === 'fish-clip') {
    ctx.translate(30, -40);
    ctx.rotate(0.38);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(24, -8);
    ctx.lineTo(24, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#14161f';
    ctx.beginPath();
    ctx.arc(-8, -1, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'chef-hat') {
    ctx.translate(0, -50);
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 2;
    for (const [px, py, pr] of [
      [-18, -18, 15],
      [18, -18, 15],
      [0, -25, 19],
    ] as const) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillRect(-24, -14, 48, 17);
    ctx.strokeRect(-24, -14, 48, 17);
  } else if (id === 'bucket-hat') {
    ctx.translate(0, -47);
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-48, 8);
    ctx.lineTo(-32, -20);
    ctx.lineTo(32, -20);
    ctx.lineTo(48, 8);
    ctx.quadraticCurveTo(0, 14, -48, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = acc;
    ctx.fillRect(-35, -4, 70, 5);
  } else if (id === 'xmas-antlers') {
    // Soft headband hugging the forehead curve + warm caramel antlers tucked inside ears + holly
    ctx.translate(0, -47);
    ctx.strokeStyle = '#6f4226';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-24, 5);
    ctx.quadraticCurveTo(0, -3, 24, 5);
    ctx.stroke();

    // Left & right caramel antlers (avoiding ear tips at x ~ ±34)
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.strokeStyle = '#3a281e';
      ctx.lineWidth = 7.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s * 12, 1);
      ctx.quadraticCurveTo(s * 18, -14, s * 22, -29);
      ctx.moveTo(s * 16, -12);
      ctx.lineTo(s * 8, -22);
      ctx.moveTo(s * 19, -20);
      ctx.lineTo(s * 28, -25);
      ctx.stroke();

      ctx.strokeStyle = col || '#8c5634';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(s * 12, 1);
      ctx.quadraticCurveTo(s * 18, -14, s * 22, -29);
      ctx.moveTo(s * 16, -12);
      ctx.lineTo(s * 8, -22);
      ctx.moveTo(s * 19, -20);
      ctx.lineTo(s * 28, -25);
      ctx.stroke();
      ctx.restore();
    }

    // Two holly leaves at center
    ctx.fillStyle = acc || '#4f9d5a';
    ctx.strokeStyle = '#2d5c34';
    ctx.lineWidth = 1.4;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 7, -1);
      ctx.rotate(s * 0.42);
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    // Two vermilion berries
    ctx.fillStyle = '#df4836';
    ctx.strokeStyle = '#3a281e';
    ctx.lineWidth = 1.1;
    for (const bx of [-2.8, 2.8]) {
      ctx.beginPath();
      ctx.arc(bx, 1, 3.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawFace2D(ctx: CanvasRenderingContext2D, id: string, shiftX: number): void {
  ctx.save();
  ctx.translate(shiftX, 0);
  if (id === 'pixel-shades') {
    // 2D eyes center at y=-1 (radius ~14px -> y from -16 to +13)
    ctx.fillStyle = '#0f1118';
    ctx.strokeStyle = 'rgba(148, 168, 204, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-46, -18, 92, 8);
    ctx.strokeRect(-46, -18, 92, 8);
    for (const s of [-1, 1]) {
      const cx = s * 23;
      ctx.fillStyle = '#0f1118';
      ctx.fillRect(cx - 18, -10, 36, 8);
      ctx.fillRect(cx - 14, -2, 28, 7);
      ctx.fillRect(cx - 10, 5, 20, 6);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 12, -10, 6, 5);
      ctx.fillRect(cx - 6, -4, 6, 5);
    }
  } else if (id === 'friday-shades') {
    // Retro rounded-square tortoiseshell amber sunglasses aligned strictly to 2D eyes (cx = ±23, y = -1)
    ctx.save();
    // Subtle gold bridge
    ctx.strokeStyle = '#e4b857';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6.5, -3);
    ctx.quadraticCurveTo(0, -6.5, 6.5, -3);
    ctx.stroke();

    // Temples
    ctx.strokeStyle = '#3b261b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-40, -4);
    ctx.lineTo(-47, -2);
    ctx.moveTo(40, -4);
    ctx.lineTo(47, -2);
    ctx.stroke();

    for (const s of [-1, 1]) {
      const lx = s * 23 - 17;
      const ly = -13;
      const lw = 34;
      const lh = 22;
      // Semi-transparent warm amber-tea lens
      ctx.fillStyle = 'rgba(74, 55, 40, 0.86)';
      ctx.strokeStyle = '#3b261b';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      traceRoundRectPath(ctx, lx, ly, lw, lh, 7.5);
      ctx.fill();
      ctx.stroke();

      // Ultra-fine warm gold rim accent so frames pop cleanly on black cats too
      ctx.strokeStyle = 'rgba(232, 196, 108, 0.72)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      traceRoundRectPath(ctx, lx - 1, ly - 1, lw + 2, lh + 2, 8.2);
      ctx.stroke();

      // 45-degree cream diagonal highlight
      ctx.save();
      ctx.beginPath();
      traceRoundRectPath(ctx, lx + 2, ly + 2, lw - 4, lh - 4, 5.5);
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.42)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(lx + 4, ly + 17);
      ctx.lineTo(lx + 19, ly + 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.22)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(lx + 14, ly + 20);
      ctx.lineTo(lx + 27, ly + 7);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  } else if (id === 'round-glasses') {
    ctx.strokeStyle = '#e8c15d';
    ctx.lineWidth = 2.6;
    ctx.fillStyle = 'rgba(168, 228, 255, 0.18)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * 24, -2, 16.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-7.5, -2);
    ctx.quadraticCurveTo(0, -7, 7.5, -2);
    ctx.stroke();
  } else if (id === 'heart-blush') {
    for (const s of [-1, 1]) {
      ctx.fillStyle = 'rgba(255, 122, 168, 0.85)';
      ctx.beginPath();
      ctx.ellipse(s * 34, 12, 7.5, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(s * 41, 6, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawNeck2D(
  ctx: CanvasRenderingContext2D,
  id: string,
  col: string,
  acc: string,
  hw: number,
  turnX: number,
): void {
  const edgeX = hw - 1;
  if (id === 'red-bowtie') {
    // Snug curved collar band hugging the full neck width
    const ctrlX = turnX * 1.4;
    const midX = ctrlX * 0.5;
    ctx.strokeStyle = col;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-edgeX, -5);
    ctx.quadraticCurveTo(ctrlX, 9, edgeX, -5);
    ctx.stroke();

    // Bowtie centered directly on the curved strap front
    ctx.save();
    ctx.translate(midX, 2.2);
    ctx.fillStyle = col;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-19, -9.5);
    ctx.lineTo(-19, 9.5);
    ctx.closePath();
    ctx.moveTo(0, 0);
    ctx.lineTo(19, -9.5);
    ctx.lineTo(19, 9.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (id === 'winter-scarf') {
    // Cozy woven warm red + apricot plaid scarf hugging below chin (strictly below mouthY + 12%)
    const ctrlX = turnX * 1.1;
    const scarfW = edgeX + 3;

    // Hanging left scarf tail with soft tassels
    ctx.save();
    ctx.translate(-scarfW * 0.46 + ctrlX * 0.35, 8);
    ctx.rotate(0.14);
    ctx.fillStyle = col || '#d94f38';
    ctx.strokeStyle = '#3a281e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    traceRoundRectPath(ctx, -9, 0, 18, 25, 4);
    ctx.fill();
    ctx.stroke();
    // Cream plaid stripes on tail
    ctx.fillStyle = acc || '#faf0dc';
    ctx.fillRect(-8, 6, 16, 3.2);
    ctx.fillRect(-8, 15, 16, 3.2);
    ctx.fillStyle = 'rgba(232, 138, 66, 0.72)';
    ctx.fillRect(-2.5, 1, 4.5, 23);
    // Fringe tassels
    ctx.strokeStyle = acc || '#faf0dc';
    ctx.lineWidth = 1.8;
    for (const tx of [-6, -2, 2, 6]) {
      ctx.beginPath();
      ctx.moveTo(tx, 25);
      ctx.lineTo(tx, 30);
      ctx.stroke();
    }
    ctx.restore();

    // Main neck wrap band
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-scarfW, -3);
    ctx.quadraticCurveTo(ctrlX, 11, scarfW, -3);
    ctx.lineTo(scarfW - 2, 10);
    ctx.quadraticCurveTo(ctrlX, 24, -scarfW + 2, 10);
    ctx.closePath();
    ctx.fillStyle = col || '#d94f38';
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Cream plaid cross-stripes
    ctx.strokeStyle = acc || '#faf0dc';
    ctx.lineWidth = 2.4;
    for (let sx = -scarfW; sx <= scarfW; sx += 15) {
      ctx.beginPath();
      ctx.moveTo(sx, -8);
      ctx.lineTo(sx + 4, 26);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 224, 178, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-scarfW, 5);
    ctx.quadraticCurveTo(ctrlX, 18, scarfW, 5);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = '#3a281e';
    ctx.lineWidth = 2.1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawDeskProp2D(ctx: CanvasRenderingContext2D, id: string, timeSec: number): void {
  if (id !== 'monday-coffee') return;
  ctx.save();
  // Soft shadow on desk
  ctx.fillStyle = 'rgba(58, 40, 30, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 17, 15, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle 2-strand pixel/soft steam wisps
  const sway = Math.sin(timeSec * 2.2) * 2.2;
  ctx.strokeStyle = 'rgba(214, 198, 180, 0.55)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -18);
  ctx.quadraticCurveTo(-7 + sway, -25, -3 - sway * 0.5, -31);
  ctx.moveTo(4, -17);
  ctx.quadraticCurveTo(7 - sway, -24, 3 + sway * 0.5, -29);
  ctx.stroke();

  // Cream paper takeaway cup body
  ctx.fillStyle = '#fff9ec';
  ctx.strokeStyle = '#3a281e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.lineTo(12, -10);
  ctx.lineTo(9.5, 16);
  ctx.lineTo(-9.5, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Caramel brown sleeve with tiny paw print
  ctx.fillStyle = '#c87a42';
  ctx.beginPath();
  ctx.moveTo(-11.2, -2);
  ctx.lineTo(11.2, -2);
  ctx.lineTo(10.3, 9.5);
  ctx.lineTo(-10.3, 9.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Tiny cream paw icon on sleeve
  ctx.fillStyle = '#fff9ec';
  ctx.beginPath();
  ctx.ellipse(0, 4.8, 3.1, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [px, py] of [[-3.1, 1.8], [0, 1.1], [3.1, 1.8]] as const) {
    ctx.beginPath();
    ctx.arc(px, py, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cup lid
  ctx.fillStyle = '#5a3926';
  ctx.beginPath();
  traceRoundRectPath(ctx, -14, -15, 28, 6, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7c5138';
  ctx.beginPath();
  traceRoundRectPath(ctx, -11, -18, 22, 3.5, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Crisp custom SVG preview icon for each accessory card in the Accessories Plaza */
export function renderAccessoryThumbSvg(item: AccessoryCatalogItem): string {
  const c = item.defaultColor;
  const a = item.defaultAccent;
  switch (item.id) {
    case 'witch-hat':
      return `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="74" rx="40" ry="10" fill="${c}"/><path d="M26 72 Q42 30 64 14 Q68 42 74 72 Z" fill="${c}"/><rect x="29" y="61" width="42" height="9" rx="3" fill="${a}"/><rect x="44" y="60" width="12" height="11" rx="2" fill="none" stroke="#fff6cc" stroke-width="2.5"/></svg>`;
    case 'beret':
      return `<svg viewBox="0 0 100 100"><ellipse cx="52" cy="56" rx="36" ry="20" transform="rotate(-12 52 56)" fill="${c}"/><path d="M48 35 L53 23" stroke="${c}" stroke-width="5" stroke-linecap="round"/><circle cx="34" cy="58" r="5" fill="${a}"/></svg>`;
    case 'sprout':
      return `<svg viewBox="0 0 100 100"><path d="M50 82 Q54 56 50 38" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="32" cy="38" rx="19" ry="10" transform="rotate(-24 32 38)" fill="${c}"/><ellipse cx="68" cy="38" rx="19" ry="10" transform="rotate(24 68 38)" fill="${a}"/></svg>`;
    case 'halo':
      return `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="50" rx="34" ry="12" fill="none" stroke="${c}" stroke-width="9"/><ellipse cx="50" cy="50" rx="34" ry="12" fill="none" stroke="${a}" stroke-width="3"/></svg>`;
    case 'straw-hat':
      return `<svg viewBox="0 0 100 100"><ellipse cx="50" cy="66" rx="42" ry="12" fill="${c}" stroke="#9c7834" stroke-width="2"/><path d="M24 64 A26 24 0 0 1 76 64 Z" fill="${c}" stroke="#9c7834" stroke-width="2"/><rect x="24" y="55" width="52" height="8" rx="3" fill="${a}"/></svg>`;
    case 'fish-clip':
      return `<svg viewBox="0 0 100 100"><ellipse cx="44" cy="50" rx="26" ry="16" fill="${c}"/><polygon points="66,50 86,34 86,66" fill="${a}"/><circle cx="31" cy="47" r="4" fill="#131620"/></svg>`;
    case 'chef-hat':
      return `<svg viewBox="0 0 100 100"><circle cx="32" cy="44" r="18" fill="${c}"/><circle cx="68" cy="44" r="18" fill="${c}"/><circle cx="50" cy="34" r="22" fill="${c}"/><rect x="24" y="52" width="52" height="24" rx="5" fill="${c}" stroke="${a}" stroke-width="2"/></svg>`;
    case 'bucket-hat':
      return `<svg viewBox="0 0 100 100"><path d="M14 70 L28 34 L72 34 L86 70 Q50 78 14 70 Z" fill="${c}"/><rect x="24" y="54" width="52" height="7" rx="3" fill="${a}"/></svg>`;
    case 'pixel-shades':
      return `<svg viewBox="0 0 100 100"><rect x="10" y="38" width="80" height="8" fill="${c}"/><rect x="14" y="46" width="32" height="10" fill="${c}"/><rect x="19" y="56" width="22" height="8" fill="${c}"/><rect x="54" y="46" width="32" height="10" fill="${c}"/><rect x="59" y="56" width="22" height="8" fill="${c}"/><rect x="20" y="46" width="7" height="6" fill="#fff"/><rect x="27" y="52" width="7" height="6" fill="#fff"/><rect x="60" y="46" width="7" height="6" fill="#fff"/><rect x="67" y="52" width="7" height="6" fill="#fff"/></svg>`;
    case 'round-glasses':
      return `<svg viewBox="0 0 100 100"><circle cx="30" cy="52" r="18" fill="rgba(168,228,255,0.22)" stroke="${c}" stroke-width="4"/><circle cx="70" cy="52" r="18" fill="rgba(168,228,255,0.22)" stroke="${c}" stroke-width="4"/><path d="M48 52 Q50 45 52 52" fill="none" stroke="${c}" stroke-width="4"/></svg>`;
    case 'heart-blush':
      return `<svg viewBox="0 0 100 100"><ellipse cx="30" cy="58" rx="14" ry="9" fill="${c}"/><ellipse cx="70" cy="58" rx="14" ry="9" fill="${c}"/><polygon points="50,24 54,36 66,40 54,44 50,56 46,44 34,40 46,36" fill="${a}"/></svg>`;
    case 'red-bowtie':
      return `<svg viewBox="0 0 100 100"><polygon points="50,50 18,30 18,70" fill="${c}"/><polygon points="50,50 82,30 82,70" fill="${c}"/><circle cx="50" cy="50" r="10" fill="${a}"/></svg>`;
    case 'winter-scarf':
      return `<svg viewBox="0 0 100 100"><path d="M16 42 Q50 58 84 42 L82 58 Q50 74 18 58 Z" fill="#d94f38" stroke="#3a281e" stroke-width="3"/><rect x="24" y="54" width="18" height="30" rx="4" fill="#d94f38" stroke="#3a281e" stroke-width="3"/><line x1="25" y1="64" x2="41" y2="64" stroke="#faf0dc" stroke-width="3.5"/><line x1="25" y1="74" x2="41" y2="74" stroke="#faf0dc" stroke-width="3.5"/><line x1="48" y1="49" x2="52" y2="64" stroke="#faf0dc" stroke-width="3"/><line x1="66" y1="45" x2="70" y2="60" stroke="#faf0dc" stroke-width="3"/></svg>`;
    case 'xmas-antlers':
      return `<svg viewBox="0 0 100 100"><path d="M22 68 Q50 56 78 68" fill="none" stroke="#6f4226" stroke-width="6" stroke-linecap="round"/><path d="M36 62 Q28 42 22 22 M31 46 L42 34 M26 34 L14 28" fill="none" stroke="#8c5634" stroke-width="7" stroke-linecap="round"/><path d="M64 62 Q72 42 78 22 M69 46 L58 34 M74 34 L86 28" fill="none" stroke="#8c5634" stroke-width="7" stroke-linecap="round"/><ellipse cx="42" cy="60" rx="10" ry="5" transform="rotate(-24 42 60)" fill="#4f9d5a"/><ellipse cx="58" cy="60" rx="10" ry="5" transform="rotate(24 58 60)" fill="#4f9d5a"/><circle cx="46" cy="62" r="4.5" fill="#df4836"/><circle cx="54" cy="62" r="4.5" fill="#df4836"/></svg>`;
    case 'monday-coffee':
      return `<svg viewBox="0 0 100 100"><path d="M42 26 Q38 18 43 12 M56 26 Q60 18 55 12" fill="none" stroke="#b89f86" stroke-width="3.5" stroke-linecap="round"/><rect x="26" y="30" width="48" height="10" rx="4" fill="#5a3926" stroke="#3a281e" stroke-width="2.5"/><path d="M30 40 L70 40 L64 84 L36 84 Z" fill="#fff9ec" stroke="#3a281e" stroke-width="3"/><path d="M32 52 L68 52 L66 70 L34 70 Z" fill="#c87a42" stroke="#3a281e" stroke-width="2.5"/><circle cx="50" cy="63" r="4.5" fill="#fff9ec"/><circle cx="44" cy="57" r="2" fill="#fff9ec"/><circle cx="50" cy="56" r="2" fill="#fff9ec"/><circle cx="56" cy="57" r="2" fill="#fff9ec"/></svg>`;
    case 'friday-shades':
      return `<svg viewBox="0 0 100 100"><path d="M44 50 Q50 44 56 50" fill="none" stroke="#e4b857" stroke-width="4"/><rect x="12" y="38" width="34" height="24" rx="8" fill="#4a3728" stroke="#3b261b" stroke-width="4"/><rect x="54" y="38" width="34" height="24" rx="8" fill="#4a3728" stroke="#3b261b" stroke-width="4"/><line x1="18" y1="56" x2="32" y2="42" stroke="#fff6e0" stroke-width="4" stroke-opacity="0.55" stroke-linecap="round"/><line x1="60" y1="56" x2="74" y2="42" stroke="#fff6e0" stroke-width="4" stroke-opacity="0.55" stroke-linecap="round"/></svg>`;
    default:
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="24" fill="${c}"/></svg>`;
  }
}

/** Validate magic bytes (PNG/JPEG/WebP only — strictly rejects SVG!) and re-encode via Canvas */
export async function validateRasterImageFile(file: File): Promise<void> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('图片大小不能超过 5 MB');
  }
  const lower = (file.name || '').toLowerCase();
  if (lower.endsWith('.svg') || file.type === 'image/svg+xml') {
    throw new Error('出于安全限制，不支持上传 SVG，请使用 PNG / WebP / JPG');
  }
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng =
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isJpeg = header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isWebp =
    header.length >= 12 &&
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50;
  if (!isPng && !isJpeg && !isWebp) {
    throw new Error('仅支持 PNG / WebP / JPEG 图片格式');
  }
}

/** Auto-crop & optional white-background removal for user uploaded PNG/JPG/WebP accessories */
export async function processUploadedSticker(file: File, removeWhite: boolean): Promise<string> {
  await validateRasterImageFile(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('无法解析该图片'));
      img.onload = () => {
        const maxSide = 384;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) return reject(new Error('Canvas 初始化失败'));
        ctx.drawImage(img, 0, 0, w, h);
        if (removeWhite) {
          const data = ctx.getImageData(0, 0, w, h);
          const d = data.data;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2];
            if (r > 238 && g > 238 && b > 238) {
              d[i + 3] = 0;
            }
          }
          ctx.putImageData(data, 0, 0);
        }
        resolve(c.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
