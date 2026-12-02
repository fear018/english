import { describe, expect, it } from 'vitest';
import { parseReadMarks, setReadMark, withReadMarks } from './read-marks';

describe('read marks', () => {
  it('parses stored marks and ignores broken data', () => {
    expect(parseReadMarks('{"a":"2026-12-01T10:00:00.000Z"}')).toEqual({
      a: '2026-12-01T10:00:00.000Z',
    });
    expect(parseReadMarks(null)).toEqual({});
    expect(parseReadMarks('not json')).toEqual({});
    expect(parseReadMarks('{"a":1}')).toEqual({});
  });

  it('marks and unmarks a story, keeping the first read time', () => {
    const first = setReadMark({}, 'a', true, new Date('2026-12-01T10:00:00Z'));
    const again = setReadMark(first, 'a', true, new Date('2026-12-02T10:00:00Z'));
    expect(again).toEqual({ a: '2026-12-01T10:00:00.000Z' });
    expect(setReadMark(again, 'a', false, new Date())).toEqual({});
  });

  it('fills readAt of the stories', () => {
    const stories = [
      { id: 'a', readAt: null },
      { id: 'b', readAt: null },
    ];
    expect(withReadMarks(stories, { b: 'x' })).toEqual([
      { id: 'a', readAt: null },
      { id: 'b', readAt: 'x' },
    ]);
  });
});
