import * as z from 'zod'
import type { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const id = z.guid()
export const cycleRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save'), boardId: id, cycleId: id.optional(), revision: z.number().int().positive().optional(), label: z.string().trim().min(1).max(100), examIds: z.array(id).min(1).max(4000).refine(values => new Set(values).size === values.length) }),
  z.strictObject({ action: z.literal('close'), boardId: id, cycleId: id, revision: z.number().int().positive(), confirmed: z.literal(true) }),
  z.strictObject({ action: z.literal('preview'), boardId: id, cycleId: id }),
  z.strictObject({ action: z.literal('publish'), boardId: id, cycleId: id, eligible: z.number().int().nonnegative(), confirmed: z.literal(true) })
])
const exam = z.object({ id, subject_label: z.string(), exam_label: z.string(), max_score: z.number(), ranking_kind: z.enum(['systematic', 'partial', 'final']).nullable(), ranking_month: z.string().nullable() })
const cycle = z.object({ id, board_id: id, label: z.string(), sequence: z.number().int(), revision: z.number().int(), exams: z.array(exam), closed_at: z.string().nullable(), published_at: z.string().nullable() })
export const cycleCatalog = z.object({ cycles: z.array(cycle), exams: z.array(exam) })
const preview = z.object({ id, eligible: z.number().int().nonnegative(), minimum: z.number().int().positive(), closed: z.boolean(), published: z.boolean(), published_at: z.string().nullable() })

export function cycleError(error: { code?: string } | null) {
  if (!error) return
  const code = error.code
  if (code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'Cycle or board unavailable' })
  if (code === '40001' || code === '23505') throw createError({ statusCode: 409, statusMessage: 'Cycle or preview changed' })
  if (code === '23514' || code === '22023') throw createError({ statusCode: 422, statusMessage: 'Cycle requirements not met' })
  throw createError({ statusCode: 503, statusMessage: 'Ranking cycles unavailable' })
}

export async function manageRankingCycle(client: Awaited<ReturnType<typeof requireEnrollmentSession>>['client'], input: z.infer<typeof cycleRequest>) {
  const { data, error } = await client.rpc('rankup_manage_ranking_cycles', {
    p_action: input.action, p_board: input.boardId, p_cycle: input.cycleId ?? null,
    p_label: input.action === 'save' ? input.label : null,
    p_exam_ids: input.action === 'save' ? input.examIds : null,
    p_revision: input.action === 'save' || input.action === 'close' ? input.revision ?? null : null,
    p_expected_count: input.action === 'publish' ? input.eligible : null
  })
  cycleError(error)
  if (input.action === 'save' || input.action === 'close') {
    const parsed = cycle.safeParse(data)
    if (!parsed.success) throw createError({ statusCode: 503, statusMessage: 'Invalid cycle response' })
    return { kind: 'cycle' as const, cycle: parsed.data }
  }
  const parsed = preview.safeParse(data)
  if (!parsed.success) throw createError({ statusCode: 503, statusMessage: 'Invalid cycle preview' })
  return { kind: 'preview' as const, preview: parsed.data }
}
