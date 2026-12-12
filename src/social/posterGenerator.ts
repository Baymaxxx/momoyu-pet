/**
 * Zero-dependency Warm Editorial Atelier Postcard & Weekly Report PNG Generator (900x1200).
 * Generates crisp print-grade 900x1200 invitation postcards and Friday weekly reports directly
 * via local HTML5 Canvas, copies to clipboard (Cmd+V ready for WeChat/Xiaohongshu!) or downloads.
 */

export interface PostcardCatSpec {
  breedId: string;
  breedName: string;
  petName: string;
  moodText: string;
  collarColor?: string;
  sunglasses?: boolean;
  headphones?: boolean;
  crown?: boolean;
}

export interface InvitePostcardOptions {
  cat: PostcardCatSpec;
  inviteUrl: string;
  petId: string;
}

export interface WeeklyReportOptions {
  cat: PostcardCatSpec;
  weeklyKeys: number;
  weeklyInteractions: number;
  totalScore: number;
  unlockedCount: number;
  topPeerName: string;
  siteUrl: string;
}

const POSTER_PALETTES: Record<
  string,
  { fur: string; patchL: string; patchR: string; earIn: string; eye: string; halo: string; mask?: string; muzzle?: string }
> = {
  ragdoll: { fur: '#faf5ec', patchL: '#8a7b70', patchR: '#7b6c61', earIn: '#f3c6c6', eye: '#3b8df5', halo: 'rgba(84,166,255,0.22)' },
  calico: { fur: '#fffdf9', patchL: '#e88b43', patchR: '#313238', earIn: '#f5b8ba', eye: '#4cb944', halo: 'rgba(244,162,89,0.25)' },
  black: { fur: '#23252c', patchL: '#23252c', patchR: '#23252c', earIn: '#6e525d', eye: '#a4ea3f', halo: 'rgba(155,224,62,0.18)' },
  'orange-tabby': { fur: '#f2a44c', patchL: '#dc7c28', patchR: '#dc7c28', earIn: '#f6c3b6', eye: '#68b438', halo: 'rgba(245,166,66,0.25)' },
  tuxedo: { fur: '#262830', patchL: '#262830', patchR: '#262830', earIn: '#d89ca4', eye: '#66d458', halo: 'rgba(120,145,190,0.20)', muzzle: '#ffffff' },
  siamese: { fur: '#f2e6d4', patchL: '#5f4b3e', patchR: '#5f4b3e', earIn: '#d8b4a6', eye: '#42a5f5', halo: 'rgba(130,178,240,0.22)', mask: '#544136' },
  'golden-chinchilla': { fur: '#f5cf84', patchL: '#dca44a', patchR: '#dca44a', earIn: '#f7c5be', eye: '#4ca644', halo: 'rgba(240,180,67,0.28)' },
  'sakura-mochi': { fur: '#fdf0f3', patchL: '#e7a4b5', patchR: '#e7a4b5', earIn: '#ffdce5', eye: '#4aa8f5', halo: 'rgba(236,122,140,0.24)' },
};

