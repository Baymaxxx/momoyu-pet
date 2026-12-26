import { encodeQrMatrix } from '../social/qrMatrix';
import { seaside } from './scene';

export const home = 'https://momoyu.dianmm.site/';
const qr = encodeQrMatrix(home);

export type RecordCard = { score: number; timed: boolean; breed: string; portrait: HTMLImageElement };

export function rank({ timed, score }: RecordCard) {
  if (!timed) return '自由摸鱼员';
  return score >= 100
    ? '键盘冒烟王'
    : score >= 65
    ? '无影猫猫爪'
    : score >= 35
    ? '工位闪电侠'
    : score >= 12
    ? '带薪拍拍手'
    : '松弛感大师';
}

export function makeCard(game: RecordCard, name: string) {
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
  line(game.timed ? '10 秒手速挑战' : '自由敲键模式', 84, 329, 39);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  const photo = game.portrait;
  const scale = Math.min(410 / photo.naturalWidth, 430 / photo.naturalHeight);
  const w = scale * photo.naturalWidth,
    h = scale * photo.naturalHeight;
  c.save();
  c.shadowColor = '#30598055';
  c.shadowOffsetY = 12;
  c.drawImage(photo, 655 - w / 2, 569 - h, w, h);
  c.restore();
  line(name, 55, 661, 54, 800, ink, 355);
  line('搭子  /  ' + game.breed, 56, 722, 30, 600);
  c.save();
  c.translate(648, 665);
  c.rotate(-0.088);
  c.strokeStyle = '#e35332';
  c.lineWidth = 6;
  c.strokeRect(-184, -56, 368, 112);
  c.lineWidth = 2;
  c.strokeRect(-174, -46, 348, 92);
  c.textAlign = 'center';
  line(rank(game), 0, 21, 56, 900, '#e35332');
  c.restore();
  block(55, 770, 790, 4, ink);
  line(String(game.score), 51, 909, 143, 900, ink, 355);
  line(game.timed ? '爪 / 10 秒' : '爪 / 累计', 425, 896, 43);
  line(game.timed ? (game.score / 10).toFixed(1) + ' 爪/秒' : '随心拍', 650, 896, 34, 700, '#197672');
  for (let i = 0; i < 32; i++) block(55 + 25 * i, 950, 14, 3, ink);
  line('轮到你了，敢来接爪吗？', 54, 1048, 47, 900);
  line('扫码即玩   /   momoyu.dianmm.site', 55, 1114, 32, 600);
  const module = Math.floor(208 / (qr.size + 8));
  const edge = module * (qr.size + 8);
  block(748 - edge / 2, 1064 - edge / 2, edge, edge, '#fff');
  qr.modules.forEach((row, r) =>
    row.forEach((on, col) => {
      if (on)
        block(748 - edge / 2 + (col + 4) * module, 1064 - edge / 2 + (r + 4) * module, module, module, ink);
    })
  );
  return canvas.toDataURL('image/png');
}
