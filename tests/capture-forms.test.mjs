import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupCaptureForms } from '../app/features/student-grades/utils/capture-forms.ts'

test('one form contains every subject and captures a shared seminar only once', () => {
  const period = { id: 'final', label: 'Finales', coverage_start: '2027-05-01', coverage_end: '2027-06-30', capture_date: '2027-07-04', sequence: 10 }
  const exams = [
    { id: 'a', subject_label: 'Matemática', capture_period: period },
    { id: 'b', subject_label: 'Inglés', shared_subjects: ['Inglés', 'Informática'], capture_period: period }
  ]
  const forms = groupCaptureForms(exams, 'curso-2026-2027')
  assert.equal(forms.length, 1)
  assert.equal(forms[0].exams.length, 2)
  assert.equal(forms[0].captureDate, '2027-07-04')
  assert.equal(forms[0].coverageEnd, '2027-06-30')
  assert.equal(forms[0].legacy, false)
})

test('legacy plans retain all thirteen checkpoints, regardless of assessment presentation', () => {
  const months = ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']
  const exams = ['Español', 'Educación física'].flatMap(subject => [
    ...months.map(month => ({ id: subject + month, subject_label: subject, ranking_kind: 'systematic', ranking_month: month + '-01', exam_label: 'Actividad mensual ' + month + ' / 1' })),
    ...[1, 2].map(n => ({ id: subject + n, subject_label: subject, ranking_kind: 'partial', exam_label: (subject === 'Español' ? 'Control parcial ' : 'Actividad parcial ') + n })),
    { id: subject + 'final', subject_label: subject, ranking_kind: 'final', exam_label: 'Cierre' }
  ])
  const forms = groupCaptureForms(exams.reverse(), 'curso-2026-2027')
  assert.equal(forms.length, 13)
  assert.equal(forms.flatMap(form => form.exams).length, exams.length)
  assert.ok(forms.every(form => form.exams.length === 2 && form.legacy && !form.captureDate))
  assert.equal(forms[0].id, 'systematic-2026-09-1')
  assert.equal(forms.at(-1).id, 'final')
})

test('legacy multiple monthly controls and unclassified exams remain available', () => {
  const forms = groupCaptureForms([
    ...[1, 2].map(n => ({ id: String(n), subject_label: 'Historia', exam_label: 'Sistemática 2026-09 / ' + n, ranking_kind: 'systematic', ranking_month: '2026-09-01' })),
    { id: 'custom', subject_label: 'Historia', exam_label: 'Recuperación' }
  ], 'legacy')
  assert.equal(forms.length, 3)
  assert.equal(forms.flatMap(form => form.exams).length, 3)
})

test('large legacy groups remain sendable in stable forms of at most one hundred assessments', () => {
  const exams = Array.from({ length: 40 }, (_, i) => [1, 2, 3].map(n => ({ id: i + '-' + n,
    subject_label: 'Asignatura ' + i, exam_label: 'Control semanal ' + n, ranking_kind: 'systematic', ranking_month: '2026-09-01' }))).flat()
  const forms = groupCaptureForms(exams, 'legacy')
  assert.deepEqual(forms.map(form => form.exams.length), [100, 20])
  assert.deepEqual(groupCaptureForms([...exams].reverse(), 'legacy'), forms)
  assert.equal(new Set(forms.flatMap(form => form.exams.map(exam => exam.id))).size, 120)
})
