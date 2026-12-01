# English Speaking Trainer

Personal web app for spoken English practice (B1 → B2). You speak, an AI partner answers in
text on screen. Daily practice on curriculum units shaped like a relaxed IELTS Speaking test
(warm-up questions → a 1–2 minute talk on a cue card → a discussion), tiered hints and live
grammar and vocabulary tracking; a vlog mode with a live co-host overlay; session reports;
spaced-repetition review; progress charts.

Runs only on your machine (`localhost`), single user. The full spec is in
[docs/PLAN.md](docs/PLAN.md).

## Requirements

- Node.js 22 or newer (24 works) and pnpm 10 (`corepack enable` gives you pnpm)
- Docker (Docker Desktop on macOS) for PostgreSQL
- A recent Chrome or Edge (microphone, camera, AudioWorklet, MediaRecorder)
- API keys:
  - **Anthropic** (Claude) — https://console.anthropic.com
  - **Deepgram** (speech-to-text) — https://console.deepgram.com

Without keys you can still try the app with `MOCK_PROVIDERS=true`: the AI and speech
recognition are replaced by scripted mocks.

## Setup from zero

```bash
pnpm install
cp .env.example .env          # then fill in the keys (see below)
docker compose up -d --wait   # PostgreSQL 16 on 127.0.0.1:5433
pnpm db:migrate               # create tables
pnpm curriculum:sync          # load the units from curriculum/units
pnpm profiles:import          # CEFR vocabulary A1–C2 and grammar profile (data/profiles)
pnpm dev                      # server on :3001, web on http://localhost:5173
```

Open http://localhost:5173 and allow microphone (and camera for vlogs) access.

### Environment

All variables live in the repo-root `.env` (see `.env.example` for every option with defaults).

| Variable                                                              | Meaning                                                                                 |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `MOCK_PROVIDERS`                                                      | `false` to use Claude and Deepgram, `true` for scripted mocks (keys optional)           |
| `ANTHROPIC_API_KEY`                                                   | Claude key (`CLAUDE_API_KEY` is accepted too)                                           |
| `DEEPGRAM_API_KEY`                                                    | Deepgram key                                                                            |
| `LLM_MODEL_FAST`                                                      | Dialog replies, hints, detection, summaries (default `claude-haiku-5-5`)                |
| `LLM_MODEL_MAIN`                                                      | Post-session and vlog analysis (default `claude-sonnet-5-5`)                            |
| `STT_MODEL`                                                           | Deepgram model (default `nova-3`)                                                       |
| `DATABASE_URL`                                                        | Must match the Docker settings (`POSTGRES_*`, port `5433`)                              |
| `MEDIA_DIR`                                                           | Where vlog videos are saved, relative to the repo root (default `./media`)              |
| `HINT_SILENCE_MS`, `TURN_END_SILENCE_MS`, `VAD_*`, `VLOG_PAUSE_MS`, … | Behaviour thresholds (section 8 of the plan). Defaults are tuned; change only if needed |

Level, co-host style, hint timing, practice days and vlog day are set in the app under **Settings**.

## Using the app

- **Today** — your current unit, today's planned activity (practice Mon–Thu, vlog Fri by
  default), cards due for review and your streak.
- **Practice** — three parts, like IELTS Speaking but in everyday American English:
  **Part 1** warm-up (short questions from the unit, one-line feedback); **Part 2** a cue card
  ("Describe a place…" with points to cover): 1 minute to think (or **Start talking now**), then
  talk for up to 2 minutes while the AI only listens — the card ticks off covered points, a short
  nudge appears when you pause, **I'm done** ends the talk; **Part 3** a discussion around the
  card topic (why, compare, your opinion; the AI shares its own view too).
  20 units cover the common IELTS Speaking topic families (daily life, work and study, places,
  people, technology, travel, health, food, shopping and money, things and gifts, hobbies and
  music, sport, movies/books/news, childhood, celebrations, nature and environment, the future);
  units 17–20 move toward B2. Each unit has 6 cards across the usual card types (a person, a
  place, an object, an event or experience, an activity, media). Each session takes the unit's
  next card; **Random card** (top of the Practice page) gives an exam-style surprise card from
  any unlocked unit, skipping cards you had recently.
  A hint appears after a pause, or press **Space**: idea → sentence starter → full sentence.
  The right panel ticks off grammar and words as you use them. **End session** opens the report.
  Before the session you read a **model story**: a model answer to today's cue card, a model
  discussion and useful chunks. When you make a mistake you see the corrected and a more natural version and
  **say it again out loud** (Settings → Corrections: fix and repeat / show only / off). Under each
  question a **word bank** offers chunks you can use; a meter shows your words per answer.
