# English Stories

Static web site for reading English (B1 to C1), published on GitHub Pages
(https://fear018.github.io/english/): graded stories with a precomputed Russian translation of
every word and sentence, a Verbs tab, a Grammar tab (a grammar guide in
Russian), a Collocations tab and a Polish A0–A1 course for Russian speakers. No server and no database: the site reads JSON files built from
`curriculum/` and `data/profiles`. Only the content scripts call an AI model. It started as a
speaking trainer ([docs/PLAN.md](docs/PLAN.md) is that original spec, kept for history).

## Implementation conventions

1. Every change ends with `pnpm lint`, `pnpm typecheck` and `pnpm test` passing.
2. TypeScript strict, no `any`, no non-null assertions without a comment explaining why.
3. All external input (env, LLM JSON, curriculum files, data files in the browser) is validated
   with zod.
4. Shared types and data schemas live only in `packages/shared`.
5. The LLM is used only through `LlmClient` (`providers/llm`), and only by the content scripts.
   Tests use `MockLlmTransport`.
6. Rules (sentence splitting, word matching, the site data, the reading path, filtering) live in
   pure, unit-tested modules, not in CLIs or React components.
7. Prompts are TypeScript functions in `apps/content/src/prompts`, one file per purpose, with a
   version constant. Snapshot-test the rendered prompt.
8. The site must not need API keys: anything model-made is precomputed into `curriculum/` and
   committed.
9. Single-user per browser: no auth, no accounts; "read" marks live in localStorage.
10. Do not add features, screens or dependencies that the task does not ask for. If something
    is unclear, stop and ask.

## Repository layout

```
/
├─ apps/
│  ├─ content/         Node scripts (tsx): site data export and content generation
│  │  └─ src/
│  │     ├─ config/    env schema (zod) and loadConfig (content scripts only)
│  │     ├─ modules/   static (site data), stories, verbs, grammar, collocations, polish, curriculum (units), profiles, wordlist
│  │     ├─ providers/ llm/
│  │     ├─ prompts/   story, story-translate, story-grammar, style
│  │     └─ lib/       text (tokenize, lemma candidates, phrases), csv
│  └─ web/             React app: features/stories, verbs, grammar, collocations, polish
├─ packages/
│  └─ shared/          zod schemas, sentence splitting, static data paths, shared types
├─ curriculum/         units/, stories/, story-translations/, story-grammar/, grammar.json, collocations.json, polish-a0.json, polish-a1.json (see its README)
├─ data/profiles/      Oxford 5000, CEFR-J/Octanove vocabulary, CEFR-J grammar profile
├─ .github/workflows/  pages.yml: build and publish the site on every push to main
├─ CLAUDE.md
└─ README.md
```

## Commands

| Command                  | What it does                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `pnpm dev`               | Site data + web app (Vite, http://localhost:5173)                                    |
| `pnpm build`             | Build all packages; the site goes to `apps/web/dist` (`BASE_PATH` sets its base)     |
| `pnpm static:export`     | Write the site data (JSON) into `apps/web/public/data`; web dev/build run it         |
| `pnpm lint`              | ESLint (flat config, type-aware)                                                     |
| `pnpm typecheck`         | `tsc --noEmit` in every package                                                      |
| `pnpm test`              | All Vitest projects: content, web, shared                                            |
| `pnpm check:clean-build` | Build the last commit like the Pages workflow on a clean checkout (`[<commit>]`)     |
| `pnpm format`            | Prettier write                                                                       |
| `pnpm stories:generate`  | Generate stories (`--count`, `--levels`, `--reedit`); also translates new ones (key) |
| `pnpm stories:translate` | Precompute reader translations for stories without a current one (`--force`) (key)   |
| `pnpm stories:grammar`   | Precompute the grammar items each story uses (`--force`) (key)                       |

"(key)" = needs `ANTHROPIC_API_KEY` (or `CLAUDE_API_KEY`) in `.env`; nothing else does. Model
calls are appended to `logs/llm-calls.jsonl` (gitignored) for cost checks.

## Technical notes

- Node >= 22 (Node 24 works). TypeScript is pinned to `~6.0` because typescript-eslint does not
  support TypeScript 7 yet. Do not bump it without checking typescript-eslint's peer range.
- `@engt/shared` is consumed from source everywhere through the custom export condition `source`
  (`customConditions` in `tsconfig.base.json`, `resolve.conditions` in Vite and Vitest,
  `--conditions=source` for tsx). Every `vitest.config.ts` must set both `resolve.conditions` and
  `ssr.resolve.conditions`, otherwise tests silently load a stale `packages/shared/dist`.
- `apps/content` uses NodeNext resolution: relative imports need the `.js` extension. The scripts
  load the repo-root `.env` via `process.loadEnvFile`; variables already set win.
- zod v4 (`z.url()`, `code: 'custom'`).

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
  `text_hash`. Not on the site. Translations of edited stories are stale and left out of the site.
- **Site data** (`pnpm static:export`, pure `modules/static/build.ts`): `stories.json`,
  `stories/<id>.json` (with translation and glossary levels), `verbs.json`, `grammar.json`, `collocations.json`.
  Paths in shared `STATIC_PATHS`; the web app loads them with `api/data.ts` (zod-validated).
- **Story priority** (pure `stories/priority.ts`, computed by the export): ranks the stories of a
  level by situation (`curriculum/story-usefulness.json`, 1–3, by hand) and by useful Oxford words
  not met in higher-ranked stories; thirds of the level = high / medium / low badge.
- **Story topic** (`curriculum/story-topics.json`, one of shared `STORY_TOPICS`, by hand): the topic
  badge of a story. A new story needs an entry there; without one the export warns, no badge.
- **Story breakdown** (`curriculum/story-breakdowns.json`, shared `storyBreakdownsFileSchema`, by hand):
  how a Storytelling monologue is built (hook, problem, turn, takeaway, ending), with phrases quoted
  from the text and templates for the reader's own story. The export fails if a quote is not in the
  story. Optional: without an entry the reader shows no breakdown card.
- **Pages** (`.github/workflows/pages.yml`, `BASE_PATH=/english/`): after `vite build` a plugin in
  `vite.config.ts` copies `index.html` to every page of the pure `src/static-pages.ts`: `404.html`
  (any other path), one per tab (`verbs.html`, …) and one per story (`storytelling/<id>.html`), so
  deep links are served with status 200; the router uses `import.meta.env.BASE_URL` as basename.
  `vite.config.ts` must not reach `@engt/shared` at run time (type imports only): Vite loads it
  without the `source` condition and CI has no `packages/shared/dist`. `vite-config-imports.test.ts`
  checks this; run `pnpm check:clean-build` before pushing changes to the build.
- **Data versions**: `dataUrl` adds `?v=<build>` (set in `vite.config.ts`), so a new build never reads
  data files of an older one from the browser cache.
- **Verbs** (`curriculum/verbs.json`, shared `verbListSchema`, by hand): IT verbs, then everyday ones,
  each with a translation and one example, in the order shown on the Verbs tab.
- **Grammar guide** (`curriculum/grammar.json`, shared `grammarGuideSchema`, by hand): the owner's own
  notes. Keep the Russian definitions as they are; new rules follow the same style (👉 rule, 📌
  structure, "English — Russian" examples). Topics go from the most used in real life to the rarest,
  with a high / medium / low badge; search is the pure `features/grammar/search.ts`. Topics about a
  time have `time` (past / present / future); the tab shows those three sections, then Other, by
  the pure `features/grammar/sections.ts`.
- **Collocations** (`curriculum/collocations.json`, shared `collocationGuideSchema`, by hand): everyday
  word partners (make / do / take…, time, money, work, adjective + noun…), each with a level
  (B1–C1), a translation, one example in casual American English and, when there is a typical one,
  the usual mistake of Russian speakers. Shown on the Collocations tab in file order.
- **Polish** (`curriculum/polish-<level>.json` per shared `POLISH_LEVELS`, `polishCourseFileSchema`, by hand): a
  course from zero in Russian: day plan, reading (A0: how to read; A1: short texts), words, phrases, dialogues, grammar, in learning order, in
  the style of the grammar guide (👉 rule, 📌 structure). Every part must be in a day of the plan (the
  schema checks it). The reading hints in Russian letters are not written by hand: the export adds
  them with the pure `modules/polish/reading.ts` (rules + `EXCEPTIONS`, `EARLY_STRESS`; add foreign words there). Hints must be right: after adding
  words, check them against an independent transcription (e.g. espeak-ng `pl`). The
  web (`features/polish`, `/polish/<level>/…`) speaks with the browser's own Polish voice (`speechSynthesis`).
- **Web**: five English tabs and six Polish ones per level (Collocations is a plain list, like Verbs). Stories = reading path (pure `features/stories/path.ts`: level by level,
  then 4 topic blocks sorted by `priorityRank`, then the tech company serial (unit 21, IT badge) in
  story `order`). Storytelling = first-person monologues with an opinion, models
  for speaking (unit 22), in story `order`, same page and reader. The first step with an unread story is open; marks in
  localStorage via `features/stories/read-marks.ts`.
- **Profiles** (`modules/profiles/profiles.ts`, `loadProfiles`): `data/profiles` holds the
  Oxford 5000 (`oxford-5000.csv`, A1–C1; its levels win), the CEFR-J vocabulary (A1–B2),
  Octanove (C1–C2) and the CEFR-J grammar profile (262 items after merging sentence types; level =
  EGP column first, then Core Inventory, then CEFR-J; licences in its README).
