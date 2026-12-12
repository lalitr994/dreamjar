import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Dreamjar',
        short_name: 'Dreamjar',
        description: 'Turn last night’s dream into a little storybook.',
        theme_color: '#17142E',
        background_color: '#17142E',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never cache API or auth calls
        navigateFallbackDenylist: [/^\/auth/, /^\/privacy/, /^\/terms/, /^\/google[0-9a-f]+\.html$/], // static pages, not the app
      },
    }),
  ],
});
