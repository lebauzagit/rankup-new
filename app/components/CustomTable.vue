<script setup lang="ts" generic="T extends object">
import type { TableColumn, TableProps, TableRow } from '@nuxt/ui'
import { UCheckbox } from '#components'
import type { TableExportColumn, TableFilter, TableFilterValues, TableViewContext } from '../../shared/utils/table-tools'
import { applyTableFilters, getExportRows, paginateTableRows, TABLE_PAGE_SIZE } from '../../shared/utils/table-tools'

const props = defineProps<{
  data: T[]
  columns: TableColumn<T>[]
  caption: string
  title?: string
  empty?: string
  rowKey?: (row: T, index: number) => string
  rowLabel?: (row: T) => string
  onRowSelect?: (event: Event, row: TableRow<T>) => void
  filters?: TableFilter<T>[]
  exportColumns?: TableExportColumn<T>[]
  fileName?: string
  selectionScope?: string | number
  selectable?: (row: T) => boolean
  selectionDisabled?: boolean
  readonly?: boolean
  remoteTotal?: number
  columnChooser?: boolean
  ui?: TableProps<T>['ui']
}>()
const slots = defineSlots<Record<`${string}-cell`, (props: { row: TableRow<T> }) => unknown>>()
const toast = useToast()
const filtersOpen = ref(false)
const columnVisibility = ref<Record<string, boolean>>({})
const exportOpen = ref(false)
const exporting = ref(false)
const format = ref<'xlsx' | 'pdf'>('xlsx')
const tableContext = defineModel<TableViewContext>('viewContext', { default: () => ({ filters: {}, page: 1 }) })
const remotePage = defineModel<number>('remotePage', { default: 1 })
const remote = computed(() => props.readonly && props.remoteTotal !== undefined)
const totalRows = computed(() => remote.value ? props.remoteTotal ?? 0 : visible.value.length)
const applied = computed(() => tableContext.value.filters)
const draft = ref<TableFilterValues>({})
const selected = defineModel<Set<string>>('selection', { default: () => new Set<string>() })
const page = computed({
  get: () => tableContext.value.page,
  set: (page) => {
    if (page !== tableContext.value.page) tableContext.value = { ...tableContext.value, page }
  }
})
let dialogTrigger: HTMLElement | null = null
const filters = computed(() => props.readonly ? [] : props.filters ?? [])
const filterTabs = computed(() => filters.value.map(filter => ({ label: filter.label, value: filter.id, filter })))
const activeFilters = computed(() => Object.values(applied.value).filter(value => typeof value === 'string' ? value.trim() : value?.length).length)
const visible = computed(() => applyTableFilters(props.data, filters.value, applied.value))
const paginated = computed(() => paginateTableRows(visible.value, page.value))
const currentPage = computed({
  get: () => remote.value ? remotePage.value : page.value,
  set: (value: number) => {
    if (remote.value) remotePage.value = value
    else page.value = value
  }
})
const cellSlots = computed(() => Object.keys(slots).filter(name => name.endsWith('-cell')) as `${string}-cell`[])
const ids = computed(() => new Map(props.data.map((row, index) => [toRaw(row), props.rowKey?.(row, index) ?? String(index)])))
const key = (row: T) => ids.value.get(toRaw(row)) ?? ''
const selectedCount = computed(() => visible.value.filter(row => selected.value.has(key(row))).length)
const columnChoices = computed(() => props.readonly || !props.columnChooser
  ? []
  : props.columns.flatMap((column) => {
      const id = column.id ?? ('accessorKey' in column && typeof column.accessorKey === 'string' ? column.accessorKey.replaceAll('.', '_') : '')
      return id && typeof column.header === 'string'
        ? [{ id, label: column.header, locked: column.enableHiding === false }]
        : []
    }))
const showColumnChooser = computed(() => columnChoices.value.some(column => !column.locked))
const visibleColumnCount = computed(() => columnChoices.value.filter(column => columnVisibility.value[column.id] !== false).length)
const hasTableActions = computed(() => !props.readonly && !!(selectedCount.value || filters.value.length || showColumnChooser.value || props.exportColumns?.length))

function columnLocked(column: { id: string, locked: boolean }) {
  return column.locked || (columnVisibility.value[column.id] !== false && visibleColumnCount.value <= 1)
}

function setColumnVisible(column: { id: string, locked: boolean }, visible: boolean) {
  if (!columnLocked(column)) columnVisibility.value = { ...columnVisibility.value, [column.id]: visible }
}
const pageSelectedCount = computed(() => paginated.value.rows.filter(row => selected.value.has(key(row))).length)
const exportableRows = computed(() => getExportRows(visible.value, selected.value, key))

watch(() => props.selectionScope, () => {
  selected.value = new Set()
  tableContext.value = { filters: {}, page: 1 }
})
watch(visible, (rows) => {
  page.value = paginateTableRows(rows, page.value).page
  const visibleKeys = new Set(rows.map(key))
  selected.value = new Set([...selected.value].filter(id => visibleKeys.has(id)))
})

