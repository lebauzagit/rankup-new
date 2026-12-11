import assert from 'node:assert/strict'
import test from 'node:test'
import { mergeCycleSelection } from '../app/features/ranking/utils/cycle-selection.ts'

test('editing a filtered cycle preserves other subjects and removes only unchecked visible exams', () => {
  assert.deepEqual(mergeCycleSelection(['math', 'history'], ['history', 'science'], new Set(['science'])), ['math', 'science'])
  assert.deepEqual(mergeCycleSelection(['math', 'history'], ['history'], new Set()), ['math'])
  assert.deepEqual(mergeCycleSelection(['math', 'history'], ['math'], new Set(['math'])), ['history', 'math'])
})
