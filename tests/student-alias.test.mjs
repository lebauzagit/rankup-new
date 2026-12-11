import assert from 'node:assert/strict'
import { test } from 'node:test'
import { studentAliasSchema } from '../shared/types/student-alias.ts'

test('accepts a recognizable Unicode alias without changing a display name or opt-in', () => {
  assert.deepEqual(studentAliasSchema.parse({ alias: '  Águila Azul_7  ' }), { alias: 'Águila Azul_7' })
  for (const alias of ['', 'ab', 'x'.repeat(41), '<script>', 'a\nb', '😀alumno', '.alumno']) {
    assert.equal(studentAliasSchema.safeParse({ alias }).success, false, alias)
  }
  assert.equal(studentAliasSchema.safeParse({ alias: 'Luna', optedIn: true }).success, false)
  assert.equal(studentAliasSchema.safeParse({ alias: 'Luna', studentId: 'another-user' }).success, false)
})
