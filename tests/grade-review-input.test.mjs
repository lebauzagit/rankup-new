import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradeReviewDecision } from '../server/utils/rankup-grade-review.ts'

const demoId = '6fe767b3-eed4-a39b-a351-3945e2d9b924'
const regularId = '38ec8095-65ab-42da-8c58-4b92ee4fa7f1'

test('accepts both review decisions for a stored deterministic ID and a regular UUID', () => {
  for (const id of [demoId, regularId]) {
    assert.deepEqual(gradeReviewDecision.parse({ id, status: 'certified' }), { id, status: 'certified' })
    assert.deepEqual(gradeReviewDecision.parse({ id, status: 'returned', reason: '  Revisar nota  ' }), { id, status: 'returned', reason: 'Revisar nota' })
  }
})

test('still rejects malformed IDs, bad decisions and missing return reasons', () => {
  for (const input of [
    { id: 'not-an-id', status: 'certified' },
    { id: demoId, status: 'pending' },
    { id: demoId, status: 'returned' },
    { id: demoId, status: 'returned', reason: '   ' },
    { id: demoId, status: 'certified', reason: 'Unexpected' }
  ]) {
    assert.equal(gradeReviewDecision.safeParse(input).success, false)
  }
})
