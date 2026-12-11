<script setup lang="ts" generic="T extends TabsItem">
import type { TabsItem, TabsProps } from '@nuxt/ui'
import type { VNode } from 'vue'

const props = withDefaults(defineProps<{
  items: T[]
  modelValue?: string | number
  defaultValue?: string | number
  inline?: boolean
  dashboardAligned?: boolean
  responsiveActions?: boolean
  unmountOnHide?: boolean
  ui?: TabsProps<T>['ui']
}>(), { unmountOnHide: false })

const emit = defineEmits<{
  'update:modelValue': [value: string | number]
}>()

const slots = defineSlots<{
  'actions'?: () => VNode[]
  'panel-heading'?: () => VNode[]
} & Partial<Record<string, (scope: { item: T, index: number }) => VNode[]>>>()

const panels = computed(() => props.items.map(item => ({ ...item, slot: undefined })))
const tabsUi = computed<TabsProps<T>['ui']>(() => ({
  ...props.ui,
  root: ['min-w-0', props.inline ? 'gap-0' : 'gap-[40px]', props.ui?.root].filter(Boolean).join(' '),
  list: [
    'min-w-0 items-center overflow-x-auto overflow-y-hidden',
    !props.inline && 'gap-x-3 sm:gap-x-4',
    !props.inline && 'sticky top-0 z-10 rankup-sticky-tabs mb-0 min-h-12 bg-default pb-px',
    props.dashboardAligned && 'px-4 sm:px-6',
    props.responsiveActions && slots.actions && 'w-full max-w-full flex-wrap gap-y-1',
    props.ui?.list
  ].filter(Boolean).join(' '),
  trigger: ['shrink-0 whitespace-nowrap', props.dashboardAligned && 'ps-0 pe-1.5', props.ui?.trigger].filter(Boolean).join(' '),
  indicator: [!props.inline && 'bottom-0', props.ui?.indicator].filter(Boolean).join(' ')
}))
</script>

<template>
  <UTabs
    :items="panels"
    :model-value="modelValue"
    :default-value="defaultValue"
    :unmount-on-hide="unmountOnHide"
    :ui="tabsUi"
    activation-mode="manual"
    variant="link"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template
      v-if="slots.actions"
      #list-trailing
    >
      <div
        class="ms-auto flex items-center"
        :class="responsiveActions ? 'min-w-0 max-w-full flex-wrap justify-end gap-2 py-1 *:max-w-full' : 'shrink-0 ps-2'"
      >
        <slot name="actions" />
      </div>
    </template>
    <template #content="{ item, index }">
      <slot name="panel-heading" />
      <slot
        :name="items[index]?.slot ?? 'content'"
        :item="items[index] ?? item"
        :index="index"
      >
        {{ item.content }}
      </slot>
    </template>
  </UTabs>
</template>
