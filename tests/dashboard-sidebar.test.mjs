import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const layout = readFileSync(new URL('../app/layouts/dashboard.vue', import.meta.url), 'utf8')

test('uses the top bar height and a full-width divider on the sidebar header', () => {
  assert.doesNotMatch(layout, /DashboardSearch/)
  assert.match(layout, /<UDashboardSidebar\b[^>]*:ui="\{ header: 'h-\(--ui-header-height\) border-b border-default' \}"/)
  assert.match(layout, /aria-label="RankUp, Inicio"[\s\S]*?<UNavigationMenu\b/)
  assert.doesNotMatch(layout, /<USeparator\b/)
})

test('shows catalog setup before classroom management and ranking publication', () => {
  const menu = layout.split('const sections =')[1].split('].filter')[0]
  const paths = [...menu.matchAll(/to: '([^']+)'/g)].map(match => match[1])
  assert.deepEqual(paths.filter(path => !['/enrollment', '/grades', '/ranking'].includes(path)), [
    '/dashboard', '/territorial-catalog', '/catalog', '/classrooms', '/reviewers', '/account-invitations', '/school-rankings', '/municipal-ranking'
  ])
  assert.deepEqual(paths.filter(path => ['/dashboard', '/enrollment', '/grades', '/ranking'].includes(path)), [
    '/dashboard', '/enrollment', '/grades', '/ranking'
  ])
})
