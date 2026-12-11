import { academicCourseFromYear } from './academic-course.ts'

export interface CapturePeriod {
  key: string
  label: string
  kind: 'systematic' | 'partial' | 'final'
  month?: string
  partial?: number
  coverageStart: string
  coverageEnd: string
  captureDate: string
}

const monthName = (month: string) => new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(month + '-01T12:00:00Z'))
const monthEnd = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10)

export function annualCapturePeriods(months: readonly string[]): CapturePeriod[] {
  const course = academicCourseFromYear(months[0]?.slice(0, 4) ?? '')
  if (!course || months.length !== 10 || months.some((month, i) => month !== course.months[i])) return []
  const year = Number(months[0]!.slice(0, 4))
  const systematic = (i: number): CapturePeriod => {
    const month = months[i]!
    return { key: 'systematic-' + month, label: 'Sistemáticas de ' + monthName(month), kind: 'systematic', month,
      coverageStart: month + '-01', coverageEnd: monthEnd(month), captureDate: monthEnd(month) }
  }
  const partial = (number: number, from: number, to: number): CapturePeriod => ({
    key: 'partial-' + number, label: number === 1 ? 'Primer parcial' : 'Segundo parcial', kind: 'partial', partial: number,
    coverageStart: months[from] + '-01', coverageEnd: monthEnd(months[to]!), captureDate: months[to] + '-21'
  })
  return [systematic(0), systematic(1), systematic(2), partial(1, 0, 3), systematic(4), systematic(5), systematic(6), partial(2, 4, 7), systematic(8),
    { key: 'final', label: 'Evaluaciones finales', kind: 'final', coverageStart: months[8] + '-01', coverageEnd: monthEnd(months[9]!), captureDate: (year + 1) + '-07-05' }]
}

export function expectedSystematics(months: readonly string[], scheduled: boolean): number[] {
  const systematicMonths = new Set(annualCapturePeriods(months).filter(period => period.kind === 'systematic').map(period => period.month))
  return months.map(month => scheduled ? Number(systematicMonths.has(month)) : 1)
}
