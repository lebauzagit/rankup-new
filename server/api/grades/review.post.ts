import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const decision = z.discriminatedUnion('status', [
  z.strictObject({ id: z.uuid(), status: z.literal('certified') }),
  z.strictObject({ id: z.uuid(), status: z.literal('returned'), reason: z.string().trim().min(1).max(240) })
])

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const input = decision.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid review decision' })

  const { data, error } = await client.from('rankup_grade_submissions')
    .update({ status: input.data.status, return_reason: input.data.status === 'returned' ? input.data.reason : null })
    .eq('id', input.data.id).eq('status', 'pending').select('id').maybeSingle()
  if (error?.code === '42501' || (!error && !data)) {
    throw createError({ statusCode: 404, statusMessage: 'Submission not available for review' })
  }
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grade review unavailable' })
  return { ok: true }
})
