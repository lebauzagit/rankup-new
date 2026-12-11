import type { TableCell } from '../../shared/utils/table-tools'

export async function buildTableFile(
  format: 'xlsx' | 'pdf',
  title: string,
  headers: string[],
  rows: TableCell[][]
): Promise<Blob> {
  if (format === 'xlsx') {
    const { default: writeExcelFile } = await import('write-excel-file/browser')
    // Strings are literal spreadsheet cells, never formula objects.
    const data = [headers.map(header => ({ value: header, fontWeight: 'bold' as const })), ...rows.map(row => row.map(value => value ?? null))]
    const columns = headers.map((header, index) => ({
      width: Math.min(40, Math.max(14, header.length + 2, ...rows.map(row => String(row[index] ?? '').length + 2)))
    }))
    return await writeExcelFile(data, { sheet: 'RankUp', columns, stickyRowsCount: 1 })
  }

  const [{ default: pdfMake }, { default: fonts }] = await Promise.all([
    import('pdfmake/build/pdfmake.js'),
    import('pdfmake/build/vfs_fonts.js')
  ])
  pdfMake.addVirtualFileSystem(fonts)
  return await pdfMake.createPdf({
    info: { title },
    pageSize: 'A4',
    pageOrientation: headers.length > 4 ? 'landscape' : 'portrait',
    defaultStyle: { fontSize: 9 },
    content: [
      { text: title, bold: true, fontSize: 15, margin: [0, 0, 0, 12] },
      {
        layout: 'lightHorizontalLines',
        table: {
          headerRows: 1,
          widths: headers.map(() => '*'),
          body: [headers.map(header => ({ text: header, bold: true })), ...rows.map(row => row.map(value => String(value ?? '')))]
        }
      }
    ]
  }).getBlob()
}

export async function downloadTable(format: 'xlsx' | 'pdf', fileName: string, title: string, headers: string[], rows: TableCell[][]) {
  const blob = await buildTableFile(format, title, headers, rows)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName + '.' + format
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
