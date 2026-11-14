import { healthResponseSchema } from '@engt/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiError, apiRequest, type FetchLike } from './client';

function respond(status: number, body: unknown): FetchLike {
  return () => Promise.resolve(new Response(JSON.stringify(body), { status }));
}

describe('apiRequest', () => {
  it('returns parsed data on success', async () => {
    const data = await apiRequest(
      '/api/health',
      { schema: healthResponseSchema },
      respond(200, { status: 'ok', db: 'up' }),
    );
    expect(data).toEqual({ status: 'ok', db: 'up' });
  });

  it('accepts listed non-2xx statuses', async () => {
    const data = await apiRequest(
      '/api/health',
      { schema: healthResponseSchema, acceptStatuses: [503] },
      respond(503, { status: 'degraded', db: 'down' }),
    );
    expect(data.db).toBe('down');
  });

  it('throws ApiError with the server error code', async () => {
    const promise = apiRequest(
      '/api/units/x',
      { schema: z.object({}) },
      respond(404, { error: { code: 'NOT_FOUND', message: 'Unit not found' } }),
    );
    await expect(promise).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Unit not found',
    });
  });

  it('throws INVALID_RESPONSE when the body does not match the schema', async () => {
    const promise = apiRequest('/api/x', { schema: z.object({ a: z.number() }) }, respond(200, {}));
    await expect(promise).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('sends JSON bodies', async () => {
    let seen: RequestInit | undefined;
    const fetchImpl: FetchLike = (_input, init) => {
      seen = init;
      return Promise.resolve(new Response('{}', { status: 200 }));
    };
    await apiRequest('/api/x', { schema: z.object({}), method: 'PUT', body: { a: 1 } }, fetchImpl);
    expect(seen?.method).toBe('PUT');
    expect(seen?.body).toBe('{"a":1}');
  });

  it('wraps network failures', async () => {
    const promise = apiRequest('/api/x', { schema: z.object({}) }, () =>
      Promise.reject(new Error('offline')),
    );
    await expect(promise).rejects.toBeInstanceOf(ApiError);
    await expect(promise).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
