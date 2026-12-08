<script setup lang="ts">
import type { BreadcrumbItem } from '@nuxt/ui'

const props = withDefaults(defineProps<{
  items: BreadcrumbItem[]
  previousTo?: string
  nextTo?: string
  previousLabel?: string
  nextLabel?: string
  busy?: boolean
}>(), {
  previousLabel: 'Elemento anterior',
  nextLabel: 'Elemento siguiente'
})

const navigation = computed(() => [
  { icon: 'i-lucide-chevron-left', label: props.previousLabel, to: props.previousTo },
  { icon: 'i-lucide-chevron-right', label: props.nextLabel, to: props.nextTo }
])
</script>

<template>
  <div
    class="sticky top-0 z-20 flex h-(--rankup-detail-breadcrumb-height) min-w-0 items-center justify-between gap-2 border-b border-default bg-default px-4 sm:px-6"
    data-detail-breadcrumb
  >
    <UBreadcrumb
      aria-label="Ruta de navegación"
      :items="items"
      class="min-w-0"
      :ui="{ list: 'min-w-0 gap-1 sm:gap-2', item: 'min-w-0', link: 'min-w-0', linkLabel: 'truncate' }"
    />
    <div
      class="flex shrink-0 items-center gap-1"
      role="group"
      aria-label="Navegar por los resultados"
    >
      <UTooltip
        v-for="action in navigation"
        :key="action.icon"
        :text="action.label"
      >
        <span class="inline-flex">
          <UButton
            :to="busy ? undefined : action.to"
            :icon="action.icon"
            :aria-label="action.label"
            :disabled="busy || !action.to"
            color="neutral"
            variant="ghost"
          />
        </span>
      </UTooltip>
    </div>
  </div>
</template>
