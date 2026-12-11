import type { GradeExam } from '../../../../shared/types/grades'
import { academicCourseFromKey } from '../../../../shared/utils/academic-course.ts'

export interface CaptureForm {
  id: string
  label: string
  exams: GradeExam[]
  coverageStart?: string
  coverageEnd?: string
  captureDate?: string
  legacy: boolean
  order: string
}

export function groupCaptureForms(exams: readonly GradeExam[], periodKey: string): CaptureForm[] {
  const course = academicCourseFromKey(periodKey)
  const year = Number(course?.months[0]?.slice(0, 4) ?? 2000)
  const forms = new Map<string, CaptureForm>()
  for (const exam of exams) {
    const period = exam.capture_period
    let form: Omit<CaptureForm, 'exams'>
    if (period) {
      form = { id: period.id, label: period.label, coverageStart: period.coverage_start, coverageEnd: period.coverage_end,
        captureDate: period.capture_date, legacy: false, order: String(period.sequence).padStart(3, '0') }
    } else if (exam.ranking_kind === 'systematic' && exam.ranking_month) {
      const month = exam.ranking_month.slice(0, 7)
      const slot = / \/ ([1-8])$/.exec(exam.exam_label)?.[1] ?? '1'
      const label = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-01T12:00:00Z'))
      form = { id: 'systematic-' + month + '-' + slot, label: 'Sistemáticas de ' + label + (slot === '1' ? '' : ' · ' + slot), legacy: true, order: month + '-01-' + slot }
    } else if (exam.ranking_kind === 'partial') {
      const ordinal = / ([12])$/.exec(exam.exam_label)?.[1]
      form = { id: 'partial-' + (ordinal ?? exam.exam_label), label: ordinal === '1' ? 'Primer parcial' : ordinal === '2' ? 'Segundo parcial' : exam.exam_label,
        legacy: true, order: ordinal === '1' ? year + '-12-31' : (year + 1) + '-04-30' }
    } else if (exam.ranking_kind === 'final') {
      form = { id: 'final', label: 'Evaluaciones finales', legacy: true, order: (year + 1) + '-07-01' }
    } else {
      form = { id: 'other-' + exam.exam_label, label: exam.exam_label, legacy: true, order: 'z-' + exam.exam_label }
    }
    const existing = forms.get(form.id)
    if (existing) existing.exams.push(exam)
    else forms.set(form.id, { ...form, exams: [exam] })
  }
  return [...forms.values()].sort((a, b) => a.order.localeCompare(b.order) || a.id.localeCompare(b.id)).map(form => ({
    ...form, exams: form.exams.sort((a, b) => a.subject_label.localeCompare(b.subject_label, 'es') || a.exam_label.localeCompare(b.exam_label, 'es') || a.id.localeCompare(b.id))
  })).flatMap((form) => {
    if (!form.legacy || form.exams.length <= 100) return [form]
    const parts = Math.ceil(form.exams.length / 100)
    return Array.from({ length: parts }, (_, index) => ({ ...form,
      id: form.id + ':part-' + (index + 1), label: form.label + ' · Parte ' + (index + 1) + ' de ' + parts,
      exams: form.exams.slice(index * 100, (index + 1) * 100)
    }))
  })
}
