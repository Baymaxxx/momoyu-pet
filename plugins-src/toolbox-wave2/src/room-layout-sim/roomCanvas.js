/**
 * #4 租房/小猫房间尺寸摆家具模拟器 · 暖纸双色建筑线稿渲染与高清平面图 PNG 导出引擎
 * 严格对齐 wave2-free-tools-design-spec.md 第 4.1 节：
 * - 真实米制 0.5m 淡方格 + 外围完整总宽/总长标尺与总面积
 * - 房门 0.85m 半径 90° 虚线扇形开门弧区；冲突家具柔红高亮 #C94B1E
 * - 专业轻建筑顶视线稿家具（暖白 #FDFBF6 + 暖炭 1.5px 线框 + 内部枕头/挂衣杆/桌面/猫窝细节）
 * - 选中家具实时拉出极细米制净距标尺（< 55cm 标陶土红提醒）
 * - 45cm 主推比例小猫（严格仅限小黑猫 / 布偶猫 / 三花猫）
 * - 干净建筑平面图 PNG 导出（1200×900 横版或 900×1200 竖版自动贴合房型比例）
 */
import {
  FONT_MONO,
  FONT_SANS,
  canvasToPngBlob,
  drawPaperGrain,
  drawPawPrint,
  loadImageBestEffort,
  rrect,
} from '../../../toolbox-wave1/src/shared/canvasKit.js';
import { getApprovedBreedMeta, lockToApprovedBreed } from '../shared/brandCats.js';
import {
  CAT_LENGTH_M,
  computeSelectedClearances,
  evaluateRoomLayout,
  normalizeRoomState,
} from './roomModel.js';

/**
 * 绘制单件暖纸建筑顶视线稿家具（零低幼彩色块）
 */
