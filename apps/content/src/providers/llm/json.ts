import { z } from 'zod';

/** Extracts the first JSON object or array from model output (handles ```json fences and prose). */
export function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = (fenced?.[1] ?? text).trim();
  try {
    return JSON.parse(candidate);
  } catch {
    // fall through to bracket scan
  }
  const start = candidate.search(/[[{]/);
  if (start === -1) {
    throw new SyntaxError('No JSON found in model output');
  }
  const open = candidate[start];
  const close = open === '{' ? '}' : ']';
  const end = candidate.lastIndexOf(close);
  if (end <= start) {
    throw new SyntaxError('Unterminated JSON in model output');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

export type JsonParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseJsonOutput<T>(text: string, schema: z.ZodType<T>): JsonParseResult<T> {
  let raw: unknown;
  try {
    raw = extractJson(text);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON' };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: z.prettifyError(parsed.error) };
  }
  return { ok: true, value: parsed.data };
}

/** Instruction appended to the system prompt of every JSON call. */
export function jsonInstruction(schema: z.ZodType): string {
  const jsonSchema = JSON.stringify(z.toJSONSchema(schema, { io: 'input' }));
  return [
    'Respond with a single JSON value only: no prose, no markdown fences.',
    `It must validate against this JSON Schema: ${jsonSchema}`,
  ].join('\n');
}
