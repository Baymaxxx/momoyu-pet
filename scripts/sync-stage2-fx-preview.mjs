#!/usr/bin/env node
/**
 * Idempotent Stage 2 FX preview builder & asset synchronizer.
 * - Builds fx-stage2-preview.html into /tmp/momoyu-fx-stage2-preview-dist/ (0 external CDN)
 * - Syncs full stage2-fx-pack/ if fx-catalog.v1.json exists; otherwise builds a valid
 *   fx-catalog.v1.json from available stage2-fx-pack/assets/ + Stage 1 03-motion-audio-lab/ assets
 * - Verifies 0 external CDN links in preview HTML/JSON and prints bundle size summary
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const scratchRoot =
  process.env.FX_SCRATCH_ROOT ||
  '/Users/zhongshuai/Library/Application Support/orca/chat-scratch/momoyu-fx-upgrade-20261218';
const stage2PackDir = path.join(scratchRoot, 'stage2-fx-pack');
const stage1LabDir = path.join(scratchRoot, '03-motion-audio-lab');
const outDir = process.env.FX_PREVIEW_OUT_DIR || '/tmp/momoyu-fx-stage2-preview-dist';
const previewFxDir = path.join(outDir, 'fx-packs', 'v1');
const previewAssetsDir = path.join(previewFxDir, 'assets');

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function readWebpSize(filePath) {
  const data = fs.readFileSync(filePath);
  const tag = data.subarray(12, 16).toString('ascii');
  if (tag === 'VP8X') {
    const w = 1 + (data[24] | (data[25] << 8) | (data[26] << 16));
    const h = 1 + (data[27] | (data[28] << 8) | (data[29] << 16));
    return { w, h };
  }
  if (tag === 'VP8L') {
    const bits = data.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  return { w: 0, h: 0 };
}

function copyFileIfExists(src, dst) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  return true;
}

function dirSizeBytes(dir) {
  let total = 0;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) total += dirSizeBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

// 1) Build the standalone preview app with Vite
console.log(`[sync-stage2-fx-preview] Building preview into ${outDir} ...`);
execFileSync('npx', ['--no-install', 'vite', 'build', '--config', 'vite.fx-preview.config.ts'], {
  cwd: repoRoot,
  env: { ...process.env, FX_PREVIEW_OUT_DIR: outDir },
  stdio: 'inherit',
});

// Rename fx-stage2-preview.html -> index.html so http.server root serves directly
const builtHtml = path.join(outDir, 'fx-stage2-preview.html');
const indexHtml = path.join(outDir, 'index.html');
if (fs.existsSync(builtHtml)) {
  fs.renameSync(builtHtml, indexHtml);
}

fs.mkdirSync(previewAssetsDir, { recursive: true });

// 2) Sync either full stage2-fx-pack/ or hybrid Stage 2 partial + Stage 1 verified assets
const fullCatalogPath = path.join(stage2PackDir, 'fx-catalog.v1.json');
let mode = 'stage1-hybrid';

if (fs.existsSync(fullCatalogPath)) {
  mode = 'stage2-full';
  const rawCatalog = JSON.parse(fs.readFileSync(fullCatalogPath, 'utf8'));
  // Strip external CDN base URL in offline preview bundle so all assets load locally
  delete rawCatalog.baseUrl;
  if ('cdnBaseUrl' in rawCatalog) {
    rawCatalog.cdnBaseUrl = './';
  }
  // Enforce zero-felt, 2-gag (box_shove + pancake_drop) 2D unified catalog
  if (Array.isArray(rawCatalog.packs)) {
    rawCatalog.packs = rawCatalog.packs.filter((p) => p && p.style !== 'felt' && !String(p.packId || '').includes('felt'));
    rawCatalog.packCount = rawCatalog.packs.length;
  }
  if (Array.isArray(rawCatalog.audio)) {
    rawCatalog.audio = rawCatalog.audio.filter(
      (a) => a && !String(a.file || '').includes('felt') && !String(a.file || '').includes('dustball'),
    );
    rawCatalog.audioCount = rawCatalog.audio.length;
  }
  if (rawCatalog.comedyGags && typeof rawCatalog.comedyGags === 'object' && !Array.isArray(rawCatalog.comedyGags)) {
    const winnerDustoff = rawCatalog.comedyGags.dustball?.sprites?.winnerDustoff;
    delete rawCatalog.comedyGags.dustball;
    if (winnerDustoff) {
      if (rawCatalog.comedyGags.box_shove?.sprites && !rawCatalog.comedyGags.box_shove.sprites.winnerDustoff) {
        rawCatalog.comedyGags.box_shove.sprites.winnerDustoff = winnerDustoff;
      }
      if (rawCatalog.comedyGags.pancake_drop?.sprites && !rawCatalog.comedyGags.pancake_drop.sprites.winnerDustoff) {
        rawCatalog.comedyGags.pancake_drop.sprites.winnerDustoff = winnerDustoff;
      }
    }
    rawCatalog.comedyGagCount = Object.keys(rawCatalog.comedyGags).length;
  }
  fs.writeFileSync(path.join(previewFxDir, 'fx-catalog.v1.json'), JSON.stringify(rawCatalog, null, 2));
  fs.rmSync(previewAssetsDir, { recursive: true, force: true });
  fs.mkdirSync(previewAssetsDir, { recursive: true });
  const srcAssets = path.join(stage2PackDir, 'assets');
  if (fs.existsSync(srcAssets)) {
    for (const file of fs.readdirSync(srcAssets)) {
      if (
        file.includes('felt') ||
        file.includes('dustball') ||
        file.startsWith('gag-loser-flying-')
      ) {
        continue;
      }
      const src = path.join(srcAssets, file);
      if (fs.statSync(src).isFile()) {
        fs.copyFileSync(src, path.join(previewAssetsDir, file));
      }
    }
  }
} else {
  // Build deterministic fx-catalog.v1.json from verified Stage 2 partial + Stage 1 assets
  const copyBest = (targetName, candidates) => {
    const dst = path.join(previewAssetsDir, targetName);
    for (const c of candidates) {
      if (copyFileIfExists(c, dst)) {
        const size = targetName.endsWith('.webp') ? readWebpSize(dst) : { w: 0, h: 0 };
        return {
          rel: `assets/${targetName}`,
          bytes: fs.statSync(dst).size,
          sha256: sha256File(dst),
          w: size.w,
          h: size.h,
        };
      }
    }
    return null;
  };

  const sfx01 = copyBest('sfx_01_handover_standoff.mp3', [
    path.join(stage2PackDir, 'assets', 'sfx_01_handover_standoff.mp3'),
    path.join(stage1LabDir, 'audio', 'sfx_01_handover_standoff.mp3'),
  ]);
  const sfx02 = copyBest('sfx_02_visit_iced_coffee.mp3', [
    path.join(stage2PackDir, 'assets', 'sfx_02_visit_iced_coffee.mp3'),
    path.join(stage1LabDir, 'audio', 'sfx_02_visit_iced_coffee.mp3'),
  ]);
  const sfx03 = copyBest('sfx_03_visit_dried_fish.mp3', [
    path.join(stage2PackDir, 'assets', 'sfx_03_visit_dried_fish.mp3'),
    path.join(stage1LabDir, 'audio', 'sfx_03_visit_dried_fish.mp3'),
  ]);
  const sfx04 = copyBest('sfx_04_visit_paw_slap.mp3', [
    path.join(stage2PackDir, 'assets', 'sfx_04_visit_paw_slap.mp3'),
    path.join(stage1LabDir, 'audio', 'sfx_04_visit_paw_slap.mp3'),
  ]);

  const packs = [];

  const handoverFlat = copyBest('handover-flat-black-calico.atlas.webp', [
    path.join(stage2PackDir, 'assets', 'handover-flat-black-calico.atlas.webp'),
    path.join(stage1LabDir, 'video', 'vid01_handover_flat_transparent_atlas.webp'),
  ]);
  if (handoverFlat) {
    const cols = handoverFlat.w === 2044 ? 7 : 8;
    const rows = 7;
    const fw = handoverFlat.w > 0 ? Math.round(handoverFlat.w / cols) : 384;
    const fh = handoverFlat.h > 0 ? Math.round(handoverFlat.h / rows) : 226;
    packs.push({
      packId: 'handover-flat-black-calico',
      category: 'handover',
      style: 'flat',
      actors: ['black', 'calico'],
      atlasFile: handoverFlat.rel,
      frameWidth: fw,
      frameHeight: fh,
      cols,
      rows,
      frameCount: 49,
      fps: 12,
      zLayer: 'behind-kb',
      anchor: [0.5, 1.0],
      drawBox: { w: 720, h: Math.round((720 * fh) / fw), cx: 420, bottomY: 632 },
      sfxFile: sfx01?.rel ?? null,
      hitStopFrames: [18, 30],
      hitStopMs: 70,
      accessoryAnchors: {
        keyframes: [
          { frame: 0, headTop: [0.65, 0.28, -0.05, 0.86], face: [0.66, 0.43, -0.05, 0.86], neck: [0.65, 0.65, 0, 0.86] },
          { frame: 24, headTop: [0.55, 0.30, 0.08, 0.9], face: [0.56, 0.45, 0.08, 0.9], neck: [0.55, 0.66, 0.04, 0.9] },
          { frame: 48, headTop: [0.51, 0.28, 0, 0.92], face: [0.51, 0.43, 0, 0.92], neck: [0.51, 0.64, 0, 0.92] },
        ],
      },
      sha256: handoverFlat.sha256,
      bytes: handoverFlat.bytes,
      edgeSpillPct: 1.8,
    });
  }

  const visitFeltCoffee = copyBest('visit-felt-coffee-slap.atlas.webp', [
    path.join(stage2PackDir, 'assets', 'visit-felt-coffee-slap.atlas.webp'),
    path.join(stage1LabDir, 'video', 'vid02_visit_felt_transparent_atlas.webp'),
  ]);
  if (visitFeltCoffee) {
    const cols = visitFeltCoffee.w === 2044 ? 7 : 8;
    const rows = 7;
    const fw = visitFeltCoffee.w > 0 ? Math.round(visitFeltCoffee.w / cols) : 384;
    const fh = visitFeltCoffee.h > 0 ? Math.round(visitFeltCoffee.h / rows) : 260;
    packs.push({
      packId: 'visit-felt-coffee-slap',
      category: 'visit',
      style: 'felt',
      actors: ['calico', 'black'],
      atlasFile: visitFeltCoffee.rel,
      frameWidth: fw,
      frameHeight: fh,
      cols,
      rows,
      frameCount: 49,
      fps: 12,
      zLayer: 'front-kb',
      anchor: [0.5, 1.0],
      drawBox: { w: 680, h: Math.round((680 * fh) / fw), cx: 432, bottomY: 636 },
      sfxFile: sfx02?.rel ?? null,
      hitStopFrames: [26],
      hitStopMs: 85,
      sha256: visitFeltCoffee.sha256,
      bytes: visitFeltCoffee.bytes,
      edgeSpillPct: 1.07,
    });
  }

  const visitSlapBlack = copyBest('visit-slap-black.atlas.webp', [
    path.join(stage2PackDir, 'assets', 'visit-slap-black.atlas.webp'),
    path.join(stage1LabDir, 'gpt-seq', 'seedream_seq_black_slap_atlas.webp'),
  ]);
  if (visitSlapBlack) {
    packs.push({
      packId: 'visit-slap-black',
      category: 'visit',
      style: 'flat',
      actors: ['black'],
      atlasFile: visitSlapBlack.rel,
      frameWidth: 320,
      frameHeight: 320,
      cols: 4,
      rows: 2,
      frameCount: 8,
      fps: 10,
      zLayer: 'front-kb',
      anchor: [0.5, 1.0],
      drawBox: { w: 420, h: 420, cx: 520, bottomY: 628 },
      sfxFile: sfx04?.rel ?? null,
      hitStopFrames: [3],
      hitStopMs: 80,
      sha256: visitSlapBlack.sha256,
      bytes: visitSlapBlack.bytes,
      edgeSpillPct: 0.0,
    });
  }

  const visitSlapAlt = copyBest('visit-slap-white-base.atlas.webp', [
    path.join(stage2PackDir, 'assets', 'visit-slap-white-base.atlas.webp'),
    path.join(stage1LabDir, 'gpt-seq', 'gpt_seq_black_slap_atlas.webp'),
  ]);
  if (visitSlapAlt) {
    packs.push({
      packId: 'visit-slap-white-base',
      category: 'visit',
      style: 'universal',
      actors: ['white-base'],
      atlasFile: visitSlapAlt.rel,
      frameWidth: 320,
      frameHeight: 320,
      cols: 4,
      rows: 2,
      frameCount: 8,
      fps: 10,
      zLayer: 'front-kb',
      anchor: [0.5, 1.0],
      drawBox: { w: 420, h: 420, cx: 520, bottomY: 628 },
      sfxFile: sfx03?.rel ?? null,
      hitStopFrames: [3],
      hitStopMs: 70,
      sha256: visitSlapAlt.sha256,
      bytes: visitSlapAlt.bytes,
      edgeSpillPct: 0.0,
    });
  }

  const catalog = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    packs,
  };
  fs.writeFileSync(path.join(previewFxDir, 'fx-catalog.v1.json'), JSON.stringify(catalog, null, 2));
}

// 3) Verify 0 external CDN URLs in preview HTML & catalog
const htmlText = fs.readFileSync(indexHtml, 'utf8');
const catalogText = fs.readFileSync(path.join(previewFxDir, 'fx-catalog.v1.json'), 'utf8');
const hasExternalCdn =
  /https?:\/\/momoyu\.dianmm\.site\/fx-packs/i.test(htmlText) ||
  /https?:\/\/momoyu\.dianmm\.site\/fx-packs/i.test(catalogText);
if (hasExternalCdn) {
  throw new Error('Preview bundle contains external CDN reference!');
}

const totalKB = (dirSizeBytes(outDir) / 1024).toFixed(1);
const catalogParsed = JSON.parse(catalogText);
const syncedFiles = fs.existsSync(previewAssetsDir) ? fs.readdirSync(previewAssetsDir) : [];
const syncedMp3Count = syncedFiles.filter((f) => f.endsWith('.mp3')).length;
const syncedWebpCount = syncedFiles.filter((f) => f.endsWith('.webp')).length;
console.log(
  `[sync-stage2-fx-preview] DONE mode=${mode}, packs=${catalogParsed.packs.length}, audioCount=${catalogParsed.audioCount ?? syncedMp3Count}, webp=${syncedWebpCount}, mp3=${syncedMp3Count}, totalSize=${totalKB} KB, externalCDN=0`,
);
