import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { readNuxtConfig } from './helpers/nuxt-config.mjs'

test('authenticated pages are neither prerendered nor cached', () => {
  const pages = new URL('../app/pages/', import.meta.url)
  const rules = readNuxtConfig().routeRules
  const protectedPages = globSync('**/*.vue', { cwd: fileURLToPath(pages) })
    .map(file => file.replaceAll('\\', '/'))
    .filter(file => /middleware:\s*['"]auth['"]/.test(readFileSync(new URL(file, pages), 'utf8')))

  assert.ok(protectedPages.length > 0)
  for (const file of protectedPages) {
    const route = ('/' + file.replace(/\.vue$/, '')).replace(/\/index$/, '') || '/'
    const singleSegmentRule = route.replace(/\[[^/\]]+\]/g, '*')
    const rule = rules[route] ?? rules[singleSegmentRule]
    assert.equal(rule?.prerender, false, route + ' must not be prerendered')
    assert.equal(rule?.headers?.['cache-control'], 'private, no-store', route + ' must not be cached')
    assert.equal(rule?.headers?.['x-robots-tag'], 'noindex', route + ' must not be indexed')
  }
})
