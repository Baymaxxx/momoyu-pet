import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * 将独立预览入口 sysop-trash-preview.html 重命名为 index.html，
 * 使产物可直接部署到任意子路径（如 /p/momoyu-sysop-trash-preview/）。
 */
function renameEntryToIndexHtml(): Plugin {
  return {
    name: 'momoyu-sysop-trash-preview-index-html',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = bundle['sysop-trash-preview.html'];
      if (entry) {
        entry.fileName = 'index.html';
        delete bundle['sysop-trash-preview.html'];
        bundle['index.html'] = entry;
      }
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: false,
  clearScreen: false,
  plugins: [renameEntryToIndexHtml()],
  define: {
    __MOMOYU_APP_VERSION__: JSON.stringify('0.6.6-sysop-preview'),
    __MOMOYU_HOT_BUNDLE_VERSION__: JSON.stringify(''),
  },
  build: {
    outDir: path.resolve(__dirname, 'dist-sysop-preview'),
    emptyOutDir: true,
    target: ['safari14', 'chrome90'],
    assetsInlineLimit: 4096,
    rollupOptions: {
      input: path.resolve(__dirname, 'sysop-trash-preview.html'),
    },
  },
});
