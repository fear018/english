import {
  STATIC_PATHS,
  type CollocationGuide,
  type GrammarGuide,
  type PolishCourseFile,
  type PolishLevel,
  type StoryBreakdownsFile,
  type StoryDetail,
  type StoryFile,
  type StoryListResponse,
  type StorySummary,
  type StoryTopicsFile,
  type StoryTranslation,
  type StoryUsefulnessFile,
  type UnitFile,
  type VerbList,
} from '@engt/shared';
import { buildPolishCourse } from '../polish/course.js';
import { storyWordCount } from '../stories/coverage.js';
import { rankStories } from '../stories/priority.js';
import { oxfordIndex, storyOxfordWords } from '../stories/words.js';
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
  /** Story id → how the story is built (only some stories have one). */
  breakdowns: StoryBreakdownsFile;
  /** Oxford 5000 rows (their levels win). */
  oxford: WordlistRow[];
  /** CEFR-J / Octanove rows (levels of the other words). */
  profile: WordlistRow[];
  verbs: VerbList;
  grammarGuide: GrammarGuide;
  collocations: CollocationGuide;
  polish: ReadonlyMap<PolishLevel, PolishCourseFile>;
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
 * with its translation, the Verbs list, the Grammar guide, the Collocations list and the Polish
 * course. Pure.
 */
export function buildStaticData(input: StaticInput): Map<string, unknown> {
  const files = new Map<string, unknown>();
  const units = new Map(input.units.map((u) => [u.id, u]));

  /* ---------- Stories ---------- */
  const summaries: StorySummary[] = [];
  const oxfordLevels = levelMap(input.oxford);
  const profileLevels = levelMap(input.profile);
  const index = oxfordIndex([...oxfordLevels.keys()]);
  const ranks = rankStories(
    input.stories.map((story) => ({
      id: story.id,
      order: story.order,
      level: story.level,
      usefulness: input.usefulness[story.id] ?? 2,
      words: storyOxfordWords(story.paragraphs, index),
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
      breakdown: input.breakdowns[story.id] ?? null,
      retellPoints: story.retell_points,
      questions: story.questions,
    };
    files.set(STATIC_PATHS.story(story.id), detail);
  }
  files.set(STATIC_PATHS.stories, { stories: summaries } satisfies StoryListResponse);

  /* ---------- Verbs ---------- */
  files.set(STATIC_PATHS.verbs, input.verbs);

  /* ---------- Grammar ---------- */
  files.set(STATIC_PATHS.grammar, input.grammarGuide);

  /* ---------- Collocations ---------- */
  files.set(STATIC_PATHS.collocations, input.collocations);

  /* ---------- Polish ---------- */
  for (const [level, course] of input.polish) {
    files.set(STATIC_PATHS.polish(level), buildPolishCourse(course));
  }

  return files;
}
