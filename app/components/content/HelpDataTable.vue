<script setup lang="ts">
import type { TableColumn } from '@nuxt/ui'

type HelpRow = { label: string, value: string, emphasis?: boolean }
const props = defineProps<{
  caption: string
  labelHeader: string
  valueHeader: string
  rightAlignValue?: boolean
  rows: HelpRow[]
}>()
const columns = computed<TableColumn<HelpRow>[]>(() => [
  { accessorKey: 'label', header: props.labelHeader },
  {
    accessorKey: 'value',
    header: props.valueHeader,
    meta: props.rightAlignValue ? { class: { th: 'text-end', td: 'text-end tabular-nums' } } : undefined
  }
])
</script>

<template>
  <CustomTable
    readonly
    :data="rows"
    :columns="columns"
    :caption="caption"
    class="my-4 rounded-lg"
    :ui="{ th: 'p-2', td: 'p-2 text-default whitespace-normal' }"
  >
    <template #label-cell="{ row }">
      <strong v-if="row.original.emphasis">{{ row.original.label }}</strong>
      <span v-else>{{ row.original.label }}</span>
    </template>
    <template #value-cell="{ row }">
      <strong v-if="row.original.emphasis">{{ row.original.value }}</strong>
      <span v-else>{{ row.original.value }}</span>
    </template>
  </CustomTable>
</template>
