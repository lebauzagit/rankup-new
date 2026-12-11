import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = path => readFileSync(new URL('../app/' + path, import.meta.url), 'utf8')

test('ranking routes are thin and keep the authenticated dashboard and shared layout', () => {
  for (const [page, view] of Object.entries({ 'ranking': 'OfficialRankingView', 'municipal-ranking': 'MunicipalRankingView', 'school-rankings': 'SchoolRankingView' })) {
    const route = read('pages/' + page + '.vue')
    const layout = read('features/ranking/views/' + view + '.vue')
    assert.match(route, /middleware: 'auth'/)
    assert.match(route, new RegExp('<' + view + ' />'))
    assert.match(layout, /<CustomTabs/)
    assert.match(layout, /dashboard-aligned/)
    assert.match(layout, /<CustomTable/)
    assert.doesNotMatch(route + layout, /\$fetch\(/)
  }
  assert.match(read('pages/ranking.vue'), /robots: 'noindex'/)
})

test('school ranking drafts open in a modal and publication still requires affirmative consent', () => {
  const view = read('features/ranking/views/SchoolRankingView.vue')
  assert.match(view, /<UModal\s+v-model:open="createOpen"/)
  assert.match(view, /<UModal\s+v-model:open="previewOpen"/)
  assert.match(view, /item.eligible < item.minimum \|\| !confirmed.value/)
  assert.match(view, /eligible: item.eligible, confirmed: true/)
  assert.doesNotMatch(view, /export-columns/)
})

test('municipal ranking opens the query panel without requiring a tab click', () => {
  const view = read('features/ranking/views/MunicipalRankingView.vue')
  assert.match(view, /<CustomTabs\s+default-value="consulta"/)
})
