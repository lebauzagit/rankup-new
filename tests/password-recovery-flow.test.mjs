import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

test('runs the recovery handlers through PKCE, password update and a fresh sign-in', async () => {
  const origin = 'http://localhost:3305'
  const email = 'recovery-test@example.test'
  const oldPassword = 'previous-test-password'
  const newPassword = 'new-test-password'
  const user = { id: 'fixture-user', email, aud: 'authenticated', role: 'authenticated' }
  const cookies = new Map()
  let challenge
  let callback
  let previous = oldPassword
  const removed = new Set()
  let consumed = false
  const oneTimeCode = 'one-time-fixture-code'
  const fixtureSession = { user, access_token: 'fixture-recovery-access', refresh_token: 'fixture-refresh', expires_in: 3600, token_type: 'bearer' }
  const { fetch } = globalThis

  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.includes('/server/') && specifier.startsWith('.') && !specifier.endsWith('.ts')) {
        return nextResolve(specifier + '.ts', context)
      }
      return nextResolve(specifier, context)
    }
  })

  Object.assign(globalThis, {
    defineEventHandler: handler => handler,
    getRequestHeader: (event, name) => event.headers?.[name],
    setResponseHeader: () => {},
    useRuntimeConfig: () => ({
      rankupAppOrigin: origin,
      rankupRecoverySigningKey: 'local-test-key-not-for-use-outside-this-test',
      supabaseUrl: 'https://fixture.example.test',
      supabasePublishableKey: 'fixture-publishable-key'
    }),
    parseCookies: () => Object.fromEntries(cookies),
    getCookie: (_event, name) => cookies.get(name),
    setCookie: (_event, name, value, options) => {
      if (name.startsWith('rankup-password-recovery')) assert.equal(options.path, '/api/auth/recovery')
      if (options.maxAge === 0) cookies.delete(name)
      else cookies.set(name, value)
    },
    deleteCookie: (_event, name) => cookies.delete(name),
    createError: ({ statusCode, statusMessage }) => Object.assign(new Error(statusMessage), { statusCode }),
    getQuery: event => event.query,
    readBody: event => event.body,
    sendRedirect: (_event, location, statusCode) => ({ location, statusCode }),
    fetch: async (input, init = {}) => {
      const url = new URL(input)
      assert.equal(url.origin, 'https://fixture.example.test')
      const body = init.body ? JSON.parse(init.body) : {}
      if (url.pathname === '/auth/v1/recover') {
        assert.equal(body.email, email)
        callback = new URL(url.searchParams.get('redirect_to'))
        challenge = body.code_challenge
        return Response.json({})
      }
      if (url.searchParams.get('grant_type') === 'pkce') {
        assert.equal(body.auth_code, oneTimeCode)
        const proof = createHash('sha256').update(body.code_verifier).digest('base64url')
        assert.equal(proof, challenge)
        if (consumed) return Response.json({ code: 'flow_state_not_found', message: 'used' }, { status: 400 })
        consumed = true
        return Response.json(fixtureSession)
      }
      if (url.pathname === '/auth/v1/user' && init.method === 'GET') {
        assert.equal(new Headers(init.headers).get('authorization'), 'Bearer ' + fixtureSession.access_token)
        return Response.json(user)
      }
      if (url.pathname === '/auth/v1/user' && init.method === 'PUT') {
        assert.equal(new Headers(init.headers).get('authorization'), 'Bearer ' + fixtureSession.access_token)
        previous = body.password
        return Response.json(user)
      }
      if (url.pathname === '/auth/v1/logout') {
        removed.add(new Headers(init.headers).get('authorization'))
        return new Response(null, { status: 204 })
      }
      if (url.searchParams.get('grant_type') === 'password') {
        assert.equal(body.email, email)
        if (body.password === previous) return Response.json(fixtureSession)
        return Response.json({ code: 'invalid_credentials', message: 'Invalid login' }, { status: 400 })
      }
      assert.fail('unexpected provider call: ' + url.pathname)
    }
  })

  try {
    const { default: request } = await import('../server/api/auth/recovery/request.post.ts')
    const { default: accept } = await import('../server/api/auth/recovery/callback.get.ts')
    const { default: session } = await import('../server/api/auth/recovery/session.get.ts')
    const { default: update } = await import('../server/api/auth/recovery/password.post.ts')
    const { default: login } = await import('../server/api/auth/login.post.ts')
    const { rankUpAuth, requireRankUpOrigin, loginCredentials } = await import('../server/utils/rankup-auth.ts')
    Object.assign(globalThis, { rankUpAuth, requireRankUpOrigin, loginCredentials })

    const headers = { origin }
    await assert.rejects(update({ headers, body: { password: newPassword } }), { statusCode: 401 })
    assert.deepEqual(await request({ headers, body: { email } }), { ok: true })
    assert.equal(callback.pathname, '/api/auth/recovery/callback')
    const query = Object.fromEntries(callback.searchParams)
    assert.equal((await accept({ query: { ...query, code: oneTimeCode } })).location, '/reset-password')
    assert.deepEqual(await session({}), { ready: true })
    assert.deepEqual(await update({ headers, body: { password: newPassword } }), { ok: true })
    assert.equal(removed.has('Bearer ' + fixtureSession.access_token), true)
    assert.deepEqual(await session({}), { ready: false })
    assert.equal((await accept({ query: { ...query, code: oneTimeCode } })).location, '/reset-password?recovery=failed')
    await assert.rejects(login({ headers, body: { email, password: oldPassword } }), { statusCode: 401 })
    assert.deepEqual(await login({ headers, body: { email, password: newPassword } }), { ok: true })
  } finally {
    hooks.deregister()
    globalThis.fetch = fetch
  }
})
