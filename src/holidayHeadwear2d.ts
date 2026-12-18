/**
 * 节假日自动限定头饰（轻量纯 Canvas 2D 绘本矢量模块，0 外部图片 / 0 重衣橱模块依赖）
 * - 内置 2026–2028 公历 + 农历精确日期表（经 Asia/Shanghai 紫金山天文台农历核对）
 * - 严格礼让优先级：presenceAway > goldenCrown > santaHat > hasUserHeadTop > holidayHeadwear
 * - 全程兼容 Safari 13–15 旧版语法与 Canvas 2D 原语
 */

export type HolidayHeadwearId =
  | 'new-year'
  | 'spring-festival'
  | 'valentine'
  | 'dragon-boat'
  | 'mid-autumn'
  | 'christmas';

export interface HolidayHeadwearMeta {
  id: HolidayHeadwearId;
  name: string;
  label: string;
}

export interface HolidayRenderPriorityInput {
  enabled: boolean;
  activeHoliday: HolidayHeadwearId | null;
  presenceAway: boolean;
  goldenCrown: boolean;
  santaHat: boolean;
  hasUserHeadTop: boolean;
  privacyMode?: boolean;
  treatActive?: boolean;
}

export const HOLIDAY_HEADWEAR_CATALOG: readonly HolidayHeadwearMeta[] = [
  { id: 'new-year', name: '烟花金冠', label: '元旦限定' },
  { id: 'spring-festival', name: '醒狮红帽', label: '春节限定' },
  { id: 'valentine', name: '爱心发卡', label: '情人节限定' },
  { id: 'dragon-boat', name: '小粽子发卡', label: '端午限定' },
  { id: 'mid-autumn', name: '玉兔月亮发卡', label: '中秋限定' },
  { id: 'christmas', name: '圣诞红帽鹿角', label: '圣诞限定' },
];

interface HolidayDateRange {
  id: HolidayHeadwearId;
  start: string; // YYYY-MM-DD (inclusive)
  end: string;   // YYYY-MM-DD (inclusive)
}

/**
 * 2026–2028 精确公历 + 农历节假日范围表：
 * - 元旦：1/1–1/3
 * - 春节（除夕–正月初七）：
 *   2026: 02-16（除夕）~ 02-23（初七）
 *   2027: 02-06（除夕）~ 02-13（初七）
 *   2028: 01-25（除夕）~ 02-01（初七）
 * - 情人节：2/14
 * - 端午（农历五月初五）：2026-06-19 / 2027-06-09 / 2028-05-28
 * - 中秋（农历八月十五）：2026-09-25 / 2027-09-15 / 2028-10-03
 * - 圣诞：12/24–12/26
 */
export const HOLIDAY_CALENDAR_2026_2028: readonly HolidayDateRange[] = [
  // 2026
  { id: 'new-year', start: '2026-01-01', end: '2026-01-03' },
  { id: 'valentine', start: '2026-02-14', end: '2026-02-14' },
  { id: 'spring-festival', start: '2026-02-16', end: '2026-02-23' },
  { id: 'dragon-boat', start: '2026-06-19', end: '2026-06-19' },
  { id: 'mid-autumn', start: '2026-09-25', end: '2026-09-25' },
  { id: 'christmas', start: '2026-12-24', end: '2026-12-26' },
  // 2027
  { id: 'new-year', start: '2027-01-01', end: '2027-01-03' },
  { id: 'spring-festival', start: '2027-02-06', end: '2027-02-13' },
  { id: 'valentine', start: '2027-02-14', end: '2027-02-14' },
  { id: 'dragon-boat', start: '2027-06-09', end: '2027-06-09' },
  { id: 'mid-autumn', start: '2027-09-15', end: '2027-09-15' },
  { id: 'christmas', start: '2027-12-24', end: '2027-12-26' },
  // 2028
  { id: 'new-year', start: '2028-01-01', end: '2028-01-03' },
  { id: 'spring-festival', start: '2028-01-25', end: '2028-02-01' },
  { id: 'valentine', start: '2028-02-14', end: '2028-02-14' },
  { id: 'dragon-boat', start: '2028-05-28', end: '2028-05-28' },
  { id: 'mid-autumn', start: '2028-10-03', end: '2028-10-03' },
  { id: 'christmas', start: '2028-12-24', end: '2028-12-26' },
];

