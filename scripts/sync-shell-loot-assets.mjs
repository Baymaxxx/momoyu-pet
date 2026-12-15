#!/usr/bin/env node
/**
 * Seedream 5.5 透明配饰池离线同步脚本。
 * 默认读取 /Users/zhongshuai/Documents/ChatGPT/zimt/momoyu-shell-loot-assets/（支持 --dir 覆盖）：
 * - 优先识别 manifest.json + webp-256/ 或 png-256/，亦支持直接扫描 raw/ 或根目录 .png；
 * - 校验 PNG 真透明通道（RGBA / Grayscale+Alpha / tRNS）或 WebP 合法性，必要时用本机 python3 Pillow 压缩为 256px 透明 WebP；
 * - 同步至仓库 public/shell-loot/ 与 src/assets/shell-loot/manifest.json；
 * - 目录尚未落盘时优雅提示并保留内置默认池。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const DEFAULT_ASSET_DIR = '/Users/zhongshuai/Documents/ChatGPT/zimt/momoyu-shell-loot-assets';
const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC_LOOT_DIR = path.join(REPO_ROOT, 'src', 'assets', 'shell-loot');
const PUBLIC_LOOT_DIR = path.join(REPO_ROOT, 'public', 'shell-loot');
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function inspectPngTransparency(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return { valid: false, reason: 'not-a-png' };
  }
  const ihdrType = buf.subarray(12, 16).toString('ascii');
  if (ihdrType !== 'IHDR') {
    return { valid: false, reason: 'missing-ihdr' };
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25]; // 4 = Grayscale+Alpha, 6 = RGBA

  let hasTrns = false;
  let offset = 8;
  while (offset + 8 <= buf.length) {
    const chunkLen = buf.readUInt32BE(offset);
    const chunkType = buf.subarray(offset + 4, offset + 8).toString('ascii');
    if (chunkType === 'tRNS') {
      hasTrns = true;
      break;
    }
    if (chunkType === 'IEND') break;
    offset += 12 + chunkLen;
  }

  const hasAlpha = colorType === 6 || colorType === 4 || hasTrns;
  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) {
    return { valid: false, reason: `invalid-dimensions:${width}x${height}`, width, height, colorType, hasAlpha };
  }
  if (!hasAlpha) {
    return { valid: false, reason: `no-alpha-channel(colorType=${colorType})`, width, height, colorType, hasAlpha };
  }
  return { valid: true, width, height, bitDepth, colorType, hasAlpha, bytes: buf.length };
}

export function inspectWebpAsset(filePath) {
  const buf = fs.readFileSync(filePath);
  if (
    buf.length < 16 ||
    buf.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    buf.subarray(8, 12).toString('ascii') !== 'WEBP'
  ) {
    return { valid: false, reason: 'not-a-webp' };
  }
  return { valid: true, hasAlpha: true, bytes: buf.length };
}

function slugifyFilename(fileName) {
  const stem = path.basename(fileName, path.extname(fileName));
  return stem
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'shell-item';
}

function inferRarityFromName(stem) {
  if (/^l\d+_|legend|crown|halo|plaque/i.test(stem)) return 'legendary';
  if (/^e\d+_|epic|seaglass|sunset|headset|lighthouse|heimi|huajuan|naigai/i.test(stem)) return 'epic';
  if (/^r\d+_|rare|beret|sunglass|bucket|straw|bubble_tea|swim_ring|visor|sleep_mask|earmuff/i.test(stem)) return 'rare';
  return 'common';
}

function inferSlotFromName(stem) {
  if (/crown|hat|beret|hairpin|headset|headphone|visor|sprout|clip|halo|earmuff|cap/i.test(stem)) return 'headTop';
  if (/glass|sunglass|monocle|cheek|bandaid|sleep_mask/i.test(stem)) return 'face';
  if (/collar|scarf|bow|neck|ribbon|swim_ring/i.test(stem)) return 'neck';
  if (/keycap/i.test(stem)) return 'keycap';
  if (/frame/i.test(stem)) return 'frame';
  return 'badge';
}

function tryConvertPngToWebp256(srcPng, dstWebp) {
  try {
    execFileSync(
      'python3',
      [
        '-c',
        `from PIL import Image; im=Image.open(${JSON.stringify(srcPng)}).convert('RGBA'); im.thumbnail((256,256), Image.Resampling.LANCZOS); im.save(${JSON.stringify(dstWebp)}, 'WEBP', quality=86, method=5)`,
      ],
      { stdio: 'ignore' },
    );
    return fs.existsSync(dstWebp);
  } catch {
    return false;
  }
}

function normalizeAnchor(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const scale = Number(raw.scale);
  const x = Number(raw.x ?? raw.offsetX ?? 0);
  const y = Number(raw.y ?? raw.offsetY ?? 0);
  const rotationDeg = Number(raw.rotationDeg ?? 0);
  if (!Number.isFinite(scale) || scale <= 0) return undefined;
  return {
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
    scale,
    rotationDeg: Number.isFinite(rotationDeg) ? rotationDeg : 0,
  };
}

export function syncShellLootAssets({
  sourceDir = DEFAULT_ASSET_DIR,
  srcLootDir = SRC_LOOT_DIR,
  publicLootDir = PUBLIC_LOOT_DIR,
  dryRun = false,
} = {}) {
  const manifestPath = path.join(srcLootDir, 'manifest.json');
  const existingManifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : { version: '1.0.0', updatedAt: new Date().toISOString().slice(0, 10), source: 'builtin-seedream55', items: [] };

  // 校验内置透明资产（兼容 png 与 webp）
  const builtinChecks = [];
  for (const item of existingManifest.items || []) {
    if (item.imageUrl && !/^https?:\/\//.test(item.imageUrl)) {
      const base = path.basename(item.imageUrl);
      const candidate = fs.existsSync(path.join(srcLootDir, base))
        ? path.join(srcLootDir, base)
        : path.join(publicLootDir, base);
      if (fs.existsSync(candidate)) {
        const check = base.endsWith('.webp') ? inspectWebpAsset(candidate) : inspectPngTransparency(candidate);
        builtinChecks.push({ file: base, ...check });
      }
    }
  }

  if (!fs.existsSync(sourceDir)) {
    return {
      status: 'fallback-builtin',
      sourceDir,
      message: `未检测到外部配饰目录（${sourceDir}），保持内置默认池（共 ${(existingManifest.items || []).length} 件，含 ${builtinChecks.filter((c) => c.valid).length} 张实测透明资产）。`,
      syncedCount: 0,
      rejected: [],
      totalItems: (existingManifest.items || []).length,
      builtinChecks,
    };
  }

  const externalManifestFile = path.join(sourceDir, 'manifest.json');
  const rejected = [];
  let syncedCount = 0;

  if (!dryRun) {
    fs.mkdirSync(srcLootDir, { recursive: true });
    fs.mkdirSync(publicLootDir, { recursive: true });
  }

  // 模式 A：外部目录带有完整设计总监 manifest.json（含 30 件全量透明配饰）
  if (fs.existsSync(externalManifestFile)) {
    let ext;
    try {
      ext = JSON.parse(fs.readFileSync(externalManifestFile, 'utf8'));
    } catch (err) {
      return {
        status: 'error',
        sourceDir,
        message: `外部 manifest.json 解析失败: ${err.message}`,
        syncedCount: 0,
        rejected: [],
        totalItems: (existingManifest.items || []).length,
        builtinChecks,
      };
    }

    const list = Array.isArray(ext) ? ext : Array.isArray(ext?.items) ? ext.items : [];
    const syncedItems = [];

    for (const entry of list) {
      if (!entry?.id || !entry?.name) continue;
      const webpRel = entry.files?.webp256;
      const png256Rel = entry.files?.png256;
      const rawRel = entry.files?.raw || entry.imageUrl;

      let outFileName = '';
      if (webpRel && fs.existsSync(path.join(sourceDir, webpRel))) {
        const srcFull = path.join(sourceDir, webpRel);
        const info = inspectWebpAsset(srcFull);
        if (!info.valid) {
          rejected.push({ file: webpRel, reason: info.reason });
          continue;
        }
        outFileName = path.basename(webpRel);
        if (!dryRun) {
          fs.copyFileSync(srcFull, path.join(publicLootDir, outFileName));
        }
        syncedCount += 1;
      } else if (png256Rel && fs.existsSync(path.join(sourceDir, png256Rel))) {
        const srcFull = path.join(sourceDir, png256Rel);
        const info = inspectPngTransparency(srcFull);
        if (!info.valid) {
          rejected.push({ file: png256Rel, reason: info.reason });
          continue;
        }
        outFileName = path.basename(png256Rel);
        if (!dryRun) {
          fs.copyFileSync(srcFull, path.join(publicLootDir, outFileName));
        }
        syncedCount += 1;
      } else if (rawRel && fs.existsSync(path.join(sourceDir, rawRel))) {
        const srcFull = path.join(sourceDir, rawRel);
        const info = inspectPngTransparency(srcFull);
        if (!info.valid) {
          rejected.push({ file: rawRel, reason: info.reason });
          continue;
        }
        const webpName = `${path.basename(rawRel, path.extname(rawRel))}.webp`;
        if (!dryRun && tryConvertPngToWebp256(srcFull, path.join(publicLootDir, webpName))) {
          outFileName = webpName;
        } else {
          outFileName = path.basename(rawRel);
          if (!dryRun) fs.copyFileSync(srcFull, path.join(publicLootDir, outFileName));
        }
        syncedCount += 1;
      } else {
        rejected.push({ file: entry.id, reason: 'missing-asset-file' });
        continue;
      }

      const anchor = normalizeAnchor(entry.anchor);
      syncedItems.push({
        id: entry.id,
        name: entry.name,
        subtitle: entry.subtitle || '海边贝壳透明配饰',
        rarity: entry.rarity || inferRarityFromName(entry.id),
        slot: entry.slot || inferSlotFromName(entry.id),
        ...(anchor ? { anchor } : {}),
        imageUrl: `/shell-loot/${outFileName}`,
        badgeText: (entry.badgeText || entry.name).slice(0, 12),
        accentHex: entry.accentHex || '#D49B35',
      });
    }

    if (syncedItems.length > 0) {
      const nextManifest = {
        version: ext.packId ? `2.0.0-${ext.packId}` : '2.0.0',
        updatedAt: ext.generatedAt || new Date().toISOString().slice(0, 10),
        source: 'seedream55-30pack-synced',
        items: syncedItems,
      };
      if (!dryRun) {
        const jsonText = JSON.stringify(nextManifest, null, 2) + '\n';
        fs.writeFileSync(path.join(srcLootDir, 'manifest.json'), jsonText, 'utf8');
        fs.writeFileSync(path.join(publicLootDir, 'manifest.json'), jsonText, 'utf8');
      }
      return {
        status: 'synced',
        sourceDir,
        message: `已从 ${sourceDir} 同步 ${syncedCount} 张真透明配饰图（全量 ${syncedItems.length} 件入池）${rejected.length ? `，跳过 ${rejected.length} 项` : ''}。`,
        syncedCount,
        rejected,
        totalItems: syncedItems.length,
        builtinChecks,
      };
    }
  }

  // 模式 B：无 manifest.json，扫描 raw/ 或根目录 PNG
  const scanDir = fs.existsSync(path.join(sourceDir, 'raw')) ? path.join(sourceDir, 'raw') : sourceDir;
  const byId = new Map();
  for (const item of existingManifest.items || []) {
    if (item?.id) byId.set(item.id, item);
  }

  const pngFiles = fs
    .readdirSync(scanDir)
    .filter((f) => f.toLowerCase().endsWith('.png'))
    .sort();

  for (const file of pngFiles) {
    const full = path.join(scanDir, file);
    const info = inspectPngTransparency(full);
    if (!info.valid) {
      rejected.push({ file, reason: info.reason });
      continue;
    }
    const id = slugifyFilename(file);
    const outFile = file;
    if (!dryRun) {
      fs.copyFileSync(full, path.join(srcLootDir, outFile));
      fs.copyFileSync(full, path.join(publicLootDir, outFile));
    }
    byId.set(id, {
      id,
      name: id,
      subtitle: '海边贝壳透明配饰（Seedream 5.5）',
      rarity: inferRarityFromName(file),
      slot: inferSlotFromName(file),
      imageUrl: `/shell-loot/${outFile}`,
      badgeText: id.slice(0, 10),
      accentHex: '#D49B35',
    });
    syncedCount += 1;
  }

  const nextManifest = {
    version: existingManifest.version || '1.0.0',
    updatedAt: new Date().toISOString().slice(0, 10),
    source: syncedCount > 0 ? 'seedream55-synced' : existingManifest.source || 'builtin-seedream55',
    items: Array.from(byId.values()),
  };

  if (!dryRun) {
    const jsonText = JSON.stringify(nextManifest, null, 2) + '\n';
    fs.writeFileSync(path.join(srcLootDir, 'manifest.json'), jsonText, 'utf8');
    fs.writeFileSync(path.join(publicLootDir, 'manifest.json'), jsonText, 'utf8');
  }

  return {
    status: 'synced',
    sourceDir,
    message: `已从 ${scanDir} 同步 ${syncedCount} 张真透明 PNG，当前配饰池共 ${nextManifest.items.length} 件${rejected.length ? `（跳过 ${rejected.length} 张非透明/异常图）` : ''}。`,
    syncedCount,
    rejected,
    totalItems: nextManifest.items.length,
    builtinChecks,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  let sourceDir = DEFAULT_ASSET_DIR;
  let dryRun = false;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--dir' && args[i + 1]) {
      sourceDir = path.resolve(args[i + 1]);
      i += 1;
    } else if (args[i] === '--dry-run' || args[i] === '--check') {
      dryRun = true;
    }
  }
  const res = syncShellLootAssets({ sourceDir, dryRun });
  console.log(res.message);
  if (res.rejected.length > 0) {
    console.warn('已跳过异常图片:', res.rejected);
  }
  if (res.status === 'error') process.exitCode = 1;
}
