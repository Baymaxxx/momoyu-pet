import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const pkgJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'),
) as { version?: string };
const appVersion = String(pkgJson.version || '0.6.2').trim();
const hotBundleVersion = String(process.env.MOMOYU_HOT_BUNDLE_VERSION || '').trim();

export default defineConfig({
  clearScreen: false,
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
