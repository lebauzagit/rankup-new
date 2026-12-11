import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const inputSchema = z.strictObject({ enrollmentId: z.guid(), optedIn: z.boolean(), boardId: z.guid().optional(), cycleId: z.guid().optional() })

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const input = inputSchema.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid ranking preference' })

  const { error } = await client.rpc('rankup_set_ranking_preference', {
    p_enrollment: input.data.enrollmentId,
    p_opted_in: input.data.optedIn
  })
  if (error?.code === '42501' || error?.code === '23503') {
    throw createError({ statusCode: 404, statusMessage: 'Enrollment unavailable' })
  }
  if (error) throw createError({ statusCode: 503, statusMessage: 'Ranking preferences unavailable' })
  const saved = await client.from('rankup_ranking_preferences').select('alias, opted_in')
    .eq('enrollment_id', input.data.enrollmentId).single()
  if (saved.error) throw createError({ statusCode: 503, statusMessage: 'Ranking preference saved but unavailable' })
  const { boardId, cycleId } = input.data
  let rows: { position: number, alias: string, score: number }[] | null = null
  if (boardId) {
    const board = await client.from('rankup_ranking_boards').select('id').eq('id', boardId).maybeSingle()
    const cycles = cycleId ? await client.rpc('rankup_visible_ranking_cycles', { p_board: boardId }) : null
    const matchingCycle = !cycleId || (!cycles?.error && Array.isArray(cycles?.data) && cycles.data.some((cycle: { id: string }) => cycle.id === cycleId))
    if (!board.error && board.data && matchingCycle) {
      const standings = cycleId
        ? await client.rpc('rankup_cycle_standings', { p_cycle: cycleId })
        : await client.rpc('rankup_school_standings', { p_board: boardId })
      const parsed = z.array(z.object({ position: z.number().int().positive(), alias: z.string(), score: z.number().min(0).max(100) })).safeParse(standings.data)
      if (!standings.error && parsed.success) rows = parsed.data
    }
  }
  return { preference: saved.data as { alias: string, opted_in: boolean }, boardId: boardId ?? null, cycleId: cycleId ?? null, rows }
})
