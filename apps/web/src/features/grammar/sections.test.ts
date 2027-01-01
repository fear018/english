import type { GrammarTopic } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { grammarSections } from './sections';

const topic = (id: string, time?: GrammarTopic['time']): GrammarTopic => ({
  id,
  title: id,
  section: 'Tenses',
  priority: 'high',
  ...(time ? { time } : {}),
  blocks: [{ kind: 'text', text: 'x' }],
});
const sections = (...topics: GrammarTopic[]) =>
  grammarSections(topics.map((t) => ({ topic: t, snippets: [] }))).map((s) => [
    s.id,
    s.matches.map((m) => m.topic.id),
  ]);

describe('grammarSections', () => {
  it('puts past, present and future first, then the topics without a time, in guide order', () => {
    expect(
      sections(
        topic('articles'),
        topic('will', 'future'),
        topic('present-simple', 'present'),
        topic('past-simple', 'past'),
        topic('used-to', 'past'),
      ),
    ).toEqual([
      ['past', ['past-simple', 'used-to']],
      ['present', ['present-simple']],
      ['future', ['will']],
      ['other', ['articles']],
    ]);
  });

  it('leaves out empty sections', () => {
    expect(sections(topic('articles'))).toEqual([['other', ['articles']]]);
  });
});
