import { CEFR_LEVELS, type CefrLevel } from '../wordlist/wordlist.js';

export interface GrammarProfileItem {
  code: string;
  name: string;
  category: string;
  level: CefrLevel;
  levelSource: 'egp' | 'core_inventory' | 'cefrj' | 'editorial';
  /** spoken = used in everyday speech; formal = written, formal or British, not needed to speak. */
  register: 'spoken' | 'formal';
  /** For formal items: what people say instead in everyday American speech. */
  spokenAlternative: string | null;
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

/**
 * Items that are formal, written or British and not needed for natural spoken (American) English,
 * with what people say instead. Editorial list.
 */
export const FORMAL_ITEMS: Record<string, string | null> = {
  'PRELO.whom': 'who: "the guy who I talked to"',
  'INT.whom': 'who: "Who did you talk to?"',
  'INT.PREP_WH': 'preposition at the end: "Who did you go with?"',
  'MD.shall.AFF': 'will / should',
  'INTF.shall_I': '"Should I…?" or "Do you want me to…?"',
  'INTF.shall_we': '"Should we…?" or "Let\'s…"',
  'MD.ought_to.AFF': 'should',
  'MD.dare.AFF': 'only in fixed phrases: "Don\'t you dare", "How dare you"',
  'PREF.one_another': 'each other',
  'RB.NEG.QU': '"hardly ever", "barely", "almost never"',
  'TO.be_to_do': '"have to" or "be supposed to"',
  'TO.in_order_not_to_do': '"so I don\'t…": "I left early so I wouldn\'t miss the bus"',
  'TO.so_as_not_to_do': '"so I don\'t…"',
  'TO.so_as_to_do': 'just "to": "I called to ask…"',
  'TO.to_have_been_done': 'a simple clause: "It seems they fixed it"',
  'VG.having_been_VN': 'a simple clause: "After they fixed it…"',
  'VG.having_VN': '"After I…": "After I finished, I left"',
  'VG.being_VN': 'a simple clause: "I don\'t like when people interrupt me"',
  'PASS.FUTPF.AFF': '"will be done by…" or active voice',
  'PASS.MDPRG.AFF': 'active voice',
  'PASS.FUTPRG.AFF': 'active voice',
  'TA.FUTPFPRG.AFF':
    '"by then I\'ll have been…" is rare; use "I\'ll have worked here for five years"',
  'VN.P.AFF': '"When / Because…" clause',
  'VG.P.AFF': '"When / Because / While…" clause',
  'PREL.as': '"like": "people like you"',
  'INV.never.etc': 'normal order: "I\'ve never seen anything like it"',
  'SUBJ.if_should': '"if": "If it rains tomorrow…"',
  'SUBJ.INV.should': '"if": "If it rains tomorrow…"',
  'SUBJ.INV.PAST': '"If I were you…"',
  'SUBJ.INV.PASTPF': '"If I\'d known…"',
  'SUBJ.were_it_not_for': '"If it wasn\'t for…"',
  'SUBJ.had_it_not_been_for': '"If it hadn\'t been for…"',
  'SUBJ.if_it_were_not_for': '"If it wasn\'t for…"',
  'SUBJ.PRS.AFF': '"I think he should…": "I suggested he should call"',
  'SUBJ.as_if.though_PASTPF': '"like": "She looked like she\'d seen a ghost"',
  'MD.may_well.AFF': 'probably',
  'MD.might_well.AFF': 'probably',
  'MD.may_as_well.AFF': 'might as well',
  'PP.V_it_that': 'a simple clause: "It\'s weird that…"',
  'EMP.PP.RB.AFF': 'a simple sentence: "I met her in 2019"',
  'INTF.may_I': '"Can I…?"',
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
    const formal = code in FORMAL_ITEMS;
    items.push({
      code,
      name,
      category: CATEGORY_BY_PREFIX[prefix] ?? 'Other',
      level,
      levelSource,
      register: formal ? 'formal' : 'spoken',
      spokenAlternative: formal ? (FORMAL_ITEMS[code] ?? null) : null,
      sort: index,
    });
  });
  return items;
}
