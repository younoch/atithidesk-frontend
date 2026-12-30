import { z } from 'zod'

import type { ApiError } from '@/shared/api/apiError'

// POST /auth/login answers 409 `session_limit_reached` when the account is signed in on the
// most devices it may have (3). `errors[0].params` is `{ limit, sessions[] }`; the user picks one
// session to end and the login is repeated with its id as `revokeSessionId`.
// The fields of a session item are not in the contract; only what is used is read, leniently.
const sessionItemSchema = z.object({
  id: z.string().min(1),
  deviceName: z.string().optional(),
  lastUsedAt: z.string().optional(),
})

const limitParamsSchema = z.object({
  limit: z.number().optional(),
  sessions: z.array(sessionItemSchema).min(1),
})

export type LimitSession = z.infer<typeof sessionItemSchema>
export interface SessionLimit {
  limit: number | null
  sessions: LimitSession[]
}

// The sessions to choose from when the error is the session limit, else null (also when the body
// does not have the expected shape: the caller then shows the general message).
export function readSessionLimit(error: ApiError): SessionLimit | null {
  if (error.code !== 'session_limit_reached') return null
  const params = error.errors[0]?.params
  const parsed = limitParamsSchema.safeParse(params)
  if (!parsed.success) return null
  // The session unused for the longest time first: it is the likeliest to be the one to end.
  const sessions = [...parsed.data.sessions].sort((a, b) =>
    (a.lastUsedAt ?? '').localeCompare(b.lastUsedAt ?? '')
  )
  return { limit: parsed.data.limit ?? null, sessions }
}
