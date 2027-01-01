# Curriculum

| Folder                             | What                                                                          | Made by                  |
| ---------------------------------- | ----------------------------------------------------------------------------- | ------------------------ |
| `units/`                           | 22 topic units: `id`, `order`, `title`, `level`, `conversation_topics`        | by hand                  |
| `stories/`                         | Reading stories (`storyFileSchema` in `packages/shared/src/stories.ts`)       | `pnpm stories:generate`  |
| `story-translations/`              | Russian for every sentence and word of each story, in context                 | `pnpm stories:translate` |
| `story-grammar/`                   | Grammar profile items each story uses (not shown on the site)                 | `pnpm stories:grammar`   |
| `story-usefulness.json`            | Story id → 1–3: how likely you are to be in that situation                    | by hand                  |
| `story-topics.json`                | Story id → main topic (`STORY_TOPICS` in `packages/shared/src/stories.ts`)    | by hand                  |
| `story-breakdowns.json`            | Story id → its parts with phrases to reuse (every Storytelling text)          | by hand                  |
| `verbs.json`                       | The Verbs tab: `it` and `everyday` verbs with translation and example         | by hand                  |
| `grammar.json`                     | The Grammar tab: rules in Russian, most used first, `time` for tense topics   | by hand                  |
| `collocations.json`                | The Collocations tab: groups of collocations, level, example, mistake         | by hand                  |
| `polish-a0.json`, `polish-a1.json` | The Polish course by level: plan, reading, words, phrases, dialogues, grammar | by hand                  |

`pnpm static:export` (run by `pnpm dev` and `pnpm build`) turns everything into the JSON the site
reads. The three content scripts call Claude and need `ANTHROPIC_API_KEY` in `.env`; nothing
else does.

- **Units** set the topic order of the reading path (B1 units 1–16, B2 units 17–22) and the
  topics the story generator writes about. Unit 21 (`tech-company`) is a hand-written serial:
  its stories are in the Stories tab with an IT badge, read in `order`, and it has no `story-grammar/` files yet. Unit 22
  (`storytelling`) holds hand-written first-person monologues with their own tab, also in `order`
  and without grammar files. Name files `NN-<id>.json`; never change an `id`.
- **Stories** are generated in batches (`--count`, `--levels B1,B2,C1`) with a writer pass and an
  editor pass; `--reedit` runs another editor pass over all stories. New stories are translated
  right away.
- **Translations and grammar** are tied to the story text. After a story is edited its old files
  are ignored (stale) until `pnpm stories:translate` / `pnpm stories:grammar` run again.
- **Usefulness** ratings give half of a story's priority badge; the other half is computed from the
  useful words no higher-ranked story has had. Stories without a rating count as 2.
- **Topics** are the topic badge of a story, one per story. Add an entry for each new story: without
  one it has no topic badge and `pnpm static:export` lists it.
