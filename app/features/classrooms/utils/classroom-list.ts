export type ClassroomAdmissionsTab = 'open' | 'closed'

export function classroomsForAdmissionsTab<T extends { accepting_requests: boolean, disabled?: boolean }>(
  classrooms: readonly T[],
  tab: ClassroomAdmissionsTab
): T[] {
  return classrooms.filter(room => (room.accepting_requests && !room.disabled) === (tab === 'open'))
}

export function classroomTopbarOperation(room: { id: string, accepting_requests: boolean, disabled?: boolean }) {
  if (room.disabled !== true && room.accepting_requests) {
    return {
      label: 'Cerrar matrícula',
      icon: 'i-lucide-lock',
      description: 'El aula dejará de recibir solicitudes nuevas sin deshabilitarse. Se conservarán sus supervisores, matrículas y notas.',
      body: { action: 'admissions', classroomId: room.id, open: false } as const,
      enabled: true
    }
  }

  return {
    label: room.disabled ? 'Reactivar aula' : 'Deshabilitar aula',
    icon: room.disabled ? 'i-lucide-rotate-ccw' : 'i-lucide-ban',
    description: room.disabled
      ? 'El aula volverá a estar disponible para su gestión. La matrícula seguirá cerrada hasta que la abras.'
      : 'Se deshabilitará el aula. Se conservarán sus supervisores, matrículas y notas.',
    body: { action: 'availability', classroomId: room.id, disabled: !room.disabled } as const,
    enabled: room.disabled !== undefined
  }
}

export function putClassroomFirst<T extends { id: string }>(classrooms: readonly T[], saved: T): T[] {
  return [saved, ...classrooms.filter(room => room.id !== saved.id)]
}
