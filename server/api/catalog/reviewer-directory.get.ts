import * as z from 'zod'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const schema = z.array(z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  classrooms: z.array(z.object({ id: z.uuid(), label: z.string(), grade: z.string(), period: z.string() }))
})).max(101)

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireEnrollmentSession(event)
  const school = z.uuid().safeParse(getQuery(event).school)
  if (!school.success) throw createError({ statusCode: 400, statusMessage: 'Invalid school' })

  const { data, error } = await client.rpc('rankup_reviewer_directory', { p_school: school.data })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'School not found' })
  const result = schema.safeParse(data)
  if (error || !result.success) throw createError({ statusCode: 503, statusMessage: 'Reviewer directory unavailable' })

  return { schoolId: school.data, reviewers: result.data.slice(0, 100), more: result.data.length > 100 }
})
