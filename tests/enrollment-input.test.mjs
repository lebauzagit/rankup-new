import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enrollmentInput } from '../server/utils/rankup-enrollment-input.ts'

const legacy = 'f7706252-e5a0-7521-60d6-0a5408ccb831'
const uuid = '38ec8095-65ab-42da-8c58-4b92ee4fa7f1'

test('approves and rejects pending requests with both database ID formats', () => {
  for (const enrollmentId of [legacy, uuid]) {
    for (const decision of ['approved', 'rejected']) {
      assert.equal(enrollmentInput.safeParse({ action: 'decide', enrollmentId, decision }).success, true)
    }
  }
})

test('accepts stored identifiers for requesting and filling a name', () => {
  assert.equal(enrollmentInput.safeParse({ action: 'request', classroomId: legacy, studentName: 'Alumno de prueba' }).success, true)
  assert.equal(enrollmentInput.safeParse({ action: 'add-name', enrollmentId: legacy, studentName: 'Alumno de prueba' }).success, true)
})

test('rejects malformed IDs and does not accept invalid transitions or extra fields', () => {
  for (const input of [
    { action: 'decide', enrollmentId: 'not-an-id', decision: 'rejected' },
    { action: 'decide', enrollmentId: legacy, decision: 'pending' },
    { action: 'decide', enrollmentId: legacy, decision: 'rejected', studentId: uuid }
  ]) {
    assert.equal(enrollmentInput.safeParse(input).success, false)
  }
})

test('only accepts a boolean transfer confirmation in review decisions', () => {
  const transfer = { action: 'decide', enrollmentId: legacy, decision: 'approved', confirmTransfer: true }
  assert.equal(enrollmentInput.parse(transfer).confirmTransfer, true)
  assert.equal(enrollmentInput.safeParse({ ...transfer, confirmTransfer: 'true' }).success, false)
})
