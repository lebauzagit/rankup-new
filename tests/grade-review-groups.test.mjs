import assert from 'node:assert/strict'
import { test } from 'node:test'
import { groupGradeReviews } from '../shared/utils/grade-review-groups.ts'

const row = (id, studentKey, enrollment_id, student_name = null) => ({
  id, studentKey, enrollment_id, enrollment: { student_name }
})

test('groups interleaved notes by student, preserving enrollment boundaries and queue order', () => {
  const input = [
    row('1', 'a', 'a-2026'),
    row('2', 'b', 'b-2026', 'Ana Pérez'),
    row('3', 'a', 'a-2027', 'Ana Pérez'),
    row('4', 'a', 'a-2026')
  ]
  const groups = groupGradeReviews(input)
  assert.deepEqual(groups.map(group => [group.key, group.name, group.count]), [
    ['a', 'Ana Pérez', 3], ['b', 'Ana Pérez', 1]
  ])
  assert.deepEqual(groups[0].enrollments.map(group => [group.id, group.items.map(item => item.id)]), [
    ['a-2026', ['1', '4']], ['a-2027', ['3']]
  ])
  assert.deepEqual(input.map(item => item.id), ['1', '2', '3', '4'])
})

test('combines subsequent pages without duplicating notes or merging unnamed students', () => {
  assert.deepEqual(groupGradeReviews([]), [])
  const first = row('1', 'a', 'a-2026')
  const groups = groupGradeReviews([first, row('2', 'b', 'b-2026'), first, row('3', 'a', 'a-2026')])
  assert.deepEqual(groups.map(group => [group.key, group.name, group.count]), [
    ['a', null, 2], ['b', null, 1]
  ])
})
