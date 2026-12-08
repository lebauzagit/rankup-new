import * as z from 'zod'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const schema = z.object({
  municipalities: z.array(z.object({
    id: z.uuid(), country_code: z.string(), region_code: z.string(), region_name: z.string(),
    municipality_code: z.string(), name: z.string(), source_reference: z.string()
  })),
  schools: z.array(z.object({
    id: z.uuid(), municipality_id: z.uuid(), school_code: z.string(), name: z.string(), source_reference: z.string(),
    linked_classroom_count: z.number().int().nonnegative().optional(), in_use: z.boolean().optional()
  })),
  classrooms: z.array(z.object({
    id: z.uuid(), school_name: z.string(), grade_label: z.string(), classroom_label: z.string(),
    period_key: z.string(), school_id: z.uuid().nullable()
  }))
})

export default defineEventHandler(async (event) => {
  const { client } = await requireEnrollmentSession(event)
  const { data, error } = await client.rpc('rankup_manage_territorial_catalog', { p_action: 'list' })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  const response = schema.safeParse(data)
  if (error || !response.success) throw createError({ statusCode: 503, statusMessage: 'Territorial catalog unavailable' })
  return response.data
})
