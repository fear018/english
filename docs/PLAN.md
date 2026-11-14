# English Speaking Trainer: Development Plan

Personal web app for learning spoken English (B1 to B2) through real-time voice dialog with an AI partner, structured by Cambridge-style grammar and vocabulary targets, plus a vlog mode with a live AI co-host.

Single user, runs only on the local machine (`localhost`). Built step by step with Claude Code, one task at a time.

---

## 1. Product summary

| Mode     | Purpose                                                                               | AI behaviour                                                                                        |
| -------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Practice | Daily 15 to 20 min session on one unit (grammar point + 8 to 12 words)                | Warm-up drill, then free voice dialog steered toward unit targets, tiered hints that fade over time |
| Vlog     | Recording a life vlog (day, work, routine) on the unit's theme with the laptop camera | Prep dialog, outline, live co-host overlay with short hints and story arc, post-recording analysis  |
| Review   | Spaced repetition of words and own corrected mistakes                                 | Due cards, spoken or typed answers                                                                  |
| Progress | See improvement over weeks                                                            | Metrics per session and per vlog, first vs latest comparison                                        |

Weekly loop: Mon to Thu Practice on the unit, Fri vlog on the same theme, Review daily.

Only the user speaks. The AI never talks: its replies, questions and hints appear as text on screen, the user reads them and answers by voice.

---

## 2. Decisions to confirm before implementation

| #    | Decision                 | Proposed                                                                                                                                                                                                                                        | Alternative                                                   |
| ---- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| D-01 | Frontend                 | React + Vite SPA + TypeScript                                                                                                                                                                                                                   | Next.js (not needed, backend is Fastify)                      |
| D-02 | ORM                      | Drizzle ORM + drizzle-kit migrations                                                                                                                                                                                                            | Prisma                                                        |
| D-03 | Speech-to-text           | Deepgram streaming API behind an `SttProvider` interface                                                                                                                                                                                        | OpenAI realtime transcription; local Whisper (higher latency) |
| D-04 | LLM                      | Anthropic Claude. `LLM_MODEL_FAST` (Haiku 5.5) for dialog replies, hints, classification, summaries, story arc. `LLM_MODEL_MAIN` (Sonnet 5.5) only for post-session and post-vlog analysis. Model names in env, so either can be switched later | Sonnet for dialog replies (higher cost)                       |
| D-08 | Audio sent to STT        | Browser voice activity detection (VAD): only speech plus a short silence tail is sent to Deepgram, so reading time is not billed                                                                                                                | Stream the mic continuously                                   |
| D-05 | Vlog recording           | In-app video + audio recording with the laptop camera, hint overlay not recorded                                                                                                                                                                | Audio-only in app, film on another device                     |
| D-06 | Vocabulary level control | Prompt instruction + optional CSV word list (word, pos, CEFR level) supplied by you                                                                                                                                                             | Prompt only                                                   |
| D-07 | Curriculum content       | Claude Code drafts 4 units in the curriculum JSON format, you review and edit. No scraping of Cambridge sites                                                                                                                                   | Write units fully by hand                                     |

---

## 3. Stack

| Layer           | Choice                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Language        | TypeScript (strict) everywhere                                                                                    |
| Runtime         | Node.js 22 LTS                                                                                                    |
| Package manager | pnpm workspaces (monorepo)                                                                                        |
| Backend         | Fastify 5, `@fastify/websocket`, `fastify-type-provider-zod`, pino                                                |
| Validation      | zod (shared schemas between server and web)                                                                       |
| Database        | PostgreSQL 16 in Docker, Drizzle ORM, drizzle-kit                                                                 |
| Frontend        | React 19, Vite, React Router, TanStack Query, Zustand (live session state), Tailwind CSS, Recharts                |
| Audio           | AudioWorklet (PCM16, 16 kHz mono), `@ricky0123/vad-web` (Silero VAD in the browser), MediaRecorder for recordings |
| STT             | Deepgram streaming (interim results, endpointing, utterance end, word timestamps)                                 |
| LLM             | `@anthropic-ai/sdk`                                                                                               |
| NLP utils       | `wink-lemmatizer` (or similar) for lemma matching, own token-set similarity                                       |
| Testing         | Vitest, Testcontainers (Postgres)                                                                                 |
| Lint / format   | ESLint (flat config, typescript-eslint), Prettier                                                                 |
| Infra           | Docker Compose for Postgres only. Server and web run with `pnpm dev`                                              |

