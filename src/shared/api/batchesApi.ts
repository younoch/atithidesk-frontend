import { authedRequest } from '@/shared/api/authedRequest'
import {
  batchDetailSchema,
  batchEventListSchema,
  batchEventSchema,
  batchListSchema,
  createBatchEventResultSchema,
  type AddBatchTankInput,
  type BatchStatus,
  type CloseBatchInput,
  type CreateBatchInput,
  type NewBatchEventInput,
  type TransferBatchInput,
  type UpdateAssignmentInput,
  type UpdateBatchEventInput,
  type UpdateBatchInput,
} from '@/shared/schemas/batch.schema'
import { orgReadingListSchema } from '@/shared/schemas/readingList.schema'

export interface BatchListQuery {
  status?: BatchStatus
  tankId?: string
  from?: string // inclusive, on startedAt
  to?: string // exclusive
  page?: number
  pageSize?: number
  organizationId?: string // super admin only: the organization page
}

// The newest `startedAt` first; the organization comes from the token (only a super admin sends
// `organizationId`, on the organization page).
export function fetchBatches(query: BatchListQuery = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  const suffix = params.size > 0 ? `?${params.toString()}` : ''
  return authedRequest({ path: `/batches${suffix}`, schema: batchListSchema })
}

export function fetchBatch(id: string) {
  return authedRequest({ path: `/batches/${id}`, schema: batchDetailSchema })
}

// Creates the batch and its open assignments in one step; 409 `tank_occupied` when a tank is taken.
export function createBatch(input: CreateBatchInput) {
  return authedRequest({
    method: 'POST',
    path: '/batches',
    body: input,
    schema: batchDetailSchema,
  })
}

export function updateBatch(id: string, input: UpdateBatchInput) {
  return authedRequest({
    method: 'PATCH',
    path: `/batches/${id}`,
    body: input,
    schema: batchDetailSchema,
  })
}

export function closeBatch(id: string, input: CloseBatchInput) {
  return authedRequest({
    method: 'POST',
    path: `/batches/${id}/close`,
    body: input,
    schema: batchDetailSchema,
  })
}

export function reopenBatch(id: string) {
  return authedRequest({ method: 'POST', path: `/batches/${id}/reopen`, schema: batchDetailSchema })
}

// Puts a tank into the batch from `startedAt` (default now); 409 `tank_occupied` when it is taken.
export function addTankToBatch(id: string, input: AddBatchTankInput) {
  return authedRequest({
    method: 'POST',
    path: `/batches/${id}/tanks`,
    body: input,
    schema: batchDetailSchema,
  })
}

// Ends the open assignment of `fromTankId` and opens one on `toTankId` at the same instant.
export function transferBatch(id: string, input: TransferBatchInput) {
  return authedRequest({
    method: 'POST',
    path: `/batches/${id}/transfer`,
    body: input,
    schema: batchDetailSchema,
  })
}

export function updateAssignment(id: string, assignmentId: string, input: UpdateAssignmentInput) {
  return authedRequest({
    method: 'PATCH',
    path: `/batches/${id}/assignments/${assignmentId}`,
    body: input,
    schema: batchDetailSchema,
  })
}

// Answers a message only: the caller reads the batch again.
export function deleteAssignment(id: string, assignmentId: string) {
  return authedRequest({ method: 'DELETE', path: `/batches/${id}/assignments/${assignmentId}` })
}

// One page of the readings of the batch's tanks during their assignments. The same filters and
// order must be sent with every cursor. `batch:read` is enough.
export function fetchBatchReadingsPage(
  id: string,
  options: { tankId?: string; from?: Date; to?: Date; cursor?: string }
) {
  const query = new URLSearchParams({ order: 'asc', limit: '500' })
  if (options.tankId) query.set('tankId', options.tankId)
  if (options.from) query.set('from', options.from.toISOString())
  if (options.to) query.set('to', options.to.toISOString())
  if (options.cursor) query.set('cursor', options.cursor)
  return authedRequest({
    path: `/batches/${id}/readings?${query.toString()}`,
    schema: orgReadingListSchema,
  })
}

// One page of events, newest first. Without a cursor it starts at the newest event.
export function fetchBatchEvents(id: string, options: { cursor?: string } = {}) {
  const query = new URLSearchParams({ limit: '100' })
  if (options.cursor) query.set('cursor', options.cursor)
  return authedRequest({
    path: `/batches/${id}/events?${query.toString()}`,
    schema: batchEventListSchema,
  })
}

// The event id is a client UUID and the idempotency key: sending it again answers `duplicate`.
export function createBatchEvent(id: string, input: NewBatchEventInput) {
  return authedRequest({
    method: 'POST',
    path: `/batches/${id}/events`,
    body: input,
    schema: createBatchEventResultSchema,
  })
}

export function updateBatchEvent(id: string, eventId: string, input: UpdateBatchEventInput) {
  return authedRequest({
    method: 'PATCH',
    path: `/batches/${id}/events/${eventId}`,
    body: input,
    schema: batchEventSchema,
  })
}

export function deleteBatchEvent(id: string, eventId: string) {
  return authedRequest({ method: 'DELETE', path: `/batches/${id}/events/${eventId}` })
}