function setSelected(rows: T[], checked: boolean) {
  const next = new Set(selected.value)
  for (const row of rows) {
    if (checked && !props.selectionDisabled && (props.selectable?.(row) ?? true)) next.add(key(row))
    else next.delete(key(row))
  }
  selected.value = next
}

const selectionColumn: TableColumn<T> = {
  id: 'selection',
  meta: { class: { th: 'w-10', td: 'w-10' } },
  header: () => h(UCheckbox, {
    'modelValue': pageSelectedCount.value === 0 ? false : pageSelectedCount.value === paginated.value.rows.length ? true : 'indeterminate',
    'disabled': props.selectionDisabled || !paginated.value.rows.some(row => props.selectable?.(row) ?? true),
    'aria-label': 'Seleccionar todas las filas de esta página',
    'onUpdate:modelValue': value => setSelected(paginated.value.rows, value === true)
  }),
  cell: ({ row }) => h(UCheckbox, {
    'modelValue': selected.value.has(key(row.original)),
    'disabled': props.selectionDisabled || !(props.selectable?.(row.original) ?? true),
    'aria-label': 'Seleccionar ' + (props.rowLabel?.(row.original) ?? 'fila ' + (paginated.value.first + row.index)),
    'onUpdate:modelValue': value => setSelected([row.original], value === true)
  })
}
const columns = computed(() => props.readonly ? props.columns : [selectionColumn, ...props.columns])

function rememberTrigger(event: MouseEvent) {
  dialogTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
}

function restoreFocus() {
  if (dialogTrigger?.isConnected) dialogTrigger.focus()
  dialogTrigger = null
}

function editFilters(event: MouseEvent) {
  rememberTrigger(event)
  draft.value = { ...applied.value }
  filtersOpen.value = true
}

function applyFilters() {
  tableContext.value = { filters: { ...draft.value }, page: 1 }
  filtersOpen.value = false
}

function filterOptions(filter: Extract<TableFilter<T>, { kind: 'choice' }>) {
  return filter.options ?? [...new Set(props.data.map(filter.value))]
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
    .map(value => ({ label: value, value }))
}

function textValue(id: string) {
  const value = draft.value[id]
  return typeof value === 'string' ? value : ''
}

function choiceValue(id: string) {
  const value = draft.value[id]
  return Array.isArray(value) ? value : []
}

