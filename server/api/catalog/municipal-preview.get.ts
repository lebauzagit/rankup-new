import * as z from 'zod'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const querySchema = z.object({
  municipality: z.uuid(),
  grade: z.string().trim().min(1).max(60),
  period: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/)
})
const responseSchema = z.object({
  eligible: z.number().int().nonnegative(),
  schools: z.number().int().nonnegative(),
  standings: z.array(z.object({
    position: z.number().int().positive(),
    alias: z.string(),
    score: z.number().min(0).max(100)
  })).max(100)
})

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireEnrollmentSession(event)
  const query = querySchema.safeParse(getQuery(event))
  if (!query.success) throw createError({ statusCode: 400, statusMessage: 'Invalid municipal preview filters' })
  const { municipality, grade, period } = query.data
  const { data, error } = await client.rpc('rankup_municipal_preview', {
    p_municipality: municipality, p_grade: grade, p_period: period
  })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'Municipality or active plan unavailable' })
  const response = responseSchema.safeParse(data)
  if (error || !response.success) throw createError({ statusCode: 503, statusMessage: 'Municipal preview unavailable' })
  return response.data
})
