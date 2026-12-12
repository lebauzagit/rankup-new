import type { Schedule } from '../../../../shared/features/ranking/checkpoints'

export function useCompetitionEntries() {
  return useFetch('/api/ranking/entries', { server: false })
}

export function getStanding(entry: string, scope: string, mode: string, history: string, page: number) {
  return $fetch('/api/ranking/me', { query: { entry, scope, mode, page, history: history === 'current' ? undefined : history } })
}

export function setScopeConsent(entry: string, scope: string, enabled: boolean) {
  return $fetch('/api/ranking/consent', { method: 'POST', body: { entry, scope, enabled } })
}

export function useCheckpoints() {
  return useFetch('/api/catalog/ranking-checkpoints', { server: false })
}

export function reviewCheckpoint(data: Schedule, confirmed: boolean) {
  return $fetch('/api/catalog/ranking-checkpoints', {
    method: 'POST', body: confirmed ? { action: 'schedule', data, confirmed } : { action: 'preview', data }
  })
}
