import assert from 'node:assert/strict'
import test from 'node:test'
import { readGradePages } from '../server/utils/read-grade-pages.ts'

test('includes all evaluations in a period with more than 100 records', async () => {
  const grades = Array.from({ length: 217 }, (_, i) => ({ id: i + 1 }))
  const calls = []
  const result = await readGradePages(async (from, to) => {
    calls.push([from, to])
    return { data: grades.slice(from, to + 1), error: null }
  })
  assert.deepEqual(result, grades)
  assert.deepEqual(calls, [[0, 99], [100, 199], [200, 299]])
})

test('does not present a partial period as complete when a later page fails', async () => {
  const result = await readGradePages(async (from) => from === 0
    ? { data: Array(100).fill({ id: 1 }), error: null }
    : { data: null, error: new Error('unavailable') })
  assert.equal(result, null)
})
