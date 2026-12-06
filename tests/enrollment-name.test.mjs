import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readAccountDisplayName, studentNameInput, suggestStudentName } from '../server/utils/rankup-student-name.ts'

test('prefers the editable account display name and trims it', () => {
  assert.equal(suggestStudentName({ display_name: '  Ana María Pérez  ', full_name: 'Otra persona' }), 'Ana María Pérez')
})

test('uses OAuth fallbacks and ignores invalid profile values', () => {
  assert.equal(suggestStudentName({ display_name: '  ', full_name: 'Ana Pérez' }), 'Ana Pérez')
  assert.equal(suggestStudentName({ display_name: 'ana@example.test', full_name: true, name: 'Ana Pérez' }), 'Ana Pérez')
  assert.equal(suggestStudentName({ display_name: 'Ana\nPérez', name: 'Ana Pérez' }), 'Ana Pérez')
})

test('leaves the field blank without a usable name', () => {
  assert.equal(suggestStudentName({ email: 'ana@example.test', preferred_username: 'ana' }), '')
  assert.equal(suggestStudentName({ name: 'a'.repeat(121) }), '')
  assert.equal(suggestStudentName({}), '')
})

test('validates confirmed names without rejecting international names', () => {
  assert.equal(studentNameInput.parse('  李 小明  '), '李 小明')
  assert.equal(studentNameInput.safeParse('Ana\u202e Pérez').success, false)
})

test('does not expose the email as a display name for the account menu', () => {
  assert.equal(readAccountDisplayName({ display_name: 'persona@example.test', name: ' Ana Pérez ' }), 'Ana Pérez')
  assert.equal(readAccountDisplayName({ email: 'persona@example.test', display_name: 'persona@example.test' }), null)
})
