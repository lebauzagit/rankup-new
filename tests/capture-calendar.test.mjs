import assert from 'node:assert/strict'
import { test } from 'node:test'
import { annualCapturePeriods, expectedSystematics } from '../shared/utils/capture-calendar.ts'
import { catalogPlanSchema } from '../shared/types/catalog.ts'

const months = ['2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06']

test('annual capture has seven monthly forms, two partials and a June closure captured in July', () => {
  const periods = annualCapturePeriods(months)
  assert.equal(periods.length, 10)
  assert.deepEqual(periods.filter(p => p.kind === 'systematic').map(p => p.month), [months[0], months[1], months[2], months[4], months[5], months[6], months[8]])
  assert.equal(periods[3].coverageStart, '2026-09-01')
  assert.equal(periods[3].coverageEnd, '2026-12-31')
  assert.equal(periods[7].coverageStart, '2027-01-01')
  assert.equal(periods[9].coverageEnd, '2027-06-30')
  assert.equal(periods[9].captureDate, '2027-07-05')
  assert.deepEqual(expectedSystematics(months, true), [1, 1, 1, 0, 1, 1, 1, 0, 1, 0])
  assert.deepEqual(expectedSystematics(months, false), months.map(() => 1))
})

test('invalid or nonannual months cannot silently create an annual calendar', () => {
  assert.deepEqual(annualCapturePeriods([]), [])
  assert.deepEqual(annualCapturePeriods([...months].reverse()), [])
  assert.deepEqual(annualCapturePeriods(months.slice(0, 9)), [])
})

test('capture dates are adjustable, complete, ordered and limited to their course', () => {
  const plan = { months, subjects: [{ label: 'Español', systematics: expectedSystematics(months, true), partials: 2, final: true }],
    captureDates: annualCapturePeriods(months).map(p => ({ key: p.key, date: p.captureDate })) }
  plan.captureDates[9].date = '2027-07-02'
  assert.equal(catalogPlanSchema.safeParse(plan).success, true)
  for (const date of ['2027-02-30', '2028-07-02', '2027-04-01']) {
    assert.equal(catalogPlanSchema.safeParse({ ...plan, captureDates: plan.captureDates.map((p, i) => i === 9 ? { ...p, date } : p) }).success, false)
  }
  assert.equal(catalogPlanSchema.safeParse({ ...plan, captureDates: plan.captureDates.slice(1) }).success, false)
  assert.equal(catalogPlanSchema.safeParse({ ...plan, captureDates: plan.captureDates.map((p, i) => i === 9 ? plan.captureDates[0] : p) }).success, false)
  const { captureDates: _, ...legacy } = plan
  assert.equal(_.length, 10)
  assert.equal(catalogPlanSchema.safeParse({ ...legacy, subjects: [{ ...legacy.subjects[0], systematics: months.map(() => 1) }] }).success, true)
})
