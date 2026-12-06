import * as z from 'zod'
import { requireAccount } from '../../utils/rankup-account-settings'

const academicProfile = z.object({
  items: z.array(z.object({
    classroomId: z.guid(),
    role: z.enum(['student', 'reviewer']),
    status: z.enum(['pending', 'approved']).nullable(),
    school: z.string(),
    grade: z.string(),
    classroom: z.string(),
    period: z.string(),
    province: z.string().nullable(),
    municipality: z.string().nullable(),
    supervisors: z.array(z.object({ name: z.string().nullable() }))
  })).max(100),
  hasMore: z.boolean()
})

export default defineEventHandler(async (event) => {
  const { client } = await requireAccount(event)
  const { data, error } = await client.rpc('rankup_own_academic_profile')
  const result = academicProfile.safeParse(data)
  if (error || !result.success) throw createError({ statusCode: 503, statusMessage: 'Academic profile unavailable' })
  return result.data
})
