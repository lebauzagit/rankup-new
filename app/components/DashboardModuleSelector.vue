<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { DashboardModule } from '../../shared/utils/dashboard-modules'

const props = defineProps<{
  modules: DashboardModule[]
  active: DashboardModule
  collapsed: boolean
}>()

const emit = defineEmits<{ navigate: [] }>()
const items = computed<DropdownMenuItem[]>(() => props.modules.flatMap((module) => {
  const destination = module.links[0]
  if (!destination) return []
  const selected = module.id === props.active.id
  return [{
    label: module.label,
    icon: module.icon,
    to: destination.to,
    active: selected,
    onSelect: () => emit('navigate')
  }]
}))
</script>

<template>
  <div
    class="flex h-(--rankup-module-row-height) shrink-0 items-center border-b border-default"
    :class="collapsed ? 'justify-center' : 'px-4 sm:px-6 lg:px-4'"
  >
    <UDropdownMenu
      v-if="modules.length > 1"
      :items="items"
      :content="{ align: 'start' }"
      :ui="{ content: 'min-w-48' }"
    >
      <UButton
        :aria-label="'Cambiar módulo: ' + active.label"
        :title="active.label"
        :icon="active.icon"
        :label="collapsed ? undefined : active.label"
        :trailing-icon="collapsed ? undefined : 'i-lucide-chevrons-up-down'"
        :block="!collapsed"
        :ui="{ label: 'min-w-0 flex-1 truncate text-left', trailingIcon: 'ml-auto shrink-0' }"
        color="neutral"
        variant="ghost"
        class="justify-start"
      />
    </UDropdownMenu>
    <div
      v-else
      :aria-label="'Módulo: ' + active.label"
      :title="active.label"
      class="flex min-w-0 items-center gap-2 px-2 font-medium text-muted"
    >
      <UIcon
        :name="active.icon"
        class="size-5 shrink-0"
      />
      <span
        v-if="!collapsed"
        class="truncate"
      >{{ active.label }}</span>
    </div>
  </div>
</template>
