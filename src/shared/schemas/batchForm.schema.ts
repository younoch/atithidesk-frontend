import { z } from 'zod'

import {
  BATCH_STAGES,
  batchStageSchema,
  COUNT_METHODS,
  type BatchEventType,
} from '@/shared/schemas/batch.schema'

// Only impossible values are refused here; the rest (the code's length, the source's length, a
// start before a tank assignment) belongs to the backend, which answers with codes.
const MAX_COUNT = 1_000_000_000

export const batchFormSchema = z.object({
  code: z.string().trim(),
  source: z.string().trim().min(1, 'validation.required'),
  startedAt: z
    .string()
    .min(1, 'validation.required')
    .refine(value => {
      const time = new Date(value).getTime()
      return !Number.isNaN(time) && time >= Date.UTC(2020, 0, 1) && time <= Date.now() + 5 * 60_000
    }, 'batch.validation.startedAtInvalid'),
  initialCount: z
    .string()
    .trim()
    .regex(/^\d+$/, 'batch.validation.countInvalid')
    .refine(value => Number(value) >= 1 && Number(value) <= MAX_COUNT, 'batch.validation.countInvalid'),
  initialStage: batchStageSchema,
})

export type BatchFormValues = z.infer<typeof batchFormSchema>

// ---- The forms of the batch page (Step 40e to 40g) ----
// Every field is a string, as the inputs give it. The messages are i18n keys. Only impossible
// values are refused here; the rest belongs to the backend, which answers with codes.
const MIN_TIME = Date.UTC(2020, 0, 1)
const FUTURE_TOLERANCE_MS = 5 * 60_000

// A date and time that is not before `minMs` (and not before 2020) and not in the future.
function timeIsValid(value: string, minMs: number): boolean {
  const time = new Date(value).getTime()
  return !Number.isNaN(time) && time >= Math.max(MIN_TIME, minMs) && time <= Date.now() + FUTURE_TOLERANCE_MS
}

function countIsValid(value: string, min: number): boolean {
  return /^\d+$/.test(value) && Number(value) >= min && Number(value) <= MAX_COUNT
}

const eventFields = z.object({
  occurredAt: z.string(),
  text: z.string(),
  stage: z.string(),
  count: z.string(),
  method: z.string(),
  buyer: z.string(),
})

export type BatchEventFormValues = z.infer<typeof eventFields>

export function batchEventFormSchema(type: BatchEventType, batchStartedAt: string) {
  return eventFields.superRefine((values, ctx) => {
    const issue = (path: keyof BatchEventFormValues, message: string): void => {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    }
    if (!timeIsValid(values.occurredAt, Date.parse(batchStartedAt))) {
      issue('occurredAt', 'batch.validation.timeInvalid')
    }
    const text = values.text.trim()
    if (type === 'note') {
      if (text.length === 0) issue('text', 'validation.required')
      else if (text.length > 500) issue('text', 'batch.validation.textTooLong')
    }
    if (type === 'stage_change' && !(BATCH_STAGES as readonly string[]).includes(values.stage)) {
      issue('stage', 'validation.required')
    }
    if (type === 'count_update') {
      if (!countIsValid(values.count.trim(), 0)) issue('count', 'batch.validation.countZeroInvalid')
      if (!(COUNT_METHODS as readonly string[]).includes(values.method)) {
        issue('method', 'validation.required')
      }
    }
    if (type === 'sale') {
      if (!countIsValid(values.count.trim(), 1)) issue('count', 'batch.validation.countInvalid')
      if (values.buyer.trim().length > 100) issue('buyer', 'batch.validation.buyerTooLong')
    }
  })
}

// The tank forms: put a tank in (`tankId`), move the batch (`fromTankId` to `toTankId`) and
// correct an assignment (`startedAt`, `endedAt`). `startedAt` is also the time of an add and a move.
const tankFields = z.object({
  tankId: z.string(),
  fromTankId: z.string(),
  toTankId: z.string(),
  startedAt: z.string(),
  endedAt: z.string(),
})

export type BatchTankFormValues = z.infer<typeof tankFields>
export type BatchTankFormMode = 'add' | 'transfer' | 'edit'

// `minMs` is the start of the batch. `endedRequired`: the assignment is already released, and
// the server does not take the end back.
export function batchTankFormSchema(
  mode: BatchTankFormMode,
  minMs: number,
  endedRequired: boolean
) {
  return tankFields.superRefine((values, ctx) => {
    const issue = (path: keyof BatchTankFormValues, message: string): void => {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message })
    }
    if (!timeIsValid(values.startedAt, minMs)) issue('startedAt', 'batch.validation.timeInvalid')
    if (mode === 'add' && values.tankId === '') issue('tankId', 'validation.required')
    if (mode === 'transfer') {
      if (values.fromTankId === '') issue('fromTankId', 'validation.required')
      if (values.toTankId === '') issue('toTankId', 'validation.required')
      else if (values.toTankId === values.fromTankId) issue('toTankId', 'batch.validation.tankSame')
    }
    if (mode === 'edit') {
      const ended = values.endedAt.trim()
      if (ended === '' && endedRequired) issue('endedAt', 'validation.required')
      if (ended !== '') {
        const endTime = new Date(ended).getTime()
        const startTime = new Date(values.startedAt).getTime()
        if (
          Number.isNaN(endTime) ||
          endTime <= startTime ||
          endTime > Date.now() + FUTURE_TOLERANCE_MS
        ) {
          issue('endedAt', 'batch.validation.endedAtInvalid')
        }
      }
    }
  })
}

// Closing: `minMs` is the latest of the batch start and every assignment start.
const closeFields = z.object({
  status: z.enum(['completed', 'discarded']),
  closedAt: z.string(),
  closeNote: z.string().trim().max(500, 'batch.validation.closeNoteTooLong'),
})

export type BatchCloseFormValues = z.infer<typeof closeFields>

export function batchCloseFormSchema(minMs: number) {
  return closeFields.superRefine((values, ctx) => {
    const time = new Date(values.closedAt).getTime()
    if (Number.isNaN(time) || time <= minMs || time > Date.now() + FUTURE_TOLERANCE_MS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['closedAt'],
        message: 'batch.validation.closedAtInvalid',
      })
    }
  })
}
