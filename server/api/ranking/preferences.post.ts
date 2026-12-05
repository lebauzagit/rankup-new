import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const inputSchema = z.strictObject({ enrollmentId: z.uuid(), optedIn: z.boolean() })

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const input = inputSchema.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid ranking preference' })

  const { error } = await client.rpc('rankup_set_ranking_preference', {
    p_enrollment: input.data.enrollmentId,
    p_opted_in: input.data.optedIn
  })
  if (error?.code === '42501' || error?.code === '23503') {
    throw createError({ statusCode: 404, statusMessage: 'Enrollment unavailable' })
  }
  if (error) throw createError({ statusCode: 503, statusMessage: 'Ranking preferences unavailable' })
  return { ok: true }
})
