import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 2000, assetsInlineLimit: 0, rollupOptions: { input: ['index.html', 'walk.html'] } } });
