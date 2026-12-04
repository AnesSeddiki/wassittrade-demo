import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Use the shared package's TypeScript source directly: one edit there is live in the app instantly.
    alias: { '@wassit/shared': fileURLToPath(new URL('../shared/src/index.ts', import.meta.url)) },
  },
  server: {
    // In development, /api/* goes to the NestJS API, so the app calls "/api/..." like in production.
    port: 5180,
    proxy: { '/api': 'http://localhost:3020' },
  },
});
