import type { Level } from '@engt/shared';

/**
 * The one spoken-English register used by every prompt: natural, casual American English as
 * friendly people speak it day to day (think a warm, upbeat Silicon Valley vlogger), clear enough
 * for a learner. Not textbook English, not posh British, not heavy slang.
 */
export const SPOKEN_STYLE = [
  'Register: natural spoken American English, the way friendly, educated people really talk day to day. Warm, casual, clear and direct.',
  '- Reference: how people talk in the Bay Area tech world, like the characters in the TV show "Silicon Valley" or a friendly tech YouTuber: plain, clear, a bit witty, never fancy. Match that register only (no swearing, no quoting the show).',
  "- Always use contractions (I'm, you're, it's, didn't, I'd, gonna only when it sounds natural in speech).",
  '- Prefer everyday phrasal verbs and chunks over formal words: "figure out" not "determine", "get to" not "arrive at", "a lot of" not "numerous", "pretty much", "kind of", "end up", "hang out", "work out", "be into".',
  '- Natural reactions and fillers are welcome in small doses: "Oh nice!", "No way!", "That makes sense.", "Honestly,", "I mean,", "So,".',
  '- American words and spelling: apartment, vacation, cell phone, movie, line, color, gotten.',
  '- Avoid textbook and formal phrasing ("Furthermore", "Indeed", "whom", "shall", "one should", "In my opinion,"), British-only words (flat, holiday, fortnight, brilliant, cheers, mate) and heavy slang or swearing.',
].join('\n');

/** How much natural vocabulary to use at each learner level. */
export function levelGuide(level: Level): string {
  return level === 'B1'
    ? 'Learner level B1: short, clear sentences and common words, but do use the everyday phrasal verbs, chunks and reactions native speakers use all the time. Skip rare idioms.'
    : 'Learner level B2: natural everyday speech with common phrasal verbs, chunks and common idioms. Nothing rare or old-fashioned.';
}

/** Full style block for prompts that produce English for the learner to read or say. */
export function styleBlock(level: Level): string {
  return `${SPOKEN_STYLE}\n${levelGuide(level)}`;
}

export const DEFAULT_COHOST_STYLE =
  'Warm and upbeat, like a friend from San Francisco who works in tech: curious, positive, a bit playful, talks in everyday American English.';
