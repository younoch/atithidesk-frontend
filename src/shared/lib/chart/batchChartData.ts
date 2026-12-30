import { fetchBatchReadingsPage } from '@/shared/api/batchesApi'
import type { OrgReading } from '@/shared/schemas/readingList.schema'

const MAX_PAGES = 10 // 500 readings each: enough for one tank over the length of a batch

// The readings of one tank of a batch, oldest first: the server keeps to the periods in which the
// batch held the tank. A repeated cursor is treated as an invalid server answer. Throws ApiError.
export async function loadBatchReadings(
  batchId: string,
  tankId: string,
  from: Date,
  to: Date
): Promise<OrgReading[]> {
  const all: OrgReading[] = []
  const cursors = new Set<string>()
  let cursor: string | undefined
  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await fetchBatchReadingsPage(batchId, { tankId, from, to, cursor })
    all.push(...result.items)
    if (!result.nextCursor) return all
    if (cursors.has(result.nextCursor)) throw new Error('Batch readings cursor repeated')
    cursors.add(result.nextCursor)
    cursor = result.nextCursor
  }
  return all
}
