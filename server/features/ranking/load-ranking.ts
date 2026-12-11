import * as z from 'zod'
import type { RankingBoard, RankingEnrollment } from '../../../shared/types/ranking'
import type { RankingCycle } from '../../../shared/features/ranking/types'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export async function loadOfficialRanking(event: Parameters<typeof requireEnrollmentSession>[0]) {
  const { client, userId } = await requireEnrollmentSession(event)
  const input = z.object({ board: z.guid().optional(), cycle: z.guid().optional() }).safeParse(getQuery(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid ranking board' })

  const [boards, enrollments] = await Promise.all([
    client.from('rankup_ranking_boards').select('id, school_label, grade_label, period_key, minimum_participants, is_demo, active_cycle_id')
      .order('school_label').order('grade_label').order('period_key', { ascending: false }).order('id').limit(101)
      .overrideTypes<RankingBoard[], { merge: false }>(),
    client.from('rankup_enrollments')
      .select('id, period_key, classroom:rankup_classrooms(school_name, grade_label, classroom_label), preference:rankup_ranking_preferences(alias, opted_in)')
      .eq('student_id', userId).eq('status', 'approved').order('requested_at', { ascending: false }).limit(20)
      .overrideTypes<RankingEnrollment[], { merge: false }>()
  ])
  if (boards.error || enrollments.error) throw createError({ statusCode: 503, statusMessage: 'Ranking is unavailable' })

  const visibleBoards = boards.data.slice(0, 100)
  const board = input.data.board ? visibleBoards.find(item => item.id === input.data.board) : visibleBoards[0]
  if (input.data.board && !board) throw createError({ statusCode: 404, statusMessage: 'Ranking board unavailable' })
  const catalog = board ? await client.rpc('rankup_visible_ranking_cycles', { p_board: board.id }) : null
  if (catalog?.error) throw createError({ statusCode: 503, statusMessage: 'Ranking cycles are unavailable' })
  const cycles = (catalog?.data ?? []) as RankingCycle[]
  const cycle = cycles.find(item => item.id === (input.data.cycle ?? board?.active_cycle_id)) ?? null
  if (input.data.cycle && !cycle) throw createError({ statusCode: 404, statusMessage: 'Published cycle unavailable' })
  const rows = cycle
    ? await client.rpc('rankup_cycle_standings', { p_cycle: cycle.id })
    : board
      ? await client.rpc('rankup_school_standings', { p_board: board.id })
      : null
  if (rows?.error) throw createError({ statusCode: 503, statusMessage: 'Ranking is unavailable' })

  const standings = z.array(z.object({ position: z.number().int().positive(), alias: z.string(), score: z.number().min(0).max(100) })).safeParse(rows?.data ?? [])
  if (!standings.success) throw createError({ statusCode: 503, statusMessage: 'Invalid ranking data' })

  return {
    boards: visibleBoards,
    moreBoards: boards.data.length > 100,
    board: board ?? null,
    cycles,
    cycle,
    rows: standings.data,
    enrollments: enrollments.data
  }
}