export function normalizeHolidayHeadwearId(raw: string | null | undefined): HolidayHeadwearId | null {
  if (!raw || typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/_/g, '-');
  if (key === 'new-year' || key === 'newyear' || key === 'yuandan') return 'new-year';
  if (key === 'spring-festival' || key === 'spring' || key === 'cny' || key === 'chunjie') {
    return 'spring-festival';
  }
  if (key === 'valentine' || key === 'valentines' || key === 'qixi-heart') return 'valentine';
  if (key === 'dragon-boat' || key === 'dragonboat' || key === 'duanwu' || key === 'zongzi') {
    return 'dragon-boat';
  }
  if (key === 'mid-autumn' || key === 'midautumn' || key === 'zhongqiu' || key === 'moon') {
    return 'mid-autumn';
  }
  if (key === 'christmas' || key === 'xmas' || key === 'shengdan') return 'christmas';
  return null;
}

export function formatIsoLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function readHolidayOverrideFromSearch(search?: string): HolidayHeadwearId | null {
  let rawSearch = search;
  if (rawSearch === undefined) {
    try {
      rawSearch = typeof window !== 'undefined' && window.location ? window.location.search : '';
    } catch {
      rawSearch = '';
    }
  }
  if (!rawSearch) return null;
  try {
    const params = new URLSearchParams(rawSearch);
    const val = params.get('holiday');
    if (!val) return null;
    return normalizeHolidayHeadwearId(val);
  } catch {
    return null;
  }
}

export function resolveActiveHolidayHeadwear(
  date: Date = new Date(),
  overrideId?: string | null,
): HolidayHeadwearId | null {
  if (overrideId !== undefined && overrideId !== null && overrideId !== '') {
    const low = overrideId.trim().toLowerCase();
    if (low === 'none' || low === 'off') return null;
    const normalized = normalizeHolidayHeadwearId(overrideId);
    if (normalized) return normalized;
  }

  const iso = formatIsoLocalDate(date);
  for (let i = 0; i < HOLIDAY_CALENDAR_2026_2028.length; i++) {
    const entry = HOLIDAY_CALENDAR_2026_2028[i];
    if (iso >= entry.start && iso <= entry.end) {
      return entry.id;
    }
  }

  // 2029+ 公历固定节日安全兜底（元旦/情人节/圣诞）
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (month === 1 && day >= 1 && day <= 3) return 'new-year';
  if (month === 2 && day === 14) return 'valentine';
  if (month === 12 && day >= 24 && day <= 26) return 'christmas';
  return null;
}

/**
 * 严格礼让优先级：presenceAway > goldenCrown > santaHat > hasUserHeadTop > holidayHeadwear
 */
export function shouldRenderHolidayHeadwear(input: HolidayRenderPriorityInput): boolean {
  if (!input.enabled || !input.activeHoliday) return false;
  if (input.privacyMode || input.treatActive) return false;
  if (input.presenceAway) return false;
  if (input.goldenCrown) return false;
  if (input.santaHat) return false;
  if (input.hasUserHeadTop) return false;
  return true;
}

function drawFourPointStar(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rot: number,
): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
}

