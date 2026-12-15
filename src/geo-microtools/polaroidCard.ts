import { seaside } from '../landing-astra/scene';
import type { CatMeta } from './cats';

export interface CatAgeResult {
  months: number;
  yearsPart: number;
  monthsPart: number;
  ageDisplay: string;
  humanYears: number;
  humanDisplay: string;
  stageTitle: string;
  stagePeriod: string;
  stageSummary: string;
  defaultBlessing: string;
}

export const PERSONALITY_TAGS = [
  '键盘守护神',
  '半夜跑酷选手',
  '纸箱占领官',
  '干饭第一名',
  '傲娇贴贴怪',
  '窗台发呆专家',
  '呼噜发动机',
  '阳光收藏家',
] as const;

export const QUICK_NAMES = ['小泡芙', '糯米团', '年糕糕', '云朵朵'] as const;

const SEASIDE_BLESSINGS: Record<string, string[]> = {
  kitten: [
    '海风轻轻吹过耳尖，刚认识世界的小毛团，每一天都在认真长大。',
    '把最软的云朵留给刚满月的小家伙，愿你踩奶香甜，永远被温柔捧在掌心。',
  ],
  junior: [
    '好奇心比海浪还欢快，跑累了就窝回桌角晒太阳，听浪声慢慢打呼噜。',
    '正是满格元气的少年喵，陪你把平凡日常过成闪闪发亮的海边假日。',
  ],
  prime: [
    '刚好懂得你的小脾气，你敲字时安静趴在一旁，累了就把脑袋轻轻靠过来。',
    '风和日丽的黄金年纪，愿小猫肚皮暖暖，陪你把每个普通日子过得很安心。',
  ],
  mature: [
    '越长大越沉静温柔，不需要太多言语，只要蹲在你手边就是最稳的依靠。',
    '像傍晚的海边落日一样从容，慢慢晒太阳，慢慢陪你走过往后的每个四季。',
  ],
  senior: [
    '岁月把它的呼噜磨得格外柔软，愿往后时光都慢一点，阳光永远落在它毛尖上。',
    '被爱包围的长寿小珍宝，慢悠悠打盹就好，你永远是家里最偏爱的小朋友。',
  ],
};

/**
 * 国际猫科医学会（AAHA / ISFM）通用猫咪年龄换算规则：
 * 1个月≈1岁、3个月≈4岁、6个月≈10岁、1岁=15岁、2岁=24岁，
 * 2岁以后每增加1岁约等于人类+4岁（按月平滑插值）。
 */
export function calculateCatAge(rawMonths: number): CatAgeResult {
  const months = Math.max(1, Math.min(240, Math.round(rawMonths)));
  const yearsPart = Math.floor(months / 12);
  const monthsPart = months % 12;

  let humanExact: number;
  if (months <= 1) {
    humanExact = 1;
  } else if (months <= 3) {
    humanExact = 1 + ((months - 1) / 2) * 3;
  } else if (months <= 6) {
    humanExact = 4 + ((months - 3) / 3) * 6;
  } else if (months <= 12) {
    humanExact = 10 + ((months - 6) / 6) * 5;
  } else if (months <= 24) {
    humanExact = 15 + ((months - 12) / 12) * 9;
  } else {
    humanExact = 24 + ((months - 24) / 12) * 4;
  }

  const humanYears = Math.round(humanExact);
  const humanDisplay = `约 ${humanYears} 岁`;

  let ageDisplay: string;
  if (months < 12) {
    ageDisplay = `${months} 个月`;
  } else if (monthsPart === 0) {
    ageDisplay = `${yearsPart} 岁`;
  } else {
    ageDisplay = `${yearsPart} 岁 ${monthsPart} 个月`;
  }

  let stageTitle: string;
  let stagePeriod: string;
  let stageNote: string;
  let bucket: keyof typeof SEASIDE_BLESSINGS;

  if (months <= 6) {
    stageTitle = '奶声奶气小毛团';
    stagePeriod = '幼猫探索期';
    stageNote = '正处在飞速长个儿的奶猫阶段，每天都在好奇地探索世界';
    bucket = 'kitten';
  } else if (months <= 12) {
    stageTitle = '好奇心满格少年喵';
    stagePeriod = '活力成长期';
    stageNote = '精力旺盛又黏人，最爱追着光影奔跑和钻纸箱';
    bucket = 'junior';
  } else if (months <= 24) {
    stageTitle = '初长成元气大猫';
    stagePeriod = '青春轻熟期';
    stageNote = '身形舒展、性格渐稳，开始慢慢读懂你的喜怒哀乐';
    bucket = 'junior';
  } else if (months <= 72) {
    stageTitle = '稳重贴心陪伴官';
    stagePeriod = '黄金盛年期';
    stageNote = '已步入稳重贴心的黄金盛年期，偏爱安静窝在桌角陪你';
    bucket = 'prime';
  } else if (months <= 120) {
    stageTitle = '温柔沉静老友喵';
    stagePeriod = '从容熟龄期';
    stageNote = '进入温柔从容的熟龄阶段，呼噜声更沉稳，最享受晒太阳与贴贴';
    bucket = 'mature';
  } else if (months <= 180) {
    stageTitle = '慢悠悠晒太阳大师';
    stagePeriod = '优雅长辈期';
    stageNote = '节奏慢了下来，更喜欢暖烘烘的角落与轻柔抚摸';
    bucket = 'senior';
  } else {
    stageTitle = '岁月珍宝守护猫';
    stagePeriod = '长寿珍宝期';
    stageNote = '是被时光细心宠爱的长寿小珍宝，安静打盹就是最美的陪伴';
    bucket = 'senior';
  }

  const pool = SEASIDE_BLESSINGS[bucket];
  return {
    months,
    yearsPart,
    monthsPart,
    ageDisplay,
    humanYears,
    humanDisplay,
    stageTitle,
    stagePeriod,
    stageSummary: `${ageDisplay}的小猫${stageNote}，相当于人类${humanDisplay}。`,
    defaultBlessing: pool[0],
  };
}

