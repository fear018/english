import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// BASE_PATH: where the site is served from, e.g. /english/ on GitHub Pages (default /).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  resolve: { conditions: ['source'] },
  server: { port: 5173, strictPort: true },
});
