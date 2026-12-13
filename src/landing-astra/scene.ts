/** A low-resolution seaside set. All coordinates below are in painted pixels. */
export function seaside(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  desk: number,
  horizon: number
) {
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  const w = width,
    h = height,
    small = w < 300;
  let seed = 144;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rect = (x: number, y: number, dx: number, dy: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), Math.ceil(dx), Math.ceil(dy));
  };
  function gradient(y: number, end: number, colors: string[]) {
    const g = c.createLinearGradient(0, y, 0, end);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    c.fillStyle = g;
    c.fillRect(0, y, w, end - y);
  }
  function disc(x: number, y: number, r: number, color: string, stretch = 1) {
    for (let j = -r + 1; j < r; j++) {
      const row = Math.round(Math.sqrt(r * r - j * j) * stretch);
      rect(x - row, y + j, row * 2, 1, color);
    }
  }
  function cloud(x: number, y: number, s: number) {
    for (const [dx, dy, len, r] of [
      [-28, 0, 61, 2],
      [-22, -2, 41, 4],
      [-17, -4, 26, 6],
      [-13, -6, 18, 7],
      [-10, -9, 11, 6],
      [4, -3, 12, 4],
      [19, -1, 7, 3],
      [-32, 1, 9, 1],
    ]) {
      rect(x + dx * s, y + dy * s, len * s, r * s, '#fffdf1');
    }
    for (const [dx, dy, len] of [
      [-24, 2, 50],
      [-20, 3, 33],
      [-12, 1, 26],
      [-10, 0, 13],
      [18, 1, 5],
      [-4, -2, 4],
      [34, 1, 6],
      [-34, 3, 5],
    ])
      rect(x + dx * s, y + dy * s, len * s, s, '#d9f3ff');
  }
  function gull(x: number, y: number) {
    for (const d of [-1, 1]) {
      rect(x + d * 3 - 1, y, 3, 1, '#377899');
      rect(x + d * 1.5 - 1, y + 1, 2, 1, '#377899');
    }
    rect(x - 1, y + 2, 2, 1, '#377899');
  }
  gradient(0, horizon, ['#92d7fa', '#b4eaff', '#ebfcf6', '#fff3cf']);
  const sunX = small ? w - 25 : w * 0.825;
  for (const [r, col] of [
    [24, '#fffdd950'],
    [20, '#fffbd886'],
    [16, '#fffdf1'],
    [15, '#ffdf78'],
  ] as const)
    disc(sunX, horizon - 47, r, col);
  cloud(7, horizon * 0.35, 1.35);
  cloud(w * 0.48, horizon * 0.31, 0.64);
  cloud(w - 6, horizon * 0.43, 1.5);
  cloud(w * 0.86, horizon - 35, 0.78);
  cloud(w * 0.53, horizon - 19, 0.67);
  cloud(18, horizon - 16, 0.94);
  if (!small && desk < h) {
    gull(w * 0.47, horizon * 0.44);
    gull(w * 0.5, horizon * 0.4 - 2);
    gull(w * 0.51, horizon * 0.49);
    gull(w * 0.93, horizon * 0.29);
  }
  // Distant headlands and open water
  for (let i = 0; i < w; i++) {
    const hill = Math.round(
      5 + Math.sin(i / 10) * 2 + Math.cos(i / 6) * 1.5 + Math.sin(i / 24) * 4 + random()
    );
    rect(i, horizon - hill, 1, hill, '#b1e0dc');
    rect(i, horizon - Math.floor(hill * 0.58), 1, Math.floor(hill * 0.58), '#91d3d6');
  }
  gradient(horizon, desk, ['#55bcd8', '#58d9e0', '#9bf0e0']);
  rect(0, horizon, w, 1, '#76dadd');
  for (let i = 0; i < w * 0.95; i++) {
    const y = horizon + random() * (desk - horizon);
    rect(random() * w, y, random() * 9 + 1, 1, ['#40b4cd80', '#bcf7ee', '#fffdf2', '#2facc950'][i % 4]);
  }
  for (let i = 0; i < 70; i++)
    rect(
      sunX + (random() - 0.5) * random() * 60,
      horizon + random() * (desk - horizon),
      random() * 8,
      1,
      '#fffbd6'
    );
  for (let i = 0; i < 9; i++) {
    const x = random() * w,
      y = horizon + random() * (desk - horizon);
    rect(x, y, 5, 1, '#fff');
    rect(x + 2, y - 2, 1, 5, '#fff');
  }
  function land(x: number, dir: number, n: number) {
    for (let j = 0; j < n; j++) {
      const top = Math.floor((1 - j / n) * 13 + Math.sin(j * 0.3) + random() * 2);
      const xx = x + dir * j;
      rect(xx, horizon - top + 4, 1, top + 2, '#518ba0');
      rect(xx, horizon - top + 3, 1, top, '#7cb2ac');
      rect(xx, horizon - top + 2, 1, 3, '#64b593');
      if (random() > 0.48) rect(xx, horizon - top, 1, 2, '#a4d687');
      if (j % 4 === 0) rect(xx, horizon + 6 + random() * 3, random() * 5 + 2, 1, '#dcfff3');
    }
  }
  land(w - 1, -1, small ? 23 : 56);
  land(0, 1, small ? 20 : 39);
  const lx = small ? 8 : w - 24,
    ly = horizon - 3;
  rect(lx - 5, ly - 1, 13, 3, '#517e89');
  rect(lx - 3, ly - 19, 8, 18, '#56849a');
  rect(lx - 2, ly - 18, 6, 17, '#fffcef');
  rect(lx + 2, ly - 18, 2, 17, '#f2d9ae');
  for (const y of [7, 15]) rect(lx - 2, ly - y, 6, 4, '#f47155');
  rect(lx, ly - 11, 1, 2, '#376582');
  rect(lx - 4, ly - 21, 10, 2, '#376582');
  rect(lx - 2, ly - 25, 6, 4, '#365775');
  rect(lx - 1, ly - 24, 4, 3, '#ffec89');
  for (let i = 0; i < 4; i++) rect(lx - 3 + i, ly - 26 - i, 8 - 2 * i, 1, '#ef6043');
  rect(lx, ly - 32, 1, 3, '#365775');
  function boat(x: number, y: number) {
    rect(x - 6, y + 2, 16, 1, '#ffffff');
    rect(x - 5, y, 12, 2, '#985445');
    rect(x - 7, y - 1, 16, 1, '#fc8859');
    rect(x, y - 17, 1, 16, '#806b5d');
    for (let j = 0; j < 13; j++) {
      rect(x + 1, y - 15 + j, Math.floor(j * 0.55), 1, '#fffaf0');
      rect(x - 1 - Math.floor(j * 0.38), y - 15 + j, Math.floor(j * 0.38), 1, '#ffe9bc');
    }
    rect(x + 1, y - 17, 4, 2, '#ed6549');
  }
  boat(small ? w - 14 : w * 0.48, horizon + 14);

  if (desk >= h) return;
  // Sunlit pine planks
  gradient(desk, h, ['#fff2c3', '#ffdda2', '#f2b878']);
  rect(0, desk, w, 1, '#915e46');
  rect(0, desk + 1, w, 2, '#fff7dc');
  for (let i = 0; i < w * 0.72; i++)
    rect(
      random() * w,
      desk + 3 + random() * (h - desk - 3),
      1 + random() * 24,
      1,
      i % 2 ? '#ed9c563e' : '#fffceb66'
    );
  for (const t of [0.32, 0.76]) {
    const y = desk + (h - desk) * t;
    rect(0, y, w, 1, '#dd965c');
    rect(0, y + 1, w, 1, '#ffe7b2');
  }
  rect(0, h - 4, w, 2, '#ffedaf');
  rect(0, h - 2, w, 2, '#a86238');
  if (small) return;
  // Planter
  const pot = w < 390 ? 9 : 26;
  disc(pot, desk + 11, 4, '#c17a4c77', 5);
  for (let j = 0; j < 18; j++) {
    const half = 10 - Math.floor(j / 6);
    rect(pot - half, desk - 8 + j, half * 2, 1, '#674035');
    rect(pot - half + 1, desk - 8 + j, half * 2 - 3, 1, '#dc7851');
    rect(pot - half + 2, desk - 8 + j, half + 2, 1, '#ffa766');
  }
  rect(pot - 12, desk - 9, 24, 6, '#703d32');
  rect(pot - 11, desk - 8, 22, 4, '#ffad6c');
  rect(pot - 10, desk - 8, 17, 1, '#ffe2a1');
  for (const [dx, dy] of [
    [-14, 11],
    [10, 19],
    [-7, 24],
    [16, 9],
    [1, 17],
    [-9, 9],
    [6, 12],
  ]) {
    for (let j = 0; j < dy; j++) {
      const x = pot + (dx * j) / dy,
        y = desk - 10 - j,
        r = Math.ceil(Math.sin((j / dy) * Math.PI) * 4);
      rect(x - r, y, 2 * r + 2, 1, '#29655a');
      rect(x - r + 1, y, 2 * r, 1, '#50ad69');
      rect(x - r + 1, y, r, 1, '#a6dc6a');
    }
  }
  // Iced coffee
  const x = w - 31,
    y = desk + 12;
  disc(x + 1, y, 3, '#aa644566', 5);
  for (let i = 0; i < 23; i++) {
    const half = 11 - Math.floor(i / 7);
    rect(x - half, y - 23 + i, half * 2, 1, '#693f32');
    rect(x - half + 1, y - 23 + i, half * 2 - 2, 1, i < 7 ? '#9e5131' : i < 13 ? '#cd8151' : '#f3b776');
    rect(x - half + 2, y - 23 + i, 2, 1, '#ffe4ad');
  }
  for (let j = 0; j < 13; j++) rect(x + 2 + Math.floor(j / 3), y - 25 - j, 3, 1, '#286573');
  rect(x - 13, y - 26, 26, 4, '#663b33');
  rect(x - 12, y - 25, 24, 2, '#fff9df');
  disc(x, y - 12, 6, '#fff2c8');
  disc(x, y - 11, 3, '#b25933');
  for (const dx of [-3, 0, 3]) rect(x + dx - 1, y - 16, 2, 2, '#b25933');
}
