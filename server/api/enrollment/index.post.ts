import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { enrollmentUnavailable, requireEnrollmentSession } from '../../utils/rankup-enrollment'

import { studentNameInput as studentName } from '../../utils/rankup-student-name'

const payload = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('request'), classroomId: z.uuid(), studentName }),
  z.strictObject({ action: z.literal('add-name'), enrollmentId: z.uuid(), studentName }),
  z.strictObject({
    action: z.literal('decide'),
    enrollmentId: z.uuid(),
    decision: z.enum(['approved', 'rejected'])
  })
])

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const input = payload.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid enrollment input' })

  if (input.data.action === 'request') {
    const result = await client.from('rankup_classrooms')
      .select('period_key').eq('id', input.data.classroomId).eq('accepting_requests', true).maybeSingle()
    if (result.error) throw enrollmentUnavailable()
    if (!result.data) throw createError({ statusCode: 404, statusMessage: 'Classroom unavailable' })
    const { error } = await client.from('rankup_enrollments')
      .insert({ classroom_id: input.data.classroomId, period_key: result.data.period_key, student_name: input.data.studentName })
    if (error?.code === '23514' && error.message === 'RankUp academic role conflict') {
      throw createError({ statusCode: 403, statusMessage: 'Reviewer accounts cannot enroll', data: { reason: 'academic-role' } })
    }
    if (error?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Enrollment already exists' })
    if (error?.code === '42501' || error?.code === '23503') {
      throw createError({ statusCode: 403, statusMessage: 'Classroom unavailable' })
    }
    if (error) throw enrollmentUnavailable()
    setResponseStatus(event, 201)
    return { ok: true }
  }

  if (input.data.action === 'add-name') {
    const { data, error } = await client.rpc('rankup_add_enrollment_student_name', {
      p_enrollment: input.data.enrollmentId,
      p_name: input.data.studentName
    })
    if (error) throw enrollmentUnavailable()
    if (!data) throw createError({ statusCode: 409, statusMessage: 'Student name cannot be added' })
    return { ok: true }
  }

  const { data, error } = await client.from('rankup_enrollments')
    .update({ status: input.data.decision })
    .eq('id', input.data.enrollmentId).eq('status', 'pending')
    .select('id').maybeSingle()
  if (error?.code === '42501') throw createError({ statusCode: 404, statusMessage: 'Request not available for review' })
  if (error) throw enrollmentUnavailable()
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Request not available for review' })
  return { ok: true }
})