---

## 4. Architecture

```
Browser on localhost (React, Vite dev server)
  ├─ Mic → AudioWorklet → VAD gate → PCM16 chunks ──┐
  ├─ Camera + mic → MediaRecorder (vlog)  │  WebSocket /ws/sessions/:id
  ├─ AI replies and hints as text         │  (binary audio + JSON events)
  └─ REST (TanStack Query)                │  Vite proxies /api and /ws to the server
                                          ▼
Fastify server (localhost)
  ├─ Session gateway (WS) ── SttProvider (Deepgram adapter | mock)
  ├─ Session state machine (turn-taking, barge-in)
  ├─ Conversation engine (context builder, rolling summary, partner reply)
  ├─ Hint engine (triggers, generation, tracking, fading)
  ├─ Target tracker (vocab lemma match, grammar classification)
  ├─ Analysis jobs (post-session, post-vlog)
  ├─ SRS engine
  └─ LlmClient (Anthropic | mock) ── llm_calls log
                                          │
                                          ▼
PostgreSQL (Docker)        Local media folder (recordings)
```

API keys stay on the server. The server proxies audio to the STT provider. Mic and camera work without HTTPS because the app runs on `localhost`.

---

## 5. Repository layout

```
/
├─ apps/
│  ├─ server/          Fastify app
│  │  └─ src/
│  │     ├─ config/
│  │     ├─ db/        schema, migrations, client
│  │     ├─ modules/   curriculum, sessions, hints, targets, analysis, review, vlog, metrics, settings
│  │     ├─ providers/ llm/, stt/
│  │     ├─ prompts/
│  │     └─ lib/       similarity, lemmatizer, time
│  └─ web/             React app
│     └─ src/
│        ├─ pages/
│        ├─ features/  practice, vlog, review, progress, settings
│        ├─ audio/     worklet, mic hook, recorder
│        └─ api/
├─ packages/
│  └─ shared/          zod schemas, WS protocol, shared types
├─ curriculum/
│  └─ units/           unit JSON files
├─ scripts/            backup, curriculum sync, wordlist import
├─ docker-compose.yml  Postgres only
├─ CLAUDE.md
└─ README.md
```

---

## 6. Implementation conventions (copy into CLAUDE.md)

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

---

## 7. Data model

| Table            | Purpose                     | Key columns                                                                                             |
| ---------------- | --------------------------- | ------------------------------------------------------------------------------------------------------- |
| settings         | Single row of user settings | level, cohost_style, hint_silence_ms, max_l3_hints, practice_days, vlog_day                             |
| units            | Curriculum units            | id, order, title, level, vlog_theme, conversation_topics, warmup_prompts                                |
| grammar_targets  | Grammar points per unit     | id, unit_id, name, reference, description, examples, detection_hint                                     |
| vocab_targets    | Words per unit              | id, unit_id, lemma, pos, example                                                                        |
| unit_progress    | Status per unit             | unit_id, status (locked, active, completed), practice_sessions, completed_at                            |
| sessions         | Any live session            | id, mode (practice, vlog_prep, vlog_record), unit_id, status, started_at, ended_at, rolling_summary     |
| utterances       | Final transcript segments   | id, session_id, speaker (user, ai), turn_index, text, start_ms, end_ms, words (jsonb, timestamps)       |
| hints            | Every hint shown            | id, session_id, turn_index, level, text, status (active, used, partial, ignored), shown_at, resolved_at |
| target_usages    | Detected target use         | id, session_id, utterance_id, target_type, target_id, correct, excerpt                                  |
| session_analyses | Post-session result         | session_id, status, errors, rewrites, new_vocab, cleaned_transcript, model                              |
| session_metrics  | Computed metrics            | session_id, speaking_ms, words, wpm, unique_lemmas, errors_per_100, l3_share, target_accuracy           |
| learner_profile  | Aggregated weak spots       | recurring_errors (jsonb), updated_at                                                                    |
| review_items     | SRS cards                   | id, type (word, correction), front, back, source_session_id, ease, interval_days, reps, lapses, due_at  |
| review_logs      | SRS answer history          | review_item_id, grade, reviewed_at                                                                      |
| vlog_outlines    | Outline per vlog            | session_id, opening, points (jsonb), closing                                                            |
| recordings       | Vlog media                  | id, session_id, file_path, mime, duration_ms, size_bytes                                                |
| vocab_levels     | Optional CEFR word list     | word, pos, level                                                                                        |
| llm_calls        | Cost and latency log        | id, purpose, model, input_tokens, output_tokens, latency_ms, created_at                                 |

