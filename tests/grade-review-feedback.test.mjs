import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveGradeReview } from '../shared/utils/grade-review-feedback.ts'

test('successful certification and return use a success toast and remove the resolved note', async () => {
  const submit = async () => ({ ok: true })
  for (const [status, title] of [
    ['certified', 'Nota certificada.'],
    ['returned', 'Nota devuelta para corregir.']
  ]) {
    assert.deepEqual(await resolveGradeReview(status, submit), {
      remove: true, toast: { color: 'success', title }
    })
  }
})

test('a transient failure keeps the note pending and offers retry in the toast', async () => {
  const result = await resolveGradeReview('certified', async () => {
    throw { statusCode: 503 }
  })
  assert.deepEqual(result, {
    remove: false,
    toast: { color: 'error', title: 'No se pudo guardar la decisión. Intenta nuevamente.' }
  })
})

test('an already resolved note leaves the stale queue without announcing success', async () => {
  const result = await resolveGradeReview('returned', async () => {
    throw { status: 404 }
  })
  assert.deepEqual(result, {
    remove: true,
    toast: { color: 'error', title: 'La solicitud ya no está disponible para revisión.' }
  })
})
