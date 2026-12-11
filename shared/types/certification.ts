export interface GradeSubmission {
  id: string
  enrollment_id: string
  exam_id: string
  score: number
  max_score: number
  status: 'pending' | 'certified' | 'returned'
  return_reason: string | null
  recognized_from_transfer?: boolean
}

export interface GradeReviewItem extends GradeSubmission {
  submitted_at?: string
  studentKey: string
  exam: { subject_label: string, exam_label: string, shared_subjects?: string[] | null }
  enrollment: {
    classroom_id?: string
    period_key: string
    student_name: string | null
    classroom: { school_name: string, grade_label: string, classroom_label: string }
  }
}
