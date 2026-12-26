#!/usr/bin/env node
/**
 * Builds the bundled macOS MomoyuPurrsor helper binary from src-tauri/native/purrsor
 * into src-tauri/binaries/MomoyuPurrsor-<rust-triple> for Tauri externalBin bundling.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const purrsorDir = path.join(root, 'src-tauri', 'native', 'purrsor');
const outDir = path.join(root, 'src-tauri', 'binaries');

if (process.platform !== 'darwin') {
  console.log('[build-macos-purrsor] Non-macOS host, skipping.');
  process.exit(0);
}

const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const universal = args.has('--universal');

const targets = universal
  ? [
      { rust: 'aarch64-apple-darwin', swift: 'arm64-apple-macosx14.0', arch: 'arm64' },
      { rust: 'x86_64-apple-darwin', swift: 'x86_64-apple-macosx14.0', arch: 'x86_64' },
    ]
  : [
      process.arch === 'x64'
        ? { rust: 'x86_64-apple-darwin', swift: 'x86_64-apple-macosx14.0', arch: 'x86_64' }
        : { rust: 'aarch64-apple-darwin', swift: 'arm64-apple-macosx14.0', arch: 'arm64' },
    ];

function newestMtimeMs(dir) {
  let latest = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.build' || entry.name === '.DS_Store') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, newestMtimeMs(full));
    } else {
      latest = Math.max(latest, fs.statSync(full).mtimeMs);
    }
  }
  return latest;
}

const srcMtime = Math.max(
  newestMtimeMs(path.join(purrsorDir, 'Sources')),
  fs.statSync(path.join(purrsorDir, 'Package.swift')).mtimeMs,
  fs.statSync(path.join(purrsorDir, 'VERSION')).mtimeMs,
);

fs.mkdirSync(outDir, { recursive: true });

for (const target of targets) {
  const dest = path.join(outDir, `MomoyuPurrsor-${target.rust}`);
  if (!force && fs.existsSync(dest) && fs.statSync(dest).mtimeMs >= srcMtime) {
    console.log(`[build-macos-purrsor] Up to date: ${path.relative(root, dest)}`);
    continue;
  }
  const scratch = `.build/release-${target.arch}`;
  console.log(`[build-macos-purrsor] Building ${target.swift} -> ${path.relative(root, dest)}`);
  execFileSync(
    'swift',
    ['build', '-c', 'release', '--product', 'Purrsor', '--triple', target.swift, '--scratch-path', scratch],
    { cwd: purrsorDir, stdio: 'inherit' },
  );
  const binDir = execFileSync(
    'swift',
    ['build', '-c', 'release', '--product', 'Purrsor', '--triple', target.swift, '--scratch-path', scratch, '--show-bin-path'],
    { cwd: purrsorDir, encoding: 'utf8' },
  ).trim();
  const built = path.join(binDir, 'Purrsor');
  fs.copyFileSync(built, dest);
  fs.chmodSync(dest, 0o755);
  console.log(`[build-macos-purrsor] Staged ${path.relative(root, dest)}`);
}

const armBin = path.join(outDir, 'MomoyuPurrsor-aarch64-apple-darwin');
const x64Bin = path.join(outDir, 'MomoyuPurrsor-x86_64-apple-darwin');
if (fs.existsSync(armBin) && fs.existsSync(x64Bin)) {
  const uniBin = path.join(outDir, 'MomoyuPurrsor-universal-apple-darwin');
  const newestArch = Math.max(fs.statSync(armBin).mtimeMs, fs.statSync(x64Bin).mtimeMs);
  if (force || !fs.existsSync(uniBin) || fs.statSync(uniBin).mtimeMs < newestArch) {
    execFileSync('lipo', ['-create', armBin, x64Bin, '-output', uniBin], { stdio: 'inherit' });
    fs.chmodSync(uniBin, 0o755);
    console.log(`[build-macos-purrsor] Merged universal ${path.relative(root, uniBin)}`);
  }
}
