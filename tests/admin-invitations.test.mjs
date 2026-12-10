import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { createInvitation } from '../server/domain/admin-invitations.ts'

const origin = 'https://rankup.example.test'
const schoolId = '00000000-0000-4000-8000-000000000002'
const accountId = '00000000-0000-4000-8000-000000000003'
const email = 'new@example.test'

function dependencies() {
  const calls = []
  return {
    calls,
    async claim(...args) {
      calls.push(['claim', ...args])
      return { claimId: 'reservation' }
    },
    async release(...args) { calls.push(['release', ...args]) },
    async prepare(...args) {
      calls.push(['prepare', ...args])
      return { accountId }
    },
    async register(...args) { calls.push(['register', ...args]) },
    async refresh(...args) { calls.push(['refresh', ...args]) },
    async send(...args) {
      calls.push(['send', ...args])
      return { sent: true }
    }
  }
}

test('only administrators can request delivery and the server controls the destination', async () => {
  const deps = dependencies()
  assert.deepEqual(await createInvitation(false, { email }, origin, deps), { status: 403 })
  for (const body of [{ email: 'bad' }, { email, role: 'admin' }, { email, redirectTo: 'https://other.test' }, { email, schoolId: 'invalid' }, { email, resendId: accountId }]) {
    assert.deepEqual(await createInvitation(true, body, origin, deps), { status: 400 })
  }
  assert.deepEqual(deps.calls, [])
})

test('sends a general invitation via Auth without exposing an activation token', async () => {
  const deps = dependencies()
  assert.deepEqual(await createInvitation(true, { email: '  NEW@example.test ' }, origin, deps), { status: 200, email, sent: true })
  assert.deepEqual(deps.calls, [['claim', email, null, null], ['send', email, origin + '/auth/invite'], ['release', email, 'reservation']])
})

test('binds the reviewer to the canonical school before sending email', async () => {
  const deps = dependencies()
  assert.deepEqual(await createInvitation(true, { email, schoolId }, origin, deps), { status: 200, email, sent: true })
  assert.deepEqual(deps.calls, [
    ['claim', email, schoolId, null], ['prepare', email], ['register', email, schoolId, accountId],
    ['send', email, origin + '/auth/invite'], ['release', email, 'reservation']
  ])
})

test('pending or active accounts never reach the Auth provider', async () => {
  for (const error of ['pending', 'email_exists', 'changed']) {
    const deps = dependencies()
    deps.claim = async () => ({ error })
    assert.deepEqual(await createInvitation(true, { email, schoolId }, origin, deps), { status: 409, reason: error })
    assert.deepEqual(deps.calls, [])
  }
})

test('a simultaneous second request cannot prepare or deliver another invitation', async () => {
  const deps = dependencies()
  let held = false
  let unblock
  const pending = new Promise((resolve) => {
    unblock = resolve
  })
  deps.claim = async () => {
    if (held) return { error: 'pending' }
    held = true
    return { claimId: 'reservation' }
  }
  const send = deps.send
  deps.send = async (...args) => {
    await pending
    return send(...args)
  }
  const first = createInvitation(true, { email, schoolId }, origin, deps)
  const second = await createInvitation(true, { email, schoolId }, origin, deps)
  assert.deepEqual(second, { status: 409, reason: 'pending' })
  unblock()
  assert.equal((await first).status, 200)
  assert.equal(deps.calls.filter(([name]) => name === 'send').length, 1)
})

test('an explicit resend uses the existing reviewer and only calls delivery once', async () => {
  const deps = dependencies()
  assert.equal((await createInvitation(true, { email, schoolId, resendId: accountId }, origin, deps)).status, 200)
  assert.deepEqual(deps.calls, [
    ['claim', email, schoolId, accountId], ['refresh', email, schoolId, accountId],
    ['send', email, origin + '/auth/invite'], ['release', email, 'reservation']
  ])
})

test('a cancellation or registration failure stops delivery and releases the reservation', async () => {
  for (const key of ['prepare', 'register', 'refresh']) {
    const deps = dependencies()
    deps[key] = async () => key === 'prepare' ? { error: 'email_exists' } : 'changed'
    const body = { email, schoolId, ...(key === 'refresh' ? { resendId: accountId } : {}) }
    const result = await createInvitation(true, body, origin, deps)
    assert.equal(result.status, 409)
    assert.ok(!deps.calls.some(([name]) => name === 'send'))
    assert.deepEqual(deps.calls.at(-1), ['release', email, 'reservation'])
  }
})

test('does not announce success after provider rejection and does not return provider details', async () => {
  for (const [error, status] of [['rate_limited', 429], ['email_exists', 409], ['delivery_failed', 502], ['unavailable', 503]]) {
    const deps = dependencies()
    deps.send = async () => ({ error, detail: 'internal' })
    assert.deepEqual(await createInvitation(true, { email, schoolId }, origin, deps), { status, reason: error })
    assert.deepEqual(deps.calls.at(-1), ['release', email, 'reservation'])
  }
})

test('the single branded email theme preserves both password setup links', () => {
  const html = readFileSync(new URL('../supabase/templates/invite.html', import.meta.url), 'utf8')
  assert.match(html, /prefers-color-scheme: dark/)
  assert.match(html, /Te damos la bienvenida a RankUp/)
  const links = [...html.matchAll(/href="([^"]+)"/g)]
  assert.equal(links.length, 2)
  for (const [, href] of links) assert.equal(href, '{{ .SiteURL }}/auth/invite#token_hash={{ .TokenHash }}')
})
