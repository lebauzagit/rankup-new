import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { academicPlanLocation, academicPlanPath, plansForTab } from '../app/features/academic-plans/utils/academic-plan-navigation.ts'

test('round-trips plan links without changing grade or period and rejects ambiguous links', () => {
  const record = { grade_label: '9.º + A', period_key: 'piloto-2027-s1' }
  const url = new URL(academicPlanPath(record), 'http://localhost')
  assert.equal(url.pathname, '/catalog')
  assert.deepEqual(academicPlanLocation(Object.fromEntries(url.searchParams)), { kind: 'record', grade: record.grade_label, period: record.period_key })
  assert.deepEqual(academicPlanLocation({ new: '1' }), { kind: 'list' })
  assert.deepEqual(academicPlanLocation({}), { kind: 'list' })
  assert.deepEqual(academicPlanLocation({ grade: ['9', '10'], period: '2027' }), { kind: 'invalid' })
  assert.deepEqual(academicPlanLocation({ new: '1', grade: '9', period: '2027' }), { kind: 'invalid' })
})

test('activated legacy plans remain visible as active, never as drafts', () => {
  const legacy = { activated_at: '2026-12-01', plan: { subjects: [{ systematics: [2, 2] }] } }
  const draft = { activated_at: null }
  assert.deepEqual(plansForTab([legacy, draft], 'active'), [legacy])
  assert.deepEqual(plansForTab([legacy, draft], 'draft'), [draft])
})

test('the page owns route metadata and delegates the operational UI to the feature', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const page = read('app/pages/catalog.vue')
  const view = read('app/features/academic-plans/views/AcademicPlansView.vue')
  const list = read('app/features/academic-plans/components/AcademicPlansList.vue')
  const editor = read('app/features/academic-plans/components/AcademicPlanEditor.vue')
  assert.match(page, /middleware: 'auth'/)
  assert.doesNotMatch(page, /\$fetch|<UCard/)
  assert.match(view, /<CustomBreadcrumb/)
  assert.match(list, /<CustomTabs/)
  assert.match(list, /<CustomTable/)
  assert.match(editor, /<CustomTabs/)
  assert.match(editor, /!activated/)
})

test('both creation and editing open the editor in a modal, not in the detail view', () => {
  const read = path => readFileSync(new URL('../app/features/academic-plans/' + path, import.meta.url), 'utf8')
  const view = read('views/AcademicPlansView.vue')
  const list = read('components/AcademicPlansList.vue')
  assert.match(list, /<UButton(?=[^>]*label="Nuevo plan")(?=[^>]*@click="emit\('create', \$event\)")/)
  assert.match(view, /@create="openEditor"/)
  assert.match(view, /v-if="!record\.activated_at"/)
  assert.match(view, /@click="openEditor\(\$event, record\)"/)
  assert.match(view, /<AcademicPlanEditor[^>]*\bread-only\b/)
  assert.match(view, /<UModal[^>]*v-model:open="editorOpen"[\s\S]*?<AcademicPlanEditor[^>]*:record="editRecord"/)
})
