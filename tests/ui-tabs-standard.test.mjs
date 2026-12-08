import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL('../app/' + path, import.meta.url), 'utf8')

test('RankUp screen panels and table filters compose the shared tabs', () => {
  for (const path of ['features/classrooms/views/ClassroomsList.vue', 'features/classrooms/views/ClassroomDetail.vue', 'pages/account.vue', 'components/CustomTable.vue']) {
    assert.match(read(path), /<CustomTabs\b/, path)
    assert.doesNotMatch(read(path), /<UTabs\b/, path)
  }
})

test('shared tabs keep Nuxt UI keyboard navigation, named panels and optional trailing actions', () => {
  const tabs = read('components/CustomTabs.vue')
  assert.match(tabs, /<UTabs\b/)
  assert.match(tabs, /activation-mode="manual"/)
  assert.match(tabs, /v-if="slots.actions"\s+#list-trailing/)
  assert.match(tabs, /<slot name="actions"/)
  assert.match(tabs, /:name="items\[index\]\?\.slot \?\? 'content'"/)
  assert.match(tabs, /sticky top-0/)
})
