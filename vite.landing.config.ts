import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

function copyDirRecursive(src: string, dst: string): void {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) {
      copyDirRecursive(s, d);
    } else if (ent.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

function mirrorOfflinePluginRuntimes(): Plugin {
  const srcPluginsDir = path.resolve(__dirname, 'public/plugins');
  const outPluginsDir = path.resolve(__dirname, 'dist-landing/plugins');
  return {
    name: 'momoyu-mirror-offline-plugin-runtimes',
    configureServer(server) {
      server.middlewares.use('/plugins', (req, res, next) => {
        const clean = (req.url || '/').split('?')[0].replace(/^\/+/, '');
        const full = path.resolve(srcPluginsDir, clean);
        if (!full.startsWith(srcPluginsDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
          next();
          return;
        }
        const ext = path.extname(full).toLowerCase();
        const mime =
          ext === '.wasm'
            ? 'application/wasm'
            : ext === '.mjs' || ext === '.js'
              ? 'application/javascript; charset=utf-8'
              : 'application/octet-stream';
        res.setHeader('Content-Type', mime);
        fs.createReadStream(full).pipe(res);
      });
    },
    closeBundle() {
      copyDirRecursive(srcPluginsDir, outPluginsDir);
    },
  };
}

export default defineConfig({
  base: './',
  root: path.resolve(__dirname, 'momoyu-web'),
  publicDir: false,
  plugins: [mirrorOfflinePluginRuntimes()],
  build: {
    outDir: path.resolve(__dirname, 'dist-landing'),
    emptyOutDir: true,
    target: ['safari14', 'chrome90'],
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'momoyu-web/index.html'),
        previewAstra: path.resolve(__dirname, 'momoyu-web/preview/astra/index.html'),
        tools: path.resolve(__dirname, 'momoyu-web/tools/index.html'),
        toolsPdf: path.resolve(__dirname, 'momoyu-web/tools/pdf/index.html'),
        toolsReceipt: path.resolve(__dirname, 'momoyu-web/tools/receipt/index.html'),
        toolsCard: path.resolve(__dirname, 'momoyu-web/tools/card/index.html'),
        toolsSalary: path.resolve(__dirname, 'momoyu-web/tools/salary/index.html'),
        toolsRoom: path.resolve(__dirname, 'momoyu-web/tools/room/index.html'),
        toolsCopybook: path.resolve(__dirname, 'momoyu-web/tools/copybook/index.html'),
        toolsResume: path.resolve(__dirname, 'momoyu-web/tools/resume/index.html'),
        invite: path.resolve(__dirname, 'momoyu-web/invite/index.html'),
        privacy: path.resolve(__dirname, 'momoyu-web/privacy/index.html'),
        previewNeon: path.resolve(__dirname, 'momoyu-web/preview/neon/index.html'),
      },
    },
  },
});
