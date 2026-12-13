/**
 * #4 租房/小猫房间尺寸摆家具模拟器（room-layout-sim）核心米制几何与防撞引擎（零第三方依赖）
 * - 3 套典型租房户型（9㎡ 紧凑次卧 / 14㎡ 标准主卧 / 22㎡ 独居一居室）
 * - 8 大高频家具暖纸建筑线稿库（含猫爬架与封闭猫砂盆）
 * - 真实米制 5cm 网格吸附、90° 开门弧线几何碰撞、家具重叠检测、< 55cm 过道陶土红预警
 * - 45cm 主推比例小猫（严格锁定：小黑猫 black / 布偶猫 ragdoll / 三花猫 calico）
 */
import { lockToApprovedBreed } from '../shared/brandCats.js';

export const AISLE_WARN_MIN_M = 0.55; // < 55cm 过道偏窄预警
export const WALL_FLUSH_TOL_M = 0.06; // <= 6cm 视为正常靠墙贴放，不报窄缝
export const GRID_SNAP_M = 0.05; // 5cm 吸附步长
export const CAT_LENGTH_M = 0.45; // 真实小猫身长 45cm 比例尺

export const FURNITURE_CATALOG = [
  { type: 'bed15', name: '双人床 1.5m', shortName: '双人床', w: 1.5, h: 2.0, group: 'sleep' },
  { type: 'bed18', name: '大双人床 1.8m', shortName: '1.8m大床', w: 1.8, h: 2.0, group: 'sleep' },
  { type: 'wardrobe', name: '衣柜', shortName: '衣柜', w: 1.5, h: 0.6, group: 'storage' },
  { type: 'desk12', name: '书桌 1.2m', shortName: '书桌', w: 1.2, h: 0.6, group: 'work' },
  { type: 'desk14', name: '大书桌 1.4m', shortName: '大书桌', w: 1.4, h: 0.7, group: 'work' },
  { type: 'chair', name: '人体工学椅', shortName: '工学椅', w: 0.6, h: 0.6, group: 'work' },
  { type: 'nightstand', name: '床头柜', shortName: '床头柜', w: 0.45, h: 0.45, group: 'sleep' },
  { type: 'sofa', name: '小沙发', shortName: '小沙发', w: 1.6, h: 0.8, group: 'lounge' },
  { type: 'cattree', name: '猫爬架', shortName: '猫爬架', w: 0.6, h: 0.6, group: 'pet' },
  { type: 'litterbox', name: '封闭猫砂盆', shortName: '猫砂盆', w: 0.55, h: 0.45, group: 'pet' },
];

