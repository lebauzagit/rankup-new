import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('classrooms list is a table with a keyboard-reachable link for each record', () => {
  const page = read('../app/pages/classrooms/index.vue')
  assert.match(page, /<table/)
  assert.match(page, /@click="openRoom\(\$event, room.id\)"/)
  assert.match(page, /<NuxtLink\s+:to="classroomPath\(room.id\)"/)
  assert.doesNotMatch(page, /Guardar asignación|Cerrar matrícula/)
})

test('classroom detail retains existing management operations behind auth', () => {
  const detail = read('../app/pages/classrooms/[id].vue')
  assert.match(detail, /middleware: 'auth'/)
  assert.match(detail, /item.id === route.params.id/)
  assert.match(detail, /action: 'assign'/)
  assert.match(detail, /action: 'admissions'/)
  assert.match(detail, /No encontramos esa aula/)
  assert.match(detail, /to="\/classrooms"/)
})

test('keeps classroom summary, reviewer assignment and admissions in separate tabs', () => {
  const detail = read('../app/pages/classrooms/[id].vue')
  assert.match(detail, /<UTabs/)
  assert.match(detail, /ref\('resumen'\)/)
  assert.match(detail, /:unmount-on-hide="false"/)
  const summary = detail.match(/<template #resumen>([\s\S]*?)<\/template>\s*<template #revisores>/)?.[1] ?? ''
  const reviewers = detail.match(/<template #revisores>([\s\S]*?)<\/template>\s*<template #matricula>/)?.[1] ?? ''
  const admissions = detail.match(/<template #matricula>([\s\S]*?)<\/template>\s*<\/UTabs>/)?.[1] ?? ''
  assert.match(summary, /room\.grade_label/)
  assert.doesNotMatch(summary, /@submit|action:|<UButton/)
  assert.match(reviewers, /Guardar asignación/)
  assert.doesNotMatch(reviewers, /action: 'admissions'/)
  assert.match(admissions, /action: 'admissions'/)
  assert.match(admissions, /!room\.accepting_requests && !room\.reviewer_count/)
  assert.match(admissions, /activeTab = 'revisores'/)
  assert.doesNotMatch(admissions, /Guardar asignación/)
})

test('classrooms index opens on managed classrooms and keeps the create form in a separate profile-style tab', () => {
  const page = read('../app/pages/classrooms/index.vue')
  const layout = read('../app/layouts/dashboard.vue')
  assert.match(page, /ref\('gestionadas'\)/)
  assert.match(page, /value: 'gestionadas', slot: 'gestionadas'/)
  assert.match(page, /value: 'crear', slot: 'crear'/)
  const tabs = page.match(/<UTabs\b([\s\S]*?)>/)?.[1] ?? ''
  assert.match(tabs, /v-else-if="data"/)
  assert.match(tabs, /variant="link"/)
  assert.match(tabs, /activation-mode="manual"/)
  assert.match(tabs, /:unmount-on-hide="false"/)
  assert.match(tabs, /list: 'sticky top-0.*min-h-12/)
  const managed = page.match(/<template #gestionadas>([\s\S]*?)<template #crear>/)?.[1] ?? ''
  const create = page.match(/<template #crear>([\s\S]*?)<\/UTabs>/)?.[1] ?? ''
  assert.match(managed, /<table/)
  assert.doesNotMatch(managed, /@submit/)
  assert.match(create, /@submit.prevent="create"/)
  assert.doesNotMatch(create, /<table/)
  assert.match(page, /await navigateTo\(classroomPath\(result.id\)\)/)
  assert.match(layout, /\['\/account', '\/classrooms'\]\.includes\(route.path\)/)
})
