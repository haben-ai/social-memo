import { defineConfig } from 'vite';
import { resolve } from 'node:path';

/** Content script: single self-contained classic script (no imports at runtime). */
export default defineConfig(({ mode }) => ({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'chrome116',
    sourcemap: mode === 'development' ? 'inline' : false,
    minify: mode !== 'development',
    copyPublicDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/content/index.ts'),
      formats: ['iife'],
      name: 'KeepContent',
      fileName: () => 'content.js',
    },
  },
}));
