import { resolve } from 'node:path';

// two pages: the map (index.html) and Flat Finder Weekly (weekly.html)
export default {
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), weekly: resolve(import.meta.dirname, 'weekly.html') },
      // the map engine in its own file: it changes far less often than the app, so browsers keep it across updates
      output: { manualChunks: (id) => (id.includes('node_modules/maplibre-gl/') ? 'maplibre' : undefined) },
    },
  },
};
