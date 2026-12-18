import {
  STATIC_PATHS,
  STORY_LEVELS,
  type GrammarGuide,
  type LibraryStoryRef,
  type StoryDetail,
  type StoryFile,
  type StoryListResponse,
  type StorySummary,
  type StoryTopicsFile,
  type StoryTranslation,
  type StoryUsefulnessFile,
  type UnitFile,
  type VerbList,
  type WordListResponse,
  type WordShard,
} from '@engt/shared';
import { storyWordCount } from '../stories/coverage.js';
import { rankStories } from '../stories/priority.js';
import { oxfordIndex, storyWordOccurrences } from '../stories/words.js';
import { cefrIndex, type CefrLevel, type WordlistRow } from '../wordlist/wordlist.js';

export interface StaticInput {
  units: UnitFile[];
  stories: StoryFile[];
  /** Story id → current reader translation. */
  translations: Map<string, StoryTranslation>;
  /** Story id → situation rating 1–3 (stories without one count as 2). */
  usefulness: StoryUsefulnessFile;
  /** Story id → main topic (stories without one get no topic badge). */
  topics: StoryTopicsFile;
  /** Oxford 5000 rows (their levels win). */
  oxford: WordlistRow[];
  /** CEFR-J / Octanove rows (levels of the other words). */
  profile: WordlistRow[];
  verbs: VerbList;
  grammarGuide: GrammarGuide;
}

/** Lowest level per single word. */
function levelMap(rows: WordlistRow[]): Map<string, CefrLevel> {
  const levels = new Map<string, CefrLevel>();
  for (const row of rows) {
    const current = levels.get(row.word);
    if (!current || cefrIndex(row.level) < cefrIndex(current)) levels.set(row.word, row.level);
  }
  return levels;
}

/**
 * Every JSON file the web app reads (path under `data/` → content): the story list, each story
 * with its translation, the Words list with a file per first letter, the Verbs list and the Grammar
 * guide. Pure.
 */
export function buildStaticData(input: StaticInput): Map<string, unknown> {
  const files = new Map<string, unknown>();
  const units = new Map(input.units.map((u) => [u.id, u]));

  /* ---------- Stories ---------- */
  const summaries: StorySummary[] = [];
  const oxfordLevels = levelMap(input.oxford);
  const profileLevels = levelMap(input.profile);
  const index = oxfordIndex([...oxfordLevels.keys()]);
  const occurrences = new Map(
    input.stories.map((story) => [
      story.id,
      storyWordOccurrences(story.paragraphs, input.translations.get(story.id) ?? null, index),
    ]),
  );
  const ranks = rankStories(
    input.stories.map((story) => ({
      id: story.id,
      order: story.order,
      level: story.level,
      usefulness: input.usefulness[story.id] ?? 2,
      words: (occurrences.get(story.id) ?? []).map((o) => o.word),
    })),
    oxfordLevels,
  );
  for (const story of input.stories) {
    const unit = units.get(story.unit_id);
    if (!unit) throw new Error(`Story "${story.id}" has an unknown unit "${story.unit_id}"`);
    const ranked = ranks.get(story.id);
    if (!ranked) throw new Error(`Story "${story.id}" was not ranked`);
    const summary: StorySummary = {
      id: story.id,
      order: story.order,
      title: story.title,
      level: story.level,
      unitId: unit.id,
      unitTitle: unit.title,
      unitOrder: unit.order,
      summary: story.summary,
      topic: input.topics[story.id] ?? null,
      wordCount: storyWordCount(story.paragraphs),
      glossaryCount: story.glossary.length,
      priority: ranked.priority,
      priorityRank: ranked.rank,
      readAt: null,
    };
    summaries.push(summary);
    const detail: StoryDetail = {
      ...summary,
      paragraphs: story.paragraphs,
      glossary: story.glossary.map((g) => {
        const lemma = g.lemma.toLowerCase();
        return { ...g, level: oxfordLevels.get(lemma) ?? profileLevels.get(lemma) ?? null };
      }),
      translation: input.translations.get(story.id) ?? null,
      retellPoints: story.retell_points,
      questions: story.questions,
    };
    files.set(STATIC_PATHS.story(story.id), detail);
  }
  files.set(STATIC_PATHS.stories, { stories: summaries } satisfies StoryListResponse);

  // Library references follow the reading path: level first, then story order.
  const pathOrder = [...input.stories].sort(
    (a, b) => STORY_LEVELS.indexOf(a.level) - STORY_LEVELS.indexOf(b.level) || a.order - b.order,
  );

  /* ---------- Words ---------- */
  const byWord = new Map<string, { level: CefrLevel; pos: Set<string> }>();
  for (const row of input.oxford) {
    const current = byWord.get(row.word);
    if (!current)
      byWord.set(row.word, { level: row.level, pos: new Set(row.pos ? [row.pos] : []) });
    else {
      if (cefrIndex(row.level) < cefrIndex(current.level)) current.level = row.level;
      if (row.pos) current.pos.add(row.pos);
    }
  }
  const refs = new Map<string, LibraryStoryRef[]>();
  for (const story of pathOrder) {
    for (const o of occurrences.get(story.id) ?? []) {
      const ref: LibraryStoryRef = {
        id: story.id,
        title: story.title,
        level: story.level,
        sentence: o.sentence,
        highlight: o.token || null,
        ru: o.ru,
      };
      const list = refs.get(o.word);
      if (list) list.push(ref);
      else refs.set(o.word, [ref]);
    }
  }
  const words: WordListResponse['words'] = [...byWord]
    .map(([word, info]) => {
      const list = refs.get(word) ?? [];
      return {
        word,
        level: info.level,
        pos: [...info.pos],
        storyCount: list.length,
        ru: list.find((r) => r.ru !== null)?.ru ?? null,
      };
    })
    .sort((a, b) => cefrIndex(a.level) - cefrIndex(b.level) || a.word.localeCompare(b.word));
  files.set(STATIC_PATHS.words, { words } satisfies WordListResponse);
  const shards = new Map<string, WordShard>();
  for (const [word, list] of refs) {
    const path = STATIC_PATHS.wordShard(word);
    const shard = shards.get(path) ?? {};
    shard[word] = list;
    shards.set(path, shard);
  }
  for (const [path, shard] of shards) files.set(path, shard);

  /* ---------- Verbs ---------- */
  files.set(STATIC_PATHS.verbs, input.verbs);

  /* ---------- Grammar ---------- */
  files.set(STATIC_PATHS.grammar, input.grammarGuide);

  return files;
}
