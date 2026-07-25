import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '#renderer': resolve('src/renderer/src'),
        '#preload': resolve('src/preload'),
      },
    },
    plugins: [react(), tailwindcss()],
  },
});
