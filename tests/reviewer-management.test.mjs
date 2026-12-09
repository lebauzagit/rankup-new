import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const route = 'app/pages/reviewers'
const feature = 'app/features/reviewer-management'

test('reviewer management stays behind authentication and uses shared master-detail UI', () => {
  for (const path of ['index.vue', '[id].vue']) {
    const page = read(route + '/' + path)
    assert.ok(page.includes('middleware: \'auth\''))
    assert.ok(page.includes('ReviewerDirectoryView'))
  }
  const view = read(feature + '/views/ReviewerDirectoryView.vue')
  for (const component of ['CustomTabs', 'CustomTable', 'CustomBreadcrumb', 'UModal', 'AdminInvitation']) {
    assert.ok(view.includes('<' + component))
  }
  assert.match(view, /adjacentListItems/)
  assert.match(view, /reviewer-only/)
  assert.doesNotMatch(view, /export-columns|exportColumns/)
  const access = read('shared/utils/dashboard-home.ts').split('case \'reviewer\':')
  assert.match(access[0], /'\/reviewers'/)
  assert.doesNotMatch(access[1], /'\/reviewers'/)
})

test('switching schools uses independent directory entries and rejects stale school responses', () => {
  const repo = read(feature + '/repositories/directory.ts')
  assert.match(repo, /computed\(\(\) => 'rankup-reviewer-directory:' \+ \(schoolId.value/)
  assert.match(repo, /useAsyncData\(key/)
  const view = read(feature + '/views/ReviewerDirectoryView.vue')
  assert.match(view, /data.value\?\.schoolId === schoolId.value/)
})
