import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inflateRawSync } from 'node:zlib'
import { buildTableFile } from '../app/utils/table-export.ts'

function readZipEntry(zip, name) {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]))
  assert.ok(end >= 0, 'ZIP central directory is present')
  const count = zip.readUInt16LE(end + 10)
  let entry = zip.readUInt32LE(end + 16)
  for (let i = 0; i < count; i++) {
    const length = zip.readUInt16LE(entry + 28)
    if (zip.toString('utf8', entry + 46, entry + 46 + length) === name) {
      const local = zip.readUInt32LE(entry + 42)
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
      const bytes = zip.subarray(start, start + zip.readUInt32LE(entry + 20))
      return (zip.readUInt16LE(entry + 10) === 8 ? inflateRawSync(bytes) : bytes).toString('utf8')
    }
    entry += 46 + length + zip.readUInt16LE(entry + 30) + zip.readUInt16LE(entry + 32)
  }
  assert.fail('Missing entry: ' + name)
}

test('Excel export creates an XLSX with numbers and literal strings, not formula cells', async () => {
  const blob = await buildTableFile('xlsx', 'Aulas de prueba', ['Aula', 'Supervisores'], [['=1+1', 2], ['Décimo', 0]])
  const zip = Buffer.from(await blob.arrayBuffer())
  assert.equal(zip.toString('ascii', 0, 2), 'PK')
  const sheet = readZipEntry(zip, 'xl/worksheets/sheet1.xml')
  assert.match(sheet, /<v>2<\/v>/)
  assert.doesNotMatch(sheet, /<f(?:\s|>)/)
  const strings = sheet.includes('Décimo') ? sheet : readZipEntry(zip, 'xl/sharedStrings.xml')
  assert.match(strings, /Décimo/)
  assert.match(strings, /=1\+1/)
})

test('PDF export generates a PDF that spans pages for a large table', async () => {
  const rows = Array.from({ length: 90 }, (_, i) => ['Décimo ' + (i + 1), 2])
  const blob = await buildTableFile('pdf', 'Aulas de prueba', ['Aula', 'Supervisores'], rows)
  const data = Buffer.from(await blob.arrayBuffer()).toString('latin1')
  assert.match(data, /^%PDF-/)
  assert.ok((data.match(/\/Type \/Page\b/g) ?? []).length > 1)
})
