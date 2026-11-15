import type { AppConfig } from '../../../config/index.js';
import type { Db } from '../../../db/client.js';
import type { LlmClient } from '../../../providers/llm/index.js';
import { getSettings } from '../../settings/repository.js';
import { getRecurringErrors } from '../../targets/repository.js';
import { completionRules } from '../../units/routes.js';
import { getUnitDetail } from '../../units/repository.js';
import { findWordsAboveLevel, hasWordlist } from '../../wordlist/wordlist.js';
import type { ModeController } from '../live-session.js';
import { pickPracticeTopic } from '../create.js';
import type { SessionRow } from '../repository.js';
import { eq } from 'drizzle-orm';
import { stories } from '../../../db/schema/index.js';
import { cardForTopic } from '../../ielts/monologue.js';
import { PracticeController } from './practice.js';
import { VlogPrepController } from './vlog-prep.js';
import { VlogRecordController } from './vlog-record.js';
import { getOutline } from '../../vlog/repository.js';

export interface ControllerDeps {
  db: Db;
  llm: LlmClient;
  config: AppConfig;
}

/** Picks and prepares the controller for a session mode. */
export async function createModeController(
  deps: ControllerDeps,
  session: SessionRow,
): Promise<ModeController> {
  const { db, llm, config } = deps;
  switch (session.mode) {
    case 'practice': {
      const unit = await getUnitDetail(db, completionRules(config), session.unitId);
      if (!unit) throw new Error(`Unit ${session.unitId} not found`);
      const wordlist = await hasWordlist(db);
      const topic = session.topic ?? (await pickPracticeTopic(db, session.unitId));
      const [story] = session.storyId
        ? await db.select().from(stories).where(eq(stories.id, session.storyId))
        : [];
      const controller = new PracticeController({
        db,
        llm,
        config,
        session,
        settings: await getSettings(db),
        unit,
        recurringErrors: await getRecurringErrors(db),
        topic,
        card: story
          ? {
              title: `Retell "${story.title}" in your own words.`,
              points: story.retellPoints,
              closing: 'and say what you think about it.',
            }
          : cardForTopic(unit.cueCards, topic),
        ...(story ? { story: { title: story.title, questions: story.questions } } : {}),
        findHardWords: wordlist
          ? async (text, maxLevel) =>
              (await findWordsAboveLevel(db, text, maxLevel)).map((w) => w.word)
          : null,
      });
      await controller.load();
      return controller;
    }
    case 'vlog_prep': {
      const unit = await getUnitDetail(db, completionRules(config), session.unitId);
      if (!unit) throw new Error(`Unit ${session.unitId} not found`);
      return new VlogPrepController({ llm, session, settings: await getSettings(db), unit });
    }
    case 'vlog_record':
      return new VlogRecordController({
        llm,
        session,
        outline: session.prepSessionId ? await getOutline(db, session.prepSessionId) : null,
        pauseMs: config.thresholds.vlogPauseMs,
        maxWords: config.thresholds.vlogOverlayMaxWords,
      });
  }
}
