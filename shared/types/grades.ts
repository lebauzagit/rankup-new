import type { ClassroomLabels } from './enrollment'

export interface GradeEnrollment {
  id: string
  period_key: string
  classroom: ClassroomLabels
}

export interface GradeExam {
  id: string
  subject_label: string
  exam_label: string
  max_score: number
  shared_subjects?: string[] | null
  ranking_kind?: 'systematic' | 'partial' | 'final' | null
  ranking_month?: string | null
  capture_period?: {
    id: string
    label: string
    coverage_start: string
    coverage_end: string
    capture_date: string
    sequence: number
  } | null
}

export interface GradeDraft {
  exam_id: string
  score: number
}
