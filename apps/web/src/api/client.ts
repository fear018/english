import { errorResponseSchema, type ErrorCode, type ErrorDetail } from '@engt/shared';
import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK_ERROR' | 'INVALID_RESPONSE',
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ApiRequestOptions<T> {
  /** Every response is validated with a schema from @engt/shared. */
  schema: z.ZodType<T>;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Treat these non-2xx statuses as valid responses (e.g. 503 from /api/health). */
  acceptStatuses?: number[];
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** Typed fetch for the local API. Throws ApiError with the server's error code. */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions<T>,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
): Promise<T> {
  const init: RequestInit = { method: options.method ?? 'GET' };
  if (options.signal) init.signal = options.signal;
  if (options.body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetchImpl(path, init);
  } catch (error) {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      error instanceof Error ? error.message : 'Network error',
    );
  }

  const text = await response.text();
  const json: unknown = text ? JSON.parse(text) : undefined;

  if (!response.ok && !options.acceptStatuses?.includes(response.status)) {
    const parsedError = errorResponseSchema.safeParse(json);
    if (parsedError.success) {
      const { code, message, details } = parsedError.data.error;
      throw new ApiError(response.status, code, message, details);
    }
    throw new ApiError(response.status, 'INTERNAL_ERROR', `Request failed (${response.status})`);
  }

  const parsed = options.schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', `Unexpected response from ${path}`);
  }
  return parsed.data;
}
