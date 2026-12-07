type CreateClassroom
  = { action: 'create', grade: string, period: string, school: string, label: string }

export type ChangeClassroom
  = | { action: 'assign', classroomId: string, email: string }
    | { action: 'admissions', classroomId: string, open: boolean }
    | { action: 'availability', classroomId: string, disabled: boolean }

export function useClassroomCatalog(view: 'list' | 'detail') {
  return useFetch('/api/catalog/classrooms', { key: 'classroom-catalog:' + view })
}

export type ClassroomCatalog = Awaited<ReturnType<typeof useClassroomCatalog>>

export function reloadClassrooms() {
  return $fetch('/api/catalog/classrooms')
}

export function updateClassroom(body: CreateClassroom | ChangeClassroom) {
  return $fetch('/api/catalog/classrooms', { method: 'POST', body })
}