---

## 8. Core behaviour rules

### 8.1 Turn-taking (Practice and Vlog prep)

| #    | Rule                                                                                                                                                                                                       |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-01 | User turn ends on STT utterance end after silence of `turn_end_silence_ms` (default 1200).                                                                                                                 |
| R-02 | AI reply is 1 to 3 sentences, at the user's level, in the configured co-host style, and usually ends with a question that invites a unit target.                                                           |
| R-03 | AI replies are text only. User turn starts as soon as the reply has started to appear; if the user starts speaking before it finishes, the reply keeps rendering and the speech counts as the user's turn. |
| R-04 | AI never repeats a question it already asked in the session.                                                                                                                                               |

### 8.1a Audio gating (VAD)

| #    | Rule                                                                                                                                                             |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-05 | Audio is sent to STT only while VAD detects speech.                                                                                                              |
| R-06 | A pre-roll buffer of `vad_preroll_ms` (default 300) is sent when speech starts, so the first word is not cut.                                                    |
| R-07 | After speech ends, audio keeps flowing for `vad_tail_ms` (default 1500, must be greater than `turn_end_silence_ms`), so STT can detect the end of the utterance. |
| R-08 | While no audio is sent, the server sends STT keepalive messages so the stream stays open for the whole session.                                                  |
| R-09 | Hint silence timers (R-10) and vlog pause timers (R-41) are driven by VAD speech/silence events, not by STT.                                                     |

### 8.2 Hints (Practice)

| #    | Rule                                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| R-10 | A hint is triggered by silence of `hint_silence_ms` (default 3000) in user turn, or by manual request (Space key or button). |
| R-11 | First hint in a turn is level 1. Each next trigger in the same turn escalates: 1 → 2 → 3.                                    |
| R-12 | Level 1: keyword or idea (max 4 words). Level 2: sentence starter (max 8 words). Level 3: full sentence (max 20 words).      |
| R-13 | Level 3 hints are capped per session by `max_l3_hints` (default 5). After the cap, escalation stops at level 2.              |
| R-14 | A shown hint is never replaced while the user is speaking. It is resolved when the user's utterance ends.                    |
| R-15 | A new hint is rejected and regenerated once if its similarity to any earlier hint or recent user utterance is ≥ 0.7.         |
| R-16 | Hints relate to the last AI question and use unit targets where natural.                                                     |

### 8.3 Suggestion tracking

| Hint level | Used                                                              | Partial                   | Ignored   |
| ---------- | ----------------------------------------------------------------- | ------------------------- | --------- |
| 1          | Keyword lemma appears in the utterance                            | n/a                       | Otherwise |
| 2          | Starter's content words appear in the first half of the utterance | Some content words appear | Otherwise |
| 3          | Token-set similarity ≥ 0.6                                        | 0.3 to 0.6                | < 0.3     |

### 8.4 Fading

| #    | Rule                                                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------- |
| R-20 | If the user used at most 1 level 3 hint in each of the last 2 sessions of the same unit, `max_l3_hints` for the next session is 2. |
| R-21 | If the user used 0 level 3 hints in the last 3 sessions, level 3 is available only on manual request.                              |

### 8.5 Unit completion

| #    | Rule                                                                                                                                                                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R-30 | A unit is completed when: each grammar target is used correctly at least 5 times across the unit's sessions, at least 70% of vocab targets are used at least once, and at least 3 practice sessions are done. |
| R-31 | Completing a unit unlocks the next unit. The vlog for a unit is available from the start of the unit.                                                                                                         |

### 8.6 Vlog co-host

| #    | Rule                                                                                                                |
| ---- | ------------------------------------------------------------------------------------------------------------------- |
| R-40 | Overlay shows one line only, max 8 words, large font.                                                               |
| R-41 | On pause ≥ `vlog_pause_ms` (default 2500), overlay shows the next outline point or a connector phrase.              |
| R-42 | Story arc order: opening → outline points → personal reaction or twist → closing. The current point is highlighted. |
| R-43 | Overlay is never part of the recorded video.                                                                        |

