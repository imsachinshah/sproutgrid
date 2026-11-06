import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  build: { outDir: mode === 'devvit' ? 'dist/client' : 'dist/preview', emptyOutDir: true },
  server: { host: true, port: 5173 },
}));
