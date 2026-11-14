// pnpm restore <backup-folder> [--db <name>]: restores db.dump (and media.tar.gz) from a backup (T-52).
// The target database is replaced (pg_restore --clean). Default database: POSTGRES_DB.
import { execFileSync, spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));

const args = process.argv.slice(2);
const folderArg = args.find((a) => !a.startsWith('--'));
const dbFlag = args.indexOf('--db');
const skipMedia = args.includes('--no-media');
if (!folderArg) {
  console.error('Usage: pnpm restore <backup-folder> [--db <name>] [--no-media]');
  process.exit(1);
}
const folder = resolve(process.env.INIT_CWD ?? root, folderArg);
const user = process.env.POSTGRES_USER ?? 'engt';
const db = dbFlag >= 0 ? args[dbFlag + 1] : (process.env.POSTGRES_DB ?? 'engt');
const mediaDir = resolve(root, process.env.MEDIA_DIR ?? './media');
const dbFile = join(folder, 'db.dump');
if (!existsSync(dbFile)) {
  console.error(`[restore] ${dbFile} not found`);
  process.exit(1);
}

await new Promise((resolvePromise, reject) => {
  const child = spawn(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'pg_restore',
      '-U',
      user,
      '-d',
      db,
      '--clean',
      '--if-exists',
      '--no-owner',
    ],
    { cwd: root, stdio: ['pipe', 'inherit', 'inherit'] },
  );
  createReadStream(dbFile).pipe(child.stdin);
  child.on('error', reject);
  child.on('close', (code) =>
    code === 0 ? resolvePromise() : reject(new Error(`pg_restore exited with code ${code}`)),
  );
});
console.log(`[restore] database ${db} restored from ${dbFile}`);

const mediaFile = join(folder, 'media.tar.gz');
if (!skipMedia && existsSync(mediaFile)) {
  execFileSync('tar', ['-xzf', mediaFile, '-C', dirname(mediaDir)]);
  console.log(`[restore] media restored into ${mediaDir}`);
}
