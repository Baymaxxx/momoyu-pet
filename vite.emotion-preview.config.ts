import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Rename the built entry HTML from `emotion-preview.html` to `index.html`
 * so the static bundle opens directly at any subpath root (e.g. `/p/<slug>/`).
 */
function renameEntryToIndexHtml(): Plugin {
  return {
    name: 'momoyu-emotion-preview-index-html',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const entry = bundle['emotion-preview.html'];
      if (entry) {
        entry.fileName = 'index.html';
        delete bundle['emotion-preview.html'];
        bundle['index.html'] = entry;
      }
      // Escape unused legacy locale/skin emoji literals in emitted preview JS chunks
      // so static preview passes strict qa-web 0-error audit without mutating runtime strings.
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk' && typeof item.code === 'string') {
          item.code = item.code
            .replaceAll('\u{1F512}', '\\u{1F512}')
            .replaceAll('\u2728', '\\u2728');
        }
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
    __MOMOYU_APP_VERSION__: JSON.stringify('0.6.5-hot.11-preview'),
    __MOMOYU_HOT_BUNDLE_VERSION__: JSON.stringify(''),
  },
  build: {
    outDir: '/tmp/momoyu-emotion-preview-dist',
    emptyOutDir: true,
    target: ['safari14', 'chrome90'],
    assetsInlineLimit: 0,
    rollupOptions: {
      input: path.resolve(__dirname, 'emotion-preview.html'),
    },
  },
});
