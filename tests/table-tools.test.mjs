import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { filterTableRows, getExportRows, toCsv } from '../shared/utils/table-tools.ts'

const rows = [
  { id: '1', label: 'Décimo A', school: 'Mirador del Alba', open: true },
  { id: '2', label: 'Décimo B', school: 'Mirador del Alba', open: false },
  { id: '3', label: 'Noveno', school: 'Jesús Menéndez', open: true }
]
const search = row => [row.label, row.school]

test('filters by all search words without accents and combines an additional filter', () => {
  assert.deepEqual(filterTableRows(rows, '  DECIMO alba  ', search, row => row.open), [rows[0]])
  assert.deepEqual(filterTableRows(rows, 'jesus noveno', search), [rows[2]])
  assert.deepEqual(filterTableRows(rows, '', search, row => !row.open), [rows[1]])
})

test('exports only visible selected rows, or all visible rows when nothing is selected', () => {
  const visible = [rows[0], rows[2]]
  const key = row => row.id
  assert.deepEqual(getExportRows(visible, new Set(['1', '2']), key), [rows[0]])
  assert.deepEqual(getExportRows(visible, new Set(), key), visible)
  assert.deepEqual(getExportRows(visible, new Set(['2']), key), [])
  assert.deepEqual(getExportRows([], new Set(['1']), key), [])
})

test('CSV preserves Spanish text and quoting, and neutralizes spreadsheet formulas', () => {
  const result = toCsv(['Alias', 'Puntaje'], [['Ángel, "A"', 95.2], [' =1+1', '@SUM(1,2)'], ['-7', -7], ['\t=2+2', 'línea\nnueva']])
  assert.equal(result, [
    '\uFEFF"Alias","Puntaje"',
    '"Ángel, ""A""","95.2"',
    '"\' =1+1","\'@SUM(1,2)"',
    '"\'-7","-7"',
    '"\'\t=2+2","línea\nnueva"',
    ''
  ].join('\r\n'))
})

test('interactive views use the shared controls, while help examples stay read-only', () => {
  for (const path of ['classrooms/index.vue', 'ranking.vue', 'municipal-ranking.vue']) {
    const source = readFileSync(new URL('../app/pages/' + path, import.meta.url), 'utf8')
    assert.match(source, /useRankUpTable(?:<\w+>)?\(/, path)
    assert.match(source, /<RankUpTableToolbar/, path)
    assert.match(source, /<UTable[\s\S]*?:data="visibleRows"/, path)
  }
  assert.doesNotMatch(readFileSync(new URL('../app/components/content/HelpDataTable.vue', import.meta.url), 'utf8'), /RankUpTableToolbar/)
})
