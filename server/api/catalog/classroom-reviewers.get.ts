import * as z from 'zod'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const response = z.object({
  schoolLinked: z.boolean(),
  reviewers: z.array(z.object({ id: z.uuid(), name: z.string().nullable() }))
})

export default defineEventHandler(async (event) => {
  const { client } = await requireEnrollmentSession(event)
  const input = z.uuid().safeParse(getQuery(event).classroomId)
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid classroom' })
  const { data, error } = await client.rpc('rankup_school_reviewers', { p_classroom: input.data })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'Classroom not found' })
  const result = response.safeParse(data)
  if (error || !result.success) throw createError({ statusCode: 503, statusMessage: 'School reviewers unavailable' })
  return result.data
})
