import * as z from 'zod'
import { catalogRecordSchema } from '#shared/types/catalog.ts'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  const { client } = await requireEnrollmentSession(event)
  const { data, error } = await client.rpc('rankup_catalog_manage', { p_action: 'list' })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  const result = z.array(catalogRecordSchema).safeParse(data)
  if (error || !result.success) throw createError({ statusCode: 503, statusMessage: 'Catalog unavailable' })
  return { plans: result.data }
})