---

## 9. Task plan

Format per task: Depends on, Goal, Do, Done when.

### Phase 0. Foundation

#### T-01 Monorepo scaffold

Depends on: none
Goal: Empty but working monorepo.
Do:

1. pnpm workspaces with `apps/server`, `apps/web`, `packages/shared`.
2. Base `tsconfig` (strict, ES2023, NodeNext for server, bundler resolution for web), project references.
3. ESLint flat config with typescript-eslint, Prettier, Vitest at root.
4. Root scripts: `dev` (server + web together), `build`, `lint`, `typecheck`, `test`, `format`.
   Done when:

- All root scripts run and pass on the empty project.
- A trivial test in each package passes.

#### T-02 Postgres in Docker

Depends on: T-01
Goal: Local database with one command.
Do:

1. `docker-compose.yml` with Postgres 16 only, named volume, healthcheck.
2. `.env.example` with all variables used in the project (filled in as tasks add them).
   Done when:

- `docker compose up -d` starts a healthy database reachable from the host.

#### T-03 Config module

Depends on: T-01
Goal: Typed, validated configuration.
Do:

1. zod schema for env: `DATABASE_URL`, `ANTHROPIC_API_KEY`, `DEEPGRAM_API_KEY`, `LLM_MODEL_FAST` (default `claude-haiku-5-5`), `LLM_MODEL_MAIN` (default `claude-sonnet-5-5`), `STT_MODEL`, `MOCK_PROVIDERS`, `MEDIA_DIR`, thresholds from section 8 with defaults.
2. Server fails on start with a readable message if config is invalid. API keys are optional when `MOCK_PROVIDERS=true`.
   Done when:

- Unit tests cover valid config, missing key, and mock mode.

#### T-04 CLAUDE.md

Depends on: T-01
Goal: Rules for future tasks.
Do:

1. Copy section 6 of this plan into `CLAUDE.md`, plus repo layout and commands.
   Done when:

- File exists and matches the plan.

### Phase 1. Server base

#### T-05 Fastify app factory

Depends on: T-03
Goal: Testable server skeleton.
Do:

1. `buildApp(config)` factory: pino logger, zod type provider, global error handler with consistent error JSON.
2. `GET /api/health` returns status and DB connectivity.
   Done when:

- Tests with `app.inject` cover health and error format.

#### T-06 Database layer

Depends on: T-02, T-05
Goal: DB client, migrations, test helper.
Do:

1. Drizzle with `postgres` driver, drizzle-kit config, `pnpm db:generate` and `pnpm db:migrate`.
2. Test helper that starts Postgres via Testcontainers, runs migrations, and truncates tables between tests.
   Done when:

- A sample integration test writes and reads a row.

#### T-07 Schema v1

Depends on: T-06
Goal: All tables from section 7.
Do:

1. Drizzle schema for every table in section 7 with foreign keys, enums, indexes on `session_id`, `due_at`, `unit_id`.
2. Generate and apply the first migration. Seed one `settings` row.
   Done when:

- Migration applies on a clean DB; schema test checks all tables exist.

#### T-08 LLM client

Depends on: T-05, T-07
Goal: One way to call models.
Do:

1. `LlmClient` interface: `complete`, `stream` (async iterator of text deltas), `completeJson(schema)`.
2. Anthropic implementation with retries on transient errors and timeouts.
3. `completeJson`: parse, validate with zod, one repair retry on failure.
4. Every call writes a row to `llm_calls` (purpose, model, tokens, latency).
5. Mock implementation returning scripted responses, used when `MOCK_PROVIDERS=true`.
   Done when:

- Tests cover JSON validation, repair retry, logging, mock mode.

#### T-09 Prompt module

Depends on: T-08
Goal: Prompts as code.
Do:

1. Folder structure, a `PromptDefinition` type (id, version, render function, output schema if JSON).
2. Snapshot test helper.
   Done when:

- One example prompt with a passing snapshot test.

### Phase 2. Web base

#### T-10 Web app scaffold

Depends on: T-01
Goal: Navigable empty app.
Do:

1. Vite + React + TypeScript, Tailwind, React Router, TanStack Query.
2. Vite dev proxy for `/api` and `/ws` to the Fastify server.
3. Typed API client using schemas from `packages/shared`.
4. Layout with navigation: Today, Practice, Vlog, Review, Progress, Settings (empty pages). Desktop layout only.
   Done when:

