import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const sourceTypes = new Set(['.vue', '.md', '.mdc', '.html', '.ts', '.tsx', '.js', '.jsx', '.mjs'])
const nativeTable = /<\s*(?:table|caption|thead|tbody|tfoot|tr|th|td|colgroup|col)(?=[\s/>])/i
const nativeRender = /\b(?:h|createVNode|createElementVNode|createElementBlock)\s*\(\s*(['"])(?:table|thead|tbody|tfoot|tr|th|td)\1/
const markdownDivider = /^\s{0,3}\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/

function withoutExamples(source) {
  let fence = ''
  return source.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/u).map((line) => {
    const marker = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line)
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = ''
      return ''
    }
    if (marker) {
      fence = marker[1]
      return ''
    }
    return line
  })
}

function tableViolations(source, extension) {
  const markdown = extension === '.md' || extension === '.mdc'
  const lines = markdown ? withoutExamples(source) : source.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/u)
  return lines.flatMap((line, index) => {
    const rendered = markdown ? line.replace(/(\x60+)[^\x60]*\1/g, '') : line
    if (nativeTable.test(rendered) || (!markdown && nativeRender.test(rendered))) return [index + 1]
    if (markdown && line.includes('|') && lines[index - 1]?.trim() && markdownDivider.test(line)) return [index + 1]
    return []
  })
}

function filesUnder(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return filesUnder(path)
    return entry.isFile() && sourceTypes.has(extname(path)) ? [path] : []
  })
}

test('the table rule distinguishes rendered tables from documented code examples', () => {
  assert.deepEqual(tableViolations('<template><table><tbody/></table></template>', '.vue'), [1])
  assert.deepEqual(tableViolations('h("table", [])', '.ts'), [1])
  assert.deepEqual(tableViolations('Nombre | Estado\n--- | ---\nA | Activo', '.md'), [2])
  assert.deepEqual(tableViolations('| Nombre |\n| --- |\n| A |', '.md'), [2])
  assert.deepEqual(tableViolations('<UTable :data="rows" />', '.vue'), [])
  assert.deepEqual(tableViolations(':::help-data-table\n---\nrows: []\n---\n:::', '.md'), [])
  assert.deepEqual(tableViolations('~~~vue\n<table></table>\n~~~\nUsa \x60<table>\x60 solo como ejemplo.', '.md'), [])
})

test('all RankUp UI and help tables use the Nuxt UI table primitive', () => {
  const violations = ['app', 'content', 'public'].flatMap(dir => filesUnder(join(root, dir))).flatMap((file) => {
    const source = readFileSync(file, 'utf8')
    const extension = extname(file)
    const path = relative(root, file).replaceAll('\\', '/')
    const directUiTable = extension === '.vue' && path !== 'app/components/CustomTable.vue'
      && /<\s*(?:UTable|u-table)(?=[\s/>])/i.test(source.replace(/<!--[\s\S]*?-->/g, ''))
    return [
      ...tableViolations(source, extension).map(line => path + ':' + line),
      ...(directUiTable ? [path + ': use CustomTable instead of UTable directly'] : [])
    ]
  })
  assert.deepEqual(violations, [], 'Usa CustomTable en la aplicación y HelpDataTable en la guía:\n' + violations.join('\n'))
})
