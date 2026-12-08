import assert from 'node:assert/strict'
import test from 'node:test'
import { appendCatalogSubjects } from '../app/features/academic-plans/utils/subject-selection.ts'
import { fixedSubjectModel, subjectCatalogKey, subjectModelDefaults } from '../shared/types/subject-catalog.ts'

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
