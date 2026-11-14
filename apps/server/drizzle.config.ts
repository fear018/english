import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

const rootEnv = new URL('../../.env', import.meta.url);
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './src/db/migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgres://engt:engt@localhost:5433/engt',
  },
  strict: true,
  verbose: true,
});
