import type { ArcItem, SessionPhase, VlogOutline } from '@engt/shared';
import { runJsonPrompt } from '../../../prompts/types.js';
import { arcClassifyPrompt } from '../../../prompts/vlog.js';
import type { LlmClient } from '../../../providers/llm/index.js';
import {
  advance,
  bestMatch,
  buildArc,
  DEFAULT_ARC_THRESHOLDS,
  pauseCue,
  scoreArc,
  type ArcState,
} from '../../vlog/arc.js';
import type { LiveSessionApi, ModeController } from '../live-session.js';
import type { SessionRow, UtteranceRow } from '../repository.js';

/**
 * Vlog recording (T-46, T-47): no AI dialog. Each final utterance is mapped to the story arc
 * (similarity first, fast model when unclear); on a pause ≥ vlog_pause_ms the overlay shows the
 * next point or a connector phrase (R-41). The overlay is a separate DOM layer on the client (R-43).
 */
export class VlogRecordController implements ModeController {
  readonly hasDialog = false;
  private api: LiveSessionApi | undefined;
  private readonly arc: ArcItem[];
  private state: ArcState = { currentIndex: -1, completed: [] };
  private readonly matched = new Map<number, number>();
  private pauseTimer: NodeJS.Timeout | undefined;
  private pauseCount = 0;
  private ended = false;
  private background: Promise<void> = Promise.resolve();

  constructor(
    private readonly deps: {
      llm: LlmClient;
      session: SessionRow;
      outline: VlogOutline | null;
      pauseMs: number;
      maxWords: number;
      setTimer?: (fn: () => void, ms: number) => NodeJS.Timeout;
      clearTimer?: (timer: NodeJS.Timeout) => void;
    },
  ) {
    this.arc = deps.outline ? buildArc(deps.outline, deps.maxWords) : [];
  }

  onAttach(api: LiveSessionApi): void {
    this.api = api;
  }

  phase(): SessionPhase {
    return 'record';
  }

  nextReply(): AsyncIterable<string> | null {
    return null;
  }

  private emit(overlay: string | null): void {
    this.api?.send({
      type: 'outline_progress',
      currentIndex: this.state.currentIndex,
      completed: this.state.completed,
      overlay,
    });
  }

  onTurnState(): void {
    // First state after start: show the opening cue.
    if (this.arc.length > 0 && this.state.currentIndex === -1 && this.pauseCount === 0) {
      this.pauseCount = 0;
      this.emit(this.arc[0]?.cue ?? null);
    }
  }

  private clearPause(): void {
    if (this.pauseTimer) (this.deps.clearTimer ?? clearTimeout)(this.pauseTimer);
    this.pauseTimer = undefined;
  }

  onSpeechStart(): void {
    this.clearPause();
  }

  /** R-09, R-41: pause timer driven by VAD silence. */
  onSpeechEnd(): void {
    this.clearPause();
    if (this.ended || this.arc.length === 0) return;
    this.pauseTimer = (this.deps.setTimer ?? setTimeout)(() => {
      this.pauseTimer = undefined;
      const covered = (this.matched.get(this.state.currentIndex) ?? 0) > 0;
      this.emit(pauseCue(this.arc, this.state, covered, this.pauseCount));
      this.pauseCount += 1;
    }, this.deps.pauseMs);
  }

  async onUserUtterance(utterance: UtteranceRow): Promise<void> {
    if (this.arc.length === 0) return;
    const best = bestMatch(scoreArc(this.arc, utterance.text, this.state));
    if (!best) return;
    let index = -1;
    if (best.score >= DEFAULT_ARC_THRESHOLDS.accept) {
      index = best.index;
    } else if (best.score >= DEFAULT_ARC_THRESHOLDS.unclear) {
      index = await this.classify(utterance.text);
    }
    if (index < 0 || index < this.state.currentIndex) return;
    const moved = index !== this.state.currentIndex;
    this.state = advance(this.state, index);
    this.matched.set(index, (this.matched.get(index) ?? 0) + 1);
    if (moved) this.pauseCount = 0;
    // Highlight the current point; keep the overlay line until the next pause.
    this.emit(null);
  }

  private async classify(text: string): Promise<number> {
    try {
      const result = await runJsonPrompt(
        this.deps.llm,
        arcClassifyPrompt,
        { items: this.arc.map((item, index) => ({ index, text: item.text })), utterance: text },
        { sessionId: this.deps.session.id },
      );
      return result.index < this.arc.length ? result.index : -1;
    } catch (error) {
      this.api?.log.warn({ err: error }, 'Arc classification failed');
      return -1;
    }
  }

  async onEnd(): Promise<void> {
    this.ended = true;
    this.clearPause();
    await this.background;
  }
}