function drawNewYearFireworkCrown(c: CanvasRenderingContext2D, phase: number): void {
  const pulse = 0.85 + 0.15 * Math.sin(phase * 2.6);

  // Contact shadow
  c.fillStyle = 'rgba(42, 24, 14, 0.2)';
  c.beginPath();
  c.ellipse(0, 3.5, 24, 5.5, 0, 0, Math.PI * 2);
  c.fill();

  // Warm gold storybook crown body
  const grad = c.createLinearGradient(-20, -24, 20, 4);
  grad.addColorStop(0, '#ffe999');
  grad.addColorStop(0.5, '#f6be4f');
  grad.addColorStop(1, '#d88b26');
  c.fillStyle = grad;
  c.strokeStyle = '#7c4a12';
  c.lineWidth = 1.9;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-21, 1);
  c.lineTo(-24, -18);
  c.lineTo(-10, -9);
  c.lineTo(0, -24);
  c.lineTo(10, -9);
  c.lineTo(24, -18);
  c.lineTo(21, 1);
  c.quadraticCurveTo(0, 5.5, -21, 1);
  c.closePath();
  c.fill();
  c.stroke();

  // Velvet trim band
  c.fillStyle = '#e2554c';
  c.beginPath();
  c.ellipse(0, 0.4, 20, 3.2, 0, 0, Math.PI * 2);
  c.fill();

  // Crown jewels
  const tips: Array<[number, number, string]> = [
    [-24, -19.5, '#ff8e72'],
    [0, -25.8, '#fff5cc'],
    [24, -19.5, '#ff8e72'],
  ];
  for (let i = 0; i < tips.length; i++) {
    const [tx, ty, col] = tips[i];
    c.fillStyle = col;
    c.strokeStyle = '#7c4a12';
    c.lineWidth = 1.3;
    c.beginPath();
    c.arc(tx, ty, 3.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  // Two delicate firework bursts hovering above crown
  const bursts: Array<[number, number, number, string]> = [
    [-16, -34, 7.2 * pulse, '#ff7b6b'],
    [17, -32, 6.4 * (1.85 - pulse), '#ffd166'],
  ];
  for (let b = 0; b < bursts.length; b++) {
    const [bx, by, rad, color] = bursts[b];
    c.save();
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + phase * 0.22;
      c.beginPath();
      c.moveTo(bx + Math.cos(a) * (rad * 0.32), by + Math.sin(a) * (rad * 0.32));
      c.lineTo(bx + Math.cos(a) * rad, by + Math.sin(a) * rad);
      c.stroke();
    }
    c.fillStyle = '#fff9dc';
    drawFourPointStar(c, bx, by, 3.2, 1.2, phase * 0.4);
    c.fill();
    c.restore();
  }
}

