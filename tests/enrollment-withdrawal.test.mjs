import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { enrollmentInput } from '../server/utils/rankup-enrollment-input.ts'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('Withdrawal accepts an enrollment ID and no client-supplied owner or status', () => {
  const enrollmentId = 'd217b937-2957-49ce-93db-000000000023'
  assert.ok(enrollmentInput.safeParse({ action: 'withdraw', enrollmentId }).success)
  assert.equal(enrollmentInput.safeParse({ action: 'withdraw', enrollmentId, status: 'approved' }).success, false)
  assert.equal(enrollmentInput.safeParse({ action: 'withdraw', enrollmentId: 'other' }).success, false)
})

test('The action is available only in the student detail while it is pending', () => {
  const view = read('app/features/enrollment/views/EnrollmentView.vue')
  assert.match(view, /v-if="!data.canReview && item.status === 'pending'"[\s\S]*aria-label="Retirar solicitud"/)
  assert.match(view, /submit\(\{ action: 'withdraw', enrollmentId: id \}\)/)
  assert.match(read('app/features/enrollment/utils/enrollment-display.ts'), /withdrawn: \{ label: 'Retirada'/)
})
