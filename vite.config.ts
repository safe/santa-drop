import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset URLs so the build works from any path (Cloudflare Pages root, sub-folder, file preview).
  base: './',
  build: {
    outDir: 'dist',
    // iOS Safari 15+ safe output.
    target: 'es2020',
  },
});
