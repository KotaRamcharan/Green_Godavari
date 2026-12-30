import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  let apiCachePattern: RegExp = /\/api\/v1\//;
  if (env.VITE_API_URL && /^https?:\/\//i.test(env.VITE_API_URL)) {
    try {
      const origin = new URL(env.VITE_API_URL).origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      apiCachePattern = new RegExp(`^${origin}/api/v1/`);
    } catch {
      apiCachePattern = /\/api\/v1\//;
    }
  }

  return {
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'green_godavari_transparent.png',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-maskable-512.png',
        ],
        manifest: {
          id: '/',
          name: 'Green Godavari Business Platform',
          short_name: 'Green Godavari',
          description: 'Green Godavari — Unified Business Management Platform',
          start_url: '/',
          scope: '/',
          theme_color: '#49751D',
          background_color: '#F6F7F1',
          display: 'standalone',
          orientation: 'any',
          categories: ['business', 'productivity', 'finance'],
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          runtimeCaching: [
            {
              // Never cache /auth/* responses across sessions
              urlPattern: ({ url }) => apiCachePattern.test(url.href) && !url.pathname.includes('/auth/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'greengodavari-api-cache',
                networkTimeoutSeconds: 15,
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
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
            'vendor-motion': ['framer-motion'],
            'vendor-query': ['@tanstack/react-query'],
            'vendor-icons': ['lucide-react'],
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': { target: 'http://localhost:4000', changeOrigin: true },
        '/socket.io': { target: 'http://localhost:4000', ws: true },
      },
    },
  };
});
