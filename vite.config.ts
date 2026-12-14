import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, normalizePath } from 'vite';

const pkgJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'),
) as { version?: string };
const appVersion = String(pkgJson.version || '0.6.3').trim();
const hotBundleVersion = String(process.env.MOMOYU_HOT_BUNDLE_VERSION || '').trim();

export default defineConfig({
  clearScreen: false,
  plugins: [{
    // The standalone OTA plugin still needs its sibling WASM. Only the bundled
    // desktop module can share dropzoneHost's public copy, and only if identical.
    name: 'momoyu-share-webp-encoder',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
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
        menu: path.resolve(__dirname, 'menu.html'),
        wardrobe: path.resolve(__dirname, 'wardrobe.html'),
        catStudio: path.resolve(__dirname, 'cat-studio.html'),
        obs: path.resolve(__dirname, 'obs.html'),
        skillHost: path.resolve(__dirname, 'skill-host.html'),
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
