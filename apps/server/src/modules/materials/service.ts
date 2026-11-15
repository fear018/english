import { modelStorySchema, type ModelStoryResponse } from '@engt/shared';
import { eq } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import type { AppConfig } from '../../config/index.js';
import type { Db } from '../../db/client.js';
import { sessionMaterials } from '../../db/schema/index.js';
import { modelStoryPrompt } from '../../prompts/model-story.js';
import { runJsonPrompt } from '../../prompts/types.js';
import type { LlmClient } from '../../providers/llm/index.js';
import type { SessionRow } from '../sessions/repository.js';
import { getSettings } from '../settings/repository.js';
import { completionRules } from '../units/routes.js';
import { getUnitDetail } from '../units/repository.js';

/** Generates and stores the model story of a practice session (one retry). */
export class MaterialsService {
  private readonly inFlight = new Map<string, Promise<void>>();

  constructor(
    private readonly deps: { db: Db; llm: LlmClient; config: AppConfig; log: FastifyBaseLogger },
  ) {}

  /** Starts generation in the background if there is no story yet. */
  ensureModelStory(session: SessionRow): Promise<void> {
    const running = this.inFlight.get(session.id);
    if (running) return running;
    const job = this.generate(session).finally(() => this.inFlight.delete(session.id));
    this.inFlight.set(session.id, job);
    return job;
  }

  async getModelStory(session: SessionRow): Promise<ModelStoryResponse> {
    const [row] = await this.deps.db
      .select()
      .from(sessionMaterials)
      .where(eq(sessionMaterials.sessionId, session.id));
    if (!row) {
      void this.ensureModelStory(session);
      return { status: 'pending', story: null };
    }
    if (row.status !== 'done') return { status: row.status, story: null };
    const story = modelStorySchema.safeParse(row.content);
    return story.success
      ? { status: 'done', story: story.data }
      : { status: 'failed', story: null };
  }

  /** Resolves when all running generations finished (tests and shutdown). */
  async drain(): Promise<void> {
    await Promise.allSettled([...this.inFlight.values()]);
  }

  private async generate(session: SessionRow): Promise<void> {
    const { db, llm, config, log } = this.deps;
    const [existing] = await db
      .select({ status: sessionMaterials.status })
      .from(sessionMaterials)
      .where(eq(sessionMaterials.sessionId, session.id));
    if (existing?.status === 'done') return;
    await db
      .insert(sessionMaterials)
      .values({ sessionId: session.id, status: 'pending', model: config.providers.llmModelMain })
      .onConflictDoUpdate({
        target: sessionMaterials.sessionId,
        set: { status: 'pending', errorMessage: null, updatedAt: new Date() },
      });

    const unit = await getUnitDetail(db, completionRules(config), session.unitId);
    const settings = await getSettings(db);
    const input = {
      level: settings.level,
      unitTitle: unit?.title ?? session.unitId,
      topic: session.topic ?? unit?.conversationTopics[0] ?? 'everyday life',
      grammar: (unit?.grammar ?? []).map((g) => ({ name: g.name, description: g.description })),
      vocab: (unit?.vocab ?? []).map((v) => v.lemma),
    };
    let lastError = 'unknown error';
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const story = await runJsonPrompt(llm, modelStoryPrompt, input, { sessionId: session.id });
        await db
          .update(sessionMaterials)
          .set({ status: 'done', content: story, updatedAt: new Date() })
          .where(eq(sessionMaterials.sessionId, session.id));
        return;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        log.warn({ err: error, sessionId: session.id, attempt }, 'Model story failed');
      }
    }
    await db
      .update(sessionMaterials)
      .set({ status: 'failed', errorMessage: lastError, updatedAt: new Date() })
      .where(eq(sessionMaterials.sessionId, session.id));
  }
}
