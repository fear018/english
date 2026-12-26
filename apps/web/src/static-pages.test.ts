import { describe, expect, it } from 'vitest';
import { staticPageCopies } from './static-pages';

describe('staticPageCopies', () => {
  it('lists 404, every tab (also as the index of its story folder) and a page per story', () => {
    const pages = staticPageCopies([
      { id: 'the-deer', unitId: 'storytelling' },
      { id: 'late', unitId: 'my-day' },
      { id: 'standup', unitId: 'tech-company' },
    ]);
    expect(pages).toEqual([
      '404.html',
      'stories.html',
      'storytelling.html',
      'verbs.html',
      'grammar.html',
      'collocations.html',
      'stories/index.html',
      'storytelling/index.html',
      'storytelling/the-deer.html',
      'stories/late.html',
      'stories/standup.html',
    ]);
  });
});
