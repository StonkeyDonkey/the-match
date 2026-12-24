import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// On GitHub Pages the app lives at https://<user>.github.io/<repo>/ ; the deploy workflow sets BASE_PATH.
const base = process.env.BASE_PATH || '/'

export default defineConfig({
  base,
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'The Match', short_name: 'The Match', description: 'Flashcards and study plans for Step 1',
        theme_color: '#f3f7ff', background_color: '#f3f7ff', display: 'standalone', start_url: base, scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // The whole app is cached, card database included, so it opens and studies offline.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,wasm}'], navigateFallback: 'index.html', importScripts: ['push-sw.js'] },
    }),
  ],
})
