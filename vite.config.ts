import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-motion': ['motion'],
          'vendor-icons': ['lucide-react'],
          'vendor-qr': ['qrcode'],
        },
      },
    },
  },
  server: {
    port: 3000,
    proxy: { '/api': 'http://127.0.0.1:4000' },
    open: false
  }
});
