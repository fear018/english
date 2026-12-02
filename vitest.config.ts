import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['apps/content/vitest.config.ts', 'apps/web', 'packages/shared'],
  },
});
