export interface ClassroomLabels {
  school_name: string
  grade_label: string
  classroom_label: string
}

export interface EnrollmentClassroom extends ClassroomLabels {
  id: string
  period_key: string
  academic_year?: number | null
  school_id?: string | null
  school_location?: string | null
}

export interface EnrollmentCatalog {
  classrooms: EnrollmentClassroom[]
  annualPeriods: Record<string, number>
}

export type EnrollmentStatus = 'pending' | 'approved' | 'rejected' | 'transferred' | 'withdrawn'

export interface EnrollmentRow {
  student_name: string | null
  is_transfer: boolean
  id: string
  period_key: string
  status: EnrollmentStatus
  classroom: ClassroomLabels
}

export interface EnrollmentPageData extends EnrollmentCatalog {
  canReview: boolean
  suggestedStudentName: string
  classroomLimitReached: boolean
  own: EnrollmentRow[]
  queue: EnrollmentRow[]
  morePending: boolean
}
