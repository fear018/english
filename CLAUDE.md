# English Stories

Local, single-user web app for reading English (B1 to C1): graded stories with a precomputed
Russian translation of every word and sentence, a Words tab (Oxford 5000 → stories) and a Grammar
tab (CEFR-J grammar profile → stories). The app never calls an AI model at runtime; only the
content scripts do. It started as a speaking trainer ([docs/PLAN.md](docs/PLAN.md) is that
original spec, kept for history); the speaking, vlog, review and progress parts were removed.

## Implementation conventions

1. Every change ends with `pnpm lint`, `pnpm typecheck` and `pnpm test` passing.
2. TypeScript strict, no `any`, no non-null assertions without a comment explaining why.
3. All external input (HTTP, env, LLM JSON, curriculum files) is validated with zod.
4. Shared types and API schemas live only in `packages/shared`.
5. The LLM is used only through `LlmClient` (`providers/llm`), and only by the content scripts.
   Tests use `MockLlmTransport`.
6. Rules (sentence splitting, word matching, the reading path, filtering) live in pure,
   unit-tested modules, not in route handlers or React components.
7. Prompts are TypeScript functions in `apps/server/src/prompts`, one file per purpose, with a
   version constant. Snapshot-test the rendered prompt.
8. Running the app must not need API keys: anything model-made is precomputed into
   `curriculum/` and committed.
9. Local and single-user: no auth, no multi-user logic.
10. Do not add features, screens or dependencies that the task does not ask for. If something
    is unclear, stop and ask.

## Repository layout

```
/
├─ apps/
│  ├─ server/          Fastify app
│  │  └─ src/
│  │     ├─ config/    env schema (zod) and loadConfig
│  │     ├─ db/        schema, migrations, client
│  │     ├─ modules/   curriculum (units), stories, library (Words/Grammar API), profiles, wordlist
│  │     ├─ providers/ llm/ (content scripts only)
│  │     ├─ prompts/   story, story-translate, story-grammar, style
│  │     └─ lib/       text (tokenize, lemma candidates, phrases), csv, errors
│  └─ web/             React app: features/stories, words, grammar, library (shared UI)
├─ packages/
│  └─ shared/          zod schemas, sentence splitting, shared types
├─ curriculum/         units/, stories/, story-translations/, story-grammar/ (see its README)
├─ data/profiles/      Oxford 5000, CEFR-J/Octanove vocabulary, CEFR-J grammar profile
├─ scripts/            backup, restore, docker-start.sh
├─ Dockerfile          app image (API + built web); `docker compose up -d` runs everything
├─ docker-compose.yml  postgres + app (http://localhost:8080)
├─ CLAUDE.md
└─ README.md
```

## Commands

