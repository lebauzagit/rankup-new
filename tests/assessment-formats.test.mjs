import assert from 'node:assert/strict'
import test from 'node:test'
import { catalogPlanSchema, suggestedAssessmentFormats } from '../shared/types/catalog.ts'

const row = (label, finalFormat = 'seminar') => ({
  label, systematics: [1], partials: 1, final: true, finalFormat
})
const valid = () => ({
  months: ['2027-02'],
  subjects: [row('Biología'), row('Física'), row('Español', 'exam')],
  finalSeminars: [{ label: 'Ciencias', subjects: ['Biología', 'Física'] }]
})

test('suggests initial formats and fixes the three prioritized finals and Physical Education', () => {
  for (const subject of ['Matemática', 'matemáticas', 'ESPAÑOL', 'Historia']) {
    assert.deepEqual(suggestedAssessmentFormats(subject), { partialFormat: 'exam', finalFormat: 'exam' })
    assert.equal(catalogPlanSchema.safeParse({ months: ['2027-02'], subjects: [row(subject)] }).success, false)
  }
  assert.deepEqual(suggestedAssessmentFormats('Educación Física'), { partialFormat: 'activity', finalFormat: 'activity' })
  assert.deepEqual(suggestedAssessmentFormats('Informática'), { partialFormat: 'seminar', finalFormat: 'project' })
})

test('keeps shared subjects once and rejects incompatible, duplicated or unknown slots', () => {
  assert.equal(catalogPlanSchema.safeParse(valid()).success, true)
  for (const subjects of [['Biología'], ['Física', 'Física'], ['Biología', 'Español'], ['Física', 'Química']]) {
    const plan = valid()
    plan.finalSeminars[0].subjects = subjects
    assert.equal(catalogPlanSchema.safeParse(plan).success, false)
  }
  const duplicated = valid()
  duplicated.finalSeminars.push({ label: 'Otro seminario', subjects: ['Biología', 'Física'] })
  assert.equal(catalogPlanSchema.safeParse(duplicated).success, false)
})
