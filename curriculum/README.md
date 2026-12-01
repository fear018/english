# Curriculum

| Folder                | What                                                                    | Made by                  |
| --------------------- | ----------------------------------------------------------------------- | ------------------------ |
| `units/`              | 20 topic units: `id`, `order`, `title`, `level`, `conversation_topics`  | by hand                  |
| `stories/`            | Reading stories (`storyFileSchema` in `packages/shared/src/stories.ts`) | `pnpm stories:generate`  |
| `story-translations/` | Russian for every sentence and word of each story, in context           | `pnpm stories:translate` |
| `story-grammar/`      | Grammar profile items each story uses, with the example sentence        | `pnpm stories:grammar`   |

Everything is loaded into the database with `pnpm curriculum:sync` (the Docker container runs it
on start). The three content scripts call Claude and need `ANTHROPIC_API_KEY` in `.env`; nothing
else does.

- **Units** set the topic order of the reading path (B1 units 1–16, B2 units 17–20) and the
  topics the story generator writes about. Name files `NN-<id>.json`; never change an `id`.
- **Stories** are generated in batches (`--count`, `--levels B1,B2,C1`) with a writer pass and an
  editor pass; `--reedit` runs another editor pass over all stories. New stories are translated
  right away.
- **Translations and grammar** are tied to the story text. After a story is edited its old files
  are ignored (stale) until `pnpm stories:translate` / `pnpm stories:grammar` run again.
