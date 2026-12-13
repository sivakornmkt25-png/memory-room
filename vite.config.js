import { defineConfig } from 'vite';

// Relative paths so the built site works at https://<user>.github.io/memory-room/
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
});
