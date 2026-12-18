import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Rename the built entry HTML from `competitor-v1-preview.html` to `index.html`
 * so the standalone preview bundle opens cleanly at any static HTTP root.
 */
function renameEntryToIndexHtml(): Plugin {
  return {
    name: 'momoyu-competitor-preview-index-html',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = bundle['competitor-v1-preview.html'];
      if (entry) {
        entry.fileName = 'index.html';
        delete bundle['competitor-v1-preview.html'];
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
    __MOMOYU_APP_VERSION__: JSON.stringify('0.6.5-hot.15-preview'),
    __MOMOYU_HOT_BUNDLE_VERSION__: JSON.stringify(''),
  },
  build: {
    outDir: '/tmp/momoyu-competitor-preview-dist',
    emptyOutDir: true,
    target: ['safari13', 'chrome90'],
    assetsInlineLimit: 0,
    rollupOptions: {
      input: path.resolve(__dirname, 'competitor-v1-preview.html'),
    },
  },
});
