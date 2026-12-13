import { encodeQrMatrix } from '../social/qrMatrix';
import { seaside } from '../landing-astra/scene';

export const home = 'https://lingjidan.cn/';
const qr = encodeQrMatrix(home);

export const seconds = 5;
export type RecordCard = {
  score: number;
  timed: boolean;
  breed: string;
  id: string;
  portraits: HTMLImageElement[];
};

const levels: [number, string][] = [
  [0, '松弛感大师'],
  [6, '带薪拍拍手'],
  [18, '工位闪电侠'],
  [33, '无影猫猫爪'],
  [50, '键盘冒烟王'],
];

export function nextLevel(score: number) {
  return levels.find(([min]) => score < min)?.[0];
}

export function rank({ timed, score }: RecordCard) {
  if (!timed) return '自由摸鱼员';
  return levels.reduce((rank, [min, title]) => (score >= min ? title : rank), '');
}

export function makeCard(game: RecordCard, name: string, quote: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const c = canvas.getContext('2d')!;
  const ink = '#222638',
    paper = '#fff9e9';
  function block(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  function line(text: string, x: number, y: number, size: number, weight = 800, color = ink, limit = 800) {
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    c.fillText(text, x, y, limit);
  }
  const shore = document.createElement('canvas');
  seaside(shore, 300, 188, 188, 139);
  c.imageSmoothingEnabled = false;
  c.drawImage(shore, 0, 0, 900, 564);
  block(0, 554, 900, 646, paper);
  block(0, 548, 900, 7, ink);
  for (let i = 0; i < 18; i++) {
    block(i * 50, 0, 50, 19, i % 2 ? paper : '#fa6c42');
    block(i * 50, 1180, 50, 20, i % 2 ? '#fa6c42' : paper);
  }
  line('摸摸鱼  Momoyu', 54, 91, 35);
  line('海 边 工 位   /   0 1', 603, 88, 26);
  line('摸鱼工牌', 50, 237, 102, 1000);
  block(53, 280, 323, 72, ink);
  block(59, 286, 311, 60, '#ffcf46');
  line(game.timed ? seconds + ' 秒手速挑战' : '自由敲键模式', 94, 329, 39);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  // 选中的猫在前景，另外两只从背后探头。
  function drawCat(photo: HTMLImageElement, x: number, bottom: number, size: number) {
    const scale = size / Math.max(photo.naturalWidth, photo.naturalHeight);
    const w = scale * photo.naturalWidth;
    const h = scale * photo.naturalHeight;
    c.drawImage(photo, x - w / 2, bottom - h, w, h);
  }
  c.save();
  c.shadowColor = '#30598055';
  c.shadowOffsetY = 9;
  const [pet, left, right] = game.portraits;
  drawCat(left, 490, 552, 215);
  drawCat(right, 807, 548, 204);
  drawCat(pet, 649, 574, 383);
  c.restore();
  line(name, 55, 645, 54, 800, ink, 355);
  line('搭子  /  ' + game.breed, 56, 697, 30, 600);
  c.save();
  c.translate(648, 645);
  c.rotate(-0.088);
  c.strokeStyle = '#e35332';
  c.lineWidth = 6;
  c.strokeRect(-184, -56, 368, 112);
  c.lineWidth = 2;
  c.strokeRect(-174, -46, 348, 92);
  c.textAlign = 'center';
  line(rank(game), 0, 21, 56, 900, '#e35332');
  c.restore();
  block(55, 734, 790, 4, ink);
  c.font = '900 154px system-ui, sans-serif';
  c.fillStyle = ink;
  const score = String(game.score);
  c.fillText(score, 49, 886, 355);
  const unitX = 72 + Math.min(355, c.measureText(score).width);
  line(game.timed ? '爪 / ' + seconds + ' 秒' : '爪 / 累计', unitX, 875, 42);
  if (game.timed)
    line((game.score / seconds).toFixed(1) + ' 爪/秒', 635, 873, 35, 700, '#197672', 205);
  for (let i = 0; i < 32; i++) block(55 + 25 * i, 923, 14, 3, ink);
  line(quote, 53, 1004, 43, 900, '#b83e21', 560);
  line('轮到你了，敢来接爪吗？', 54, 1074, 42, 900);
  line('扫码即玩   /   lingjidan.cn', 55, 1135, 30, 600);
  const module = Math.floor(220 / (qr.size + 8));
  const edge = module * (qr.size + 8);
  block(748 - edge / 2, 1050 - edge / 2, edge, edge, '#fff');
  qr.modules.forEach((row, r) =>
    row.forEach((on, col) => {
      if (on)
        block(748 - edge / 2 + (col + 4) * module, 1050 - edge / 2 + (r + 4) * module, module, module, ink);
    })
  );
  return canvas.toDataURL('image/png');
}
