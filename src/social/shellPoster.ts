/**
 * 900×1200 3:4 《海边贝壳盲盒 / 三猫周阵营战报》晒图卡生成器（纯前端 Canvas，0 上传）。
 * 内含今日敲击数、最新稀有配饰（支持 Seedream 5.5 原生透明 PNG）、三猫阵营排名条、三猫俏皮评语与真二维码。
 */

import { encodeQrMatrix } from './qrMatrix';
import {
  CAT_FACTIONS,
  pickFactionPosterQuote,
  type CatFactionId,
  type FactionWeeklyBoard,
} from './catFactions';
import {
  SHELL_RARITY_META,
  type ShellLootItem,
} from './shellLootPool';

export interface ShellBattlePosterInput {
  faction: CatFactionId;
  todayKeys: number;
  totalKeys: number;
  unlockedCount: number;
  totalPoolCount: number;
  latestReward: ShellLootItem | null;
  board: FactionWeeklyBoard;
  dateLabel?: string;
}

const POSTER_QR_URL = 'https://momoyu.dianmm.site/cat/';
const qrMatrix = encodeQrMatrix(POSTER_QR_URL);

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

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderShellBattlePoster(input: ShellBattlePosterInput): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1200;
  const c = canvas.getContext('2d')!;

  const ink = '#27201B';
  const inkSoft = '#6B5C4F';
  const paper = '#FAF6EF';
  const cardBg = '#FFFDF8';
  const coral = '#E46835';
  const sea = '#5A89A8';
  const factionMeta = CAT_FACTIONS[input.faction];

  const drawText = (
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

  // 1. 暖纸海风渐变背景
  const bg = c.createLinearGradient(0, 0, 0, 1200);
  bg.addColorStop(0, '#EDF5FA');
  bg.addColorStop(0.28, paper);
  bg.addColorStop(1, '#F3E9D8');
  c.fillStyle = bg;
  c.fillRect(0, 0, 900, 1200);

  // 顶部与底部海边条纹
  for (let i = 0; i < 18; i += 1) {
    c.fillStyle = i % 2 === 0 ? coral : cardBg;
    c.fillRect(i * 50, 0, 50, 16);
    c.fillStyle = i % 2 === 0 ? sea : cardBg;
    c.fillRect(i * 50, 1184, 50, 16);
  }
  c.fillStyle = ink;
  c.fillRect(0, 16, 900, 3);
  c.fillRect(0, 1181, 900, 3);

  // 2. 抬头部
  drawText('摸摸鱼  Momoyu', 56, 78, 30, 900, ink);
  c.textAlign = 'right';
  const dateText =
    input.dateLabel ||
    `${new Date().getFullYear()}.${String(new Date().getMonth() + 1).padStart(2, '0')}.${String(new Date().getDate()).padStart(2, '0')}`;
  drawText(`${input.board.weekKey} · ${dateText}`, 844, 76, 22, 700, inkSoft);
  c.textAlign = 'left';

  // 主标题徽章
  roundRect(c, 56, 108, 496, 76, 18);
  c.fillStyle = ink;
  c.fill();
  roundRect(c, 56, 102, 496, 76, 18);
  c.fillStyle = '#FFCF46';
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();
  drawText('海边贝壳 · 三猫阵营战报', 84, 154, 38, 900, ink, 445);

  // 所属阵营胶囊
  roundRect(c, 578, 108, 266, 70, 35);
  c.fillStyle = factionMeta.softBg;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();
  c.textAlign = 'center';
  drawText(`${factionMeta.catName} · ${factionMeta.factionTitle}`, 711, 152, 24, 900, ink, 240);
  c.textAlign = 'left';

  // 3. 今日敲击数 + 配饰收集卡
  roundRect(c, 56, 212, 380, 156, 22);
  c.fillStyle = cardBg;
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();
  drawText('今日桌面敲击', 84, 256, 24, 700, inkSoft);
  drawText(input.todayKeys.toLocaleString('zh-CN'), 84, 326, 56, 900, coral, 320);
  drawText(`累计 ${input.totalKeys.toLocaleString('zh-CN')} 键`, 84, 354, 20, 700, inkSoft);

  roundRect(c, 464, 212, 380, 156, 22);
  c.fillStyle = cardBg;
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();
  drawText('海边配饰图鉴', 492, 256, 24, 700, inkSoft);
  drawText(`${input.unlockedCount} / ${input.totalPoolCount}`, 492, 326, 54, 900, sea, 320);
  drawText('每满 1,000 键静默攒 1 枚贝壳', 492, 354, 20, 700, inkSoft);

  // 4. 最新开出稀有配饰展示卡
  roundRect(c, 56, 396, 788, 232, 24);
  c.fillStyle = cardBg;
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();

  const reward = input.latestReward;
  const rarityMeta = reward ? SHELL_RARITY_META[reward.rarity] : SHELL_RARITY_META.common;

  // 左侧透明资产/徽章画框（深海蓝底，突出零白边质感）
  roundRect(c, 84, 424, 176, 176, 20);
  c.fillStyle = reward?.imageUrl ? '#1E2C3A' : rarityMeta.softBg;
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();

  let drewImage = false;
  if (reward?.imageUrl) {
    const img = await loadImage(reward.imageUrl);
    if (img && img.naturalWidth > 0) {
      const maxDim = 148;
      const scale = maxDim / Math.max(img.naturalWidth, img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      c.drawImage(img, 84 + (176 - dw) / 2, 424 + (176 - dh) / 2, dw, dh);
      drewImage = true;
    }
  }
  if (!drewImage) {
    c.textAlign = 'center';
    drawText(reward?.badgeText || '海边贝壳', 172, 520, 28, 900, rarityMeta.color, 150);
    c.textAlign = 'left';
  }

  // 右侧配饰信息
  roundRect(c, 288, 430, 128, 38, 19);
  c.fillStyle = rarityMeta.softBg;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = rarityMeta.border;
  c.stroke();
  c.textAlign = 'center';
  drawText(reward ? `${rarityMeta.label}掉落` : '待拆贝壳', 352, 456, 20, 800, rarityMeta.color, 114);
  c.textAlign = 'left';

  drawText(reward ? reward.name : '攒满千键拆海边贝壳', 288, 514, 34, 900, ink, 530);
  drawText(
    reward ? reward.subtitle : '重复配饰自动转碎片，3 合 1 必出高稀有好礼',
    288,
    556,
    22,
    600,
    inkSoft,
    530,
  );
  drawText(
    pickFactionPosterQuote(input.faction, input.todayKeys + input.unlockedCount),
    288,
    598,
    22,
    800,
    coral,
    530,
  );

  // 5. 三猫周阵营排名卡
  roundRect(c, 56, 656, 788, 284, 24);
  c.fillStyle = cardBg;
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();

  drawText('本周三猫海边阵营榜', 86, 706, 30, 900, ink);
  c.textAlign = 'right';
  drawText('周一 0 点结算 · 冠军派系免费领限定贴纸', 816, 704, 20, 700, inkSoft);
  c.textAlign = 'left';

  input.board.factions.forEach((row, idx) => {
    const y = 746 + idx * 60;
    const meta = CAT_FACTIONS[row.id];
    const isMine = row.id === input.faction;
    drawText(`#${row.rank} ${meta.catName} · ${meta.factionTitle}${isMine ? '（我）' : ''}`, 86, y + 22, 22, isMine ? 900 : 700, ink, 340);

    const barX = 420;
    const barW = 290;
    roundRect(c, barX, y + 4, barW, 24, 12);
    c.fillStyle = '#EAE0D2';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = ink;
    c.stroke();

    const fillW = Math.max(24, Math.round((Math.max(4, row.sharePct) / 100) * barW));
    roundRect(c, barX, y + 4, Math.min(barW, fillW), 24, 12);
    c.fillStyle = meta.barColor;
    c.fill();

    c.textAlign = 'right';
    drawText(`${row.sharePct}%`, 816, y + 23, 22, 900, meta.barColor);
    c.textAlign = 'left';
  });

  // 6. 底部真二维码与引导
  drawText('选一只海边小猫蹲桌角，边敲键边攒贝壳', 58, 1022, 30, 900, ink, 580);
  drawText('微信扫码领官方三猫 · 还能给自家真猫做海边工牌', 58, 1072, 23, 700, inkSoft, 580);
  drawText('momoyu.dianmm.site/cat/', 58, 1122, 24, 800, coral, 500);

  const qrBoxSize = 166;
  const qrX = 844 - qrBoxSize;
  const qrY = 980;
  roundRect(c, qrX, qrY, qrBoxSize, qrBoxSize, 16);
  c.fillStyle = '#FFFFFF';
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();

  const pad = 12;
  const cell = (qrBoxSize - pad * 2) / qrMatrix.size;
  c.fillStyle = '#111111';
  for (let r = 0; r < qrMatrix.size; r += 1) {
    for (let col = 0; col < qrMatrix.size; col += 1) {
      if (qrMatrix.modules[r][col]) {
        c.fillRect(
          Math.floor(qrX + pad + col * cell),
          Math.floor(qrY + pad + r * cell),
          Math.ceil(cell),
          Math.ceil(cell),
        );
      }
    }
  }

  return canvas;
}