export const ROOM_PRESETS = [
  {
    id: 'compact9',
    label: '9㎡ 紧凑次卧',
    subtitle: '3.0 × 3.0m',
    roomW: 3.0,
    roomH: 3.0,
    door: { wall: 'bottom', offsetM: 0.25, widthM: 0.85, swingDir: 'right' },
    window: { wall: 'top', offsetM: 0.8, widthM: 1.4 },
    items: [
      { id: 'f-bed', type: 'bed15', name: '双人床', x: 0.0, y: 0.0, w: 1.5, h: 2.0, rot: 0 },
      { id: 'f-desk', type: 'desk12', name: '书桌', x: 2.4, y: 0.15, w: 0.6, h: 1.2, rot: 90 },
      { id: 'f-chair', type: 'chair', name: '人体工学椅', x: 1.75, y: 0.45, w: 0.6, h: 0.6, rot: 0 },
      { id: 'f-cat', type: 'cattree', name: '猫爬架', x: 2.35, y: 2.35, w: 0.6, h: 0.6, rot: 0 },
    ],
    cat: { visible: true, breed: 'ragdoll', x: 1.65, y: 1.65 },
  },
  {
    id: 'master14',
    label: '14㎡ 标准主卧',
    subtitle: '4.2 × 3.4m',
    roomW: 4.2,
    roomH: 3.4,
    door: { wall: 'bottom', offsetM: 0.3, widthM: 0.85, swingDir: 'right' },
    window: { wall: 'right', offsetM: 0.75, widthM: 1.8 },
    items: [
      { id: 'f-bed', type: 'bed15', name: '双人床', x: 1.9, y: 0.05, w: 1.5, h: 2.0, rot: 0 },
      { id: 'f-night', type: 'nightstand', name: '床头柜', x: 3.45, y: 0.05, w: 0.45, h: 0.45, rot: 0 },
      { id: 'f-ward', type: 'wardrobe', name: '衣柜', x: 0.05, y: 0.05, w: 0.6, h: 1.5, rot: 90 },
      { id: 'f-desk', type: 'desk12', name: '书桌', x: 2.75, y: 2.75, w: 1.2, h: 0.6, rot: 0 },
      { id: 'f-chair', type: 'chair', name: '人体工学椅', x: 3.05, y: 2.1, w: 0.6, h: 0.6, rot: 0 },
      { id: 'f-cat', type: 'cattree', name: '猫爬架', x: 0.05, y: 1.6, w: 0.6, h: 0.6, rot: 0 },
    ],
    cat: { visible: true, breed: 'ragdoll', x: 1.15, y: 1.45 },
  },
  {
    id: 'studio22',
    label: '22㎡ 独居一居室',
    subtitle: '5.5 × 4.0m',
    roomW: 5.5,
    roomH: 4.0,
    door: { wall: 'left', offsetM: 2.9, widthM: 0.85, swingDir: 'up' },
    window: { wall: 'top', offsetM: 1.6, widthM: 2.2 },
    items: [
      { id: 'f-bed', type: 'bed18', name: '1.8m大床', x: 3.6, y: 0.1, w: 1.8, h: 2.0, rot: 0 },
      { id: 'f-night', type: 'nightstand', name: '床头柜', x: 3.1, y: 0.1, w: 0.45, h: 0.45, rot: 0 },
      { id: 'f-ward', type: 'wardrobe', name: '衣柜', x: 0.05, y: 0.05, w: 1.5, h: 0.6, rot: 0 },
      { id: 'f-sofa', type: 'sofa', name: '小沙发', x: 0.05, y: 1.3, w: 0.8, h: 1.6, rot: 90 },
      { id: 'f-desk', type: 'desk14', name: '大书桌', x: 3.9, y: 3.25, w: 1.4, h: 0.7, rot: 0 },
      { id: 'f-chair', type: 'chair', name: '人体工学椅', x: 4.3, y: 2.6, w: 0.6, h: 0.6, rot: 0 },
      { id: 'f-cat', type: 'cattree', name: '猫爬架', x: 2.0, y: 0.05, w: 0.6, h: 0.6, rot: 0 },
      { id: 'f-lit', type: 'litterbox', name: '猫砂盆', x: 1.9, y: 3.5, w: 0.55, h: 0.45, rot: 0 },
    ],
    cat: { visible: true, breed: 'black', x: 2.1, y: 1.75 },
  },
];

export function snapM(v, step = GRID_SNAP_M) {
  return Math.round((Number(v) || 0) / step) * step;
}

export function round2(v) {
  return Math.round((Number(v) || 0) * 100) / 100;
}

export function createRoomPreset(presetId = 'master14') {
  const found = ROOM_PRESETS.find((p) => p.id === presetId) || ROOM_PRESETS[1];
  return {
    schemaVersion: 1,
    presetId: found.id,
    title: `${found.label}平面布置图`,
    roomW: found.roomW,
    roomH: found.roomH,
    door: { ...found.door },
    window: { ...found.window },
    items: found.items.map((it) => ({ ...it })),
    cat: {
      visible: found.cat.visible,
      breed: lockToApprovedBreed(found.cat.breed, 'ragdoll'),
      x: found.cat.x,
      y: found.cat.y,
    },
    selectedId: found.items[0]?.id || null,
    showSignature: true,
  };
}

