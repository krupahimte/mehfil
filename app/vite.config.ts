// Vite config for /app (DECISION #48).
// - /seating/* is proxied to the local devServer (#46), so the app calls relative paths; in Phase D the same code
//   calls API Gateway through VITE_API_BASE.
// - server.fs.allow lets the browser import the validator from ../shared/seating/src (one copy of the rules, #26).
//   Only validator.ts, config.ts and types.ts are imported (src/lib/seating.ts); test/bundle.test.ts checks that no
//   solver code reaches the bundle.
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const shared = fileURLToPath(new URL('../shared/seating/src', import.meta.url));

export default defineConfig({
  // Served under /app/ so one Amplify site holds the landing (/) and the app (/app/), DECISION #52.
  base: '/app/',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: ['.', shared] },
    // DEV_API points the proxy at another local devServer (e.g. a second one on DEV_PORT=3002); default :3001.
    proxy: { '/seating': { target: process.env.DEV_API ?? 'http://127.0.0.1:3001', changeOrigin: false } },
  },
  test: { environment: 'node', testTimeout: 120_000 },
});
