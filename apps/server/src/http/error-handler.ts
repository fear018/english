import type { ErrorCode, ErrorResponse } from '@engt/shared';
import type { FastifyError, FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from '../lib/errors.js';

function body(code: ErrorCode, message: string, details?: ErrorResponse['error']['details']) {
  const response: ErrorResponse = { error: { code, message } };
  if (details && details.length > 0) {
    response.error.details = details;
  }
  return response;
}

function isFastifyClientError(error: unknown): error is FastifyError & { statusCode: number } {
  if (typeof error !== 'object' || error === null || !('statusCode' in error)) {
    return false;
  }
  const { statusCode } = error;
  return typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500;
}

function codeForStatus(statusCode: number): ErrorCode {
  if (statusCode === 404) return 'NOT_FOUND';
  if (statusCode === 409) return 'CONFLICT';
  return 'BAD_REQUEST';
}

/** Registers handlers so that every error leaves the server as the shared error JSON. */
export function registerErrorHandling(
  app: FastifyInstance,
  options: { spaFallback?: boolean } = {},
): void {
  app.setErrorHandler((error, request, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      const context = error.validationContext ?? 'request';
      const details = error.validation.map((issue) => ({
        path: `${context}${issue.instancePath}`,
        message: issue.message ?? 'Invalid value',
      }));
      return reply.status(400).send(body('VALIDATION_ERROR', 'Invalid request', details));
    }

    if (error instanceof AppError) {
      return reply.status(error.statusCode).send(body(error.code, error.message, error.details));
    }

    if (isFastifyClientError(error)) {
      return reply
        .status(error.statusCode)
        .send(body(codeForStatus(error.statusCode), error.message));
    }

    request.log.error({ err: error }, 'Unhandled error');
    return reply.status(500).send(body('INTERNAL_ERROR', 'Internal server error'));
  });

  app.setNotFoundHandler((request, reply) => {
    // Served web app: client-side routes (/stories/x, /words…) get index.html.
    if (options.spaFallback && request.method === 'GET' && !request.url.startsWith('/api/')) {
      return reply.type('text/html').sendFile('index.html');
    }
    return reply
      .status(404)
      .send(body('NOT_FOUND', `Route ${request.method} ${request.url} not found`));
  });
}
