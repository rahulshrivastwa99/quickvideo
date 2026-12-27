import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The panel lives at /admin/. While developing, its requests go to the API on this computer.
export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  // Keeps settings of any project around this folder out.
  css: { postcss: { plugins: [] } },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/admin/api': process.env.VITE_API_PROXY || 'http://localhost:4000',
      '/v1': 'http://localhost:4000',
    },
  },
});
