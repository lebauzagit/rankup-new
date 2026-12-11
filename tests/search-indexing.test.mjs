import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import { routeRobots, privatePageRule } from '../shared/utils/search-indexing.ts'
import { siteOrigin } from '../shared/utils/public-site.ts'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('dashboard, auth layouts and auth middleware are nonindexable; public routes reset the policy', () => {
  for (const meta of [{ layout: 'dashboard' }, { layout: 'auth' }, { middleware: 'auth' }, { middleware: ['other', 'auth'] }]) {
    assert.equal(routeRobots(meta), 'noindex')
  }
  for (const meta of [{}, { layout: 'docs' }, { layout: 'default' }, { middleware: ['other'] }]) {
    assert.equal(routeRobots(meta), undefined)
  }
  assert.match(read('app/app.vue'), /robots:.*routeRobots\(route\.meta\)/)
})

test('every existing authenticated route has noindex HTTP protection and retains no-store', () => {
  // Evaluate the actual config data without bootstrapping Nuxt or reading .env.
  const source = read('nuxt.config.ts').replace(/^import .*$/gm, '').replace('export default defineNuxtConfig', 'globalThis.config = defineNuxtConfig')
  const context = { siteOrigin, privatePageRule, process: { env: { NODE_ENV: 'production' } }, defineNuxtConfig: config => config }
  runInNewContext(source, context)
  const rules = context.config.routeRules
  let count = 0
  for (const file of readdirSync(new URL('../app/pages/', import.meta.url), { recursive: true }).filter(file => file.endsWith('.vue'))) {
    const source = read('app/pages/' + file)
    if (!/middleware:\s*'auth'/.test(source)) continue
    count++
    const layout = source.match(/layout:\s*'([^']+)'/)?.[1]
    assert.equal(routeRobots({ layout, middleware: 'auth' }), 'noindex', file)
    const pattern = '/' + file.replaceAll('\\', '/').replace(/\.vue$/, '').replace(/\/index$/, '').replace(/\[[^\]]+\]/g, '*')
    const rule = rules[pattern]
    assert.equal(rule?.headers?.['x-robots-tag'], 'noindex', pattern)
    assert.equal(rule?.headers?.['cache-control'], 'private, no-store', pattern)
    assert.equal(rule?.prerender, false, pattern)
  }
  assert.ok(count >= 17, 'all protected pages were inspected')
  assert.equal(rules['/reset-password'].headers['referrer-policy'], 'no-referrer')
  assert.equal(rules['/auth/invite'].headers['referrer-policy'], 'no-referrer')
  for (const path of ['/', '/about', '/docs/getting-started']) {
    assert.equal(rules[path]?.headers?.['x-robots-tag'], undefined)
  }
})
