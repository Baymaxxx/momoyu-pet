import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  analyzeCatPhotoElement,
  analyzeCatPixels,
  buildDemoCatPixels,
  CAT_WORK_TITLES,
  DEMO_CAT_PRESETS,
  packRecipeSpots,
  unpackRecipeSpots,
} from '../src/catPhotoAnalyzer.ts';
import {
  computeStudioHeadWidth,
  getDefaultJawSquarenessForFaceShape,
} from '../src/catSkins.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function createBuffer(size, bg) {
  const buf = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = bg[0];
    buf[i + 1] = bg[1];
    buf[i + 2] = bg[2];
    buf[i + 3] = 255;
  }
  return buf;
}

function paintEllipse(buf, size, cx, cy, rx, ry, rgb, alpha = 1) {
  const x0 = Math.max(0, Math.floor((cx - rx) * size));
  const x1 = Math.min(size - 1, Math.ceil((cx + rx) * size));
  const y0 = Math.max(0, Math.floor((cy - ry) * size));
  const y1 = Math.min(size - 1, Math.ceil((cy + ry) * size));
  for (let y = y0; y <= y1; y += 1) {
    const ny = (y + 0.5) / size;
    const dy = (ny - cy) / ry;
    for (let x = x0; x <= x1; x += 1) {
      const nx = (x + 0.5) / size;
      const dx = (nx - cx) / rx;
      if (dx * dx + dy * dy > 1) continue;
      const i = (y * size + x) * 4;
      buf[i] = Math.round(buf[i] * (1 - alpha) + rgb[0] * alpha);
      buf[i + 1] = Math.round(buf[i + 1] * (1 - alpha) + rgb[1] * alpha);
      buf[i + 2] = Math.round(buf[i + 2] * (1 - alpha) + rgb[2] * alpha);
      buf[i + 3] = 255;
    }
  }
}

function paintEye(buf, size, cx, cy, iris) {
  paintEllipse(buf, size, cx, cy, 0.052, 0.048, [34, 30, 30]);
  paintEllipse(buf, size, cx, cy, 0.045, 0.042, iris);
  paintEllipse(buf, size, cx, cy, 0.015, 0.028, [16, 16, 18]);
}

