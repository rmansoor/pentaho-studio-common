/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

/**
 * The PDF chart kernel (CWBA-165, CWBA-805): src/pdfcharts/kernel.ts and ECharts in one script for the server's Rhino
 * engine, built as a plain script (IIFE, global HelixCharts); scripts/build-chart-kernel.mjs then lowers it to ES5.
 */
export default defineConfig({
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  resolve: {
    alias: [
      // i18n.ts imports the context path from api.ts, which reads window.location as it loads
      { find: /^\.\/api$/, replacement: fileURLToPath(new URL('./src/pdfcharts/api-stub.ts', import.meta.url)) },
    ],
  },
  build: {
    outDir: 'dist-kernel',
    emptyOutDir: true,
    target: 'es2015',
    minify: true,
    sourcemap: false,
    lib: { entry: fileURLToPath(new URL('./src/pdfcharts/kernel.ts', import.meta.url)), name: 'HelixCharts', formats: ['iife'], fileName: () => 'chart-kernel.js' },
  },
});
