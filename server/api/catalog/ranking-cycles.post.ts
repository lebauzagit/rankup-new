import { cycleRequest, manageRankingCycle } from '../../features/ranking/cycles'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const raw = await readRawBody(event)
  if (!raw || raw.length > 200000) throw createError({ statusCode: 413, statusMessage: 'Cycle selection too large' })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid cycle' })
  }
  const input = cycleRequest.safeParse(body)
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid cycle' })
  return manageRankingCycle(client, input.data)
})
