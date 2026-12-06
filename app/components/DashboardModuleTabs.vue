<script setup lang="ts">
import type { DashboardTab } from '../../shared/utils/dashboard-modules'

const props = defineProps<{ activeTab: string, tabs: DashboardTab[] }>()

async function selectTab(value: string | number) {
  if (value === props.activeTab || typeof value !== 'string' || !props.tabs.some(tab => tab.value === value)) return
  await navigateTo(value)
}
</script>

<template>
  <UTabs
    :model-value="activeTab"
    :items="tabs"
    variant="link"
    activation-mode="manual"
    :ui="{ root: 'gap-0', list: 'sticky top-0 z-10 min-h-(--rankup-module-row-height) overflow-x-auto overflow-y-hidden bg-default px-4 pb-px sm:px-6', trigger: 'shrink-0 whitespace-nowrap', indicator: 'bottom-0', content: 'w-full px-4 py-4 sm:px-6 sm:py-6' }"
    @update:model-value="selectTab"
  >
    <template #content="{ item }">
      <slot v-if="item.value === activeTab" />
    </template>
  </UTabs>
</template>