function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPosterCat(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, cat: PostcardCatSpec): void {
  const p = POSTER_PALETTES[cat.breedId] ?? POSTER_PALETTES.ragdoll;
  const darkFur = cat.breedId === 'black' || cat.breedId === 'tuxedo';
  const stroke = darkFur ? '#14151a' : '#4a403a';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Warm ambient aura
  const grad = ctx.createRadialGradient(0, 6, 12, 0, 6, 125);
  grad.addColorStop(0, p.halo);
  grad.addColorStop(1, 'rgba(250,246,239,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 6, 125, 0, Math.PI * 2);
  ctx.fill();

  // Torso
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-58, 108);
  ctx.bezierCurveTo(-54, 62, -36, 48, 0, 48);
  ctx.bezierCurveTo(36, 48, 54, 62, 58, 108);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Collar
  const strapMap: Record<string, string> = { red: '#e46835', blue: '#3b8df5', pink: '#ec6294', green: '#2c8f5d' };
  const strap = cat.collarColor ? strapMap[cat.collarColor] : '';
  if (strap) {
    ctx.strokeStyle = strap;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-36, 56);
    ctx.quadraticCurveTo(0, 74, 36, 56);
    ctx.stroke();
    ctx.fillStyle = '#f5c84c';
    ctx.strokeStyle = '#b4821a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 72, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ears
  const drawEar = (dir: -1 | 1, outer: string) => {
    ctx.fillStyle = outer;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(dir * 66, -12);
    ctx.lineTo(dir * 74, -84);
    ctx.lineTo(dir * 22, -48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.earIn;
    ctx.beginPath();
    ctx.moveTo(dir * 60, -28);
    ctx.lineTo(dir * 64, -68);
    ctx.lineTo(dir * 32, -45);
    ctx.closePath();
    ctx.fill();
  };
  drawEar(-1, p.patchL);
  drawEar(1, p.patchR);

  // Fluffy head
  ctx.fillStyle = p.fur;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.ellipse(0, -2, 76, 60, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (p.mask) {
    ctx.fillStyle = p.mask;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(0, 8, 42, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (p.muzzle) {
    ctx.fillStyle = p.muzzle;
    ctx.beginPath();
    ctx.ellipse(0, 22, 34, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rosy cheeks
  ctx.fillStyle = 'rgba(245, 143, 160, 0.45)';
  ctx.beginPath();
  ctx.ellipse(-44, 18, 12, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(44, 18, 12, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  [-30, 30].forEach((ex) => {
    ctx.fillStyle = p.eye;
    ctx.beginPath();
    ctx.ellipse(ex, -4, 16.5, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14171f';
    ctx.beginPath();
    ctx.ellipse(ex + 1.5, -4, 8.8, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 4.5, -10.5, 5.2, 0, Math.PI * 2);
    ctx.fill();
  });

  // Sunglasses overlay
  if (cat.sunglasses) {
    ctx.fillStyle = 'rgba(34, 26, 21, 0.92)';
    ctx.strokeStyle = '#e46835';
    ctx.lineWidth = 4;
    rrect(ctx, -58, -22, 50, 34, 11);
    ctx.fill();
    ctx.stroke();
    rrect(ctx, 8, -22, 50, 34, 11);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e46835';
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(8, -8);
    ctx.stroke();
  }

  // Headphones overlay
  if (cat.headphones) {
    ctx.strokeStyle = '#38312c';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(0, -10, 82, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.fillStyle = '#e46835';
    rrect(ctx, -90, -24, 18, 42, 9);
    ctx.fill();
    rrect(ctx, 72, -24, 18, 42, 9);
    ctx.fill();
  }

  // Golden Crown overlay
  if (cat.crown) {
    ctx.fillStyle = '#f5c242';
    ctx.strokeStyle = '#a86b16';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-28, -56);
    ctx.lineTo(-34, -92);
    ctx.lineTo(-10, -74);
    ctx.lineTo(0, -98);
    ctx.lineTo(10, -74);
    ctx.lineTo(34, -92);
    ctx.lineTo(28, -56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Nose & mouth
  ctx.fillStyle = '#f095a0';
  ctx.beginPath();
  ctx.moveTo(-6, 14);
  ctx.lineTo(6, 14);
  ctx.lineTo(0, 21);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = darkFur && !p.muzzle ? '#d8dce6' : '#4a403a';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, 26);
  ctx.quadraticCurveTo(-5, 34, 0, 25);
  ctx.quadraticCurveTo(5, 34, 12, 26);
  ctx.stroke();

  ctx.restore();
}

/** Decorative deterministic matrix stamp for visual postcard aesthetics + clear short URL */
function drawVisualCodeBadge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, seedText: string): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2;
  rrect(ctx, x, y, size, size, 16);
  ctx.fill();
  ctx.stroke();

  const cells = 11;
  const pad = 12;
  const cell = (size - pad * 2) / cells;
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  ctx.fillStyle = '#27201b';
  const finder = (gx: number, gy: number) => {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (r === 1 && c === 1) ctx.fillStyle = '#e46835';
        else ctx.fillStyle = '#27201b';
        rrect(ctx, x + pad + (gx + c) * cell + 1, y + pad + (gy + r) * cell + 1, cell - 2, cell - 2, 2);
        ctx.fill();
      }
    }
  };
  finder(0, 0);
  finder(cells - 3, 0);
  finder(0, cells - 3);

  ctx.fillStyle = '#27201b';
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const inFinder =
        (r < 4 && c < 4) || (r < 4 && c >= cells - 4) || (r >= cells - 4 && c < 4);
      if (inFinder) continue;
      h = Math.imul(h ^ (r * 31 + c * 17), 16777619);
      if ((h >>> 0) % 3 !== 0) {
        rrect(ctx, x + pad + c * cell + 1, y + pad + r * cell + 1, cell - 2, cell - 2, 2.5);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawPaperBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#fcf8f2');
  bg.addColorStop(0.5, '#faf4ea');
  bg.addColorStop(1, '#f3e9da');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft warm ambient blobs
  const g1 = ctx.createRadialGradient(170, 180, 20, 170, 180, 340);
  g1.addColorStop(0, 'rgba(228, 104, 53, 0.12)');
  g1.addColorStop(1, 'rgba(228, 104, 53, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  // Inner editorial paper frame
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
  ctx.lineWidth = 2;
  rrect(ctx, 56, 56, w - 112, h - 112, 42);
  ctx.fill();
  ctx.stroke();
}

export async function generateInvitePostcardBlob(opts: InvitePostcardOptions): Promise<Blob> {
  const w = 900;
  const h = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPaperBackdrop(ctx, w, h);

  // Postage stamp top-right
  ctx.save();
  ctx.translate(w - 175, 165);
  ctx.rotate(0.08);
  ctx.fillStyle = 'rgba(228, 104, 53, 0.12)';
  ctx.strokeStyle = '#e46835';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  rrect(ctx, -64, -76, 128, 152, 18);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#e46835';
  ctx.font = '800 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('工位串门', 0, -18);
  ctx.fillText('邀请邮票', 0, 16);
  ctx.font = '700 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('v0.4', 0, 48);
  ctx.restore();

  // Top kicker
  ctx.fillStyle = 'rgba(228, 104, 53, 0.14)';
  rrect(ctx, 110, 112, 260, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#e46835';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('摸摸鱼 · 工位搭子明信片', 240, 141);

  // Cat Portrait Hero
  drawPosterCat(ctx, w / 2, 390, 1.48, opts.cat);

  // Main Headline
  ctx.fillStyle = '#27201b';
  ctx.textAlign = 'center';
  ctx.font = '800 46px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`「${opts.cat.petName || '摸摸鱼'}」邀你来做工位搭子`, w / 2, 622);

  ctx.fillStyle = '#76695e';
  ctx.font = '600 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`当前状态：${opts.cat.moodText || '正在摸鱼中'} · ${opts.cat.breedName}`, w / 2, 672);

  // Two-way gift pill
  ctx.fillStyle = 'rgba(228, 104, 53, 0.12)';
  rrect(ctx, 130, 718, w - 260, 68, 34);
  ctx.fill();
  ctx.fillStyle = '#e46835';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('互加搭子，双方立刻各解锁「工位降噪头戴耳机」', w / 2, 761);

  // Dashed divider
  ctx.strokeStyle = 'rgba(114, 86, 56, 0.22)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(110, 838);
  ctx.lineTo(w - 110, 838);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bottom Left Info + Right Stamp Code
  ctx.textAlign = 'left';
  ctx.fillStyle = '#27201b';
  ctx.font = '800 30px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText('Mac / Windows 跨桌面实时串门', 114, 922);

  ctx.fillStyle = '#76695e';
  ctx.font = '600 23px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`好友 ID：${opts.petId}`, 114, 968);
  ctx.fillText('官网直下 · 仅 6.8MB · 开源 MIT', 114, 1008);

  ctx.fillStyle = '#e46835';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const shortDisplay = opts.inviteUrl.replace(/^https?:\/\//, '').slice(0, 38);
  ctx.fillText(shortDisplay, 114, 1062);

  drawVisualCodeBadge(ctx, w - 280, 886, 168, opts.inviteUrl || opts.petId);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('海报生成失败'))), 'image/png');
  });
}

export async function generateWeeklyReportBlob(opts: WeeklyReportOptions): Promise<Blob> {
  const w = 900;
  const h = 1200;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  drawPaperBackdrop(ctx, w, h);

  ctx.fillStyle = 'rgba(228, 104, 53, 0.14)';
  rrect(ctx, 110, 112, 260, 44, 22);
  ctx.fill();
  ctx.fillStyle = '#e46835';
  ctx.font = '700 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('摸摸鱼 · 本周工位周报', 240, 141);

  drawPosterCat(ctx, w / 2, 365, 1.42, opts.cat);

  ctx.fillStyle = '#27201b';
  ctx.font = '800 44px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`${opts.cat.petName || '摸摸鱼'}的本周摸鱼战绩`, w / 2, 588);

  // 3 warm stat cards
  const cards = [
    { label: '本周陪敲键盘', val: `${Math.max(128, opts.weeklyKeys).toLocaleString()} 键` },
    { label: '搭子跨屏互串', val: `${Math.max(1, opts.weeklyInteractions)} 次` },
    { label: '集章已解锁', val: `${opts.unlockedCount} / 9 项` },
  ];
  cards.forEach((c, idx) => {
    const cx = 104 + idx * 238;
    ctx.fillStyle = '#faf6ef';
    ctx.strokeStyle = 'rgba(114, 86, 56, 0.16)';
    ctx.lineWidth = 2;
    rrect(ctx, cx, 648, 218, 152, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#76695e';
    ctx.font = '600 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(c.label, cx + 109, 700);

    ctx.fillStyle = '#e46835';
    ctx.font = '800 32px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillText(c.val, cx + 109, 758);
  });

  ctx.fillStyle = '#27201b';
  ctx.font = '700 27px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const peer = opts.topPeerName ? `最佳工位搭子：@${opts.topPeerName}` : '本周认真陪你敲下每一行代码';
  ctx.fillText(peer, w / 2, 882);

  ctx.fillStyle = '#76695e';
  ctx.font = '600 23px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(`累计互动值 ${opts.totalScore} 分 · 奶油暖纸绘本桌宠`, w / 2, 928);

  ctx.fillStyle = '#e46835';
  ctx.font = '700 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(opts.siteUrl.replace(/^https?:\/\//, ''), w / 2, 1054);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('周报生成失败'))), 'image/png');
  });
}

/** Copy PNG blob directly to OS clipboard when supported; falls back to instant PNG download. */
export async function copyOrDownloadPoster(blob: Blob, filename: string): Promise<'copied' | 'downloaded'> {
  try {
    if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'copied';
    }
  } catch {
    // WKWebView / WebView2 may restrict clipboard image write -> fall back to download cleanly
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
