import path from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  root: path.resolve(__dirname, 'momoyu-web'),
  publicDir: false,
  build: {
    outDir: path.resolve(__dirname, 'dist-landing'),
    emptyOutDir: true,
    target: ['safari14', 'chrome90'],
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'momoyu-web/index.html'),
        invite: path.resolve(__dirname, 'momoyu-web/invite/index.html'),
        privacy: path.resolve(__dirname, 'momoyu-web/privacy/index.html'),
      },
    },
  },
});