function drawArchitecturalFurniture(ctx, it, x, y, w, h, opts = {}) {
  const { isSelected, isConflict, isNarrow, scalePxPerM } = opts;

  ctx.save();
  // Base fill
  ctx.fillStyle = isConflict
    ? 'rgba(201, 75, 30, 0.14)'
    : isSelected
      ? '#FFF8F1'
      : '#FDFBF6';
  rrect(ctx, x, y, w, h, Math.min(8, w * 0.12, h * 0.12));
  ctx.fill();

  // Architectural internal details by type
  const detailStroke = isConflict ? 'rgba(201, 75, 30, 0.52)' : 'rgba(92, 76, 62, 0.42)';
  ctx.strokeStyle = detailStroke;
  ctx.lineWidth = Math.max(1, scalePxPerM * 0.012);

  const isHorizontal = w > h;
  if (it.type === 'bed15' || it.type === 'bed18') {
    // Headboard + 2 pillows + blanket fold line
    const pad = Math.min(w, h) * 0.08;
    if (!isHorizontal) {
      // Headboard at top
      ctx.fillStyle = isConflict ? 'rgba(201, 75, 30, 0.12)' : 'rgba(230, 218, 202, 0.65)';
      ctx.fillRect(x + 2, y + 2, w - 4, Math.max(6, h * 0.06));
      const pw = (w - pad * 3) / 2;
      const ph = Math.min(h * 0.18, pw * 0.65);
      rrect(ctx, x + pad, y + h * 0.09, pw, ph, 5);
      ctx.stroke();
      rrect(ctx, x + pad * 2 + pw, y + h * 0.09, pw, ph, 5);
      ctx.stroke();
      // Folded quilt line
      ctx.beginPath();
      ctx.moveTo(x + 4, y + h * 0.36);
      ctx.lineTo(x + w - 4, y + h * 0.36);
      ctx.stroke();
    } else {
      ctx.fillStyle = isConflict ? 'rgba(201, 75, 30, 0.12)' : 'rgba(230, 218, 202, 0.65)';
      ctx.fillRect(x + 2, y + 2, Math.max(6, w * 0.06), h - 4);
      const ph = (h - pad * 3) / 2;
      const pw = Math.min(w * 0.18, ph * 0.65);
      rrect(ctx, x + w * 0.09, y + pad, pw, ph, 5);
      ctx.stroke();
      rrect(ctx, x + w * 0.09, y + pad * 2 + ph, pw, ph, 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + w * 0.36, y + 4);
      ctx.lineTo(x + w * 0.36, y + h - 4);
      ctx.stroke();
    }
  } else if (it.type === 'wardrobe') {
    // Closet rod dashed line + sliding/double door notch
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    if (w >= h) {
      ctx.moveTo(x + 8, y + h * 0.5);
      ctx.lineTo(x + w - 8, y + h * 0.5);
    } else {
      ctx.moveTo(x + w * 0.5, y + 8);
      ctx.lineTo(x + w * 0.5, y + h - 8);
    }
    ctx.stroke();
    ctx.restore();
    // Diagonal cabinet cross cue
    ctx.beginPath();
    if (w >= h) {
      ctx.moveTo(x + w * 0.5, y + 2);
      ctx.lineTo(x + w * 0.5, y + h - 2);
    } else {
      ctx.moveTo(x + 2, y + h * 0.5);
      ctx.lineTo(x + w - 2, y + h * 0.5);
    }
    ctx.stroke();
  } else if (it.type === 'desk12' || it.type === 'desk14') {
    // Desk edge inset + subtle monitor bar
    const inset = Math.min(w, h) * 0.12;
    rrect(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, 3);
    ctx.stroke();
  } else if (it.type === 'chair') {
    // Swivel chair circle + curved backrest
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rad = Math.min(w, h) * 0.34;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, rad * 1.18, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  } else if (it.type === 'sofa') {
    // Backrest + armrests
    const arm = Math.min(w, h) * 0.16;
    if (w >= h) {
      ctx.strokeRect(x + 3, y + 3, w - 6, arm);
      ctx.strokeRect(x + 3, y + 3, arm, h - 6);
      ctx.strokeRect(x + w - arm - 3, y + 3, arm, h - 6);
    } else {
      ctx.strokeRect(x + 3, y + 3, arm, h - 6);
      ctx.strokeRect(x + 3, y + 3, w - 6, arm);
      ctx.strokeRect(x + 3, y + h - arm - 3, w - 6, arm);
    }
  } else if (it.type === 'cattree') {
    // Dual circular cat perches + paw cue
    ctx.beginPath();
    ctx.arc(x + w * 0.38, y + h * 0.4, Math.min(w, h) * 0.24, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w * 0.68, y + h * 0.66, Math.min(w, h) * 0.18, 0, Math.PI * 2);
    ctx.stroke();
  } else if (it.type === 'litterbox') {
    // Rounded hood + entry arch
    rrect(ctx, x + 5, y + 5, w - 10, h - 10, Math.min(w, h) * 0.25);
    ctx.stroke();
  } else if (it.type === 'nightstand') {
    // Small lamp circle
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.22, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Outer crisp architectural stroke
  ctx.strokeStyle = isConflict
    ? '#C94B1E'
    : isSelected
      ? '#E46835'
      : isNarrow
        ? '#B85A32'
        : '#3E332B';
  ctx.lineWidth = isConflict || isSelected ? 2.4 : 1.5;
  rrect(ctx, x, y, w, h, Math.min(8, w * 0.12, h * 0.12));
  ctx.stroke();

  // Centered label + metric size
  const cx = x + w / 2;
  const cy = y + h / 2;
  const minSide = Math.min(w, h);
  const nameSize = Math.max(9.5, Math.min(14, minSide * 0.22));
  const dimSize = Math.max(8.5, Math.min(11.5, nameSize * 0.84));
  const dimText = `${it.w.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}×${it.h.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')}m`;

  // Subtle readable pill behind text so architectural lines never interfere
  ctx.font = `750 ${nameSize}px ${FONT_SANS}`;
  const nameW = ctx.measureText(it.name).width;
  ctx.font = `600 ${dimSize}px ${FONT_MONO}`;
  const dimW = ctx.measureText(dimText).width;
  const boxW = Math.min(w - 6, Math.max(nameW, dimW) + 10);
  const showTwoLines = h >= 36;
  const boxH = showTwoLines ? nameSize + dimSize + 8 : nameSize + 6;

  if (boxW > 18 && h >= 20) {
    ctx.fillStyle = isConflict ? 'rgba(255, 243, 239, 0.92)' : 'rgba(253, 251, 246, 0.88)';
    rrect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, 5);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isConflict ? '#B53812' : '#27201B';
    ctx.font = `750 ${nameSize}px ${FONT_SANS}`;
    if (showTwoLines) {
      ctx.fillText(it.name, cx, cy - dimSize * 0.52, w - 8);
      ctx.fillStyle = isConflict ? '#C94B1E' : '#76695E';
      ctx.font = `600 ${dimSize}px ${FONT_MONO}`;
      ctx.fillText(dimText, cx, cy + nameSize * 0.56, w - 8);
    } else {
      ctx.fillText(it.name, cx, cy, w - 6);
    }
  }
  ctx.restore();
}