- App runs with `pnpm dev`, all pages reachable, lint and typecheck pass.

#### T-11 Settings

Depends on: T-07, T-10
Goal: Edit user settings.
Do:

1. `GET /api/settings`, `PUT /api/settings` with zod validation.
2. Settings page: level (B1, B2), co-host style (free text description of manner), hint silence, max level 3 hints, practice days, vlog day.
   Done when:

- Settings persist across reloads; API tests pass.

### Phase 3. Curriculum

#### T-12 Curriculum format

Depends on: T-01
Goal: Validated unit files.
Do:

1. zod schema in `packages/shared` for a unit: id, order, title, level, vlog_theme, conversation_topics, warmup_prompts, grammar_targets (id, name, reference, description, examples, detection_hint), vocab_targets (lemma, pos, example).
2. Short authoring guide in `curriculum/README.md`.
   Done when:

- Schema tests with one valid and several invalid samples.

#### T-13 Draft 4 units

Depends on: T-12
Goal: First content.
Do:

1. Write 4 B1 units as JSON: (1) daily routine: Present Simple + adverbs of frequency; (2) what happened today: Past Simple + Past Continuous; (3) work: Present Perfect (just, already, yet); (4) weekend plans: going to, will, Present Continuous for plans.
2. Each unit: 1 to 2 grammar targets, 10 vocab targets, 5 conversation topics, 6 warm-up prompts, vlog theme.
   Done when:

- Files pass schema validation. Stop here for user review of content before continuing.

#### T-14 Curriculum sync

Depends on: T-07, T-12
Goal: Files to DB.
Do:

1. `pnpm curriculum:sync` validates all files and upserts units and targets. Removed targets are soft-deleted, not hard-deleted, so history stays valid.
2. First unit gets `unit_progress.status = active`, others `locked`, only if no progress exists.
   Done when:

- Integration test: sync twice is idempotent; edited file updates DB.

#### T-15 Units API and progress

Depends on: T-14
Goal: Unit list with status.
Do:

1. `GET /api/units` with status and progress numbers (sessions done, grammar correct counts, vocab coverage).
2. `GET /api/units/:id` with targets.
3. Pure function `evaluateUnitCompletion` implementing R-30, R-31.
   Done when:

- Unit tests for completion rules; API tests pass.

#### T-16 Optional CEFR word list

Depends on: T-07
Goal: Level check if a list is provided.
Do:

1. `pnpm wordlist:import <csv>` loads `word,pos,level` into `vocab_levels`.
2. `findWordsAboveLevel(text, maxLevel)` using lemmas. Returns empty result when the table is empty.
   Done when:

- Tests with a small fixture CSV.

### Phase 4. Audio and speech-to-text

#### T-17 Mic capture

Depends on: T-10
Goal: Clean audio stream from the browser.
Do:

1. AudioWorklet that converts to 16 kHz mono PCM16 and emits 100 ms chunks.
2. VAD gate with `@ricky0123/vad-web` implementing R-05 to R-07 (pre-roll ring buffer, silence tail). Emits `speech_start` and `speech_end` events for the client.
3. `useMicStream` hook: permission request, start, stop, error states, input level for a meter, VAD state.
4. VAD thresholds and timings come from settings with the defaults in section 8.1a.
   Done when:

- Manual check: level meter reacts to voice, nothing is sent during silence, first and last words are not cut.
- Unit tests for downsampling and for the pre-roll and tail logic (fed with synthetic VAD events).

#### T-18 WebSocket protocol

Depends on: T-01
Goal: One typed contract for live sessions.
Do:

1. In `packages/shared`, zod discriminated unions:
   - client → server: binary audio frames; JSON `start`, `stop`, `hint_request`, `speech_start`, `speech_end`.
   - server → client: `transcript_interim`, `transcript_final`, `utterance_end`, `turn_state`, `ai_reply_delta`, `ai_reply_done`, `hint`, `hint_status`, `target_hit`, `outline_progress`, `error`.
     Done when:

- Schema tests for each message type.

#### T-19 STT provider

Depends on: T-03, T-18
Goal: Streaming transcription behind an interface.
Do:

