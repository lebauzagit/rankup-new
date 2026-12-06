import * as z from 'zod'

export const catalogMonthPattern = /^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/
// eslint-disable-next-line no-control-regex
const noControls = /^[^\u0000-\u001F\u007F]*$/u
const label = (max: number) => z.string().trim().min(1).max(max).regex(noControls)

export const catalogKeySchema = z.strictObject({
  grade: label(60),
  period: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/),
  revision: z.number().int().min(0).max(2147483647)
})
export const catalogPlanSchema = z.strictObject({
  months: z.array(z.string().regex(catalogMonthPattern)).min(1).max(12),
  subjects: z.array(z.strictObject({
    label: label(100),
    systematics: z.array(z.number().int().min(0).max(8)).min(1).max(12),
    partials: z.number().int().min(0).max(2),
    final: z.boolean()
  })).min(1).max(20)
}).superRefine((plan, ctx) => {
  if (new Set(plan.months).size !== plan.months.length) {
    ctx.addIssue({ code: 'custom', path: ['months'], message: 'Hay meses repetidos.' })
  }
  const seen = new Set<string>()
  for (const [i, subject] of plan.subjects.entries()) {
    const name = subject.label.toLowerCase()
    if (seen.has(name)) ctx.addIssue({ code: 'custom', path: ['subjects', i, 'label'], message: 'Hay asignaturas repetidas.' })
    seen.add(name)
    if (subject.systematics.length !== plan.months.length) {
      ctx.addIssue({ code: 'custom', path: ['subjects', i, 'systematics'], message: 'Falta configurar un mes.' })
    }
  }
})
const catalogRecordSchema = z.object({
  grade_label: z.string(),
  period_key: z.string(),
  revision: z.number().int().positive(),
  plan: catalogPlanSchema,
  saved_at: z.string(),
  activated_at: z.string().nullable()
})

export type CatalogRecord = z.infer<typeof catalogRecordSchema>
export type CatalogPlan = z.infer<typeof catalogPlanSchema>
export { catalogRecordSchema }
