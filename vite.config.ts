/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// Relative base: works under https://<user>.github.io/<repo>/ without changes
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Scanner',
        short_name: 'Scanner',
        description: 'Notenblätter und Buchseiten scannen, direkt auf dem Gerät',
        lang: 'de',
        theme_color: '#1f3a5f',
        background_color: '#f7f7f5',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // OpenCV.js alone has about 8 MB
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: 'es' },
  // OpenCV.js alone has about 8 MB
  build: { chunkSizeWarningLimit: 12000 },
  test: {
    include: ['src/**/*.test.ts'],
    // OpenCV.js is a thenable that resolves to itself; Vitest's interop would await it forever
    deps: { interopDefault: false },
  },
});