export function normalizeRoomState(raw) {
  const def = createRoomPreset('master14');
  const r = raw && typeof raw === 'object' ? raw : {};
  const roomW = round2(Math.max(2.0, Math.min(10.0, Number(r.roomW) || def.roomW)));
  const roomH = round2(Math.max(2.0, Math.min(10.0, Number(r.roomH) || def.roomH)));
  const doorWall = ['top', 'right', 'bottom', 'left'].includes(r.door?.wall) ? r.door.wall : def.door.wall;
  const doorWidth = round2(Math.max(0.7, Math.min(1.1, Number(r.door?.widthM) || 0.85)));
  const doorSpanMax = (doorWall === 'top' || doorWall === 'bottom' ? roomW : roomH) - doorWidth;
  const doorOffset = round2(Math.max(0.05, Math.min(Math.max(0.05, doorSpanMax), Number(r.door?.offsetM ?? def.door.offsetM))));

  const winWall = ['top', 'right', 'bottom', 'left'].includes(r.window?.wall) ? r.window.wall : def.window.wall;
  const winWidth = round2(Math.max(0.8, Math.min(3.2, Number(r.window?.widthM) || 1.6)));
  const winSpanMax = (winWall === 'top' || winWall === 'bottom' ? roomW : roomH) - winWidth;
  const winOffset = round2(Math.max(0.1, Math.min(Math.max(0.1, winSpanMax), Number(r.window?.offsetM ?? def.window.offsetM))));

  const items = Array.isArray(r.items)
    ? r.items.map((it, idx) => {
        const w = round2(Math.max(0.3, Math.min(roomW, Number(it.w) || 0.8)));
        const h = round2(Math.max(0.3, Math.min(roomH, Number(it.h) || 0.6)));
        const x = round2(Math.max(0, Math.min(roomW - w, Number(it.x) || 0)));
        const y = round2(Math.max(0, Math.min(roomH - h, Number(it.y) || 0)));
        return {
          id: String(it.id || `f-${idx + 1}`),
          type: String(it.type || 'desk12'),
          name: String(it.name || '家具').slice(0, 14),
          x,
          y,
          w,
          h,
          rot: ((Math.round(Number(it.rot) || 0) % 360) + 360) % 360,
        };
      })
    : def.items;

  const catRaw = r.cat || def.cat;
  const catX = round2(Math.max(0.05, Math.min(roomW - CAT_LENGTH_M - 0.05, Number(catRaw.x ?? def.cat.x))));
  const catY = round2(Math.max(0.05, Math.min(roomH - 0.35, Number(catRaw.y ?? def.cat.y))));

  return {
    schemaVersion: 1,
    presetId: String(r.presetId || 'master14'),
    title: String(r.title || def.title).slice(0, 24),
    roomW,
    roomH,
    door: {
      wall: doorWall,
      offsetM: doorOffset,
      widthM: doorWidth,
      swingDir: r.door?.swingDir || def.door.swingDir,
    },
    window: {
      wall: winWall,
      offsetM: winOffset,
      widthM: winWidth,
    },
    items,
    cat: {
      visible: catRaw.visible !== false,
      breed: lockToApprovedBreed(catRaw.breed, 'ragdoll'),
      x: catX,
      y: catY,
    },
    selectedId: r.selectedId ?? null,
    showSignature: r.showSignature !== false,
  };
}

/**
 * 计算入户门合页点、门扇闭合线、开启线以及 90° 扇形角度范围（弧度，画布坐标系：+x 向右，+y 向下）
 */
