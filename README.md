# English Stories

A small local web app for reading English: **161 short everyday stories** (B1 → C1, casual
American English) written to cover the Oxford 5000 words, with an instant Russian translation of
any word or sentence, plus two reference tabs:

- **Stories** — tap any word to see it in Russian as it's meant in that sentence (with the phrase
  it belongs to, like "figure out"); select a sentence to translate it. The stories are laid out
  as a path (B1, then B2, then C1; four topic blocks per level). Mark a story as read and
  "Next up" moves on.
- **Words** — every Oxford 5000 word with its level, its Russian meaning and the stories it
  appears in (the sentence with the word highlighted). Search, filter by level, or show the words
  that are not in any story yet.
- **Grammar** — the 262 items of the CEFR-J grammar profile (A1–C2). Open one to see the stories
  that use it, with the example sentence and the structure highlighted.

Everything is precomputed and stored in this repository, so **running the app needs no API keys
and makes no paid calls**. The app is a static site: **open it at
https://fear018.github.io/english/**. Every push to `main` rebuilds it
(`.github/workflows/pages.yml`). "Read" marks are kept in your browser.

## Run it locally (only Docker needed)

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and start it.
2. In a terminal:

   ```bash
   git clone https://github.com/fear018/english.git
   cd english
   docker compose up -d
   ```

3. Open **http://localhost:8080**. The first start builds the app and takes a few minutes; later
   starts take seconds.

Stop it with `docker compose down`. Update after a `git pull` with
`docker compose up -d --build`.

If port 8080 is taken, start it as `APP_PORT=9090 docker compose up -d` and open
http://localhost:9090.

## Development

Needs Node.js 22+ (24 works), pnpm 10 (`corepack enable`) and Docker.

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres   # only the database, on 127.0.0.1:5433
pnpm db:migrate
pnpm profiles:import            # Oxford 5000 + CEFR-J/Octanove word levels, grammar profile
pnpm curriculum:sync            # units, stories, translations, grammar → database
pnpm dev                        # API on :3001, web on http://localhost:5173
```

| Command                 | What it does                                                                   |
| ----------------------- | ------------------------------------------------------------------------------ |
| `pnpm dev`              | Server (tsx watch) and web (Vite) together                                     |
| `pnpm static:export`    | Write the site data (JSON) into `apps/web/public/data` (no database needed)    |
| `pnpm lint`             | ESLint                                                                         |
| `pnpm typecheck`        | `tsc --noEmit` in every package                                                |
| `pnpm test`             | All tests (integration tests start Postgres with Testcontainers, needs Docker) |
| `pnpm db:generate`      | SQL migration from the Drizzle schema                                          |
| `pnpm db:migrate`       | Apply migrations                                                               |
| `pnpm curriculum:sync`  | Load `curriculum/` into the database and rebuild the Words and Grammar indexes |
| `pnpm profiles:import`  | Load the word levels and the grammar profile from `data/profiles`              |
| `pnpm backup`           | Database dump into `backups/<timestamp>/`                                      |
| `pnpm restore <folder>` | Restore a dump (`--db <name>` to restore into another database)                |

### Making new content (needs your own Anthropic key)

Only these scripts call Claude. Put `ANTHROPIC_API_KEY` in `.env`, then:

| Command                                           | What it does                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------- |
| `pnpm stories:generate -- --count 10 --levels B1` | Write new stories (writer + editor pass); they are translated too   |
| `pnpm stories:translate`                          | Translate stories that have no current translation (`--force`: all) |
| `pnpm stories:grammar`                            | Map stories to the grammar profile (`--force`: all)                 |

Then `pnpm curriculum:sync`. Every model call is logged in the `llm_calls` table (tokens), so
you can check costs. See [curriculum/README.md](curriculum/README.md) for the content files.

## Data and licences

`data/profiles` holds the word lists and the grammar profile; sources and licences are in
[data/profiles/README.md](data/profiles/README.md). The Oxford 3000/5000 list is © Oxford
University Press.
