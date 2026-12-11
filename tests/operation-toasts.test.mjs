import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const appFile = name => readFileSync(new URL('../app/' + name, import.meta.url), 'utf8')

test('uses toasts instead of inline banners for administration actions', () => {
  for (const name of ['catalog', 'classrooms', 'municipal-ranking', 'ranking', 'school-rankings', 'territorial-catalog']) {
    const featureViews = { 'ranking': 'features/ranking/views/OfficialRankingView.vue', 'school-rankings': 'features/ranking/views/SchoolRankingsView.vue' }
    const page = appFile(featureViews[name] ?? 'pages/' + name + '.vue')
    assert.match(page, /useToast\(\)/, name)
    assert.equal(/<UAlert\b[^>]*\bv-if="(?:feedback|success|notice|failure|previewError)"/.test(page), false, name)
  }
})

test('uses toasts for authentication results while keeping form validation', () => {
  for (const name of ['login', 'signup', 'forgot-password', 'reset-password', 'auth/invite']) {
    const page = appFile('pages/' + name + '.vue')
    assert.match(page, /useToast\(\)/, name)
    assert.equal(page.includes('#validation'), false, name)
    assert.match(page, /:schema=/, name)
  }
  const google = appFile('components/auth/GoogleButton.vue')
  assert.match(google, /useToast\(\)/)
  assert.equal(google.includes('<UAlert'), false)
})
