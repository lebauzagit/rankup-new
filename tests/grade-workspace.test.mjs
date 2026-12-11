import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeGrade, reconcileGradeBatch } from '../app/features/student-grades/utils/grade-workspace.ts'

const workspace = () => ({ activeId: 'a', drafts: [], submissions: [], exams: [{ id: 'x' }], cycles: [] })
const result = { enrollmentId: 'a', items: [{ exam_id: 'x', score: 0, submission: { id: 's', exam_id: 'x', status: 'pending', score: 0 } }] }

test('acknowledges only server-confirmed grades without replacing the catalog', () => {
  const state = workspace()
  const edits = { 'a:x': { value: '0', revision: 1 } }
  const next = reconcileGradeBatch(state, result, edits, { x: 1 })
  assert.equal(next.exams, state.exams)
  assert.equal(next.drafts[0].score, 0)
  assert.equal(next.submissions[0].id, 's')
  assert.equal(edits['a:x'], undefined)
  assert.equal(state.drafts.length, 0)
})

test('keeps newer keystrokes and never writes an old enrollment response into the new one', () => {
  const edits = { 'a:x': { value: '19', revision: 3 } }
  reconcileGradeBatch(workspace(), result, edits, { x: 2 })
  assert.equal(edits['a:x'].value, '19')
  const other = { ...workspace(), activeId: 'b' }
  assert.equal(reconcileGradeBatch(other, result, edits, { x: 2 }), other)
})

test('repeated confirmations do not duplicate notes and preserve unrelated work', () => {
  const state = { ...workspace(), drafts: [{ exam_id: 'other', score: 15 }] }
  const next = reconcileGradeBatch(reconcileGradeBatch(state, result, {}, {}), result, {}, {})
  assert.equal(next.submissions.length, 1)
  assert.deepEqual(next.drafts, [{ exam_id: 'other', score: 15 }, { exam_id: 'x', score: 0 }])
  assert.equal(normalizeGrade(' 16,25 ', 20), '16.25')
  for (const value of ['', '-1', '20.01', '1.234', '1e1']) assert.equal(normalizeGrade(value, 20), null)
})
