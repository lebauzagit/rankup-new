import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { gradeDraftInput, gradeSubmissionInput } from '../server/utils/rankup-grade-input.ts'

const regularId = '38ec8095-65ab-42da-8c58-4b92ee4fa7f1'

function fixtureId(suffix) {
  // Mirrors md5(...)::uuid in the development fixtures.
  const hex = createHash('md5').update('qa-ranking-2026-s1-v1:' + suffix).digest('hex')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

test('saves and submits grades with PostgreSQL IDs, including the reported demo exam', () => {
  for (const [enrollmentId, examId] of [
    [regularId, regularId],
    [regularId, fixtureId('exam:2:systematic:1')],
    [fixtureId('enrollment:2'), regularId]
  ]) {
    const ids = { enrollmentId, examId }
    assert.deepEqual(gradeDraftInput.parse({ ...ids, score: '17.25' }), { ...ids, score: '17.25' })
    assert.deepEqual(gradeSubmissionInput.parse(ids), ids)
  }
})

test('rejects malformed IDs, invalid scores and unexpected request fields', () => {
  const ids = { enrollmentId: regularId, examId: regularId }
  for (const field of ['enrollmentId', 'examId']) {
    const bad = { ...ids, [field]: 'not-an-id' }
    assert.equal(gradeDraftInput.safeParse({ ...bad, score: '17.25' }).success, false)
    assert.equal(gradeSubmissionInput.safeParse(bad).success, false)
  }
  for (const score of [-1, '-1', '17.255', 'NaN']) {
    assert.equal(gradeDraftInput.safeParse({ ...ids, score }).success, false)
  }
  assert.equal(gradeDraftInput.safeParse({ ...ids, score: '17', status: 'certified' }).success, false)
  assert.equal(gradeSubmissionInput.safeParse({ ...ids, score: '17' }).success, false)
})
