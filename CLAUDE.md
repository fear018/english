# English Speaking Trainer

Personal, local-only (localhost, single user) web app for spoken English practice (B1 to B2).
The full spec and the task list live in [docs/PLAN.md](docs/PLAN.md). Work through it one task
(T-xx) at a time. Behaviour rules are referenced as R-xx (section 8 of the plan).

## Implementation conventions

1. One task = one commit set. Do not start the next task until the current one meets "Done when".
2. Every task ends with `pnpm lint`, `pnpm typecheck` and `pnpm test` passing.
3. TypeScript strict, no `any`, no non-null assertions without a comment explaining why.
4. All external input (HTTP, WS, env, LLM JSON, curriculum files) is validated with zod.
5. Shared types and the WS protocol live only in `packages/shared`.
6. Providers (LLM, STT) are used only through interfaces. Each has a mock implementation used in tests and when `MOCK_PROVIDERS=true`.
7. Business rules from section 8 live in pure, unit-tested modules, not in route handlers or React components.
8. Prompts are TypeScript functions in `apps/server/src/prompts`, one file per purpose, with a version constant. Snapshot-test the rendered prompt.
9. All thresholds from section 8 are config values with the defaults shown there.
10. The app is local and single-user: no auth, no hosting, no multi-user logic.
11. The AI never produces audio. All AI output is text on screen.
12. Do not add features, screens or dependencies that the task does not ask for. If something is unclear, stop and ask.

## Repository layout

```
/
├─ apps/
│  ├─ server/          Fastify app
│  │  └─ src/
│  │     ├─ config/    env schema (zod) and loadConfig
│  │     ├─ db/        schema, migrations, client
│  │     ├─ modules/   curriculum, sessions, hints, targets, analysis, review, vlog, metrics, settings
│  │     ├─ providers/ llm/, stt/
│  │     ├─ prompts/
│  │     └─ lib/       similarity, lemmatizer, time
│  └─ web/             React app
│     └─ src/
│        ├─ pages/
│        ├─ features/  stories, words, grammar (tabs); practice + report (story retelling)
│        ├─ audio/     worklet, mic hook, recorder
│        └─ api/
├─ packages/
│  └─ shared/          zod schemas, WS protocol, shared types
├─ curriculum/
│  └─ units/           unit JSON files
├─ scripts/            backup, curriculum sync, wordlist import
├─ docs/PLAN.md        full plan and task list
├─ docker-compose.yml  Postgres only
├─ CLAUDE.md
└─ README.md
```

## Commands

