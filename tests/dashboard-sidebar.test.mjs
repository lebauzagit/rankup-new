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
