import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRecoveryGrant, validRecoveryGrant } from '../server/domain/recovery-grant.ts'
import { recoveryCallback, recoveryRequest, recoveryPassword, recoveryCookieScope, recoveryCookieName } from '../shared/utils/password-recovery.ts'

test('limits recovery forms to their expected fields and validates the password length', () => {
  assert.equal(recoveryRequest.safeParse({ email: 'test@example.test', redirectTo: 'https://other.test' }).success, false)
  assert.equal(recoveryRequest.parse({ email: ' Test@example.test ' }).email, 'test@example.test')
  assert.equal(recoveryPassword.safeParse({ password: 'too short' }).success, false)
  assert.equal(recoveryPassword.safeParse({ password: 'a valid password' }).success, true)
})

test('requires an unambiguous recovery callback and uses the SDK flow ID', () => {
  const flowId = 'a'.repeat(32)
  assert.deepEqual(recoveryCallback.safeParse({ code: 'one-time-code', sb_flow_id: flowId }).data, { code: 'one-time-code', sb_flow_id: flowId })
  for (const query of [{}, { code: ['a', 'b'] }, { code: 'a', sb_flow_id: ['a', 'b'] }, { code: 'valid', error: 'access_denied' }]) {
    assert.equal(recoveryCallback.safeParse(query).success, false)
  }
})

test('isolates discovery, callback and update from normal account cookies', () => {
  assert.deepEqual(recoveryCookieScope, { name: 'rankup-password-recovery', path: '/api/auth/recovery' })
  assert.equal(recoveryCookieName('sb-project-auth-token'), false)
  assert.equal(recoveryCookieName('rankup-password-recovery.0'), true)
  assert.equal(recoveryCookieName('rankup-password-recovery-flow-test-code-verifier'), true)
})

test('requires an unexpired server-issued grant tied to the exact verified session', () => {
  const clock = 1700000000000
  const key = 'test-signing-key'
  const grant = createRecoveryGrant(key, 'recovery-session', clock)
  assert.equal(validRecoveryGrant(key, grant, 'recovery-session', clock), true)
  assert.equal(validRecoveryGrant(key, grant, 'ordinary-session', clock), false)
  assert.equal(validRecoveryGrant(key, undefined, 'recovery-session', clock), false)
  assert.equal(validRecoveryGrant('different-key', grant, 'recovery-session', clock), false)
  assert.equal(validRecoveryGrant(key, grant, 'recovery-session', clock + 600000), false)
})
