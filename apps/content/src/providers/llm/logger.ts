import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LlmCallLogEntry, LlmCallLogger } from './types.js';

/** Default log of the model calls (tokens per call), to check what content cost. Gitignored. */
export const DEFAULT_LLM_LOG = fileURLToPath(
  new URL('../../../../../logs/llm-calls.jsonl', import.meta.url),
);

/** Appends every model call as one JSON line (with its time) to a file. */
export class FileLlmCallLogger implements LlmCallLogger {
  constructor(private readonly path: string = DEFAULT_LLM_LOG) {}

  async log(entry: LlmCallLogEntry): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true });
    await appendFile(this.path, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
  }
}

export class MemoryLlmCallLogger implements LlmCallLogger {
  readonly entries: LlmCallLogEntry[] = [];

  log(entry: LlmCallLogEntry): Promise<void> {
    this.entries.push(entry);
    return Promise.resolve();
  }
}
