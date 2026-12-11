import assert from 'node:assert/strict'
import test from 'node:test'
import { siteMetric, createMetricsQuota } from '../shared/metrics.ts'
import { summarizeMetrics } from '../scripts/site-metrics-report.mjs'

const pageview = { type: 'pageview', page: '/', device: 'mobile' }
const vital = { type: 'vital', page: '/about', device: 'desktop', name: 'LCP', value: 1200, id: 'v6-123-456' }

test('accepts only anonymous public page views and supported vitals', () => {
  assert.deepEqual(siteMetric.parse(pageview), pageview)
  assert.deepEqual(siteMetric.parse(vital), vital)
  for (const name of ['LCP', 'INP', 'CLS']) assert.equal(siteMetric.safeParse({ ...vital, name, value: 0 }).success, true)
})

test('rejects private paths, queries, personal fields and invalid metric values', () => {
  for (const page of ['/account', '/grades', '/classrooms/123', '/?email=student@example.com', '/auth/invite?token=secret', '/blog', '/docs/getting-started/unknown']) {
    assert.equal(siteMetric.safeParse({ ...pageview, page }).success, false, page)
  }
  for (const extra of [{ email: 'student@example.com' }, { score: 100 }, { referrer: 'https://example.com' }, { userId: '123' }]) {
    assert.equal(siteMetric.safeParse({ ...pageview, ...extra }).success, false)
  }
  for (const value of [-1, Infinity, NaN, '100', 3600001]) assert.equal(siteMetric.safeParse({ ...vital, value }).success, false)
  assert.equal(siteMetric.safeParse({ ...vital, name: 'FID' }).success, false)
  assert.equal(siteMetric.safeParse({ ...vital, id: 'student@example.com' }).success, false)
})

test('ingestion quota uses bounded memory and resets at the window boundary', () => {
  const accept = createMetricsQuota(2, 1000)
  assert.equal(accept(1000), true)
  assert.equal(accept(1001), true)
  assert.equal(accept(1999), false)
  assert.equal(accept(2000), true)
})

test('report separates viewport groups and deduplicates revised vital measurements', () => {
  const event = metric => ({ source: 'rankup-metrics', at: '2026-12-11T12:00:00Z', ...metric })
  const report = summarizeMetrics([
    event(pageview), event(pageview), event({ ...pageview, device: 'desktop' }),
    ...[100, 200, 300, 400].map((value, i) => event({ ...vital, value, id: 'v6-' + i })),
    event({ ...vital, value: 500, id: 'v6-3' }),
    event({ ...vital, device: 'mobile', value: 900 }),
    event({ ...pageview, email: 'private@example.com' }),
    { ...event(pageview), source: 'other' }, 'not an event'
  ])
  assert.deepEqual(report.pageviews, { '/ mobile': 2, '/ desktop': 1 })
  assert.deepEqual(report.vitals['/about desktop LCP'], { samples: 4, p75: 300 })
  assert.deepEqual(report.vitals['/about mobile LCP'], { samples: 1, p75: 900 })
})
