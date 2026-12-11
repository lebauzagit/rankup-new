import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rankingInteractionLocked } from '../app/features/ranking/utils/interaction-state.ts'

test('a late read and a participation change cannot overlap through the UI', () => {
  assert.equal(rankingInteractionLocked(false, 'pending'), true, 'cannot mutate while an older GET is pending')
  assert.equal(rankingInteractionLocked(true, 'success'), true, 'cannot change board/cycle during POST')
  assert.equal(rankingInteractionLocked(true, 'pending'), true)
  assert.equal(rankingInteractionLocked(false, 'idle'), true)
  assert.equal(rankingInteractionLocked(false, 'success'), false)
  assert.equal(rankingInteractionLocked(false, 'error'), false, 'an explicit retry is available after read failure')
})
