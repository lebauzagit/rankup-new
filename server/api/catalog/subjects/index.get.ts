import * as z from 'zod'
import { subjectCatalogRecordSchema } from '#shared/types/subject-catalog.ts'
import { requireEnrollmentSession } from '../../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { client } = await requireEnrollmentSession(event)
  const { data, error } = await client.rpc('rankup_manage_subject_catalog', { p_action: 'list' })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  const parsed = z.array(subjectCatalogRecordSchema).safeParse(data)
  if (error || !parsed.success) throw createError({ statusCode: 503, statusMessage: 'Subject catalog unavailable' })
  return { subjects: parsed.data }
})
