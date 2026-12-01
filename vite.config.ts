import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Send cookies with the manifest request so install also works on Vercel's protected preview URLs.
      useCredentials: true,
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Life OS',
        short_name: 'Life OS',
        description: 'Your life, planned and remembered.',
        theme_color: '#0c1013',
        background_color: '#0c1013',
        display: 'standalone',
        start_url: '/',
        // Android: Life OS shows up in the share sheet; shared links open the Vault save screen.
        share_target: { action: '/share', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,ico,webmanifest}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        navigateFallback: '/index.html',
        importScripts: ['push-sw.js'], // reminders: see public/push-sw.js
      },
    }),
  ],
  optimizeDeps: { exclude: ['@journeyapps/wa-sqlite', '@powersync/web'], include: ['@powersync/web > js-logger'] },
  worker: { format: 'es' },
})