- **Stories** — short everyday stories (A2–C1, same casual American English) built to cover the
  Oxford 5000 words, each word in about three stories, with a list of key words under each. **Tap any word** to see it in Russian as it's meant in that
  sentence (with the phrase it belongs to, like "figure out"), or **select a sentence** to
  translate it — all translated once in advance, so reading never calls the AI. They are laid out as a **path**: B1, then B2, then C1, and
  inside each level four topic blocks in the same order as the speaking units; "Next up" shows the
  first story you haven't retold yet. Then **retell it**
  out loud (a card with the main points, 30 seconds to look, then a short chat about it). The
  report shows which of the story's key words you used. Retellings don't count toward unit
  completion.
- **Report** — an IELTS-style **speaking estimate** (fluency & coherence, vocabulary, grammar;
  bands 3–9, from the transcript, no pronunciation, not an official score) with tips, the Part 2
  talk length, speaking time, words per minute, errors per 100 words, hints, corrections,
  more natural rewrites, new words (tick them to add to review). Corrections are added to
  review automatically.
- **Review** — due cards one by one. For correction cards you can say the correct sentence and
  get a match score.
- **Vlog** — 1) answer a few prep questions, 2) generate and edit the outline, 3) record with the
  camera. The co-host overlay shows the next point or a connector when you pause; the overlay is
  not part of the video. Afterwards: video, cleaned transcript, corrections, Markdown and SRT
  downloads.
- **Progress** — charts per metric over time (estimated band, Part 2 talk length, words per
  answer and more; practice and vlog), and first vs latest vlog.
- **Grammar & Words** — grammar A1–C2 (262 points, levels from the Cambridge English Grammar
  Profile where available; after each session the app marks which ones you used and how
  correctly), your vocabulary by CEFR level A1–C2, the grammar map of your units, unit words,
  review words by strength, and the CEFR level mix of each session (share of B1+).

A unit is completed when every grammar target was used correctly 5 times, 70% of its words were
used at least once, and you did 3 practice sessions. The next unit then unlocks.

## Commands

| Command                                      | What it does                                                                                                            |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                   | Server (tsx watch) and web (Vite) together                                                                              |
| `pnpm build`                                 | Build all packages                                                                                                      |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Checks (tests need Docker for the integration part)                                                                     |
| `pnpm test:unit`                             | Unit tests only, no Docker                                                                                              |
| `pnpm db:migrate`                            | Apply database migrations                                                                                               |
| `pnpm db:generate`                           | Create a migration after changing `apps/server/src/db/schema`                                                           |
| `pnpm curriculum:sync`                       | Validate `curriculum/units/*.json` and load them into the database                                                      |
| `pnpm wordlist:import <file.csv>`            | Optional CEFR word list (`word,pos,level`) for vocabulary level control                                                 |
| `pnpm stories:generate -- --count 10`        | Write new reading stories (writer + editor pass), then `pnpm curriculum:sync`; `--levels B1,B2`, `--reedit`             |
| `pnpm stories:translate`                     | Translate stories for the reader once (words in context + sentences), then `pnpm curriculum:sync`; `--force` redoes all |
| `pnpm backup`                                | Database dump + media archive into `backups/<timestamp>/`                                                               |
| `pnpm restore <folder>`                      | Restore a backup (see below)                                                                                            |

## Curriculum

Units are JSON files in `curriculum/units/`. Four B1 units are included (daily routine, what
happened today, work, weekend plans). How to write or edit units:
[curriculum/README.md](curriculum/README.md). Run `pnpm curriculum:sync` after every change;
removed targets are soft-deleted so your history stays valid.

## CEFR word lists

`pnpm profiles:import` loads ~10,400 words with levels A1–C2 (Oxford 5000 levels first, then the CEFR-J and Octanove lists). You can
add or override words with your own CSV. With a word list loaded, partner replies with words more than one level above yours are
regenerated with simpler words:

```bash
pnpm wordlist:import ~/Downloads/cefr-words.csv   # columns: word,pos,level (A1..C2)
```

## Backups

```bash
pnpm backup
```

Creates `backups/<timestamp>/` with `db.dump` (PostgreSQL custom format, made with `pg_dump`
inside the container) and `media.tar.gz` (your vlog videos).

Restore (replaces the current database contents and unpacks the media folder):

```bash
docker compose up -d --wait
pnpm restore backups/<timestamp>
# options: --db <name> to restore into another database, --no-media to skip videos
```

To restore onto a brand-new machine: follow _Setup from zero_ up to `docker compose up -d --wait`,
then `pnpm db:migrate` and `pnpm restore backups/<timestamp>`.

## Troubleshooting

- **"Server offline" in the sidebar** — run `pnpm dev` and check the server log.
- **"Database offline"** — `docker compose up -d --wait`; check `DATABASE_URL` uses port 5433.
- **Port 5433 already in use** — change `POSTGRES_PORT` and the port in `DATABASE_URL`.
- **No microphone** — allow access in the browser site settings; the page must be on `localhost`.
- **Speech is not recognised** — check `DEEPGRAM_API_KEY` and `MOCK_PROVIDERS=false`.
- **Costs** — every model call is logged in the `llm_calls` table (tokens and latency).
