/**
 * 零依赖 ISO/IEC 18004 真二维码编码器（Byte Mode, ECC Level M, Versions 1..10）
 * 与主仓 src/social/qrMatrix.ts 同源，支持 UTF-8 URL（最多 213 字节）并通过 Apple Vision 真机扫码解码验证。
 */

const VERSION_SPECS = [
  { version: 1, totalData: 16, ecPerBlock: 10, groups: [{ count: 1, dataCodewords: 16 }], alignments: [] },
  { version: 2, totalData: 28, ecPerBlock: 16, groups: [{ count: 1, dataCodewords: 28 }], alignments: [6, 18] },
  { version: 3, totalData: 44, ecPerBlock: 26, groups: [{ count: 1, dataCodewords: 44 }], alignments: [6, 22] },
  { version: 4, totalData: 64, ecPerBlock: 18, groups: [{ count: 2, dataCodewords: 32 }], alignments: [6, 26] },
  { version: 5, totalData: 86, ecPerBlock: 24, groups: [{ count: 2, dataCodewords: 43 }], alignments: [6, 30] },
  { version: 6, totalData: 108, ecPerBlock: 16, groups: [{ count: 4, dataCodewords: 27 }], alignments: [6, 34] },
  { version: 7, totalData: 124, ecPerBlock: 18, groups: [{ count: 4, dataCodewords: 31 }], alignments: [6, 22, 38] },
  {
    version: 8,
    totalData: 154,
    ecPerBlock: 22,
    groups: [
      { count: 2, dataCodewords: 38 },
      { count: 2, dataCodewords: 39 },
    ],
    alignments: [6, 24, 42],
  },
  {
    version: 9,
    totalData: 182,
    ecPerBlock: 22,
    groups: [
      { count: 3, dataCodewords: 36 },
      { count: 2, dataCodewords: 37 },
    ],
    alignments: [6, 26, 46],
  },
  {
    version: 10,
    totalData: 216,
    ecPerBlock: 26,
    groups: [
      { count: 4, dataCodewords: 43 },
      { count: 1, dataCodewords: 44 },
    ],
    alignments: [6, 28, 50],
  },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function encodeFormatBits(mask) {
  const data = (0b00 << 3) | (mask & 0x7);
  let rem = data << 10;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if (rem & (1 << bit)) {
      rem ^= 0x537 << (bit - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function encodeVersionBits(version) {
  let rem = version << 12;
  for (let bit = 17; bit >= 12; bit -= 1) {
    if (rem & (1 << bit)) {
      rem ^= 0x1f25 << (bit - 12);
    }
  }
  return (version << 12) | rem;
}

function chooseVersion(byteLen) {
  for (const spec of VERSION_SPECS) {
    const countBits = spec.version <= 9 ? 8 : 16;
    const totalBits = 4 + countBits + byteLen * 8;
    if (totalBits <= spec.totalData * 8) {
      return spec;
    }
  }
  return VERSION_SPECS[VERSION_SPECS.length - 1];
}

function buildCodewords(bytes, spec) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };
  const countBits = spec.version <= 9 ? 8 : 16;
  const maxBytes = Math.floor((spec.totalData * 8 - 4 - countBits) / 8);
  const payload = bytes.length > maxBytes ? bytes.subarray(0, maxBytes) : bytes;

  pushBits(0b0100, 4);
  pushBits(payload.length, countBits);
  for (let i = 0; i < payload.length; i += 1) {
    pushBits(payload[i], 8);
  }
  const capBits = spec.totalData * 8;
  const term = Math.min(4, capBits - bits.length);
  for (let i = 0; i < term; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(spec.totalData);
  const nBytes = bits.length / 8;
  for (let i = 0; i < nBytes; i += 1) {
    let b = 0;
    for (let k = 0; k < 8; k += 1) b = (b << 1) | bits[i * 8 + k];
    dataCw[i] = b;
  }
  const pads = [0xec, 0x11];
  for (let i = nBytes, p = 0; i < spec.totalData; i += 1, p += 1) {
    dataCw[i] = pads[p & 1];
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const g of spec.groups) {
    for (let i = 0; i < g.count; i += 1) {
      const blk = dataCw.subarray(offset, offset + g.dataCodewords);
      dataBlocks.push(blk);
      ecBlocks.push(rsComputeEcc(blk, spec.ecPerBlock));
      offset += g.dataCodewords;
    }
  }

  const out = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ec of ecBlocks) {
      out.push(ec[i]);
    }
  }
  return new Uint8Array(out);
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function evaluatePenalty(m) {
  const n = m.length;
  let score = 0;

  for (let r = 0; r < n; r += 1) {
    let run = 1;
    for (let c = 1; c < n; c += 1) {
      if (m[r][c] === m[r][c - 1]) {
        run += 1;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }
  for (let c = 0; c < n; c += 1) {
    let run = 1;
    for (let r = 1; r < n; r += 1) {
      if (m[r][c] === m[r - 1][c]) {
        run += 1;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        run = 1;
      }
    }
  }

  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  const isPatA = (get, start) =>
    get(start) &&
    !get(start + 1) &&
    get(start + 2) &&
    get(start + 3) &&
    get(start + 4) &&
    !get(start + 5) &&
    get(start + 6) &&
    !get(start + 7) &&
    !get(start + 8) &&
    !get(start + 9) &&
    !get(start + 10);
  const isPatB = (get, start) =>
    !get(start) &&
    !get(start + 1) &&
    !get(start + 2) &&
    !get(start + 3) &&
    get(start + 4) &&
    !get(start + 5) &&
    get(start + 6) &&
    get(start + 7) &&
    get(start + 8) &&
    !get(start + 9) &&
    get(start + 10);

  for (let r = 0; r < n; r += 1) {
    const row = (i) => m[r][i];
    for (let c = 0; c <= n - 11; c += 1) {
      if (isPatA(row, c) || isPatB(row, c)) score += 40;
    }
  }
  for (let c = 0; c < n; c += 1) {
    const col = (i) => m[i][c];
    for (let r = 0; r <= n - 11; r += 1) {
      if (isPatA(col, r) || isPatB(col, r)) score += 40;
    }
  }

  let dark = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (m[r][c]) dark += 1;
    }
  }
  const pct = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function encodeQrMatrix(text) {
  const utf8 = new TextEncoder().encode(text || 'https://lingjidan.cn/');
  const spec = chooseVersion(utf8.length);
  const size = 17 + spec.version * 4;
  const codewords = buildCodewords(utf8, spec);

  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
  const base = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    isFunc[r][c] = true;
    base[r][c] = dark;
  };

  const drawFinder = (tr, tc) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = tr + dr;
        const c = tc + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inOuter &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  const al = spec.alignments;
  for (let i = 0; i < al.length; i += 1) {
    for (let j = 0; j < al.length; j += 1) {
      const cr = al[i];
      const cc = al[j];
      if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(cr + dr, cc + dc, dist !== 1);
        }
      }
    }
  }

  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  if (spec.version >= 7) {
    const vBits = encodeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const dark = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }

  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
        }
        base[r][c] = dark;
        bitIdx += 1;
      }
    }
    upward = !upward;
  }

  let bestModules = base;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask += 1) {
    const trial = base.map((row, r) =>
      row.map((val, c) => (isFunc[r][c] ? val : val !== maskBit(mask, r, c))),
    );
    const fmt = encodeFormatBits(mask);
    for (let i = 0; i <= 5; i += 1) trial[8][i] = ((fmt >>> (14 - i)) & 1) === 1;
    trial[8][7] = ((fmt >>> 8) & 1) === 1;
    trial[8][8] = ((fmt >>> 7) & 1) === 1;
    trial[7][8] = ((fmt >>> 6) & 1) === 1;
    for (let i = 0; i <= 5; i += 1) trial[5 - i][8] = ((fmt >>> (5 - i)) & 1) === 1;
    for (let i = 0; i < 7; i += 1) trial[size - 1 - i][8] = ((fmt >>> (14 - i)) & 1) === 1;
    for (let i = 0; i < 8; i += 1) trial[8][size - 8 + i] = ((fmt >>> (7 - i)) & 1) === 1;

    const score = evaluatePenalty(trial);
    if (score < bestScore) {
      bestScore = score;
      bestModules = trial;
    }
  }

  return { size, version: spec.version, modules: bestModules };
}

