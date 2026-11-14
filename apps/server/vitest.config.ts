import { defineProject } from 'vitest/config';

/** Unit tests: fast, no Docker. Integration tests live in vitest.int.config.ts. */
export default defineProject({
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
  test: {
    name: 'server',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.int.test.ts'],
  },
});
