import { subjectCatalogChangeSchema, subjectCatalogRecordSchema } from '#shared/types/subject-catalog.ts'
import { requireRankUpOrigin } from '../../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  if (Number(getRequestHeader(event, 'content-length')) > 4096) {
    throw createError({ statusCode: 413, statusMessage: 'Subject request is too large' })
  }
  const input = subjectCatalogChangeSchema.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid subject request' })
  const { action, ...entry } = input.data
  const { data, error } = await client.rpc('rankup_manage_subject_catalog', { p_action: action, p_entry: entry })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Subject already exists', data: { reason: 'duplicate' } })
  if (error?.code === '40001') throw createError({ statusCode: 409, statusMessage: 'Subject revision changed', data: { reason: 'revision' } })
  if (error?.code === 'P0002') throw createError({ statusCode: 404, statusMessage: 'Subject not found' })
  if (error?.code === '22023' || error?.code === '23514') throw createError({ statusCode: 422, statusMessage: 'Subject model is not permitted' })
  const parsed = subjectCatalogRecordSchema.safeParse(data)
  if (error || !parsed.success) throw createError({ statusCode: 503, statusMessage: 'Subject catalog unavailable' })
  return { subject: parsed.data }
})