| Command                  | What it does                                                                                  |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `pnpm install`           | Install all workspace dependencies                                                            |
| `cp .env.example .env`   | Create local env (repo root). Add new variables to `.env.example` when a task introduces them |
| `docker compose up -d`   | Start Postgres 16 on `127.0.0.1:5433` (named volume `engt-pgdata`)                            |
| `pnpm dev`               | Run server (tsx watch) and web (Vite, http://localhost:5173) together                         |
| `pnpm build`             | Build all packages                                                                            |
| `pnpm lint`              | ESLint (flat config, type-aware)                                                              |
| `pnpm typecheck`         | `tsc --noEmit` in every package                                                               |
| `pnpm test`              | All Vitest projects: server, server-int (needs Docker), web, shared                           |
| `pnpm test:unit`         | Unit tests only (no Docker)                                                                   |
| `pnpm test:int`          | Integration tests only (`*.int.test.ts`, Postgres via Testcontainers)                         |
| `pnpm db:generate`       | Generate a SQL migration from `apps/server/src/db/schema` (drizzle-kit)                       |
| `pnpm db:migrate`        | Apply migrations to `DATABASE_URL`                                                            |
| `pnpm format`            | Prettier write                                                                                |
| `pnpm curriculum:sync`   | Validate and load `curriculum/units/*.json` into the DB                                       |
| `pnpm profiles:import`   | Load CEFR vocabulary A1–C2 and the grammar profile from `data/profiles`                       |
| `pnpm wordlist:import`   | Import an optional CEFR word list CSV (`word,pos,level`)                                      |
| `pnpm stories:generate`  | Generate reading stories (`--count`, `--levels`, `--reedit`), then `pnpm curriculum:sync`     |
| `pnpm stories:translate` | Precompute reader translations for stories without a current one (`--force`, `--limit`)       |
| `pnpm stories:grammar`   | Precompute which grammar profile items each story uses (main model, `--force`, `--limit`)     |
| `pnpm backup`            | DB dump (pg_dump in the container) + media archive into `backups/<timestamp>/`                |
| `pnpm restore <dir>`     | Restore a backup (`--db <name>`, `--no-media`)                                                |

### Database and tests

- Schema: `apps/server/src/db/schema/index.ts`. After changing it run `pnpm db:generate` and
  commit the generated files in `src/db/migrations` (never edit applied migrations).
- Client: `createDbClient(url)` in `src/db/client.ts` returns `{ db, sql, close }`.
- Integration tests are named `*.int.test.ts`. Call `useTestDb()` at the top of the file: one
  container per run (`src/test/global-setup.ts`), migrations applied once, all `public` tables
  truncated before each test, files run sequentially.

## Technical notes

- Node >= 22 (Node 24 works). TypeScript is pinned to `~6.0` because typescript-eslint does not
  support TypeScript 7 yet. Do not bump it without checking typescript-eslint's peer range.
- `@engt/shared` is consumed from source in dev, tests and typecheck through the custom export
  condition `source` (`customConditions` in `tsconfig.base.json`, `resolve.conditions` in Vite and
  Vitest, `--conditions=source` for tsx). Production builds resolve `dist/` instead, so
  `pnpm build` builds shared first. This replaces TypeScript project references.
  Vitest's node environment is SSR: every `vitest.config.ts` must set both `resolve.conditions`
  and `ssr.resolve.conditions`, otherwise tests silently load a stale `packages/shared/dist`.
- Server: `buildApp(config, deps)` in `apps/server/src/app.ts` builds the app without listening
  (tests use `app.inject`). Every error leaves as `{ error: { code, message, details? } }`
  (schema in `packages/shared/src/http.ts`); throw `AppError` for expected failures.
- fastify-type-provider-zod v7 and postgres (porsager) v4 are in use.
- Server uses NodeNext resolution: relative imports need the `.js` extension.
- The server loads the repo-root `.env` via `process.loadEnvFile`. Variables already set in the
  environment win.
- zod is v4 (`z.url()`, `code: 'custom'` issues, etc.).

## Architecture notes

- **Live sessions** (`apps/server/src/modules/sessions`): `LiveSession` owns one WebSocket
  connection: STT stream, turn-taking (`turn-machine.ts`, pure), utterance persistence and AI
  reply streaming. Mode behaviour lives in controllers (`controllers/practice.ts`,
  `vlog-prep.ts`, `vlog-record.ts`) implementing `ModeController`. `SessionService` keeps the
  registry and runs post-session hooks.
- **Post-session pipeline** (`modules/analysis/pipeline.ts`): analysis (main model) → metrics →
  correction cards → learner profile → unit progress. Runs in the background when a session ends;
  tests call `app.sessionService.drain()`.
- **Pure rule modules** (section 8): `hints/policy.ts`, `hints/tracking.ts`, `hints/fading.ts`,
  `units/completion.ts`, `review/srs.ts`, `conversation/context.ts`, `vlog/arc.ts`,
  `metrics/compute.ts`, `targets/vocab.ts`, `lib/text.ts` (similarity), web `audio/gate.ts`.
- **LLM**: `LlmService` (logging to `llm_calls`, JSON validation + one repair retry) over a
  transport (`AnthropicTransport` or `MockLlmTransport`). Fast tier = Haiku with thinking off and
  effort low (latency); main tier = Sonnet with effort high and refusal fallbacks.
  `MockLlmTransport.on(purpose, response)` scripts responses in tests.
- **STT**: `DeepgramSttProvider` (streaming WebSocket with keepalive and one reconnect;
  `transcribe()` for short clips). `smart_format` is off on purpose (keeps spoken numbers as words).
- **Audio** (web): AudioWorklet → 16 kHz PCM16 100 ms chunks → `AudioGate` (VAD pre-roll/tail).
  Vlog recording disables the gate so STT timestamps match the video (SRT); VAD events still drive
  pause detection. VAD assets are copied to `apps/web/public/vad` by `predev`/`prebuild`.
- Integration tests that need precise timing should wait for state (`expect.poll`,
  `TestSocket.waitFor`) rather than assume message timing.
- **CEFR profiles** (`modules/profiles`): `data/profiles` holds the Oxford 5000 (`oxford-5000.csv`,
  A1–C1; its levels win, `vocab_levels.source = 'oxford'`; the Grammar & Words page shows Oxford
  progress), the CEFR-J vocabulary (A1–B2),
  Octanove (C1–C2) and CEFR-J grammar profile CSVs (licences in its README). Grammar item level =
  EGP column first, then Core Inventory, then CEFR-J; 21 items have editorial levels. After each
  practice/vlog session `detectGrammarProfile` (main model) stores `grammar_item_usages` for items
  around the learner's level. The Grammar & Words page reads `/api/knowledge`.
- **Spoken style** (`apps/server/src/prompts/style.ts`): one register for every prompt — natural,
  casual American English (warm Silicon Valley vlogger vibe), not textbook, not posh British, no
  heavy slang. Change the register there, not in individual prompts. Curriculum text (topics,
  warm-up prompts, vocab examples) follows the same style; informal-but-correct forms ("gonna",
  contractions) are never errors. Warm-up feedback is a JSON decision (`needsFix`) so natural
  answers are praised, not "corrected".
- **Fix and repeat** (practice controller): after each real answer the fast model checks it
  (`prompts/correction.ts`). On errors the client gets `correction` (corrected + natural + notes);
  in `repeat` mode (settings.correctionMode) the controller returns no reply until the learner's
  next utterance matches (`isRepeatOf`, similarity ≥ 0.7), 2 attempts or `skip_correction`.
  Repetitions are not tracked as answers. Warm-up feedback uses the same check.
- **IELTS-style practice** (practice controller + pure `modules/ielts/monologue.ts`, `band.ts`):
  phases `warmup` (Part 1) → `cue_card` (prep, `MONOLOGUE_PREP_SECONDS`) → `monologue` (Part 2
  talk, up to `MONOLOGUE_SPEAK_SECONDS`, no AI replies/corrections/hints, nudges after
  `MONOLOGUE_NUDGE_MS` of silence, auto-end after an unanswered nudge once
  `MONOLOGUE_MIN_SECONDS` passed) → `discussion` (Part 3, partner prompt gets the unit's
  `discussion_questions`). The session `topic` is the rotated cue card title (`pickPracticeTopic`,
  `cardForTopic`). Random card mode: `POST /api/sessions/random-card` → `createRandomCardSession`
  (`pickRandomCard` over cards of active/completed units, skipping the last 15 practice topics; the
  session belongs to the card's unit). Curriculum: 20 units (17–20 are B2), 6 cards each, cards
  unique across units (loader test). Utterances store their `phase`. Client messages `start_monologue` /
  `end_monologue`; server messages `cue_card` / `monologue`. The analysis adds `criteria`
  (fluency, lexical, grammar bands snapped to 0.5 within 3–9, no pronunciation, labelled an
  estimate); metrics store `monologueWords`, `monologueMs`, `estimatedBand`. Units without cue
  cards go from the warm-up straight to the discussion.
- **Stories** (`modules/stories`, `curriculum/stories/*.json`, synced by `curriculum:sync`): graded
  reading stories for Oxford 5000 coverage. `pnpm stories:generate` = writer prompt
  (`prompts/story.ts`, candidates from `pickCandidates`: least-covered Oxford words of the story's
  band) + editor prompt (naturalness, no "word showcase" sentences); `coverage.ts` checks which
  words really occur. Reader translation is precomputed, no model calls while reading:
  `pnpm stories:translate` (fast tier, `prompts/story-translate.ts`) writes
  `curriculum/story-translations/<id>.json` (sentences per paragraph from shared `splitSentences`,
  each with `ru`, in-context `words` by `wordKey`, `phrases`); `curriculum:sync` stores it in
  `stories.translation` (stale ones, after a text edit, are skipped). New stories are translated by
  `stories:generate`. Web `StoryText`: tap a word, or select text for sentence translations. The Stories page is a
  reading path (pure `web/features/stories/path.ts`): level by level, then 4 topic blocks in unit
  order; "next up" = first story not retold yet. Retelling = practice session with `sessions.story_id` (no warm-up,
  card = story's retell points, `STORY_PREP_SECONDS`, discussion = story questions); excluded from
  unit session counts.
- **Web app = three tabs** (Stories, Words, Grammar; `/` redirects to `/stories`). The old
  Today/Practice/Vlog/Review/Progress/Grammar & Words/Settings pages were removed from the web;
  their server modules and APIs still exist (retelling uses the practice session, its report and
  the post-session pipeline).
- **Words & Grammar** (`modules/library/routes.ts`): `/api/words` (Oxford headwords, lowest level,
  story count, Russian from the first story) and `/api/words/:word`; `/api/grammar` (profile items
  with story counts) and `/api/grammar/:code`. Data: `story_words` (pure `stories/words.ts`, any
  inflection via `lemmaCandidates`, first sentence + token + reader translation) and
  `story_grammar` (from `curriculum/story-grammar/<id>.json`, made by `pnpm stories:grammar`:
  main model, cached system prompt with the whole profile, evidence words checked against the
  sentence, `text_hash` marks stale files). Both are rebuilt by `curriculum:sync`
  (`syncStoryLibrary`).
- **Model story** (`modules/materials`): generated on practice session creation from the session
  `topic` (a model answer to the session's cue card); the strict `modelStorySchema` is for the API, `modelStoryLlmSchema` (with preprocess)
  only for parsing model output — the response serializer cannot encode transforms.
