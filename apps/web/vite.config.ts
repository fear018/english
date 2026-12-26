import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { z } from 'zod';
import { staticPageCopies } from './src/static-pages';

const root = dirname(fileURLToPath(import.meta.url));

/*
 * The part of the exported story list the page copies need. The config cannot import
 * @engt/shared (it is loaded without the `source` condition and there is no built copy in CI),
 * so this is `STATIC_PATHS.stories` and a subset of `storyListResponseSchema`.
 */
const STORY_LIST = 'stories.json';
const storyListSchema = z.object({
  stories: z.array(z.object({ id: z.string().min(1), unitId: z.string().min(1) })),
});

/** After a build, copies index.html to every page of `staticPageCopies` (see GitHub Pages). */
function pageCopies(): Plugin {
  return {
    name: 'page-copies',
    apply: 'build',
    closeBundle() {
      const dist = join(root, 'dist');
      const list = storyListSchema.parse(
        JSON.parse(readFileSync(join(root, 'public/data', STORY_LIST), 'utf8')),
      );
      for (const page of staticPageCopies(list.stories)) {
        mkdirSync(dirname(join(dist, page)), { recursive: true });
        copyFileSync(join(dist, 'index.html'), join(dist, page));
      }
    },
  };
}

// BASE_PATH: where the site is served from, e.g. /english/ on GitHub Pages (default /).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react(), tailwindcss(), pageCopies()],
  // Changes with every build: see `dataUrl`.
  define: { 'import.meta.env.VITE_DATA_VERSION': JSON.stringify(Date.now().toString(36)) },
  resolve: { conditions: ['source'] },
  server: { port: 5173, strictPort: true },
});
