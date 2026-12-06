import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  const { client } = await requireEnrollmentSession(event)
  const { data, error } = await client.rpc('rankup_catalog_allowed')
  if (error) throw createError({ statusCode: 503, statusMessage: 'Catalog unavailable' })
  return { allowed: data === true }
})
