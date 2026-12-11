import type { CatalogPlan } from '~~/shared/types/catalog'

type PlanKey = { grade: string, period: string, revision: number }
type PlanChange = PlanKey & ({ action: 'save', plan: CatalogPlan } | { action: 'activate' })

export function useAcademicPlansCatalog() {
  return useFetch('/api/catalog', { key: 'academic-plans:catalog' })
}

export function updateAcademicPlan(body: PlanChange) {
  return $fetch('/api/catalog', { method: 'POST', body })
}
