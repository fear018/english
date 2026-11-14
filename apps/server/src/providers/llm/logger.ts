import type { Db } from '../../db/client.js';
import { llmCalls } from '../../db/schema/index.js';
import type { LlmCallLogEntry, LlmCallLogger } from './types.js';

export class DbLlmCallLogger implements LlmCallLogger {
  constructor(private readonly db: Db) {}

  async log(entry: LlmCallLogEntry): Promise<void> {
    await this.db.insert(llmCalls).values({
      purpose: entry.purpose,
      model: entry.model,
      inputTokens: entry.inputTokens,
      outputTokens: entry.outputTokens,
      latencyMs: entry.latencyMs,
      success: entry.success,
      errorMessage: entry.errorMessage ?? null,
      sessionId: entry.sessionId ?? null,
    });
  }
}

export class MemoryLlmCallLogger implements LlmCallLogger {
  readonly entries: LlmCallLogEntry[] = [];

  log(entry: LlmCallLogEntry): Promise<void> {
    this.entries.push(entry);
    return Promise.resolve();
  }
}