export function computeDoorArcGeometry(roomW, roomH, door) {
  const R = door.widthM || 0.85;
  const off = door.offsetM || 0.3;

  if (door.wall === 'bottom') {
    const hingeX = off;
    const hingeY = roomH;
    // Closes along +x (0 rad), swings inward into room along -y (-PI/2 rad)
    return {
      hingeX,
      hingeY,
      radius: R,
      startAngle: -Math.PI / 2,
      endAngle: 0,
      closedEndX: hingeX + R,
      closedEndY: hingeY,
      openEndX: hingeX,
      openEndY: hingeY - R,
      bbox: { x: hingeX, y: hingeY - R, w: R, h: R },
    };
  }
  if (door.wall === 'top') {
    const hingeX = off;
    const hingeY = 0;
    // Closes along +x (0 rad), swings inward along +y (+PI/2 rad)
    return {
      hingeX,
      hingeY,
      radius: R,
      startAngle: 0,
      endAngle: Math.PI / 2,
      closedEndX: hingeX + R,
      closedEndY: 0,
      openEndX: hingeX,
      openEndY: R,
      bbox: { x: hingeX, y: 0, w: R, h: R },
    };
  }
  if (door.wall === 'left') {
    const hingeX = 0;
    const hingeY = off + R;
    // Closes along -y (-PI/2 rad), swings inward along +x (0 rad)
    return {
      hingeX,
      hingeY,
      radius: R,
      startAngle: -Math.PI / 2,
      endAngle: 0,
      closedEndX: 0,
      closedEndY: off,
      openEndX: R,
      openEndY: hingeY,
      bbox: { x: 0, y: off, w: R, h: R },
    };
  }
  // right wall
  const hingeX = roomW;
  const hingeY = off + R;
  // Closes along -y (-PI/2 rad), swings inward along -x (-PI rad)
  return {
    hingeX,
    hingeY,
    radius: R,
    startAngle: -Math.PI,
    endAngle: -Math.PI / 2,
    closedEndX: roomW,
    closedEndY: off,
    openEndX: roomW - R,
    openEndY: hingeY,
    bbox: { x: roomW - R, y: off, w: R, h: R },
  };
}

function rectsOverlap(a, b, tol = 0.015) {
  return (
    a.x < b.x + b.w - tol &&
    a.x + a.w > b.x + tol &&
    a.y < b.y + b.h - tol &&
    a.y + a.h > b.y + tol
  );
}

/**
 * 精确检测家具矩形是否侵入 90° 门扇扫过扇区（圆心 hinge，半径 R，四分之一圆 bbox 内满足 dist < R - 0.015）
 */
export function rectIntersectsDoorSector(rect, doorGeom) {
  const b = doorGeom.bbox;
  // Clamp rectangle to the quadrant bounding box of the 90° swing sector
  const rx1 = Math.max(rect.x, b.x);
  const ry1 = Math.max(rect.y, b.y);
  const rx2 = Math.min(rect.x + rect.w, b.x + b.w);
  const ry2 = Math.min(rect.y + rect.h, b.y + b.h);
  if (rx2 - rx1 <= 0.015 || ry2 - ry1 <= 0.015) return false;

  // Closest point inside clipped quadrant-rect to circle center (hinge)
  const cx = Math.max(rx1, Math.min(doorGeom.hingeX, rx2));
  const cy = Math.max(ry1, Math.min(doorGeom.hingeY, ry2));
  const dist = Math.hypot(cx - doorGeom.hingeX, cy - doorGeom.hingeY);
  return dist < doorGeom.radius - 0.015;
}

function isIntentionalPair(a, b) {
  const pair = [a.type, b.type].sort().join(':');
  // 书桌与椅子、床与床头柜天然紧贴不算过道窄缝
  return (
    pair === 'chair:desk12' ||
    pair === 'chair:desk14' ||
    pair === 'bed15:nightstand' ||
    pair === 'bed18:nightstand'
  );
}

/**
 * 计算两矩形在轴向上的净距（若另一轴无交集则返回 null；重叠返回 0）
 */
function axialGapBetween(a, b) {
  const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);

  if (overlapY > 0.2) {
    if (a.x + a.w <= b.x + 0.001) return { axis: 'x', gap: b.x - (a.x + a.w) };
    if (b.x + b.w <= a.x + 0.001) return { axis: 'x', gap: a.x - (b.x + b.w) };
  }
  if (overlapX > 0.2) {
    if (a.y + a.h <= b.y + 0.001) return { axis: 'y', gap: b.y - (a.y + a.h) };
    if (b.y + b.h <= a.y + 0.001) return { axis: 'y', gap: a.y - (b.y + b.h) };
  }
  return null;
}

