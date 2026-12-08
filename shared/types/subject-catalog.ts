import * as z from 'zod'
import { assessmentFormatSchema } from './catalog.ts'
import type { AssessmentFormat } from './catalog.ts'

export const subjectModelSchema = z.enum(['priority', 'standard', 'practical'])
export type SubjectModel = z.infer<typeof subjectModelSchema>

export const subjectModelLabels: Record<SubjectModel, string> = {
  priority: 'Priorizada',
  standard: 'No priorizada',
  practical: 'Práctica'
}

export function subjectCatalogKey(label: string) {
  const key = label.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ')
  return key === 'matematicas' ? 'matematica' : key
}

export function fixedSubjectModel(label: string): SubjectModel | undefined {
  const key = subjectCatalogKey(label)
  if (key === 'matematica' || key === 'espanol' || key === 'historia') return 'priority'
  if (key === 'educacion fisica') return 'practical'
}

export function subjectModelDefaults(model: SubjectModel): { partialFormat: AssessmentFormat, finalFormat: AssessmentFormat } {
  if (model === 'priority') return { partialFormat: 'exam', finalFormat: 'exam' }
  if (model === 'practical') return { partialFormat: 'activity', finalFormat: 'activity' }
  return { partialFormat: 'seminar', finalFormat: 'project' }
}

export function assessmentFormatLabel(format: AssessmentFormat, closing: boolean) {
  switch (format) {
    case 'exam': return closing ? 'Prueba final' : 'Control parcial'
    case 'seminar': return 'Seminario integrador'
    case 'tickets': return 'Evaluación por boletas'
    case 'project': return 'Discusión de trabajo'
    case 'activity': return 'Actividad y rendimiento'
  }
}

const fields = {
  label: z.string().trim().min(1).max(100),
  model: subjectModelSchema,
  partialFormat: assessmentFormatSchema,
  finalFormat: assessmentFormatSchema,
  active: z.boolean()
}

export const subjectCatalogRecordSchema = z.object({ id: z.uuid(), revision: z.number().int().positive(), ...fields })
export const subjectCatalogChangeSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), ...fields }),
  z.strictObject({ action: z.literal('update'), id: z.uuid(), revision: z.number().int().positive(), ...fields })
])

export type SubjectCatalogRecord = z.infer<typeof subjectCatalogRecordSchema>
export type SubjectCatalogChange = z.infer<typeof subjectCatalogChangeSchema>
