import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true, changeOrigin: true } } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: (id: string) => (id.includes('node_modules/three') ? 'three' : id.includes('node_modules/react') ? 'react' : undefined) } } }
});
