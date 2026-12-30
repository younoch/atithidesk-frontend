import { z } from 'zod'

import { authedRequest } from '@/shared/api/authedRequest'

// The devices the account is signed in on (SessionResponseDto in openapi.json). `current` is the
// session of the access token that asked.
export const sessionSchema = z.object({
  id: z.string(),
  deviceName: z.string(),
  startedAt: z.string(),
  lastUsedAt: z.string(),
  current: z.boolean(),
})

export type DeviceSession = z.infer<typeof sessionSchema>

export function fetchSessions() {
  return authedRequest({ path: '/auth/sessions', schema: z.array(sessionSchema) })
}

// Signs another device out: its next refresh fails. The device keeps its unsent readings.
export function endSession(id: string) {
  return authedRequest({ method: 'DELETE', path: `/auth/sessions/${id}` })
}
