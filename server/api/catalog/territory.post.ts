import * as z from 'zod'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const code = (max: number) => z.string().trim().max(max).regex(/^[a-z0-9][a-z0-9._-]*$/i)
const source = z.string().trim().min(3).max(350)
const schema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('municipality'), country: z.string().trim().regex(/^[a-z]{2}$/i),
    regionCode: code(30), region: z.string().trim().min(1).max(100),
    municipalityCode: code(30), name: z.string().trim().min(1).max(120), source
  }),
  z.strictObject({
    action: z.literal('school'), municipalityId: z.uuid(), schoolCode: code(40),
    name: z.string().trim().min(1).max(160), source
  }),
  z.strictObject({
    action: z.literal('edit_school'), schoolId: z.uuid(), schoolCode: code(40),
    name: z.string().trim().min(1).max(160), source
  }),
  z.strictObject({ action: z.literal('delete_school'), schoolId: z.uuid(), confirmed: z.literal(true) }),
  z.strictObject({
    action: z.literal('link'), classroomId: z.uuid(), schoolId: z.uuid(), confirmed: z.literal(true),
    verifiedSchool: z.strictObject({ schoolCode: code(40), municipalityId: z.uuid() }).optional()
  })
])

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  if (Number(getRequestHeader(event, 'content-length')) > 4096) throw createError({ statusCode: 413 })
  const raw = await readRawBody(event)
  if (!raw || raw.length > 4096) throw createError({ statusCode: 400 })
  let incoming: unknown
  try {
    incoming = JSON.parse(raw)
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid territorial operation' })
  }
  const parsed = schema.safeParse(incoming)
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Invalid territorial operation' })
  const { action, ...values } = parsed.data
  const { data, error } = await client.rpc('rankup_manage_territorial_catalog', { p_action: action, p_data: values })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Catalog entry or link already exists' })
  if (error?.code === '23503' && action === 'delete_school') throw createError({ statusCode: 409, statusMessage: 'School has linked records' })
  if (error?.code === 'P0002' || error?.code === '23503') throw createError({ statusCode: 404, statusMessage: 'Catalog entry unavailable' })
  if (error?.code === '23514' || error?.code === '23502') throw createError({ statusCode: 422, statusMessage: 'Territorial requirements not met' })
  if (error?.code === '22023' || error?.code === '22P02') throw createError({ statusCode: 400, statusMessage: 'Invalid territorial operation' })
  const response = z.object({ id: z.uuid() }).safeParse(data)
  if (error || !response.success) throw createError({ statusCode: 503, statusMessage: 'Territorial catalog unavailable' })
  return response.data
})
