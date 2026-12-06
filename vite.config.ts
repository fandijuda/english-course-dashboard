import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // Untuk GitHub Pages (project site), isi VITE_BASE=/nama-repo/ saat build.
  // Untuk custom domain atau Firebase Hosting, biarkan '/' (default).
  base: process.env.VITE_BASE || '/',
  plugins: [react(), tailwindcss()],
});
