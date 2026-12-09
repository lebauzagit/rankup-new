import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('Profile has no invitation form and the general invite still has an admin entry point', () => {
  assert.doesNotMatch(read('app/pages/account.vue'), /AccountAdminInvitation|canInvite/)
  assert.match(read('app/pages/account-invitations.vue'), /general-only/)
  const access = read('shared/utils/dashboard-home.ts').split('case \'reviewer\':')
  assert.match(access[0], /'\/account-invitations'/)
  assert.doesNotMatch(access[1], /'\/account-invitations'/)
})

test('Reviewer management uses a school-scoped invitation tab and explicit access removal', () => {
  const view = read('app/features/reviewer-management/views/ReviewerDirectoryView.vue')
  assert.match(view, /Invitaciones pendientes/)
  assert.match(view, /Retirar acceso a la escuela/)
  assert.match(read('app/features/reviewer-management/views/PendingReviewerInvitations.vue'), /Cancelar invitación/)
})