/**
 * 全面房间布局防撞与过道体检
 */
export function evaluateRoomLayout(rawRoom) {
  const room = normalizeRoomState(rawRoom);
  const doorGeom = computeDoorArcGeometry(room.roomW, room.roomH, room.door);
  const doorConflictIds = new Set();
  const overlapIds = new Set();
  const narrowIds = new Set();
  const warnings = [];

  // 1. 开门弧线防撞
  for (const it of room.items) {
    if (rectIntersectsDoorSector(it, doorGeom)) {
      doorConflictIds.add(it.id);
      warnings.push({
        level: 'error',
        kind: 'door',
        itemIds: [it.id],
        text: `注意：${it.name}挡住开门啦`,
      });
    }
  }

  // 2. 家具重叠 & 两家具之间窄过道
  let minWalkAisleM = Infinity;
  for (let i = 0; i < room.items.length; i += 1) {
    for (let j = i + 1; j < room.items.length; j += 1) {
      const a = room.items[i];
      const b = room.items[j];
      if (rectsOverlap(a, b)) {
        overlapIds.add(a.id);
        overlapIds.add(b.id);
        warnings.push({
          level: 'error',
          kind: 'overlap',
          itemIds: [a.id, b.id],
          text: `注意：${a.name}与${b.name}摆放重叠了`,
        });
        continue;
      }

      const gInfo = axialGapBetween(a, b);
      if (gInfo && gInfo.gap > WALL_FLUSH_TOL_M) {
        if (!isIntentionalPair(a, b)) {
          if (gInfo.gap < minWalkAisleM) minWalkAisleM = gInfo.gap;
          if (gInfo.gap < AISLE_WARN_MIN_M) {
            narrowIds.add(a.id);
            narrowIds.add(b.id);
            const cm = Math.round(gInfo.gap * 100);
            warnings.push({
              level: 'warn',
              kind: 'aisle',
              itemIds: [a.id, b.id],
              gapCm: cm,
              text: `${a.name}与${b.name}过道仅 ${cm}cm，偏窄`,
            });
          }
        }
      }
    }
  }

  // 3. 大件家具（如床尾）与墙面之间的尴尬窄缝（0.06m < gap < 0.55m）
  for (const it of room.items) {
    if (it.type !== 'bed15' && it.type !== 'bed18' && it.type !== 'wardrobe') continue;
    const wallGaps = [
      { label: '左墙', gap: it.x },
      { label: '右墙', gap: room.roomW - (it.x + it.w) },
      { label: '上墙', gap: it.y },
      { label: '下墙', gap: room.roomH - (it.y + it.h) },
    ];
    for (const wg of wallGaps) {
      if (wg.gap > WALL_FLUSH_TOL_M && wg.gap < AISLE_WARN_MIN_M) {
        // Ignore if gap is occupied by an intentional companion (e.g. nightstand beside bed)
        const hasBeside = room.items.some(
          (other) => other.id !== it.id && isIntentionalPair(it, other) && !rectsOverlap(it, other),
        );
        if (hasBeside && (wg.label === '左墙' || wg.label === '右墙')) continue;
        if (wg.gap < minWalkAisleM) minWalkAisleM = wg.gap;
        narrowIds.add(it.id);
        const cm = Math.round(wg.gap * 100);
        warnings.push({
          level: 'warn',
          kind: 'wall-aisle',
          itemIds: [it.id],
          gapCm: cm,
          text: `${it.name}距${wg.label}仅 ${cm}cm，过道偏窄`,
        });
      }
    }
  }

  const areaSqm = round2(room.roomW * room.roomH);
  const usedArea = round2(room.items.reduce((sum, it) => sum + it.w * it.h, 0));
  const ok = warnings.length === 0;

  return {
    ok,
    areaSqm,
    usedArea,
    freeRatioPct: areaSqm > 0 ? Math.max(0, Math.round(((areaSqm - usedArea) / areaSqm) * 100)) : 0,
    doorGeom,
    doorConflictIds,
    overlapIds,
    narrowIds,
    warnings,
    minWalkAisleCm: Number.isFinite(minWalkAisleM) ? Math.round(minWalkAisleM * 100) : null,
    summaryText: ok
      ? `放得下 · 开门零阻挡，过道宽敞`
      : warnings[0].text,
  };
}

