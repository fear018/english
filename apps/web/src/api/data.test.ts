import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DataError, dataUrl, loadData, type FetchLike } from './data';

function respond(status: number, body: unknown): FetchLike {
  return () => Promise.resolve(new Response(JSON.stringify(body), { status }));
}

describe('dataUrl', () => {
  it('puts the file under data/ of the site base', () => {
    expect(dataUrl('stories.json', '/')).toBe('/data/stories.json');
    expect(dataUrl('stories/a.json', '/english/')).toBe('/english/data/stories/a.json');
    expect(dataUrl('verbs.json', '/english')).toBe('/english/data/verbs.json');
  });

  it('adds the build version, so a new build never reads cached files of an old one', () => {
    expect(dataUrl('stories.json', '/english/', 'b2')).toBe('/english/data/stories.json?v=b2');
  });
});

describe('loadData', () => {
  const schema = z.object({ a: z.number() });

  it('returns validated data', async () => {
    await expect(loadData('x.json', schema, undefined, respond(200, { a: 1 }))).resolves.toEqual({
      a: 1,
    });
  });

  it('reports a missing file as Not found', async () => {
    await expect(loadData('x.json', schema, undefined, respond(404, {}))).rejects.toMatchObject({
      status: 404,
      message: 'Not found',
    });
  });

  it('rejects data that does not match the schema', async () => {
    await expect(
      loadData('x.json', schema, undefined, respond(200, { a: 'no' })),
    ).rejects.toBeInstanceOf(DataError);
  });

  it('wraps network failures', async () => {
    const promise = loadData('x.json', schema, undefined, () =>
      Promise.reject(new Error('offline')),
    );
    await expect(promise).rejects.toMatchObject({ status: 0, message: 'offline' });
  });
});
