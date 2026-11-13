import path from 'node:path';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Preact (via preact/compat) renders the same React components at ~1/10th of React DOM's size,
// which keeps the inline feed splash fast on Reddit's mobile webviews.
export default defineConfig(({ mode }) => ({
  plugins: [preact()],
  base: './',
  build: {
    outDir: mode === 'devvit' ? 'dist/client' : 'dist/preview',
    emptyOutDir: true,
    target: 'es2020',
    cssCodeSplit: true,
    rollupOptions: {
      input: {
        index: path.resolve(__dirname, 'index.html'),
        splash: path.resolve(__dirname, 'splash.html'),
      },
      // Keep the UI runtime in its own long-lived chunk, separate from app code that changes every release.
      output: { manualChunks: (id) => (/node_modules\/preact\//.test(id) ? 'preact' : undefined) },
    },
  },
  server: { host: true, port: 5173, open: '/splash.html' },
}));
