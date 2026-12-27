// Rasterise only the clickable artwork, excluding CSS shadows. Store each
// scanline as half-open runs so the native pointer loop never calls WebKit.
export function hitRows(cat: HTMLElement | null, paper: HTMLElement[], density: number): number[][] {
  const mask = document.createElement('canvas');
  const width = mask.width = Math.ceil(innerWidth * density);
  const height = mask.height = Math.ceil(innerHeight * density);
  const ctx = mask.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(density, density);
  for (const el of paper) {
    const {x, y, width: w, height: h} = el.getBoundingClientRect();
    const radius = el.id === 'prefs' ? w * 82 / 838 : Math.min(w, h) / 2;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x+w,y,x+w,y+h,radius);
    ctx.arcTo(x+w,y+h,x,y+h,radius);
    ctx.arcTo(x,y+h,x,y,radius);
    ctx.arcTo(x,y,x+w,y,radius);
    ctx.fill();
    if (el.id === 'bubble') {
      const scale = w / 424;
      ctx.beginPath();
      for (const [dx, dy] of [[55, -15], [98, -15], [50, 31], [43, 32], [42, 27]]) {
        ctx.lineTo(x + dx * scale, y + h + dy * scale);
      }
      ctx.fill();
    }
  }
  for (const layer of cat?.querySelectorAll('img') ?? []) {
    const { x, y, width: w, height: h } = layer.getBoundingClientRect();
    ctx.drawImage(layer, x, y, w, h);
  }
  const {data} = ctx.getImageData(0, 0, width, height);
  const rows: number[][] = [];
  for (let y = 0; y < height; y++) {
    const row: number[] = [];
    let inside = false;
    for (let x = 0, i = 4 * y * width + 3; x < width; x++, i += 4) {
      const visible = data[i] >= 96;
      if (visible !== inside) row.push(x);
      inside = visible;
    }
    if (inside) row.push(width);
    rows.push(row);
  }
  mask.width = mask.height = 0;
  return rows;
}
