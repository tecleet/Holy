import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function resolveEspeakDistDir(): string {
  const baseDir = import.meta.dirname;
  const candidates = [
    path.resolve(baseDir, '../../node_modules/espeak-ng/dist'),
    path.resolve(baseDir, 'node_modules/espeak-ng/dist')
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'espeak-ng.wasm'))) return dir;
  }
  return candidates[0]!;
}

/**
 * Serves & copies `espeak-ng` JS/WASM assets under `/vendor/espeak-ng/` without
 * committing multi-MB binaries into git or bloating the Workbox precache manifest.
 */
function espeakVendorPlugin(): Plugin {
  const srcDir = resolveEspeakDistDir();
  return {
    name: 'espeak-ng-vendor-assets',
    configureServer(server) {
      server.middlewares.use('/vendor/espeak-ng', (req, res, next) => {
        const cleanName = (req.url ?? '').split('?')[0]?.replace(/^\/+/, '');
        if (!cleanName || cleanName.includes('..')) return next();
        const filePath = path.join(srcDir, cleanName);
        if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return next();
        if (cleanName.endsWith('.wasm')) {
          res.setHeader('Content-Type', 'application/wasm');
        } else if (cleanName.endsWith('.js')) {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        }
        fs.createReadStream(filePath).pipe(res);
      });
    },
    writeBundle(options) {
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve(import.meta.dirname, 'dist');
      const targetDir = path.join(outDir, 'vendor', 'espeak-ng');
      fs.mkdirSync(targetDir, { recursive: true });
      for (const fname of ['espeak-ng.js', 'espeak-ng.wasm']) {
        const src = path.join(srcDir, fname);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(targetDir, fname));
        }
      }
    }
  };
}

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
    espeakVendorPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['fonts/*.woff2', 'icons/*.svg'],
      manifest: {
        name: 'BIBLEVDAWIT — EOTC 81+ Bible & Mezmure Dawit',
        short_name: 'BIBLEVDAWIT',
        description:
          "Ethiopian Orthodox Tewahedo Church 81+ Bible, Mezmure Dawit, and Liturgy in English, Amharic, and Ge'ez with audio.",
        theme_color: '#8C1D18',
        background_color: '#FAF6EE',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/icons/app-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        globIgnores: ['data/v1/**', 'audio/**', 'vendor/**', '**/*.mp3', '**/*.json', '**/*.wasm'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/data\//, /^\/audio\//, /^\/vendor\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/vendor/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'vendor-voice-wasm-v2',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 8, maxAgeSeconds: 365 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) =>
              url.pathname === '/data/v1/manifest.json' ||
              url.pathname.startsWith('/data/v1/search/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'corpus-manifest-v2',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 64, maxAgeSeconds: 7 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/data/v1/liturgy/') ||
              url.pathname.startsWith('/data/v1/audio/') ||
              url.pathname.startsWith('/data/v1/crosswalks/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'corpus-dynamic-v2',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 600, maxAgeSeconds: 30 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/data/v1/books/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'corpus-books-v2',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/fonts/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts-v2',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 24, maxAgeSeconds: 365 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/audio/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'audio-local-v2',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 64, maxAgeSeconds: 30 * 24 * 60 * 60 }
            }
          }
        ]
      }
    })
  ],
  worker: {
    format: 'es'
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    emptyOutDir: true
  }
});
