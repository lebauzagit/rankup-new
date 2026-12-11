import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'
import { gradeBatchInput } from '../../utils/rankup-grade-input'
import { processGradeBatch } from '../../features/student-grades/process-batch'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const raw = await readRawBody(event)
  if (!raw || raw.length > 20000) throw createError({ statusCode: 413, statusMessage: 'Grade batch too large' })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid grade batch' })
  }
  const input = gradeBatchInput.safeParse(body)
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid grade batch' })
  return processGradeBatch(client, input.data)
})
