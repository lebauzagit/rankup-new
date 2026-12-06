import assert from 'node:assert/strict'
import test from 'node:test'
import { createInvitation } from '../server/domain/admin-invitations.ts'
import { invitationToken } from '../shared/utils/invitation.ts'

const origin = 'http://localhost:3305'
const hash = 'a'.repeat(56)
const makeLink = async () => ({ hash })

test('rejects a non-admin without calling the invite provider', async () => {
  let called = false
  const result = await createInvitation(false, { email: 'new@example.test' }, origin, async () => {
    called = true
    return { hash }
  })
  assert.deepEqual(result, { status: 403 })
  assert.equal(called, false)
})

test('rejects role, target URL, invalid email, and other injected input', async () => {
  for (const input of [
    { email: 'invalid' },
    { email: 'new@example.test', role: 'admin' },
    { email: 'new@example.test', redirectTo: 'https://example.test/' }
  ]) {
    assert.deepEqual(await createInvitation(true, input, origin, () => assert.fail('unexpected provider call')), { status: 400 })
  }
})

test('returns only the one-time activation link at the configured origin', async () => {
  const result = await createInvitation(true, { email: '  NEW@example.test ' }, origin, async (email) => {
    assert.equal(email, 'new@example.test')
    return { hash }
  })
  assert.deepEqual(result, { status: 200, url: origin + '/auth/invite#token_hash=' + hash, email: 'new@example.test' })
  assert.equal(invitationToken(new URL(result.url).hash), hash)
})

test('handles existing accounts, provider errors, and invalid provider responses without leaking data', async () => {
  for (const [provider, status] of [
    [async () => ({ error: 'email_exists' }), 409],
    [async () => ({ error: 'unavailable' }), 503],
    [async () => ({ error: 'rate_limited' }), 429],
    [async () => ({ hash: 'unexpected' }), 503]
  ]) {
    assert.deepEqual(await createInvitation(true, { email: 'new@example.test' }, origin, provider), { status })
  }
  assert.equal((await createInvitation(true, { email: 'new@example.test' }, origin, makeLink)).status, 200)
})
