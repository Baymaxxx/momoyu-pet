/**
 * 《合成大摸鱼》纯 Canvas 2D 渲染器（严格零 DOM 依赖，H5 与微信小游戏同源复用）
 * 视觉基因：海边工位晴空暖纸松木 + 方向 B Chiikawa 治愈软糯厚描边
 */
import type { MergeCatEngine } from './engine.ts';
import { getTierSpec, SEASIDE_PALETTE } from './tiers.ts';
import type {
  BubbleNotice,
  Canvas2DContextLike,
  FloatingText,
  Particle,
  PhysicsBody,
  SpriteAtlas,
  SpriteImageLike,
  TierSpec,
} from './types.ts';

function drawRoundedRectPath(
  ctx: Canvas2DContextLike,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function isSpriteReady(img: SpriteImageLike | null | undefined): img is SpriteImageLike {
  if (!img) return false;
  if (typeof img.complete === 'boolean' && !img.complete) return false;
  return img.width > 0 && img.height > 0;
}

/** 绘制标准 5 角星路径 */
function drawStarPath(ctx: Canvas2DContextLike, cx: number, cy: number, outerR: number, innerR: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** 绘制治愈小爱心路径 */
function drawHeartPath(ctx: Canvas2DContextLike, cx: number, cy: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy + size * 0.45);
  ctx.bezierCurveTo(cx - size * 1.1, cy - size * 0.25, cx - size * 0.65, cy - size * 1.15, cx, cy - size * 0.4);
  ctx.bezierCurveTo(cx + size * 0.65, cy - size * 1.15, cx + size * 1.1, cy - size * 0.25, cx, cy + size * 0.45);
  ctx.closePath();
}

/** 绘制单个合成球体（可在主舞台、下颗预览、图鉴与海报中复用） */
export function drawTierToken(
  ctx: Canvas2DContextLike,
  tier: number,
  radius: number,
  sprites: SpriteAtlas,
  options?: { flashAlpha?: number; time?: number },
): void {
  const spec: TierSpec = getTierSpec(tier);
  const strokeW = Math.max(2.2, Math.min(4.6, radius * 0.082));
  const time = options?.time ?? 0;

  // 1. 柔和底球渐变 + 暖白内高光
  const grad = ctx.createRadialGradient(
    -radius * 0.3,
    -radius * 0.35,
    radius * 0.12,
    0,
    0,
    radius,
  );
  grad.addColorStop(0, spec.bgHighlight);
  grad.addColorStop(0.74, spec.bgFill);
  grad.addColorStop(1, spec.ringColor);

  ctx.beginPath();
  ctx.arc(0, 0, radius - strokeW * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // 2. 按阶数绘制主体内容
  if (spec.kind === 'dried-fish') {
    drawDriedFish(ctx, radius);
  } else if (spec.kind === 'yarn-ball') {
    drawYarnBall(ctx, radius);
  } else if (spec.kind === 'keycap') {
    drawKeycap(ctx, radius);
  } else if (spec.kind === 'cardboard-box') {
    drawCardboardBox(ctx, radius);
  } else if (spec.kind === 'seaside-emperor') {
    drawSeasideEmperor(ctx, radius, sprites, time);
  } else if (spec.species) {
    drawCatPortraitBall(ctx, radius, spec, sprites[spec.species]);
  }

  // 3. 左上角软糯糖果高光
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(-radius * 0.34, -radius * 0.42, radius * 0.22, radius * 0.11, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 4. 方向 B 治愈粗描边
  ctx.beginPath();
  ctx.arc(0, 0, radius - strokeW * 0.45, 0, Math.PI * 2);
  ctx.lineWidth = strokeW;
  ctx.strokeStyle = spec.outlineColor;
  ctx.stroke();

  // 5. 合成瞬间柔光闪烁
  if (options?.flashAlpha && options.flashAlpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.65, options.flashAlpha);
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.arc(0, 0, radius - strokeW * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** 1 阶：烤焦糖小鱼干 */
function drawDriedFish(ctx: Canvas2DContextLike, r: number): void {
  ctx.save();
  ctx.rotate(-0.32);

  // 鱼尾
  ctx.beginPath();
  ctx.moveTo(r * 0.26, 0);
  ctx.lineTo(r * 0.62, -r * 0.34);
  ctx.quadraticCurveTo(r * 0.48, 0, r * 0.62, r * 0.34);
  ctx.closePath();
  ctx.fillStyle = '#E59A4B';
  ctx.fill();
  ctx.lineWidth = Math.max(1.8, r * 0.1);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#5B3E2B';
  ctx.stroke();

  // 鱼身
  ctx.beginPath();
  ctx.ellipse(-r * 0.06, 0, r * 0.48, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#F6BC6A';
  ctx.fill();
  ctx.stroke();

  // 焦糖鱼背与小腮
  ctx.beginPath();
  ctx.arc(-r * 0.08, -r * 0.06, r * 0.3, Math.PI * 1.1, Math.PI * 1.9);
  ctx.strokeStyle = '#C97A32';
  ctx.lineWidth = Math.max(1.6, r * 0.09);
  ctx.stroke();

  // 鱼眼与微笑
  ctx.beginPath();
  ctx.arc(-r * 0.28, -r * 0.05, Math.max(1.8, r * 0.085), 0, Math.PI * 2);
  ctx.fillStyle = '#242537';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(-r * 0.12, r * 0.02, r * 0.13, -0.5, 0.9);
  ctx.strokeStyle = '#5B3E2B';
  ctx.lineWidth = Math.max(1.4, r * 0.075);
  ctx.stroke();
  ctx.restore();
}

/** 2 阶：暖珊瑚毛线球 */
function drawYarnBall(ctx: Canvas2DContextLike, r: number): void {
  ctx.save();
  const coreR = r * 0.6;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fillStyle = '#FF8D78';
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.085);
  ctx.strokeStyle = '#5B3E2B';
  ctx.stroke();

  // 毛线纹理弧线
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, coreR - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = '#FFE0D4';
  ctx.lineWidth = Math.max(1.8, r * 0.08);
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.arc(coreR * 0.55, i * coreR * 0.42, coreR * 0.92, Math.PI * 0.65, Math.PI * 1.38);
    ctx.stroke();
  }
  ctx.strokeStyle = '#D95D48';
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.arc(-coreR * 0.55, i * coreR * 0.5, coreR * 0.9, -0.45, 0.45);
    ctx.stroke();
  }
  ctx.restore();

  // 俏皮小线头
  ctx.beginPath();
  ctx.moveTo(coreR * 0.72, coreR * 0.45);
  ctx.quadraticCurveTo(r * 0.78, r * 0.52, r * 0.66, r * 0.18);
  ctx.strokeStyle = '#5B3E2B';
  ctx.lineWidth = Math.max(2, r * 0.085);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

/** 3 阶：橘色机械键帽（回车键） */
function drawKeycap(ctx: Canvas2DContextLike, r: number): void {
  ctx.save();
  const w = r * 1.18;
  const h = r * 1.02;
  const x = -w * 0.5;
  const y = -h * 0.48;

  // 底座阴影斜面
  drawRoundedRectPath(ctx, x, y + h * 0.12, w, h * 0.92, r * 0.24);
  ctx.fillStyle = '#D9552B';
  ctx.fill();
  ctx.lineWidth = Math.max(2.2, r * 0.075);
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  // 键帽顶面
  drawRoundedRectPath(ctx, x + w * 0.08, y, w * 0.84, h * 0.76, r * 0.2);
  ctx.fillStyle = '#FF7D4D';
  ctx.fill();
  ctx.stroke();

  // 顶面暖白回车符号 ↵
  ctx.strokeStyle = SEASIDE_PALETTE.warmPaperBright;
  ctx.lineWidth = Math.max(2.2, r * 0.085);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.18, y + h * 0.24);
  ctx.lineTo(w * 0.18, y + h * 0.44);
  ctx.lineTo(-w * 0.16, y + h * 0.44);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-w * 0.07, y + h * 0.34);
  ctx.lineTo(-w * 0.18, y + h * 0.44);
  ctx.lineTo(-w * 0.07, y + h * 0.54);
  ctx.stroke();
  ctx.restore();
}

/** 4 阶：猫爪快递纸箱 */
function drawCardboardBox(ctx: Canvas2DContextLike, r: number): void {
  ctx.save();
  const w = r * 1.18;
  const h = r * 0.96;
  const x = -w * 0.5;
  const y = -h * 0.42;

  // 箱体主体
  drawRoundedRectPath(ctx, x, y, w, h, r * 0.16);
  ctx.fillStyle = '#E5B273';
  ctx.fill();
  ctx.lineWidth = Math.max(2.4, r * 0.068);
  ctx.strokeStyle = '#5B3E2B';
  ctx.stroke();

  // 顶部翻盖折痕
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.24);
  ctx.lineTo(x + w, y + h * 0.24);
  ctx.stroke();

  // 奶油透明胶带
  drawRoundedRectPath(ctx, -w * 0.15, y - h * 0.06, w * 0.3, h * 0.46, r * 0.06);
  ctx.fillStyle = '#FFF2CC';
  ctx.fill();
  ctx.lineWidth = Math.max(1.8, r * 0.05);
  ctx.strokeStyle = '#8A5E3B';
  ctx.stroke();

  // 可爱小猫爪印章
  ctx.fillStyle = '#8A5E3B';
  ctx.beginPath();
  ctx.ellipse(0, y + h * 0.68, r * 0.15, r * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  const toes = [
    [-0.14, 0.52],
    [-0.05, 0.47],
    [0.05, 0.47],
    [0.14, 0.52],
  ];
  for (const [tx, ty] of toes) {
    ctx.beginPath();
    ctx.arc(r * tx, y + h * ty, r * 0.048, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** 5/6/7 阶：黑米 / 花卷 / 奶盖（直接渲染官方 512×512 高清贴图 + 暖象牙贴纸柔边） */
function drawCatPortraitBall(
  ctx: Canvas2DContextLike,
  r: number,
  spec: TierSpec,
  sprite: SpriteImageLike | null | undefined,
): void {
  // 暖象牙内贴纸光环（确保黑米在任意明暗下都有极清晰轮廓）
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.fillStyle = SEASIDE_PALETTE.stickerWhite;
  ctx.fill();

  if (isSpriteReady(sprite)) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.clip();
    const size = r * 1.72;
    ctx.drawImage(sprite, -size * 0.5, -size * 0.48, size, size);
    ctx.restore();
  } else {
    // 贴图加载前的柔和占位名牌（绝不画简陋几何猫）
    ctx.fillStyle = spec.outlineColor;
    ctx.font = `700 ${Math.round(r * 0.34)}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.name, 0, 0);
  }

  // 7 阶奶盖额外附带两颗治愈小星芒
  if (spec.level === 7) {
    ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
    drawStarPath(ctx, r * 0.54, -r * 0.52, r * 0.14, r * 0.06);
    ctx.fill();
    ctx.fillStyle = '#FFB5C8';
    drawHeartPath(ctx, -r * 0.56, -r * 0.48, r * 0.13);
    ctx.fill();
  }
}

/** 8 阶：海边大猫皇（黑米 + 奶盖 + 花卷三猫挤海边软垫全家福 + 奶油金小皇冠） */
function drawSeasideEmperor(
  ctx: Canvas2DContextLike,
  r: number,
  sprites: SpriteAtlas,
  time: number,
): void {
  // 柔和奶油金光晕圈
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF4';
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.clip();

  // 海边晴空底色
  const sky = ctx.createLinearGradient(0, -r * 0.86, 0, r * 0.86);
  sky.addColorStop(0, '#9ADBF9');
  sky.addColorStop(0.62, '#D7F3FF');
  sky.addColorStop(1, '#FFE6B3');
  ctx.fillStyle = sky;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // 海边条纹软垫
  ctx.beginPath();
  ctx.ellipse(0, r * 0.56, r * 0.78, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FF9C7A';
  ctx.fill();
  ctx.lineWidth = Math.max(2.4, r * 0.04);
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, r * 0.52, r * 0.62, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF7E0';
  ctx.fill();

  // 三猫挤在一起全家福：左黑米、右花卷、中前奶盖
  const sideSize = r * 0.94;
  const centerSize = r * 1.02;
  if (isSpriteReady(sprites.black)) {
    ctx.drawImage(sprites.black, -r * 0.86, -r * 0.24, sideSize, sideSize);
  }
  if (isSpriteReady(sprites.calico)) {
    ctx.drawImage(sprites.calico, -r * 0.08, -r * 0.24, sideSize, sideSize);
  }
  if (isSpriteReady(sprites.ragdoll)) {
    ctx.drawImage(sprites.ragdoll, -centerSize * 0.5, -r * 0.44, centerSize, centerSize);
  }
  ctx.restore();

  // 顶部奶油金小皇冠
  ctx.save();
  const crownY = -r * 0.62 + Math.sin(time * 3.5) * 1.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, crownY + r * 0.14);
  ctx.lineTo(-r * 0.34, crownY - r * 0.14);
  ctx.lineTo(-r * 0.12, crownY);
  ctx.lineTo(0, crownY - r * 0.22);
  ctx.lineTo(r * 0.12, crownY);
  ctx.lineTo(r * 0.34, crownY - r * 0.14);
  ctx.lineTo(r * 0.28, crownY + r * 0.14);
  ctx.closePath();
  ctx.fillStyle = SEASIDE_PALETTE.arcadeGold;
  ctx.fill();
  ctx.lineWidth = Math.max(2.2, r * 0.04);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = SEASIDE_PALETTE.ink;
  ctx.stroke();
  ctx.restore();

  // 四周旋转星光
  const starAngles = [0.25, 2.35, 3.9, 5.5];
  for (let i = 0; i < starAngles.length; i++) {
    const a = starAngles[i] + time * 0.45;
    const sx = Math.cos(a) * r * 0.78;
    const sy = Math.sin(a) * r * 0.78;
    ctx.fillStyle = i % 2 === 0 ? SEASIDE_PALETTE.arcadeGold : '#FFFFFF';
    drawStarPath(ctx, sx, sy, r * 0.11, r * 0.05);
    ctx.fill();
  }
}

export class MergeCatRenderer {
  private sprites: SpriteAtlas;

  constructor(sprites: SpriteAtlas = {}) {
    this.sprites = sprites;
  }

  setSprites(sprites: SpriteAtlas): void {
    this.sprites = sprites;
  }

  render(ctx: Canvas2DContextLike, engine: MergeCatEngine): void {
    const { board } = engine;
    const time = engine.elapsedTime;

    ctx.save();
    ctx.clearRect(0, 0, board.width, board.height);

    // 轻微震屏偏移
    if (engine.shakeTimer > 0 && engine.shakeMagnitude > 0) {
      const mag = engine.shakeMagnitude * Math.min(1, engine.shakeTimer / 0.2);
      const sx = Math.sin(time * 55) * mag;
      const sy = Math.cos(time * 47) * mag * 0.7;
      ctx.translate(sx, sy);
    }

    this.drawSeasideBackground(ctx, engine);
    this.drawContainerBack(ctx, engine);
    this.drawDangerLine(ctx, engine);
    this.drawAimPreview(ctx, engine);
    this.drawBodies(ctx, engine);
    this.drawContainerFront(ctx, engine);
    this.drawParticles(ctx, engine.particles);
    this.drawFloatingTexts(ctx, engine.floatingTexts);
    this.drawBubbles(ctx, engine.bubbles, board);

    ctx.restore();
  }

  private drawSeasideBackground(ctx: Canvas2DContextLike, engine: MergeCatEngine): void {
    const { board } = engine;
    const t = engine.elapsedTime;

    // 晴空渐变
    const sky = ctx.createLinearGradient(0, 0, 0, board.height);
    sky.addColorStop(0, SEASIDE_PALETTE.skyTop);
    sky.addColorStop(0.58, SEASIDE_PALETTE.skyBottom);
    sky.addColorStop(0.76, '#D9F5FF');
    sky.addColorStop(1, '#F6E9CE');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, board.width, board.height);

    // 奶油软云（缓慢漂移）
    ctx.fillStyle = 'rgba(255, 253, 245, 0.88)';
    this.drawCloud(ctx, ((68 + t * 6) % (board.width + 90)) - 45, 42, 0.92);
    this.drawCloud(ctx, ((280 + t * 4) % (board.width + 100)) - 50, 74, 0.72);

    // 远海波浪带
    const seaY = board.height - 134;
    ctx.fillStyle = SEASIDE_PALETTE.seaDeep;
    ctx.fillRect(0, seaY, board.width, 76);

    ctx.fillStyle = SEASIDE_PALETTE.seaFoam;
    ctx.beginPath();
    ctx.moveTo(0, seaY + 12);
    for (let x = 0; x <= board.width; x += 28) {
      const waveY = seaY + 6 + Math.sin(x * 0.04 + t * 2.2) * 3.5;
      ctx.lineTo(x, waveY);
    }
    ctx.lineTo(board.width, seaY + 18);
    ctx.lineTo(0, seaY + 18);
    ctx.closePath();
    ctx.fill();

    // 底部阳光松木工位桌面
    const deskY = board.floorY - 8;
    const deskGrad = ctx.createLinearGradient(0, deskY, 0, board.height);
    deskGrad.addColorStop(0, SEASIDE_PALETTE.pineWood);
    deskGrad.addColorStop(1, SEASIDE_PALETTE.pineWoodMid);
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, deskY, board.width, board.height - deskY);

    ctx.strokeStyle = SEASIDE_PALETTE.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, deskY);
    ctx.lineTo(board.width, deskY);
    ctx.stroke();
  }

  private drawCloud(ctx: Canvas2DContextLike, cx: number, cy: number, s: number): void {
    ctx.beginPath();
    ctx.arc(cx - 18 * s, cy + 4 * s, 14 * s, 0, Math.PI * 2);
    ctx.arc(cx, cy - 4 * s, 19 * s, 0, Math.PI * 2);
    ctx.arc(cx + 20 * s, cy + 4 * s, 14 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawContainerBack(ctx: Canvas2DContextLike, engine: MergeCatEngine): void {
    const { board } = engine;
    const boxX = board.wallLeft;
    const boxY = board.dangerLineY - 12;
    const boxW = board.wallRight - board.wallLeft;
    const boxH = board.floorY - boxY;

    // 暖羊皮纸半透明玻璃盒内底
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 16);
    ctx.fillStyle = 'rgba(255, 249, 236, 0.84)';
    ctx.fill();

    // 淡淡的海边格子纸纹
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(101, 61, 41, 0.055)';
    ctx.lineWidth = 1;
    for (let x = boxX + 24; x < board.wallRight; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, boxY);
      ctx.lineTo(x, board.floorY);
      ctx.stroke();
    }
    for (let y = boxY + 24; y < board.floorY; y += 24) {
      ctx.beginPath();
      ctx.moveTo(boxX, y);
      ctx.lineTo(board.wallRight, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDangerLine(ctx: Canvas2DContextLike, engine: MergeCatEngine): void {
    const { board, dangerRatio } = engine;
    const isWarn = dangerRatio > 0.04;
    const pulse = isWarn ? 0.55 + Math.sin(engine.elapsedTime * 12) * 0.45 : 0.42;

    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = isWarn ? 3 : 2;
    ctx.strokeStyle = isWarn
      ? `rgba(233, 75, 60, ${pulse.toFixed(2)})`
      : 'rgba(101, 61, 41, 0.28)';
    ctx.beginPath();
    ctx.moveTo(board.wallLeft + 8, board.dangerLineY);
    ctx.lineTo(board.wallRight - 8, board.dangerLineY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (isWarn) {
      const labelW = 114;
      const lx = board.wallRight - labelW - 10;
      const ly = board.dangerLineY - 26;
      drawRoundedRectPath(ctx, lx, ly, labelW, 20, 10);
      ctx.fillStyle = SEASIDE_PALETTE.dangerRed;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 11px "PingFang SC", "Hiragino Sans GB", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`要满出来啦 ${Math.round(dangerRatio * 100)}%`, lx + labelW * 0.5, ly + 10.5);
    }
    ctx.restore();
  }

  private drawAimPreview(ctx: Canvas2DContextLike, engine: MergeCatEngine): void {
    if (engine.phase !== 'playing') return;
    const spec = getTierSpec(engine.currentTier);
    const x = engine.aimX;
    const y = engine.board.dropY;

    // 垂直瞄准虚线
    ctx.save();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = 'rgba(36, 37, 55, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + spec.radius + 4);
    ctx.lineTo(x, engine.board.floorY - 6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 待投放球体（冷却中略微透明缩放）
    ctx.save();
    const bob = Math.sin(engine.elapsedTime * 4.2) * 2.2;
    const readyScale = engine.canDrop() ? 1 : 0.72;
    ctx.globalAlpha = engine.canDrop() ? 1 : 0.48;
    ctx.translate(x, y + bob);
    ctx.scale(readyScale, readyScale);
    drawTierToken(ctx, engine.currentTier, spec.radius, this.sprites, {
      time: engine.elapsedTime,
    });
    ctx.restore();
  }

  private drawBodies(ctx: Canvas2DContextLike, engine: MergeCatEngine): void {
    for (let i = 0; i < engine.bodies.length; i++) {
      const b: PhysicsBody = engine.bodies[i];
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.scale(b.scaleX, b.scaleY);

      // 柔和接地投影
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = SEASIDE_PALETTE.ink;
      ctx.beginPath();
      ctx.arc(2, 4, b.radius * 0.96, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawTierToken(ctx, b.tier, b.radius, this.sprites, {
        flashAlpha: b.flashTimer > 0 ? b.flashTimer / 0.26 : 0,
        time: engine.elapsedTime,
      });
      ctx.restore();
    }
  }

  private drawContainerFront(ctx: Canvas2DContextLike, engine: MergeCatEngine): void {
    const { board } = engine;
    const wallW = 10;
    const topY = board.dangerLineY - 14;
    const h = board.floorY - topY + 8;

    // 左松木挡板
    drawRoundedRectPath(ctx, board.wallLeft - wallW, topY, wallW, h, 5);
    ctx.fillStyle = SEASIDE_PALETTE.pineWoodMid;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = SEASIDE_PALETTE.ink;
    ctx.stroke();

    // 右松木挡板
    drawRoundedRectPath(ctx, board.wallRight, topY, wallW, h, 5);
    ctx.fillStyle = SEASIDE_PALETTE.pineWoodMid;
    ctx.fill();
    ctx.stroke();

    // 底部松木托板
    drawRoundedRectPath(ctx, board.wallLeft - wallW - 2, board.floorY, board.wallRight - board.wallLeft + wallW * 2 + 4, 14, 7);
    ctx.fillStyle = SEASIDE_PALETTE.pineWoodDeep;
    ctx.fill();
    ctx.stroke();
  }

  private drawParticles(ctx: Canvas2DContextLike, particles: readonly Particle[]): void {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === 'ring') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4;
        ctx.stroke();
      } else if (p.kind === 'heart') {
        drawHeartPath(ctx, 0, 0, p.size);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (p.strokeColor) {
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = p.strokeColor;
          ctx.stroke();
        }
      } else if (p.kind === 'star') {
        drawStarPath(ctx, 0, 0, p.size, p.size * 0.45);
        ctx.fillStyle = p.color;
        ctx.fill();
        if (p.strokeColor) {
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = p.strokeColor;
          ctx.stroke();
        }
      } else if (p.kind === 'bubble') {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
      }

      ctx.restore();
    }
  }

  private drawFloatingTexts(ctx: Canvas2DContextLike, texts: readonly FloatingText[]): void {
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      const alpha = 1 - Math.pow(ft.life / ft.maxLife, 1.8);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `800 ${ft.fontSize}px "PingFang SC", "Hiragino Sans GB", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = ft.strokeColor;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawBubbles(
    ctx: Canvas2DContextLike,
    bubbles: readonly BubbleNotice[],
    board: { readonly wallLeft: number; readonly wallRight: number },
  ): void {
    const innerPad = 8;
    const maxBoxW = Math.max(120, board.wallRight - board.wallLeft - innerPad * 2);
    const padLeft = 24;
    const padRight = 14;
    const maxTextW = maxBoxW - padLeft - padRight;

    for (let i = 0; i < bubbles.length; i++) {
      const b = bubbles[i];
      const enter = Math.min(1, b.life / 0.16);
      const exit = b.life > b.maxLife - 0.35 ? Math.max(0, (b.maxLife - b.life) / 0.35) : 1;
      const alpha = enter * exit;
      const lift = (1 - enter) * 10;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '700 13px "PingFang SC", "Hiragino Sans GB", sans-serif';
      const label = `${b.speaker}：${b.text}`;
      const textWidth = Math.min(maxTextW, ctx.measureText(label).width);
      const boxW = Math.min(maxBoxW, Math.ceil(textWidth) + padLeft + padRight);
      const boxH = 32;
      const minBx = board.wallLeft + innerPad;
      const maxBx = board.wallRight - boxW - innerPad;
      const bx = Math.max(minBx, Math.min(maxBx, b.x - boxW * 0.5));
      const by = Math.max(18, b.y - boxH + lift - i * 38);

      // 气泡投影
      drawRoundedRectPath(ctx, bx + 2, by + 3, boxW, boxH, 16);
      ctx.fillStyle = 'rgba(36, 37, 55, 0.16)';
      ctx.fill();

      // 暖羊皮纸气泡主体
      drawRoundedRectPath(ctx, bx, by, boxW, boxH, 16);
      ctx.fillStyle = SEASIDE_PALETTE.warmPaperBright;
      ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = SEASIDE_PALETTE.ink;
      ctx.stroke();

      // 左侧角色色小圆点
      ctx.beginPath();
      ctx.arc(bx + 13, by + boxH * 0.5, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = b.accentColor;
      ctx.fill();

      ctx.fillStyle = SEASIDE_PALETTE.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, bx + padLeft, by + boxH * 0.5 + 0.5, boxW - padLeft - padRight);
      ctx.restore();
    }
  }
}
