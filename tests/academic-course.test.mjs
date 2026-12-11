import assert from 'node:assert/strict'
import test from 'node:test'
import { academicCourseFromKey, academicCourseFromYear, academicPeriodLabel, matchesAcademicCourseMonths } from '../shared/utils/academic-course.ts'

test('creates one stable course key and ten months across the year boundary', () => {
  const course = academicCourseFromYear('2027')
  assert.equal(course.key, 'curso-2027-2028')
  assert.equal(course.label, '2027–2028')
  assert.deepEqual(course.months, ['2027-09', '2027-10', '2027-11', '2027-12', '2028-01', '2028-02', '2028-03', '2028-04', '2028-05', '2028-06'])
  assert.deepEqual(academicCourseFromKey(course.key), course)
  assert.equal(matchesAcademicCourseMonths(course.key, course.months), true)
  assert.equal(matchesAcademicCourseMonths(course.key, course.months.slice(1)), false)
  assert.equal(matchesAcademicCourseMonths(course.key, [...course.months].reverse()), false)
  assert.equal(matchesAcademicCourseMonths('curso-2027-2029', course.months), false)
  assert.equal(academicCourseFromYear('9999'), undefined)
  assert.equal(academicPeriodLabel('piloto-2027-s1'), 'piloto-2027-s1')
})
