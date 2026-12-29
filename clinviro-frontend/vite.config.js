import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // nginx and the Dockerfile expect the site at these places
    outDir: 'build',
    assetsDir: 'static'
  },
  server: {
    // The backend allows requests from this port during development
    port: 3000,
    strictPort: true
  }
});
