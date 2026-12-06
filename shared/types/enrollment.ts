export interface ClassroomLabels {
  school_name: string
  grade_label: string
  classroom_label: string
}

export interface EnrollmentClassroom extends ClassroomLabels {
  id: string
  period_key: string
}

export type EnrollmentStatus = 'pending' | 'approved' | 'rejected' | 'transferred'

export interface EnrollmentRow {
  student_name: string | null
  is_transfer: boolean
  id: string
  period_key: string
  status: EnrollmentStatus
  classroom: ClassroomLabels
}
