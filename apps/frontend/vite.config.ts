import { fileURLToPath, URL } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vitest/config';

const backend = process.env.VITE_BACKEND_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [vue()],
  // Le variabili VITE_* (es. la chiave PrimeUI) si leggono dal .env nella cartella principale, come Docker.
  // Vite espone al browser solo quelle che iniziano con VITE_: le altre (password, segreti) restano fuori.
  envDir: fileURLToPath(new URL('../..', import.meta.url)),
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // In sviluppo il frontend parla con il backend sullo stesso origin (cookie del refresh token).
    proxy: {
      '/api': backend,
      '/socket.io': { target: backend, ws: true },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
  },
});
