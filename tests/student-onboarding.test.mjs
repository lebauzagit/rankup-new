import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('Student home guides new and pending students without hiding active metrics', () => {
  const home = read('app/pages/dashboard.vue')
  assert.match(home, /data\.role === 'student' && !data\.active/)
  assert.match(home, /Antes de empezar/)
  assert.match(home, /data\.pendingEnrollment \? 'Ver mi solicitud' : 'Ir a Mi aula'/)
  assert.doesNotMatch(home, /Ir a matr.cula/)
  assert.match(home, /summary\.role === 'student' && summary\.active/)
  assert.match(home, /Progreso de certificaci.n/)
})

test('Mi aula links directly to the pending request and keeps valid requests for other courses', () => {
  const view = read('app/features/enrollment/views/EnrollmentView.vue')
  const state = read('app/features/enrollment/composables/useEnrollment.ts')
  assert.match(view, /v-if="latestPendingRequest"[\s\S]*:to="enrollmentDetail\(latestPendingRequest\.id\)"[\s\S]*label="Ver mi solicitud"/)
  assert.match(view, /v-if="canOpenRequest"[\s\S]*<|<EnrollmentRequestModal\s+v-if="canOpenRequest"/)
  assert.match(state, /!own\.some\(item => item\.status === 'pending' && sameScope\(item\.period_key, classroom\.period_key\)\)/)
})
