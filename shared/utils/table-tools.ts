export type CsvCell = string | number | boolean | null | undefined

function normalizeSearch(value: CsvCell) {
  return String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')
}

export function filterTableRows<T>(
  rows: readonly T[],
  query: string,
  searchCells: (row: T) => readonly CsvCell[],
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

function csvCell(value: CsvCell) {
  let text = String(value ?? '')
  // Strings originating in a data cell must not become spreadsheet formulas.
  if (typeof value === 'string' && (/^\s*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text))) text = '\'' + text
  return '"' + text.replaceAll('"', '""') + '"'
}

export function toCsv(headers: readonly string[], rows: readonly (readonly CsvCell[])[]) {
  return '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}
