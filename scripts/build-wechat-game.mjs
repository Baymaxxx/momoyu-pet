#!/usr/bin/env node
/**
 * 将零 DOM 核心 src/play-merge-cat/core/ 打包为微信小游戏可直接 require 的单文件 CJS 模块，
 * 并同步复制黑米 / 花卷 / 奶盖现行官方三猫高清原图至 wechat-game/trio-avatars/。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const entry = path.join(repoRoot, 'src/play-merge-cat/core/index.ts');
const outDir = path.join(repoRoot, 'wechat-game/dist-core');
const assetsSrcDir = path.join(repoRoot, 'src/assets/trio-avatars');
const assetsOutDir = path.join(repoRoot, 'wechat-game/trio-avatars');

await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    sourcemap: false,
    minify: false,
    target: 'es2020',
    lib: {
      entry,
      name: 'MomoyuMergeCatCore',
      formats: ['cjs'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      output: {
        exports: 'named',
      },
    },
  },
});

fs.mkdirSync(assetsOutDir, { recursive: true });
for (const file of ['black.webp', 'calico.webp', 'ragdoll.webp']) {
  const src = path.join(assetsSrcDir, file);
  const dst = path.join(assetsOutDir, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing cat asset: ${src}`);
  }
  fs.copyFileSync(src, dst);
}

const bundleSize = fs.statSync(path.join(outDir, 'index.js')).size;
console.log(
  `[build-wechat-game] Built wechat-game/dist-core/index.js (${(bundleSize / 1024).toFixed(1)} KiB) + 3 cat sprites.`,
);
