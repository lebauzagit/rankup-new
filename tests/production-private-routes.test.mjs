import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

test('authenticated pages are neither prerendered nor cached', () => {
  const pages = new URL('../app/pages/', import.meta.url)
  const config = readFileSync(new URL('../nuxt.config.ts', import.meta.url), 'utf8')
  const rules = new Map([...config.matchAll(/^\s*'([^']+)': \{([^\r\n]*)\}/gm)]
    .map(([, route, rule]) => [route, rule]))
  const protectedPages = globSync('**/*.vue', { cwd: fileURLToPath(pages) })
    .map(file => file.replaceAll('\\', '/'))
    .filter(file => /middleware:\s*['"]auth['"]/.test(readFileSync(new URL(file, pages), 'utf8')))

  assert.ok(protectedPages.length > 0)
  for (const file of protectedPages) {
    const route = ('/' + file.replace(/\.vue$/, '')).replace(/\/index$/, '') || '/'
    const singleSegmentRule = route.replace(/\[[^/\]]+\]/g, '*')
    const rule = rules.get(route) ?? rules.get(singleSegmentRule) ?? ''
    assert.match(rule, /\bprerender:\s*false\b/, route + ' must not be prerendered')
    assert.match(rule, /'cache-control':\s*'private, no-store'/, route + ' must not be cached')
  }
})
