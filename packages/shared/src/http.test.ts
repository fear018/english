import { describe, expect, it } from 'vitest';
import { errorResponseSchema, healthResponseSchema } from './http.js';

describe('http schemas', () => {
  it('accepts a valid error response with details', () => {
    const value = {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request',
        details: [{ path: 'body/level', message: 'Invalid option' }],
      },
    };
    expect(errorResponseSchema.parse(value)).toEqual(value);
  });

  it('rejects an unknown error code', () => {
    const result = errorResponseSchema.safeParse({ error: { code: 'TEAPOT', message: 'x' } });
    expect(result.success).toBe(false);
  });

  it('validates the health response', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', db: 'up' }).success).toBe(true);
    expect(healthResponseSchema.safeParse({ status: 'ok', db: 'maybe' }).success).toBe(false);
  });
});
