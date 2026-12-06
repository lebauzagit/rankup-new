import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const layout = readFileSync(new URL('../app/layouts/dashboard.vue', import.meta.url), 'utf8')

test('separates the sidebar brand from navigation without a search launcher or dialog', () => {
  assert.doesNotMatch(layout, /DashboardSearch/)
  assert.match(layout, /aria-label="RankUp, Inicio"[\s\S]*?<USeparator\b[\s\S]*?<UNavigationMenu\b/)
})
