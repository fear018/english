import { defineProject } from 'vitest/config';

/** Integration tests against a real Postgres started by Testcontainers (needs Docker). */
export default defineProject({
  resolve: { conditions: ['source'] },
  ssr: { resolve: { conditions: ['source'] } },
  test: {
    name: 'server-int',
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
    globalSetup: ['src/test/global-setup.ts'],
    // All files share one database and truncate it between tests.
    fileParallelism: false,
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