/**
 * 绘制房间核心米制图纸区域（供实时交互画布、344px 速测小图和高清 PNG 导出共享）
 */
export async function renderRoomViewport(ctx, rawRoom, box, opts = {}) {
  const room = normalizeRoomState(rawRoom);
  const evalRes = evaluateRoomLayout(room);
  const compact = Boolean(opts.compact);

  // Leave margin for outer metric rulers
  const rulerPadLeft = compact ? 28 : 48;
  const rulerPadTop = compact ? 28 : 44;
  const rulerPadRight = compact ? 16 : 28;
  const rulerPadBottom = compact ? 16 : 26;

  const availW = Math.max(80, box.w - rulerPadLeft - rulerPadRight);
  const availH = Math.max(80, box.h - rulerPadTop - rulerPadBottom);
  const pxPerM = Math.min(availW / room.roomW, availH / room.roomH);
  const roomPxW = room.roomW * pxPerM;
  const roomPxH = room.roomH * pxPerM;
  const originX = box.x + rulerPadLeft + (availW - roomPxW) / 2;
  const originY = box.y + rulerPadTop + (availH - roomPxH) / 2;

  const toPxX = (m) => originX + m * pxPerM;
  const toPxY = (m) => originY + m * pxPerM;

  // 1. Room paper floor & 0.5m metric grid
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(originX, originY, roomPxW, roomPxH);

  // Subtle 0.5m grid lines & 1.0m slightly darker grid lines
  for (let xm = 0.5; xm < room.roomW - 0.001; xm += 0.5) {
    const isMajor = Math.abs(xm - Math.round(xm)) < 0.01;
    ctx.strokeStyle = isMajor ? 'rgba(114, 86, 56, 0.14)' : 'rgba(114, 86, 56, 0.07)';
    ctx.lineWidth = isMajor ? 1 : 0.75;
    ctx.beginPath();
    ctx.moveTo(toPxX(xm), originY);
    ctx.lineTo(toPxX(xm), originY + roomPxH);
    ctx.stroke();
  }
  for (let ym = 0.5; ym < room.roomH - 0.001; ym += 0.5) {
    const isMajor = Math.abs(ym - Math.round(ym)) < 0.01;
    ctx.strokeStyle = isMajor ? 'rgba(114, 86, 56, 0.14)' : 'rgba(114, 86, 56, 0.07)';
    ctx.lineWidth = isMajor ? 1 : 0.75;
    ctx.beginPath();
    ctx.moveTo(originX, toPxY(ym));
    ctx.lineTo(originX + roomPxW, toPxY(ym));
    ctx.stroke();
  }

  // 2. Outer architectural thick wall frame
  ctx.strokeStyle = '#3B3028';
  ctx.lineWidth = compact ? 3.2 : 4.5;
  ctx.strokeRect(originX, originY, roomPxW, roomPxH);

  // 3. Window architectural double-glass glazing line
  const win = room.window;
  ctx.save();
  ctx.strokeStyle = '#6E8FA8';
  ctx.lineWidth = compact ? 4 : 5.5;
  ctx.beginPath();
  if (win.wall === 'top' || win.wall === 'bottom') {
    const wy = win.wall === 'top' ? originY : originY + roomPxH;
    ctx.moveTo(toPxX(win.offsetM), wy);
    ctx.lineTo(toPxX(win.offsetM + win.widthM), wy);
  } else {
    const wx = win.wall === 'left' ? originX : originX + roomPxW;
    ctx.moveTo(wx, toPxY(win.offsetM));
    ctx.lineTo(wx, toPxY(win.offsetM + win.widthM));
  }
  ctx.stroke();
  // Thin white center glass line
  ctx.strokeStyle = '#FAF6EF';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // 4. Door opening gap + 90° swing sector (dashed arc + soft tint)
  const dg = evalRes.doorGeom;
  const hasDoorHit = evalRes.doorConflictIds.size > 0;
  ctx.save();
  // Erase wall segment for door opening
  ctx.strokeStyle = '#FAF6EF';
  ctx.lineWidth = compact ? 5 : 6.5;
  ctx.beginPath();
  ctx.moveTo(toPxX(dg.hingeX), toPxY(dg.hingeY));
  ctx.lineTo(toPxX(dg.closedEndX), toPxY(dg.closedEndY));
  ctx.stroke();

  // 90° swing sector fill
  ctx.fillStyle = hasDoorHit ? 'rgba(201, 75, 30, 0.16)' : 'rgba(228, 104, 53, 0.08)';
  ctx.beginPath();
  ctx.moveTo(toPxX(dg.hingeX), toPxY(dg.hingeY));
  ctx.arc(toPxX(dg.hingeX), toPxY(dg.hingeY), dg.radius * pxPerM, dg.startAngle, dg.endAngle, false);
  ctx.closePath();
  ctx.fill();

  // 90° dashed arc line
  ctx.strokeStyle = hasDoorHit ? '#C94B1E' : '#C97B4B';
  ctx.lineWidth = hasDoorHit ? 2 : 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(toPxX(dg.hingeX), toPxY(dg.hingeY), dg.radius * pxPerM, dg.startAngle, dg.endAngle, false);
  ctx.stroke();
  ctx.setLineDash([]);

  // Door leaf straight panel
  ctx.strokeStyle = hasDoorHit ? '#C94B1E' : '#3B3028';
  ctx.lineWidth = compact ? 2.4 : 3.2;
  ctx.beginPath();
  ctx.moveTo(toPxX(dg.hingeX), toPxY(dg.hingeY));
  ctx.lineTo(toPxX(dg.openEndX), toPxY(dg.openEndY));
  ctx.stroke();

  // Label door arc cleanly
  if (!compact) {
    const midA = (dg.startAngle + dg.endAngle) / 2;
    const lx = toPxX(dg.hingeX) + Math.cos(midA) * dg.radius * pxPerM * 0.56;
    const ly = toPxY(dg.hingeY) + Math.sin(midA) * dg.radius * pxPerM * 0.56;
    ctx.fillStyle = hasDoorHit ? '#B53812' : '#8A674D';
    ctx.font = `700 10.5px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hasDoorHit ? '开门受阻' : '开门区', lx, ly);
  }
  ctx.restore();

  // 5. Render all architectural furniture items
  for (const it of room.items) {
    const isConflict = evalRes.doorConflictIds.has(it.id) || evalRes.overlapIds.has(it.id);
    const isNarrow = evalRes.narrowIds.has(it.id);
    const isSelected = !opts.forExport && room.selectedId === it.id;
    drawArchitecturalFurniture(ctx, it, toPxX(it.x), toPxY(it.y), it.w * pxPerM, it.h * pxPerM, {
      isSelected,
      isConflict,
      isNarrow,
      scalePxPerM: pxPerM,
    });
  }

  // 6. Selected furniture live clearance dimension lines (or warn narrow aisles in export)
  if (!compact && !opts.forExport && room.selectedId) {
    const rays = computeSelectedClearances(room, room.selectedId);
    for (const r of rays) {
      const col = r.warn ? '#C94B1E' : '#5E5146';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = r.warn ? 1.5 : 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(toPxX(r.x1), toPxY(r.y1));
      ctx.lineTo(toPxX(r.x2), toPxY(r.y2));
      ctx.stroke();
      ctx.setLineDash([]);

      const mx = toPxX((r.x1 + r.x2) / 2);
      const my = toPxY((r.y1 + r.y2) / 2);
      const txt = `${r.gapCm}cm`;
      ctx.font = `750 10.5px ${FONT_MONO}`;
      const tw = ctx.measureText(txt).width + 10;
      ctx.fillStyle = r.warn ? '#C94B1E' : '#FAF6EF';
      rrect(ctx, mx - tw / 2, my - 9, tw, 18, 9);
      ctx.fill();
      if (!r.warn) {
        ctx.strokeStyle = 'rgba(114, 86, 56, 0.35)';
        ctx.lineWidth = 1;
        rrect(ctx, mx - tw / 2, my - 9, tw, 18, 9);
        ctx.stroke();
      }
      ctx.fillStyle = r.warn ? '#FFFFFF' : '#27201B';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, mx, my + 0.5);
      ctx.restore();
    }
  }

  // 7. 45cm Real-scale Approved Cat (strictly black / ragdoll / calico ONLY!)
  if (room.cat.visible) {
    const lockedBreed = lockToApprovedBreed(room.cat.breed, 'ragdoll');
    const breedMeta = getApprovedBreedMeta(lockedBreed, 'ragdoll');
    const catW = Math.max(compact ? 26 : 36, CAT_LENGTH_M * pxPerM);
    const catH = catW * 0.88;
    const catCx = toPxX(room.cat.x) + catW / 2;
    const catCy = toPxY(room.cat.y) + catH / 2;

    ctx.save();
    // Soft floor mat halo
    ctx.fillStyle = 'rgba(228, 104, 53, 0.14)';
    ctx.beginPath();
    ctx.ellipse(catCx, catCy + catH * 0.08, catW * 0.56, catH * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(228, 104, 53, 0.52)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([3, 2]);
    ctx.stroke();
    ctx.setLineDash([]);

    const catSrc =
      (opts.catArtMap && opts.catArtMap[lockedBreed]) ||
      opts.catImageSrc ||
      '';
    const catImg = await loadImageBestEffort(catSrc);
    if (catImg) {
      const s = Math.min((catW * 0.96) / catImg.width, (catH * 0.96) / catImg.height);
      const dw = catImg.width * s;
      const dh = catImg.height * s;
      ctx.drawImage(catImg, catCx - dw / 2, catCy - dh / 2, dw, dh);
    } else {
      drawPawPrint(ctx, catCx, catCy, compact ? 0.65 : 0.9, '#E46835');
    }

    // Subtle scale caption below cat
    if (!compact) {
      const cap = `${breedMeta.shortName} 45cm 比例参考`;
      ctx.font = `700 10px ${FONT_SANS}`;
      const cw = ctx.measureText(cap).width + 10;
      const capY = catCy + catH * 0.52 + 8;
      ctx.fillStyle = 'rgba(250, 246, 239, 0.94)';
      rrect(ctx, catCx - cw / 2, capY - 8, cw, 16, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(228, 104, 53, 0.34)';
      ctx.lineWidth = 1;
      rrect(ctx, catCx - cw / 2, capY - 8, cw, 16, 8);
      ctx.stroke();
      ctx.fillStyle = '#B84417';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cap, catCx, capY + 0.5);
    }
    ctx.restore();
  }

  // 8. Outer Metric Rulers (Top Width & Left Height)
  ctx.save();
  ctx.strokeStyle = '#76695E';
  ctx.fillStyle = '#4B3E34';
  ctx.lineWidth = 1.1;
  const rOffset = compact ? 12 : 18;
  const tick = 5;

  // Top width ruler
  const ty = originY - rOffset;
  ctx.beginPath();
  ctx.moveTo(originX, ty);
  ctx.lineTo(originX + roomPxW, ty);
  ctx.moveTo(originX, ty - tick);
  ctx.lineTo(originX, ty + tick);
  ctx.moveTo(originX + roomPxW, ty - tick);
  ctx.lineTo(originX + roomPxW, ty + tick);
  ctx.stroke();

  const wLabel = `${room.roomW.toFixed(2)} m`;
  ctx.font = `750 ${compact ? 10 : 12}px ${FONT_MONO}`;
  const wlW = ctx.measureText(wLabel).width + 10;
  ctx.fillStyle = '#FAF6EF';
  ctx.fillRect(originX + roomPxW / 2 - wlW / 2, ty - 8, wlW, 16);
  ctx.fillStyle = '#27201B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(wLabel, originX + roomPxW / 2, ty);

  // Left height ruler
  const lx = originX - rOffset;
  ctx.beginPath();
  ctx.moveTo(lx, originY);
  ctx.lineTo(lx, originY + roomPxH);
  ctx.moveTo(lx - tick, originY);
  ctx.lineTo(lx + tick, originY);
  ctx.moveTo(lx - tick, originY + roomPxH);
  ctx.lineTo(lx + tick, originY + roomPxH);
  ctx.stroke();

  const hLabel = `${room.roomH.toFixed(2)} m`;
  ctx.save();
  ctx.translate(lx, originY + roomPxH / 2);
  ctx.rotate(-Math.PI / 2);
  const hlW = ctx.measureText(hLabel).width + 10;
  ctx.fillStyle = '#FAF6EF';
  ctx.fillRect(-hlW / 2, -8, hlW, 16);
  ctx.fillStyle = '#27201B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(hLabel, 0, 0);
  ctx.restore();
  ctx.restore();

  ctx.restore();

  return {
    originX,
    originY,
    pxPerM,
    roomPxW,
    roomPxH,
    evalRes,
  };
}

/**
 * 渲染互动预览画布（供官网 /tools/room/ 与百宝箱 344px 速测使用）
 */
export async function renderRoomInteractiveCanvas(canvas, rawRoom, opts = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#FAF6EF';
  ctx.fillRect(0, 0, W, H);
  return renderRoomViewport(ctx, rawRoom, { x: 0, y: 0, w: W, h: H }, opts);
}

/**
 * 渲染干净建筑平面图高清 PNG（1200×900 横版或 900×1200 竖版自动贴合房型比例）
 */
export async function renderRoomBlueprintExportCanvas(canvas, rawRoom, opts = {}) {
  const room = normalizeRoomState(rawRoom);
  const evalRes = evaluateRoomLayout(room);
  const isPortrait = room.roomH > room.roomW * 1.08;
  const W = isPortrait ? 900 : 1200;
  const H = isPortrait ? 1200 : 900;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Warm editorial drafting paper background
  ctx.fillStyle = '#FAF6EF';
  ctx.fillRect(0, 0, W, H);
  drawPaperGrain(ctx, W, H, { count: 380, seed: 20260404 });

  // Outer fine blueprint border
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.24)';
  ctx.lineWidth = 1.8;
  rrect(ctx, 28, 28, W - 56, H - 56, 18);
  ctx.stroke();

  // 2. Top architectural title block + pass/warn badge
  ctx.fillStyle = '#27201B';
  ctx.font = `850 28px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(room.title || '租房尺寸摆家具平面图', 56, 68);

  ctx.fillStyle = '#76695E';
  ctx.font = `650 15px ${FONT_MONO}`;
  ctx.fillText(
    `${room.roomW.toFixed(2)} m × ${room.roomH.toFixed(2)} m · 实测面积 ${evalRes.areaSqm.toFixed(2)} ㎡ · 家具 ${room.items.length} 件`,
    56,
    102,
  );

  // Status pill (Forest Green pass or Terracotta Red warning)
  const badgeText = evalRes.ok
    ? '✓ 开门零阻挡 · 过道宽敞'
    : `⚠ ${evalRes.warnings[0].text}`;
  ctx.font = `750 15px ${FONT_SANS}`;
  const bw = Math.min(460, ctx.measureText(badgeText).width + 32);
  const bx = W - 56 - bw;
  const by = 54;
  ctx.fillStyle = evalRes.ok ? 'rgba(44, 143, 93, 0.13)' : 'rgba(201, 75, 30, 0.14)';
  rrect(ctx, bx, by, bw, 38, 19);
  ctx.fill();
  ctx.strokeStyle = evalRes.ok ? 'rgba(44, 143, 93, 0.36)' : 'rgba(201, 75, 30, 0.45)';
  ctx.lineWidth = 1.4;
  rrect(ctx, bx, by, bw, 38, 19);
  ctx.stroke();
  ctx.fillStyle = evalRes.ok ? '#1F6F46' : '#B53812';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, bx + bw / 2, by + 19.5, bw - 16);

  // Top divider
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(56, 126);
  ctx.lineTo(W - 56, 126);
  ctx.stroke();

  // 3. Main metric floor plan drawing stage
  const footerH = isPortrait ? 210 : 178;
  const planBox = {
    x: 44,
    y: 136,
    w: W - 88,
    h: H - 136 - footerH - 36,
  };
  await renderRoomViewport(ctx, room, planBox, {
    ...opts,
    forExport: true,
    compact: false,
  });

  // 4. Compact furniture inventory table & optional subtle bottom-right title block
  const tableY = H - footerH - 22;
  ctx.fillStyle = '#F2EBE0';
  rrect(ctx, 56, tableY, W - 112, footerH - 18, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
  ctx.lineWidth = 1.2;
  rrect(ctx, 56, tableY, W - 112, footerH - 18, 16);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201B';
  ctx.font = `800 15px ${FONT_SANS}`;
  ctx.fillText('家具尺寸清单 & 空间校验', 76, tableY + 26);

  // 2- or 3-column furniture chips
  const cols = isPortrait ? 2 : 3;
  const innerW = W - 152;
  const colW = innerW / cols;
  const shownItems = room.items.slice(0, isPortrait ? 8 : 9);
  ctx.font = `600 13.5px ${FONT_SANS}`;
  shownItems.forEach((it, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ix = 76 + col * colW;
    const iy = tableY + 54 + row * 28;
    const hit = evalRes.doorConflictIds.has(it.id) || evalRes.overlapIds.has(it.id);
    ctx.fillStyle = hit ? '#C94B1E' : '#5E5146';
    ctx.fillText(
      `• ${it.name}  ${it.w.toFixed(2)}×${it.h.toFixed(2)}m${hit ? '（冲突）' : ''}`,
      ix,
      iy,
      colW - 12,
    );
  });

  // Optional clean minimal corner signature (user can toggle off for pure blueprint!)
  if (room.showSignature !== false) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8A7B6D';
    ctx.font = `600 12.5px ${FONT_MONO}`;
    ctx.fillText('比例网格 0.5m · 摸摸鱼小作坊', W - 76, tableY + footerH - 36);
  }
}

export async function exportRoomBlueprintPngBlob(rawRoom, opts = {}) {
  const canvas = document.createElement('canvas');
  await renderRoomBlueprintExportCanvas(canvas, rawRoom, opts);
  return canvasToPngBlob(canvas);
}
