import * as z from 'zod'

export const scope = z.enum(['classroom', 'school', 'municipality', 'province', 'country'])
export const mode = z.enum(['cumulative', 'period'])
const id = z.guid()
export const reportQuery = z.strictObject({
  entry: id, scope, mode, history: id.optional(), page: z.coerce.number().int().min(1).max(1000000).default(1)
})
export const consentRequest = z.strictObject({ entry: id, scope, enabled: z.boolean() })
export const schedule = z.strictObject({
  period: id, mode, label: z.string().trim().min(1).max(100),
  starts: z.iso.date(), ends: z.iso.date(), final: z.boolean(),
  minimum: z.number().int().positive(), subjects: z.array(z.string().min(1).max(100)).min(1).max(100)
})
export type Schedule = z.infer<typeof schedule>
export const checkpointAction = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('preview'), data: schedule }),
  z.strictObject({ action: z.literal('schedule'), data: schedule, confirmed: z.literal(true) })
])
export const catalog = z.object({
  periods: z.array(z.object({
    id, grade: z.string(), course: z.string(), label: z.string(), subjects: z.array(z.string()),
    opens: z.iso.date(), sequence: z.number()
  })),
  cuts: z.array(z.object({
    ...schedule.omit({ period: true, final: true }).shape,
    id, grade: z.string(), course: z.string(), definitive: z.boolean()
  }))
})
export const preview = z.object({ requirements: z.number(), coverage: z.number() })
export const report = z.object({
  unlinked: z.boolean().optional(), enabled: z.boolean().optional(), total: z.number().optional(),
  history: z.array(z.object({ id, label: z.string(), starts: z.iso.date() })),
  rows: z.array(z.object({ position: z.number().int().positive(), alias: z.string(), score: z.number().min(0).max(100) })),
  cut: z.object({
    label: z.string(), starts: z.iso.date(), ends: z.iso.date(), minimum: z.number(), period: z.string(),
    final: z.boolean(), updated: z.string().nullable(), corrected: z.boolean().nullable()
  }).optional(),
  me: z.object({
    required: z.number(), certified: z.number(), subjects: z.number(), position: z.number().nullable(),
    score: z.number().nullable(), change: z.number().nullable()
  }).optional(),
  details: z.array(z.object({ name: z.string(), score: z.number().nullable(), max: z.number(), status: z.string() })).optional(),
  extras: z.array(z.object({ name: z.string(), future: z.boolean() })).optional()
})