function hexLuminance(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  assert.ok(m, `Expected #rrggbb hex, got ${hex}`);
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

test('built-in 3 offline demo cat presets recognize accurately (tabby/calico/tuxedo-hetero)', () => {
  assert.equal(DEMO_CAT_PRESETS.length, 3);

  const orange = buildDemoCatPixels('orange-chonk', 128);
  const resOrange = analyzeCatPixels(orange.rgba, orange.width, orange.height);
  assert.equal(resOrange.pattern, 'tabby');
  assert.ok(resOrange.skin.stripeColor, 'tabby must infer stripeColor');
  assert.ok(
    hexLuminance(resOrange.skin.stripeColor) < hexLuminance(resOrange.skin.furColor),
    'tabby stripeColor must be darker than base furColor',
  );
  assert.equal(resOrange.skin.tailStripes, true);
  assert.equal(resOrange.heterochromia, false);
  assert.equal(resOrange.skin.faceShape, 'wide');
  assert.equal(
    resOrange.skin.headWidth,
    computeStudioHeadWidth(resOrange.skin.faceShape, resOrange.skin.bodyChubbiness),
  );
  assert.equal(
    resOrange.skin.jawSquareness,
    getDefaultJawSquarenessForFaceShape(resOrange.skin.faceShape),
  );

  const calico = buildDemoCatPixels('calico-lady', 128);
  const resCalico = analyzeCatPixels(calico.rgba, calico.width, calico.height);
  assert.equal(resCalico.pattern, 'calico');
  assert.equal(resCalico.heterochromia, false);
  assert.match(resCalico.coatLabel, /三花/);
  assert.ok(resCalico.skin.maskColor && resCalico.skin.calicoPatchColor);
  assert.ok(Array.isArray(resCalico.skin.spots) && resCalico.skin.spots.length >= 1 && resCalico.skin.spots.length <= 3);
  for (const sp of resCalico.skin.spots) {
    assert.ok(sp.part === 'head' || sp.part === 'body');
    assert.ok(sp.x >= -0.7 && sp.x <= 0.7 && sp.y >= -0.7 && sp.y <= 0.7);
    assert.ok(sp.rx >= 4 && sp.rx <= 24 && sp.ry >= 4 && sp.ry <= 24);
  }

  const tux = buildDemoCatPixels('tuxedo-hetero', 128);
  const resTux = analyzeCatPixels(tux.rgba, tux.width, tux.height);
  assert.equal(resTux.pattern, 'tuxedo');
  assert.equal(resTux.heterochromia, true);
  assert.match(resTux.coatLabel, /奶牛礼服/);
  assert.match(resTux.coatLabel, /异瞳/);
  assert.notEqual(
    resTux.skin.eyeColorTop.toLowerCase(),
    (resTux.skin.rightEyeColorTop || '').toLowerCase(),
  );
  assert.ok(CAT_WORK_TITLES.includes(resTux.jobTitle));
});

test('synthetic siamese, bicolor, shaded, solid black & heterochromia recognition', () => {
  const size = 128;

  // 1) Siamese: dark face center + bright cream cheeks & chest + blue eyes
  {
    const buf = createBuffer(size, [196, 214, 224]);
    paintEllipse(buf, size, 0.50, 0.52, 0.34, 0.35, [242, 232, 214]);
    paintEllipse(buf, size, 0.50, 0.54, 0.16, 0.13, [78, 58, 46]);
    paintEye(buf, size, 0.36, 0.45, [62, 148, 240]);
    paintEye(buf, size, 0.64, 0.45, [62, 148, 240]);
    const res = analyzeCatPixels(buf, size, size);
    assert.equal(res.pattern, 'siamese', `Expected siamese, got ${res.pattern}`);
    assert.equal(res.heterochromia, false);
    assert.ok(res.skin.maskColor && hexLuminance(res.skin.maskColor) < hexLuminance(res.skin.furColor));
  }

  // 2) Bicolor: warm orange upper half + white lower cheeks/chin
  {
    const buf = createBuffer(size, [190, 212, 206]);
    paintEllipse(buf, size, 0.50, 0.52, 0.34, 0.34, [250, 246, 238]);
    paintEllipse(buf, size, 0.50, 0.32, 0.31, 0.16, [226, 142, 68]);
    paintEye(buf, size, 0.36, 0.46, [228, 160, 44]);
    paintEye(buf, size, 0.64, 0.46, [228, 160, 44]);
    const res = analyzeCatPixels(buf, size, size);
    assert.equal(res.pattern, 'bicolor', `Expected bicolor, got ${res.pattern}`);
    assert.ok(res.skin.maskColor);
  }

  // 3) Shaded: soft golden top fading gently to creamy chin (no harsh contrast or stripes)
  {
    const buf = createBuffer(size, [186, 204, 216]);
    for (let y = 0; y < size; y += 1) {
      const ny = (y + 0.5) / size;
      const t = Math.max(0, Math.min(1, (ny - 0.18) / 0.66));
      const r = Math.round(186 + t * 58);
      const g = Math.round(148 + t * 84);
      const b = Math.round(92 + t * 116);
      for (let x = 0; x < size; x += 1) {
        const nx = (x + 0.5) / size;
        const dx = (nx - 0.5) / 0.34;
        const dy = (ny - 0.52) / 0.34;
        if (dx * dx + dy * dy <= 1) {
          const idx = (y * size + x) * 4;
          buf[idx] = r;
          buf[idx + 1] = g;
          buf[idx + 2] = b;
        }
      }
    }
    paintEye(buf, size, 0.36, 0.46, [72, 178, 152]);
    paintEye(buf, size, 0.64, 0.46, [72, 178, 152]);
    const res = analyzeCatPixels(buf, size, size);
    assert.equal(res.pattern, 'shaded', `Expected shaded, got ${res.pattern}`);
    assert.match(res.coatLabel, /渐层/);
  }

  // 4) Solid pure black cat with emerald eyes (must not filter dark fur as noise)
  {
    const buf = createBuffer(size, [215, 224, 232]);
    paintEllipse(buf, size, 0.50, 0.52, 0.34, 0.34, [24, 22, 23]);
    paintEye(buf, size, 0.36, 0.46, [118, 198, 62]);
    paintEye(buf, size, 0.64, 0.46, [118, 198, 62]);
    const res = analyzeCatPixels(buf, size, size);
    assert.equal(res.pattern, 'solid', `Expected solid, got ${res.pattern}`);
    assert.ok(hexLuminance(res.skin.furColor) < 0.25, `Expected dark furColor, got ${res.skin.furColor}`);
    assert.equal(res.heterochromia, false);
    assert.match(res.coatLabel, /黑/);
  }

  // 5) Fox / Oval face shape contour alignment with computeStudioHeadWidth
  {
    const buf = createBuffer(size, [202, 220, 214]);
    paintEllipse(buf, size, 0.50, 0.52, 0.24, 0.36, [132, 142, 156]);
    paintEye(buf, size, 0.38, 0.46, [232, 162, 52]);
    paintEye(buf, size, 0.62, 0.46, [232, 162, 52]);
    const res = analyzeCatPixels(buf, size, size);
    assert.ok(res.skin.faceShape === 'oval' || res.skin.faceShape === 'fox');
    assert.equal(
      res.skin.headWidth,
      computeStudioHeadWidth(res.skin.faceShape, res.skin.bodyChubbiness),
    );
    assert.equal(
      res.skin.jawSquareness,
      getDefaultJawSquarenessForFaceShape(res.skin.faceShape),
    );
  }
});

test('storybook vs faithful dual palette styles and browser HTMLImageElement entry point', () => {
  // High-saturation pure orange fur to verify storybook softens saturation while faithful stays vivid
  const size = 96;
  const buf = createBuffer(size, [205, 224, 230]);
  paintEllipse(buf, size, 0.50, 0.52, 0.35, 0.34, [252, 118, 12]);
  paintEye(buf, size, 0.36, 0.46, [52, 152, 240]);
  paintEye(buf, size, 0.64, 0.46, [238, 174, 34]);

  const resStory = analyzeCatPixels(buf, size, size, { style: 'storybook' });
  const resFaith = analyzeCatPixels(buf, size, size, { style: 'faithful' });

  assert.equal(resStory.style, 'storybook');
  assert.equal(resFaith.style, 'faithful');
  assert.equal(resStory.heterochromia, true);
  assert.notEqual(resStory.storybookSkin.furColor, resStory.faithfulSkin.furColor);
  assert.equal(resStory.skin.furColor, resStory.storybookSkin.furColor);
  assert.equal(resFaith.skin.furColor, resFaith.faithfulSkin.furColor);

  // Verify analyzeCatPhotoElement works using standard <canvas> (no OffscreenCanvas/createImageBitmap)
  const prevDoc = globalThis.document;
  try {
    let drawnArgs = null;
    globalThis.document = {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        return {
          width: 0,
          height: 0,
          getContext(kind) {
            assert.equal(kind, '2d');
            return {
              clearRect() {},
              drawImage(...args) {
                drawnArgs = args;
              },
              getImageData(_x, _y, w, h) {
                const demo = buildDemoCatPixels('tuxedo-hetero', w);
                return { width: w, height: h, data: demo.rgba };
              },
            };
          },
        };
      },
    };
    const fakeImg = { naturalWidth: 640, naturalHeight: 480, width: 640, height: 480 };
    const elemRes = analyzeCatPhotoElement(fakeImg, { zoom: 1.35, offsetY: -0.05 });
    assert.ok(drawnArgs && drawnArgs.length === 9);
    assert.equal(elemRes.pattern, 'tuxedo');
    assert.equal(elemRes.heterochromia, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('recipe spots packing & backward-compatible MOMOYU-CAT round-trip', () => {
  const rawSpots = [
    { part: 'head', x: -0.34567, y: -0.45678, rx: 14.333, ry: 10.666, rotation: -0.219, color: '#e68c44', opacity: 0.777 },
    { part: 'body', x: 0.3333, y: 0.4444, rx: 16, ry: 12, color: '#3c3634', opacity: 0.74 },
    { part: 'head', x: 0.412, y: 0.123, rx: 12, ry: 9, color: '#3c3634' },
    { part: 'leftArm', x: 0.1, y: 0.2, rx: 8, ry: 8, color: '#222222' },
    { part: 'rightArm', x: -0.1, y: 0.2, rx: 8, ry: 8, color: '#222222' },
    { part: 'head', x: 0.0, y: -0.5, rx: 9, ry: 7, color: '#faf5ec' },
    { part: 'head', x: 0.2, y: 0.2, rx: 9, ry: 7, color: '#111111' }, // 7th must be truncated
    { part: 'tail', x: 0, y: 0, rx: 10, ry: 10, color: '#000000' }, // invalid part ignored
    { part: 'head', x: 0, y: 0, rx: 10, ry: 10, color: 'not-a-hex' }, // invalid color ignored
  ];

  const packed = packRecipeSpots(rawSpots);
  assert.equal(packed.length, 6, 'spots must cap at 6 items');
  assert.equal(packed[0].x, -0.35);
  assert.equal(packed[0].y, -0.46);
  assert.equal(packed[0].rx, 14.33);
  assert.equal(packed[0].ry, 10.67);
  assert.equal(packed[0].rotation, -0.22);
  assert.equal(packed[0].opacity, 0.78);

  // Full JSON -> Base64URL round-trip matching catStudioMain.ts recipe codec
  const encodePayload = (obj) => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return `MOMOYU-CAT-${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
  };
  const decodePayload = (code) => {
    let b64 = code.slice('MOMOYU-CAT-'.length).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  };

  const withSpotsCode = encodePayload({
    v: 1,
    n: '三花小主',
    s: { furColor: '#faf5ec', pattern: 'calico', spots: packed },
    a: {},
    c: 'none',
  });
  const decodedNew = decodePayload(withSpotsCode);
  assert.deepEqual(unpackRecipeSpots(decodedNew.s.spots), packed);

  // Legacy recipe without `spots` key decodes cleanly to empty array
  const legacyCode = encodePayload({
    v: 1,
    n: '老版橘猫',
    s: { furColor: '#eba053', pattern: 'tabby' },
    a: {},
    c: 'red',
  });
  const decodedLegacy = decodePayload(legacyCode);
  assert.deepEqual(unpackRecipeSpots(decodedLegacy.s.spots), []);
});

test('static audit: Safari 13-15 compatibility, CSS seaside scoping, stageDeltaH=0, and zero geek jargon', () => {
  const analyzerSrc = fs.readFileSync(path.join(repoRoot, 'src/catPhotoAnalyzer.ts'), 'utf8');
  const studioTsSrc = fs.readFileSync(path.join(repoRoot, 'src/catStudioMain.ts'), 'utf8');
  const studioHtmlSrc = fs.readFileSync(path.join(repoRoot, 'cat-studio.html'), 'utf8');
  const studioCssSrc = fs.readFileSync(path.join(repoRoot, 'src/catStudio.css'), 'utf8');

  // 1) Zero Safari 13-15 incompatible APIs in photo studio files
  const forbiddenApis = [
    ['Object.hasOwn', /\bObject\.hasOwn\b/],
    ['.at(', /\.at\s*\(/],
    ['.findLast', /\.findLast(Index)?\s*\(/],
    ['toSorted/toReversed/toSpliced', /\.(toSorted|toReversed|toSpliced)\s*\(/],
    ['String.replaceAll', /\.replaceAll\s*\(/],
    ['structuredClone', /\bstructuredClone\b/],
    ['crypto.randomUUID', /\.randomUUID\b/],
    ['OffscreenCanvas', /\bOffscreenCanvas\b/],
    ['createImageBitmap', /\bcreateImageBitmap\b/],
    ['ctx.roundRect', /\.roundRect\s*\(/],
    ['RegExp lookbehind', /\(\?<[=!]/],
  ];

  const violations = [];
  for (const [rel, src] of [
    ['src/catPhotoAnalyzer.ts', analyzerSrc],
    ['src/catStudioMain.ts', studioTsSrc],
  ]) {
    const lines = src.split(/\r?\n/);
    for (const [label, re] of forbiddenApis) {
      lines.forEach((line, idx) => {
        if (re.test(line)) {
          violations.push(`${rel}:${idx + 1} uses unsupported API [${label}]: ${line.trim()}`);
        }
      });
    }
  }
  assert.deepEqual(violations, []);

  // 2) catStudioMain.ts wires spots recipe, ?tab=photo, arcTo badge export & computeStudioHeadWidth
  assert.match(studioTsSrc, /packRecipeSpots/);
  assert.match(studioTsSrc, /unpackRecipeSpots/);
  assert.match(studioTsSrc, /qTabRaw === 'photo'/);
  assert.match(studioTsSrc, /ctx\.arcTo\(/);
  assert.match(studioTsSrc, /主子上桌打工证 · 摸摸鱼/);
  assert.match(studioTsSrc, /copyOrDownloadPoster/);
  assert.match(studioTsSrc, /drawRealQrCode/);

  // 3) cat-studio.html contains photo CTA, offline trust copy, 3 demos, and zero geek jargon
  assert.match(studioHtmlSrc, /id="st-btn-photo"/);
  assert.match(studioHtmlSrc, /id="st-photo-box"/);
  assert.match(studioHtmlSrc, /本机离线识别，照片绝不上传/);
  assert.match(studioHtmlSrc, /data-demo-cat="orange-chonk"/);
  assert.match(studioHtmlSrc, /data-demo-cat="calico-lady"/);
  assert.match(studioHtmlSrc, /data-demo-cat="tuxedo-hetero"/);

  const visibleHtml = studioHtmlSrc.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
  for (const geekWord of ['Canvas', 'K-means', 'HSL', 'localStorage', '热更', 'OTA', 'Ed25519', 'SHA-256', 'JSON', 'Base64']) {
    assert.equal(
      visibleHtml.includes(geekWord),
      false,
      `cat-studio.html visible UI text must not contain geek jargon "${geekWord}"`,
    );
  }

  // 4) catStudio.css: floating .st-photo-box (stageDeltaH = 0) & strict seaside scoping + no #ffcf45 with white text
  assert.match(studioCssSrc, /\.st-photo-box\s*\{[^}]*position:\s*absolute;/);

  const marker = 'Momoyu Official Website Theme: "海边工位" (seaside)';
  const idx = studioCssSrc.indexOf(marker);
  assert.ok(idx > 0);
  const beforeSeaside = studioCssSrc.slice(0, idx);
  assert.match(beforeSeaside, /\.st-photo-cta\s*\{/);
  assert.match(beforeSeaside, /\.st-photo-box\s*\{/);

  const commentEnd = studioCssSrc.indexOf('*/', idx);
  const seasideSection = studioCssSrc.slice(commentEnd + 2).replace(/\/\*[\s\S]*?\*\//g, '');
  const ruleRegex = /([^{}@]+)\{([^{}]+)\}/g;
  let m;
  while ((m = ruleRegex.exec(seasideSection)) !== null) {
    const selector = m[1].trim();
    const body = m[2];
    if (/^(from|to|\d+%)$/.test(selector)) continue;
    const selectors = selector.split(',').map((s) => s.trim()).filter(Boolean);
    for (const s of selectors) {
      assert.ok(
        s.startsWith(':root[data-momoyu-theme="seaside"]'),
        `catStudio.css seaside rule must start with :root[data-momoyu-theme="seaside"], got "${s}"`,
      );
    }
    if (/background(?:-color)?:\s*(?:#ffcf45|var\(--sea-gold\))/i.test(body)) {
      assert.equal(
        /(?:^|;)\s*color:\s*(?:#fff(?:fff)?|white)\b/i.test(body),
        false,
        `catStudio.css seaside gold rule "${selector}" must never use white text`,
      );
    }
  }
});
