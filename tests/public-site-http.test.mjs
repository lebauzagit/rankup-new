import assert from 'node:assert/strict'
import test from 'node:test'
import { configuredSiteOrigin } from '../server/utils/public-site.ts'

const origin = 'https://srv44139-206152.vps.etecsa.cu'
// Thin H3 adapters exercise the real handlers with Web Request body streams.
Object.assign(globalThis, {
  defineEventHandler: handler => handler,
  useRuntimeConfig: event => event.config,
  configuredSiteOrigin,
  getRequestHeader: (event, name) => event.request.headers.get(name),
  getRequestWebStream: event => event.request.body,
  setResponseHeader: (event, name, value) => event.headers.set(name, value),
  sendNoContent: (event) => { event.status = 204 },
  createError: options => Object.assign(new Error(options.statusMessage), options)
})

const { default: metrics } = await import('../server/api/metrics.post.ts')
const { default: sitemap } = await import('../server/routes/sitemap.xml.get.ts')
const { default: robots } = await import('../server/routes/robots.txt.get.ts')

function event(body, headers = {}, config = {}) {
  return {
    request: new Request(origin + '/api/metrics', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    }),
    headers: new Headers(),
    config: { public: { siteUrl: origin, rankupMetricsEnabled: true }, ...config }
  }
}

test('metrics endpoint emits only validated events and returns no-store 204', async (t) => {
  const lines = []
  t.mock.method(console, 'info', line => lines.push(JSON.parse(line)))
  const metric = { type: 'pageview', page: '/', device: 'mobile' }
  const request = event(metric)
  await metrics(request)
  assert.equal(request.status, 204)
  assert.equal(request.headers.get('cache-control'), 'private, no-store')
  assert.equal(lines.length, 1)
  assert.equal(lines[0].source, 'rankup-metrics')
  assert.deepEqual(Object.keys(lines[0]).sort(), ['at', 'device', 'page', 'source', 'type'])
})

test('metrics endpoint rejects cross-origin, oversized, malformed and personal payloads', async (t) => {
  const log = t.mock.method(console, 'info', () => {})
  const metric = { type: 'pageview', page: '/', device: 'desktop' }
  for (const [request, statusCode] of [
    [event(metric, { origin: 'https://other.example' }), 403],
    [event(metric, { 'content-type': 'text/plain' }), 415],
    [event('x'.repeat(2049)), 413],
    [event('not-json'), 400],
    [event({ ...metric, email: 'student@example.com' }), 400],
    [event({ ...metric, page: '/grades' }), 400]
  ]) {
    await assert.rejects(() => metrics(request), { statusCode })
  }
  assert.equal(log.mock.callCount(), 0)
})

test('disabled receiver neither reads nor logs the payload', async (t) => {
  const log = t.mock.method(console, 'info', () => {})
  const request = event('not-json', {}, { public: { rankupMetricsEnabled: false } })
  await metrics(request)
  assert.equal(request.status, 204)
  assert.equal(request.request.bodyUsed, false)
  assert.equal(log.mock.callCount(), 0)
})

test('crawler endpoints use the configured origin, not the request Host', () => {
  const request = event({}, { host: 'attacker.example' })
  const xml = sitemap(request)
  assert.equal(request.headers.get('content-type'), 'application/xml; charset=utf-8')
  assert.equal((xml.match(/<loc>/g) || []).length, 9)
  assert.ok(xml.includes(origin + '/docs/getting-started'))
  assert.doesNotMatch(xml, /attacker|localhost|\/blog|\/account/)
  assert.equal(robots(request), `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${origin}/sitemap.xml\n`)
  assert.throws(() => sitemap(event({}, {}, { public: { siteUrl: '' }, rankupAppOrigin: '' })), { statusCode: 503 })
})
