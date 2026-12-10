import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = path => readFileSync(new URL('../app/' + path, import.meta.url), 'utf8')

test('enrollment uses the authenticated route and private master-detail view', () => {
  const page = read('pages/enrollment.vue')
  const view = read('features/enrollment/views/EnrollmentView.vue')
  assert.match(page, /middleware: 'auth'/)
  assert.match(page, /robots: 'noindex'/)
  assert.match(page, /<EnrollmentView/)
  assert.match(view, /<CustomTabs/)
  assert.match(view, /<CustomTable/)
  assert.match(view, /<CustomBreadcrumb/)
  assert.match(view, /rows.value.find\(row => row.id === requestId.value\)/)
  assert.match(view, /data.value\?\.canReview \? reviewQueue.value : data.value\?\.own/)
  assert.doesNotMatch(view, /export-columns/)
})

test('classroom request actions fit within narrow tab headers', () => {
  const view = read('features/enrollment/views/EnrollmentView.vue')
  const tabs = read('components/CustomTabs.vue')
  assert.match(view, /<CustomTabs[^>]+responsive-actions/)
  assert.match(tabs, /props\.responsiveActions && slots\.actions && 'w-full max-w-full flex-wrap gap-y-1'/)
  assert.match(tabs, /responsiveActions \? 'min-w-0 max-w-full flex-wrap justify-end/)
})

test('student request and reviewer confirmation retain separate guarded operations', () => {
  const view = read('features/enrollment/views/EnrollmentView.vue')
  const modal = read('features/enrollment/components/EnrollmentRequestModal.vue')
  const flow = read('features/enrollment/composables/useEnrollment.ts')
  assert.match(view, /v-if="!data.canReview"\s+#actions/)
  assert.match(view, /data.canReview && item.status === 'pending'/)
  assert.match(modal, /!props.pendingLink/)
  assert.match(flow, /confirmTransfer: transfer && decision === 'approved'/)
  assert.match(flow, /resolvedIds.value.add\(body.enrollmentId\)/)
  assert.match(flow, /toast.add/)
})
