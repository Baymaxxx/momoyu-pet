import { downloadBase } from './scripts/download-sources.mjs';
import { doorFromPath, doors } from './src/web/door';
import { version } from './package.json';
import { ICP_NUMBER_DEFAULT, buildIcpSyncInlineScript } from './src/web/icpFiling';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Connect, type Plugin } from 'vite';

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
  let outPluginsDir: string;
  return {
    name: 'momoyu-mirror-offline-plugin-runtimes',
    configResolved(config) {
      outPluginsDir = path.resolve(config.root, config.build.outDir, 'plugins');
    },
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

function mirrorLandingStaticFiles(): Plugin {
  const srcStaticDir = path.resolve(__dirname, 'momoyu-web/static');
  let outRootDir: string;
  return {
    name: 'momoyu-mirror-landing-static-files',
    configResolved(config) {
      outRootDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const clean = (req.url || '/').split('?')[0].replace(/^\/+/, '');
        if (!clean) {
          next();
          return;
        }
        const full = path.resolve(srcStaticDir, clean);
        if (!full.startsWith(srcStaticDir) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
          next();
          return;
        }
        const ext = path.extname(full).toLowerCase();
        const mime =
          ext === '.png'
            ? 'image/png'
            : ext === '.webp'
              ? 'image/webp'
              : ext === '.ico'
                ? 'image/x-icon'
                : ext === '.xml'
                  ? 'application/xml; charset=utf-8'
                  : ext === '.json'
                    ? 'application/json; charset=utf-8'
                    : ext === '.txt' || ext === '.md' || ext === '.sh' || ext === '.ps1'
                      ? 'text/plain; charset=utf-8'
                      : 'application/octet-stream';
        res.setHeader('Content-Type', mime);
        fs.createReadStream(full).pipe(res);
      });
    },
    closeBundle() {
      copyDirRecursive(srcStaticDir, outRootDir);
    },
  };
}

