// pnpm backup: pg_dump of the database into backups/<timestamp>/.
// pg_dump runs inside the Postgres container, so no local Postgres client is needed.
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const user = process.env.POSTGRES_USER ?? 'engt';
const db = process.env.POSTGRES_DB ?? 'engt';
const stamp = new Date().toISOString().replace(/[:]/g, '-').replace(/\..+$/, '');
const target = resolve(root, process.argv[2] ?? 'backups', stamp);
mkdirSync(target, { recursive: true });

function dumpDatabase(file) {
  return new Promise((resolvePromise, reject) => {
    const out = createWriteStream(file);
    const child = spawn(
      'docker',
      ['compose', 'exec', '-T', 'postgres', 'pg_dump', '-U', user, '-d', db, '-Fc'],
      { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] },
    );
    child.stdout.pipe(out);
    child.on('error', reject);
    child.on('close', (code) => {
      out.close();
      if (code === 0) resolvePromise();
      else reject(new Error(`pg_dump exited with code ${code}`));
    });
  });
}

const dbFile = join(target, 'db.dump');
await dumpDatabase(dbFile);
console.log(`[backup] database → ${dbFile} (${statSync(dbFile).size} bytes)`);

writeFileSync(
  join(target, 'manifest.json'),
  JSON.stringify({ createdAt: new Date().toISOString(), database: db }, null, 2),
);
console.log(`[backup] done: ${target}`);
