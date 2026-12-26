/*
 * Builds the site exactly like .github/workflows/pages.yml, on a clean checkout of the last
 * commit (a temporary git worktree: no packages/shared/dist, no leftovers), then checks that
 * every story got its page. Uncommitted changes are not included.
 * Usage: pnpm check:clean-build [<commit>]   (default: HEAD)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TABS = ['stories', 'storytelling', 'verbs', 'grammar', 'collocations'];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed`);
}

function check(ref) {
  const dirty = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).stdout.trim();
  if (dirty && process.argv[2] === undefined)
    console.log('[clean-build] uncommitted changes are not part of this check');
  const dir = join(mkdtempSync(join(tmpdir(), 'engt-clean-build-')), 'repo');
  run('git', ['worktree', 'add', '--detach', dir, ref]);
  try {
    run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], { cwd: dir });
    run('pnpm', ['--filter', '@engt/web', 'build'], {
      cwd: dir,
      env: { ...process.env, BASE_PATH: '/english/' },
    });
    const dist = join(dir, 'apps/web/dist');
    const missing = ['index.html', '404.html', ...TABS.map((t) => `${t}.html`)].filter(
      (page) => !existsSync(join(dist, page)),
    );
    if (missing.length > 0) throw new Error(`pages missing: ${missing.join(', ')}`);
    const { stories } = JSON.parse(readFileSync(join(dist, 'data/stories.json'), 'utf8'));
    const storyPages = ['stories', 'storytelling'].flatMap((tab) =>
      readdirSync(join(dist, tab)).filter((f) => f.endsWith('.html') && f !== 'index.html'),
    );
    if (storyPages.length !== stories.length) {
      throw new Error(`${storyPages.length} story pages for ${stories.length} stories`);
    }
    console.log(`[clean-build] ok: ${storyPages.length} story pages, ${TABS.length} tabs`);
  } finally {
    run('git', ['worktree', 'remove', '--force', dir]);
  }
}

try {
  check(process.argv[2] ?? 'HEAD');
} catch (error) {
  console.error(`[clean-build] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
