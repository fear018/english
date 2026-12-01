# English Speaking Trainer

Personal web app for English reading and speaking practice (B1 → C1), built around three tabs:
**Stories** (graded everyday stories with tap-to-translate and a spoken retelling), **Words**
(the Oxford 5000 and the stories each word appears in) and **Grammar** (the CEFR-J grammar
profile and the stories that use each item).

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

Open http://localhost:5173 and allow microphone access (for retelling).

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

## Using the app

- **Stories** — short everyday stories (B1–C1, casual American English) built to cover the
  Oxford 5000 words. **Tap any word** to see it in Russian as it's meant in that sentence (with
  the phrase it belongs to, like "figure out"), or **select a sentence** to translate it — all
  translated once in advance, so reading never calls the AI. The stories are laid out as a
  **path**: B1, then B2, then C1, and inside each level four topic blocks; "Next up" shows the
  first story you haven't retold yet. Then **retell it** out loud: a card with the main points,
  30 seconds to look, a 1–2 minute talk while the AI listens, then a short chat about it. The
  report shows a speaking estimate, corrections, more natural rewrites and which of the story's
  key words you used.
- **Words** — every Oxford 5000 word with its level, its Russian meaning and the stories it
  appears in (the sentence with the word highlighted). Search, filter by level, or show only the
  words that are not in any story yet.
- **Grammar** — the 262 grammar items of the CEFR-J profile (A1–C2), grouped by level. Open an
  item to see the stories that use it, with the example sentence and the structure highlighted.
  Items that are formal, written or British are marked, with the spoken alternative.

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
| `pnpm stories:grammar`                       | Map stories to the grammar profile once (main model), then `pnpm curriculum:sync`; `--force` redoes all                 |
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
