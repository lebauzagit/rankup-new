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
  assert.match(detail, /action: 'assign-reviewer'/)
  assert.match(detail, /action: 'admissions'/)
  assert.match(detail, /No encontramos esa aula/)
  assert.match(detail, /<CustomBreadcrumb\b/)
  assert.match(detail, /label: 'Aulas y supervisores', to: '\/classrooms'/)
})

test('reviewer assignment lives in the edit modal, including the shortcut from admissions', () => {
  const detail = read('../app/features/classrooms/views/ClassroomDetail.vue')
  assert.match(detail, /<CustomTabs/)
  assert.match(detail, /v-model="activeTab"/)
  assert.match(read('../app/components/CustomTabs.vue'), /unmountOnHide: false/)
  const summary = detail.match(/<template #resumen>([\s\S]*?)<\/template>\s*<template #matricula>/)?.[1] ?? ''
  const modal = detail.match(/title="Editar aula"([\s\S]*?)<\/UModal>/)?.[1] ?? ''
  const admissions = detail.match(/<template #matricula>([\s\S]*?)<\/template>\s*<\/CustomTabs>/)?.[1] ?? ''
  assert.match(summary, /room\.grade_label/)
  assert.doesNotMatch(detail, /#revisores|slot: 'revisores'|activeTab = 'revisores'/)
  assert.match(modal, /<form\b[\s\S]*?action: 'assign-reviewer'[\s\S]*?Guardar asignación/)
  assert.match(modal, /room\.reviewers/)
  assert.match(modal, /<USelectMenu[\s\S]*?:search-input=/)
  assert.doesNotMatch(modal, /type="email"/)
  assert.match(admissions, /action: 'admissions'/)
  assert.match(admissions, /!room\.accepting_requests && !room\.reviewer_count/)
  assert.match(admissions, /@click="editOpen = true"/)
  assert.doesNotMatch(admissions, /Guardar asignación/)
  assert.match(detail, /await updateClassroom\(body\)[\s\S]*?if \(body.action === 'assign-reviewer'\) \{\s*editOpen.value = false/)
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
  for (const path of ['features/classrooms/views/ClassroomsList.vue', 'features/ranking/views/OfficialRankingView.vue', 'features/ranking/views/MunicipalRankingView.vue']) {
    const page = read('../app/' + path)
    assert.match(page, /<CustomTable[\s\S]*?:data="[\w.]+"/, path)
    assert.doesNotMatch(page, /<(?:table|thead|tbody)\b/i, path)
  }
  const classes = read('../app/features/classrooms/views/ClassroomsList.vue')
  assert.match(classes, /navigateTo\(classroomPath\(row.original.id\)\)/)
  assert.doesNotMatch(classes, /event.defaultPrevented/)
  assert.match(read('../app/features/ranking/views/OfficialRankingView.vue'), /number.format\(row.original.score\)/)
  assert.match(read('../app/features/ranking/views/MunicipalRankingView.vue'), /scoreFormat.format\(row.original.score\)/)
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

test('the reviewer column and detail summary share the Nuxt UI avatar group', () => {
  const list = read('../app/features/classrooms/views/ClassroomsList.vue')
  const detail = read('../app/features/classrooms/views/ClassroomDetail.vue')
  const avatars = read('../app/features/classrooms/components/ClassroomReviewerAvatars.vue')
  assert.match(list, /#reviewer_count-cell[^>]*>\s*<ClassroomReviewerAvatars\s+:reviewers="row.original.reviewers"/)
  assert.match(detail, /Supervisores activos\s*<\/dt>\s*<dd[^>]*>\s*<ClassroomReviewerAvatars\s+:reviewers="room.reviewers"/)
  assert.match(avatars, /<UAvatarGroup/)
  assert.match(avatars, /:max="4"/)
  assert.match(avatars, /v-for="reviewer in reviewers"/)
  assert.match(avatars, /reviewer.has_avatar \? '\/api\/catalog\/reviewer-avatar\//)
  assert.match(avatars, /:alt="reviewer.name/)
  assert.match(avatars, /Avatares no disponibles/)
  assert.match(avatars, /Sin supervisores/)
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

test('classroom creation selects a catalog school by UUID instead of a free name', () => {
  const page = read('../app/features/classrooms/views/ClassroomsList.vue')
  const api = read('../server/api/catalog/classrooms.post.ts')
  const create = read('../app/features/classrooms/composables/useCreateClassroom.ts')
  assert.match(page, /<USelectMenu\s+v-model="schoolId"/)
  assert.match(create, /schoolId: school.value/)
  assert.match(api, /schoolId: z.uuid\(\)/)
  assert.match(api, /rankup_create_classroom_for_school/)
})

test('classroom form dialogs share a wider responsive layout and wrap long options', () => {
  const list = read('../app/features/classrooms/views/ClassroomsList.vue')
  const detail = read('../app/features/classrooms/views/ClassroomDetail.vue')
  assert.match(list, /<UModal\s+v-model:open="createOpen"[^>]+max-w-2xl/)
  assert.match(detail, /<UModal\s+v-model:open="editOpen"[^>]+max-w-2xl/)
  for (const view of [list, detail]) {
    assert.match(view, /itemLabel: 'whitespace-normal wrap-anywhere'/)
    assert.match(view, /flex-wrap justify-end/)
  }
})