1. `SttProvider` interface: open stream, push audio, events for interim, final (with word timestamps), utterance end, close.
2. Deepgram adapter: interim results, endpointing, utterance end, reconnect once on drop. Sends keepalive messages whenever no audio has been pushed for a few seconds (R-08).
3. Mock adapter that replays a fixture script of timed transcript events.
   Done when:

- Tests with the mock adapter; manual check with a real key.

#### T-20 Session gateway

Depends on: T-07, T-19
Goal: Live sessions end to end on the server.
Do:

1. `POST /api/sessions { mode, unitId }`, `POST /api/sessions/:id/end`, `GET /api/sessions/:id`.
2. WS route `/ws/sessions/:id`: validates session, opens STT stream, forwards audio, persists final user utterances, emits events.
3. Clean shutdown on disconnect or end.
   Done when:

- Integration test with mock STT: audio in, final utterances stored, events received in order.

#### T-21 Live transcript view

Depends on: T-17, T-20
Goal: See what the system hears.
Do:

1. Session client hook that connects WS, streams mic audio, and keeps transcript state in Zustand.
2. Collapsible transcript panel (interim in grey, final in normal text), reused in all modes.
   Done when:

- Manual check: speaking shows interim then final text.

**Milestone M1: you can talk and see a live transcript.**

### Phase 5. Practice conversation

#### T-22 Session state machine

Depends on: T-18
Goal: Turn-taking logic in one place.
Do:

1. Pure module with states `idle`, `ai_replying`, `user_turn`, `processing`, `ended` and events from STT, the reply stream and controls.
2. Implement R-01, R-03.
   Done when:

- Unit tests for all transitions including speech that starts while a reply is still rendering.

#### T-23 Context builder

Depends on: T-15, T-22
Goal: Compact, relevant prompt input.
Do:

1. Builds: unit targets with hit counts, learner level, co-host style, top recurring errors from `learner_profile`, rolling summary, recent turns verbatim within a token budget, hints already shown, AI questions already asked.
   Done when:

- Unit tests for budget trimming and content selection.

#### T-24 Rolling summary

Depends on: T-08, T-23
Goal: Long sessions stay coherent.
Do:

1. Every 6 turns, or when the verbatim window overflows, summarize older turns with the fast model and store in `sessions.rolling_summary`.
   Done when:

- Test with mock LLM: summary updates at the right moments.

#### T-25 Partner reply

Depends on: T-09, T-23, T-16
Goal: AI speaks back.
Do:

1. On user turn end, stream the reply from `LLM_MODEL_FAST` following R-02 and R-04.
2. If a word list is loaded and the reply has words more than one level above the user's, regenerate once.
3. Persist AI utterance, send deltas to the client. Log latency from utterance end to first token.
   Done when:

- Tests with mock LLM; prompt snapshot test.

#### T-26 AI reply view

Depends on: T-21, T-25
Goal: Read the AI partner's replies comfortably.
Do:

1. Render reply deltas as they stream, large readable font, latest reply in focus, earlier turns scroll up.
2. Clear "Your turn" indicator driven by `turn_state`.
   Done when:

- Manual check: reply appears as it streams, turn indicator matches R-03.

#### T-27 Warm-up drill

Depends on: T-25
Goal: Controlled practice before free talk.
Do:

1. First 2 minutes of a practice session: AI asks unit warm-up prompts one by one, gives one-line feedback per answer (correct, or corrected version).
2. Then switches to free dialog on a conversation topic from the unit.
   Done when:

- Test with mock providers: warm-up runs, then transitions.

#### T-28 Practice screen

Depends on: T-11, T-26, T-27
Goal: Usable practice UI.
Do:

1. Unit header with targets checklist, AI message area, hint card placeholder, mic button, turn indicator, timer, End button.
2. Start practice from the active unit.
   Done when:

- Manual check: you speak, the AI replies in text, the dialog runs for 10 minutes without errors.

**Milestone M2: you can hold a dialog with the AI on a unit topic (you speak, it replies in text).**

### Phase 6. Hints

#### T-29 Similarity utils

Depends on: T-01
Goal: Text matching building blocks.
Do:

1. Normalize, tokenize, lemmatize, content-word filter, token-set similarity (0 to 1).
   Done when:

- Unit tests with realistic spoken-text cases (fillers, contractions, word order changes).

#### T-30 Hint triggers

Depends on: T-22
Goal: When to show which level.
Do:

