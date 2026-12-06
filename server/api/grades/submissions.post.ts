import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { gradeSubmissionInput } from '../../utils/rankup-grade-input'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const input = gradeSubmissionInput.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid grade submission' })

  const { error } = await client.from('rankup_grade_submissions')
    .insert({ enrollment_id: input.data.enrollmentId, exam_id: input.data.examId })
  if (error?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Grade already sent or certified' })
  if (error?.code === '42501' || error?.code === '23503' || error?.code === '23514') {
    throw createError({ statusCode: 422, statusMessage: 'Grade draft unavailable' })
  }
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grade submissions are unavailable' })
  setResponseStatus(event, 201)
  return { ok: true }
})
