# CEFR profiles (vocabulary A1–C2, grammar A1–C2)

Loaded into the database with `pnpm profiles:import`. Copied unchanged from
[openlanguageprofiles/olp-en-cefrj](https://github.com/openlanguageprofiles/olp-en-cefrj).

| File | Content | Licence |
|---|---|---|
| `cefrj-vocabulary-profile-1.5.csv` | ~7,800 words with CEFR levels A1–B2 | CEFR-J terms: free for research and commercial use with citation. © Tono Laboratory, TUFS |
| `octanove-vocabulary-profile-c1c2-1.0.csv` | ~2,100 words with CEFR levels C1–C2 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), Octanove Labs |
| `oxford-5000.csv` | The Oxford 3000 (A1–B2) and the additional Oxford 5000 words (B2–C1): headword, part of speech, level. Converted from Oxford's "by CEFR level" PDFs | © Oxford University Press. For personal, local use only |
| `cefrj-grammar-profile-20180315.csv` | ~500 grammar items with levels from CEFR-J, the British Council/EAQUALS Core Inventory and the **Cambridge English Grammar Profile (EGP)** | CEFR-J terms (as above) |

Word levels: the Oxford level is used for every word in the Oxford 5000; CEFR-J (A1–B2) and
Octanove (C1–C2) cover the remaining words. Multi-word headwords ("ice cream") are skipped because
words are matched one by one. A custom list from `pnpm wordlist:import` is kept on re-import.

Grammar item levels: the EGP column (Cambridge) is used first, then Core Inventory, then CEFR-J.
21 items have no level in any column; their levels were assigned editorially in
`apps/server/src/modules/profiles/grammar.ts` and are marked as such in the app.

## Citation

- The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies.
  http://www.cefr-j.org/download.html
- The CEFR-J Grammar Profile Version 20180315. http://www.cefr-j.org/download.html
- Octanove Vocabulary Profile C1/C2 ver 1.0, Octanove Labs. CC BY-SA 4.0.
