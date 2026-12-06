import type { GradeReviewItem } from '../../../shared/types/certification'
import { requireEnrollmentSession } from '../../utils/rankup-enrollment'

export default defineEventHandler(async (event) => {
  const { client, userId } = await requireEnrollmentSession(event)
  const role = await client.from('rankup_classroom_reviewers').select('classroom_id')
    .eq('reviewer_id', userId).limit(1)
  if (role.error) throw createError({ statusCode: 503, statusMessage: 'Grade review unavailable' })
  if (!role.data.length) return { canReview: false, items: [], hasMore: false }

  const { data, error } = await client.from('rankup_grade_submissions')
    .select('id, enrollment_id, exam_id, status, score, max_score, return_reason, exam:rankup_exams(subject_label, exam_label), enrollment:rankup_enrollments!inner(period_key, student_name, classroom:rankup_classrooms(school_name, grade_label, classroom_label))')
    .eq('status', 'pending').neq('enrollment.student_id', userId)
    .order('submitted_at').order('id').limit(21)
    .overrideTypes<GradeReviewItem[], { merge: false }>()
  if (error) throw createError({ statusCode: 503, statusMessage: 'Grade review unavailable' })
  // RLS also permits a reviewer to read their own submissions as a student.
  // The embedded filter excludes those from the review queue.
  return { canReview: true, items: data.slice(0, 20), hasMore: data.length > 20 }
})
