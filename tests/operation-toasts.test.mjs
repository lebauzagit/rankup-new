import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const appFile = name => readFileSync(new URL('../app/' + name, import.meta.url), 'utf8')

test('uses toasts instead of inline banners for administration actions', () => {
  for (const name of ['MunicipalRankingView', 'OfficialRankingView', 'SchoolRankingView']) {
    const page = appFile('features/ranking/views/' + name + '.vue')
    assert.match(page, /useToast\(\)/, name)
    assert.equal(/<UAlert\b[^>]*\bv-if="(?:feedback|success|notice|failure|previewError)"/.test(page), false, name)
  }
})

test('academic plan operations show success and failure through the feature toasts', () => {
  const editor = appFile('features/academic-plans/composables/useAcademicPlanEditor.ts')
  const view = appFile('features/academic-plans/views/AcademicPlansView.vue')
  assert.match(editor, /useToast\(\)/)
  assert.match(editor, /toast\.add\([^]*?color: 'success'/)
  assert.match(editor, /toast\.add\([^]*?color: 'error'/)
  assert.doesNotMatch(view, /<UAlert\b[^>]*\bv-if="(?:feedback|success|notice|failure|previewError)"/)
})

test('classroom operations show feedback through toasts after the feature split', () => {
  const list = appFile('features/classrooms/views/ClassroomsList.vue')
  const detail = appFile('features/classrooms/views/ClassroomDetail.vue')
  const create = appFile('features/classrooms/composables/useCreateClassroom.ts')
  assert.match(list, /useCreateClassroom\(data\)/)
  for (const source of [create, detail]) {
    assert.match(source, /useToast\(\)/)
    assert.match(source, /toast\.add\([^]*?color: 'success'/)
    assert.match(source, /toast\.add\([^]*?color: 'error'/)
  }
  for (const view of [list, detail]) {
    assert.doesNotMatch(view, /<UAlert\b[^>]*\bv-if="(?:feedback|success|notice|failure|previewError)"/)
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

test('territorial catalog actions keep success and failure feedback in feature toasts', () => {
  const view = appFile('features/territorial-catalog/views/TerritorialCatalogView.vue')
  const actions = appFile('features/territorial-catalog/composables/useTerritorialActions.ts')
  assert.match(view, /useTerritorialActions\(props.catalog\)/)
  assert.match(actions, /useToast\(\)/)
  assert.match(actions, /toast\.add\([^]*?color: 'success'/)
  assert.match(actions, /toast\.add\([^]*?color: 'error'/)
})
