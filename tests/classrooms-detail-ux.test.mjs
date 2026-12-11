import { classroomTopbarOperation, classroomsForAdmissionsTab } from '../app/features/classrooms/utils/classroom-list.ts'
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

test('detail-only breadcrumb precedes tabs and owns icon-only record navigation', () => {
  const detail = read('app/features/classrooms/views/ClassroomDetail.vue')
  const list = read('app/features/classrooms/views/ClassroomsList.vue')
  const profile = read('app/pages/account.vue')
  const layout = read('app/layouts/dashboard.vue')
  const tabs = read('app/components/CustomTabs.vue')
  const trail = read('app/components/CustomBreadcrumb.vue')
  assert.match(layout, /usesAlignedTabs/)
  assert.match(tabs, /props.dashboardAligned && 'px-4 sm:px-6'/)
  assert.match(detail, /<CustomBreadcrumb[^]*?previous-label="Aula anterior"[^]*?next-label="Aula siguiente"[^]*?<CustomTabs/)
  assert.match(detail, /label: 'Aulas y supervisores', to: '\/classrooms'/)
  assert.match(detail, /<CustomTabs[^>]*dashboard-aligned/)
  assert.doesNotMatch(detail, /<template #actions>/)
  assert.match(detail, /icon="i-lucide-pencil"\s+aria-label="Editar aula"/)
  assert.doesNotMatch(detail, /i-lucide-arrow-left/)
  assert.doesNotMatch(list + profile, /<CustomBreadcrumb/)
  assert.match(trail, /<UBreadcrumb/)
  assert.match(trail, /i-lucide-chevron-left/)
  assert.match(trail, /i-lucide-chevron-right/)
  assert.match(trail, /:text="action.label"/)
  assert.match(trail, /:aria-label="action.label"/)
  assert.match(trail, /:disabled="busy \|\| !action.to"/)
  assert.doesNotMatch(trail, /\s:label=/)
})

test('classroom edit and reversible availability live in the top navbar, not in the tab strip', () => {
  const detail = read('app/features/classrooms/views/ClassroomDetail.vue')
  const layout = read('app/layouts/dashboard.vue')
  const topbar = detail.match(/<Teleport[^>]*to="#rankup-dashboard-page-actions"[^>]*>([\s\S]*?)<\/Teleport>/)?.[1] ?? ''
  assert.match(layout, /<UDashboardNavbar[^]*?<template #right>\s*<div[^>]*id="rankup-dashboard-page-actions"/)
  assert.match(topbar, /<UTooltip text="Editar aula">/)
  assert.match(topbar, /<UTooltip :text="availabilityHint">/)
  assert.match(topbar, /aria-label="topbarOperation.label"/)
  assert.match(topbar, /<template #footer>[^]*?label="Cancelar"[^]*?@click="submitTopbarOperation"/)
  assert.match(detail, /:disabled="busy \|\| !topbarOperation.enabled"/)
})

test('the top navbar closes open admissions without disabling the classroom', () => {
  const id = 'room-1'
  const open = classroomTopbarOperation({ id, accepting_requests: true, disabled: false })
  assert.equal(open.label, 'Cerrar matrícula')
  assert.deepEqual(open.body, { action: 'admissions', classroomId: id, open: false })
  assert.equal(classroomTopbarOperation({ id, accepting_requests: true }).enabled, true)
  const closed = classroomTopbarOperation({ id, accepting_requests: false, disabled: false })
  assert.equal(closed.label, 'Deshabilitar aula')
  assert.deepEqual(closed.body, { action: 'availability', classroomId: id, disabled: true })
  const disabled = classroomTopbarOperation({ id, accepting_requests: false, disabled: true })
  assert.equal(disabled.label, 'Reactivar aula')
  assert.deepEqual(disabled.body, { action: 'availability', classroomId: id, disabled: false })
  assert.equal(classroomTopbarOperation({ id, accepting_requests: false }).enabled, false)
})

test('admissions tabs partition classrooms without mixing disabled and open records', () => {
  const open = { id: 'open', accepting_requests: true }
  const closed = { id: 'closed', accepting_requests: false }
  const disabled = { id: 'disabled', accepting_requests: false, disabled: true }
  const stale = { id: 'stale', accepting_requests: true, disabled: true }
  const rooms = [closed, open, disabled, stale]
  assert.deepEqual(classroomsForAdmissionsTab(rooms, 'open'), [open])
  assert.deepEqual(classroomsForAdmissionsTab(rooms, 'closed'), [closed, disabled, stale])
  const list = read('app/features/classrooms/views/ClassroomsList.vue')
  assert.match(list, /label: 'Abiertas'[^]*label: 'Cerradas'/)
  assert.match(list, /:data="visibleRooms"/)
  assert.match(list, /applyTableFilters\(visibleRooms.value, filters, tableContext.value.filters\)/)
  const context = read('app/features/classrooms/composables/useClassroomNavigation.ts')
  assert.match(context, /listContexts.value\[listTab.value\]/)
})

test('classroom editing separates assigned reviewers from eligible additions', () => {
  const modal = read('app/features/classrooms/views/ClassroomDetail.vue')
  assert.match(modal, /aria-label="Supervisores actuales"[\s\S]*?v-for="assigned in room.reviewers"/)
  assert.match(modal, /aria-labelledby="add-classroom-reviewer"[\s\S]*?Añadir otro supervisor/)
  assert.match(modal, /v-else-if="!reviewerOptions.length"[\s\S]*?No hay otros supervisores para añadir/)
  assert.match(modal, /No hay supervisores activos para asignar/)
  assert.match(modal, /v-if="reviewerStatus === 'idle' \|\| reviewerStatus === 'loading'"/)
  assert.doesNotMatch(modal, /No hay supervisores disponibles de esta escuela/)
})