const downloads = downloadBase();
// EdgeOne serves /cat and /cat/ from cat/index.html. Emit the same layout
// for each issued label, without a catch-all that could shadow other routes.
function doorRoutes(): Plugin {
  const entry = 'm01/index.html';
  const route = (preview: boolean): Connect.NextHandleFunction => (req, _res, next) => {
    const code = doorFromPath((req.url || '').split('?')[0]);
    if (code) req.url = '/' + (preview ? code + '/index.html' : entry);
    next();
  };
  return {
    name: 'momoyu-door-routes',
    configureServer(server) {
      server.middlewares.use(route(false));
    },
    configurePreviewServer(server) {
      server.middlewares.use(route(true));
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const html = bundle[entry];
        if (!html || html.type !== 'asset') this.error('Missing door template');
        for (const code of Object.keys(doors)) {
          const fileName = code + '/index.html';
          if (fileName === entry) continue;
          if (bundle[fileName]) this.error('Duplicate door path ' + code);
          this.emitFile({ type: 'asset', fileName, source: html.source });
        }
      },
    },
  };
}
const icpInlineScript = `<script>${buildIcpSyncInlineScript()}</script>`;
function landingHtml(): Plugin {
  return {
    name: 'momoyu-landing-html',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        html = html
          .replaceAll('%MOMOYU_DOWNLOAD_BASE%', downloads)
          .replaceAll('%MOMOYU_WEB_VERSION%', version)
          .replaceAll('%MOMOYU_ICP_NUMBER%', ICP_NUMBER_DEFAULT);
        if (html.includes('data-momoyu-icp') && !html.includes(icpInlineScript)) {
          html = html.replace('</body>', `    ${icpInlineScript}\n  </body>`);
        }
        // The shared tools UI changes tabs in-place. Direct deep links
        // should also paint without waiting for a second stylesheet RTT.
        const inlineRoutes = new Set([
          '/index.html',
          '/cat/index.html',
          '/square/index.html',
          '/join/index.html',
          '/join-admin/index.html',
          '/mac-desktop-cat/index.html',
          '/office-typing-cat/index.html',
          '/dual-cat-visit/index.html',
          '/desktop-pet-guide/index.html',
          '/breed-cats/index.html',
          '/cat-age-sign/index.html',
          '/cat-purr-sound/index.html',
          '/cat-cursor/index.html',
          '/vs-bongocat/index.html',
          '/security/index.html',
          '/ai-coding-cat/index.html',
          '/en/index.html',
        ]);
        if (!ctx.bundle || (!inlineRoutes.has(ctx.path) && !ctx.path.startsWith('/tools/'))) return html;
        return html.replace(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g, (tag, href) => {
          const file = path.posix.join(path.posix.dirname(ctx.path), href).slice(1);
          const css = ctx.bundle?.[file];
          if (css?.type !== 'asset' || typeof css.source !== 'string') return tag;
          const dir = href.slice(0, href.lastIndexOf('/') + 1);
          return '<style>' + css.source.replace(/url\((['"]?)\.\//g, 'url($1' + dir) + '</style>';
        });
      },
    },
  };
}

export default defineConfig({
  define: { __MOMOYU_DOWNLOAD_BASE__: JSON.stringify(downloads) },
  base: './',
  root: path.resolve(__dirname, 'momoyu-web'),
  publicDir: false,
  server: {
    proxy: {
      '/fx-packs': {
        target: 'https://momoyu.dianmm.site',
        changeOrigin: true,
      },
    },
  },
  preview: {
    proxy: {
      '/fx-packs': {
        target: 'https://momoyu.dianmm.site',
        changeOrigin: true,
      },
    },
  },
  plugins: [mirrorOfflinePluginRuntimes(), mirrorLandingStaticFiles(), landingHtml(), doorRoutes()],
  build: {
    outDir: path.resolve(__dirname, 'dist-landing'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    target: ['safari14', 'chrome90'],
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'momoyu-web/index.html'),
        cat: path.resolve(__dirname, 'momoyu-web/cat/index.html'),
        square: path.resolve(__dirname, 'momoyu-web/square/index.html'),
        seoMac: path.resolve(__dirname, 'momoyu-web/mac-desktop-cat/index.html'),
        seoOffice: path.resolve(__dirname, 'momoyu-web/office-typing-cat/index.html'),
        seoDual: path.resolve(__dirname, 'momoyu-web/dual-cat-visit/index.html'),
        seoGuide: path.resolve(__dirname, 'momoyu-web/desktop-pet-guide/index.html'),
        seoBreed: path.resolve(__dirname, 'momoyu-web/breed-cats/index.html'),
        catAgeSign: path.resolve(__dirname, 'momoyu-web/cat-age-sign/index.html'),
        catPurrSound: path.resolve(__dirname, 'momoyu-web/cat-purr-sound/index.html'),
        catCursor: path.resolve(__dirname, 'momoyu-web/cat-cursor/index.html'),
        vsBongocat: path.resolve(__dirname, 'momoyu-web/vs-bongocat/index.html'),
        security: path.resolve(__dirname, 'momoyu-web/security/index.html'),
        aiCodingCat: path.resolve(__dirname, 'momoyu-web/ai-coding-cat/index.html'),
        en: path.resolve(__dirname, 'momoyu-web/en/index.html'),
        play: path.resolve(__dirname, 'momoyu-web/play/index.html'),
        tools: path.resolve(__dirname, 'momoyu-web/tools/index.html'),
        toolsPdf: path.resolve(__dirname, 'momoyu-web/tools/pdf/index.html'),
        toolsReceipt: path.resolve(__dirname, 'momoyu-web/tools/receipt/index.html'),
        toolsCard: path.resolve(__dirname, 'momoyu-web/tools/card/index.html'),
        toolsSalary: path.resolve(__dirname, 'momoyu-web/tools/salary/index.html'),
        toolsRoom: path.resolve(__dirname, 'momoyu-web/tools/room/index.html'),
        toolsCopybook: path.resolve(__dirname, 'momoyu-web/tools/copybook/index.html'),
        toolsResume: path.resolve(__dirname, 'momoyu-web/tools/resume/index.html'),
        invite: path.resolve(__dirname, 'momoyu-web/invite/index.html'),
        door: path.resolve(__dirname, 'momoyu-web/m01/index.html'),
        join: path.resolve(__dirname, 'momoyu-web/join/index.html'),
        joinAdmin: path.resolve(__dirname, 'momoyu-web/join-admin/index.html'),
        privacy: path.resolve(__dirname, 'momoyu-web/privacy/index.html'),
      },
    },
  },
});
