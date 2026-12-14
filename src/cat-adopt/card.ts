import { encodeQrMatrix } from '../social/qrMatrix';
import { seaside } from '../landing-astra/scene';

export type AdoptBreedId = 'ragdoll' | 'calico' | 'black';
export type AdoptCardTheme = 'paper' | 'seaside';

export interface AdoptCertInput {
  breedId: AdoptBreedId;
  breedName: string;
  trait: string;
  catName: string;
  motto: string;
  purrs: number;
  theme: AdoptCardTheme;
  portrait: HTMLImageElement;
  serial: string;
  adoptedDate: string;
}

const CAT_PAGE_URL = 'https://momoyu.dianmm.site/cat/?src=cat_test';
const qr = encodeQrMatrix(CAT_PAGE_URL);

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const chars = Array.from(text.trim());
  const lines: string[] = [];
  let cur = '';
  for (const ch of chars) {
    const test = cur + ch;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = ch;
      if (lines.length >= maxLines - 1) break;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) return lines.slice(0, maxLines);
  const consumed = lines.join('').length;
  if (consumed < chars.length && lines.length > 0) {
    lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + '…';
  }
  return lines;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderAdoptCertificate(input: AdoptCertInput): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const c = canvas.getContext('2d')!;
  const ink = '#27201b';
  const paper = '#fffdf7';
  const accent = '#e46835';
  const gold = '#ffcf46';

  const text = (
    str: string,
    x: number,
    y: number,
    size: number,
    weight = 800,
    color = ink,
    maxW = 780,
  ) => {
    c.fillStyle = color;
    c.font = `${weight} ${size}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
    c.fillText(str, x, y, maxW);
  };

  // 1. 顶部主背景（奶油暖纸 / 海边晴空双底色）
  if (input.theme === 'seaside') {
    const shore = document.createElement('canvas');
    seaside(shore, 300, 196, 196, 138);
    c.imageSmoothingEnabled = false;
    c.drawImage(shore, 0, 0, 900, 588);
    c.fillStyle = paper;
    c.fillRect(0, 580, 900, 620);
    c.fillStyle = ink;
    c.fillRect(0, 574, 900, 6);
  } else {
    const bgGrad = c.createLinearGradient(0, 0, 0, 1200);
    bgGrad.addColorStop(0, '#fff7e4');
    bgGrad.addColorStop(0.5, '#fffdf7');
    bgGrad.addColorStop(1, '#faf2e1');
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, 900, 1200);

    // 暖纸装饰圆晕
    const halo = c.createRadialGradient(450, 410, 40, 450, 410, 290);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    halo.addColorStop(0.65, 'rgba(255, 217, 152, 0.32)');
    halo.addColorStop(1, 'rgba(255, 217, 152, 0)');
    c.fillStyle = halo;
    c.fillRect(100, 110, 700, 580);
  }

  // 2. 顶部与底部暖橘条纹
  for (let i = 0; i < 18; i++) {
    c.fillStyle = i % 2 ? paper : accent;
    c.fillRect(i * 50, 0, 50, 18);
    c.fillStyle = i % 2 ? accent : paper;
    c.fillRect(i * 50, 1182, 50, 18);
  }
  c.fillStyle = ink;
  c.fillRect(0, 18, 900, 4);
  c.fillRect(0, 1178, 900, 4);

  // 3. 证书抬头部
  text('摸摸鱼  Momoyu', 56, 86, 32, 900, ink);
  c.textAlign = 'right';
  text(`NO. ${input.serial}`, 844, 84, 24, 700, '#5c4e43');
  c.textAlign = 'left';

  // 证件主标题徽章
  roundRect(c, 54, 116, 420, 78, 16);
  c.fillStyle = ink;
  c.fill();
  roundRect(c, 54, 110, 420, 78, 16);
  c.fillStyle = gold;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();
  text('工位养猫证', 86, 166, 52, 900, ink);

  text('DESK CAT LICENSE', 500, 160, 24, 800, input.theme === 'seaside' ? '#25344d' : '#7c6d60');

  // 4. 猫咪主角区
  const frameX = 110;
  const frameY = 224;
  const frameW = 680;
  const frameH = 392;
  roundRect(c, frameX, frameY + 8, frameW, frameH, 28);
  c.fillStyle = 'rgba(39, 32, 27, 0.16)';
  c.fill();
  roundRect(c, frameX, frameY, frameW, frameH, 28);
  c.fillStyle = input.theme === 'seaside' ? 'rgba(255, 253, 247, 0.86)' : '#ffffff';
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = ink;
  c.stroke();

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  const img = input.portrait;
  if (img.naturalWidth > 0 && img.naturalHeight > 0) {
    const targetSize = 342;
    const scale = targetSize / Math.max(img.naturalWidth, img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    c.save();
    c.shadowColor = 'rgba(39, 32, 27, 0.16)';
    c.shadowBlur = 14;
    c.shadowOffsetY = 10;
    c.drawImage(img, 450 - dw / 2, frameY + frameH - dh - 20, dw, dh);
    c.restore();
  }

  // 右上角暖红印章「已领养」
  c.save();
  c.translate(716, 304);
  c.rotate(0.14);
  c.strokeStyle = '#d94c26';
  c.lineWidth = 6;
  c.beginPath();
  c.arc(0, 0, 68, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, 56, 0, Math.PI * 2);
  c.stroke();
  c.textAlign = 'center';
  text('工位认证', 0, -10, 21, 900, '#d94c26', 110);
  text('已领养', 0, 26, 28, 900, '#d94c26', 110);
  c.restore();
  c.textAlign = 'left';

  // 5. 猫咪档案信息区
  text(input.catName, 60, 706, 62, 900, ink, 480);

  // 品种性格胶囊
  const badgeText = `${input.breedName} · ${input.trait}`;
  c.font = '800 26px "PingFang SC","Microsoft YaHei",sans-serif';
  const bw = Math.min(340, c.measureText(badgeText).width + 40);
  roundRect(c, 840 - bw, 654, bw, 56, 28);
  c.fillStyle = '#fff2d2';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();
  c.textAlign = 'center';
  text(badgeText, 840 - bw / 2, 692, 26, 800, '#b84418', bw - 24);
  c.textAlign = 'left';

  text(`领养日期：${input.adoptedDate}`, 62, 760, 26, 700, '#5c4e43');
  c.textAlign = 'right';
  const purrNote = input.purrs > 0 ? `已摸头呼噜 ${input.purrs} 次` : '刚到工位报到喵';
  text(purrNote, 838, 760, 26, 800, accent);
  c.textAlign = 'left';

  // 分隔虚线
  for (let x = 60; x < 835; x += 24) {
    c.fillStyle = 'rgba(39, 32, 27, 0.35)';
    c.fillRect(x, 792, 14, 3);
  }

  // 6. 工位心情宣言框
  roundRect(c, 58, 822, 784, 134, 20);
  c.fillStyle = '#fff7e6';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();

  text('今日工位宣言', 86, 862, 22, 800, '#8d562d');
  c.font = '900 34px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
  const mottoLines = wrapLines(c, `「${input.motto}」`, 724, 2);
  const mottoStartY = mottoLines.length === 1 ? 922 : 904;
  mottoLines.forEach((ln, idx) => {
    text(ln, 84, mottoStartY + idx * 42, 34, 900, ink, 730);
  });

  // 7. 底部极轻角标 + 真二维码
  text('轮到你啦，来领一只陪你上班的小猫', 60, 1034, 31, 900, ink, 560);
  text('微信扫码领养 · Mac / Windows 免费桌面小猫', 60, 1084, 24, 700, '#5c4e43', 560);
  text('momoyu.dianmm.site/cat', 60, 1134, 25, 800, accent, 480);

  const qrSize = 156;
  const modulePx = Math.floor(qrSize / (qr.size + 6));
  const boxEdge = modulePx * (qr.size + 6);
  const qrX = 838 - boxEdge;
  const qrY = 988;
  roundRect(c, qrX - 8, qrY - 8, boxEdge + 16, boxEdge + 16, 14);
  c.fillStyle = '#ffffff';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();

  qr.modules.forEach((row, r) => {
    row.forEach((on, col) => {
      if (on) {
        c.fillStyle = ink;
        c.fillRect(
          qrX + (col + 3) * modulePx,
          qrY + (r + 3) * modulePx,
          modulePx,
          modulePx,
        );
      }
    });
  });

  return canvas.toDataURL('image/png');
}
