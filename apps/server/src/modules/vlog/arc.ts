import type { ArcItem } from '@engt/shared';

export { buildArc, toCue } from '@engt/shared';
import { tokenSetContainment, tokenSetSimilarity } from '../../lib/text.js';

/** Connector phrases shown on a pause when the learner should keep going on the same point. */
export const CONNECTORS = [
  'And then…',
  'After that…',
  'The best part was…',
  'Another thing is…',
  'To be honest…',
  'What I noticed was…',
];

export interface ArcState {
  currentIndex: number;
  completed: number[];
}

export interface ArcMatch {
  index: number;
  score: number;
}

export interface ArcThresholds {
  /** Accept the best match at or above this score. */
  accept: number;
  /** Between `unclear` and `accept`, ask the model (T-46). Below, ignore. */
  unclear: number;
}

export const DEFAULT_ARC_THRESHOLDS: ArcThresholds = { accept: 0.35, unclear: 0.15 };

/** Scores an utterance against each arc item; items at or ahead of the current point win ties. */
export function scoreArc(arc: ArcItem[], utterance: string, state: ArcState): ArcMatch[] {
  return arc.map((item, index) => {
    const containment = tokenSetContainment(item.text, utterance);
    const similarity = tokenSetSimilarity(item.text, utterance);
    let score = Math.max(containment, similarity);
    // Small bias toward the current and next items (people follow the outline order).
    if (index === state.currentIndex || index === state.currentIndex + 1) score += 0.05;
    if (state.completed.includes(index) && index < state.currentIndex) score -= 0.05;
    return { index, score };
  });
}

export function bestMatch(matches: ArcMatch[]): ArcMatch | null {
  return matches.reduce<ArcMatch | null>(
    (best, m) => (!best || m.score > best.score ? m : best),
    null,
  );
}

/** Moves the arc to `index`: earlier items count as completed. */
export function advance(state: ArcState, index: number): ArcState {
  if (index < 0) return state;
  const completed = new Set(state.completed);
  for (let i = 0; i < index; i++) completed.add(i);
  return {
    currentIndex: Math.max(state.currentIndex, index),
    completed: [...completed].sort((a, b) => a - b),
  };
}

/**
 * R-41: overlay on a pause. If the learner covered the current point, show the next point;
 * otherwise a connector phrase to continue the same point.
 */
export function pauseCue(
  arc: ArcItem[],
  state: ArcState,
  coveredCurrent: boolean,
  pauseCount: number,
): string {
  if (state.currentIndex < 0) return arc[0]?.cue ?? 'Start with a greeting';
  const next = arc[state.currentIndex + 1];
  if (coveredCurrent && next) return `Next: ${next.cue}`;
  if (!next) return 'Say goodbye and stop recording';
  return CONNECTORS[pauseCount % CONNECTORS.length] ?? 'And then…';
}
