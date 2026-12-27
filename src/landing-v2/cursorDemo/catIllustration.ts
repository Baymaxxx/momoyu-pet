// 共享暖纸绘本风 Canvas2D 小猫绘制、道具绘制与 WebAudio 拟音合成（零外链、零 base64）

export type IllustrationBreedId =
  | 'black'
  | 'calico'
  | 'ragdoll'
  | 'orange-tabby'
  | 'tuxedo'
  | 'siamese';

export type CatEmotion = 'normal' | 'happy' | 'mischief' | 'dizzy' | 'shock' | 'nap' | 'proud';

export interface CatDrawOptions {
  x: number;
  y: number;
  scale?: number;
  breed: IllustrationBreedId | string;
  facing?: 1 | -1;
  emotion?: CatEmotion;
  leftPawLift?: number;
  rightPawLift?: number;
  tailPhase?: number;
  bob?: number;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  sunglasses?: boolean;
  scarf?: boolean;
  label?: string;
  labelY?: number;
  alpha?: number;
}

interface CatPalette {
  fur: string;
  outline: string;
  earOuter: string;
  earInner: string;
  eyeTop: string;
  eyeBot: string;
  pupil: string;
  nose: string | null;
  mask?: string;
  calicoDark?: string;
  stripe?: string;
  bib?: string;
  paw: string;
  tail: string;
  tailTip: string;
  isDark: boolean;
}

const PALETTES: Record<IllustrationBreedId, CatPalette> = {
  black: {
    fur: '#232433',
    outline: '#161724',
    earOuter: '#232433',
    earInner: '#443d52',
    eyeTop: '#b8ec2c',
    eyeBot: '#f0ff82',
    pupil: '#10121a',
    nose: null,
    paw: '#232433',
    tail: '#232433',
    tailTip: '#232433',
    isDark: true,
  },
  calico: {
    fur: '#fffdf7',
    outline: '#242537',
    earOuter: '#353139',
    earInner: '#f7bec5',
    eyeTop: '#5b963d',
    eyeBot: '#cdf07e',
    pupil: '#151817',
    nose: '#f08e9c',
    mask: '#ef9341',
    calicoDark: '#353139',
    paw: '#fffdf7',
    tail: '#353139',
    tailTip: '#ef9341',
    isDark: false,
  },
  ragdoll: {
    fur: '#fcf8ef',
    outline: '#242537',
    earOuter: '#8d7d70',
    earInner: '#f4c4cb',
    eyeTop: '#2c6bd1',
    eyeBot: '#8ed7ff',
    pupil: '#121827',
    nose: '#ed7386',
    mask: '#98867a',
    paw: '#fffdf8',
    tail: '#827164',
    tailTip: '#5d4f44',
    isDark: false,
  },
  'orange-tabby': {
    fur: '#f5a54d',
    outline: '#242537',
    earOuter: '#e58a34',
    earInner: '#f6bbb6',
    eyeTop: '#be6c12',
    eyeBot: '#ffd66b',
    pupil: '#1a1510',
    nose: '#f08c97',
    stripe: '#bc5e18',
    bib: '#fff8ea',
    paw: '#fff8ea',
    tail: '#ec963d',
    tailTip: '#bc5e18',
    isDark: false,
  },
  tuxedo: {
    fur: '#232634',
    outline: '#161824',
    earOuter: '#232634',
    earInner: '#e7b9c1',
    eyeTop: '#6ec042',
    eyeBot: '#dbf76d',
    pupil: '#101217',
    nose: '#f09ba8',
    bib: '#fffdf8',
    paw: '#fffdf8',
    tail: '#232634',
    tailTip: '#fffdf8',
    isDark: true,
  },
  siamese: {
    fur: '#f6ede0',
    outline: '#242537',
    earOuter: '#4c392d',
    earInner: '#c7aba0',
    eyeTop: '#2660c4',
    eyeBot: '#8fd8ff',
    pupil: '#121725',
    nose: '#3e2c23',
    mask: '#523e31',
    paw: '#4c392d',
    tail: '#4c392d',
    tailTip: '#34251c',
    isDark: false,
  },
};

export function getCatPalette(breed: string): CatPalette {
  const key = (breed === 'orange' ? 'orange-tabby' : breed) as IllustrationBreedId;
  return PALETTES[key] ?? PALETTES.black;
}

