import type { CatalogRecord } from '~~/shared/types/catalog'

export type PlanTab = 'draft' | 'active'
export type PlanLocation = { kind: 'list' } | { kind: 'invalid' } | { kind: 'record', grade: string, period: string }

export const planListPath = '/catalog'

export function academicPlanPath(record: Pick<CatalogRecord, 'grade_label' | 'period_key'>) {
  const query = new URLSearchParams({ grade: record.grade_label, period: record.period_key })
  return planListPath + '?' + query.toString()
}

export function academicPlanLocation(query: Record<string, unknown>): PlanLocation {
  if (query.new === undefined && typeof query.grade === 'string' && query.grade.trim()
    && typeof query.period === 'string' && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(query.period)) {
    return { kind: 'record', grade: query.grade, period: query.period }
  }
  if (query.grade !== undefined || query.period !== undefined) return { kind: 'invalid' }
  return { kind: 'list' }
}

export function plansForTab<T extends Pick<CatalogRecord, 'activated_at'>>(plans: T[], tab: PlanTab) {
  return plans.filter(plan => Boolean(plan.activated_at) === (tab === 'active'))
}

export function planKey(record: Pick<CatalogRecord, 'grade_label' | 'period_key'>) {
  return JSON.stringify([record.grade_label, record.period_key])
}
