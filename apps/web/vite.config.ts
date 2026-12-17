import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// BASE_PATH: where the site is served from, e.g. /english/ on GitHub Pages (default /).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  // Changes with every build: see `dataUrl`.
  define: { 'import.meta.env.VITE_DATA_VERSION': JSON.stringify(Date.now().toString(36)) },
  resolve: { conditions: ['source'] },
  server: { port: 5173, strictPort: true },
});
