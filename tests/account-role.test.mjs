import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as settings from '../shared/utils/account-settings.ts'

test('labels the assigned RankUp role rather than the generic signed-in role', () => {
  assert.deepEqual(settings.profileRoleLabels('student', false), ['Alumno'])
  assert.deepEqual(settings.profileRoleLabels('reviewer', false), ['Supervisor'])
  assert.deepEqual(settings.profileRoleLabels(null, true), ['Administrador'])
  assert.deepEqual(settings.profileRoleLabels('reviewer', true), ['Administrador', 'Supervisor'])
  assert.deepEqual(settings.profileRoleLabels(null, false), [])
  assert.deepEqual(settings.profileRoleLabels('authenticated', false), [])
})
