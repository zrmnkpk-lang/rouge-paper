import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Keep Three.js in the deferred scene chunk so entering the scene needs one script request.
    chunkSizeWarningLimit: 750,
  },
});
