import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const draft = z.strictObject({
  enrollmentId: z.uuid(),
  examId: z.uuid(),
  score: z.string().regex(/^[0-9]{1,6}(?:[.][0-9]{1,2})?$/)
})

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const input = draft.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid grade' })

  const score = Number(input.data.score)
  const { error } = await client.rpc('rankup_save_grade_draft', {
    p_enrollment: input.data.enrollmentId,
    p_exam: input.data.examId,
    p_score: score
  })
  if (error?.code === '42501' || error?.code === '23503' || error?.code === '23514') {
    throw createError({ statusCode: 422, statusMessage: 'Grade or exam unavailable' })
  }
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grades are unavailable' })
  return { score }
})