function drawSpringFestivalLionHat(c: CanvasRenderingContext2D, phase: number): void {
  const tasselSway = Math.sin(phase * 2.1) * 2.6;

  // Contact shadow
  c.fillStyle = 'rgba(42, 16, 14, 0.22)';
  c.beginPath();
  c.ellipse(0, 4, 29, 6.8, 0, 0, Math.PI * 2);
  c.fill();

  // Cute lion-hood crimson dome
  const domeGrad = c.createLinearGradient(0, -34, 0, 4);
  domeGrad.addColorStop(0, '#ee463c');
  domeGrad.addColorStop(0.6, '#c92226');
  domeGrad.addColorStop(1, '#8c1419');
  c.fillStyle = domeGrad;
  c.strokeStyle = '#5e0e11';
  c.lineWidth = 2.0;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(-26, 0);
  c.bezierCurveTo(-27, -25, -14, -34, 0, -34);
  c.bezierCurveTo(14, -34, 27, -25, 26, 0);
  c.quadraticCurveTo(0, 5.5, -26, 0);
  c.closePath();
  c.fill();
  c.stroke();

  // Mini plush lion ears on the hat
  const ears: Array<[number, number]> = [
    [-19, -25],
    [19, -25],
  ];
  for (let i = 0; i < ears.length; i++) {
    const [ex, ey] = ears[i];
    c.fillStyle = '#d82b2a';
    c.strokeStyle = '#5e0e11';
    c.lineWidth = 1.7;
    c.beginPath();
    c.arc(ex, ey, 7.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffd56b';
    c.beginPath();
    c.arc(ex, ey, 3.6, 0, Math.PI * 2);
    c.fill();
  }

  // Fluffy warm-cream fleece trim along rim
  c.fillStyle = '#fff7e8';
  c.strokeStyle = '#a07e67';
  c.lineWidth = 1.6;
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.arc(i * 7.8, 0.5 + Math.abs(i) * 0.35, 5.4, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  // Gold embroidered forehead medallion ("福" dot motif) + pom on top
  c.fillStyle = '#ffd666';
  c.strokeStyle = '#8b5114';
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, -16, 7.4, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#d42728';
  c.beginPath();
  c.moveTo(0, -20.5);
  c.lineTo(4.5, -16);
  c.lineTo(0, -11.5);
  c.lineTo(-4.5, -16);
  c.closePath();
  c.fill();

  // Top bouncy pom-pom
  c.fillStyle = '#ffe58f';
  c.strokeStyle = '#8b5114';
  c.lineWidth = 1.4;
  c.beginPath();
  c.arc(0, -37.5, 5.0, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // Hanging gold bells & red tassels on left/right sides
  const sides = [-1, 1];
  for (let s = 0; s < sides.length; s++) {
    const dir = sides[s];
    const sx = dir * 24;
    const tipX = sx + dir * 2.5 + tasselSway * 0.65;
    c.strokeStyle = '#e0a938';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(sx, 2);
    c.quadraticCurveTo(sx + dir * 2, 10, tipX, 17);
    c.stroke();

    c.fillStyle = '#ffd45c';
    c.strokeStyle = '#8b5114';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(tipX, 14, 3.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.strokeStyle = '#dc2f2f';
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(tipX, 17);
    c.lineTo(tipX + tasselSway * 0.35, 24);
    c.stroke();
  }
}

function drawValentineHeartClip(c: CanvasRenderingContext2D, phase: number): void {
  const bob = Math.sin(phase * 2.4) * 1.3;
  // Styled as a sweet oversized clip perched slightly off-center near the right ear
  c.save();
  c.translate(14, -4 + bob * 0.4);
  c.rotate(0.18);

  // Gold hairclip bar underneath
  c.strokeStyle = '#c88d3a';
  c.lineWidth = 3.2;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-16, 4);
  c.lineTo(14, 6);
  c.stroke();

  // Plump layered heart
  const drawHeart = (ox: number, oy: number, s: number) => {
    c.beginPath();
    c.moveTo(ox, oy + 9 * s);
    c.bezierCurveTo(ox - 15 * s, oy - 1 * s, ox - 15 * s, oy - 16 * s, ox, oy - 8 * s);
    c.bezierCurveTo(ox + 15 * s, oy - 16 * s, ox + 15 * s, oy - 1 * s, ox, oy + 9 * s);
    c.closePath();
  };

  const heartGrad = c.createLinearGradient(-12, -16, 12, 10);
  heartGrad.addColorStop(0, '#ff8fab');
  heartGrad.addColorStop(0.55, '#fb5679');
  heartGrad.addColorStop(1, '#d62851');
  c.fillStyle = heartGrad;
  c.strokeStyle = '#801730';
  c.lineWidth = 1.9;
  drawHeart(0, -6, 1.05);
  c.fill();
  c.stroke();

  // Cream glossy highlight on heart lobe
  c.fillStyle = 'rgba(255, 244, 247, 0.78)';
  c.beginPath();
  c.ellipse(-5.4, -11.2, 3.6, 2.2, -0.5, 0, Math.PI * 2);
  c.fill();

  // Tiny floating companion heart
  c.fillStyle = '#ffb3c6';
  c.strokeStyle = '#801730';
  c.lineWidth = 1.2;
  drawHeart(-17, -14 + bob, 0.42);
  c.fill();
  c.stroke();
  c.restore();
}

function drawDragonBoatZongziClip(c: CanvasRenderingContext2D, phase: number): void {
  const sway = Math.sin(phase * 1.9) * 0.05;
  c.save();
  c.translate(10, -2);
  c.rotate(0.12 + sway);

  // Two cute bamboo leaf accents behind
  c.fillStyle = '#6db368';
  c.strokeStyle = '#2d5a2b';
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(-15, -4, 11, 4.2, -0.45, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(15, -2, 10, 3.8, 0.5, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // Rounded triangle bamboo-leaf zongzi
  const zGrad = c.createLinearGradient(-14, -22, 14, 6);
  zGrad.addColorStop(0, '#78c26d');
  zGrad.addColorStop(0.55, '#4b9b49');
  zGrad.addColorStop(1, '#2f7231');
  c.fillStyle = zGrad;
  c.strokeStyle = '#214c23';
  c.lineWidth = 2.0;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(0, -24);
  c.quadraticCurveTo(18, -8, 17, 3);
  c.quadraticCurveTo(0, 8, -17, 3);
  c.quadraticCurveTo(-18, -8, 0, -24);
  c.closePath();
  c.fill();
  c.stroke();

  // Cream cotton twine wrap
  c.strokeStyle = '#fff5d9';
  c.lineWidth = 2.1;
  c.beginPath();
  c.moveTo(-11, -9);
  c.quadraticCurveTo(0, -5, 11, -9);
  c.moveTo(0, -21);
  c.quadraticCurveTo(-2, -8, 0, 5);
  c.stroke();

  // Tiny cute smiling eyes & rosy cheeks on the zongzi
  c.fillStyle = '#1e351e';
  c.beginPath();
  c.arc(-4.5, -3.2, 1.5, 0, Math.PI * 2);
  c.arc(4.5, -3.2, 1.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255, 145, 145, 0.72)';
  c.beginPath();
  c.arc(-7.5, -1.2, 2.0, 0, Math.PI * 2);
  c.arc(7.5, -1.2, 2.0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function drawMidAutumnMoonRabbitClip(c: CanvasRenderingContext2D, phase: number): void {
  const glow = 0.85 + 0.15 * Math.sin(phase * 2.0);
  c.save();
  c.translate(4, -5);

  // Warm crescent moon cradle
  const moonGrad = c.createLinearGradient(-20, -28, 18, 6);
  moonGrad.addColorStop(0, '#fff4bd');
  moonGrad.addColorStop(0.6, '#f9d56e');
  moonGrad.addColorStop(1, '#e0a938');
  c.fillStyle = moonGrad;
  c.strokeStyle = '#8b5c1a';
  c.lineWidth = 1.8;
  c.beginPath();
  c.arc(0, -11, 18, 0.35, Math.PI * 1.62, false);
  c.quadraticCurveTo(-5, -10, 16.5, -4.8);
  c.closePath();
  c.fill();
  c.stroke();

  // Plump little white jade rabbit sitting inside crescent
  c.fillStyle = '#fffdf8';
  c.strokeStyle = '#7c6659';
  c.lineWidth = 1.5;
  // Rabbit ears
  c.beginPath();
  c.ellipse(-1.5, -24, 3.0, 7.6, -0.25, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(4.8, -23.5, 2.8, 7.2, 0.2, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // Pink inner ear
  c.fillStyle = '#f8b4be';
  c.beginPath();
  c.ellipse(-1.5, -24, 1.3, 4.4, -0.25, 0, Math.PI * 2);
  c.ellipse(4.8, -23.5, 1.2, 4.1, 0.2, 0, Math.PI * 2);
  c.fill();
  // Rabbit head & plump body
  c.fillStyle = '#fffdf8';
  c.beginPath();
  c.arc(1.5, -13.5, 7.6, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // Tiny eye & pink blush
  c.fillStyle = '#3b2c26';
  c.beginPath();
  c.arc(4.2, -14.2, 1.25, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(248, 155, 168, 0.75)';
  c.beginPath();
  c.arc(5.5, -12.0, 1.8, 0, Math.PI * 2);
  c.fill();

  // Osmanthus golden stars twinkling nearby
  c.fillStyle = '#ffe588';
  drawFourPointStar(c, -21, -24, 4.4 * glow, 1.6 * glow, phase * 0.3);
  c.fill();
  drawFourPointStar(c, 21, -18, 3.6 * (1.85 - glow), 1.3, -phase * 0.35);
  c.fill();
  c.restore();
}

function drawChristmasHatAntlers(c: CanvasRenderingContext2D, phase: number): void {
  const sway = Math.sin(phase * 1.8) * 2.0;

  // Soft caramel plush antlers sprouting behind the mini Santa cap
  const drawAntler = (dir: -1 | 1) => {
    c.save();
    c.strokeStyle = '#7e4a28';
    c.lineWidth = 4.6;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(dir * 16, -6);
    c.quadraticCurveTo(dir * 27, -20, dir * 30, -34);
    c.moveTo(dir * 23, -17);
    c.lineTo(dir * 36, -22);
    c.moveTo(dir * 27, -26);
    c.lineTo(dir * 19, -35);
    c.stroke();

    c.strokeStyle = '#a86b3e';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(dir * 16, -6);
    c.quadraticCurveTo(dir * 27, -20, dir * 30, -34);
    c.moveTo(dir * 23, -17);
    c.lineTo(dir * 36, -22);
    c.moveTo(dir * 27, -26);
    c.lineTo(dir * 19, -35);
    c.stroke();
    c.restore();
  };
  drawAntler(-1);
  drawAntler(1);

  // Mini velvet red Christmas cap centered between antlers
  const capGrad = c.createLinearGradient(-16, -30, 22, 2);
  capGrad.addColorStop(0, '#f24354');
  capGrad.addColorStop(0.55, '#ce1f34');
  capGrad.addColorStop(1, '#841020');
  c.fillStyle = capGrad;
  c.strokeStyle = '#5c0c17';
  c.lineWidth = 1.8;
  c.lineJoin = 'round';
  const tipX = 24 + sway;
  const tipY = -14;
  c.beginPath();
  c.moveTo(-18, -1);
  c.bezierCurveTo(-17, -22, -2, -33, 12, -28);
  c.bezierCurveTo(21, -24, 24, -18, tipX, tipY);
  c.bezierCurveTo(17, -15, 13, -14, 18, -1);
  c.closePath();
  c.fill();
  c.stroke();

  // Cream plush cuff
  c.fillStyle = '#fffcf6';
  c.strokeStyle = '#8b7f8c';
  c.lineWidth = 1.6;
  c.beginPath();
  c.ellipse(0, -1, 20, 5.2, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // Pom-pom
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(tipX + 2, tipY + 1.5, 5.4, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // Holly leaf & red berries on the cuff
  c.fillStyle = '#4e9b54';
  c.beginPath();
  c.ellipse(-10, -2, 5.2, 2.5, -0.35, 0, Math.PI * 2);
  c.ellipse(-4, -3.5, 4.6, 2.2, 0.35, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#e63946';
  c.beginPath();
  c.arc(-7.5, -2.5, 2.2, 0, Math.PI * 2);
  c.arc(-4.5, -1.2, 1.9, 0, Math.PI * 2);
  c.fill();
}

export function drawHolidayHeadwear2D(
  c: CanvasRenderingContext2D,
  holidayId: HolidayHeadwearId,
  x: number,
  y: number,
  tilt: number,
  phase: number,
  scale = 1,
): void {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(scale, scale);

  switch (holidayId) {
    case 'new-year':
      drawNewYearFireworkCrown(c, phase);
      break;
    case 'spring-festival':
      drawSpringFestivalLionHat(c, phase);
      break;
    case 'valentine':
      drawValentineHeartClip(c, phase);
      break;
    case 'dragon-boat':
      drawDragonBoatZongziClip(c, phase);
      break;
    case 'mid-autumn':
      drawMidAutumnMoonRabbitClip(c, phase);
      break;
    case 'christmas':
      drawChristmasHatAntlers(c, phase);
      break;
  }

  c.restore();
}