| Command                         | What it does                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------ |
| `docker compose up -d`          | Run the whole app (Postgres + app on http://localhost:8080), no `.env` needed        |
| `docker compose up -d postgres` | Only Postgres 16 on `127.0.0.1:5433` (volume `engt-pgdata`), for development         |
| `pnpm dev`                      | Server (tsx watch, :3001) and web (Vite, http://localhost:5173) together             |
| `pnpm build`                    | Build all packages                                                                   |
| `pnpm static:export`            | Write the static site data (JSON) into `apps/web/public/data`; web dev/build run it  |
| `pnpm lint`                     | ESLint (flat config, type-aware)                                                     |
| `pnpm typecheck`                | `tsc --noEmit` in every package                                                      |
| `pnpm test`                     | All Vitest projects: server, server-int (needs Docker), web, shared                  |
| `pnpm test:unit`                | Unit tests only (no Docker)                                                          |
| `pnpm test:int`                 | Integration tests only (`*.int.test.ts`, Postgres via Testcontainers)                |
| `pnpm db:generate`              | Generate a SQL migration from `apps/server/src/db/schema` (drizzle-kit)              |
| `pnpm db:migrate`               | Apply migrations to `DATABASE_URL`                                                   |
| `pnpm format`                   | Prettier write                                                                       |
| `pnpm curriculum:sync`          | Load units, stories, translations and grammar; rebuild the Words/Grammar indexes     |
| `pnpm profiles:import`          | Load Oxford 5000 + CEFR-J/Octanove word levels and the grammar profile               |
| `pnpm stories:generate`         | Generate stories (`--count`, `--levels`, `--reedit`); also translates new ones (key) |
| `pnpm stories:translate`        | Precompute reader translations for stories without a current one (`--force`) (key)   |
| `pnpm stories:grammar`          | Precompute the grammar items each story uses (`--force`) (key)                       |
| `pnpm backup`                   | DB dump (pg_dump in the container) into `backups/<timestamp>/`                       |
| `pnpm restore <dir>`            | Restore a backup (`--db <name>`)                                                     |

"(key)" = needs `ANTHROPIC_API_KEY` in `.env`; nothing else does.

### Database and tests

- Schema: `apps/server/src/db/schema/index.ts`. After changing it run `pnpm db:generate` and
  commit the generated files in `src/db/migrations` (never edit applied migrations). drizzle-kit
  asks about renames when tables are added and dropped in one go; split such changes into two
  migrations, and run it with `</dev/null`.
- Client: `createDbClient(url)` in `src/db/client.ts` returns `{ db, sql, close }`.
- Integration tests are named `*.int.test.ts`. Call `useTestDb()` at the top of the file: one
  container per run (`src/test/global-setup.ts`), migrations applied once, all `public` tables
  truncated before each test, files run sequentially.

## Technical notes

- Node >= 22 (Node 24 works). TypeScript is pinned to `~6.0` because typescript-eslint does not
  support TypeScript 7 yet. Do not bump it without checking typescript-eslint's peer range.
- `@engt/shared` is consumed from source in dev, tests, typecheck and the Docker image through the
  custom export condition `source` (`customConditions` in `tsconfig.base.json`,
  `resolve.conditions` in Vite and Vitest, `--conditions=source` for tsx). Every
  `vitest.config.ts` must set both `resolve.conditions` and `ssr.resolve.conditions`, otherwise
  tests silently load a stale `packages/shared/dist`.
- Server: `buildApp(config, deps)` in `apps/server/src/app.ts` builds the app without listening
  (tests use `app.inject`). Every error leaves as `{ error: { code, message, details? } }`
  (schema in `packages/shared/src/http.ts`); throw `AppError` for expected failures. With
  `WEB_DIR` set (Docker) the server also serves the built web app with an SPA fallback.
- Docker: the image runs from source with tsx; `scripts/docker-start.sh` migrates, imports the
  profiles, syncs the curriculum (all idempotent) and starts the server.
- fastify-type-provider-zod v7, postgres (porsager) v4, zod v4 (`z.url()`, `code: 'custom'`).
- Server uses NodeNext resolution: relative imports need the `.js` extension.
- The server loads the repo-root `.env` via `process.loadEnvFile`; variables already set win.

## Architecture notes

- **Stories** (`modules/stories`, `curriculum/stories/*.json`): graded reading stories for
  Oxford 5000 coverage. `pnpm stories:generate` = writer prompt (`prompts/story.ts`, candidates
  from `pickCandidates`: least-covered Oxford words of the story's band) + editor prompt
  (naturalness, no "word showcase" sentences); `coverage.ts` checks which words really occur.
  The register for all prompts is in `prompts/style.ts`: natural, casual American English, not
  textbook, not posh British.
- **Reader translation** (precomputed): `pnpm stories:translate` (fast tier,
  `prompts/story-translate.ts`) writes `curriculum/story-translations/<id>.json`: sentences per
  paragraph from shared `splitSentences`, each with `ru`, in-context `words` by `wordKey`, and
  `phrases`. Web `StoryText`: tap a word, or select text for sentence translations.
- **Grammar per story** (precomputed): `pnpm stories:grammar` (main tier, cached system prompt
  with the whole profile, `prompts/story-grammar.ts`) writes `curriculum/story-grammar/<id>.json`
  with the item code, sentence and the evidence words (checked against the sentence) and a
  `text_hash`. Translations and grammar of edited stories are stale and skipped by the sync.
- **Sync** (`curriculum:sync`): units → `units`; stories (+ translation) → `stories`;
  `syncStoryLibrary` rebuilds `story_words` (pure `stories/words.ts`: every inflection via
  `lemmaCandidates`, first sentence, token, Russian) and `story_grammar`.
- **Static site** (GitHub Pages, `.github/workflows/pages.yml`, `BASE_PATH=/english/`): the web
  app reads only JSON files under `data/` (paths in shared `STATIC_PATHS`), written from
  `curriculum/` and `data/profiles` by `pnpm static:export` (pure `modules/static/build.ts`, no
  database). "Read" marks live in localStorage (`features/stories/read-marks.ts`). `404.html` is
  a copy of `index.html` for deep links on Pages.
- **API** (no longer used by the web app): `/api/stories`, `/api/stories/:id`, `PUT /api/stories/:id/read` (`story_reads`);
  `/api/words`, `/api/words/:word`, `/api/grammar`, `/api/grammar/:code`
  (`modules/library/routes.ts`); `/api/health`.
- **Web**: three tabs. Stories = reading path (pure `features/stories/path.ts`: level by level,
  then 4 topic blocks in unit order; "next up" = first story not marked read). Words and Grammar
  share `features/library` (filters, story references with the highlighted part).
- **Profiles** (`modules/profiles`): `data/profiles` holds the Oxford 5000 (`oxford-5000.csv`,
  A1–C1; its levels win, `vocab_levels.source = 'oxford'`), the CEFR-J vocabulary (A1–B2),
  Octanove (C1–C2) and the CEFR-J grammar profile (262 items after merging sentence types; level =
  EGP column first, then Core Inventory, then CEFR-J; licences in its README).
