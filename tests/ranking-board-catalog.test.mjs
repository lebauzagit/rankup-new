import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mergeRankingBoards } from '../server/features/ranking/board-catalog.ts'

test('keeps a newly created managed board outside the global alphabetical cutoff', () => {
  const recent = [{ id: 'new-z-school', published: false }]
  const legacy = Array.from({ length: 100 }, (_, i) => ({ id: 'a-school-' + i, published: true }))
  const result = mergeRankingBoards(recent, legacy)
  assert.equal(result.length, 101)
  assert.equal(result[0], recent[0])
})

test('deduplicates boards and preserves the recent managed snapshot and order', () => {
  const recent = [{ id: 'same', published: true }]
  const legacy = [{ id: 'same', published: false }, { id: 'legacy', published: true }]
  assert.deepEqual(mergeRankingBoards(recent, legacy), [recent[0], legacy[1]])
  assert.deepEqual(mergeRankingBoards(recent, []), recent)
})
