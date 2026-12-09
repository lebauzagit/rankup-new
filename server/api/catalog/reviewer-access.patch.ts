import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const schema = z.object({ schoolId: z.uuid(), accountId: z.uuid(), action: z.enum(['cancel', 'remove']) }).strict()

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const input = schema.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid reviewer action' })

  const { schoolId, accountId, action } = input.data
  const { data, error } = await client.rpc('rankup_manage_school_reviewer_access', {
    p_school: schoolId,
    p_account: accountId,
    p_action: action
  })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === '22023') throw createError({ statusCode: 400, statusMessage: 'Invalid reviewer action' })
  if (error) throw createError({ statusCode: 503, statusMessage: 'Reviewer action unavailable' })
  if (data !== true) throw createError({ statusCode: 409, statusMessage: 'Reviewer record is no longer available' })
  return { updated: true }
})
