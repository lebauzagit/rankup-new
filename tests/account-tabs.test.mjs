import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { accountHashForTab, accountTabFromHash, accountTabs } from '../shared/utils/account-tabs.ts'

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
  const list = page.match(/list: '([^']+)'/)?.[1].split(' ') ?? []
  assert.ok(list.includes('sticky') && list.includes('top-0'))
  assert.ok(list.includes('overflow-x-auto') && list.includes('overflow-y-hidden'))
})
