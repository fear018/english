import { describe, expect, it } from 'vitest';
import { HintPolicy, countWords, enforceHintLength } from './policy.js';

describe('HintPolicy', () => {
  it('R-11: escalates 1 → 2 → 3 within a turn and stays at 3', () => {
    const policy = new HintPolicy({ maxL3: 5, l3ManualOnly: false });
    const levels = [];
    for (let i = 0; i < 4; i++) {
      const level = policy.nextLevel('silence');
      policy.record(level);
      levels.push(level);
    }
    expect(levels).toEqual([1, 2, 3, 3]);
  });

  it('starts again at level 1 in a new turn', () => {
    const policy = new HintPolicy({ maxL3: 5, l3ManualOnly: false });
    policy.record(policy.nextLevel('manual'));
    policy.record(policy.nextLevel('manual'));
    policy.newTurn();
    expect(policy.nextLevel('manual')).toBe(1);
  });

  it('R-13: after the session cap, escalation stops at level 2', () => {
    const policy = new HintPolicy({ maxL3: 1, l3ManualOnly: false });
    [1, 2, 3].forEach(() => policy.record(policy.nextLevel('silence')));
    expect(policy.level3Used).toBe(1);
    policy.newTurn();
    policy.record(policy.nextLevel('silence'));
    policy.record(policy.nextLevel('silence'));
    expect(policy.nextLevel('silence')).toBe(2);
    expect(policy.nextLevel('manual')).toBe(2);
  });

  it('counts level 3 hints from earlier connections of the session', () => {
    const policy = new HintPolicy({ maxL3: 2, l3ManualOnly: false, l3Used: 2 });
    policy.record(1);
    policy.record(2);
    expect(policy.nextLevel('manual')).toBe(2);
  });

  it('R-21: manual-only mode allows level 3 only on manual request', () => {
    const policy = new HintPolicy({ maxL3: 2, l3ManualOnly: true });
    policy.record(1);
    policy.record(2);
    expect(policy.nextLevel('silence')).toBe(2);
    expect(policy.nextLevel('manual')).toBe(3);
  });

  it('a cap of 0 never shows level 3', () => {
    const policy = new HintPolicy({ maxL3: 0, l3ManualOnly: false });
    policy.record(1);
    policy.record(2);
    expect(policy.nextLevel('manual')).toBe(2);
  });
});

describe('enforceHintLength (R-12)', () => {
  it('keeps hints within the limit', () => {
    expect(enforceHintLength('morning gym', 1)).toBe('morning gym');
  });

  it('cuts level 1 to 4 words and level 2 to 8 words with ellipsis', () => {
    expect(countWords(enforceHintLength('one two three four five six', 1))).toBe(4);
    const starter = enforceHintLength('On weekdays I usually get up early, and then I...', 2);
    expect(starter).toBe('On weekdays I usually get up early, and...');
  });

  it('level 1 keeps the first complete idea instead of cutting mid-phrase', () => {
    expect(enforceHintLength('hit snooze or get up right away', 1)).toBe('hit snooze');
    expect(enforceHintLength('morning gym, then coffee with friends', 1)).toBe('morning gym');
  });

  it('strips quotes', () => {
    expect(enforceHintLength('"I usually take the bus."', 3)).toBe('I usually take the bus.');
  });
});