export function getSeasideBlessing(months: number, variantIndex: number): string {
  let bucket: keyof typeof SEASIDE_BLESSINGS = 'prime';
  if (months <= 6) bucket = 'kitten';
  else if (months <= 24) bucket = 'junior';
  else if (months <= 72) bucket = 'prime';
  else if (months <= 120) bucket = 'mature';
  else bucket = 'senior';

  const pool = SEASIDE_BLESSINGS[bucket];
  return pool[Math.abs(variantIndex) % pool.length];
}

export interface PolaroidRenderInput {
  cat: CatMeta;
  portrait: HTMLImageElement;
  catName: string;
  age: CatAgeResult;
  tags: string[];
  blessing: string;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const chars = Array.from(text.trim());
  const lines: string[] = [];
  let current = '';
  for (const ch of chars) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = ch;
      if (lines.length >= maxLines - 1) break;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const sliced = lines.slice(0, maxLines);
  const consumed = sliced.join('').length;
  if (consumed < chars.length && sliced.length > 0) {
    sliced[sliced.length - 1] = sliced[sliced.length - 1].slice(0, -1) + '…';
  }
  return sliced;
}

/**
 * 在指定 900x1200 (严格 3:4) 画布上实时绘制摸摸鱼海边拍立得性格签
 */
