import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { homeAccessPaths } from '../shared/utils/dashboard-home.ts'
import { dashboardModules, activeDashboardModule } from '../shared/utils/dashboard-modules.ts'

test('groups every existing sidebar destination once without adding access', () => {
  for (const role of [undefined, 'unassigned', 'student', 'reviewer', 'admin']) {
    const modules = dashboardModules(role)
    const paths = modules.flatMap(module => module.links.map(link => link.to))
    assert.deepEqual([...paths].sort(), [...homeAccessPaths(role)].sort())
    assert.ok(modules.every(module => module.links.length > 0))
    assert.equal(new Set(paths).size, paths.length)
  }
  assert.deepEqual(dashboardModules('unassigned').map(module => module.id), ['home'])
  assert.deepEqual(dashboardModules('student').map(module => module.id), ['home', 'learning', 'rankings'])
  assert.deepEqual(dashboardModules('reviewer').map(module => module.id), ['home', 'review'])
  assert.deepEqual(dashboardModules('admin').map(module => module.id), ['home', 'management', 'school-network', 'rankings'])
})

test('selects the module from the current route, including direct links and forward/back', () => {
  const admin = dashboardModules('admin')
  assert.equal(activeDashboardModule(admin, '/classrooms')?.id, 'management')
  assert.equal(activeDashboardModule(admin, '/municipal-ranking')?.id, 'rankings')
  assert.equal(activeDashboardModule(admin, '/account')?.id, 'home')
  const reviewer = dashboardModules('reviewer')
  assert.equal(activeDashboardModule(reviewer, '/grades')?.links[1]?.label, 'Certificar notas')
  assert.equal(activeDashboardModule(reviewer, '/catalog')?.id, 'home')
})

test('places the module selector above navigation and shares the profile tabs height', () => {
  const layout = readFileSync(new URL('../app/layouts/dashboard.vue', import.meta.url), 'utf8')
  const selector = readFileSync(new URL('../app/components/DashboardModuleSelector.vue', import.meta.url), 'utf8')
  const account = readFileSync(new URL('../app/pages/account.vue', import.meta.url), 'utf8')
  assert.match(layout, /aria-label="RankUp, Inicio"[\s\S]*?<DashboardModuleSelector\b[\s\S]*?<UNavigationMenu\b/)
  assert.ok(selector.includes('h-(--rankup-module-row-height)'))
  assert.ok(account.includes('min-h-(--rankup-module-row-height)'))
})
