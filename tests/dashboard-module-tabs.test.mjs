import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { dashboardTabPanels, activeDashboardTabPanel } from '../shared/utils/dashboard-modules.ts'

test('exposes one tab panel per administration module, even with one view', () => {
  const panels = dashboardTabPanels('admin')
  assert.deepEqual(panels.map(panel => [panel.id, panel.tabs.map(tab => tab.value)]), [
    ['home', ['/dashboard']],
    ['management', ['/catalog', '/classrooms', '/reviewers', '/account-invitations']],
    ['school-network', ['/territorial-catalog']],
    ['rankings', ['/school-rankings', '/municipal-ranking']]
  ])
  assert.equal(activeDashboardTabPanel(panels, '/classrooms/')?.value, '/classrooms')
  assert.equal(activeDashboardTabPanel(panels, '/municipal-ranking')?.id, 'rankings')
  assert.equal(activeDashboardTabPanel(panels, '/dashboard')?.id, 'home')
  assert.equal(activeDashboardTabPanel(panels, '/territorial-catalog')?.id, 'school-network')
  for (const path of ['/ranking', '/grades', '/catalog-other']) {
    assert.equal(activeDashboardTabPanel(panels, path), undefined)
  }
})

test('keeps the learner tabs and does not add tabs to other roles', () => {
  const panels = dashboardTabPanels('student')
  assert.deepEqual(panels.map(panel => [panel.id, panel.tabs.map(tab => tab.value)]), [
    ['learning', ['/enrollment', '/grades']]
  ])
  assert.equal(activeDashboardTabPanel(panels, '/grades/')?.value, '/grades')
  assert.equal(activeDashboardTabPanel(panels, '/catalog'), undefined)
  assert.equal(activeDashboardTabPanel(panels, '/dashboard'), undefined)
  assert.equal(activeDashboardTabPanel(panels, '/territorial-catalog'), undefined)
  for (const role of ['reviewer', 'unassigned', undefined]) {
    assert.deepEqual(dashboardTabPanels(role), [])
  }
})

test('renders only the current page in the shared panel and uses URL navigation', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const layout = read('../app/layouts/dashboard.vue')
  const tabs = read('../app/components/DashboardModuleTabs.vue')
  assert.match(layout, /<DashboardModuleTabs\s+v-if="tabPanel"\s+:active-tab="tabPanel.value"\s+:tabs="tabPanel.tabs"\s*>\s*<slot \/>/)
  assert.match(tabs, /v-if="item.value === activeTab"/)
  assert.match(tabs, /await navigateTo\(value\)/)
})
