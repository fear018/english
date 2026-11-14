# Curriculum authoring guide

Each unit is one JSON file in `curriculum/units/`. Files are validated with `unitFileSchema`
(`packages/shared/src/curriculum.ts`) and loaded into the database with `pnpm curriculum:sync`.
Name files `NN-<id>.json` so they sort in order.

## Fields

| Field                 | Type              | Notes                                                                                      |
| --------------------- | ----------------- | ------------------------------------------------------------------------------------------ |
| `id`                  | kebab-case string | Stable forever. Changing it creates a new unit.                                            |
| `order`               | integer ≥ 1       | Units unlock in this order (R-31).                                                         |
| `title`               | string            | Shown in the UI.                                                                           |
| `level`               | `B1` or `B2`      |                                                                                            |
| `vlog_theme`          | string            | Theme of the Friday vlog for this unit.                                                    |
| `conversation_topics` | string[]          | Topics for free dialog after the warm-up (aim for 5).                                      |
| `warmup_prompts`      | string[]          | Questions for the 2-minute warm-up drill (aim for 6). Each should invite the unit grammar. |
| `grammar_targets`     | 1–3 objects       | See below.                                                                                 |
| `vocab_targets`       | 1–20 objects      | See below (aim for 10).                                                                    |

### Grammar target

| Field            | Notes                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `id`             | kebab-case, unique in the unit. Stable: usage history is keyed by it.                                              |
| `name`           | e.g. "Present Simple for routines".                                                                                |
| `reference`      | Where to read about it (book unit, page). Write the reference yourself.                                            |
| `description`    | One or two sentences: form and use.                                                                                |
| `examples`       | 2–4 example sentences.                                                                                             |
| `detection_hint` | Instruction for the AI detector: what counts as a use, what counts as correct, common errors to flag. Be concrete. |

### Vocab target

| Field     | Notes                                                                                          |
| --------- | ---------------------------------------------------------------------------------------------- |
| `lemma`   | Dictionary form in lowercase. Multi-word items are fine (`get up`).                            |
| `pos`     | `noun`, `verb`, `adjective`, `adverb`, `phrasal_verb`, `phrase`, `preposition`, `conjunction`. |
| `example` | A natural spoken sentence using the word.                                                      |

Detection matches inflected forms by lemma (`commutes`, `commuted` count for `commute`).
For multi-word items every word must appear in order.

## Editing rules

- Editing text fields updates the database on the next sync.
- Removing a target soft-deletes it (`deleted_at`), so old sessions and statistics stay valid.
  Adding it back with the same id restores it.
- Do not reuse an old target id for a different grammar point.
- Run `pnpm curriculum:sync` after editing. Invalid files stop the sync with a readable error.
