import type { SubjectCatalogChange } from '~~/shared/types/subject-catalog'

export function useSubjectCatalog() {
  return useFetch('/api/catalog/subjects', { key: 'academic-plans:subjects' })
}

export function saveSubjectCatalogEntry(body: SubjectCatalogChange) {
  return $fetch('/api/catalog/subjects', { method: 'POST', body })
}
