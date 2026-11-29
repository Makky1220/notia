import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  main: {
    resolve: {
      alias: {
        '#shared': resolve('src/shared'),
      },
    },
  },
  preload: {
    resolve: {
      alias: {
        '#shared': resolve('src/shared'),
      },
    },
  },
  renderer: {
    resolve: {
      alias: {
        '#renderer': resolve('src/renderer/src'),
        '#preload': resolve('src/preload'),
        '#shared': resolve('src/shared'),
      },
    },
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          settings: resolve('src/renderer/settings.html'),
        },
      },
    },
  },
});