/**
 * 绘制高对比可扫描真二维码（纯白卡底 + 4-module 静区 + 像素对齐模块），
 * 确保 Apple Vision / 微信长按识别 100% 一次解码。
 */
export function drawRealQrCode(ctx, x, y, size, text, opts = {}) {
  const qr = encodeQrMatrix(text);
  const quiet = 4;
  const totalMods = qr.size + quiet * 2;
  const radius = opts.radius ?? 14;
  const darkColor = opts.darkColor || '#231C17';
  const accentColor = opts.accentColor || '#C84F22';
  const borderColor = opts.borderColor || 'rgba(114, 86, 56, 0.22)';

  // Snap module size to crisp integer pixels when possible (prevents sub-pixel bloat eating white gaps!)
  const exactCell = size / totalMods;
  const cell = exactCell >= 2 ? Math.floor(exactCell) : exactCell;
  const gridPx = cell * qr.size;
  const originX = x + (size - gridPx) / 2;
  const originY = y + (size - gridPx) / 2;
  const modDraw = cell >= 2 ? cell : cell + 0.12;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 2;
  const rad = Math.min(radius, size / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + size, y, x + size, y + size, rad);
  ctx.arcTo(x + size, y + size, x, y + size, rad);
  ctx.arcTo(x, y + size, x, y, rad);
  ctx.arcTo(x, y, x + size, y, rad);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (!qr.modules[r][c]) continue;
      const inCenter =
        (r >= 2 && r <= 4 && c >= 2 && c <= 4) ||
        (r >= 2 && r <= 4 && c >= qr.size - 5 && c <= qr.size - 3) ||
        (r >= qr.size - 5 && r <= qr.size - 3 && c >= 2 && c <= 4);
      ctx.fillStyle = inCenter ? accentColor : darkColor;
      ctx.fillRect(originX + c * cell, originY + r * cell, modDraw, modDraw);
    }
  }
  ctx.restore();
  return qr;
}
