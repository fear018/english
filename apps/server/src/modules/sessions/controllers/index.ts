import type { AppConfig } from '../../../config/index.js';
import type { Db } from '../../../db/client.js';
import type { LlmClient } from '../../../providers/llm/index.js';
import type { ModeController } from '../live-session.js';
import type { SessionRow } from '../repository.js';
import { TranscriptOnlyController } from './basic.js';

export interface ControllerDeps {
  db: Db;
  llm: LlmClient;
  config: AppConfig;
}

/** Picks the controller for a session mode. */
export function createModeController(
  _deps: ControllerDeps,
  session: SessionRow,
): Promise<ModeController> {
  switch (session.mode) {
    case 'practice':
    case 'vlog_prep':
      return Promise.resolve(new TranscriptOnlyController('free'));
    case 'vlog_record':
      return Promise.resolve(new TranscriptOnlyController('record'));
  }
}
