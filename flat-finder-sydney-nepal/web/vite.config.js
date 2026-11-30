import { resolve } from 'node:path';

// two pages: the map (index.html) and Flat Finder Weekly (weekly.html)
export default {
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), weekly: resolve(import.meta.dirname, 'weekly.html') } },
  },
};
