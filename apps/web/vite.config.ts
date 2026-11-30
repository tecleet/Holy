import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/',
  plugins: [
    react(),
    tailwindcss(),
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
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        globIgnores: ['data/v1/**', 'audio/**', '**/*.mp3', '**/*.json'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/data\//, /^\/audio\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname === '/data/v1/manifest.json' ||
              url.pathname.startsWith('/data/v1/search/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'corpus-manifest-v1',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 64, maxAgeSeconds: 7 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/data/v1/books/') ||
              url.pathname.startsWith('/data/v1/liturgy/') ||
              url.pathname.startsWith('/data/v1/crosswalks/') ||
              url.pathname.startsWith('/data/v1/audio/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'corpus-chunks-v1',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/fonts/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts-v1',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 24, maxAgeSeconds: 365 * 24 * 60 * 60 }
            }
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/audio/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'audio-local-v1',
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
