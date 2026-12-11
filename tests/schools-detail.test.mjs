import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { adjacentListItems } from '../shared/utils/list-navigation.ts'
import { schoolPath } from '../app/features/territorial-catalog/utils/school-navigation.ts'
import { readNuxtConfig } from './helpers/nuxt-config.mjs'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('school navigation follows the filtered list across pages and has boundaries', () => {
  const filtered = Array.from({ length: 12 }, (_, i) => String(i + 1))
  const available = new Set([...filtered.filter(id => id !== '3'), 'outside-filter'])
  assert.deepEqual(adjacentListItems(filtered, '10', available), { previous: '9', next: '11' })
  assert.deepEqual(adjacentListItems(filtered, '2', available), { previous: '1', next: '4' })
  assert.deepEqual(adjacentListItems(filtered, '1', available), { previous: undefined, next: '2' })
  assert.deepEqual(adjacentListItems(filtered, '12', available), { previous: '11', next: undefined })
  assert.deepEqual(adjacentListItems(filtered, 'outside-filter', available), { previous: undefined, next: undefined })
  assert.equal(schoolPath('a/b'), '/territorial-catalog/escuelas/a%2Fb')
})

test('schools use the shared detail pattern and keep edit and delete as explicit dialogs', () => {
  const detail = read('app/features/territorial-catalog/views/SchoolDetail.vue')
  const list = read('app/features/territorial-catalog/views/TerritorialCatalogView.vue')
  assert.match(read('app/pages/territorial-catalog/escuelas/[id].vue'), /middleware: 'auth'/)
  const rule = readNuxtConfig().routeRules['/territorial-catalog/escuelas/*']
  assert.equal(rule.prerender, false)
  assert.equal(rule.headers['cache-control'], 'private, no-store')
  assert.equal(rule.headers['x-robots-tag'], 'noindex')
  assert.match(list, /v-model:view-context="schoolContext"/)
  assert.match(list, /:on-row-select="openSchool"/)
  assert.match(detail, /<CustomBreadcrumb[^>]*:previous-to=[^>]*:next-to=/)
  assert.match(detail, /<CustomTabs[^>]*dashboard-aligned/)
  assert.match(detail, /to="#rankup-dashboard-page-actions"/)
  assert.match(detail, /props\.catalog/)
  assert.match(detail, /in_use === false/)
  assert.match(detail, /confirmed: true/)
  assert.doesNotMatch(list, /SchoolDetailsModal/)
})
