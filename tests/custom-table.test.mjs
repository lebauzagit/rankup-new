import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { applyTableFilters, getExportRows, paginateTableRows } from '../shared/utils/table-tools.ts'

const rows = [
  { id: '1', school: 'Mirador del Alba', grade: 'Décimo', reviewers: 2, enrolled: true },
  { id: '2', school: 'Mirador del Alba', grade: 'Noveno', reviewers: 0, enrolled: false },
  { id: '3', school: 'Jesús Menéndez', grade: 'Décimo', reviewers: 2, enrolled: true }
]
const filters = [
  { id: 'school', label: 'Escuela', kind: 'text', values: row => [row.school] },
  { id: 'grade', label: 'Grado', kind: 'choice', value: row => row.grade },
  { id: 'reviewers', label: 'Supervisores', kind: 'choice', value: row => String(row.reviewers) },
  { id: 'admissions', label: 'Matrícula', kind: 'choice', value: row => String(row.enrolled) }
]

test('table filters combine independent tabs, fold accents and respect zero reviewers', () => {
  assert.deepEqual(applyTableFilters(rows, filters, { school: 'jesus', grade: ['Décimo'], reviewers: ['2'] }), [rows[2]])
  assert.deepEqual(applyTableFilters(rows, filters, { reviewers: ['0'], admissions: ['false'] }), [rows[1]])
  assert.deepEqual(applyTableFilters(rows, filters, { grade: ['Noveno', 'Décimo'], reviewers: [] }), rows)
})

test('table pages contain ten rows, keep the source order and clamp out-of-range pages', () => {
  const values = Array.from({ length: 23 }, (_, index) => index + 1)
  assert.deepEqual(paginateTableRows(values, 1), { page: 1, rows: values.slice(0, 10), first: 1, last: 10 })
  assert.deepEqual(paginateTableRows(values, 9), { page: 3, rows: [21, 22, 23], first: 21, last: 23 })
  assert.deepEqual(paginateTableRows([], 4), { page: 1, rows: [], first: 0, last: 0 })
})

test('export applies selection across pages without bringing back filtered-out rows', () => {
  const visible = [rows[0], rows[2]]
  assert.deepEqual(getExportRows(visible, new Set(['1', '2']), row => row.id), [rows[0]])
  assert.deepEqual(getExportRows(visible, new Set(), row => row.id), visible)
})

test('CustomTable composes Nuxt UI controls and replaces per-view toolbars', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')
  const custom = read('../app/components/CustomTable.vue')
  for (const component of ['UTable', 'UPagination', 'UTooltip', 'UModal', 'CustomTabs']) {
    assert.ok(custom.includes('<' + component), component)
  }
  assert.match(custom, /:items-per-page="TABLE_PAGE_SIZE"/)
  assert.match(custom, /seleccionadas/)
  for (const path of ['../app/features/classrooms/views/ClassroomsList.vue', '../app/features/ranking/views/OfficialRankingView.vue', '../app/features/ranking/views/MunicipalRankingView.vue', '../app/components/content/HelpDataTable.vue']) {
    assert.match(read(path), /<CustomTable/, path)
    assert.doesNotMatch(read(path), /<UTable|<RankUpTableToolbar/, path)
  }
})

test('column visibility stays in the table and protects the classroom link', () => {
  const custom = readFileSync(new URL('../app/components/CustomTable.vue', import.meta.url), 'utf8')
  const classrooms = readFileSync(new URL('../app/features/classrooms/views/ClassroomsList.vue', import.meta.url), 'utf8')
  assert.match(custom, /<UPopover\s+v-if="showColumnChooser"/)
  assert.match(custom, /v-model:column-visibility="columnVisibility"/)
  assert.match(custom, /visibleColumnCount\.value <= 1/)
  assert.match(classrooms, /<CustomTable\b[^>]*title="Aulas gestionadas"[^>]*\bcolumn-chooser/)
  assert.match(classrooms, /accessorKey: 'classroom_label'[^}]+enableHiding: false/)
})
