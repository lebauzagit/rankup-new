import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { accountHashForTab, accountTabFromHash, accountTabs, visibleAccountTabs } from '../shared/utils/account-tabs.ts'

test('opens the named profile section from a direct link', () => {
  for (const tab of accountTabs) {
    assert.equal(accountTabFromHash(accountHashForTab(tab.value)), tab.value)
  }
})

test('falls back to Perfil for unknown anchors and ignores unknown tab values', () => {
  assert.equal(accountTabFromHash(''), 'perfil')
  assert.equal(accountTabFromHash('#otra-cosa'), 'perfil')
  assert.equal(accountHashForTab('invalid'), null)
  assert.equal(accountHashForTab(2), null)
})

test('keeps the profile tab list visible independently from the scrolling forms', () => {
  const page = readFileSync(new URL('../app/pages/account.vue', import.meta.url), 'utf8')
  const tabs = readFileSync(new URL('../app/components/CustomTabs.vue', import.meta.url), 'utf8')
  assert.match(page, /<CustomTabs\b/)
  assert.doesNotMatch(page.match(/<CustomTabs[\s\S]*?>/)?.[0] ?? '', /\binline\b/)
  assert.match(tabs, /!props.inline && 'sticky top-0/)
  assert.match(tabs, /overflow-x-auto overflow-y-hidden/)
})

test('only accounts with an academic role can open the academic profile tab', () => {
  assert.deepEqual(visibleAccountTabs(false).map(tab => tab.value), ['perfil', 'seguridad'])
  assert.equal(accountTabFromHash('#datos-academicos', visibleAccountTabs(false)), 'perfil')
  assert.equal(accountHashForTab('datos-academicos', visibleAccountTabs(false)), null)
  assert.deepEqual(visibleAccountTabs(true), accountTabs)
  assert.equal(accountTabFromHash('#datos-academicos', visibleAccountTabs(true)), 'datos-academicos')
  assert.equal(accountHashForTab('datos-academicos', visibleAccountTabs(true)), '#datos-academicos')
})

test('keeps the old Avatar bookmark and displays the photo editor inside Perfil', () => {
  const page = readFileSync(new URL('../app/pages/account.vue', import.meta.url), 'utf8')
  assert.equal(accountTabFromHash('#avatar'), 'perfil')
  assert.equal(accountHashForTab('avatar'), null)
  assert.match(page, /<template #perfil>[\s\S]*?id="avatar"[\s\S]*?@submit.prevent="saveAvatar"/)
  assert.doesNotMatch(page, /<template #avatar>/)
})
