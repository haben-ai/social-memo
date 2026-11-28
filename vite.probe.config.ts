import { defineConfig } from 'vite';
import { resolve } from 'node:path';

/** Dev-only: builds scripts/live-probe.ts to .probe/keep-probe.js (not part of the extension). */
export default defineConfig({
  build: {
    outDir: '.probe',
    emptyOutDir: true,
    target: 'chrome116',
    copyPublicDir: false,
    lib: { entry: resolve(import.meta.dirname, 'scripts/live-probe.ts'), formats: ['iife'], name: 'KeepProbe', fileName: () => 'keep-probe.js' },
  },
});
