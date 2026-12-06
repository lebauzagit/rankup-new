import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { invitationToken, isLegacyInvite, inviteCredentials } from '../shared/utils/invitation.ts'

test('accepts only an explicit one-time invitation hash', () => {
  const token = 'a'.repeat(56)
  assert.equal(invitationToken('#token_hash=' + token), token)
  assert.equal(invitationToken('#token_hash=' + token + '&token_hash=' + token), null)
  assert.equal(invitationToken('#access_token=fake&refresh_token=fake&type=invite'), null)
  assert.equal(inviteCredentials.safeParse({ tokenHash: token, password: 'short' }).success, false)
  assert.equal(inviteCredentials.safeParse({ tokenHash: token, password: 'local-example-123' }).success, true)
})

test('guides old invitation URLs without importing their sessions', () => {
  assert.equal(isLegacyInvite('#type=invite&access_token=fake'), true)
  assert.equal(isLegacyInvite('#type=recovery&access_token=fake'), false)
  assert.equal(isLegacyInvite('#section'), false)
})

test('email points directly to activation without issuing a browser session', () => {
  const template = readFileSync(new URL('../supabase/templates/invite.html', import.meta.url), 'utf8')
  assert.ok(template.includes('{{ .SiteURL }}/auth/invite#token_hash={{ .TokenHash }}'))
  assert.ok(!template.includes('.ConfirmationURL'))
})
