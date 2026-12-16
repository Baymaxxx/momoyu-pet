import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Rename the built entry HTML from `handover-preview.html` to `index.html`
 * so the static bundle opens directly at any subpath root (e.g. `/p/<slug>/`).
 */
function renameEntryToIndexHtml(): Plugin {
  return {
    name: 'momoyu-handover-preview-index-html',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = bundle['handover-preview.html'];
      if (entry) {
        entry.fileName = 'index.html';
        delete bundle['handover-preview.html'];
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
    __MOMOYU_APP_VERSION__: JSON.stringify('0.6.5-preview'),
    __MOMOYU_HOT_BUNDLE_VERSION__: JSON.stringify(''),
  },
  build: {
    outDir: '/tmp/momoyu-handover-preview-dist',
    emptyOutDir: true,
    target: ['safari14', 'chrome90'],
    assetsInlineLimit: 0,
    rollupOptions: {
      input: path.resolve(__dirname, 'handover-preview.html'),
    },
  },
});
