import type { SessionPhase } from '@engt/shared';
import type { ModeController } from '../live-session.js';

/** Controller without AI dialog: transcript only. Used for tests and as a base. */
export class TranscriptOnlyController implements ModeController {
  readonly hasDialog = false;

  constructor(private readonly sessionPhase: SessionPhase = 'record') {}

  phase(): SessionPhase {
    return this.sessionPhase;
  }

  nextReply(): AsyncIterable<string> | null {
    return null;
  }
}
