import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative addresses, so the built site works on any host and in any folder.
export default defineConfig({
  base: './',
  // A missing file gives "not found" instead of the home page, so a missing APK is noticed.
  appType: 'mpa',
  plugins: [react()],
  // Keeps settings of any project around this folder out.
  css: { postcss: { plugins: [] } },
  server: {
    port: 5180,
    strictPort: true,
    proxy: { '/v1': process.env.VITE_API_PROXY || 'http://localhost:4000' },
  },
});
