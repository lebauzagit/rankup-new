import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'

const config = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const origin = 'http://127.0.0.1:3306'

function loopback(value, protocols) {
  const url = new URL(value)
  assert.equal(url.hostname, '127.0.0.1', 'Refusing a non-loopback service')
  assert.ok(protocols.includes(url.protocol), 'Unexpected service protocol')
  return url
}

const api = loopback(config.API_URL, ['http:'])
const database = loopback(config.DB_URL, ['postgres:', 'postgresql:'])
const publicKey = config.ANON_KEY || config.PUBLISHABLE_KEY
const adminKey = config.SERVICE_ROLE_KEY || config.SECRET_KEY
assert.ok(publicKey && adminKey && publicKey !== adminKey, 'Local test keys are missing')

function sql(statement) {
  const env = {
    ...process.env,
    PGHOST: database.hostname,
    PGPORT: database.port,
    PGUSER: decodeURIComponent(database.username),
    PGPASSWORD: decodeURIComponent(database.password),
    PGDATABASE: database.pathname.slice(1)
  }
  return execFileSync('psql', ['-X', '-At', '-w', '-v', 'ON_ERROR_STOP=1', '-c', statement], {
    encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe']
  }).trim()
}

const migrations = readdirSync('supabase/migrations')
  .filter(file => /^\d+_.+\.sql$/.test(file))
  .map(file => file.split('_')[0])
  .sort()
assert.ok(migrations.length > 0)
assert.deepEqual(sql('select version from supabase_migrations.schema_migrations order by version').split('\n'), migrations)
assert.equal(sql('select count(*) from rankup_ranking_internal.catalog_admins'), '0')
console.log(`Verified ${migrations.length} migrations and an empty administrator roster`)

async function createTestAccount(label) {
  const email = `${label}-${randomUUID()}@example.com`
  const password = `Qa!${randomUUID()}`
  const response = await fetch(new URL('/auth/v1/admin/users', api), {
    method: 'POST',
    headers: { 'apikey': adminKey, 'Authorization': `Bearer ${adminKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, email_confirm: true }),
    signal: AbortSignal.timeout(10000)
  })
  assert.ok(response.ok, `Could not create local test account (HTTP ${response.status})`)
  const { id } = await response.json()
  assert.ok(/^[0-9a-f-]{36}$/i.test(id), 'Invalid test account UUID')
  assert.equal(sql(`select id from auth.users where id = '${id}'::uuid and email_confirmed_at is not null`), id)
  return { id, email, password }
}

function browser() {
  const jar = new Map()
  return async (path, expected, { body, method = body ? 'POST' : 'GET' } = {}) => {
    const response = await fetch(new URL(path, origin), {
      method,
      headers: {
        'Origin': origin,
        'Content-Type': 'application/json',
        'Cookie': [...jar].map(([key, value]) => `${key}=${value}`).join('; ')
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000)
    })
    for (const cookie of response.headers.getSetCookie()) {
      const value = cookie.split(';', 1)[0]
      const delimiter = value.indexOf('=')
      if (delimiter < 1) continue
      const name = value.slice(0, delimiter)
      if (!value.slice(delimiter + 1) || /(?:^|;\s*)Max-Age=0(?:;|$)/i.test(cookie)) jar.delete(name)
      else jar.set(name, value.slice(delimiter + 1))
    }
    assert.equal(response.status, expected, `${method} ${path}: unexpected HTTP status`)
    return response
  }
}

const server = spawn(process.execPath, ['.output/server/index.mjs'], {
  env: {
    ...process.env,
    NODE_ENV: 'production',
    NITRO_HOST: '127.0.0.1',
    NITRO_PORT: '3306',
    NUXT_RANKUP_APP_ORIGIN: origin,
    NUXT_SUPABASE_URL: api.origin,
    NUXT_SUPABASE_PUBLISHABLE_KEY: publicKey
  },
  stdio: 'ignore'
})
try {
  let ready = false
  for (let i = 0; i < 30; i++) {
    if (server.exitCode !== null) break
    try {
      if ((await fetch(origin, { signal: AbortSignal.timeout(1000) })).ok) {
        ready = true
        break
      }
    } catch { /* wait until the test server listens */ }
    await delay(1000)
  }
  assert.ok(ready, 'Compiled RankUp did not start')
  const admin = await createTestAccount('first-admin')
  const other = await createTestAccount('normal-user')
  const anon = browser()
  await anon('/api/auth/session', 401)
  await anon('/api/catalog', 401)
  const adminSession = browser()
  const userSession = browser()
  await adminSession('/api/auth/login', 200, { body: { email: admin.email, password: admin.password } })
  await userSession('/api/auth/login', 200, { body: { email: other.email, password: other.password } })
  assert.equal((await (await adminSession('/api/auth/session', 200)).json()).email, admin.email)
  assert.equal((await (await adminSession('/api/catalog/access', 200)).json()).allowed, false)
  await adminSession('/api/catalog', 403)

  sql(`insert into rankup_ranking_internal.catalog_admins (user_id) values ('${admin.id}'::uuid)`)

  assert.equal((await (await adminSession('/api/catalog/access', 200)).json()).allowed, true)
  assert.deepEqual((await (await adminSession('/api/catalog', 200)).json()).plans, [])
  assert.equal((await (await userSession('/api/catalog/access', 200)).json()).allowed, false)
  await userSession('/api/catalog', 403)
  await adminSession('/api/auth/logout', 200, { method: 'POST' })
  await adminSession('/api/auth/session', 401)
  console.log('Verified real Auth login, administrator bootstrap, ordinary-user denial, and logout.')
} finally {
  server.kill()
}
