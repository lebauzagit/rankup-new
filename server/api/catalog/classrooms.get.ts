import * as z from 'zod'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const response = z.object({
  plans: z.array(z.object({ grade_label: z.string(), period_key: z.string() })),
  classrooms: z.array(z.object({
    id: z.uuid(), school_name: z.string(), classroom_label: z.string(),
    grade_label: z.string(), period_key: z.string(), accepting_requests: z.boolean(),
    disabled: z.boolean().optional(),
    reviewer_count: z.number().int().nonnegative(),
    reviewers: z.array(z.object({ id: z.uuid(), name: z.string().nullable(), has_avatar: z.boolean() })).optional()
  }))
})

export default defineEventHandler(async (event) => {
  const { client } = await requireEnrollmentSession(event)
  const { data, error } = await client.rpc('rankup_manage_classrooms', { p_action: 'list' })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  const result = response.safeParse(data)
  if (error || !result.success) throw createError({ statusCode: 503, statusMessage: 'Classroom administration unavailable' })
  return result.data
})
