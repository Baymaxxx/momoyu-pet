import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  publicDir: false,
  clearScreen: false,
  build: {
    outDir: process.env.FX_PREVIEW_OUT_DIR || '/tmp/momoyu-fx-stage2-preview-dist',
    emptyOutDir: true,
    target: ['safari13', 'chrome90'],
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'fx-stage2-preview.html'),
      },
    },
  },
});
