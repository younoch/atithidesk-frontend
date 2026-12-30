import type { Batch } from '@/shared/schemas/batch.schema'
import { db, type StoredBatch } from '@/shared/storage/db'
import { toPlain } from '@/shared/storage/plain'

// The batch list keeps its own stored marker, written in the same transaction as the list.
const MARKER_KEY = 'batchesListMarker'
// When this phone last made sure the list matches the server (fetched, or the marker was the same).
const CHECKED_KEY = 'batchesCheckedAt'

export interface BatchesListState {
  marker: string | undefined // as the server sent it ('' for null); undefined: never fetched here
  checkedAt: string | undefined // ISO, phone clock
}

// The batches in the server's order (newest start first).
export async function getBatches(): Promise<StoredBatch[]> {
  return db.batches.orderBy('position').toArray()
}

export async function getBatchesListState(): Promise<BatchesListState> {
  const [marker, checkedAt] = await Promise.all([db.meta.get(MARKER_KEY), db.meta.get(CHECKED_KEY)])
  return { marker: marker?.value, checkedAt: checkedAt?.value }
}

// The whole list replaces the copy, together with the marker read before the fetch.
export async function replaceBatches(
  batches: Batch[],
  marker: string | null | undefined,
  checkedAt: string
): Promise<void> {
  const rows = toPlain(batches).map((batch, position) => ({ ...batch, position }))
  await db.transaction('rw', db.batches, db.meta, async () => {
    await db.batches.clear()
    await db.batches.bulkPut(rows)
    await db.meta.bulkPut([
      { key: MARKER_KEY, value: marker ?? '' },
      { key: CHECKED_KEY, value: checkedAt },
    ])
  })
}

// The marker was the same: the copy is current as of now.
export async function setBatchesCheckedAt(checkedAt: string): Promise<void> {
  await db.meta.put({ key: CHECKED_KEY, value: checkedAt })
}

// A batch the user just created or changed: it replaces its copy and keeps its place; a new one
// goes in front.
export async function putBatch(batch: Batch): Promise<void> {
  const plain = toPlain(batch)
  await db.transaction('rw', db.batches, async () => {
    const existing = await db.batches.get(plain.id)
    if (existing) {
      await db.batches.put({ ...plain, position: existing.position })
      return
    }
    const first = await db.batches.orderBy('position').first()
    await db.batches.put({ ...plain, position: (first?.position ?? 0) - 1 })
  })
}