/**
 * 计算选中家具向 4 个方向（上下左右）到最近墙面或邻近家具的米制净距标尺
 */
export function computeSelectedClearances(room, itemId) {
  const target = room.items.find((it) => it.id === itemId);
  if (!target) return [];

  const rays = [];
  // Left
  let leftBound = 0;
  for (const o of room.items) {
    if (o.id === target.id) continue;
    if (Math.min(target.y + target.h, o.y + o.h) - Math.max(target.y, o.y) > 0.12 && o.x + o.w <= target.x + 0.01) {
      leftBound = Math.max(leftBound, o.x + o.w);
    }
  }
  const leftGap = Math.max(0, target.x - leftBound);
  if (leftGap > WALL_FLUSH_TOL_M) {
    rays.push({
      dir: 'left',
      x1: leftBound,
      y1: target.y + target.h / 2,
      x2: target.x,
      y2: target.y + target.h / 2,
      gapCm: Math.round(leftGap * 100),
      warn: leftGap < AISLE_WARN_MIN_M,
    });
  }

  // Right
  let rightBound = room.roomW;
  for (const o of room.items) {
    if (o.id === target.id) continue;
    if (Math.min(target.y + target.h, o.y + o.h) - Math.max(target.y, o.y) > 0.12 && o.x >= target.x + target.w - 0.01) {
      rightBound = Math.min(rightBound, o.x);
    }
  }
  const rightGap = Math.max(0, rightBound - (target.x + target.w));
  if (rightGap > WALL_FLUSH_TOL_M) {
    rays.push({
      dir: 'right',
      x1: target.x + target.w,
      y1: target.y + target.h / 2,
      x2: rightBound,
      y2: target.y + target.h / 2,
      gapCm: Math.round(rightGap * 100),
      warn: rightGap < AISLE_WARN_MIN_M,
    });
  }

  // Top
  let topBound = 0;
  for (const o of room.items) {
    if (o.id === target.id) continue;
    if (Math.min(target.x + target.w, o.x + o.w) - Math.max(target.x, o.x) > 0.12 && o.y + o.h <= target.y + 0.01) {
      topBound = Math.max(topBound, o.y + o.h);
    }
  }
  const topGap = Math.max(0, target.y - topBound);
  if (topGap > WALL_FLUSH_TOL_M) {
    rays.push({
      dir: 'top',
      x1: target.x + target.w / 2,
      y1: topBound,
      x2: target.x + target.w / 2,
      y2: target.y,
      gapCm: Math.round(topGap * 100),
      warn: topGap < AISLE_WARN_MIN_M,
    });
  }

  // Bottom
  let bottomBound = room.roomH;
  for (const o of room.items) {
    if (o.id === target.id) continue;
    if (Math.min(target.x + target.w, o.x + o.w) - Math.max(target.x, o.x) > 0.12 && o.y >= target.y + target.h - 0.01) {
      bottomBound = Math.min(bottomBound, o.y);
    }
  }
  const bottomGap = Math.max(0, bottomBound - (target.y + target.h));
  if (bottomGap > WALL_FLUSH_TOL_M) {
    rays.push({
      dir: 'bottom',
      x1: target.x + target.w / 2,
      y1: target.y + target.h,
      x2: target.x + target.w / 2,
      y2: bottomBound,
      gapCm: Math.round(bottomGap * 100),
      warn: bottomGap < AISLE_WARN_MIN_M,
    });
  }

  return rays;
}

