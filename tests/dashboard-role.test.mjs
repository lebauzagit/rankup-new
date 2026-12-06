import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveHomeRole, homeAccessPaths, summarizeClassrooms, progressPercent } from '../shared/utils/dashboard-home.ts'

test('resolves only verified roles and gives an administrator their own home', () => {
  assert.equal(resolveHomeRole(null, false), 'unassigned')
  assert.equal(resolveHomeRole('administrator', false), 'unassigned')
  assert.equal(resolveHomeRole('student', false), 'student')
  assert.equal(resolveHomeRole('reviewer', false), 'reviewer')
  assert.equal(resolveHomeRole('reviewer', true), 'admin')
})

test('does not give unassigned accounts the student dashboard navigation', () => {
  assert.deepEqual(homeAccessPaths('unassigned'), ['/dashboard'])
  assert.ok(homeAccessPaths('student').includes('/ranking'))
  assert.ok(!homeAccessPaths('reviewer').includes('/ranking'))
  assert.ok(homeAccessPaths('admin').includes('/catalog'))
  assert.ok(!homeAccessPaths('student').includes('/catalog'))
})

test('uses actual classroom counts and marks a potentially limited sample', () => {
  const rows = [{ accepting_requests: true, reviewer_count: 2 }, { accepting_requests: false, reviewer_count: 0 }]
  assert.deepEqual(summarizeClassrooms(rows), { classrooms: 2, open: 1, withoutReviewer: 1, limited: false })
  assert.equal(summarizeClassrooms(Array.from({ length: 100 }, () => rows[0])).limited, true)
})

test('keeps empty and bounded progress truthful', () => {
  assert.equal(progressPercent(0, 0), 0)
  assert.equal(progressPercent(3, 4), 75)
  assert.equal(progressPercent(7, 4), 100)
})
