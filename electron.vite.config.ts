import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import tailwindcss from '@tailwindcss/vite';

// Shared modules consumable by main, preload, and renderer.
const sharedAlias = {
  '#shared': resolve('src/shared'),
};

// https://vite.dev/config/
export default defineConfig({
  main: {
    resolve: {
      alias: sharedAlias,
    },
  },
  preload: {
    resolve: {
      alias: sharedAlias,
    },
  },
  renderer: {
    resolve: {
      alias: {
        '#renderer': resolve('src/renderer/src'),
        '#preload': resolve('src/preload'),
        ...sharedAlias,
      },
    },
    plugins: [react(), tailwindcss()],
  },
});
