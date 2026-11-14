import { healthResponseSchema } from '@engt/shared';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

export interface HealthRoutesOptions {
  /** Resolves true when the database answers. Must not throw. */
  checkDb: () => Promise<boolean>;
}

export const healthRoutes: FastifyPluginAsyncZod<HealthRoutesOptions> = (app, options) => {
  app.get(
    '/api/health',
    {
      schema: {
        response: { 200: healthResponseSchema, 503: healthResponseSchema },
      },
    },
    async (_request, reply) => {
      const dbUp = await options.checkDb();
      if (dbUp) {
        return reply.status(200).send({ status: 'ok', db: 'up' });
      }
      return reply.status(503).send({ status: 'degraded', db: 'down' });
    },
  );
  return Promise.resolve();
};
