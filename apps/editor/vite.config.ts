import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  build: {
    rollupOptions: {
      // play.html is the page preview: engine + GSAP only, the same runtime the export uses.
      input: { editor: 'index.html', play: 'play.html' },
    },
  },
});
