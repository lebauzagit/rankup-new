import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeGradeScore, runGradeBatch } from '../app/features/student-grades/utils/gradeBatch.ts'

test('validates decimals, max score and zero before processing grades', () => {
  assert.equal(normalizeGradeScore(' 12,5 ', 20), '12.5')
  assert.equal(normalizeGradeScore('0', 20), '0')
  for (const invalid of ['', '-1', '20.01', '1.234', '1e1']) assert.equal(normalizeGradeScore(invalid, 20), null)
})

const items = [
  { examId: 'a', label: 'Tarea 1', score: '8' },
  { examId: 'b', label: 'Tarea 2', score: '9' },
  { examId: 'c', label: 'Tarea 3' }
]

test('saves edited grades without submitting', async () => {
  const saved = []
  const result = await runGradeBatch(items.slice(0, 2), async (id, score) => {
    saved.push([id, score])
  })
  assert.deepEqual(saved, [['a', '8'], ['b', '9']])
  assert.equal(result.completed.length, 2)
  assert.equal(result.failed.length, 0)
})

test('saves edits before sending, never submits a failed save, and continues after failures', async () => {
  const calls = []
  const result = await runGradeBatch(items, async (id) => {
    calls.push('save:' + id)
    if (id === 'a') throw new Error('save failed')
  }, async (id) => {
    calls.push('submit:' + id)
    if (id === 'b') throw new Error('submit failed')
  })
  assert.deepEqual(calls, ['save:a', 'save:b', 'submit:b', 'submit:c'])
  assert.deepEqual(result.completed.map(i => i.examId), ['c'])
  assert.deepEqual(result.failed.map(i => [i.item.examId, i.stage]), [['a', 'save'], ['b', 'submit']])
})
