import type { UnitLevel as Level } from '@engt/shared';

/**
 * The one spoken-English register used by every prompt: natural, casual American English as
 * friendly people speak it day to day (the tone of a friendly American YouTuber or the show
 * "Silicon Valley", as examples only), clear enough
 * for a learner. Not textbook English, not posh British, not heavy slang.
 */
export const SPOKEN_STYLE = [
  'Register: natural spoken American English, the way regular, friendly, educated Americans really talk day to day. Warm, casual, clear and direct.',
  '- Reference for the tone (examples only, topics are everyday life, not tech): people in the TV show "Silicon Valley", a friendly American YouTuber, coworkers chatting at lunch. Plain and clear, never fancy. No swearing, no quoting shows.',
  "- Always use contractions (I'm, you're, it's, didn't, I'd, gonna only when it sounds natural in speech).",
  '- Prefer everyday phrasal verbs and chunks over formal words: "figure out" not "determine", "get to" not "arrive at", "a lot of" not "numerous", "pretty much", "kind of", "end up", "hang out", "work out", "be into".',
  '- Natural reactions and fillers are welcome in small doses: "Oh nice!", "No way!", "That makes sense.", "Honestly,", "I mean,", "So,".',
  '- American words and spelling: apartment, vacation, cell phone, movie, line, color, gotten.',
  '- Grammar people actually use when talking: present and past simple and continuous, present perfect, going to / gonna, will, can, could, should, have to, used to, would for hypotheticals, if-clauses, phrasal verbs, short questions and tags.',
  '- Avoid formal, written or British grammar: whom, shall, ought to, needn\'t, inversions ("Had I known", "Never have I", "Were I you", "Should it rain"), "if it should", "were it not for", "in order not to", "so as to", subjunctive like "I suggest he go", participle clauses ("Having finished, I left").',
  '- Avoid textbook phrasing ("Furthermore", "Indeed", "one should", "In my opinion,"), British-only words (flat, holiday, fortnight, brilliant, cheers, mate) and heavy slang or swearing.',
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
  'Warm and upbeat, like a friendly American friend: curious, positive, a bit playful, talks in everyday American English.';

/**
 * American usage that must never be "corrected" (used by correction, analysis and detection).
 */
export const AMERICAN_USAGE_OK = [
  'Everyday American usage is CORRECT and must never be corrected toward formal or British grammar:',
  '- Past Simple with just / already / yet ("I just ate", "Did you finish yet?", "I already told him").',
  '- "gotten", "who" instead of "whom", "Should I…?" instead of "Shall I…?", "should" instead of "ought to", "there\'s" before a plural in casual speech, "gonna" / "wanna".',
  '- Prepositions at the end ("Who did you go with?") and starting a sentence with "And", "But" or "So".',
].join('\n');
