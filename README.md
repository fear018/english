# English Stories

A small local web app for reading English: **239 short texts** (B1 → C1, casual
American English): 161 everyday ones stories written to cover the Oxford 5000 words, an 18-part serial
about life at a tech startup and 60 first-person talks to retell, with an instant Russian translation of
any word or sentence, plus two reference tabs:

- **Stories** — tap any word to see it in Russian as it's meant in that sentence (with the phrase
  it belongs to, like "figure out"); select a sentence to translate it. The stories are laid out
  as a path (B1, then B2, then C1; four topic blocks per level, then the IT serial about a tech startup, marked
  with an IT badge and read in order). Mark a story as read and
  the path shows your progress. Under every text there is a plan for retelling it out loud and questions to
  answer.
- **Storytelling** — first-person talks about work, moving, money, people and habits, with an
  opinion in each: models for telling your own story out loud. Same reader.
- **Verbs** — 300 common verbs, first for work in IT, then for everyday life, each with its Russian
  translation and one example.
- **Grammar** — a grammar guide: rules explained in Russian, with about 5,500 translated examples.
  Topics go from the most used in real life to the rarest, with a priority badge and search.
- **Польский A0, A1** — a Polish course from zero for Russian speakers: a plan by days (18 + 32), how to
  read, short texts, words, phrases, dialogues and grammar, with a reading hint in Russian letters and the
  browser's Polish voice on every line.

Everything is precomputed and stored in this repository, so **running the app needs no API keys
and makes no paid calls**. The app is a static site: **open it at
https://fear018.github.io/english/**. Every push to `main` rebuilds it
(`.github/workflows/pages.yml`). "Read" marks are kept in your browser.

## Run it locally

Needs Node.js 22+ (24 works) and pnpm 10 (`corepack enable`).

```bash
git clone https://github.com/fear018/english.git
cd english
pnpm install
pnpm dev        # http://localhost:5173
```

`pnpm dev` and `pnpm build` first write the site data (`pnpm static:export`: stories,
translations, Verbs and Grammar as JSON from `curriculum/` and `data/profiles`) into
`apps/web/public/data`, then start or build the web app.

| Command              | What it does                                                          |
| -------------------- | --------------------------------------------------------------------- |
| `pnpm dev`           | Site data + web app (Vite) on http://localhost:5173                   |
| `pnpm build`         | Build the site into `apps/web/dist` (`BASE_PATH=/english/` for Pages) |
| `pnpm static:export` | Only write the site data into `apps/web/public/data`                  |
| `pnpm lint`          | ESLint                                                                |
| `pnpm typecheck`     | `tsc --noEmit` in every package                                       |
| `pnpm test`          | All tests                                                             |

### Making new content (needs your own Anthropic key)

Only these scripts call Claude. Put `ANTHROPIC_API_KEY` in `.env` (see `.env.example`), then:

| Command                                           | What it does                                                        |
| ------------------------------------------------- | ------------------------------------------------------------------- |
| `pnpm stories:generate -- --count 10 --levels B1` | Write new stories (writer + editor pass); they are translated too   |
| `pnpm stories:translate`                          | Translate stories that have no current translation (`--force`: all) |
| `pnpm stories:grammar`                            | Map stories to the grammar profile (`--force`: all)                 |

Commit the new files in `curriculum/` and push: the site rebuilds itself. Every model call is
appended to `logs/llm-calls.jsonl` (tokens), so you can check costs. See
[curriculum/README.md](curriculum/README.md) for the content files.

## Data and licences

`data/profiles` holds the word lists and the grammar profile; sources and licences are in
[data/profiles/README.md](data/profiles/README.md). The Oxford 3000/5000 list is © Oxford
University Press.
