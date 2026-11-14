import type { ServerMessage, UnitDetail } from '@engt/shared';
import type { Db } from '../../db/client.js';
import { grammarDetectionPrompt } from '../../prompts/grammar-detection.js';
import { runJsonPrompt } from '../../prompts/types.js';
import type { LlmClient } from '../../providers/llm/index.js';
import type { UtteranceRow } from '../sessions/repository.js';
import { insertTargetUsages, type TargetUsageRow } from './repository.js';
import { detectVocab } from './vocab.js';

/**
 * Live target tracking for one session (T-34, T-35).
 * Vocab: lemma match, synchronous. Grammar: fast model per user turn, asynchronous.
 */
export class TargetTracker {
  /** Session tallies per target id. */
  private readonly tallies = new Map<string, { correct: number; total: number }>();

  constructor(
    private readonly deps: {
      db: Db;
      llm: LlmClient;
      unit: UnitDetail;
      sessionId: string;
      send: (message: ServerMessage) => void;
    },
  ) {}

  /** Restores tallies after a reconnect. */
  load(rows: TargetUsageRow[]): void {
    for (const row of rows) this.count(row.targetId, row.correct);
  }

  /** Correct uses so far per target id (for the context builder). */
  hitCounts(): Record<string, number> {
    return Object.fromEntries([...this.tallies].map(([id, t]) => [id, t.correct]));
  }

  private count(targetId: string, correct: boolean) {
    const tally = this.tallies.get(targetId) ?? { correct: 0, total: 0 };
    tally.total += 1;
    if (correct) tally.correct += 1;
    this.tallies.set(targetId, tally);
    return tally;
  }

  private emit(rows: TargetUsageRow[]) {
    for (const row of rows) {
      const tally = this.count(row.targetId, row.correct);
      this.deps.send({
        type: 'target_hit',
        targetType: row.targetType,
        targetId: row.targetId,
        correct: row.correct,
        excerpt: row.excerpt,
        sessionCorrect: tally.correct,
        sessionTotal: tally.total,
      });
    }
  }

  async trackVocab(utterance: UtteranceRow): Promise<void> {
    const hits = detectVocab(
      utterance.text,
      this.deps.unit.vocab.map((v) => ({ id: v.id, lemma: v.lemma })),
    );
    const rows = await insertTargetUsages(
      this.deps.db,
      hits.map((hit) => ({
        sessionId: this.deps.sessionId,
        utteranceId: utterance.id,
        targetType: 'vocab' as const,
        targetId: hit.targetId,
        correct: true,
        excerpt: hit.excerpt,
      })),
    );
    this.emit(rows);
  }

  async trackGrammar(utterance: UtteranceRow, previousAiMessage: string | null): Promise<void> {
    const grammar = this.deps.unit.grammar;
    if (grammar.length === 0 || utterance.text.split(/\s+/).length < 2) return;
    const result = await runJsonPrompt(
      this.deps.llm,
      grammarDetectionPrompt,
      {
        targets: grammar.map((g) => ({ key: g.key, name: g.name, detectionHint: g.detectionHint })),
        previousAiMessage,
        utterance: utterance.text,
      },
      { sessionId: this.deps.sessionId },
    );
    const byKey = new Map(grammar.map((g) => [g.key, g.id]));
    const rows = await insertTargetUsages(
      this.deps.db,
      result.usages.flatMap((usage) => {
        const targetId = byKey.get(usage.target);
        return targetId
          ? [
              {
                sessionId: this.deps.sessionId,
                utteranceId: utterance.id,
                targetType: 'grammar' as const,
                targetId,
                correct: usage.correct,
                excerpt: usage.excerpt.slice(0, 200),
              },
            ]
          : [];
      }),
    );
    this.emit(rows);
  }
}