1. Pure module implementing R-09, R-10, R-11, R-13 with the session's effective L3 cap.
   Done when:

- Unit tests for silence trigger, manual trigger, escalation, cap.

#### T-31 Hint generation

Depends on: T-09, T-23, T-29, T-30
Goal: Useful hints fast.
Do:

1. One prompt per level, fast model, JSON output `{ level, text, targetIds }`.
2. Enforce R-12 lengths, R-15 rejection and one retry, R-16.
3. Persist hint, emit `hint`. Log latency from trigger to emit.
   Done when:

- Tests with mock LLM for each level, rejection path, length limits.

#### T-32 Suggestion tracking

Depends on: T-29, T-31
Goal: Know which hints were used.
Do:

1. On each final user utterance, resolve active hints per section 8.3 (R-14).
2. Persist status, emit `hint_status`. UI shows used hints as done and clears the card.
   Done when:

- Unit tests for each level and outcome.

#### T-33 Fading

Depends on: T-32
Goal: Fewer full sentences over time.
Do:

1. On session start, compute effective L3 cap and manual-only mode from history (R-20, R-21).
   Done when:

- Unit tests with history fixtures.

### Phase 7. Target tracking

#### T-34 Vocab detection

Depends on: T-29
Goal: Live word hits.
Do:

1. Lemma match of unit vocab targets in each final user utterance. Persist `target_usages`, emit `target_hit`.
   Done when:

- Unit tests including inflected forms.

#### T-35 Grammar detection

Depends on: T-08, T-34
Goal: Live grammar hits with correctness.
Do:

1. Async per user turn with the fast model: which grammar targets were used, correct or not, excerpt. Uses `detection_hint` from the unit.
2. Persist, emit `target_hit`. Checklist in the practice screen updates live with correct counts.
   Done when:

- Tests with mock LLM; manual check on the practice screen.

**Milestone M3: daily practice is usable. Start using the app from here.**

### Phase 8. Post-session

#### T-36 Session analysis

Depends on: T-35
Goal: Feedback after each session.
Do:

1. On session end, run analysis with `LLM_MODEL_MAIN` over the user's utterances: errors (original, corrected, short explanation, category), up to 5 more natural rewrites, new vocabulary candidates.
2. Store in `session_analyses` with status `pending`, `done`, `failed`. Retry once on failure.
   Done when:

- Tests with mock LLM; prompt snapshot.

#### T-37 Metrics

Depends on: T-36
Goal: Numbers per session.
Do:

1. Compute `session_metrics`: speaking time, words, WPM, unique lemmas, errors per 100 words, share of level 3 hints, target accuracy.
   Done when:

- Unit tests with fixture transcripts.

#### T-38 Progress update and learner profile

Depends on: T-15, T-36
Goal: Learning state moves forward.
Do:

1. Recompute unit completion and unlock next unit.
2. Update `learner_profile.recurring_errors` (top categories with examples across recent sessions), used by T-23.
   Done when:

- Integration test: enough correct usages complete a unit.

#### T-39 Report screen

Depends on: T-37, T-38
Goal: See the result.
Do:

1. Summary metrics, hints by level and status, target usage, top 3 recurring errors, corrections list, new words with "Add to review" toggles.
   Done when:

- Manual check after a real session.

### Phase 9. Review

#### T-40 SRS engine

Depends on: T-07
Goal: Scheduling.
Do:

1. SM-2 based scheduler with grades Again, Hard, Good, Easy. Pure module.
2. `GET /api/review/due`, `POST /api/review/:id/grade`.
   Done when:

- Unit tests for interval progression and lapses.

#### T-41 Auto-add to review

Depends on: T-36, T-40
Goal: Cards from real mistakes.
Do:

1. Corrections from analysis become `correction` cards (front: wrong sentence, back: corrected + explanation).
2. Words selected in the report become `word` cards (front: word, back: meaning in context + example).
3. No duplicates.
   Done when:

- Integration test.

#### T-42 Review screen

Depends on: T-41
Goal: Daily review.
Do:

1. Due cards one by one, reveal back, grade.
2. For correction cards, optional spoken answer via mic compared with the corrected version using similarity.
   Done when:

- Manual check; due count updates.

**Milestone M4: full practice loop with reports and review.**

### Phase 10. Vlog mode

#### T-43 Vlog prep dialog

