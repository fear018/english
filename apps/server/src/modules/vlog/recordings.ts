import { createReadStream } from 'node:fs';
import { appendFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { Recording } from '@engt/shared';
import { desc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import { recordings } from '../../db/schema/index.js';

export type RecordingRow = typeof recordings.$inferSelect;

export function toRecording(row: RecordingRow): Recording {
  return {
    id: row.id,
    sessionId: row.sessionId,
    mime: row.mime,
    status: row.status,
    durationMs: row.durationMs,
    sizeBytes: row.sizeBytes,
    url: `/media/${basename(row.filePath)}`,
    createdAt: row.createdAt.toISOString(),
  };
}

function extensionFor(mime: string): string {
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('ogg')) return 'ogg';
  return 'webm';
}

export async function createRecording(
  db: Db,
  mediaDir: string,
  sessionId: string,
  mime: string,
): Promise<RecordingRow> {
  await mkdir(mediaDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = join(mediaDir, `vlog-${stamp}-${sessionId.slice(0, 8)}.${extensionFor(mime)}`);
  await writeFile(filePath, new Uint8Array());
  const [row] = await db.insert(recordings).values({ sessionId, filePath, mime }).returning();
  if (!row) throw new Error('Recording insert returned no row');
  return row;
}

export async function getRecording(db: Db, id: string): Promise<RecordingRow | null> {
  const [row] = await db.select().from(recordings).where(eq(recordings.id, id));
  return row ?? null;
}

export async function latestRecordingForSession(
  db: Db,
  sessionId: string,
): Promise<RecordingRow | null> {
  const [row] = await db
    .select()
    .from(recordings)
    .where(eq(recordings.sessionId, sessionId))
    .orderBy(desc(recordings.createdAt))
    .limit(1);
  return row ?? null;
}

export async function appendChunk(db: Db, row: RecordingRow, chunk: Buffer): Promise<number> {
  await appendFile(row.filePath, new Uint8Array(chunk));
  const size = (await stat(row.filePath)).size;
  await db.update(recordings).set({ sizeBytes: size }).where(eq(recordings.id, row.id));
  return size;
}

export async function completeRecording(
  db: Db,
  row: RecordingRow,
  durationMs: number,
): Promise<RecordingRow> {
  const size = (await stat(row.filePath)).size;
  const [updated] = await db
    .update(recordings)
    .set({ status: 'complete', durationMs, sizeBytes: size })
    .where(eq(recordings.id, row.id))
    .returning();
  if (!updated) throw new Error('Recording update returned no row');
  return updated;
}

/** Parses a single `bytes=start-end` range. Returns null when absent or unsatisfiable. */
export function parseRange(
  header: string | undefined,
  size: number,
): { start: number; end: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, rawStart = '', rawEnd = ''] = match;
  if (rawStart === '' && rawEnd === '') return null;
  let start: number;
  let end: number;
  if (rawStart === '') {
    const suffix = Number(rawEnd);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === '' ? size - 1 : Math.min(Number(rawEnd), size - 1);
  }
  if (start > end || start >= size) return null;
  return { start, end };
}

export function openRange(path: string, range: { start: number; end: number } | null) {
  return range ? createReadStream(path, range) : createReadStream(path);
}
