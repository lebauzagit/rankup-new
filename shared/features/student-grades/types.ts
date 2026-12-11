import type { GradeDraft, GradeEnrollment, GradeExam } from '../../types/grades'
import type { GradeSubmission } from '../../types/certification'
import type { RankingCycle } from '../ranking/types'

export interface GradeWorkspace {
  isReviewer: boolean
  enrollments: (GradeEnrollment & { status: 'approved' | 'transferred' })[]
  activeId: string | null
  historical: boolean
  exams: GradeExam[]
  drafts: GradeDraft[]
  submissions: GradeSubmission[]
  moreExams: boolean
  cycles: RankingCycle[]
}

export interface GradeBatchResult {
  enrollmentId: string
  items: { exam_id: string, score: number, submission: GradeSubmission | null }[]
}

export interface GradeEdit { value: string, revision: number }