async function exportData() {
  const fields = props.exportColumns
  const rows = exportableRows.value
  if (!fields?.length || !rows.length || exporting.value) return
  exporting.value = true
  try {
    const { downloadTable } = await import('../utils/table-export')
    await downloadTable(format.value, props.fileName ?? 'rankup-tabla', props.caption, fields.map(field => field.header),
      rows.map(row => fields.map(field => field.value(row))))
    exportOpen.value = false
  } catch {
    toast.add({ title: 'No se pudo exportar la tabla. Intenta de nuevo.', color: 'error' })
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div class="w-full min-w-0">
    <div
      v-if="title || hasTableActions"
      class="flex min-w-0 items-center justify-between gap-2 border-b border-default px-3 py-2"
    >
      <h2
        v-if="title"
        class="min-w-0 wrap-break-word font-semibold"
      >
        {{ title }}
      </h2>
      <div
        v-if="hasTableActions"
        class="ms-auto flex shrink-0 items-center gap-1"
      >
        <UTooltip
          v-if="selectedCount"
          text="Quitar selección"
        >
          <UButton
            icon="i-lucide-list-x"
            aria-label="Quitar selección"
            color="neutral"
            variant="ghost"
            @click="selected = new Set()"
          />
        </UTooltip>
        <UTooltip
          v-if="filters.length"
          :text="activeFilters ? 'Filtros (' + activeFilters + ' activos)' : 'Filtros'"
        >
          <UButton
            icon="i-lucide-list-filter"
            :aria-label="activeFilters ? 'Filtros, ' + activeFilters + ' activos' : 'Filtros'"
            :color="activeFilters ? 'primary' : 'neutral'"
            :variant="activeFilters ? 'soft' : 'ghost'"
            aria-haspopup="dialog"
            @click="editFilters"
          />
        </UTooltip>
        <UPopover
          v-if="showColumnChooser"
          :content="{ align: 'end' }"
        >
          <UTooltip text="Columnas">
            <UButton
              icon="i-lucide-columns-3"
              aria-label="Columnas"
              color="neutral"
              variant="ghost"
            />
          </UTooltip>
          <template #content>
            <div class="min-w-44 p-3">
              <fieldset class="space-y-2">
                <legend class="mb-2 text-sm font-semibold">
                  Columnas visibles
                </legend>
                <UCheckbox
                  v-for="column in columnChoices"
                  :key="column.id"
                  :label="column.label"
                  :model-value="columnVisibility[column.id] !== false"
                  :disabled="columnLocked(column)"
                  @update:model-value="setColumnVisible(column, $event === true)"
                />
              </fieldset>
              <UButton
                v-if="visibleColumnCount < columnChoices.length"
                class="mt-3"
                color="neutral"
                variant="ghost"
                size="xs"
                label="Mostrar todas"
                @click="columnVisibility = {}"
              />
            </div>
          </template>
        </UPopover>
        <UTooltip
          v-if="exportColumns?.length"
          text="Exportar tabla"
        >
          <UButton
            icon="i-lucide-download"
            aria-label="Exportar tabla"
            color="neutral"
            variant="ghost"
            :disabled="!exportableRows.length"
            aria-haspopup="dialog"
            @click="rememberTrigger($event); exportOpen = true"
          />
        </UTooltip>
      </div>
    </div>

    <UTable
      v-model:column-visibility="columnVisibility"
      :data="paginated.rows"
      :columns="columns"
      :get-row-id="key"
      :caption="caption"
      :empty="empty ?? 'No hay filas que coincidan con los filtros.'"
      :ui="ui"
      :on-select="onRowSelect"
      class="w-full min-w-0"
    >
      <template
        v-for="name in cellSlots"
        :key="name"
        #[name]="cell"
      >
        <slot
          :name="name"
          v-bind="cell"
        />
      </template>
    </UTable>

    <div
      v-if="!readonly || totalRows > TABLE_PAGE_SIZE"
      class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-default px-3 py-2"
    >
      <p
        aria-live="polite"
        class="text-sm text-muted"
      >
        <template v-if="remote">
          Filas {{ (remotePage - 1) * TABLE_PAGE_SIZE + 1 }}–{{ (remotePage - 1) * TABLE_PAGE_SIZE + visible.length }} de {{ totalRows }}
        </template>
        <template v-else>
          {{ selectedCount ? selectedCount + ' de ' + visible.length + ' filas seleccionadas' : visible.length ? 'Filas ' + paginated.first + '–' + paginated.last + ' de ' + visible.length : '0 filas' }}
        </template>
      </p>
      <UPagination
        v-if="totalRows > TABLE_PAGE_SIZE"
        v-model:page="currentPage"
        :total="totalRows"
        :items-per-page="TABLE_PAGE_SIZE"
        :sibling-count="0"
        size="sm"
        aria-label="Paginación de la tabla"
      />
    </div>

    <UModal
      v-if="filters.length"
      v-model:open="filtersOpen"
      title="Filtros"
      description="Configura cada filtro y pulsa Aplicar filtros."
      @after:leave="restoreFocus"
    >
      <template #body>
        <CustomTabs
          :items="filterTabs"
          :default-value="filterTabs[0]?.value"
          inline
          unmount-on-hide
          :ui="{ content: 'pt-3' }"
        >
          <template #content="{ item }">
            <UFormField :label="item.label">
              <UInput
                v-if="item.filter.kind === 'text'"
                :model-value="textValue(item.value)"
                icon="i-lucide-search"
                placeholder="Buscar…"
                class="w-full"
                @update:model-value="draft[item.value] = String($event ?? '')"
              />
              <USelectMenu
                v-else
                :model-value="choiceValue(item.value)"
                :items="filterOptions(item.filter)"
                value-key="value"
                multiple
                placeholder="Todos"
                class="w-full"
                @update:model-value="draft[item.value] = $event"
              />
            </UFormField>
          </template>
        </CustomTabs>
      </template>
      <template #footer>
        <UButton
          label="Restablecer"
          color="neutral"
          variant="ghost"
          @click="draft = {}"
        />
        <UButton
          label="Cancelar"
          color="neutral"
          variant="outline"
          @click="filtersOpen = false"
        />
        <UButton
          label="Aplicar filtros"
          @click="applyFilters"
        />
      </template>
    </UModal>

    <UModal
      v-if="!readonly && exportColumns?.length"
      v-model:open="exportOpen"
      title="Exportar tabla"
      :description="selectedCount ? 'Se exportarán ' + exportableRows.length + ' filas seleccionadas.' : 'Se exportarán las ' + exportableRows.length + ' filas de la consulta filtrada.'"
      :dismissible="!exporting"
      :close="!exporting"
      @after:leave="restoreFocus"
    >
      <template #body>
        <URadioGroup
          v-model="format"
          legend="Formato"
          :items="[{ label: 'Excel (.xlsx)', value: 'xlsx' }, { label: 'PDF (.pdf)', value: 'pdf' }]"
        />
      </template>
      <template #footer>
        <UButton
          label="Cancelar"
          color="neutral"
          variant="outline"
          :disabled="exporting"
          @click="exportOpen = false"
        />
        <UButton
          icon="i-lucide-download"
          label="Descargar"
          :loading="exporting"
          :disabled="!exportableRows.length"
          @click="exportData"
        />
      </template>
    </UModal>
  </div>
</template>
