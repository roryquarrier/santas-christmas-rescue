import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves from /santas-christmas-rescue/ — base must match the repo name.
export default defineConfig({
  plugins: [react()],
  base: '/santas-christmas-rescue/',
  build: {
    outDir: 'docs',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
});
