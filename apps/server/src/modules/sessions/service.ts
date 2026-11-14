import type { FastifyBaseLogger } from 'fastify';
import type { LiveSession } from './live-session.js';
import { endSession, type SessionRow } from './repository.js';
import type { Db } from '../../db/client.js';

export type SessionEndedHandler = (session: SessionRow) => Promise<void> | void;

/** Registry of live connections and post-session hooks. */
export class SessionService {
  private readonly live = new Map<string, LiveSession>();
  private readonly endedHandlers: SessionEndedHandler[] = [];
  private readonly background = new Set<Promise<void>>();

  constructor(
    private readonly db: Db,
    private readonly log: FastifyBaseLogger,
  ) {}

  /** Registers a live connection; an older connection for the same session is closed. */
  async attach(live: LiveSession): Promise<void> {
    const previous = this.live.get(live.session.id);
    this.live.set(live.session.id, live);
    if (previous && previous !== live) await previous.close();
  }

  detach(live: LiveSession): void {
    if (this.live.get(live.session.id) === live) this.live.delete(live.session.id);
  }

  getLive(sessionId: string): LiveSession | undefined {
    return this.live.get(sessionId);
  }

  onSessionEnded(handler: SessionEndedHandler): void {
    this.endedHandlers.push(handler);
  }

  /**
   * Ends a session: closes the live connection, marks it ended, runs post-session hooks in the
   * background (analysis, metrics, progress). Returns false if it was already ended.
   */
  async end(session: SessionRow): Promise<boolean> {
    const live = this.live.get(session.id);
    if (live) {
      await live.close();
      live.send({ type: 'session_ended', sessionId: session.id });
      this.live.delete(session.id);
    }
    const changed = await endSession(this.db, session.id);
    if (changed) {
      const ended = { ...session, status: 'ended' as const, endedAt: new Date() };
      const job = (async () => {
        for (const handler of this.endedHandlers) {
          try {
            await handler(ended);
          } catch (error) {
            this.log.error({ err: error, sessionId: session.id }, 'Post-session hook failed');
          }
        }
      })();
      this.background.add(job);
      void job.finally(() => this.background.delete(job));
    }
    return changed;
  }

  /** Waits for background post-session jobs (tests and shutdown). */
  async drain(): Promise<void> {
    await Promise.all([...this.background]);
  }

  async closeAll(): Promise<void> {
    await Promise.all([...this.live.values()].map((live) => live.close()));
    this.live.clear();
    await this.drain();
  }
}
