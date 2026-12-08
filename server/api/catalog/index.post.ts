import { Buffer } from 'node:buffer'
import * as z from 'zod'
import { catalogKeySchema, catalogPlanSchema, catalogRecordSchema } from '#shared/types/catalog.ts'
import { newAcademicPlanGradeCode } from '#shared/utils/academic-grade.ts'
import { matchesAcademicCourseMonths } from '#shared/utils/academic-course.ts'
import { requireRankUpOrigin } from '../../utils/rankup-auth'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

const schema = z.discriminatedUnion('action', [
  catalogKeySchema.extend({ action: z.literal('save'), plan: catalogPlanSchema }),
  catalogKeySchema.extend({ action: z.literal('activate') })
])

export default defineEventHandler(async (event) => {
  requireRankUpOrigin(event)
  const { client } = await requireEnrollmentSession(event)
  const sizeLimit = 32768
  if (Number(getRequestHeader(event, 'content-length')) > sizeLimit) {
    throw createError({ statusCode: 413, statusMessage: 'Catalog request is too large' })
  }
  const raw = await readRawBody(event)
  if (raw && Buffer.byteLength(raw) > sizeLimit) {
    throw createError({ statusCode: 413, statusMessage: 'Catalog request is too large' })
  }
  let body: unknown
  try {
    body = JSON.parse(raw ?? '')
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid catalog request' })
  }
  const input = schema.safeParse(body)
  if (!input.success) throw createError({ statusCode: 400, statusMessage: 'Invalid catalog request' })

  const { action, grade, period, revision } = input.data
  const storedGrade = action === 'save' && revision === 0 ? newAcademicPlanGradeCode(grade) : grade
  if (!storedGrade) throw createError({ statusCode: 400, statusMessage: 'Invalid academic grade' })
  if (input.data.action === 'save' && (revision === 0 || period.startsWith('curso-'))
    && !matchesAcademicCourseMonths(period, input.data.plan.months)) {
    throw createError({ statusCode: 422, statusMessage: 'Invalid academic course calendar' })
  }
  const { data, error } = await client.rpc('rankup_catalog_manage', {
    p_action: action,
    p_grade: storedGrade,
    p_period: period,
    p_revision: revision,
    p_plan: action === 'save' ? input.data.plan : null
  })
  if (error?.code === '42501') throw createError({ statusCode: 403, statusMessage: 'Catalog administrator required' })
  if (error?.code === '23505') throw createError({ statusCode: 409, statusMessage: 'Catalog already exists', data: { reason: 'existing' } })
  if (error?.code === '40001') throw createError({ statusCode: 409, statusMessage: 'Catalog revision changed', data: { reason: 'revision' } })
  if (error?.code === '23514') throw createError({ statusCode: 422, statusMessage: 'Catalog plan incomplete' })
  if (error?.code === '22023') throw createError({ statusCode: 400, statusMessage: 'Invalid catalog request' })
  const result = catalogRecordSchema.safeParse(data)
  if (error || !result.success) throw createError({ statusCode: 503, statusMessage: 'Catalog unavailable' })
  return { record: result.data }
})
