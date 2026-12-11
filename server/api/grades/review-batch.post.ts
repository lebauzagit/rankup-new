import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const ids = z.array(z.guid()).min(1).max(100).refine(items => new Set(items.map(id => id.toLowerCase())).size === items.length)
const decision = z.discriminatedUnion('status', [
  z.strictObject({ ids, status: z.literal('certified') }),
  z.strictObject({ ids, status: z.literal('returned'), reason: z.string().trim().min(1).max(240) })
])

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const raw = await readRawBody(event)
  if (!raw || raw.length > 10000) throw createError({ statusCode: 413, statusMessage: 'Review selection too large' })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid review batch' })
  }
  const input = decision.safeParse(body)
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid review batch' })
  const { data, error } = await client.rpc('rankup_review_grade_batch', {
    p_ids: input.data.ids, p_status: input.data.status,
    p_reason: input.data.status === 'returned' ? input.data.reason : null
  })
  if (error?.code === '40001' || error?.code === '42501') throw createError({ statusCode: 409, statusMessage: 'Review selection changed' })
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grade review unavailable' })
  return { ids: data as string[] }
})
