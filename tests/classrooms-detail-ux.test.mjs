import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { classroomNeighbors, classroomPath, isClassroomsPath } from '../app/features/classrooms/utils/classroom-navigation.ts'
import { applyTableFilters, paginateTableRows } from '../shared/utils/table-tools.ts'

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8')

test('neighbors use the filtered sequence across table pages, skip unavailable rows and never wrap', () => {
  const all = Array.from({ length: 22 }, (_, i) => ({ id: String(i + 1), school: i % 2 ? 'B' : 'A' }))
  const filtered = applyTableFilters(all, [{ id: 'school', kind: 'choice', value: row => row.school }], { school: ['A'] })
  const ids = filtered.map(row => row.id)
  const available = new Set(all.map(row => row.id))
  const lastOnFirstPage = paginateTableRows(filtered, 1).rows.at(-1).id
  const firstOnSecondPage = paginateTableRows(filtered, 2).rows[0].id
  assert.equal(classroomNeighbors(ids, lastOnFirstPage, available).next, firstOnSecondPage)
  assert.equal(classroomNeighbors(ids, firstOnSecondPage, available).previous, lastOnFirstPage)
  assert.deepEqual(classroomNeighbors(ids, '1', available), { previous: undefined, next: '3' })
  assert.deepEqual(classroomNeighbors(ids, '21', available), { previous: '19', next: undefined })
  available.delete('3')
  assert.equal(classroomNeighbors(ids, '1', available).next, '5')
  assert.deepEqual(classroomNeighbors(ids, '2', available), { previous: undefined, next: undefined })
  assert.deepEqual(classroomNeighbors([], '1', available), { previous: undefined, next: undefined })
  assert.equal(classroomPath('id/segment'), '/classrooms/id%2Fsegment')
  assert.equal(isClassroomsPath('/classrooms-elsewhere'), false)
})

test('list and detail share only temporary table context and retain a keyboard link', () => {
  const list = read('app/features/classrooms/views/ClassroomsList.vue')
  const table = read('app/components/CustomTable.vue')
  const context = read('app/features/classrooms/composables/useClassroomNavigation.ts')
  assert.match(list, /v-model:view-context="tableContext"/)
  assert.match(list, /applyTableFilters\([^]*?tableContext.value.filters\)/)
  assert.match(list, /<NuxtLink[^]*?@click="rememberRoom"/)
  assert.match(table, /defineModel<TableViewContext>\('viewContext'/)
  assert.match(context, /onBeforeRouteLeave/)
  assert.doesNotMatch(context, /localStorage|sessionStorage/)
})

test('dashboard detail has top-aligned tabs and named icon-only actions', () => {
  const detail = read('app/features/classrooms/views/ClassroomDetail.vue')
  const layout = read('app/layouts/dashboard.vue')
  const tabs = read('app/components/CustomTabs.vue')
  assert.match(layout, /usesAlignedTabs/)
  assert.match(tabs, /props.dashboardAligned && 'px-4 sm:px-6'/)
  assert.match(tabs, /props.dashboardAligned && 'ps-0 pe-1.5'/)
  assert.match(detail, /<CustomTabs[^>]*dashboard-aligned[^>]*>\s*<template #actions>/)
  for (const name of ['Volver a Aulas y revisores', 'Aula anterior', 'Aula siguiente', 'Editar aula']) {
    const control = detail.match(new RegExp('<UButton\\b[^>]*aria-label="' + name + '"[^>]*>'))?.[0] ?? ''
    assert.match(control, /icon="i-lucide-/)
    assert.match(control, /\/>$/)
    assert.doesNotMatch(control, /\slabel=/)
  }
})
