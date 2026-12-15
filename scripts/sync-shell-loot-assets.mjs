#!/usr/bin/env node
/**
 * Seedream 5.5 透明配饰池离线同步脚本。
 * 默认读取 /Users/zhongshuai/Documents/ChatGPT/zimt/momoyu-shell-loot-assets/（支持 --dir 覆盖），
 * 校验 PNG 真透明通道（RGBA / Grayscale+Alpha / tRNS）与尺寸，并同步至仓库静态目录与 manifest.json。
 * 目录尚未落盘时优雅提示并保留内置默认池（含 2 张 Seedream 5.5 实测透明资产）。
 */
import fs from 'node:fs';
import path from 'node:path';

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

function slugifyFilename(fileName) {
  const stem = path.basename(fileName, path.extname(fileName));
  return stem
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'shell-item';
}

function inferRarityFromName(stem) {
  if (/legend|crown|badge|gold/i.test(stem)) return 'legendary';
  if (/epic|star|sunset|headphone|bow/i.test(stem)) return 'epic';
  if (/rare|beret|glass|bucket|keycap/i.test(stem)) return 'rare';
  return 'common';
}

function inferSlotFromName(stem) {
  if (/crown|hat|beret|hairpin|headphone/i.test(stem)) return 'headTop';
  if (/glass|sunglass|monocle/i.test(stem)) return 'face';
  if (/collar|scarf|bow|neck/i.test(stem)) return 'neck';
  if (/keycap/i.test(stem)) return 'keycap';
  if (/frame/i.test(stem)) return 'frame';
  return 'badge';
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

  // 校验内置透明资产
  const builtinChecks = [];
  for (const item of existingManifest.items || []) {
    if (item.imageUrl && !/^https?:\/\//.test(item.imageUrl)) {
      const candidate = path.join(srcLootDir, path.basename(item.imageUrl));
      if (fs.existsSync(candidate)) {
        builtinChecks.push({ file: path.basename(item.imageUrl), ...inspectPngTransparency(candidate) });
      }
    }
  }

  if (!fs.existsSync(sourceDir)) {
    return {
      status: 'fallback-builtin',
      sourceDir,
      message: `未检测到外部配饰目录（${sourceDir}），保持内置默认池（共 ${(existingManifest.items || []).length} 件，含 ${builtinChecks.filter((c) => c.valid).length} 张实测 Seedream 5.5 透明 PNG）。`,
      syncedCount: 0,
      rejected: [],
      totalItems: (existingManifest.items || []).length,
      builtinChecks,
    };
  }

  const byId = new Map();
  for (const item of existingManifest.items || []) {
    if (item?.id) byId.set(item.id, item);
  }

  const externalManifestFile = path.join(sourceDir, 'manifest.json');
  const externalMetaByFile = new Map();
  if (fs.existsSync(externalManifestFile)) {
    try {
      const ext = JSON.parse(fs.readFileSync(externalManifestFile, 'utf8'));
      const list = Array.isArray(ext) ? ext : Array.isArray(ext?.items) ? ext.items : [];
      for (const entry of list) {
        if (entry?.imageUrl) externalMetaByFile.set(path.basename(entry.imageUrl), entry);
        if (entry?.id && !entry?.imageUrl) byId.set(entry.id, entry);
      }
    } catch (err) {
      return {
        status: 'error',
        sourceDir,
        message: `外部 manifest.json 解析失败: ${err.message}`,
        syncedCount: 0,
        rejected: [],
        totalItems: byId.size,
        builtinChecks,
      };
    }
  }

  const pngFiles = fs
    .readdirSync(sourceDir)
    .filter((f) => f.toLowerCase().endsWith('.png'))
    .sort();

  const rejected = [];
  let syncedCount = 0;

  if (!dryRun) {
    fs.mkdirSync(srcLootDir, { recursive: true });
    fs.mkdirSync(publicLootDir, { recursive: true });
  }

  for (const file of pngFiles) {
    const full = path.join(sourceDir, file);
    const info = inspectPngTransparency(full);
    if (!info.valid) {
      rejected.push({ file, reason: info.reason });
      continue;
    }
    if (!dryRun) {
      fs.copyFileSync(full, path.join(srcLootDir, file));
      fs.copyFileSync(full, path.join(publicLootDir, file));
    }
    const meta = externalMetaByFile.get(file);
    const id = meta?.id || slugifyFilename(file);
    const rarity = meta?.rarity || inferRarityFromName(file);
    const slot = meta?.slot || inferSlotFromName(file);
    byId.set(id, {
      id,
      name: meta?.name || id,
      subtitle: meta?.subtitle || '海边贝壳透明配饰（Seedream 5.5）',
      rarity,
      slot,
      ...(meta?.anchor ? { anchor: meta.anchor } : {}),
      imageUrl: file,
      badgeText: meta?.badgeText || (meta?.name || id).slice(0, 8),
      accentHex: meta?.accentHex || '#D49B35',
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
    message: `已从 ${sourceDir} 同步 ${syncedCount} 张真透明 PNG，当前配饰池共 ${nextManifest.items.length} 件${rejected.length ? `（跳过 ${rejected.length} 张非透明/异常图）` : ''}。`,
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
