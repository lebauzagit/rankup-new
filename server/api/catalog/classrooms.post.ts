import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const schema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('create'), grade: z.string().trim().min(1).max(60),
    period: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/),
    schoolId: z.uuid(), label: z.string().trim().min(1).max(60)
  }),
  z.strictObject({ action: z.literal('assign'), classroomId: z.uuid(), email: z.email().max(254) }),
  z.strictObject({ action: z.literal('assign-reviewer'), classroomId: z.uuid(), reviewerId: z.uuid() }),
  z.strictObject({ action: z.literal('admissions'), classroomId: z.uuid(), open: z.boolean() }),
  z.strictObject({ action: z.literal('availability'), classroomId: z.uuid(), disabled: z.boolean() })
])

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  if (Number(getRequestHeader(event, 'content-length')) > 4096) {
    throw createError({ statusCode: 413, statusMessage: 'Classroom request too large' })
  }
  const raw = await readRawBody(event)
  if (!raw || raw.length > 4096) throw createError({ statusCode: 400, statusMessage: 'Invalid classroom operation' })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid classroom operation' })
  }
  const input = schema.safeParse(body)
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid classroom operation' })
  const value = input.data
  const { data, error } = value.action === 'create'
    ? await client.rpc('rankup_create_classroom_for_school', {
        p_school: value.schoolId, p_grade: value.grade, p_period: value.period, p_label: value.label
      })
    : value.action === 'assign-reviewer'
      ? await client.rpc('rankup_school_reviewers', { p_classroom: value.classroomId, p_reviewer: value.reviewerId })
      : await client.rpc('rankup_manage_classrooms', {
          p_action: value.action,
          p_classroom: value.classroomId,
          p_reviewer_email: value.action === 'assign' ? value.email : null,
          p_open: value.action === 'admissions' ? value.open : value.action === 'availability' ? value.disabled : null
        })
  if (error?.code === '23514' && error.message === 'RankUp academic role conflict') {
    throw createError({ statusCode: 409, statusMessage: 'Student accounts cannot review', data: { reason: 'academic-role' } })
  }
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Classroom already exists', data: { reason: 'duplicate' } })
  if (error?.code === '23514' && error.message.includes('rankup_disabled_classroom_closed')) {
    throw createError({ statusCode: 422, statusMessage: 'Reactivate the classroom first', data: { reason: 'classroom-disabled' } })
  }
  if (error?.code === '23514') throw createError({ statusCode: 422, statusMessage: 'Requirement not met', data: { reason: value.action === 'create' ? 'plan' : 'reviewer' } })
  if (error?.code === 'P0002') throw createError({ statusCode: 404, statusMessage: value.action === 'create' ? 'School unavailable' : 'Classroom or reviewer unavailable' })
  if (error?.code === '22023') throw createError({ statusCode: 400, statusMessage: 'Invalid classroom operation' })
  const result = z.object({ id: z.uuid() }).safeParse(data)
  if (error || !result.success) throw createError({ statusCode: 503, statusMessage: 'Classroom administration unavailable' })
  return result.data
})
