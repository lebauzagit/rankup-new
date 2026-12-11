import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { readNuxtConfig } from './helpers/nuxt-config.mjs'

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

test('Destructive actions are reachable only from their details, not from table cells', () => {
  const invitation = read('app/features/reviewer-management/views/PendingReviewerInvitations.vue')
  const directory = read('app/features/reviewer-management/views/ReviewerDirectoryView.vue')
  assert.doesNotMatch(invitation, /#actions-cell|id: 'actions'/)
  assert.match(invitation, /<NuxtLink[\s\S]*:to="detailPath\(row\.original\.id\)"/)
  assert.match(invitation, /<ClientOnly v-if="invitationId && target && !error">[\s\S]*to="#rankup-dashboard-page-actions"[\s\S]*aria-label="Cancelar invitación"/)
  assert.match(directory, /<ClientOnly v-if="reviewerId && current && selectedSchool">[\s\S]*to="#rankup-dashboard-page-actions"[\s\S]*aria-label="Retirar acceso a la escuela"/)
  const rule = readNuxtConfig().routeRules['/reviewers/invitations/*']
  assert.equal(rule.prerender, false)
  assert.equal(rule.headers['cache-control'], 'private, no-store')
  assert.equal(rule.headers['x-robots-tag'], 'noindex')
})
