import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// BASE_PATH : "/" pour Vercel/Netlify, "/cadence/" pour GitHub Pages.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  define: {
    // Identifiant de version affiché en cas d'erreur et dans les Réglages
    __BUILD__: JSON.stringify(`${(process.env.GITHUB_SHA ?? 'local').slice(0, 7)} ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Cadence',
        short_name: 'Cadence',
        description: 'Suivi sportif personnel',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0E1114',
        theme_color: '#0E1114',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Cadence apparaît dans le menu Partager d'Android (appli installée) : export Slopes → séance de ski.
        share_target: {
          action: 'share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            files: [{ name: 'file', accept: ['.slopes', 'application/zip', 'application/x-zip-compressed', 'application/octet-stream', '*/*'] }],
          },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Seuls les sous-ensembles latins d'Inter sont utiles hors ligne.
        globIgnores: ['**/inter-{cyrillic,greek,vietnamese}*'],
        // Réception des fichiers partagés (menu Partager d'Android)
        importScripts: ['share-target.js'],
      },
    }),
  ],
})