export function addFurnitureItem(room, catalogType) {
  const def = FURNITURE_CATALOG.find((c) => c.type === catalogType) || FURNITURE_CATALOG[0];
  const w = Math.min(def.w, room.roomW - 0.1);
  const h = Math.min(def.h, room.roomH - 0.1);
  // Place near center-ish open slot, snapped to 5cm
  const x = snapM(Math.max(0.05, Math.min(room.roomW - w - 0.05, (room.roomW - w) / 2)));
  const y = snapM(Math.max(0.05, Math.min(room.roomH - h - 0.05, (room.roomH - h) / 2)));
  const id = `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const item = { id, type: def.type, name: def.shortName, x, y, w, h, rot: 0 };
  return {
    ...room,
    items: [...room.items, item],
    selectedId: id,
  };
}

export function rotateFurnitureItem(room, itemId) {
  return {
    ...room,
    items: room.items.map((it) => {
      if (it.id !== itemId) return it;
      const nw = it.h;
      const nh = it.w;
      const nx = snapM(Math.max(0, Math.min(room.roomW - nw, it.x + (it.w - nw) / 2)));
      const ny = snapM(Math.max(0, Math.min(room.roomH - nh, it.y + (it.h - nh) / 2)));
      return { ...it, x: nx, y: ny, w: nw, h: nh, rot: (it.rot + 90) % 360 };
    }),
  };
}

/**
 * 344px 百宝箱轻量彩蛋「租房速测放不放得下」自动排布器
 */
export function buildQuickFitRoom(roomW, roomH, flags, breed = 'ragdoll') {
  const W = round2(Math.max(2.2, Math.min(8.0, Number(roomW) || 4.2)));
  const H = round2(Math.max(2.2, Math.min(8.0, Number(roomH) || 3.4)));
  const items = [];

  if (flags.bed !== false) {
    const bw = Math.min(1.5, W - 0.1);
    const bh = Math.min(2.0, H - 0.1);
    items.push({
      id: 'q-bed',
      type: 'bed15',
      name: '1.5m床',
      x: round2(Math.max(0.05, W - bw - 0.05)),
      y: 0.05,
      w: bw,
      h: bh,
      rot: 0,
    });
  }
  if (flags.wardrobe !== false) {
    items.push({
      id: 'q-ward',
      type: 'wardrobe',
      name: '1.5m衣柜',
      x: 0.05,
      y: 0.05,
      w: Math.min(1.5, W - 0.1),
      h: 0.6,
      rot: 0,
    });
  }
  if (flags.desk !== false) {
    const dw = Math.min(1.2, W - 0.1);
    items.push({
      id: 'q-desk',
      type: 'desk12',
      name: '1.2m书桌',
      x: round2(Math.max(0.05, W - dw - 0.05)),
      y: round2(Math.max(0.05, H - 0.65)),
      w: dw,
      h: 0.6,
      rot: 0,
    });
  }
  if (flags.cattree !== false) {
    items.push({
      id: 'q-cat',
      type: 'cattree',
      name: '猫爬架',
      x: 0.05,
      y: round2(Math.max(0.75, Math.min(H - 1.55, 1.25))),
      w: 0.6,
      h: 0.6,
      rot: 0,
    });
  }

  return normalizeRoomState({
    presetId: 'quick',
    title: `租房速测 · ${W.toFixed(1)}×${H.toFixed(1)}m`,
    roomW: W,
    roomH: H,
    door: { wall: 'bottom', offsetM: 0.25, widthM: 0.85, swingDir: 'right' },
    window: { wall: 'right', offsetM: round2(Math.max(0.3, H * 0.25)), widthM: round2(Math.min(1.6, H * 0.5)) },
    items,
    cat: {
      visible: true,
      breed: lockToApprovedBreed(breed, 'ragdoll'),
      x: round2(Math.max(0.85, Math.min(W - 0.6, W * 0.36))),
      y: round2(Math.max(0.85, Math.min(H - 0.6, H * 0.48))),
    },
    selectedId: null,
    showSignature: true,
  });
}
