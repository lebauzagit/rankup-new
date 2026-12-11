import assert from 'node:assert/strict'
import test from 'node:test'
import { buildTerritorialRows, schoolsMatchingClassroom } from '../app/features/territorial-catalog/utils/territory-rows.ts'

const municipalities = [
  { id: 'tunas', name: 'Jesús Menéndez', region_name: 'Las Tunas' },
  { id: 'habana', name: 'Playa', region_name: 'La Habana' }
]
const schools = [
  { id: 'one', name: '28 de Enero', municipality_id: 'tunas', school_code: 'E-1' },
  { id: 'two', name: '28 de Enero', municipality_id: 'habana', school_code: 'E-2' },
  { id: 'three', name: 'Mirador del Alba', municipality_id: 'tunas', school_code: 'E-3' }
]
const classrooms = [
  { id: 'A', school_id: 'one', school_name: '28 de Enero' },
  { id: 'B', school_id: null, school_name: ' 28 DE ENERO ' }
]

test('joins the school and municipality by ID, and counts only linked classrooms', () => {
  const rows = buildTerritorialRows(municipalities, schools, classrooms)
  assert.deepEqual(rows.schools.map(row => [row.municipality, row.province, row.classroomCount]), [
    ['Jesús Menéndez', 'Las Tunas', 1],
    ['Playa', 'La Habana', 0],
    ['Jesús Menéndez', 'Las Tunas', 0]
  ])
  assert.deepEqual(rows.municipalities.map(row => row.schoolCount), [2, 1])
  assert.deepEqual(rows.linked.map(row => [row.id, row.schoolCode, row.municipality]), [['A', 'E-1', 'Jesús Menéndez']])
  assert.deepEqual(rows.unlinked.map(row => row.id), ['B'])
})

test('offers same-name schools for an unlinked classroom without confusing their locations', () => {
  assert.deepEqual(schoolsMatchingClassroom(schools, classrooms[1]).map(row => row.id), ['one', 'two'])
  assert.deepEqual(schoolsMatchingClassroom(schools, classrooms[0]), [])
  assert.deepEqual(schoolsMatchingClassroom(schools, undefined), [])
})
