export function useOfficialRanking(selected: Ref<string | undefined>, cycle: Ref<string | undefined>) {
  return useFetch('/api/ranking', {
    server: false,
    query: computed(() => ({ ...(selected.value ? { board: selected.value } : {}), ...(cycle.value ? { cycle: cycle.value } : {}) }))
  })
}

export function saveRankingParticipation(enrollmentId: string, optedIn: boolean, boardId?: string, cycleId?: string) {
  return $fetch('/api/ranking/preferences', { method: 'POST', body: { enrollmentId, optedIn, boardId, cycleId } })
}

export function useMunicipalRankingCatalog() {
  return useLazyFetch('/api/catalog/territory', { server: false })
}

export function fetchMunicipalRanking(query: { municipality: string, grade: string, period: string }) {
  return $fetch('/api/catalog/municipal-preview', { query })
}

export type SchoolRankingChange
  = | { action: 'create', classroomIds: string[] }
    | { action: 'preview', boardId: string }
    | { action: 'publish', boardId: string, eligible: number, confirmed: true }

export function useSchoolRankings() {
  return useFetch('/api/catalog/school-rankings')
}

export function saveSchoolRanking(body: SchoolRankingChange) {
  return $fetch('/api/catalog/school-rankings', { method: 'POST', body })
}
