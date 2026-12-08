import assert from 'node:assert/strict'
import test from 'node:test'
import { academicGradeCode, academicGradeLabel, academicGradeOptions, newAcademicPlanGradeCode } from '../shared/utils/academic-grade.ts'
import { applyTableFilters } from '../shared/utils/table-tools.ts'

test('known grade names share a code and a filter option without changing their record keys', () => {
  const grades = ['11no', '11mo', '11.º', '  GRADO 11 ', '11']
  assert.deepEqual(grades.map(academicGradeCode), ['11', '11', '11', '11', '11'])
  const rows = [...grades, '10.º', 'Técnico superior'].map(grade => ({ grade }))
  const filters = [{ id: 'grade', kind: 'choice', label: 'Grado', value: row => academicGradeLabel(row.grade) }]
  assert.deepEqual(applyTableFilters(rows, filters, { grade: ['11.º'] }).map(row => row.grade), grades)
  assert.equal(academicGradeLabel('Técnico superior'), 'Técnico superior')
})

test('new plans offer stable codes for grades 7 through 12 only', () => {
  assert.deepEqual(academicGradeOptions.map(grade => grade.value), Array.from({ length: 6 }, (_, i) => String(i + 7)))
  assert.equal(academicGradeCode('11A-B'), undefined)
  assert.equal(academicGradeCode('13mo'), undefined)
  assert.equal(academicGradeCode('00'), undefined)
  assert.equal(newAcademicPlanGradeCode('6.º'), undefined)
  assert.equal(newAcademicPlanGradeCode('11no'), '11')
})
