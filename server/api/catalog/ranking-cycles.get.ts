import * as z from 'zod'
import { cycleCatalog, cycleError } from '../../features/ranking/cycles'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  const { client } = await requireEnrollmentSession(event)
  const query = z.object({ board: z.guid() }).safeParse(getQuery(event))
  if (!query.success) throw createError({ statusCode: 400, statusMessage: 'Invalid board' })
  const { data, error } = await client.rpc('rankup_manage_ranking_cycles', { p_action: 'list', p_board: query.data.board })
  cycleError(error)
  const parsed = cycleCatalog.safeParse(data)
  if (!parsed.success) throw createError({ statusCode: 503, statusMessage: 'Invalid cycle catalog' })
  return parsed.data
})
