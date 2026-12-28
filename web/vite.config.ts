/* SPDX-FileCopyrightText: 2026 CrossWalk Data
 * SPDX-License-Identifier: LicenseRef-CrossWalk-Proprietary */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The SPA is served by Pentaho from /pentaho/content/analytics-studio/resources/web/,
// but index.html is also returned for /pentaho/api/repos/<file>/studio.view, so asset URLs
// must be absolute. Override with STUDIO_BASE for a non-default webapp context.
const base = process.env.STUDIO_BASE ?? '/pentaho/content/analytics-studio/resources/web/';
const target = process.env.PENTAHO_URL ?? 'http://localhost:8081';

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  // @helix/ui is linked from the Helix console checkout; make its imports use this app's single React.
  resolve: { dedupe: ['react', 'react-dom', 'zustand', 'lucide-react'] },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  server: {
    // `npm run dev` proxies the Pentaho APIs; log in at http://localhost:5173/pentaho/Login first.
    proxy: { '/pentaho': { target, changeOrigin: true } },
  },
  test: { environment: 'jsdom' },
});
