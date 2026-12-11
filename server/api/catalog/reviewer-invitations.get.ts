import * as z from 'zod'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const schema = z.array(z.object({
  id: z.uuid(),
  email: z.email(),
  expiresAt: z.string(),
  expired: z.boolean()
})).max(101)

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireEnrollmentSession(event)
  const school = z.uuid().safeParse(getQuery(event).school)
  if (!school.success) throw createError({ statusCode: 400, statusMessage: 'Invalid school' })

  const { data, error } = await client.rpc('rankup_pending_school_reviewer_invitations', { p_school: school.data })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'School not found' })
  const parsed = schema.safeParse(data)
  if (error || !parsed.success) throw createError({ statusCode: 503, statusMessage: 'Reviewer invitations unavailable' })
  return { schoolId: school.data, invitations: parsed.data.slice(0, 100), more: parsed.data.length > 100 }
})
