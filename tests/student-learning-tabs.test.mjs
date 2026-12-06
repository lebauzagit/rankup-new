import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { studentLearningTab, studentLearningTabs } from '../shared/utils/student-learning-tabs.ts'

test('maps each existing learner URL to its tab without changing other roles', () => {
  assert.equal(studentLearningTab('student', '/enrollment'), '/enrollment')
  assert.equal(studentLearningTab('student', '/grades/'), '/grades')
  assert.equal(studentLearningTab('student', '/ranking'), undefined)
  assert.equal(studentLearningTab('student', '/grades-other'), undefined)
  for (const role of ['admin', 'reviewer', 'unassigned', undefined]) {
    assert.equal(studentLearningTab(role, '/enrollment'), undefined)
    assert.equal(studentLearningTab(role, '/grades'), undefined)
  }
  assert.deepEqual(studentLearningTabs.map(tab => tab.value), ['/enrollment', '/grades'])
})

test('renders the existing page only inside the active learner panel', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const layout = read('../app/layouts/dashboard.vue')
  const tabs = read('../app/components/StudentLearningPanel.vue')
  assert.match(layout, /<StudentLearningPanel\s+v-if="learningTab"\s+:active-tab="learningTab"\s*>\s*<slot \/>/)
  assert.match(tabs, /v-if="item.value === activeTab"/)
  assert.match(tabs, /await navigateTo\(value\)/)
})
