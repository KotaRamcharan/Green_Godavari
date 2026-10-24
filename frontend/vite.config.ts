import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.svg', 'favicon.ico'],
      manifest: {
        name: 'Green Godavari Business Platform',
        short_name: 'Green Godavari',
        description: 'Green Godavari — Unified Business Management Platform',
        theme_color: '#3E781D',
        background_color: '#F4F9F1',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: '/green_godavari_transparent.png', sizes: '192x192', type: 'image/png' },
          { src: '/green_godavari_transparent.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.greengodavari\.com\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'greengodavari-api-cache',
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 200, maxAgeSeconds: 300 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    preserveSymlinks: true,
    alias: { '@': path.resolve(__dirname, './src') },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/socket.io': { target: 'http://localhost:4000', ws: true },
    },
  },
});
