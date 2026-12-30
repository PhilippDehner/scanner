/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base: works under https://<user>.github.io/<repo>/ without changes
export default defineConfig({
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  // OpenCV.js alone has about 8 MB
  build: { chunkSizeWarningLimit: 12000 },
  test: {
    include: ['src/**/*.test.ts'],
    // OpenCV.js is a thenable that resolves to itself; Vitest's interop would await it forever
    deps: { interopDefault: false },
  },
});