export function drawPolaroidSign(canvas: HTMLCanvasElement, input: PolaroidRenderInput): void {
  if (canvas.width !== 900) canvas.width = 900;
  if (canvas.height !== 1200) canvas.height = 1200;

  const c = canvas.getContext('2d');
  if (!c) return;

  const ink = '#27201b';
  const inkSoft = '#594b40';
  const paper = '#fffdf7';
  const accent = '#e46835';
  const accentDeep = '#b84214';
  const gold = '#ffcf45';

  const drawText = (
    str: string,
    x: number,
    y: number,
    size: number,
    weight = 800,
    color = ink,
    maxW = 760,
  ) => {
    c.fillStyle = color;
    c.font = `${weight} ${size}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
    c.fillText(str, x, y, maxW);
  };

  // 1. 拍立得暖奶油相纸外框底色
  const bg = c.createLinearGradient(0, 0, 0, 1200);
  bg.addColorStop(0, '#faf6ef');
  bg.addColorStop(0.55, '#fffdf7');
  bg.addColorStop(1, '#f7ecd9');
  c.fillStyle = bg;
  c.fillRect(0, 0, 900, 1200);

  roundRect(c, 26, 26, 848, 1148, 30);
  c.fillStyle = paper;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();

  // 2. 顶部拍立得轻标题栏
  drawText('摸摸鱼 · 海边拍立得性格签', 64, 84, 26, 900, ink);
  c.textAlign = 'right';
  drawText(`陪伴主角 · ${input.cat.fullTitle}`, 836, 84, 22, 800, inkSoft);
  c.textAlign = 'left';

  // 3. 拍立得相片窗（像素海边晴空 + 坐实木桌的完整三猫立绘）
  const photoX = 64;
  const photoY = 112;
  const photoW = 772;
  const photoH = 532;

  c.save();
  roundRect(c, photoX, photoY, photoW, photoH, 24);
  c.clip();

  const shore = document.createElement('canvas');
  seaside(shore, 258, 178, 152, 108);
  c.imageSmoothingEnabled = false;
  c.drawImage(shore, photoX, photoY, photoW, photoH);

  // 柔和落日暖光晕
  const glow = c.createRadialGradient(450, 396, 32, 450, 396, 305);
  glow.addColorStop(0, 'rgba(255, 253, 247, 0.78)');
  glow.addColorStop(0.56, 'rgba(255, 226, 173, 0.32)');
  glow.addColorStop(1, 'rgba(255, 226, 173, 0)');
  c.fillStyle = glow;
  c.fillRect(photoX, photoY, photoW, photoH);

  // 主角猫放大 ~11% 并下沉坐实木桌，爪底配柔暖椭圆投影消除悬空感
  const img = input.portrait;
  if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    const maxW = 468;
    const maxH = 434;
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const catY = photoY + photoH - dh - 14;

    // 木桌上的柔和暖棕椭圆投影
    c.save();
    c.translate(450, photoY + photoH - 22);
    c.scale(1, 0.24);
    const padGrad = c.createRadialGradient(0, 0, 12, 0, 0, dw * 0.44);
    padGrad.addColorStop(0, 'rgba(92, 58, 32, 0.34)');
    padGrad.addColorStop(0.65, 'rgba(92, 58, 32, 0.14)');
    padGrad.addColorStop(1, 'rgba(92, 58, 32, 0)');
    c.fillStyle = padGrad;
    c.beginPath();
    c.arc(0, 0, dw * 0.44, 0, Math.PI * 2);
    c.fill();
    c.restore();

    c.save();
    c.shadowColor = 'rgba(39, 32, 27, 0.16)';
    c.shadowBlur = 14;
    c.shadowOffsetY = 8;
    c.drawImage(img, 450 - dw / 2, catY, dw, dh);
    c.restore();
  }
  c.restore();

  // 相片窗描边
  roundRect(c, photoX, photoY, photoW, photoH, 24);
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();

  // 右上角成长阶段暖橘斜贴纸（仅留阶段称号，避免与下方年龄胶囊重复）
  c.save();
  c.translate(736, 198);
  c.rotate(0.1);
  roundRect(c, -96, -34, 192, 68, 16);
  c.fillStyle = 'rgba(255, 253, 247, 0.95)';
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = accentDeep;
  c.stroke();
  c.textAlign = 'center';
  drawText(input.age.stagePeriod, 0, -2, 21, 900, accentDeep, 174);
  drawText('海边纪念签', 0, 22, 16, 800, inkSoft, 174);
  c.restore();
  c.textAlign = 'left';

  // 4. 拍立得下半部手写档案区
  const displayName = input.catName.trim() || input.cat.name;
  drawText(displayName, 66, 718, 56, 900, ink, 420);

  // 年龄换算暖金胶囊（紧凑自然：人类约 28 岁，无多余空格）
  const agePill = `${input.age.ageDisplay}  →  人类${input.age.humanDisplay}`;
  c.font = '900 24px "PingFang SC","Microsoft YaHei",sans-serif';
  const pillW = Math.min(396, c.measureText(agePill).width + 42);
  roundRect(c, 836 - pillW, 666, pillW, 56, 28);
  c.fillStyle = gold;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();
  c.textAlign = 'center';
  drawText(agePill, 836 - pillW / 2, 703, 24, 900, ink, pillW - 24);
  c.textAlign = 'left';

  // 直接展示温柔称号（去除「阶段称号：」表单腔前缀）
  drawText(input.age.stageTitle, 66, 770, 27, 900, accentDeep, 760);

  // 选中的性格标签胶囊（1–3个）
  const activeTags = input.tags.length > 0 ? input.tags.slice(0, 3) : ['键盘守护神'];
  let tagX = 66;
  const tagY = 798;
  c.font = '800 22px "PingFang SC","Microsoft YaHei",sans-serif';
  for (const tag of activeTags) {
    const label = `# ${tag}`;
    const w = Math.min(242, c.measureText(label).width + 34);
    if (tagX + w > 836) break;
    roundRect(c, tagX, tagY, w, 46, 23);
    c.fillStyle = '#fff5df';
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = ink;
    c.stroke();
    drawText(label, tagX + 17, tagY + 31, 22, 800, ink, w - 24);
    tagX += w + 14;
  }

  // 5. 海边签语暖纸框（去除表单腔标签，轻引号垂直居中排版，充实平衡）
  const boxX = 64;
  const boxY = 874;
  const boxW = 772;
  const boxH = 176;
  roundRect(c, boxX, boxY, boxW, boxH, 22);
  c.fillStyle = '#fff7e6';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();

  c.font = '800 30px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  const quoted = `「${input.blessing}」`;
  const lines = wrapLines(c, quoted, 686, 3);
  const lineH = 44;
  const totalTextH = lines.length * lineH;
  const firstBaselineY = boxY + (boxH - totalTextH) / 2 + 32;
  lines.forEach((line, i) => {
    drawText(line, boxX + 42, firstBaselineY + i * lineH, 30, 800, ink, 692);
  });

  // 6. 底部极轻水印与海边装饰线
  for (let x = 66; x < 832; x += 22) {
    c.fillStyle = 'rgba(39, 32, 27, 0.25)';
    c.fillRect(x, 1086, 12, 2.5);
  }

  drawText('愿每一只小猫都被温柔以待', 66, 1136, 23, 800, inkSoft, 440);
  c.textAlign = 'right';
  drawText('momoyu.dianmm.site', 834, 1136, 24, 900, accent, 320);
  c.textAlign = 'left';
}
