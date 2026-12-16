import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base keeps the build working from any hosting path.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { sourcemap: false },
});
