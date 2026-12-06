import assert from 'node:assert/strict'
import { test } from 'node:test'
import { avatarType, changePasswordInput } from '../shared/utils/account-settings.ts'

test('requires the current password and a different password of at least 12 characters', () => {
  assert.equal(changePasswordInput.safeParse({ currentPassword: 'old', newPassword: 'new-password-123' }).success, true)
  assert.equal(changePasswordInput.safeParse({ newPassword: 'new-password-123' }).success, false)
  assert.equal(changePasswordInput.safeParse({ currentPassword: 'old', newPassword: 'short' }).success, false)
  assert.equal(changePasswordInput.safeParse({ currentPassword: 'old-password-123', newPassword: 'old-password-123' }).success, false)
})

test('allows only the supported image signatures, never SVG or HTML', () => {
  assert.equal(avatarType(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10])), 'image/png')
  assert.equal(avatarType(Uint8Array.from([255, 216, 255])), 'image/jpeg')
  assert.equal(avatarType(Buffer.from('RIFF0000WEBP')), 'image/webp')
  assert.equal(avatarType(Buffer.from('<svg/>')), null)
})