export function drawPictureBookCat(ctx: CanvasRenderingContext2D, opts: CatDrawOptions): void {
  const p = getCatPalette(opts.breed);
  const s = opts.scale ?? 1;
  const facing = opts.facing ?? 1;
  const emotion = opts.emotion ?? 'normal';
  const tailPhase = opts.tailPhase ?? 0;
  const bob = opts.bob ?? 0;
  const sx = (opts.scaleX ?? 1) * facing;
  const sy = opts.scaleY ?? 1;
  const leftLift = opts.leftPawLift ?? 0;
  const rightLift = opts.rightPawLift ?? 0;

  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.translate(opts.x, opts.y + bob);
  if (opts.rotation) ctx.rotate(opts.rotation);
  ctx.scale(s * sx, s * sy);

  // Ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(36, 37, 55, 0.14)';
  ctx.beginPath();
  ctx.ellipse(0, 44, 42, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Animated tail
  ctx.save();
  const tailWag = Math.sin(tailPhase) * 14;
  ctx.lineCap = 'round';
  ctx.lineWidth = 14;
  ctx.strokeStyle = p.outline;
  ctx.beginPath();
  ctx.moveTo(26, 28);
  ctx.bezierCurveTo(50, 24, 58 + tailWag * 0.45, -2, 46 + tailWag, -22);
  ctx.stroke();

  ctx.lineWidth = 8.5;
  ctx.strokeStyle = p.tail;
  ctx.beginPath();
  ctx.moveTo(26, 28);
  ctx.bezierCurveTo(50, 24, 58 + tailWag * 0.45, -2, 46 + tailWag, -22);
  ctx.stroke();

  ctx.fillStyle = p.tailTip;
  ctx.beginPath();
  ctx.arc(46 + tailWag, -22, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Rounded chubby body
  ctx.save();
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-34, 34);
  ctx.quadraticCurveTo(-38, -2, -26, -12);
  ctx.lineTo(26, -12);
  ctx.quadraticCurveTo(38, -2, 34, 34);
  ctx.quadraticCurveTo(0, 44, -34, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (p.bib) {
    ctx.fillStyle = p.bib;
    ctx.beginPath();
    ctx.ellipse(0, 14, 17, 21, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.calicoDark && p.mask) {
    ctx.fillStyle = p.mask;
    ctx.beginPath();
    ctx.ellipse(-20, 16, 12, 14, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.calicoDark;
    ctx.beginPath();
    ctx.ellipse(20, 20, 11, 13, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.stripe) {
    ctx.strokeStyle = p.stripe;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-29, 8);
    ctx.lineTo(-19, 10);
    ctx.moveTo(-30, 19);
    ctx.lineTo(-19, 20);
    ctx.moveTo(29, 8);
    ctx.lineTo(19, 10);
    ctx.moveTo(30, 19);
    ctx.lineTo(19, 20);
    ctx.stroke();
  }
  ctx.restore();

  // Optional cozy knit scarf
  if (opts.scarf) {
    ctx.save();
    ctx.fillStyle = '#ff6d42';
    ctx.strokeStyle = '#242537';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-27, -7, 54, 15, 7);
    ctx.fill();
    ctx.stroke();
    // Scarf tail
    ctx.beginPath();
    ctx.roundRect(10, 4, 13, 24, 5);
    ctx.fill();
    ctx.stroke();
    // Knit stripes
    ctx.strokeStyle = '#ffe17a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, -5);
    ctx.lineTo(-14, 6);
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 6);
    ctx.moveTo(12, 16);
    ctx.lineTo(21, 16);
    ctx.stroke();
    ctx.restore();
  }

  // Ears
  const drawEar = (side: -1 | 1) => {
    ctx.save();
    ctx.fillStyle = side === -1 && p.calicoDark ? p.calicoDark : p.earOuter;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 3.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 12, -52);
    ctx.lineTo(side * 33, -72);
    ctx.lineTo(side * 34, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.earInner;
    ctx.beginPath();
    ctx.moveTo(side * 16, -49);
    ctx.lineTo(side * 28, -62);
    ctx.lineTo(side * 28, -39);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawEar(-1);
  drawEar(1);

  // Head
  ctx.save();
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = p.outline;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(0, -28, 39, 31, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head coat markings (clipped inside head)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -28, 37.5, 29.5, 0, 0, Math.PI * 2);
  ctx.clip();

  if (p.calicoDark && p.mask) {
    ctx.fillStyle = p.calicoDark;
    ctx.beginPath();
    ctx.ellipse(-26, -46, 22, 19, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.mask;
    ctx.beginPath();
    ctx.ellipse(26, -43, 21, 18, 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.mask) {
    ctx.fillStyle = p.mask;
    ctx.globalAlpha = opts.breed === 'siamese' ? 0.9 : 0.78;
    ctx.beginPath();
    ctx.ellipse(0, -25, 23, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.stripe) {
    ctx.strokeStyle = p.stripe;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -56);
    ctx.lineTo(-6, -46);
    ctx.moveTo(0, -58);
    ctx.lineTo(0, -45);
    ctx.moveTo(8, -56);
    ctx.lineTo(6, -46);
    ctx.stroke();
  }
  ctx.restore();

  // Rosy cheeks
  ctx.fillStyle = p.isDark ? 'rgba(255, 138, 165, 0.42)' : 'rgba(255, 134, 152, 0.46)';
  ctx.beginPath();
  ctx.ellipse(-22, -19, 6.2, 3.6, 0, 0, Math.PI * 2);
  ctx.ellipse(22, -19, 6.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  const drawEye = (cx: number, side: -1 | 1) => {
    const cy = -28;
    if (emotion === 'happy' || emotion === 'nap') {
      ctx.strokeStyle = p.isDark ? '#ffe378' : '#242537';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (emotion === 'nap') {
        ctx.arc(cx, cy + 2, 7.5, Math.PI * 0.15, Math.PI * 0.85);
      } else {
        ctx.arc(cx, cy + 3, 7.5, Math.PI * 1.15, Math.PI * 1.85);
      }
      ctx.stroke();
      return;
    }
    if (emotion === 'dizzy') {
      ctx.strokeStyle = p.isDark ? '#ffef85' : '#242537';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 6);
      ctx.lineTo(cx + 6, cy + 6);
      ctx.moveTo(cx + 6, cy - 6);
      ctx.lineTo(cx - 6, cy + 6);
      ctx.stroke();
      return;
    }

    const r = emotion === 'shock' ? 9.6 : 8.2;
    const grad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    grad.addColorStop(0, p.eyeTop);
    grad.addColorStop(1, p.eyeBot);
    ctx.fillStyle = grad;
    ctx.strokeStyle = p.isDark ? '#12131c' : '#242537';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.pupil;
    ctx.beginPath();
    ctx.arc(cx, cy, emotion === 'shock' ? 3.2 : 4.6, 0, Math.PI * 2);
    ctx.fill();

    // Sparkle catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 2.6, cy - 2.8, 2.3, 0, Math.PI * 2);
    ctx.arc(cx + 2.5, cy + 2.2, 1.1, 0, Math.PI * 2);
    ctx.fill();

    if (emotion === 'mischief') {
      ctx.strokeStyle = p.isDark ? '#ffe378' : '#242537';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - side * 8, cy - 10);
      ctx.lineTo(cx + side * 7, cy - 6);
      ctx.stroke();
    }
  };
  drawEye(-14, -1);
  drawEye(14, 1);

  // Nose & mouth
  if (p.nose) {
    ctx.fillStyle = p.nose;
    ctx.beginPath();
    ctx.moveTo(-3.6, -21);
    ctx.lineTo(3.6, -21);
    ctx.lineTo(0, -17.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = p.isDark ? '#fff3c4' : '#242537';
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (emotion === 'shock') {
    ctx.ellipse(0, -13, 3.6, 4.4, 0, 0, Math.PI * 2);
  } else if (emotion === 'mischief') {
    ctx.moveTo(-7, -14.5);
    ctx.quadraticCurveTo(0, -10, 8, -16);
  } else {
    ctx.moveTo(-6.5, -15);
    ctx.quadraticCurveTo(-3, -11.5, 0, -15);
    ctx.quadraticCurveTo(3, -11.5, 6.5, -15);
  }
  ctx.stroke();

  // Whiskers
  ctx.strokeStyle = p.isDark ? 'rgba(255, 245, 214, 0.65)' : 'rgba(36, 37, 55, 0.55)';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(-28, -21);
  ctx.lineTo(-42, -23);
  ctx.moveTo(-28, -16);
  ctx.lineTo(-41, -14);
  ctx.moveTo(28, -21);
  ctx.lineTo(42, -23);
  ctx.moveTo(28, -16);
  ctx.lineTo(41, -14);
  ctx.stroke();

  // Optional cool sunglasses
  if (opts.sunglasses) {
    ctx.save();
    ctx.fillStyle = '#181a28';
    ctx.strokeStyle = '#ffcf45';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-27, -36, 22, 15, 4);
    ctx.roundRect(5, -36, 22, 15, 4);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#242537';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-5, -30);
    ctx.lineTo(5, -30);
    ctx.stroke();
    // Specular shine
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-22, -25);
    ctx.lineTo(-15, -33);
    ctx.moveTo(10, -25);
    ctx.lineTo(17, -33);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Front paws (independent lift for keyboard slapping!)
  const drawPaw = (px: number, py: number) => {
    ctx.save();
    ctx.fillStyle = p.paw;
    ctx.strokeStyle = p.outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(px, py, 10.5, 8.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawPaw(-18, 30 - leftLift * 15);
  drawPaw(18, 30 - rightLift * 15);

  ctx.restore();

  // Optional crisp name badge below paws or custom Y (e.g. neatly below keyboard)
  if (opts.label) {
    ctx.save();
    ctx.font = '800 12px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
    const textW = ctx.measureText(opts.label).width;
    const pillW = textW + 18;
    const bx = opts.x - pillW / 2;
    const by = opts.labelY ?? opts.y + 52 * s;
    ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
    ctx.strokeStyle = '#242537';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, pillW, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#242537';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.label, opts.x, by + 11.5);
    ctx.restore();
  }
}

export function drawMiniKeyboard(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  width: number,
  activeKeyIndex: number,
  tone: 'cream' | 'sky' = 'cream',
): void {
  const h = 34;
  const x = cx - width / 2;
  const y = cy - h / 2;
  ctx.save();
  ctx.fillStyle = tone === 'sky' ? '#e7f5ff' : '#fff5d8';
  ctx.strokeStyle = '#242537';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(x, y, width, h, 10);
  ctx.fill();
  ctx.stroke();

  const cols = 8;
  const pad = 7;
  const gap = 4;
  const keyW = (width - pad * 2 - gap * (cols - 1)) / cols;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const kx = x + pad + col * (keyW + gap);
      const ky = y + 6 + row * 12;
      const lit = activeKeyIndex >= 0 && idx === activeKeyIndex % (cols * 2);
      ctx.fillStyle = lit ? '#ffcf45' : '#ffffff';
      ctx.strokeStyle = '#242537';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(kx, ky + (lit ? 1.5 : 0), keyW, 9, 3);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawIcedCoffee(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Straw
  ctx.strokeStyle = '#ff5e34';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -14);
  ctx.lineTo(10, -28);
  ctx.stroke();
  // Cup body
  ctx.fillStyle = '#fff9ec';
  ctx.strokeStyle = '#242537';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-14, -12);
  ctx.lineTo(14, -12);
  ctx.lineTo(10, 18);
  ctx.lineTo(-10, 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Coffee liquid
  ctx.fillStyle = '#8b522c';
  ctx.beginPath();
  ctx.moveTo(-11, -3);
  ctx.lineTo(11, -3);
  ctx.lineTo(8.5, 15.5);
  ctx.lineTo(-8.5, 15.5);
  ctx.closePath();
  ctx.fill();
  // Ice cubes
  ctx.fillStyle = 'rgba(225, 245, 255, 0.9)';
  ctx.fillRect(-7, -1, 6, 6);
  ctx.fillRect(1, 2, 6, 6);
  // Lid
  ctx.fillStyle = '#ffcf45';
  ctx.beginPath();
  ctx.roundRect(-16, -16, 32, 6, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawCatTreat(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(-0.22);
  ctx.fillStyle = '#ffcf45';
  ctx.strokeStyle = '#242537';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-22, -9, 44, 18, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff784f';
  ctx.fillRect(-10, -7, 20, 14);
  ctx.fillStyle = '#fffdf7';
  ctx.font = '900 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('猫条', 0, 0.5);
  ctx.restore();
}

export function drawComicBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  maxWidth: number,
  accent = '#fffdf6',
): void {
  if (!text) return;
  ctx.save();
  ctx.font = '800 12.5px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const measured = ctx.measureText(text).width;
  const w = Math.min(maxWidth, Math.max(88, measured + 24));
  const h = 30;
  const bx = x - w / 2;
  const by = y - h;

  ctx.fillStyle = accent;
  ctx.strokeStyle = '#242537';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 14);
  ctx.fill();
  ctx.stroke();

  // Pointer triangle
  ctx.beginPath();
  ctx.moveTo(x - 6, by + h - 1);
  ctx.lineTo(x, by + h + 7);
  ctx.lineTo(x + 6, by + h - 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(x - 5.5, by + h - 2.5, 11, 3);

  ctx.fillStyle = '#242537';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, by + h / 2 + 0.5, w - 16);
  ctx.restore();
}

export function drawParcelBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tilt = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.fillStyle = '#e5b275';
  ctx.strokeStyle = '#242537';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();
  // Packing tape
  ctx.fillStyle = '#ffe59c';
  ctx.fillRect(-14, -h / 2 + 1.5, 28, h - 3);
  ctx.strokeStyle = '#242537';
  ctx.lineWidth = 2;
  ctx.strokeRect(-14, -h / 2 + 1.5, 28, h - 3);
  // Stamp
  ctx.fillStyle = '#b93f22';
  ctx.font = '900 11px "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('猫猫快递', 0, 2);
  ctx.restore();
}

export function drawStarburst(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  text: string,
  color = '#ffcf45',
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#242537';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  const spikes = 10;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.58;
    const a = (i * Math.PI) / spikes - Math.PI / 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#242537';
  ctx.font = '950 15px "PingFang SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
}

export type SynthesizedFxKind =
  | 'slap'
  | 'coffee'
  | 'treat'
  | 'combo'
  | 'box'
  | 'pancake'
  | 'poof'
  | 'yarn'
  | 'star';

let fxAudioCtx: AudioContext | null = null;

export function playSynthesizedFxSound(kind: SynthesizedFxKind, muted: boolean, volume = 0.65, comboStep = 0): void {
  if (muted) return;
  try {
    if (!fxAudioCtx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      fxAudioCtx = new AC();
    }
    if (fxAudioCtx.state === 'suspended') {
      void fxAudioCtx.resume().catch(() => {});
    }
    const ctx = fxAudioCtx;
    const now = ctx.currentTime;
    const vol = Math.max(0.08, Math.min(0.45, volume * 0.35));

    const playTone = (
      type: OscillatorType,
      startFreq: number,
      endFreq: number,
      delay: number,
      dur: number,
      gainScale = 1,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      const t0 = now + delay;
      osc.frequency.setValueAtTime(startFreq, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
      gain.gain.setValueAtTime(0.0008, t0);
      gain.gain.linearRampToValueAtTime(vol * gainScale, t0 + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    };

    switch (kind) {
      case 'slap':
        playTone('sawtooth', 420, 95, 0, 0.14, 1.0);
        playTone('triangle', 680, 1280, 0.06, 0.16, 0.8);
        break;
      case 'coffee':
        playTone('sine', 660, 880, 0, 0.11, 0.8);
        playTone('sine', 988, 1175, 0.08, 0.14, 0.85);
        break;
      case 'treat':
        playTone('triangle', 523, 659, 0, 0.1, 0.85);
        playTone('triangle', 784, 1046, 0.07, 0.16, 0.9);
        break;
      case 'combo': {
        const pentatonic = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
        const f = pentatonic[comboStep % pentatonic.length];
        playTone('triangle', f, f * 1.12, 0, 0.09, 0.78);
        break;
      }
      case 'box':
        playTone('square', 220, 90, 0, 0.12, 0.7);
        playTone('triangle', 320, 620, 0.14, 0.15, 0.8);
        break;
      case 'pancake':
        playTone('sine', 760, 180, 0, 0.22, 0.85);
        playTone('triangle', 140, 290, 0.21, 0.16, 0.95);
        break;
      case 'poof':
        playTone('sine', 420, 190, 0, 0.15, 0.75);
        playTone('triangle', 580, 940, 0.1, 0.18, 0.85);
        break;
      case 'yarn':
        playTone('sine', 340, 520, 0, 0.1, 0.75);
        playTone('sine', 440, 690, 0.11, 0.12, 0.8);
        break;
      case 'star':
        playTone('sine', 659, 880, 0, 0.11, 0.7);
        playTone('sine', 988, 1318, 0.07, 0.14, 0.75);
        playTone('sine', 1318, 1568, 0.14, 0.18, 0.7);
        break;
    }
  } catch {
    // ignore WebAudio failures
  }
}
