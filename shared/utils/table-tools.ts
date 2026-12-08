export type TableCell = string | number | boolean | null | undefined

function normalizeSearch(value: TableCell) {
  return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
}

export function filterTableRows<T>(
  rows: readonly T[],
  query: string,
  searchCells: (row: T) => readonly TableCell[],
  matches: (row: T) => boolean = () => true
): T[] {
  const words = normalizeSearch(query).trim().split(/\s+/u).filter(Boolean)
  return rows.filter((row) => {
    if (!matches(row)) return false
    if (!words.length) return true
    const text = searchCells(row).map(normalizeSearch).join(' ')
    return words.every(word => text.includes(word))
  })
}

export function getExportRows<T>(visible: readonly T[], selected: ReadonlySet<string>, rowKey: (row: T) => string): T[] {
  return selected.size ? visible.filter(row => selected.has(rowKey(row))) : [...visible]
}

export const TABLE_PAGE_SIZE = 10

export type TableFilter<T> = {
  id: string
  label: string
} & (
  | { kind: 'text', values: (row: T) => readonly TableCell[] }
  | { kind: 'choice', value: (row: T) => string, options?: { label: string, value: string }[] }
)

export type TableFilterValues = Record<string, string | string[] | undefined>
export type TableExportColumn<T> = { header: string, value: (row: T) => TableCell }

export function applyTableFilters<T>(rows: readonly T[], filters: readonly TableFilter<T>[], values: TableFilterValues): T[] {
  return filters.reduce<T[]>((visible, filter) => {
    const value = values[filter.id]
    if (filter.kind === 'text') return typeof value === 'string' ? filterTableRows(visible, value, filter.values) : visible
    if (!Array.isArray(value) || !value.length) return visible
    const chosen = new Set(value)
    return visible.filter(row => chosen.has(filter.value(row)))
  }, [...rows])
}

export function paginateTableRows<T>(rows: readonly T[], requestedPage: number) {
  const lastPage = Math.max(1, Math.ceil(rows.length / TABLE_PAGE_SIZE))
  const page = Math.min(lastPage, Math.max(1, Math.floor(requestedPage) || 1))
  const offset = (page - 1) * TABLE_PAGE_SIZE
  return {
    page,
    rows: rows.slice(offset, offset + TABLE_PAGE_SIZE),
    first: rows.length ? offset + 1 : 0,
    last: Math.min(offset + TABLE_PAGE_SIZE, rows.length)
  }
}

export interface TableViewContext {
  filters: TableFilterValues
  page: number
}
