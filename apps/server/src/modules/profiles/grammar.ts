import { CEFR_LEVELS, type CefrLevel } from '../wordlist/wordlist.js';

export interface GrammarProfileItem {
  code: string;
  name: string;
  category: string;
  level: CefrLevel;
  levelSource: 'egp' | 'core_inventory' | 'cefrj' | 'editorial';
  sort: number;
}

/** First CEFR level mentioned in a cell ("A2-C1" → A2, "B1, C2" → B1, "B2.1" → B2). */
export function firstLevel(cell: string | undefined): CefrLevel | null {
  const match = /\b(A1|A2|B1|B2|C1|C2)/.exec(cell ?? '');
  const level = match?.[1];
  return level && (CEFR_LEVELS as readonly string[]).includes(level) ? (level as CefrLevel) : null;
}

/** Friendly categories for the shorthand-code prefixes of the CEFR-J Grammar Profile. */
const CATEGORY_BY_PREFIX: Record<string, string> = {
  PP: 'Pronouns and determiners',
  PGEN: 'Pronouns and determiners',
  PPO: 'Pronouns and determiners',
  DT: 'Pronouns and determiners',
  QUANT: 'Pronouns and determiners',
  PPOS: 'Pronouns and determiners',
  PREFL: 'Pronouns and determiners',
  PIND: 'Pronouns and determiners',
  PREF: 'Pronouns and determiners',
  P: 'Pronouns and determiners',
  NN: 'Pronouns and determiners',
  TA: 'Tenses and aspect',
  V: 'Tenses and aspect',
  MD: 'Modal verbs',
  PASS: 'Passive',
  VN: 'Passive',
  TO: 'Infinitive, -ing and verb patterns',
  VG: 'Infinitive, -ing and verb patterns',
  CAUS: 'Infinitive, -ing and verb patterns',
  PERC: 'Infinitive, -ing and verb patterns',
  PHV: 'Infinitive, -ing and verb patterns',
  VP: 'Infinitive, -ing and verb patterns',
  INT: 'Questions',
  INTF: 'Questions',
  TAG: 'Questions',
  SUBJ: 'Conditionals and wishes',
  CL: 'Clauses and linking',
  CL_after: 'Clauses and linking',
  CC: 'Clauses and linking',
  PREL: 'Relative clauses',
  PRELO: 'Relative clauses',
  PRELGEN: 'Relative clauses',
  RBREL: 'Relative clauses',
  WH: 'Relative clauses',
  PREP: 'Relative clauses',
  INDSP: 'Reported speech',
  INDQ: 'Reported speech',
  COMP: 'Comparison and degree',
  RBDEG: 'Comparison and degree',
  RB: 'Adverbs and prepositions',
  IN: 'Adverbs and prepositions',
  EMP: 'Emphasis and word order',
  INV: 'Emphasis and word order',
  EXCL: 'Emphasis and word order',
  EX: 'Emphasis and word order',
  IMP: 'Emphasis and word order',
};

/**
 * Levels for the 21 items that have no level in any source column (editorial judgement,
 * shown as such in the app).
 */
export const EDITORIAL_LEVELS: Record<string, CefrLevel> = {
  'so ADJ a/an NOUN': 'B2',
  'too ADJ a/an NOUN': 'C1',
  'PASSIVE: AUX+PROGRESSIVE': 'B2',
  'TO-INFINITIVE: to have been DONE': 'C1',
  '-thing to DO': 'A2',
  'in order not to DO': 'B2',
  'so as not to DO': 'C1',
  'VERB OBJECT not to DO': 'B2',
  'IMPERATIVE (BE)': 'A1',
  'MODAL/AUX: might well': 'C1',
  'MODAL/AUX: would rather': 'B2',
  'V+it+ADJ(+for+NP)+that+CLAUSE': 'C1',
  'EXCLAMATION: How ...!': 'A2',
  'PSEUDO-CLEFT SENTENCE: WHAT': 'C1',
  'FEEL/HEAR/SEE+NP+PAST PARTICIPLE': 'C1',
  'AS IF/THOUGH+THIRD CONDITIONAL': 'C2',
  'INVERSION: SECOND CONDITIONAL (e.g. Were I in your place, ....)': 'C2',
  'INVERSION: THIRD CONDITIONAL (e.g. Had I known it, ....)': 'C2',
  'WH- QUESTION: PREP what/which/whom/whose ...?': 'B2',
  'FUNCTIONAL QUESTION: Why not ...?': 'A2',
};

/** Main items (sentence-type variants like 37-1 are folded into item 37). */
export function parseGrammarProfile(rows: Record<string, string>[]): GrammarProfileItem[] {
  const items: GrammarProfileItem[] = [];
  rows.forEach((row, index) => {
    const id = row.ID?.trim() ?? '';
    const code = row['Shorthand Code']?.trim() ?? '';
    const name = row['Grammatical Item']?.trim() ?? '';
    if (!id || id.includes('-') || !code || !name) return;
    let level: CefrLevel | null = firstLevel(row.EGP);
    let levelSource: GrammarProfileItem['levelSource'] = 'egp';
    if (!level) {
      level = firstLevel(row['Core Inventory']);
      levelSource = 'core_inventory';
    }
    if (!level) {
      level = firstLevel(row['CEFR-J Level']) ?? firstLevel(row['FREQ*DISP']);
      levelSource = 'cefrj';
    }
    if (!level) {
      level = EDITORIAL_LEVELS[name] ?? 'C1';
      levelSource = 'editorial';
    }
    const prefix = code.split('.')[0] ?? '';
    items.push({
      code,
      name,
      category: CATEGORY_BY_PREFIX[prefix] ?? 'Other',
      level,
      levelSource,
      sort: index,
    });
  });
  return items;
}
