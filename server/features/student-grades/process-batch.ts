import type { z } from 'zod'
import type { GradeBatchResult } from '../../../shared/features/student-grades/types'
import type { gradeBatchInput } from '../../utils/rankup-grade-input'
import type { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export async function processGradeBatch(
  client: Awaited<ReturnType<typeof requireEnrollmentSession>>['client'],
  input: z.infer<typeof gradeBatchInput>
): Promise<GradeBatchResult> {
  const { data, error } = await client.rpc('rankup_process_grade_batch', {
    p_enrollment: input.enrollmentId,
    p_items: input.items,
    p_submit: input.submit
  })
  if (error?.code === '23505' || error?.code === '40001') throw createError({ statusCode: 409, statusMessage: 'Grade state changed' })
  if (error?.code === '42501' || error?.code === '23514' || error?.code === '23503') {
    throw createError({ statusCode: 422, statusMessage: 'Grade or enrollment unavailable' })
  }
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grade batch unavailable' })
  return { enrollmentId: input.enrollmentId, items: data }
}
