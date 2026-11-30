import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Only process.env is needed here; avoids pulling in all Node.js types.
declare const process: { env: Record<string, string | undefined> }

export default defineConfig({
  // GitHub Pages serves the app from /<repo>/; the deploy workflow sets BASE_PATH. Locally it is "/".
  base: process.env.BASE_PATH || '/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Saving - ออมเงิน',
        short_name: 'Saving',
        description: 'Track income, expenses and savings. Scan receipts with OCR.',
        lang: 'th',
        theme_color: '#fbf9f6',
        background_color: '#fbf9f6',
        display: 'standalone',
        // Relative so the installed app opens at the right place under any base path.
        start_url: './',
        scope: './',
        // Android: lets you Share photos from the gallery / banking app straight into the app.
        share_target: {
          action: './share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: { files: [{ name: 'images', accept: ['image/*'] }] },
        },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        importScripts: ['share-target.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Opening the widget script in Safari must show the script, not the app.
        navigateFallbackDenylist: [/\/scriptable\//],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            // Tesseract worker, WASM core and Thai/English language data are fetched once, then served offline.
            urlPattern: ({ url }) =>
              url.hostname === 'cdn.jsdelivr.net' || url.hostname.endsWith('projectnaptha.com'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ocr-assets',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
