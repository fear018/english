import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // The repo-root .env holds HOST/PORT of the Fastify server.
  const env = loadEnv(mode, '../../', '');
  const serverHost = env.HOST || '127.0.0.1';
  const serverPort = env.PORT || '3001';

  return {
    plugins: [react(), tailwindcss()],
    resolve: { conditions: ['source'] },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: `http://${serverHost}:${serverPort}`, changeOrigin: true },
        '/ws': { target: `ws://${serverHost}:${serverPort}`, ws: true },
        '/media': { target: `http://${serverHost}:${serverPort}`, changeOrigin: true },
      },
    },
  };
});
