import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('the two review queues share reviewer-only navigation without changing student pages', () => {
  const grades = read('app/pages/grades.vue')
  const enrollment = read('app/features/enrollment/views/EnrollmentView.vue')
  assert.match(grades, /<GradeReviewQueue v-if="data\?\.isReviewer"/)
  assert.match(enrollment, /data\.canReview \? reviewerWorkspaceTabs/)
  assert.match(enrollment, /v-if="!data\.canReview"/)
})

test('the grade queue has a student list, bounded detail navigation and single-grade decisions', () => {
  const view = read('app/features/reviewer-workspace/views/GradeReviewQueue.vue')
  assert.match(view, /<CustomBreadcrumb/)
  assert.match(view, /adjacentListItems/)
  assert.match(view, /<CustomTable[\s\S]*?:data="groups"/)
  assert.match(view, /<CustomTable[\s\S]*?:data="group.items"/)
  assert.match(view, /'certified' \| 'returned'/)
  assert.match(view, /removed\.value\.add\(item\.id\)/)
  assert.doesNotMatch(view, /exportColumns|export-columns/)
})
