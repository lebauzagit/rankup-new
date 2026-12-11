import * as z from 'zod'
import { mergeRankingBoards } from '../../features/ranking/board-catalog'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const response = z.object({
  classrooms: z.array(z.object({
    id: z.guid(),
    school_name: z.string(),
    grade_label: z.string(),
    period_key: z.string(),
    classroom_label: z.string()
  })),
  boards: z.array(z.object({
    id: z.guid(),
    school_label: z.string(),
    grade_label: z.string(),
    period_key: z.string(),
    published: z.boolean(),
    managed: z.boolean()
  }))
})

export default defineEventHandler(async (event) => {
  const { client } = await requireEnrollmentSession(event)
  const [catalog, boards] = await Promise.all([
    client.rpc('rankup_manage_school_rankings', { p_action: 'list' }),
    client.rpc('rankup_manage_ranking_cycles', { p_action: 'boards', p_board: null })
  ])
  if (catalog.error?.code === '42501' || boards.error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (catalog.error || boards.error) throw createError({ statusCode: 503, statusMessage: 'School ranking administration unavailable' })
  const recent = Array.isArray(catalog.data?.boards)
    ? catalog.data.boards.map((board: Record<string, unknown>) => ({ ...board, managed: true }))
    : undefined
  const result = response.safeParse({ ...catalog.data, boards: recent })
  const existing = response.shape.boards.safeParse(boards.data)
  if (!result.success || !existing.success) throw createError({ statusCode: 503, statusMessage: 'School ranking administration unavailable' })
  return { ...result.data, boards: mergeRankingBoards(result.data.boards, existing.data) }
})
