import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('classrooms list is a table with a keyboard-reachable link for each record', () => {
  const page = read('../app/features/classrooms/views/ClassroomsList.vue')
  assert.match(page, /<CustomTable/)
  assert.match(page, /:on-row-select="openRoom"/)
  assert.match(page, /<NuxtLink\s+:to="classroomPath\(row.original.id\)"/)
  assert.doesNotMatch(page, /Guardar asignación|Cerrar matrícula/)
})

test('classroom detail retains existing management operations behind auth', () => {
  const detail = read('../app/features/classrooms/views/ClassroomDetail.vue')
  assert.match(read('../app/pages/classrooms/[id].vue'), /middleware: 'auth'/)
  assert.match(detail, /item.id === route.params.id/)
  assert.match(detail, /action: 'assign'/)
  assert.match(detail, /action: 'admissions'/)
  assert.match(detail, /No encontramos esa aula/)
  assert.match(detail, /<CustomBreadcrumb\b/)
  assert.match(detail, /label: 'Aulas y revisores', to: '\/classrooms'/)
})

test('keeps classroom summary, reviewer assignment and admissions in separate tabs', () => {
  const detail = read('../app/features/classrooms/views/ClassroomDetail.vue')
  assert.match(detail, /<CustomTabs/)
  assert.match(detail, /v-model="activeTab"/)
  assert.match(read('../app/components/CustomTabs.vue'), /unmountOnHide: false/)
  const summary = detail.match(/<template #resumen>([\s\S]*?)<\/template>\s*<template #revisores>/)?.[1] ?? ''
  const reviewers = detail.match(/<template #revisores>([\s\S]*?)<\/template>\s*<template #matricula>/)?.[1] ?? ''
  const admissions = detail.match(/<template #matricula>([\s\S]*?)<\/template>\s*<\/CustomTabs>/)?.[1] ?? ''
  assert.match(summary, /room\.grade_label/)
  assert.doesNotMatch(summary, /@submit|action:|<UButton/)
  assert.match(reviewers, /Guardar asignación/)
  assert.doesNotMatch(reviewers, /action: 'admissions'/)
  assert.match(admissions, /action: 'admissions'/)
  assert.match(admissions, /!room\.accepting_requests && !room\.reviewer_count/)
  assert.match(admissions, /activeTab = 'revisores'/)
  assert.doesNotMatch(admissions, /Guardar asignación/)
})

test('the classrooms index puts the create modal at the right of the same tab bar', () => {
  const page = read('../app/features/classrooms/views/ClassroomsList.vue')
  const layout = read('../app/layouts/dashboard.vue')
  assert.match(page, /<template #actions>\s*<UModal/)
  assert.doesNotMatch(layout, /rankup-classrooms-actions/)
  assert.match(page, /<UModal[^>]+v-model:open="createOpen"/)
  assert.match(page, /icon="i-lucide-plus"/)
  assert.match(page, /@submit.prevent="create"/)
  assert.match(page, /\bdashboard-aligned\b/)
  assert.doesNotMatch(page, /#crear|slot: 'crear'|navigateTo\(classroomPath\(result.id\)\)/)
})

test('a confirmed creation refreshes the list and closes the dialog', () => {
  const page = read('../app/features/classrooms/composables/useCreateClassroom.ts')
  assert.match(page, /await updateClassroom\(\{[\s\S]*?action: 'create'/)
  assert.match(page, /await reloadClassrooms\(\)/)
  assert.match(page, /putClassroomFirst\(updated.classrooms,[\s\S]*?\)/)
  assert.match(page, /createOpen.value = false/)
})

test('the newest classroom goes first without duplicates or reordering older rows', async () => {
  const { putClassroomFirst } = await import('../app/features/classrooms/utils/classroom-list.ts')
  const a = { id: 'a' }
  const b = { id: 'b' }
  const c = { id: 'c' }
  const saved = { id: 'b', reviewer_count: 0 }
  const previous = [a, b, c]
  assert.deepEqual(putClassroomFirst(previous, saved), [saved, a, c])
  assert.deepEqual(putClassroomFirst([a, c], saved), [saved, a, c])
  assert.deepEqual(previous, [a, b, c])
})

test('classrooms card and table use the navbar gutters without an extra inset', () => {
  const page = read('../app/features/classrooms/views/ClassroomsList.vue')
  const layout = read('../app/layouts/dashboard.vue')
  assert.match(page, /content: 'w-full min-w-0 px-4 pb-5 sm:px-6'/)
  assert.match(page, /\bdashboard-aligned\b/)
  assert.match(page, /<UCard :ui="\{ root: 'ring-inset', body: 'p-0 sm:p-0' \}"/)
  assert.match(read('../app/components/CustomTable.vue'), /<UTable[\s\S]*?class="w-full min-w-0"/)
  assert.match(layout, /root: 'overflow-hidden \[scrollbar-gutter:stable\]'/)
  assert.match(layout, /body: 'p-0 sm:p-0 \[scrollbar-gutter:stable\]'/)
})

test('RankUp uses Nuxt UI data tables in application views and help examples', () => {
  for (const path of ['features/classrooms/views/ClassroomsList.vue', 'pages/ranking.vue', 'pages/municipal-ranking.vue']) {
    const page = read('../app/' + path)
    assert.match(page, /<CustomTable[\s\S]*?:data="[\w.]+"/, path)
    assert.doesNotMatch(page, /<(?:table|thead|tbody)\b/i, path)
  }
  const classes = read('../app/features/classrooms/views/ClassroomsList.vue')
  assert.match(classes, /navigateTo\(classroomPath\(row.original.id\)\)/)
  assert.doesNotMatch(classes, /event.defaultPrevented/)
  assert.match(read('../app/pages/ranking.vue'), /number.format\(row.original.score\)/)
  assert.match(read('../app/pages/municipal-ranking.vue'), /scoreFormat.format\(row.original.score\)/)
  for (const name of ['5.administrador.md', '6.ranking.md']) {
    const doc = read('../content/1.docs/1.getting-started/' + name)
    assert.match(doc, /^::help-data-table$/m, name)
    assert.doesNotMatch(doc, /^\|.+\|$/m, name)
  }
})

test('the create action belongs to the classrooms list and has no cross-route target', () => {
  const index = read('../app/features/classrooms/views/ClassroomsList.vue')
  const detail = read('../app/features/classrooms/views/ClassroomDetail.vue')
  assert.doesNotMatch(index, /<Teleport|rankup-classrooms-actions/)
  assert.doesNotMatch(detail, /label="Crear aula"/)
})

test('the reviewer column renders the Nuxt UI avatar group and a clear empty state', () => {
  const page = read('../app/features/classrooms/views/ClassroomsList.vue')
  const cell = page.match(/<template #reviewer_count-cell[^>]*>([\s\S]*?)<\/template>/)?.[1] ?? ''
  assert.match(cell, /<UAvatarGroup/)
  assert.match(cell, /:max="4"/)
  assert.match(cell, /v-for="reviewer in row.original.reviewers"/)
  assert.match(cell, /reviewer.has_avatar \? '\/api\/catalog\/reviewer-avatar\//)
  assert.match(cell, /:alt="reviewer.name/)
  assert.match(cell, /Sin revisores/)
})

test('open and closed admissions use contrasting semantic badges in list and detail', () => {
  for (const path of ['ClassroomsList.vue', 'ClassroomDetail.vue']) {
    const page = read('../app/features/classrooms/views/' + path)
    assert.match(page, /<UBadge\s+(?:v-else\s+)?:color="[^"]+accepting_requests \? 'success' : 'error'"\s+:class="[^"]+accepting_requests \? 'text-success' : 'text-error'"\s+variant="soft"/)
  }
})

test('the classrooms table shares one header row with its title and actions', () => {
  const page = read('../app/features/classrooms/views/ClassroomsList.vue')
  const table = read('../app/components/CustomTable.vue')
  assert.match(page, /<CustomTable\b[^>]*title="Aulas gestionadas"/)
  assert.doesNotMatch(page, /<template #header>\s*<h2[^>]*>\s*Aulas gestionadas/)
  assert.match(table, /v-if="title \|\| hasTableActions"[\s\S]*?\{\{ title \}\}[\s\S]*?v-if="hasTableActions"[\s\S]*?i-lucide-list-filter[\s\S]*?i-lucide-download[\s\S]*?<UTable/)
})

test('both Nuxt routes preserve authentication and delegate to the classroom feature', () => {
  for (const [path, view, mode] of [['index.vue', 'ClassroomsList', 'list'], ['[id].vue', 'ClassroomDetail', 'detail']]) {
    const route = read('../app/pages/classrooms/' + path)
    assert.match(route, /definePageMeta\(\{ layout: 'dashboard', middleware: 'auth'/)
    assert.ok(route.includes('from \'../../features/classrooms/views/' + view + '.vue\''))
    assert.ok(route.includes('<' + view + ' :catalog="catalog"'))
    assert.ok(route.includes('await useClassroomCatalog(\'' + mode + '\')'))
    assert.doesNotMatch(route, /\/api\/catalog\/classrooms|<CustomTable|<UModal/)
  }
  assert.match(read('../app/pages/classrooms/[id].vue'), /key: route => route.path/)
  const repository = read('../app/features/classrooms/repositories/classrooms.ts')
  assert.match(repository, /useFetch\('\/api\/catalog\/classrooms',/)
  assert.match(repository, /\$fetch\('\/api\/catalog\/classrooms', \{ method: 'POST', body \}\)/)
})
