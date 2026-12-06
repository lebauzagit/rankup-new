import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const request = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), classroomIds: z.array(z.uuid()).min(1).max(100) }),
  z.strictObject({ action: z.literal('preview'), boardId: z.uuid() }),
  z.strictObject({
    action: z.literal('publish'),
    boardId: z.uuid(),
    eligible: z.number().int().nonnegative(),
    confirmed: z.literal(true)
  })
])
const preview = z.object({
  id: z.uuid(), published: z.boolean(), eligible: z.number().int().nonnegative(),
  minimum: z.number().int().positive(), classrooms: z.array(z.object({ id: z.uuid(), label: z.string() }))
})

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  if (Number(getRequestHeader(event, 'content-length')) > 5000) {
    throw createError({ statusCode: 413, statusMessage: 'Ranking request too large' })
  }
  const raw = await readRawBody(event)
  if (!raw || raw.length > 5000) throw createError({ statusCode: 400, statusMessage: 'Invalid ranking operation' })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid ranking operation' })
  }
  const parsed = request.safeParse(body)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid ranking operation' })
  const value = parsed.data
  const { data, error } = await client.rpc('rankup_manage_school_rankings', {
    p_action: value.action,
    p_classrooms: value.action === 'create' ? value.classroomIds : null,
    p_board: value.action === 'create' ? null : value.boardId,
    p_expected_count: value.action === 'publish' ? value.eligible : null
  })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'Ranking or classroom unavailable' })
  if (error?.code === '22023') throw createError({ statusCode: 400, statusMessage: 'Invalid ranking operation' })
  if (error?.code === '23514') throw createError({ statusCode: 422, statusMessage: 'Ranking requirements not met' })
  if (error?.code === '23505' || error?.code === '40001') {
    throw createError({ statusCode: 409, statusMessage: 'Ranking state changed', data: { reason: error.code === '40001' ? 'preview' : 'duplicate' } })
  }
  if (error) throw createError({ statusCode: 503, statusMessage: 'School ranking administration unavailable' })
  if (value.action === 'create') {
    const result = z.object({ id: z.uuid() }).safeParse(data)
    if (!result.success) throw createError({ statusCode: 503, statusMessage: 'School ranking administration unavailable' })
    return { kind: 'created' as const, id: result.data.id }
  }
  const result = preview.safeParse(data)
  if (!result.success) throw createError({ statusCode: 503, statusMessage: 'School ranking administration unavailable' })
  return { kind: 'preview' as const, ...result.data }
})
