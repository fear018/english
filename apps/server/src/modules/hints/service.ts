import type { HintLevel, Level } from '@engt/shared';
import { tokenSetSimilarity } from '../../lib/text.js';
import { hintPrompt, type HintOutput } from '../../prompts/hint.js';
import { runJsonPrompt } from '../../prompts/types.js';
import type { LlmClient } from '../../providers/llm/index.js';
import { enforceHintLength } from './policy.js';

export interface GenerateHintInput {
  level: HintLevel;
  learnerLevel: Level;
  lastAiMessage: string;
  partialAnswer: string;
  targets: { id: string; label: string }[];
  earlierHints: string[];
  recentUtterances: string[];
  /** R-15 threshold (default 0.7). */
  rejectSimilarity: number;
  sessionId?: string;
}

export function maxSimilarity(text: string, others: string[]): number {
  return others.reduce((max, other) => Math.max(max, tokenSetSimilarity(text, other)), 0);
}

/**
 * Generates a hint (T-31): fast model, JSON output, R-12 length limits,
 * R-15 rejection (similarity ≥ threshold to earlier hints or recent utterances) with one retry.
 */
export async function generateHint(
  llm: LlmClient,
  input: GenerateHintInput,
): Promise<Omit<HintOutput, 'level'> & { level: HintLevel; retried: boolean }> {
  const avoid = [...input.earlierHints, ...input.recentUtterances];
  const validIds = new Set(input.targets.map((t) => t.id));
  const options = input.sessionId ? { sessionId: input.sessionId } : {};

  const ask = async (extraAvoid: string[]) => {
    const output = await runJsonPrompt(
      llm,
      hintPrompt,
      {
        level: input.level,
        learnerLevel: input.learnerLevel,
        lastAiMessage: input.lastAiMessage,
        partialAnswer: input.partialAnswer,
        targets: input.targets,
        avoid: [...avoid, ...extraAvoid].slice(-12),
      },
      options,
    );
    return {
      text: enforceHintLength(output.text, input.level),
      targetIds: output.targetIds.filter((id) => validIds.has(id)),
    };
  };

  const first = await ask([]);
  if (maxSimilarity(first.text, avoid) < input.rejectSimilarity) {
    return { level: input.level, ...first, retried: false };
  }
  const second = await ask([first.text]);
  return { level: input.level, ...second, retried: true };
}
