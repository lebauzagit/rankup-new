import * as z from 'zod'
import { annualCapturePeriods } from '../utils/capture-calendar.ts'

export const catalogMonthPattern = /^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/
// eslint-disable-next-line no-control-regex
const noControls = /^[^\u0000-\u001F\u007F]*$/u
const label = (max: number) => z.string().trim().min(1).max(max).regex(noControls)

export const assessmentFormatSchema = z.enum(['exam', 'seminar', 'tickets', 'project', 'activity'])
export type AssessmentFormat = z.infer<typeof assessmentFormatSchema>

const subjectKey = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase()
const prioritized = new Set(['matematica', 'matematicas', 'espanol', 'historia'])
const presentationSubjects = new Set(['cultura politica', 'preparacion ciudadana', 'educacion civica', 'ingles', 'informatica'])

export function fixedAssessmentFormat(name: string): AssessmentFormat | undefined {
  const key = subjectKey(name)
  if (key === 'educacion fisica') return 'activity'
  if (prioritized.has(key)) return 'exam'
}
export function suggestedAssessmentFormats(name: string): { partialFormat: AssessmentFormat, finalFormat: AssessmentFormat } {
  const fixed = fixedAssessmentFormat(name)
  if (fixed) return { partialFormat: fixed, finalFormat: fixed }
  if (presentationSubjects.has(subjectKey(name))) return { partialFormat: 'seminar', finalFormat: 'project' }
  return { partialFormat: 'exam', finalFormat: 'exam' }
}

export const catalogKeySchema = z.strictObject({
  grade: label(60),
  period: z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/),
  revision: z.number().int().min(0).max(2147483647)
})
export const catalogPlanSchema = z.strictObject({
  months: z.array(z.string().regex(catalogMonthPattern)).min(1).max(12),
  captureDates: z.array(z.strictObject({ key: z.string().min(1).max(30), date: z.iso.date() })).length(10).optional(),
  subjects: z.array(z.strictObject({
    label: label(100),
    systematics: z.array(z.number().int().min(0).max(8)).min(1).max(12),
    partials: z.number().int().min(0).max(2),
    final: z.boolean(),
    partialFormat: assessmentFormatSchema.optional(),
    finalFormat: assessmentFormatSchema.optional()
  })).min(1).max(20),
  finalSeminars: z.array(z.strictObject({
    label: label(80),
    subjects: z.array(label(100)).min(2).max(20)
  })).max(10).optional()
}).superRefine((plan, ctx) => {
  if (plan.captureDates) {
    const periods = annualCapturePeriods(plan.months)
    const dates = new Map(plan.captureDates.map(item => [item.key, item.date]))
    if (periods.length !== 10 || dates.size !== 10 || periods.some(item => !dates.has(item.key))) {
      ctx.addIssue({ code: 'custom', path: ['captureDates'], message: 'El calendario requiere los diez períodos del curso anual.' })
    } else {
      let previous = ''
      for (const item of periods) {
        const date = dates.get(item.key)!
        if (date < item.coverageStart || date < previous || date > (Number(plan.months[0]!.slice(0, 4)) + 1) + '-08-31') {
          ctx.addIssue({ code: 'custom', path: ['captureDates'], message: 'Revisa el orden y las fechas de captura del curso.' })
        }
        previous = date
      }
    }
  }
  if (new Set(plan.months).size !== plan.months.length) {
    ctx.addIssue({ code: 'custom', path: ['months'], message: 'Hay meses repetidos.' })
  }
  const seen = new Set<string>()
  for (const [i, subject] of plan.subjects.entries()) {
    const name = subject.label.toLowerCase()
    if (seen.has(name)) ctx.addIssue({ code: 'custom', path: ['subjects', i, 'label'], message: 'Hay asignaturas repetidas.' })
    seen.add(name)
    const fixed = fixedAssessmentFormat(subject.label)
    if (fixed) {
      for (const field of ['partialFormat', 'finalFormat'] as const) {
        if (subject[field] && subject[field] !== fixed) {
          ctx.addIssue({ code: 'custom', path: ['subjects', i, field], message: 'El formato de esta asignatura es obligatorio.' })
        }
      }
    }
    if (subject.systematics.length !== plan.months.length) {
      ctx.addIssue({ code: 'custom', path: ['subjects', i, 'systematics'], message: 'Falta configurar un mes.' })
    }
  }
  const covered = new Set<string>()
  const seminarNames = new Set<string>()
  const subjects = new Map(plan.subjects.map(subject => [subject.label, subject]))
  for (const [i, group] of (plan.finalSeminars ?? []).entries()) {
    const key = group.label.toLowerCase()
    if (seminarNames.has(key)) ctx.addIssue({ code: 'custom', path: ['finalSeminars', i, 'label'], message: 'Ese nombre de seminario ya existe.' })
    seminarNames.add(key)
    for (const name of group.subjects) {
      const subject = subjects.get(name)
      if (covered.has(name) || !subject?.final || subject.finalFormat !== 'seminar') {
        ctx.addIssue({ code: 'custom', path: ['finalSeminars', i, 'subjects'], message: 'Cada asignatura debe tener un único cierre de seminario.' })
      }
      covered.add(name)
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
