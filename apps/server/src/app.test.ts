import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { errorResponseSchema, healthResponseSchema } from '@engt/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { App } from './app.js';
import { AppError } from './lib/errors.js';
import { buildTestApp } from './test/app.js';

let app: App | undefined;

async function makeApp(checkDb: () => Promise<boolean> = () => Promise.resolve(true)) {
  app = await buildTestApp({ checkDb });
  return app;
}

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe('GET /api/health', () => {
  it('returns ok when the database is up', async () => {
    const server = await makeApp(() => Promise.resolve(true));
    const res = await server.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(healthResponseSchema.parse(res.json())).toEqual({ status: 'ok', db: 'up' });
  });

  it('returns 503 degraded when the database is down', async () => {
    const server = await makeApp(() => Promise.resolve(false));
    const res = await server.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(503);
    expect(healthResponseSchema.parse(res.json())).toEqual({ status: 'degraded', db: 'down' });
  });
});

describe('error format', () => {
  async function appWithTestRoutes() {
    const server = await makeApp();
    server.post(
      '/api/test/validated',
      { schema: { body: z.object({ level: z.enum(['B1', 'B2']) }) } },
      (request) => ({ level: request.body.level }),
    );
    server.get('/api/test/app-error', () => {
      throw AppError.notFound('Unit not found');
    });
    server.get('/api/test/crash', () => {
      throw new Error('secret internal detail');
    });
    return server;
  }

  it('returns NOT_FOUND for unknown routes', async () => {
    const server = await makeApp();
    const res = await server.inject({ method: 'GET', url: '/api/nope' });
    expect(res.statusCode).toBe(404);
    const body = errorResponseSchema.parse(res.json());
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('returns VALIDATION_ERROR with details for invalid bodies', async () => {
    const server = await appWithTestRoutes();
    const res = await server.inject({
      method: 'POST',
      url: '/api/test/validated',
      payload: { level: 'C2' },
    });
    expect(res.statusCode).toBe(400);
    const body = errorResponseSchema.parse(res.json());
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details?.[0]?.path).toBe('body/level');
  });

  it('accepts valid bodies', async () => {
    const server = await appWithTestRoutes();
    const res = await server.inject({
      method: 'POST',
      url: '/api/test/validated',
      payload: { level: 'B2' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ level: 'B2' });
  });

  it('returns BAD_REQUEST for malformed JSON', async () => {
    const server = await appWithTestRoutes();
    const res = await server.inject({
      method: 'POST',
      url: '/api/test/validated',
      headers: { 'content-type': 'application/json' },
      payload: '{"level":',
    });
    expect(res.statusCode).toBe(400);
    expect(errorResponseSchema.parse(res.json()).error.code).toBe('BAD_REQUEST');
  });

  it('maps AppError to its status and code', async () => {
    const server = await appWithTestRoutes();
    const res = await server.inject({ method: 'GET', url: '/api/test/app-error' });
    expect(res.statusCode).toBe(404);
    expect(errorResponseSchema.parse(res.json()).error).toEqual({
      code: 'NOT_FOUND',
      message: 'Unit not found',
    });
  });

  it('hides internal details of unexpected errors', async () => {
    const server = await appWithTestRoutes();
    const res = await server.inject({ method: 'GET', url: '/api/test/crash' });
    expect(res.statusCode).toBe(500);
    const body = errorResponseSchema.parse(res.json());
    expect(body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
    expect(res.body).not.toContain('secret');
  });
});

describe('serving the built web app (WEB_DIR)', () => {
  it('serves files, falls back to index.html for app routes and keeps API 404s as JSON', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'engt-web-'));
    await mkdir(join(dir, 'assets'));
    await writeFile(join(dir, 'index.html'), '<!doctype html><div id="root"></div>');
    await writeFile(join(dir, 'assets', 'app.js'), 'console.log(1)');
    app = await buildTestApp({}, { WEB_DIR: dir });

    const index = await app.inject('/');
    expect(index.statusCode).toBe(200);
    expect(index.body).toContain('id="root"');
    const route = await app.inject('/stories/some-story');
    expect(route.statusCode).toBe(200);
    expect(route.headers['content-type']).toContain('text/html');
    const asset = await app.inject('/assets/app.js');
    expect(asset.body).toBe('console.log(1)');
    const api = await app.inject('/api/nope');
    expect(api.statusCode).toBe(404);
    expect(errorResponseSchema.parse(api.json()).error.code).toBe('NOT_FOUND');
  });
});
