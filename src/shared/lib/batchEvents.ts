import { CORRECTION_MARGIN_MS, estimatedServerNow } from '@/shared/lib/correction'
import {
  BATCH_EVENT_TYPES,
  type BatchEvent,
  type BatchEventType,
  type BatchStatus,
} from '@/shared/schemas/batch.schema'

// Which event types a batch of this status takes (the server answers 409 `batch_closed` for the
// others): an active batch all four, a completed batch notes and sales, a discarded one notes.
export function allowedEventTypes(status: BatchStatus): readonly BatchEventType[] {
  if (status === 'active') return BATCH_EVENT_TYPES
  if (status === 'completed') return ['note', 'sale']
  return ['note']
}

// The permission that adds an event of this type.
export function eventPermission(type: BatchEventType): string {
  return type === 'sale' ? 'batch:sale' : 'batch-event:create'
}

// The server sets `editableUntil` to null when the caller may not change the event. It may also
// lie in the past, so the buttons hide for the last minute too, like the reading corrections.
function windowIsOpen(event: BatchEvent): boolean {
  if (event.editableUntil === null) return false
  return Date.parse(event.editableUntil) - estimatedServerNow() > CORRECTION_MARGIN_MS
}

export function canEditEvent(event: BatchEvent, status: BatchStatus): boolean {
  return allowedEventTypes(status).includes(event.type) && windowIsOpen(event)
}

// A `batch:write` holder may delete any event at any time; the author only inside the window.
export function canDeleteEvent(
  event: BatchEvent,
  status: BatchStatus,
  hasBatchWrite: boolean
): boolean {
  return allowedEventTypes(status).includes(event.type) && (hasBatchWrite || windowIsOpen(event))
}

// The name a person goes by in the lists.
export function personName(person: { name: string | null; username: string }): string {
  return person.name?.trim() || person.username
}

// A count with thousands separators, in English digits (the same in Bangla text).
export function formatCount(value: number): string {
  return value.toLocaleString('en-US')
}
