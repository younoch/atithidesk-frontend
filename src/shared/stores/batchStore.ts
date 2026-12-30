import { ref } from 'vue'
import { defineStore } from 'pinia'

import { fetchBatches } from '@/shared/api/batchesApi'
import { fetchSyncState } from '@/shared/api/syncStateApi'
import type { Batch } from '@/shared/schemas/batch.schema'
import {
  getBatches,
  getBatchesListState,
  putBatch,
  replaceBatches,
  setBatchesCheckedAt,
} from '@/shared/storage/batches'

// A check that is not forced runs at most this often (the same rule as the other copies).
const MIN_INTERVAL_MS = 10 * 60_000
// The copy holds the newest batches of any status; older ones are not shown in version 1.
const COPY_SIZE = 100

// The organization's batch list: the local copy (Dexie) shows at once and is made current from the
// server when online (the `batches` marker of GET /sync/state). The detail of a batch, its events
// and its readings are not kept here.
export const useBatchStore = defineStore('batches', () => {
  const items = ref<Batch[]>([])
  const checkedAt = ref<string | null>(null)
  const loading = ref(false)
  let inFlight: Promise<void> | null = null

  function find(id: string): Batch | undefined {
    return items.value.find(batch => batch.id === id)
  }

  // The batch that holds a tank now (an open assignment), if any.
  function holderOf(tankId: string): Batch | undefined {
    return items.value.find(batch => batch.openTankIds.includes(tankId))
  }

  // Reads the copy into the store and returns the stored list marker.
  async function readCopy(): Promise<string | undefined> {
    const [batches, state] = await Promise.all([getBatches(), getBatchesListState()])
    items.value = batches
    checkedAt.value = state.checkedAt ?? null
    return state.marker
  }

  function isFresh(): boolean {
    if (!checkedAt.value) return false
    const age = Date.now() - Date.parse(checkedAt.value)
    // A negative age means the phone clock moved back: check again.
    return age >= 0 && age < MIN_INTERVAL_MS
  }

  async function run(force: boolean): Promise<void> {
    const storedMarker = await readCopy()
    if (!navigator.onLine || (!force && isFresh())) return
    loading.value = true
    try {
      const state = await fetchSyncState()
      const now = new Date().toISOString()
      // An empty list is a valid copy, so "same" is decided by the marker alone. A server without
      // the `batches` marker (undefined) is treated as changed, never as the same.
      if (
        storedMarker !== undefined &&
        state.batches !== undefined &&
        storedMarker === (state.batches ?? '')
      ) {
        await setBatchesCheckedAt(now)
        checkedAt.value = now
        return
      }
      // The marker read before the fetch is stored, so a change during the fetch is seen next time.
      const result = await fetchBatches({ page: 1, pageSize: COPY_SIZE })
      await replaceBatches(result.items, state.batches, now)
      await readCopy()
    } finally {
      loading.value = false
    }
  }

  // Shows the copy, then (online, and not checked in the last 10 minutes unless forced) reads
  // GET /sync/state and fetches the list only when its marker differs. A failed request throws its
  // ApiError; the copy stays on screen.
  function load(force = false): Promise<void> {
    if (inFlight) return inFlight
    inFlight = run(force).finally(() => {
      inFlight = null
    })
    return inFlight
  }

  // A batch the user just created or changed: the list and the copy change at once.
  async function save(batch: Batch): Promise<void> {
    items.value = items.value.some(item => item.id === batch.id)
      ? items.value.map(item => (item.id === batch.id ? batch : item))
      : [batch, ...items.value]
    await putBatch(batch)
  }

  function reset(): void {
    items.value = []
    checkedAt.value = null
  }

  return { items, checkedAt, loading, find, holderOf, load, save, reset }
})