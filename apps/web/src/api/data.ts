import type { z } from 'zod';

/** Failure to load or read a data file of the static site. */
export class DataError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DataError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * URL of a file written by `pnpm static:export` (served next to the page, under data/). The build
 * version keeps a new build from reading files of an older one out of the browser cache.
 */
export function dataUrl(
  path: string,
  base: string = import.meta.env.BASE_URL,
  version: string | undefined = import.meta.env.VITE_DATA_VERSION,
): string {
  const url = `${base.endsWith('/') ? base : `${base}/`}data/${path}`;
  return version ? `${url}?v=${encodeURIComponent(version)}` : url;
}

/** Loads a static JSON data file and validates it with a schema from @engt/shared. */
export async function loadData<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
  fetchImpl: FetchLike = (input, init) => fetch(input, init),
): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(dataUrl(path), signal ? { signal } : undefined);
  } catch (error) {
    throw new DataError(0, error instanceof Error ? error.message : 'Network error');
  }
  if (!response.ok) {
    throw new DataError(
      response.status,
      response.status === 404 ? 'Not found' : `Could not load ${path} (${response.status})`,
    );
  }
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new DataError(response.status, `Unexpected data in ${path}`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new DataError(response.status, `Unexpected data in ${path}`);
  return parsed.data;
}
