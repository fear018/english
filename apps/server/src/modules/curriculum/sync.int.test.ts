import { asc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { grammarTargets, unitProgress, units, vocabTargets } from '../../db/schema/index.js';
import { useTestDb } from '../../test/db.js';
import { unitFixture } from '../../test/fixtures.js';
import { loadCurriculum } from './loader.js';
import { syncCurriculum } from './sync.js';

const testDb = useTestDb();

const unitA = unitFixture();
const unitB = unitFixture({ id: 'past', order: 2, title: 'The past' });

async function snapshot() {
  const { db } = testDb.client;
  return {
    units: await db.select().from(units).orderBy(asc(units.order)),
    grammar: await db.select().from(grammarTargets).orderBy(asc(grammarTargets.id)),
    vocab: await db.select().from(vocabTargets).orderBy(asc(vocabTargets.id)),
    progress: await db.select().from(unitProgress).orderBy(asc(unitProgress.unitId)),
  };
}

function strip<T extends { updatedAt?: Date }>(rows: T[]) {
  return rows.map(({ updatedAt: _u, ...rest }) => rest);
}

describe('syncCurriculum', () => {
  it('syncs the repository curriculum', async () => {
    const result = await syncCurriculum(testDb.client.db, await loadCurriculum());
    expect(result.units).toBe(20);
    expect(result.vocabTargets).toBe(200);
  });

  it('is idempotent', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitA, unitB]);
    const first = await snapshot();
    await syncCurriculum(db, [unitA, unitB]);
    const second = await snapshot();
    expect(strip(second.units)).toEqual(strip(first.units));
    expect(second.grammar).toEqual(first.grammar);
    expect(second.vocab).toEqual(first.vocab);
    expect(strip(second.progress)).toEqual(strip(first.progress));
  });

  it('activates only the first unit on the first sync', async () => {
    await syncCurriculum(testDb.client.db, [unitB, unitA]);
    const { progress } = await snapshot();
    expect(progress.map((p) => [p.unitId, p.status])).toEqual([
      ['daily-routine', 'active'],
      ['past', 'locked'],
    ]);
  });

  it('updates edited fields', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitA]);
    const edited = unitFixture({
      title: 'Daily life',
      grammar_targets: unitA.grammar_targets.map((g) => ({
        ...g,
        name: 'Present Simple (habits)',
      })),
    });
    await syncCurriculum(db, [edited]);
    const [unit] = await db.select().from(units).where(eq(units.id, 'daily-routine'));
    const [grammar] = await db.select().from(grammarTargets);
    expect(unit?.title).toBe('Daily life');
    expect(grammar?.name).toBe('Present Simple (habits)');
  });

  it('soft-deletes removed targets and restores them', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitA]);
    const fewer = unitFixture({ vocab_targets: unitA.vocab_targets.slice(0, 1) });
    const result = await syncCurriculum(db, [fewer]);
    expect(result.softDeletedTargets).toBe(2);
    let vocab = await db.select().from(vocabTargets);
    expect(vocab).toHaveLength(3);
    expect(vocab.filter((v) => v.deletedAt !== null)).toHaveLength(2);

    await syncCurriculum(db, [unitA]);
    vocab = await db.select().from(vocabTargets);
    expect(vocab.every((v) => v.deletedAt === null)).toBe(true);
  });

  it('keeps existing progress and adds new units as locked', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitA]);
    await db
      .update(unitProgress)
      .set({ practiceSessions: 2 })
      .where(eq(unitProgress.unitId, 'daily-routine'));
    await syncCurriculum(db, [unitA, unitB]);
    const { progress } = await snapshot();
    expect(progress.map((p) => [p.unitId, p.status, p.practiceSessions])).toEqual([
      ['daily-routine', 'active', 2],
      ['past', 'locked', 0],
    ]);
  });

  it('activates a newly added unit when all others are completed', async () => {
    const { db } = testDb.client;
    await syncCurriculum(db, [unitA]);
    await db.update(unitProgress).set({ status: 'completed' });
    await syncCurriculum(db, [unitA, unitB]);
    const { progress } = await snapshot();
    expect(progress.find((p) => p.unitId === 'past')?.status).toBe('active');
  });
});
