import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { useGradeWorkspace } from '../app/features/student-grades/composables/useGradeWorkspace.ts'

// Use the same Vue instance as Nuxt, without installing a second renderer.
const require = createRequire(import.meta.url)
const { ref, computed, reactive, watch, nextTick, effectScope } = createRequire(require.resolve('nuxt/package.json'))('vue')
Object.assign(globalThis, { ref, computed, reactive, watch })

function setup() {
  const data = ref({ activeId: 'a', isReviewer: false, historical: false, cycles: [], enrollments: [{ id: 'a', period_key: 'curso-2026-2027' }],
    exams: ['Math', 'History'].flatMap((subject, i) => [
      { id: 'sept-' + i, subject_label: subject, exam_label: 'Sistemática 2026-09 / 1', ranking_kind: 'systematic', ranking_month: '2026-09-01', max_score: 20 },
      { id: 'oct-' + i, subject_label: subject, exam_label: 'Sistemática 2026-10 / 1', ranking_kind: 'systematic', ranking_month: '2026-10-01', max_score: 20 }
    ]), drafts: [], submissions: [] })
  const calls = []
  const notices = []
  const scope = effectScope()
  globalThis.useFetch = () => ({ data, status: ref('success'), error: ref(null), refresh: async () => {} })
  globalThis.useToast = () => ({ add: notice => notices.push(notice) })
  globalThis.$fetch = async (_url, options) => {
    calls.push(options.body)
    return { enrollmentId: options.body.enrollmentId, items: options.body.items.map(item => ({ exam_id: item.examId, score: Number(item.score),
      submission: options.body.submit ? { id: item.examId, exam_id: item.examId, score: Number(item.score), status: 'pending' } : null })) }
  }
  return { workspace: scope.run(useGradeWorkspace), data, calls, notices, close: () => scope.stop() }
}

test('official submission sends only editable requirements of this form', async () => {
  const { workspace: w, data, calls, close } = setup()
  try {
    data.value.cycles = [{ id: 'cut', official: true, closed_at: '2026-09-01', exam_ids: ['sept-0', 'oct-0'] }]
    w.edit('sept-0', '17')
    w.edit('sept-1', '12')
    await w.mutate(true, true)
    assert.deepEqual(calls[0].items, [{ examId: 'sept-0', score: '17' }])
    assert.equal(w.dirty.value.length, 1)
  } finally { close() }
})

test('form navigation retains edits and saves only the active form without a full refresh', async () => {
  const { workspace: w, calls, close } = setup()
  try {
    w.edit('sept-0', '0')
    w.formChoice.value = 'systematic-2026-10-1'
    w.edit('oct-0', '18,25')
    await w.mutate(false)
    assert.deepEqual(calls[0].items, [{ examId: 'oct-0', score: '18.25' }])
    w.formChoice.value = 'systematic-2026-09-1'
    assert.equal(w.value('sept-0'), '0')
    assert.equal(w.dirty.value.length, 1)
    assert.equal(w.formSummary.value.completed, 1)
  } finally { close() }
})

test('submitting a form requires every editable subject; pending and certified notes remain untouched', async () => {
  const { workspace: w, calls, data, close } = setup()
  try {
    w.edit('sept-0', '0')
    assert.equal(await w.mutate(true), 'sept-1')
    assert.equal(calls.length, 0)
    w.edit('sept-1', '19')
    await w.mutate(true)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].submit, true)
    assert.equal(calls[0].items.length, 2)
    assert.equal(w.formChoice.value, 'systematic-2026-09-1')
    assert.equal(w.editableExams.value.length, 0)
    assert.equal(w.formSummary.value.pending, 2)
    await w.mutate(true)
    assert.equal(calls.length, 1)
    data.value.submissions[0].status = 'returned'
    data.value.submissions[1].status = 'certified'
    w.edit(data.value.submissions[0].exam_id, '20')
    await w.mutate(true)
    assert.equal(calls[1].items.length, 1)
  } finally { close() }
})

test('failed and in-flight saves preserve typing; enrollment responses never replace another student form', async () => {
  const { workspace: w, data, close } = setup()
  try {
    w.edit('sept-0', '12')
    globalThis.$fetch = async () => {
      throw { statusCode: 503 }
    }
    await w.mutate(false)
    assert.equal(w.value('sept-0'), '12')
    let finish
    globalThis.$fetch = () => new Promise((resolve) => {
      finish = resolve
    })
    const saving = w.mutate(false)
    w.edit('sept-0', '13')
    finish({ enrollmentId: 'a', items: [{ exam_id: 'sept-0', score: 12, submission: null }] })
    await saving
    assert.equal(w.value('sept-0'), '13')
    data.value = { ...data.value, activeId: 'b', drafts: [], submissions: [] }
    await nextTick()
    assert.equal(w.value('sept-0'), '')
    data.value = { ...data.value, activeId: 'a' }
    await nextTick()
    assert.equal(w.value('sept-0'), '13')
  } finally { close() }
})
