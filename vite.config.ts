import { defineConfig } from 'vite';
import { testServer } from './test-server/plugin.ts';

export default defineConfig({
  server: {
    // Not Vite's default `localhost`, which on macOS binds only [::1]. Item 54
    // requests this server under its other loopback name and must be refused
    // by CORS, not by a closed port (docs/design.md §2).
    host: '127.0.0.1',
    open: true,
    // No CORS headers anywhere: every request the page makes here is
    // same-origin and needs none, and item 54's cross-origin one must fail.
    cors: false,
  },
  optimizeDeps: {
    // Pre-bundled at start-up rather than on first discovery, so Vite never
    // reloads a page mid-scenario to swap in a freshly optimised dependency.
    include: ['cesium', 'copc-tileset-provider', 'copc-tileset-provider/worker'],
  },
  plugins: [testServer()],
});
