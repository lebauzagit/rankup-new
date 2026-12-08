import assert from 'node:assert/strict'
import test from 'node:test'
import { createInvitation } from '../server/domain/admin-invitations.ts'

const origin = 'https://rankup.example.test'
const schoolId = '00000000-0000-4000-8000-000000000002'
const accountId = '00000000-0000-4000-8000-000000000003'
const email = 'new@example.test'

function dependencies() {
  const calls = []
  return {
    calls,
    async validateSchool(...args) { calls.push(['school', ...args]) },
    async prepare(...args) {
      calls.push(['prepare', ...args])
      return { accountId }
    },
    async register(...args) { calls.push(['register', ...args]) },
    async send(...args) {
      calls.push(['send', ...args])
      return { sent: true }
    }
  }
}

test('only administrators can request delivery and the server controls the destination', async () => {
  const deps = dependencies()
  assert.deepEqual(await createInvitation(false, { email }, origin, deps), { status: 403 })
  for (const body of [{ email: 'bad' }, { email, role: 'admin' }, { email, redirectTo: 'https://other.test' }, { email, schoolId: 'invalid' }]) {
    assert.deepEqual(await createInvitation(true, body, origin, deps), { status: 400 })
  }
  assert.deepEqual(deps.calls, [])
})

test('sends a general invitation via Auth without exposing an activation token', async () => {
  const deps = dependencies()
  assert.deepEqual(await createInvitation(true, { email: '  NEW@example.test ' }, origin, deps), { status: 200, email, sent: true })
  assert.deepEqual(deps.calls, [['send', email, origin + '/auth/invite']])
})

test('binds the reviewer to the canonical school before sending email', async () => {
  const deps = dependencies()
  assert.deepEqual(await createInvitation(true, { email, schoolId }, origin, deps), { status: 200, email, sent: true })
  assert.deepEqual(deps.calls, [
    ['school', email, schoolId],
    ['prepare', email],
    ['register', email, schoolId, accountId],
    ['send', email, origin + '/auth/invite']
  ])
})

test('never sends if the school, account preparation, or registration fails', async () => {
  for (const key of ['validateSchool', 'prepare', 'register']) {
    const deps = dependencies()
    deps[key] = async () => key === 'prepare' ? { error: 'email_exists' } : 'invalid_school'
    const result = await createInvitation(true, { email, schoolId }, origin, deps)
    assert.deepEqual(result, { status: key === 'prepare' ? 409 : 422 })
    assert.ok(!deps.calls.some(([name]) => name === 'send'))
  }
})

test('does not announce success after provider rejection and does not return provider details', async () => {
  for (const [error, status] of [['rate_limited', 429], ['email_exists', 409], ['delivery_failed', 502], ['unavailable', 503]]) {
    const deps = dependencies()
    deps.send = async () => ({ error, detail: 'internal' })
    assert.deepEqual(await createInvitation(true, { email, schoolId }, origin, deps), { status })
  }
})
