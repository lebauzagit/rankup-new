import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gradeBatchInput } from '../server/utils/rankup-grade-input.ts'

const enrollmentId = '00000000-0000-4000-8000-000000000001'
const examId = '00000000-0000-4000-8000-000000000002'
const item = { examId, score: '0' }

test('accepts an explicit save or send batch, including zero and canonical stored UUIDs', () => {
  for (const submit of [false, true]) {
    const value = { enrollmentId, submit, items: [item] }
    assert.deepEqual(gradeBatchInput.parse(value), value)
  }
})

test('rejects empty, duplicate, oversized or malformed batches before any mutation', () => {
  const body = { enrollmentId, submit: false, items: [item] }
  for (const value of [
    { ...body, items: [] }, { ...body, items: [item, item] },
    { ...body, items: Array(101).fill(item) },
    { ...body, items: [{ ...item, score: '-1' }] },
    { ...body, items: [{ ...item, score: '1.001' }] },
    { ...body, items: [{ ...item, certified: true }] },
    { ...body, submit: undefined }, { ...body, enrollmentId: 'bad' }
  ]) assert.equal(gradeBatchInput.safeParse(value).success, false)
})

test('treats uppercase and lowercase UUID spellings as the same exam', () => {
  const exam = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  assert.equal(gradeBatchInput.safeParse({ enrollmentId, submit: false, items: [
    { examId: exam, score: '10' }, { examId: exam.toUpperCase(), score: '11' }
  ] }).success, false)
})
