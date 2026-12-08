import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { cubanMunicipalityOptions, cubanProvinceOptions, suggestedCubanProvince } from '../shared/utils/cuba-territory.ts'

const migrations = new URL('../supabase/migrations/', import.meta.url)
const name = readdirSync(migrations).find(file => file.endsWith('_rankup_cuba_municipalities.sql'))
const sql = readFileSync(new URL(name, migrations), 'utf8')
const rows = [...sql.matchAll(/\('([0-9]{2})', '([^']+)', '([0-9]{4})', '([^']+)'\)/g)]
  .map(([, region_code, region_name, municipality_code, name]) => ({
    id: municipality_code, country_code: 'CU', region_code, region_name, municipality_code, name
  }))

test('covers all 15 provinces and 168 distinct municipalities including the special municipality', () => {
  assert.equal(rows.length, 168)
  assert.equal(new Set(rows.map(row => row.id)).size, 168)
  const provinces = cubanProvinceOptions(rows)
  assert.equal(provinces.filter(option => option.value !== '40').length, 15)
  assert.equal(provinces.find(option => option.value === '40')?.label, 'Isla de la Juventud (municipio especial)')
  assert.deepEqual(cubanMunicipalityOptions(rows, '40'), [{ value: '4001', label: 'Isla de la Juventud' }])
})

test('changing province never surfaces a municipality from the previous province', () => {
  assert.deepEqual(cubanMunicipalityOptions(rows), [])
  const tunas = cubanMunicipalityOptions(rows, '31')
  const havana = cubanMunicipalityOptions(rows, '23')
  assert.equal(tunas.length, 8)
  assert.equal(havana.length, 15)
  assert.ok(tunas.some(item => item.label === 'Jesús Menéndez'))
  assert.ok(havana.some(item => item.label === 'Playa'))
  assert.equal(havana.some(item => tunas.some(old => old.value === item.value)), false)
})

test('starts in a province only when schools identify one official province', () => {
  const qa = { id: 'qa', country_code: 'CU', region_code: 'QA', region_name: 'QA', municipality_code: 'QA-DEMO', name: 'Demo' }
  assert.equal(suggestedCubanProvince([...rows, qa], ['3103', '3101', 'qa']), '31')
  assert.equal(suggestedCubanProvince(rows, ['3103', '2301']), undefined)
  assert.equal(suggestedCubanProvince([qa], ['qa']), undefined)
})

test('includes the 11 municipalities of both Artemisa and Mayabeque as distinct provinces', () => {
  const provinces = cubanProvinceOptions(rows)
  assert.equal(provinces.find(item => item.value === '22')?.label, 'Artemisa')
  assert.equal(provinces.find(item => item.value === '24')?.label, 'Mayabeque')
  const artemisa = cubanMunicipalityOptions(rows, '22')
  const mayabeque = cubanMunicipalityOptions(rows, '24')
  assert.equal(artemisa.length, 11)
  assert.equal(mayabeque.length, 11)
  assert.ok(artemisa.some(item => item.value === '2208' && item.label === 'Alquízar'))
  assert.ok(mayabeque.some(item => item.value === '2402' && item.label === 'San José de las Lajas'))
  assert.ok(mayabeque.every(item => item.value.startsWith('24')))
  assert.ok(artemisa.every(item => item.value.startsWith('22')))
})
