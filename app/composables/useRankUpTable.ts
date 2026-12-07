import type { TableColumn } from '@nuxt/ui'
import { UCheckbox } from '#components'
import type { CsvCell } from '../../shared/utils/table-tools'
import { filterTableRows, getExportRows, toCsv } from '../../shared/utils/table-tools'

export function useRankUpTable<T extends object>(options: {
  rows: () => readonly T[]
  rowKey: (row: T) => string
  rowLabel: (row: T) => string
  searchCells: (row: T) => readonly CsvCell[]
  matches?: (row: T) => boolean
  exportColumns: readonly { header: string, value: (row: T) => CsvCell }[]
  fileName: string
}) {
  const query = ref('')
  const selected = shallowRef(new Set<string>())
  const visibleRows = computed(() => filterTableRows(options.rows(), query.value, options.searchCells, options.matches))
  const selectedCount = computed(() => visibleRows.value.filter(row => selected.value.has(options.rowKey(row))).length)

  watch(visibleRows, (rows) => {
    const visibleKeys = new Set(rows.map(options.rowKey))
    const retained = new Set([...selected.value].filter(key => visibleKeys.has(key)))
    if (retained.size !== selected.value.size) selected.value = retained
  })

  function clearSelection() {
    selected.value = new Set()
  }

  function setSelected(key: string, checked: boolean) {
    const next = new Set(selected.value)
    if (checked) next.add(key)
    else next.delete(key)
    selected.value = next
  }

  const selectionColumn: TableColumn<T> = {
    id: 'selection',
    enableSorting: false,
    enableHiding: false,
    meta: { class: { th: 'w-10', td: 'w-10' } },
    header: () => h(UCheckbox, {
      'modelValue': selectedCount.value === 0 ? false : selectedCount.value === visibleRows.value.length ? true : 'indeterminate',
      'disabled': !visibleRows.value.length,
      'aria-label': 'Seleccionar todas las filas visibles',
      'onUpdate:modelValue': (value) => { selected.value = value === true ? new Set(visibleRows.value.map(options.rowKey)) : new Set() }
    }),
    cell: ({ row }) => h(UCheckbox, {
      'modelValue': selected.value.has(options.rowKey(row.original)),
      'aria-label': 'Seleccionar ' + options.rowLabel(row.original),
      'onUpdate:modelValue': value => setSelected(options.rowKey(row.original), value === true)
    })
  }

  function downloadCsv() {
    const rows = getExportRows(visibleRows.value, selected.value, options.rowKey)
    if (!rows.length) return
    const csv = toCsv(options.exportColumns.map(column => column.header), rows.map(row => options.exportColumns.map(column => column.value(row))))
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = options.fileName + '.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return { query, visibleRows, selectedCount, selectionColumn, clearSelection, downloadCsv }
}
