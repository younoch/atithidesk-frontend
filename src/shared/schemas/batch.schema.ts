import { z } from 'zod'

// Batches (BatchResponseDto, BatchDetailResponseDto, BatchAssignmentResponseDto and
// BatchEventResponseDto in openapi.json).
export const BATCH_STAGES = ['nauplius', 'zoea', 'mysis', 'pl', 'other'] as const
export const BATCH_STATUSES = ['active', 'completed', 'discarded'] as const

export const batchStageSchema = z.enum(BATCH_STAGES)
export const batchStatusSchema = z.enum(BATCH_STATUSES)

export type BatchStage = z.infer<typeof batchStageSchema>
export type BatchStatus = z.infer<typeof batchStatusSchema>

// The person who made a batch or an event.
const batchPersonSchema = z.object({
  id: z.string(),
  username: z.string(),
  name: z.string().nullable(),
})

const batchBase = {
  id: z.string(),
  code: z.string(),
  source: z.string(),
  startedAt: z.string(),
  initialCount: z.number(),
  initialStage: batchStageSchema,
  status: batchStatusSchema,
  closedAt: z.string().nullable(),
  closeNote: z.string().nullable(),
  createdBy: batchPersonSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  // The tanks the batch holds now, and the values the server derives from the events.
  openTankIds: z.array(z.string()),
  currentStage: batchStageSchema,
  currentCount: z.number(),
  soldCount: z.number(),
  survivalPercent: z.number(), // may exceed 100: counts are estimates
}

export const batchSchema = z.object(batchBase)

export const BATCH_EVENT_TYPES = ['note', 'stage_change', 'count_update', 'sale'] as const
export const COUNT_METHODS = ['sample', 'estimate', 'harvest'] as const

export type BatchEventType = (typeof BATCH_EVENT_TYPES)[number]
export type CountMethod = (typeof COUNT_METHODS)[number]

// An event of a batch. The payload depends on `type`; `editableUntil` is null when the caller
// cannot change the event (it may also lie in the past).
const eventBase = {
  id: z.string(),
  occurredAt: z.string(),
  createdBy: batchPersonSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  editableUntil: z.string().nullable(),
}

export const batchEventSchema = z.discriminatedUnion('type', [
  z.object({
    ...eventBase,
    type: z.literal('note'),
    payload: z.object({ text: z.string() }),
  }),
  z.object({
    ...eventBase,
    type: z.literal('stage_change'),
    payload: z.object({ stage: batchStageSchema }),
  }),
  z.object({
    ...eventBase,
    type: z.literal('count_update'),
    payload: z.object({ count: z.number(), method: z.enum(COUNT_METHODS) }),
  }),
  z.object({
    ...eventBase,
    type: z.literal('sale'),
    payload: z.object({ count: z.number(), buyer: z.string().nullish() }),
  }),
])

export const batchEventListSchema = z.object({
  items: z.array(batchEventSchema),
  nextCursor: z.string().nullable(), // null on the last page
})

// The answer of POST /batches/{id}/events: a repeated id is `duplicate` (the first write wins).
export const createBatchEventResultSchema = z.object({
  status: z.enum(['created', 'duplicate']),
  identical: z.boolean().optional(),
  deleted: z.boolean().optional(),
  event: batchEventSchema,
})

export const batchAssignmentSchema = z.object({
  id: z.string(),
  tankId: z.string(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  updatedAt: z.string(),
})

export const batchDetailSchema = z.object({
  ...batchBase,
  assignments: z.array(batchAssignmentSchema),
  // The last 20 events, newest first.
  recentEvents: z.array(batchEventSchema),
})

export const batchListSchema = z.object({
  items: z.array(batchSchema),
  meta: z.object({
    total: z.number(),
    page: z.number(),
    pageSize: z.number(),
    totalPages: z.number(),
    hasNextPage: z.boolean(),
  }),
})

export type Batch = z.infer<typeof batchSchema>
export type BatchEvent = z.infer<typeof batchEventSchema>
export type BatchAssignment = z.infer<typeof batchAssignmentSchema>
export type BatchDetail = z.infer<typeof batchDetailSchema>

export interface CreateBatchInput {
  code?: string
  source: string
  startedAt: string
  initialCount: number
  initialStage: BatchStage
  tankIds: string[]
}

// The server needs `expectedUpdatedAt`; only the changed fields go with it.
export interface UpdateBatchInput {
  code?: string
  source?: string
  startedAt?: string
  initialCount?: number
  initialStage?: BatchStage
  expectedUpdatedAt: string
}

export interface CloseBatchInput {
  status: 'completed' | 'discarded'
  closedAt?: string
  closeNote?: string
}

// What a new event needs: the id is a client UUID (the idempotency key); the payload follows `type`.
export type BatchEventPayload =
  | { text: string }
  | { stage: BatchStage }
  | { count: number; method: CountMethod }
  | { count: number; buyer?: string }

export interface NewBatchEventInput {
  id: string
  type: BatchEventType
  occurredAt: string
  payload: BatchEventPayload
}

// The server needs `expectedUpdatedAt`; the payload is the whole payload, not a patch.
export interface UpdateBatchEventInput {
  occurredAt?: string
  payload?: BatchEventPayload
  expectedUpdatedAt: string
}

export interface AddBatchTankInput {
  tankId: string
  startedAt?: string
}

export interface TransferBatchInput {
  fromTankId: string
  toTankId: string
  at?: string
}

export interface UpdateAssignmentInput {
  startedAt?: string
  endedAt?: string
  expectedUpdatedAt: string
}