Depends on: T-28
Goal: Material for the vlog.
Do:

1. Session mode `vlog_prep`: AI asks 4 to 5 questions in text about your day or the unit's vlog theme, you answer by voice through the same pipeline. No hints, short replies.
   Done when:

- Manual check.

#### T-44 Outline

Depends on: T-43
Goal: Plan for the recording.
Do:

1. Generate outline from prep answers: opening, 3 to 4 points each with 1 to 2 useful phrases using unit targets, closing.
2. Editable in the UI, stored in `vlog_outlines`.
   Done when:

- Test with mock LLM; manual edit works.

#### T-45 Recording

Depends on: T-17, T-20
Goal: Record the vlog in the app with the laptop camera.
Do:

1. Camera + mic via `getUserMedia`, preview, MediaRecorder.
2. Same mic track also feeds the STT stream (session mode `vlog_record`).
3. Chunked upload to the server, saved in `MEDIA_DIR`, row in `recordings`.
   Done when:

- Manual check: 5 minute recording saved and playable, transcript stored.

#### T-46 Story arc tracking

Depends on: T-29, T-44, T-45
Goal: Know where you are in the outline.
Do:

1. Map each final utterance to outline points (similarity first, fast model fallback when unclear). Emit `outline_progress`.
   Done when:

- Unit tests with fixture transcript and outline.

#### T-47 Co-host overlay

Depends on: T-46
Goal: Live help while filming.
Do:

1. Overlay on the preview implementing R-40 to R-43: current point highlighted, next point or connector phrase on pause.
2. Overlay is a separate DOM layer and not part of the recorded stream.
   Done when:

- Manual check: overlay visible on screen, absent in the saved video.

#### T-48 Vlog analysis and exports

Depends on: T-36, T-45
Goal: Feedback and material for posting.
Do:

1. Same analysis as T-36 plus a cleaned transcript (corrected, your own voice kept).
2. Export cleaned transcript as Markdown and subtitles as SRT from word timestamps.
   Done when:

- Tests for SRT generation; manual check of exports.

#### T-49 Vlog library

Depends on: T-48
Goal: All vlogs in one place.
Do:

1. List of vlogs with date, unit, duration; detail page with video playback, transcript, report, downloads (video, Markdown, SRT).
   Done when:

- Manual check.

**Milestone M5: vlog mode works end to end.**

### Phase 11. Progress and weekly loop

#### T-50 Progress page

Depends on: T-37, T-48
Goal: See improvement.
Do:

1. Charts over time: WPM, unique lemmas, errors per 100 words, level 3 hint share, target accuracy. Separate series for practice and vlog.
2. First vs latest vlog comparison table.
   Done when:

- Manual check with seeded data.

#### T-51 Today screen

Depends on: T-15, T-40, T-49
Goal: One place to start the day.
Do:

1. Current unit and progress, today's planned activity from practice days and vlog day settings, due review count, streak.
   Done when:

- Manual check.

### Phase 12. Finishing

#### T-52 Backup script

Depends on: T-07
Goal: Do not lose progress and recordings.
Do:

1. `pnpm backup`: `pg_dump` of the database and archive of `MEDIA_DIR` into a dated folder. Restore instructions in README.
   Done when:

- Backup and restore tested once on a clean DB.

#### T-53 README

Depends on: T-51
Goal: Setup from zero.
Do:

1. Requirements, API keys, env, commands, curriculum authoring, backups.
   Done when:

- Fresh clone can be started by following the README only.

**Milestone M6: complete personal app.**

---

## 10. Milestones

| Milestone | After task | What you can do                                                       |
| --------- | ---------- | --------------------------------------------------------------------- |
| M1        | T-21       | Talk and see a live transcript                                        |
| M2        | T-28       | Dialog with the AI on a unit topic (you speak, it replies in text)    |
| M3        | T-35       | Daily practice with hints and live target tracking (start using here) |
| M4        | T-42       | Reports and spaced repetition review                                  |
| M5        | T-49       | Vlog prep, recording with co-host, analysis, exports                  |
| M6        | T-53       | Progress page, Today screen, backups, README                          |

---

## 11. Out of scope

AI voice (text-to-speech), hosting, auth, HTTPS, CI, production Docker images, phone or mobile layout, multi-user support, payments, social features, automatic publishing to video platforms, pronunciation scoring.
