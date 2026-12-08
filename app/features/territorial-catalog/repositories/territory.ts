export type SchoolRegistration = { municipalityId: string, schoolCode: string, name: string, source: string }
export type ClassroomLink = { classroomId: string, schoolId: string, confirmed: true, verifiedSchool?: { schoolCode: string, municipalityId: string } }
export type SchoolEdit = Omit<SchoolRegistration, 'municipalityId'> & { schoolId: string }
export type SchoolDeletion = { schoolId: string, confirmed: true }
export type TerritorialAction = ({ action: 'school' } & SchoolRegistration) | ({ action: 'link' } & ClassroomLink)
  | ({ action: 'edit_school' } & SchoolEdit) | ({ action: 'delete_school' } & SchoolDeletion)

export function useTerritorialCatalog() {
  return useFetch('/api/catalog/territory', { key: 'territorial-catalog' })
}

export type TerritorialCatalog = Awaited<ReturnType<typeof useTerritorialCatalog>>

export function saveTerritorialEntry(body: TerritorialAction) {
  return $fetch('/api/catalog/territory', { method: 'POST', body })
}
