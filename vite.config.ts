import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, normalizePath, type Plugin } from 'vite';

const pkgJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'),
) as { version?: string };
const appVersion = String(pkgJson.version || '0.6.5').trim();
const hotBundleVersion = String(process.env.MOMOYU_HOT_BUNDLE_VERSION || '').trim();

// Both prebuilt entry points embed the same classic worker as a string.
// Deduplicate only a byte-identical literal. Standalone Layer C stays intact.
function shareImageWorker(): Plugin {
  const entries = ['plugins-src/cat-image-studio/index.js', 'src/tools/imageEngine.bundle.js']
    .map(file => normalizePath(path.resolve(__dirname, file)));
  const shared = '\0momoyu-image-worker';
  let literal = '';
  return {
    name: 'momoyu-share-image-worker',
    apply: 'build',
    enforce: 'pre',
    resolveId(id) { if (id === shared) return shared; },
    load(id) { if (id === shared) return 'export default ' + literal; },
    transform(code, id) {
      if (!entries.includes(normalizePath(id))) return;
      for (const node of this.parse(code).body) {
        if (node.type !== 'VariableDeclaration') continue;
        for (const {init} of node.declarations) {
          if (init?.type !== 'Literal' || typeof init.value !== 'string' ||
              init.value.length < 50000 || !init.value.includes('webp_enc.wasm')) continue;
          const source = code.slice(init.start, init.end);
          if (literal && source !== literal) return;
          literal = source;
          return 'import workerText from ' + JSON.stringify(shared) + ';' +
            code.slice(0, init.start) + 'workerText' + code.slice(init.end);
        }
      }
    },
  };
}

export default defineConfig({
  clearScreen: false,
  plugins: [shareImageWorker(), {
    // The standalone OTA plugin still needs its sibling WASM. Only the bundled
    // desktop module can share dropzoneHost's public copy, and only if identical.
    name: 'momoyu-share-webp-encoder',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (normalizePath(id) === normalizePath(path.resolve(__dirname, 'plugins-src/paper-pdf-workshop/index.js'))) {
        // This resolves a directory at runtime in Layer C. Vite otherwise
        // treats "./" as the index.js asset and emits a second 515 kB copy.
        return code.replace(/new URL\((['"])\.\/\1,\s*import\.meta\.url\)/g,
          'new URL(/* @vite-ignore */ "./", import.meta.url)');
      }
      const dir = path.resolve(__dirname, 'plugins-src/cat-image-studio');
      if (normalizePath(id) !== normalizePath(path.join(dir, 'index.js'))) return;
      const shared = '/plugins/cat-image-studio/webp_enc.wasm';
      const asset = fs.readFileSync(path.join(__dirname, 'public', shared));
      if (!asset.equals(fs.readFileSync(path.join(dir, 'webp_enc.wasm')))) return;
      return code.replace(/new URL\((['"])\.\/webp_enc\.wasm\1,\s*import\.meta\.url\)/g,
        `new URL("${shared}",import.meta.url)`);
    },
  }],
  define: {
    __MOMOYU_APP_VERSION__: JSON.stringify(appVersion),
    __MOMOYU_HOT_BUNDLE_VERSION__: JSON.stringify(hotBundleVersion),
  },
  assetsInclude: ['**/*.glb'],
  build: {
    // Ensure compatibility with macOS 10.15 Catalina WKWebView (Safari 13-15) and Win7 WebView2 109
    target: ['safari13', 'chrome90'],
    // Keep binary audio/webp/json assets as clean files instead of +33% Base64 data URIs in JS chunks
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        petPopover: path.resolve(__dirname, 'pet-popover.html'),
        menu: path.resolve(__dirname, 'menu.html'),
        wardrobe: path.resolve(__dirname, 'wardrobe.html'),
        catStudio: path.resolve(__dirname, 'cat-studio.html'),
        obs: path.resolve(__dirname, 'obs.html'),
        skillHost: path.resolve(__dirname, 'skill-host.html'),
      },
      output: {
        manualChunks(id) {
          if (normalizePath(id) === normalizePath(path.resolve(__dirname, 'src/plugins/dropzoneHost.ts'))) {
            return 'dropzoneHost';
          }
        },
      },
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: [
        '**/src-tauri/**',
        '**/.worktrees/**',
        '**/dist/**',
        '**/dist-web/**',
        '**/android/**',
        '**/website/**',
        '**/docs/**',
      ],
    },
  },
});
