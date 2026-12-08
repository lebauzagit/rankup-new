<script setup lang="ts" generic="T extends { id: string }">
import type { TableColumn, TableRow } from '@nuxt/ui'
import type { TableFilter, TableExportColumn, TableViewContext } from '~~/shared/utils/table-tools'

defineProps<{
  rows: T[]
  columns: TableColumn<T>[]
  filters: TableFilter<T>[]
  exportColumns: TableExportColumn<T>[]
  title: string
  fileName: string
  empty: string
  selectionScope?: string
  onRowSelect?: (event: Event, row: TableRow<T>) => void
}>()
const viewContext = defineModel<TableViewContext>('viewContext', { default: () => ({ filters: {}, page: 1 }) })
</script>

<template>
  <UCard :ui="{ root: 'ring-inset', body: 'p-0 sm:p-0' }">
    <CustomTable
      v-model:view-context="viewContext"
      :data="rows"
      :on-row-select="onRowSelect"
      :columns="columns"
      :caption="title"
      :title="title"
      :row-key="row => row.id"
      :filters="filters"
      :export-columns="exportColumns"
      :file-name="fileName"
      :empty="empty"
      :selection-scope="selectionScope"
      :ui="{ base: 'w-full', th: 'p-3', td: 'p-3 text-default', tr: 'data-[selectable=true]:cursor-pointer focus-within:bg-elevated/60' }"
      column-chooser
    >
      <template
        v-if="$slots['name-cell']"
        #name-cell="scope"
      >
        <slot
          name="name-cell"
          v-bind="scope"
        />
      </template>
    </CustomTable>
  </UCard>
</template>
