import assert from 'node:assert/strict'
import test from 'node:test'
import { appendCatalogSubjects } from '../app/features/academic-plans/utils/subject-selection.ts'
import { fixedSubjectModel, subjectCatalogKey, subjectModelDefaults } from '../shared/types/subject-catalog.ts'
import { academicCourseFromYear } from '../shared/utils/academic-course.ts'
import { annualCapturePeriods } from '../shared/utils/capture-calendar.ts'

const subject = (label, fields = {}) => ({
  id: '11111111-1111-4111-8111-111111111111', label, active: true, revision: 1,
  model: 'standard', partialFormat: 'seminar', finalFormat: 'tickets', ...fields
})

test('locks core models and recognizes accented, plural and case variants', () => {
  assert.equal(subjectCatalogKey(' MATEMATICAS '), subjectCatalogKey('Matemática'))
  assert.equal(fixedSubjectModel('Español'), 'priority')
  assert.equal(fixedSubjectModel('educacion FISICA'), 'practical')
  assert.deepEqual(subjectModelDefaults('practical'), { partialFormat: 'activity', finalFormat: 'activity' })
})

test('copies selected formats into a draft without a live link to catalog settings', () => {
  const physics = subject('Física')
  const draft = { months: ['2027-09', '2027-10'], subjects: [subject('Matemáticas')] }
  const [added] = appendCatalogSubjects(draft, [physics, subject('FISICA'), subject('Matemática'), subject('Oculta', { active: false })], 2)
  assert.deepEqual(added, { label: 'Física', partialFormat: 'seminar', finalFormat: 'tickets', partials: 2, final: true, systematics: [1, 1] })
  assert.equal(appendCatalogSubjects({ ...draft, subjects: [...draft.subjects, added] }, [physics], 2).length, 0)
  physics.finalFormat = 'project'
  assert.equal(added.finalFormat, 'tickets')
  assert.equal(appendCatalogSubjects({ ...draft, subjects: Array(20).fill(subject('Otra')) }, [physics], 2).length, 0)
})

test('new annual plan subjects use seven systematics while existing plans retain monthly requirements', () => {
  const months = academicCourseFromYear('2026').months
  const draft = { months, subjects: [], captureDates: annualCapturePeriods(months).map(p => ({ key: p.key, date: p.captureDate })) }
  const [added] = appendCatalogSubjects(draft, [subject('Historia', { partialFormat: 'exam', finalFormat: 'exam' })], 2)
  assert.deepEqual(added.systematics, [1, 1, 1, 0, 1, 1, 1, 0, 1, 0])
  assert.equal(added.partials + Number(added.final) + added.systematics.reduce((sum, count) => sum + count, 0), 10)
  const [legacy] = appendCatalogSubjects({ months, subjects: [] }, [subject('Historia')], 2)
  assert.deepEqual(legacy.systematics, months.map(() => 1))
})
