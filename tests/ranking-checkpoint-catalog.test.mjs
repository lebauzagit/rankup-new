import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog, checkpointAction } from '../shared/features/ranking/checkpoints.ts'

const periodId = '186f75a2-3dbb-4de7-9e08-123456789abc'
const cut = {
  id: '88b072bf-8e67-44d2-8c54-123456789abc',
  period_id: periodId,
  grade: '7',
  course: 'curso-2090-2091',
  mode: 'period',
  label: 'Sistemáticas de septiembre',
  starts: '2090-09-01',
  ends: '2090-09-30',
  minimum: 3,
  subjects: ['Matemática', 'Español', 'Historia'],
  definitive: false,
  created_at: '2026-12-12T03:10:00+00:00'
}

test('el catálogo lista cortes guardados sin exponer campos internos', () => {
  const response = catalog.parse({
    periods: [{ id: periodId, grade: cut.grade, course: cut.course, label: cut.label,
      subjects: cut.subjects, opens: cut.starts, sequence: 1 }],
    cuts: [cut]
  })
  const { period_id: periodIdFromDb, created_at: createdAt, ...publicCut } = cut
  assert.equal(response.periods[0].id, periodIdFromDb)
  assert.ok(createdAt)
  assert.deepEqual(response.cuts, [publicCut])
})

test('el catálogo mantiene la validación de campos requeridos', () => {
  assert.deepEqual(catalog.parse({ periods: [], cuts: [] }), { periods: [], cuts: [] })
  assert.equal(catalog.safeParse({ periods: [], cuts: [{ ...cut, starts: '2090-09-31' }] }).success, false)
  assert.equal(catalog.safeParse({ periods: [], cuts: [{ ...cut, definitive: undefined }] }).success, false)
})

test('programar un corte sigue rechazando campos desconocidos en la solicitud', () => {
  const data = {
    period: periodId,
    mode: cut.mode,
    label: cut.label,
    starts: cut.starts,
    ends: cut.ends,
    minimum: cut.minimum,
    subjects: cut.subjects,
    final: cut.definitive
  }
  const request = { action: 'schedule', confirmed: true, data }
  assert.equal(checkpointAction.safeParse(request).success, true)
  assert.equal(checkpointAction.safeParse({
    ...request, data: { ...data, created_at: cut.created_at }
  }).success, false)
})
