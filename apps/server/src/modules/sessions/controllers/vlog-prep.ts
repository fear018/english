import type { SessionPhase, Settings, UnitDetail } from '@engt/shared';
import { chunked } from '../../../lib/stream.js';
import { streamTextPrompt } from '../../../prompts/types.js';
import { vlogPrepPrompt } from '../../../prompts/vlog.js';
import type { LlmClient } from '../../../providers/llm/index.js';
import type { LiveSessionApi, ModeController } from '../live-session.js';
import type { SessionRow, UtteranceRow } from '../repository.js';

export const PREP_QUESTIONS = 5;

export const PREP_DONE_MESSAGE =
  "Okay, that's plenty of material! Hit \"Done\" whenever you're ready and I'll turn this into an outline for your vlog.";

/**
 * Vlog prep (T-43): the AI asks 4–5 short questions about the day or the unit's vlog theme.
 * No hints, short replies. After the last answer it says the prep is done and stops asking.
 */
export class VlogPrepController implements ModeController {
  readonly hasDialog = true;
  private api: LiveSessionApi | undefined;

  constructor(
    private readonly deps: {
      llm: LlmClient;
      session: SessionRow;
      settings: Settings;
      unit: UnitDetail;
    },
  ) {}

  onAttach(api: LiveSessionApi): void {
    this.api = api;
  }

  phase(): SessionPhase {
    return 'prep';
  }

  nextReply(_lastUser: UtteranceRow | null): AsyncIterable<string> | null {
    const turns = this.api?.transcript() ?? [];
    const asked = turns.filter((t) => t.speaker === 'ai').length;
    const answered = turns.filter((t) => t.speaker === 'user').length;
    if (asked === 0) {
      return chunked(
        `Okay, let's get some ideas for your vlog: ${this.deps.unit.vlogTheme.charAt(0).toLowerCase()}${this.deps.unit.vlogTheme.slice(1)}. ` +
          'So first, what was the best part of your day so far?',
      );
    }
    if (answered >= PREP_QUESTIONS) {
      // One closing message, then no more replies.
      const alreadyClosed = turns.some((t) => t.speaker === 'ai' && t.text === PREP_DONE_MESSAGE);
      return alreadyClosed ? null : chunked(PREP_DONE_MESSAGE);
    }
    return streamTextPrompt(
      this.deps.llm,
      vlogPrepPrompt,
      {
        level: this.deps.settings.level,
        cohostStyle: this.deps.settings.cohostStyle,
        vlogTheme: this.deps.unit.vlogTheme,
        unitTitle: this.deps.unit.title,
        grammarNames: this.deps.unit.grammar.map((g) => g.name),
        turns: turns.map((t) => ({ speaker: t.speaker, text: t.text })),
        questionsLeft: Math.max(0, PREP_QUESTIONS - answered - 1),
      },
      { sessionId: this.deps.session.id },
    );
  }
}
