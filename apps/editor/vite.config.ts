import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { pageRuntime } from './build/pageRuntime';

export default defineConfig({
  plugins: [react(), pageRuntime()],
  server: { port: 5173, strictPort: true },
});
