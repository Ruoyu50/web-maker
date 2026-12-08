import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { pageRuntime } from './build/pageRuntime';

export default defineConfig(({ mode }) => {
  // Where the editor is served from. '/' locally; the GitHub Pages workflow builds with
  // MG_BASE=/web-maker/ (a project site lives under /<repo>/).
  const base = loadEnv(mode, '.', '').MG_BASE || '/';
  return {
    base: base.endsWith('/') ? base : `${base}/`,
    plugins: [react(), pageRuntime()],
    server: { port: 5173, strictPort: true },
  };
});
