import type { EnrollmentStatus } from '~~/shared/types/enrollment'

export const enrollmentStatus = {
  pending: { label: 'Pendiente', color: 'warning' },
  approved: { label: 'Aprobada', color: 'success' },
  rejected: { label: 'Rechazada', color: 'error' },
  withdrawn: { label: 'Retirada', color: 'neutral' },
  transferred: { label: 'Trasladada', color: 'neutral' }
} as const satisfies Record<EnrollmentStatus, { label: string, color: string }>

export const enrollmentPath = '/enrollment'

export function enrollmentDetail(id: string) {
  return enrollmentPath + '?solicitud=' + encodeURIComponent(id)
}
