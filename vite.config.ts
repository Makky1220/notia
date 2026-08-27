import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  root: 'src/renderer',
  resolve: {
    alias: {
      '#renderer': resolve('src/renderer/src'),
    },
  },
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../../out',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
