import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Makes the app installable ("Add to Home Screen"): web manifest + service worker.
    // The service worker caches only the app's own files so it opens instantly;
    // your data always comes fresh from Supabase.
    VitePWA({
      registerType: 'autoUpdate', // new deploys load on the next open, no prompt
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Money Tracker',
        short_name: 'Money',
        description: 'Track what you make, spend, and keep.',
        theme_color: '#07130e',
        background_color: '#07130e',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
      },
    }),
  ],
  server: {
    host: true, // listen on the Wi-Fi network too, so a phone can open it
    allowedHosts: ['.trycloudflare.com'], // temporary public tunnel for testing on a phone
  },
})
