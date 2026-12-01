import type { UnitFile } from '@engt/shared';

/** Small unit fixture for tests. */
export function unitFixture(overrides: Partial<UnitFile> = {}): UnitFile {
  return {
    id: 'daily-routine',
    order: 1,
    title: 'My daily routine',
    level: 'B1',
    conversation_topics: ['mornings', 'evenings'],
    ...overrides,
  };
}
