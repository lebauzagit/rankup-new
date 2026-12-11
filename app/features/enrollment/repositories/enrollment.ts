export type EnrollmentDecision = {
  action: 'decide'
  enrollmentId: string
  decision: 'approved' | 'rejected'
  confirmTransfer?: boolean
}

export type EnrollmentAction = EnrollmentDecision
  | { action: 'request', classroomId: string, studentName: string }
  | { action: 'withdraw', enrollmentId: string }
  | { action: 'add-name', enrollmentId: string, studentName: string }

export function useEnrollmentData() {
  return useFetch('/api/enrollment', { server: false })
}

export function saveEnrollmentAction(body: EnrollmentAction) {
  return $fetch('/api/enrollment', { method: 'POST', body })
}
