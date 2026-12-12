import type { H3Event } from 'h3'
import type { ZodType } from 'zod'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export async function checkpointRpc<T>(event: H3Event, name: string, args: Record<string, unknown>, schema: ZodType<T>) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireEnrollmentSession(event)
  const { data, error } = await client.rpc(name, args)
  if (error) {
    const codes: Record<string, number> = { 42501: 403, P0002: 404, 23505: 409, 40001: 409, 23514: 422 }
    throw createError({ statusCode: codes[error.code] ?? 503, statusMessage: 'Checkpoint unavailable' })
  }
  const parsed = schema.safeParse(data)
  if (!parsed.success) throw createError({ statusCode: 503, statusMessage: 'Invalid checkpoint response' })
  return parsed.data
}
