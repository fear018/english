import { describe, expect, it } from 'vitest';
import { detectVocab } from './vocab.js';

const targets = [
  { id: 'commute', lemma: 'commute' },
  { id: 'get-up', lemma: 'get up' },
  { id: 'chores', lemma: 'household chores' },
  { id: 'in-charge', lemma: 'be in charge of' },
  { id: 'figure-out', lemma: 'figure out' },
  { id: 'deadline', lemma: 'deadline' },
  { id: 'look-forward', lemma: 'look forward to' },
  { id: 'weekdays', lemma: 'on weekdays' },
];

function ids(utterance: string) {
  return detectVocab(utterance, targets).map((h) => h.targetId);
}

describe('detectVocab (T-34)', () => {
  it('matches inflected single words', () => {
    expect(ids('She commutes every day')).toEqual(['commute']);
    expect(ids('Yesterday I commuted by train')).toEqual(['commute']);
    expect(ids('We had two deadlines')).toEqual(['deadline']);
  });

  it('matches phrasal verbs, including irregular and split forms', () => {
    expect(ids('I got up at six')).toEqual(['get-up']);
    expect(ids("I still haven't figured it out")).toEqual(['figure-out']);
    expect(ids("I'm really looking forward to Saturday")).toEqual(['look-forward']);
  });

  it('matches multi-word phrases with contractions', () => {
    expect(ids("I'm in charge of the new app")).toEqual(['in-charge']);
    expect(ids('On weekdays I do the household chores')).toEqual(['chores', 'weekdays']);
  });

  it('does not match partial or reordered phrases', () => {
    expect(ids('I get to work early, and then I go up')).toEqual([]);
    expect(ids('my household is big')).toEqual([]);
  });

  it('returns a short excerpt around the hit', () => {
    const [hit] = detectVocab(
      'Well, um, usually I commute by metro to the office every day',
      targets,
    );
    expect(hit?.excerpt).toBe('well usually i commute by metro to the');
  });
});

describe('repository curriculum vocabulary', () => {
  it('detects every unit word in its own example sentence', async () => {
    const { loadCurriculum } = await import('../curriculum/loader.js');
    const units = await loadCurriculum();
    const misses: string[] = [];
    for (const unit of units) {
      for (const target of unit.vocab_targets) {
        const hits = detectVocab(target.example, [{ id: target.lemma, lemma: target.lemma }]);
        if (hits.length === 0) misses.push(`${unit.id}: "${target.lemma}" in "${target.example}"`);
      }
    }
    expect(misses).toEqual([]);
  });
});
